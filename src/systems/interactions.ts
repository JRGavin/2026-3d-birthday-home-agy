import * as THREE from 'three';
import type { ColliderBox, InteractableItem, SpaceId } from '../types';

/** 交互同空间校验、近距离贴靠检测、墙体遮挡拦截与 3D 物体点击拾取系统 */
export class InteractionManager {
  private readonly items: InteractableItem[] = [];
  private readonly wallColliders: ColliderBox[];
  private readonly getSpaceId: (pos: THREE.Vector3) => SpaceId;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private activeNearest: InteractableItem | null = null;

  constructor(wallColliders: ColliderBox[], getSpaceId: (pos: THREE.Vector3) => SpaceId) {
    this.wallColliders = wallColliders;
    this.getSpaceId = getSpaceId;
  }

  /** 注册一组可交互场景道具 */
  public registerItems(list: InteractableItem[]): void {
    this.items.push(...list);
  }

  /** 根据人物所在空间、正脸朝向、墙体视线与贴近距离计算最佳可交互项 */
  public updateNearest(characterPos: THREE.Vector3, characterYaw: number): InteractableItem | null {
    const characterSpace = this.getSpaceId(characterPos);
    let best: InteractableItem | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const item of this.items) {
      if (!item.isAvailable() || !item.allowedSpaces.includes(characterSpace)) {
        continue;
      }
      const proximity = computeProximityToItem(characterPos, item);
      if (proximity.dist > item.interactRadius) {
        continue;
      }
      const facingOk = item.allowWithoutFacing?.() || isFacingTarget(characterPos, characterYaw, proximity.targetX, proximity.targetZ);
      if (!facingOk) {
        continue;
      }
      if (isBlockedByWall(characterPos.x, characterPos.z, proximity.targetX, proximity.targetZ, this.wallColliders)) {
        continue;
      }
      const score = proximity.dist - item.priority * 0.16;
      if (score < bestScore) {
        bestScore = score;
        best = item;
      }
    }
    this.activeNearest = best;
    return best;
  }

  /** 获取当前处于互动范围内的最佳道具 */
  public getNearest(): InteractableItem | null {
    return this.activeNearest;
  }

  /** 通过屏幕坐标射线检测直接点击的可交互道具（严格执行同空间、正脸朝向、无墙隔断与近距校验） */
  public pickByScreenClick(
    clientX: number,
    clientY: number,
    domElement: HTMLElement,
    camera: THREE.Camera,
    characterPos: THREE.Vector3,
    characterYaw: number
  ): { item: InteractableItem; withinReach: boolean; sameSpace: boolean; facing: boolean } | null {
    const rect = domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, camera);

    const availableItems = this.items.filter((it) => it.isAvailable());
    const roots = availableItems.map((it) => it.root);
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) {
      return null;
    }

    const hitObj = hits[0].object;
    // 若命中嵌套节点（如衣柜内的丝绒戒指盒），优先选择最深层的子节点交互项
    const matchedCandidates = availableItems.filter((it) => isDescendantOrSelf(hitObj, it.root));
    if (matchedCandidates.length === 0) {
      return null;
    }
    matchedCandidates.sort((a, b) => getHierarchyDepth(b.root) - getHierarchyDepth(a.root) || b.priority - a.priority);
    const matched = matchedCandidates[0];

    const characterSpace = this.getSpaceId(characterPos);
    const sameSpace = matched.allowedSpaces.includes(characterSpace);
    const proximity = computeProximityToItem(characterPos, matched);
    const facing = matched.allowWithoutFacing?.() || isFacingTarget(characterPos, characterYaw, proximity.targetX, proximity.targetZ);
    const blocked = isBlockedByWall(characterPos.x, characterPos.z, proximity.targetX, proximity.targetZ, this.wallColliders);
    return {
      item: matched,
      sameSpace,
      facing,
      withinReach: sameSpace && facing && !blocked && proximity.dist <= matched.interactRadius + 0.18
    };
  }
}

/** 校验人物正脸朝向是否正对目标点（夹角 <= 44°，背向或侧向均不可交互） */
function isFacingTarget(pos: THREE.Vector3, yaw: number, targetX: number, targetZ: number): boolean {
  const dx = targetX - pos.x;
  const dz = targetZ - pos.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.04) {
    return true;
  }
  const faceX = Math.sin(yaw);
  const faceZ = Math.cos(yaw);
  return (faceX * dx + faceZ * dz) / len >= 0.72;
}

/** 获取节点在场景树中的深度，用于嵌套交互体精确命中子对象 */
function getHierarchyDepth(node: THREE.Object3D): number {
  let depth = 0;
  let curr: THREE.Object3D | null = node;
  while (curr) {
    depth += 1;
    curr = curr.parent;
  }
  return depth;
}

/** 计算人物到交互对象最近边缘点（或锚点）的 XZ 平面距离 */
function computeProximityToItem(pos: THREE.Vector3, item: InteractableItem): { dist: number; targetX: number; targetZ: number } {
  if (!item.bounds || item.bounds.length === 0) {
    return {
      dist: Math.hypot(pos.x - item.anchor.x, pos.z - item.anchor.z),
      targetX: item.anchor.x,
      targetZ: item.anchor.z
    };
  }
  let minDist = Number.POSITIVE_INFINITY;
  let bestX = item.anchor.x;
  let bestZ = item.anchor.z;
  for (const box of item.bounds) {
    const nx = Math.max(box.minX, Math.min(pos.x, box.maxX));
    const nz = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
    const d = Math.hypot(pos.x - nx, pos.z - nz);
    if (d < minDist) {
      minDist = d;
      bestX = nx;
      bestZ = nz;
    }
  }
  return { dist: minDist, targetX: bestX, targetZ: bestZ };
}

/** 2D 线段与轴对齐墙体碰撞盒相交判定（略收容差避免贴墙物品误拦），杜绝跨墙交互 */
function isBlockedByWall(x1: number, z1: number, x2: number, z2: number, walls: ColliderBox[]): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  if (dx * dx + dz * dz < 1e-6) {
    return false;
  }
  for (const wall of walls) {
    const shrink = 0.02;
    const minX = wall.minX + shrink;
    const maxX = wall.maxX - shrink;
    const minZ = wall.minZ + shrink;
    const maxZ = wall.maxZ - shrink;
    if (minX >= maxX || minZ >= maxZ) {
      continue;
    }
    let tMin = 0.02;
    let tMax = 0.98;
    if (Math.abs(dx) < 1e-6) {
      if (x1 < minX || x1 > maxX) continue;
    } else {
      let tx1 = (minX - x1) / dx;
      let tx2 = (maxX - x1) / dx;
      if (tx1 > tx2) [tx1, tx2] = [tx2, tx1];
      tMin = Math.max(tMin, tx1);
      tMax = Math.min(tMax, tx2);
      if (tMin > tMax) continue;
    }
    if (Math.abs(dz) < 1e-6) {
      if (z1 < minZ || z1 > maxZ) continue;
    } else {
      let tz1 = (minZ - z1) / dz;
      let tz2 = (maxZ - z1) / dz;
      if (tz1 > tz2) [tz1, tz2] = [tz2, tz1];
      tMin = Math.max(tMin, tz1);
      tMax = Math.min(tMax, tz2);
      if (tMin > tMax) continue;
    }
    if (tMin <= tMax) {
      return true;
    }
  }
  return false;
}

/** 判断物体是否为目标节点本身或其子节点 */
function isDescendantOrSelf(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = node;
  while (curr) {
    if (curr === ancestor) {
      return true;
    }
    curr = curr.parent;
  }
  return false;
}
