import * as THREE from 'three';
import type { ColliderBox, SpaceId } from '../types';

/** 角色键盘与触控摇杆移动控制器，采用圆-AABB 迭代推出碰撞以彻底避免卡死 */
export class MovementController {
  private readonly keys = new Set<string>();
  private readonly colliders: ColliderBox[];
  private readonly radius = 0.26;
  private readonly speed = 3.15;
  private touchVector = new THREE.Vector2(0, 0);
  // 复用临时向量以减少动画主循环对象分配
  private readonly rawScratch = new THREE.Vector2(0, 0);
  private readonly forwardScratch = new THREE.Vector3();
  private readonly rightScratch = new THREE.Vector3();
  private readonly moveDirScratch = new THREE.Vector3();

  constructor(colliders: ColliderBox[]) {
    this.colliders = colliders;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  /** 设置移动端虚拟摇杆归一化输入方向 */
  public setTouchInput(x: number, y: number): void {
    this.touchVector.set(x, y);
  }

  /** 清空所有当前按下的移动按键 */
  public clearInputs(): void {
    this.keys.clear();
    this.touchVector.set(0, 0);
  }

  /** 判断当前是否有任何主动移动输入 */
  public hasMoveInput(): boolean {
    return this.getRawInput().lengthSq() > 0.01;
  }

  /** 通过多轮最小穿透向量将角色坐标推出所有重叠碰撞盒，防止嵌入后无法移动 */
  public resolvePosition(pos: THREE.Vector3): void {
    const r = this.radius;
    for (let pass = 0; pass < 4; pass += 1) {
      let moved = false;
      for (const box of this.colliders) {
        const nearestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
        const nearestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
        const dx = pos.x - nearestX;
        const dz = pos.z - nearestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq === 0) {
          // 当圆心恰好落入碰撞盒内部时，计算四条边界距离并沿最近出口推到盒外
          const leftDist = pos.x - box.minX;
          const rightDist = box.maxX - pos.x;
          const topDist = pos.z - box.minZ;
          const bottomDist = box.maxZ - pos.z;
          const minEdge = Math.min(leftDist, rightDist, topDist, bottomDist);
          if (minEdge === leftDist) {
            pos.x = box.minX - r - 0.01;
          } else if (minEdge === rightDist) {
            pos.x = box.maxX + r + 0.01;
          } else if (minEdge === topDist) {
            pos.z = box.minZ - r - 0.01;
          } else {
            pos.z = box.maxZ + r + 0.01;
          }
          moved = true;
        } else if (distSq < r * r) {
          const dist = Math.sqrt(distSq);
          const push = r - dist + 0.002;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
          moved = true;
        }
      }
      if (!moved) {
        break;
      }
    }

    // 限制人物在草坪与外围绿树可视范围内活动，避免走出天空穹顶边界
    const maxGardenRadius = 29;
    const distFromCenter = Math.hypot(pos.x, pos.z);
    if (distFromCenter > maxGardenRadius) {
      const scale = maxGardenRadius / distFromCenter;
      pos.x *= scale;
      pos.z *= scale;
    }
  }

  /** 根据当前相机朝向更新人物世界坐标与平滑朝向，返回实际移动速度 */
  public update(dt: number, characterRoot: THREE.Object3D, cameraForwardXZ: THREE.Vector3, disabled: boolean): number {
    if (disabled) {
      return 0;
    }

    const raw = this.getRawInput();
    if (raw.lengthSq() < 0.01) {
      return 0;
    }
    raw.normalize();

    const forward = this.forwardScratch.copy(cameraForwardXZ).setY(0).normalize();
    const right = this.rightScratch.set(-forward.z, 0, forward.x);
    const moveDir = this.moveDirScratch.set(0, 0, 0).addScaledVector(forward, -raw.y).addScaledVector(right, raw.x).normalize();

    const stepX = moveDir.x * this.speed * dt;
    const stepZ = moveDir.z * this.speed * dt;
    const totalStep = Math.hypot(stepX, stepZ);
    const substeps = totalStep > 0.12 ? 2 : 1;

    const startX = characterRoot.position.x;
    const startZ = characterRoot.position.z;

    for (let s = 0; s < substeps; s += 1) {
      characterRoot.position.x += stepX / substeps;
      characterRoot.position.z += stepZ / substeps;
      this.resolvePosition(characterRoot.position);
    }

    // 平滑转向移动方向
    const targetYaw = Math.atan2(moveDir.x, moveDir.z);
    let deltaYaw = targetYaw - characterRoot.rotation.y;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    characterRoot.rotation.y += deltaYaw * (1 - Math.exp(-14 * dt));

    const movedDist = Math.hypot(characterRoot.position.x - startX, characterRoot.position.z - startZ);
    return dt > 0.0001 ? Math.min(this.speed, movedDist / dt) : this.speed;
  }

