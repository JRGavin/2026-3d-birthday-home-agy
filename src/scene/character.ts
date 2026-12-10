import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { batchLocalPivot } from './batching';

/** 可爱 Q 版女生 3D 探索角色，支持长发飘动、黑色塑料框眼镜、藏青短袖、灰色长裙、乐福鞋及坐立/背包/捧花动作 */
export class ChibiCharacter {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  public readonly headGroup = new THREE.Group();
  public readonly leftArmPivot = new THREE.Group();
  public readonly rightArmPivot = new THREE.Group();
  public readonly rightForearmPivot = new THREE.Group();
  public readonly leftLegPivot = new THREE.Group();
  public readonly rightLegPivot = new THREE.Group();
  public readonly backSocket = new THREE.Group();
  public readonly rightHandSocket = new THREE.Group();
  public readonly mouthSocket = new THREE.Group();

  private readonly skirtPivot = new THREE.Group();
  private readonly backHairPivot = new THREE.Group();
  private readonly leftEye: THREE.Mesh;
  private readonly rightEye: THREE.Mesh;
  private readonly backpackMesh: THREE.Group;
  private heldItem: THREE.Object3D | null = null;
  private mouthLollipop: THREE.Object3D | null = null;
  private walkPhase = 0;
  private blinkTimer = 2.4;
  private sitting = false;
  private lying = false;

