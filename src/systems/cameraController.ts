import * as THREE from 'three';
import type { CameraFocusTarget } from '../types';

/** 第三人称平滑跟随、鼠标拖拽环绕、全景总览与交互特写镜头的统一控制器 */
export class CameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;

  private azimuth = -0.32;
  private elevation = 0.68;
  private distance = 7.4;

  private overviewMode = false;
  private focusTarget: CameraFocusTarget | null = null;
  private readonly currentPos = new THREE.Vector3(-11.5, 8.2, 6.2);
  private readonly currentLookAt = new THREE.Vector3(-6.2, 0.8, -0.5);
  // 预分配复用向量，避免动画循环中每帧 GC 抖动
  private readonly forwardScratch = new THREE.Vector3();
  private readonly desiredPosScratch = new THREE.Vector3();
  private readonly desiredLookScratch = new THREE.Vector3();

  private dragging = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.domElement = domElement;
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
  }

  /** 设置或取消全局俯瞰全景模式 */
  public setOverview(enabled: boolean): void {
    this.overviewMode = enabled;
  }

  /** 进入道具或剧情特写镜头（传 null 恢复正常跟随视角） */
  public setFocus(target: CameraFocusTarget | null): void {
    this.focusTarget = target;
  }

  /** 判断刚结束的指针点击是否为纯点击（未发生明显视角拖拽） */
  public wasClickNotDrag(): boolean {
    return !this.dragMoved;
  }

  /** 获取相机在水平 XZ 平面上的前向方向（复用缓存向量，零帧内存分配） */
  public getForwardXZ(): THREE.Vector3 {
    this.camera.getWorldDirection(this.forwardScratch);
    this.forwardScratch.y = 0;
    if (this.forwardScratch.lengthSq() < 0.0001) {
      return this.forwardScratch.set(0, 0, -1);
    }
    return this.forwardScratch.normalize();
  }

  /** 每帧阻尼插值更新相机位置与注视点 */
  public update(dt: number, characterPos: THREE.Vector3): void {
    const desiredPos = this.desiredPosScratch;
    const desiredLook = this.desiredLookScratch;

    if (this.focusTarget) {
      desiredPos.copy(this.focusTarget.position);
      desiredLook.copy(this.focusTarget.lookAt);
    } else if (this.overviewMode) {
      desiredPos.set(-0.2, 16.4, 13.4);
      desiredLook.set(-0.2, 0.35, -0.5);
    } else {
      const horizDist = Math.cos(this.elevation) * this.distance;
      const vertDist = Math.sin(this.elevation) * this.distance;
      desiredPos.set(
        characterPos.x + Math.sin(this.azimuth) * horizDist,
        characterPos.y + 0.95 + vertDist,
        characterPos.z + Math.cos(this.azimuth) * horizDist
      );
      desiredLook.set(characterPos.x, characterPos.y + 0.92, characterPos.z);
    }

    const damp = 1 - Math.exp(-7.5 * dt);
    this.currentPos.lerp(desiredPos, damp);
    this.currentLookAt.lerp(desiredLook, damp);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLookAt);
  }

  /** 释放鼠标和滚轮监听 */
  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.dragging = true;
    this.dragMoved = false;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.dragging) {
      return;
    }
    const dx = event.clientX - this.lastPointerX;
    const dy = event.clientY - this.lastPointerY;
    if (Math.abs(dx) + Math.abs(dy) > 4) {
      this.dragMoved = true;
    }
    if (!this.focusTarget && !this.overviewMode) {
      this.azimuth -= dx * 0.0065;
      this.elevation = THREE.MathUtils.clamp(this.elevation + dy * 0.0045, 0.28, 1.24);
    }
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
  };

  private readonly onPointerUp = (): void => {
    this.dragging = false;
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (this.focusTarget || this.overviewMode) {
      return;
    }
    this.distance = THREE.MathUtils.clamp(this.distance + event.deltaY * 0.004, 3.4, 16.5);
  };
}