  /** 根据角色坐标精确归属独立房间/户外空间（严格对应建筑墙体边界） */
  public getSpaceId(pos: THREE.Vector3): SpaceId {
    const { x, z } = pos;
    if (x >= -6.89 && x <= -0.79 && z >= -5.49 && z < -3.89) {
      return 'balcony';
    }
    if (x >= -6.89 && x < -4.59 && z >= -3.89 && z < -1.19) {
      return 'kitchen';
    }
    if (x >= -6.89 && x < -4.59 && z >= -1.19 && z <= 0.21) {
      return 'foyer';
    }
    if (x >= -4.59 && x < -0.79 && z >= -3.89 && z < 0.64) {
      return 'living';
    }
    if (x >= -4.59 && x < -1.65 && z >= 0.64 && z <= 2.79) {
      return 'dining';
    }
    if (x >= -1.65 && x < 0.09 && z >= 0.64 && z <= 3.54) {
      return 'public-bath';
    }
    if (x >= -0.79 && x < 2.05 && z >= -0.69 && z < 0.64) {
      return 'hallway';
    }
    if (x >= 0.09 && x < 3.03 && z >= 0.64 && z <= 3.94) {
      return 'guest-room-1';
    }
    if (x >= -0.79 && x < 2.05 && z >= -3.89 && z < -0.69) {
      return 'guest-room-2';
    }
    if (x >= 2.05 && x <= 3.79 && z >= -3.19 && z < -0.69) {
      return 'master-bath';
    }
    if ((x >= 2.05 && x < 3.03 && z >= -0.69 && z < 0.64) || (x >= 3.03 && x <= 6.57 && z >= -0.69 && z <= 3.15)) {
      return 'master-bedroom';
    }
    return 'outdoor';
  }

  /** 根据角色当前所在坐标返回 3室2厅2卫1厨 与庭院所在分区中文名 */
  public getCurrentZoneName(pos: THREE.Vector3): string {
    const space = this.getSpaceId(pos);
    switch (space) {
      case 'outdoor':
        return pos.x >= -10.05 && pos.x < -6.89 && pos.z >= -3.6 && pos.z <= 1.6 ? '入户花架' : '院落花园';
      case 'balcony':
        return '阳光阳台';
      case 'kitchen':
        return '暖心厨房';
      case 'foyer':
        return '入户玄关';
      case 'living':
        return '明亮客厅';
      case 'dining':
        return '温馨餐厅';
      case 'public-bath':
        return '公共卫生间';
      case 'guest-room-1':
        return '客卧 1';
      case 'guest-room-2':
        return '客卧 2';
      case 'master-bath':
        return '主卧卫生间';
      case 'master-bedroom':
        return '温馨主卧';
      case 'hallway':
        return '室内过道';
    }
  }

  /** 释放键盘事件监听 */
  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private getRawInput(): THREE.Vector2 {
    let x = this.touchVector.x;
    let y = this.touchVector.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    return this.rawScratch.set(x, y);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown' || event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault();
    }
    this.keys.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly handleBlur = (): void => {
    this.keys.clear();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.touchVector.set(0, 0);
    }
  };
}