  constructor() {
    this.root.name = 'chibi-character';
    this.bodyPivot.position.set(0, 0, 0);
    this.root.add(this.bodyPivot);

    // 哑光肤色、发丝、织物与塑料镜框使用轻量 Lambert（外观一致、片元着色提速约 3 倍），鞋面/金属扣/镜片保留 PBR 高光
    const skinMat = new THREE.MeshLambertMaterial({ color: '#f8d8c2' });
    const hairMat = new THREE.MeshLambertMaterial({ color: '#2a1f1b' });
    const navyTopMat = new THREE.MeshLambertMaterial({ color: '#1e3052' });
    const navyCollarMat = new THREE.MeshLambertMaterial({ color: '#2a4068' });
    const skirtMat = new THREE.MeshLambertMaterial({ color: '#8b9099' });
    const skirtBandMat = new THREE.MeshLambertMaterial({ color: '#747982' });
    const sockMat = new THREE.MeshLambertMaterial({ color: '#f5f2ec' });
    const loaferMat = new THREE.MeshStandardMaterial({ color: '#231d1b', roughness: 0.34, metalness: 0.1 });
    const loaferSoleMat = new THREE.MeshLambertMaterial({ color: '#14100f' });
    const goldMetalMat = new THREE.MeshStandardMaterial({ color: '#d9b56c', roughness: 0.28, metalness: 0.72 });
    const glassesFrameMat = new THREE.MeshLambertMaterial({ color: '#1b1b1e' });
    const glassesLensMat = new THREE.MeshStandardMaterial({ color: '#eef6ff', transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.2, depthWrite: false });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1817', roughness: 0.25 });
    const highlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const blushMat = new THREE.MeshLambertMaterial({ color: '#f49ea0', transparent: true, opacity: 0.52 });

    // 1. 腿部、露踝白袜与经典金属扣乐福鞋
    const buildLeg = (xOffset: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(xOffset, 0.42, 0);

      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.039, 0.26, 10), skinMat);
      calf.position.set(0, -0.18, 0);
      calf.castShadow = true;
      pivot.add(calf);

      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.043, 0.075, 10), sockMat);
      sock.position.set(0, -0.325, 0);
      pivot.add(sock);

      const loaferVamp = new THREE.Mesh(new RoundedBoxGeometry(0.118, 0.07, 0.205, 2, 0.026), loaferMat);
      loaferVamp.position.set(0, -0.375, 0.03);
      loaferVamp.castShadow = true;
      pivot.add(loaferVamp);

      const loaferSole = new THREE.Mesh(new RoundedBoxGeometry(0.124, 0.022, 0.212, 2, 0.008), loaferSoleMat);
      loaferSole.position.set(0, -0.408, 0.03);
      pivot.add(loaferSole);

      const loaferHeel = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.018, 0.068, 2, 0.006), loaferSoleMat);
      loaferHeel.position.set(0, -0.415, -0.045);
      pivot.add(loaferHeel);

      const pennyStrap = new THREE.Mesh(new RoundedBoxGeometry(0.122, 0.018, 0.048, 2, 0.006), loaferMat);
      pennyStrap.position.set(0, -0.342, 0.042);
      pivot.add(pennyStrap);

      // 乐福鞋面经典金属马衔扣装饰
      const horsebit = new THREE.Mesh(new RoundedBoxGeometry(0.062, 0.012, 0.014, 2, 0.004), goldMetalMat);
      horsebit.position.set(0, -0.334, 0.048);
      pivot.add(horsebit);

      batchLocalPivot(pivot);
      return pivot;
    };
    this.leftLegPivot = buildLeg(-0.088);
    this.rightLegPivot = buildLeg(0.088);
    this.bodyPivot.add(this.leftLegPivot, this.rightLegPivot);

    // 2. 高腰 A 字灰色中长裙（垂至小腿肚，露出精致脚踝与乐福鞋面扣）
    this.skirtPivot.position.set(0, 0.56, 0);
    this.bodyPivot.add(this.skirtPivot);

    const skirtBand = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.158, 0.055, 16), skirtBandMat);
    skirtBand.position.set(0, -0.01, 0);
    skirtBand.scale.set(1.06, 1, 0.88);
    this.skirtPivot.add(skirtBand);

    const skirtBody = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.255, 0.355, 18), skirtMat);
    skirtBody.position.set(0, -0.198, 0);
    skirtBody.scale.set(1.06, 1, 0.92);
    skirtBody.castShadow = true;
    skirtBody.receiveShadow = true;
    this.skirtPivot.add(skirtBody);

    const skirtHem = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.26, 0.022, 18), skirtBandMat);
    skirtHem.position.set(0, -0.372, 0);
    skirtHem.scale.set(1.06, 1, 0.92);
    this.skirtPivot.add(skirtHem);
    batchLocalPivot(this.skirtPivot);

    // 3. 藏青色修身短袖上衣与颈部（合批为单组静态躯干）
    const torsoStatic = new THREE.Group();
    const torso = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.34, 0.21, 2, 0.06), navyTopMat);
    torso.position.set(0, 0.71, 0);
    torso.castShadow = true;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.018, 6, 14), navyCollarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.87, 0.008);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.09, 10), skinMat);
    neck.position.set(0, 0.9, 0);
    torsoStatic.add(torso, collar, neck);
    batchLocalPivot(torsoStatic);
    this.bodyPivot.add(torsoStatic);

    // 背部书包挂点后移，避开垂顺长发背面碰撞
    this.backSocket.position.set(0, 0.67, -0.21);
    this.bodyPivot.add(this.backSocket);
    this.backpackMesh = createWearableBackpack();
    this.backpackMesh.visible = false;
    this.backSocket.add(this.backpackMesh);

    // 4. 藏青短袖与可弯曲肘关节手臂（端咖啡或捧花时小臂自然弯起、手心保持水平不泼洒）
    const buildArm = (xOffset: number, isRight: boolean): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(xOffset, 0.82, 0);

      const shortSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.066, 0.135, 10), navyTopMat);
      shortSleeve.position.set(isRight ? 0.012 : -0.012, -0.055, 0);
      shortSleeve.rotation.z = isRight ? 0.12 : -0.12;
      shortSleeve.castShadow = true;
      pivot.add(shortSleeve);

      if (isRight) {
        this.rightForearmPivot.position.set(0.016, -0.12, 0);
        const forearmStatic = new THREE.Group();
        const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.039, 10, 8), skinMat);
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.035, 0.165, 10), skinMat);
        forearm.position.set(0, -0.082, 0);
        forearm.castShadow = true;
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), skinMat);
        hand.position.set(0, -0.175, 0.008);
        hand.castShadow = true;
        forearmStatic.add(elbowJoint, forearm, hand);
        batchLocalPivot(forearmStatic);
        this.rightHandSocket.position.set(0, -0.185, 0.015);
        this.rightForearmPivot.add(forearmStatic, this.rightHandSocket);
        pivot.add(this.rightForearmPivot);
      } else {
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.19, 10), skinMat);
        forearm.position.set(-0.016, -0.195, 0);
        forearm.castShadow = true;
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), skinMat);
        hand.position.set(-0.016, -0.305, 0.008);
        hand.castShadow = true;
        pivot.add(forearm, hand);
        batchLocalPivot(pivot);
      }
      return pivot;
    };
    this.leftArmPivot = buildArm(-0.205, false);
    this.rightArmPivot = buildArm(0.205, true);
    this.bodyPivot.add(this.leftArmPivot, this.rightArmPivot);

    // 5. 头部、柔和斜刘海、垂肩长发与黑色塑料框眼镜（静态头部与后发分别合批，保留眨眼与发丝摇摆动画）
    this.headGroup.position.set(0, 1.07, 0);
    this.bodyPivot.add(this.headGroup);
    const headStatic = new THREE.Group();

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.235, 18, 16), skinMat);
    head.scale.set(1.01, 0.97, 0.97);
    head.castShadow = true;
    headStatic.add(head);

    const leftEar = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    leftEar.position.set(-0.222, -0.012, 0);
    const rightEar = leftEar.clone();
    rightEar.position.x = 0.222;
    headStatic.add(leftEar, rightEar);

    // 颅顶发冠（覆盖至后脑中部，自然包裹后发根部）
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.246, 18, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    hairTop.position.set(0, 0.02, -0.012);
    hairTop.rotation.x = -0.22;
    hairTop.castShadow = true;
    headStatic.add(hairTop);

    // 紧贴额头的轻盈斜刘海，保留清爽眉眼空间，不与黑框眼镜重叠
    const bangSpecs: Array<[number, number, number, number, number, number]> = [
      [-0.105, 0.142, 0.142, 0.38, 0.24, 0.24],
      [-0.01, 0.158, 0.156, 0.16, 0.24, 0.22],
      [0.098, 0.145, 0.144, -0.34, 0.26, 0.23]
    ];
    bangSpecs.forEach(([bx, by, bz, rz, sx, sy]) => {
      const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), hairMat);
      sweep.scale.set(sx / 0.24, sy / 0.24, 0.22);
      sweep.position.set(bx, by, bz);
      sweep.rotation.set(-0.18, 0, rz);
      headStatic.add(sweep);
    });

    // 脸颊两侧修颜垂发束（从发冠内部自然垂下）
    [-1, 1].forEach((side) => {
      const sideLock = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.36, 10), hairMat);
      sideLock.scale.set(0.85, 1, 0.62);
      sideLock.position.set(side * 0.205, -0.11, 0.038);
      sideLock.rotation.z = side * 0.05;
      sideLock.castShadow = true;
      headStatic.add(sideLock);
    });

    // 背后垂落长发（合批为单次绘制调用，保持行走自然晃动）
    this.backHairPivot.position.set(0, -0.02, -0.09);
    this.headGroup.add(this.backHairPivot);

    const centerHairSheet = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.225, 0.56, 16), hairMat);
    centerHairSheet.scale.set(1.04, 1, 0.48);
    centerHairSheet.position.set(0, -0.24, -0.065);
    centerHairSheet.castShadow = true;
    this.backHairPivot.add(centerHairSheet);

    [-0.115, 0.115].forEach((hx) => {
      const curtain = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.108, 0.55, 12), hairMat);
      curtain.scale.set(1.02, 1, 0.5);
      curtain.position.set(hx, -0.24, -0.062);
      curtain.castShadow = true;
      this.backHairPivot.add(curtain);
    });
    batchLocalPivot(this.backHairPivot);

    // 灵动大眼睛、微翘眼睫与高光（左右眼单独保留以便眨眼缩放）
    const buildEye = (x: number, side: number): THREE.Mesh => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), eyeMat);
      eye.scale.set(1, 1.24, 0.65);
      eye.position.set(x, 0.005, 0.218);

      const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), highlightMat);
      catchlight.position.set(0.007, 0.011, 0.019);
      eye.add(catchlight);

      const lash = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.006, 0.006, 1, 0.002), eyeMat);
      lash.position.set(x + side * 0.024, 0.026, 0.218);
      lash.rotation.z = side * 0.35;
      headStatic.add(lash);
      this.headGroup.add(eye);
      return eye;
    };
    this.leftEye = buildEye(-0.078, -1);
    this.rightEye = buildEye(0.078, 1);

    // 柔和腮红与微笑
    const leftBlush = new THREE.Mesh(new THREE.CircleGeometry(0.034, 14), blushMat);
    leftBlush.position.set(-0.122, -0.045, 0.208);
    leftBlush.rotation.y = -0.34;
    const rightBlush = new THREE.Mesh(new THREE.CircleGeometry(0.034, 14), blushMat);
    rightBlush.position.set(0.122, -0.045, 0.208);
    rightBlush.rotation.y = 0.34;
    headStatic.add(leftBlush, rightBlush);

    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0055, 6, 14, Math.PI * 0.72), eyeMat);
    smile.position.set(0, -0.056, 0.218);
    smile.rotation.z = Math.PI + Math.PI * 0.14;
    headStatic.add(smile);

    // 黑色塑料框眼镜（略呈椭圆板材框形，含镜片反光与粗细适中的黑框镜腿）
    const glassesGroup = new THREE.Group();
    [-1, 1].forEach((side) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.057, 0.0092, 8, 20), glassesFrameMat);
      rim.scale.set(1.06, 0.92, 1);
      rim.position.set(side * 0.08, 0.008, 0.244);
      rim.rotation.y = -side * 0.12;
      glassesGroup.add(rim);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.052, 16), glassesLensMat);
      lens.scale.set(1.06, 0.92, 1);
      lens.position.set(side * 0.08, 0.008, 0.245);
      lens.rotation.y = -side * 0.12;
      glassesGroup.add(lens);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.013, 0.22), glassesFrameMat);
      temple.position.set(side * 0.172, 0.012, 0.13);
      temple.rotation.y = -side * 0.35;
      glassesGroup.add(temple);
    });

    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.048, 8), glassesFrameMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.016, 0.25);
    glassesGroup.add(bridge);
    headStatic.add(glassesGroup);
    batchLocalPivot(headStatic);
    this.headGroup.add(headStatic);

    // 嘴部棒棒糖挂点：精准对准微笑嘴唇右中段（y = -0.081），仅白色糖棍往前往下自然伸出
    this.mouthSocket.position.set(0.014, -0.081, 0.214);
    this.mouthSocket.rotation.set(0.42, 0.34, 0);
    this.headGroup.add(this.mouthSocket);
  }

  /** 控制人物是否背上双肩包 */
  public setBackpack(worn: boolean): void {
    this.backpackMesh.visible = worn;
  }

  /** 为人物右手更换手持物品（花束或热饮杯） */
  public setHeldItem(mesh: THREE.Object3D | null): void {
    if (this.heldItem) {
      this.rightHandSocket.remove(this.heldItem);
      this.heldItem = null;
    }
    if (mesh) {
      this.heldItem = mesh;
      this.rightHandSocket.add(mesh);
    }
  }

  /** 为人物嘴角设置或取下口含棒棒糖状态 */
  public setMouthLollipop(mesh: THREE.Object3D | null): void {
    if (this.mouthLollipop) {
      this.mouthSocket.remove(this.mouthLollipop);
      this.mouthLollipop = null;
    }
    if (mesh) {
      this.mouthLollipop = mesh;
      this.mouthSocket.add(mesh);
    }
  }

  /** 切换人物坐下/起身状态并定位到指定座位 */
  public setSitting(sitting: boolean, seatPos?: THREE.Vector3, seatYaw?: number): void {
    this.sitting = sitting;
    if (sitting) {
      this.lying = false;
      this.bodyPivot.rotation.x = 0;
    }
    if (sitting && seatPos) {
      this.root.position.set(seatPos.x, 0, seatPos.z);
      if (seatYaw !== undefined) {
        this.root.rotation.y = seatYaw;
      }
      this.bodyPivot.position.y = seatPos.y - 0.34;
      return;
    }
    this.bodyPivot.position.y = 0;
  }

  /** 切换人物平躺到主卧大床/起身状态 */
  public setLying(lying: boolean, bedPos?: THREE.Vector3, bedYaw?: number): void {
    this.lying = lying;
    if (lying && bedPos) {
      this.sitting = false;
      this.root.position.set(bedPos.x, 0, bedPos.z);
      if (bedYaw !== undefined) {
        this.root.rotation.y = bedYaw;
      }
      this.bodyPivot.position.y = bedPos.y;
      this.bodyPivot.rotation.x = -Math.PI / 2;
      return;
    }
    this.bodyPivot.rotation.x = 0;
    this.bodyPivot.position.y = 0;
  }

  /** 每帧驱动人物眨眼、长裙摆动、长发微晃、待机呼吸、行走与坐姿过渡 */
  public update(dt: number, moveSpeed: number): void {
    this.blinkTimer -= dt;
    if (this.mouthLollipop) {
      // 含着棒棒糖时白色糖棍随呼吸轻轻上下点动，保持生动自然
      this.mouthSocket.rotation.x = 0.42 + Math.sin(performance.now() * 0.0042) * 0.05;
    }
    if (this.blinkTimer <= 0) {
      const eyeScaleY = this.blinkTimer > -0.11 ? 0.12 : 1.24;
      this.leftEye.scale.y = eyeScaleY;
      this.rightEye.scale.y = eyeScaleY;
      if (this.blinkTimer <= -0.12) {
        this.blinkTimer = 2.5 + Math.random() * 2.5;
      }
    } else {
      this.leftEye.scale.y = 1.24;
      this.rightEye.scale.y = 1.24;
    }

    if (this.lying) {
      const lieBlend = 1 - Math.exp(-10 * dt);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, lieBlend);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, lieBlend);
      this.skirtPivot.rotation.x = THREE.MathUtils.lerp(this.skirtPivot.rotation.x, 0, lieBlend);
      this.skirtPivot.rotation.z = THREE.MathUtils.lerp(this.skirtPivot.rotation.z, 0, lieBlend);
      this.skirtPivot.position.z = THREE.MathUtils.lerp(this.skirtPivot.position.z, 0, lieBlend);
      this.backHairPivot.rotation.x = THREE.MathUtils.lerp(this.backHairPivot.rotation.x, 0.04, lieBlend);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.06, lieBlend);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.06, lieBlend);
      this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, this.heldItem ? -0.6 : 0, lieBlend);
      this.rightHandSocket.rotation.x = 0;
      this.headGroup.rotation.y = Math.sin(performance.now() * 0.0009) * 0.08;
      return;
    }

    if (this.sitting) {
      const sitBlend = 1 - Math.exp(-10 * dt);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, -1.28, sitBlend);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -1.28, sitBlend);
      this.skirtPivot.rotation.x = THREE.MathUtils.lerp(this.skirtPivot.rotation.x, -0.52, sitBlend);
      this.skirtPivot.position.z = THREE.MathUtils.lerp(this.skirtPivot.position.z, 0.06, sitBlend);
      this.backHairPivot.rotation.x = THREE.MathUtils.lerp(this.backHairPivot.rotation.x, 0.12, sitBlend);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.35, sitBlend);
      const rightUpperTarget = this.heldItem ? -0.22 : -0.35;
      const rightElbowTarget = this.heldItem ? -1.26 : -0.28;
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, rightUpperTarget, sitBlend);
      this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, rightElbowTarget, sitBlend);
      // 反向抵消大臂与小臂俯仰角，让手持咖啡杯/花束始终保持水平直立不倾洒
      this.rightHandSocket.rotation.x = this.heldItem ? -(this.rightArmPivot.rotation.x + this.rightForearmPivot.rotation.x) : 0;
      this.headGroup.rotation.y = Math.sin(performance.now() * 0.0011) * 0.06;
      return;
    }

    this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0, 1 - Math.exp(-12 * dt));
    const isMoving = moveSpeed > 0.08;
    if (isMoving) {
      this.walkPhase += dt * Math.min(11, 5.5 + moveSpeed * 1.4);
      // 穿长裙时适当收小步幅，避免脚踝与裙摆剧烈穿模
      const swing = Math.sin(this.walkPhase) * 0.42;
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.skirtPivot.rotation.x = THREE.MathUtils.lerp(this.skirtPivot.rotation.x, -0.04, 1 - Math.exp(-10 * dt));
      this.skirtPivot.rotation.z = Math.sin(this.walkPhase) * 0.045;
      this.skirtPivot.position.z = THREE.MathUtils.lerp(this.skirtPivot.position.z, 0, 1 - Math.exp(-10 * dt));
      this.backHairPivot.rotation.x = 0.09 + Math.abs(Math.sin(this.walkPhase)) * 0.06;
      this.leftArmPivot.rotation.x = -swing * 0.78;
      if (this.heldItem) {
        const elbowBlend = 1 - Math.exp(-12 * dt);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.18 + swing * 0.08, elbowBlend);
        this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, -1.28, elbowBlend);
        this.rightHandSocket.rotation.x = -(this.rightArmPivot.rotation.x + this.rightForearmPivot.rotation.x);
      } else {
        this.rightArmPivot.rotation.x = swing * 0.78;
        this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, 0, 1 - Math.exp(-12 * dt));
        this.rightHandSocket.rotation.x = 0;
      }
      this.bodyPivot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.032;
      this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, 0, 1 - Math.exp(-8 * dt));
      return;
    }

    const idleBlend = 1 - Math.exp(-10 * dt);
    this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, idleBlend);
    this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, idleBlend);
    this.skirtPivot.rotation.x = THREE.MathUtils.lerp(this.skirtPivot.rotation.x, 0, idleBlend);
    this.skirtPivot.rotation.z = THREE.MathUtils.lerp(this.skirtPivot.rotation.z, 0, idleBlend);
    this.skirtPivot.position.z = THREE.MathUtils.lerp(this.skirtPivot.position.z, 0, idleBlend);
    this.backHairPivot.rotation.x = THREE.MathUtils.lerp(this.backHairPivot.rotation.x, 0.02, idleBlend);
    this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, 0, idleBlend);
    const rightIdleUpper = this.heldItem ? -0.18 : 0;
    const rightIdleElbow = this.heldItem ? -1.28 : 0;
    this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, rightIdleUpper, idleBlend);
    this.rightForearmPivot.rotation.x = THREE.MathUtils.lerp(this.rightForearmPivot.rotation.x, rightIdleElbow, idleBlend);
    this.rightHandSocket.rotation.x = this.heldItem ? -(this.rightArmPivot.rotation.x + this.rightForearmPivot.rotation.x) : 0;
    const breathe = Math.sin(performance.now() * 0.0022) * 0.012;
    this.headGroup.position.y = 1.07 + breathe;
  }
}

/** 创建可背负的 3D 圆润双肩包模型 */
export function createWearableBackpack(): THREE.Group {
  const bag = new THREE.Group();
  const bagMat = new THREE.MeshStandardMaterial({ color: '#3b3e46', roughness: 0.76 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#26282e', roughness: 0.65 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#d4b483', roughness: 0.35, metalness: 0.6 });

  const mainBody = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.38, 0.18, 2, 0.055), bagMat);
  mainBody.castShadow = true;
  bag.add(mainBody);

  const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.17, 0.06, 2, 0.03), trimMat);
  pocket.position.set(0, -0.07, -0.1);
  bag.add(pocket);

  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.025, 0.02, 2, 0.006), metalMat);
  buckle.position.set(0, -0.01, -0.132);
  bag.add(buckle);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 16, Math.PI), trimMat);
  handle.position.set(0, 0.19, 0.01);
  bag.add(handle);

  return bag;
}
