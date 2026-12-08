import * as THREE from 'three';
import type { InteractableItem } from '../types';

/** 交互就近检测、3D 物体点击拾取与道具动画帧更新系统 */
export class InteractionManager {
  private readonly items: InteractableItem[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private activeNearest: InteractableItem | null = null;

  /** 注册一组可交互场景道具 */
  public registerItems(list: InteractableItem[]): void {
    this.items.push(...list);
  }

  /** 根据人物当前位置计算范围内优先级最高的可交互项 */
  public updateNearest(characterPos: THREE.Vector3): InteractableItem | null {
    let best: InteractableItem | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const item of this.items) {
      if (!item.isAvailable()) {
        continue;
      }
      const dist = Math.hypot(characterPos.x - item.anchor.x, characterPos.z - item.anchor.z);
      if (dist <= item.interactRadius) {
        const score = dist - item.priority * 0.35;
        if (score < bestScore) {
          bestScore = score;
          best = item;
        }
      }
    }
    this.activeNearest = best;
    return best;
  }

  /** 获取当前处于互动范围内的最佳道具 */
  public getNearest(): InteractableItem | null {
    return this.activeNearest;
  }

  /** 通过屏幕坐标射线检测直接点击的可交互道具（需在可交互容差内） */
  public pickByScreenClick(
    clientX: number,
    clientY: number,
    domElement: HTMLElement,
    camera: THREE.Camera,
    characterPos: THREE.Vector3
  ): { item: InteractableItem; withinReach: boolean } | null {
    const rect = domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, camera);

    const roots = this.items.filter((it) => it.isAvailable()).map((it) => it.root);
    const hits = this.raycaster.intersectObjects(roots, true);
    if (hits.length === 0) {
      return null;
    }

    const hitObj = hits[0].object;
    const matched = this.items.find((it) => it.isAvailable() && isDescendantOrSelf(hitObj, it.root));
    if (!matched) {
      return null;
    }

    const dist = Math.hypot(characterPos.x - matched.anchor.x, characterPos.z - matched.anchor.z);
    return { item: matched, withinReach: dist <= matched.interactRadius + 1.1 };
  }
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
