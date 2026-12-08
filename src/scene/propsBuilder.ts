import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BouquetOption, ColliderBox } from '../types';
import { batchLocalPivot, batchStaticMeshes } from './batching';
import { createFabricTexture, createTvScreenTexture } from './textures';

/** 跨道具复用的轻量材质缓存，便于合批器将相同材质的装饰件合并为单次绘制调用 */
const sharedBouquetPaperMat = new THREE.MeshLambertMaterial({ color: '#e9dac5' });
const sharedBouquetRibbonMat = new THREE.MeshLambertMaterial({ color: '#c85a53' });
const sharedLeafMat = new THREE.MeshLambertMaterial({ color: '#5b8451' });
const sharedCeramicMat = new THREE.MeshLambertMaterial({ color: '#fbf8f2' });
const sharedCoffeeMat = new THREE.MeshLambertMaterial({ color: '#7d4f32' });
const sharedMiniPotMat = new THREE.MeshLambertMaterial({ color: '#d8cab8' });
const sharedMiniFlowerMat = new THREE.MeshLambertMaterial({ color: '#e99882' });
const sharedPleatMat = new THREE.MeshLambertMaterial({ color: '#efe5d4' });

/** 场景全部交互道具与动态动画控制器句柄 */
export interface PropsBuildResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  wardrobeDoors: { leftPivot: THREE.Group; rightPivot: THREE.Group };
  deskDrawerPivot: THREE.Group;
  giftLids: {
    living: THREE.Group;
    wardrobe: THREE.Group;
    desk: THREE.Group;
  };
  giftGlowMats: {
    living: THREE.MeshBasicMaterial;
    wardrobe: THREE.MeshBasicMaterial;
    desk: THREE.MeshBasicMaterial;
  };
  lamps: {
    livingLight: THREE.PointLight;
    livingShadeMat: THREE.MeshStandardMaterial;
    bedsideLight: THREE.PointLight;
    bedsideShadeMat: THREE.MeshStandardMaterial;
  };
  tvScreenMat: THREE.MeshStandardMaterial;
  tvTextures: { off: THREE.CanvasTexture; on: THREE.CanvasTexture };
  backpackOnStool: THREE.Group;
  coffeeMugOnTray: THREE.Group;
  candleFlames: THREE.Mesh[];
  cakeLight: THREE.PointLight;
  seatAnchors: {
    sofaPos: THREE.Vector3;
    sofaYaw: number;
    sofaStandPos: THREE.Vector3;
    cakePos: THREE.Vector3;
    cakeYaw: number;
    cakeStandPos: THREE.Vector3;
  };
  propRoots: {
    flowerStand: THREE.Group;
    sofa: THREE.Group;
    livingGift: THREE.Group;
    livingLamp: THREE.Group;
    livingTv: THREE.Group;
    wardrobe: THREE.Group;
    wardrobeGift: THREE.Group;
    backpack: THREE.Group;
    bedsideLamp: THREE.Group;
    storybook: THREE.Group;
    deskDrawer: THREE.Group;
    deskGift: THREE.Group;
    coffeeMachine: THREE.Group;
    birthdayCake: THREE.Group;
  };
}

/** 创建可捧在右手或展示于花架上的立体多叶花束模型（合批降 Draw Calls） */
export function createBouquetMesh(type: BouquetOption['id'], scale = 1): THREE.Group {
  const bouquet = new THREE.Group();
  bouquet.scale.setScalar(scale);

  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 10, 1, true), sharedBouquetPaperMat);
  cone.rotation.x = Math.PI;
  cone.position.y = 0.1;
  bouquet.add(cone);

  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12), sharedBouquetRibbonMat);
  ribbon.rotation.x = Math.PI / 2;
  ribbon.position.y = 0.09;
  bouquet.add(ribbon);

  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 5), sharedLeafMat);
    leaf.scale.set(1.5, 0.32, 0.7);
    leaf.position.set(Math.cos(angle) * 0.08, 0.215, Math.sin(angle) * 0.08);
    leaf.rotation.y = -angle;
    leaf.rotation.z = -0.35;
    bouquet.add(leaf);
  }

  const petalColor = type === 'rose' ? '#cf4357' : type === 'sunflower' ? '#eab308' : '#7cb5f9';
  const petalMat = new THREE.MeshLambertMaterial({ color: petalColor });
  const centerColor = type === 'sunflower' ? '#5c3c24' : type === 'rose' ? '#9e2639' : '#c7e0ff';
  const centerMat = new THREE.MeshLambertMaterial({ color: centerColor });

  const blossomOffsets = [
    [0, 0.26, 0],
    [-0.055, 0.24, 0.04],
    [0.055, 0.24, 0.035],
    [0, 0.24, -0.055]
  ];
  blossomOffsets.forEach(([x, y, z]) => {
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(type === 'hydrangea' ? 0.058 : 0.048, 8, 6), petalMat);
    bloom.position.set(x, y, z);
    bloom.scale.set(1, type === 'sunflower' ? 0.52 : 0.9, 1);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), centerMat);
    core.position.set(x, y + 0.025, z);
    bouquet.add(bloom, core);
  });

  batchLocalPivot(bouquet);
  return bouquet;
}

/** 创建可端在右手的暖心热咖啡杯模型 */
export function createHeldCoffeeCup(): THREE.Group {
  const cup = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.1, 12), sharedCeramicMat);
  body.position.y = 0.05;
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.008, 12), sharedCoffeeMat);
  liquid.position.y = 0.098;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 10, Math.PI), sharedCeramicMat);
  handle.position.set(0.052, 0.052, 0);
  handle.rotation.z = -Math.PI / 2;
  cup.add(body, liquid, handle);
  batchLocalPivot(cup);
  return cup;
}

/** 创建带凹框线立体门板、金属把手的通用柜门部件 */
function createFramedDoorPanel(
  w: number,
  h: number,
  d: number,
  frameMat: THREE.Material,
  insetMat: THREE.Material,
  handleMat: THREE.Material,
  handleSide: number,
  isDrawer = false
): THREE.Group {
  const panel = new THREE.Group();
  const inset = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, h - 0.06, d * 0.55), insetMat);
  inset.position.z = -d * 0.1;
  panel.add(inset);

  const b = isDrawer ? 0.024 : 0.036;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, b, d), frameMat);
  top.position.y = h / 2 - b / 2;
  const bot = top.clone();
  bot.position.y = -h / 2 + b / 2;
  const left = new THREE.Mesh(new THREE.BoxGeometry(b, h - b * 2, d), frameMat);
  left.position.x = -w / 2 + b / 2;
  const right = left.clone();
  right.position.x = w / 2 - b / 2;
  panel.add(top, bot, left, right);

  if (isDrawer) {
    const pull = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.016, 0.024, 2, 0.004), handleMat);
    pull.position.set(0, 0, d / 2 + 0.012);
    panel.add(pull);
  } else {
    const bar = new THREE.Mesh(new RoundedBoxGeometry(0.018, 0.22, 0.026, 2, 0.006), handleMat);
    bar.position.set(handleSide * (w / 2 - 0.08), -0.02, d / 2 + 0.014);
    panel.add(bar);
  }
  return panel;
}

/** 创建带百褶纹理的温暖锥形灯罩 */
function createPleatedLampshade(topR: number, botR: number, height: number, shadeMat: THREE.MeshStandardMaterial): THREE.Group {
  const shade = new THREE.Group();
  const innerCone = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, height, 16), shadeMat);
  shade.add(innerCone);

  const ribCount = 12;
  for (let i = 0; i < ribCount; i += 1) {
    const ang = (i / ribCount) * Math.PI * 2;
    const midR = (topR + botR) * 0.5;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, height * 0.98, 5), sharedPleatMat);
    rib.position.set(Math.cos(ang) * midR, 0, Math.sin(ang) * midR);
    rib.rotation.order = 'YXZ';
    rib.rotation.y = -ang;
    rib.rotation.z = Math.atan2(botR - topR, height);
    shade.add(rib);
  }
  return shade;
}

/** 创建带铰链盒盖、双层蝴蝶结与飘带尾的立体礼物盒（盒身与盒盖各自合批） */
function createGiftBoxMesh(
  width: number,
  height: number,
  depth: number,
  boxHex: string,
  ribbonHex: string
): { root: THREE.Group; lidPivot: THREE.Group; glowMat: THREE.MeshBasicMaterial } {
  const root = new THREE.Group();
  const boxMat = new THREE.MeshLambertMaterial({ color: boxHex });
  const ribbonMat = new THREE.MeshLambertMaterial({ color: ribbonHex });

  const baseGroup = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(width, height * 0.72, depth, 2, 0.018), boxMat);
  base.position.y = height * 0.36;
  base.castShadow = true;
  base.receiveShadow = true;
  const ribbonCrossA = new THREE.Mesh(new THREE.BoxGeometry(width + 0.008, height * 0.725, width * 0.16), ribbonMat);
  ribbonCrossA.position.y = height * 0.36;
  const ribbonCrossB = new THREE.Mesh(new THREE.BoxGeometry(depth * 0.16, height * 0.725, depth + 0.008), ribbonMat);
  ribbonCrossB.position.y = height * 0.36;
  baseGroup.add(base, ribbonCrossA, ribbonCrossB);
  batchLocalPivot(baseGroup);
  root.add(baseGroup);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, height * 0.72, -depth / 2);

  const lidOffset = new THREE.Group();
  lidOffset.position.set(0, 0, depth / 2);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(width + 0.03, height * 0.28, depth + 0.03, 2, 0.018), boxMat);
  lid.position.y = height * 0.14;
  lidOffset.add(lid);

  const lidRibA = new THREE.Mesh(new THREE.BoxGeometry(width + 0.038, height * 0.29, width * 0.16), ribbonMat);
  lidRibA.position.y = height * 0.14;
  const lidRibB = new THREE.Mesh(new THREE.BoxGeometry(depth * 0.16, height * 0.29, depth + 0.038), ribbonMat);
  lidRibB.position.y = height * 0.14;
  lidOffset.add(lidRibA, lidRibB);

  const bowL = new THREE.Mesh(new THREE.TorusGeometry(width * 0.14, width * 0.032, 6, 10), ribbonMat);
  bowL.position.set(-width * 0.11, height * 0.31, 0);
  bowL.rotation.set(0.35, 0.25, 0.42);
  const bowR = bowL.clone();
  bowR.position.x = width * 0.11;
  bowR.rotation.set(0.35, -0.25, -0.42);
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(width * 0.09, 0.008, width * 0.22), ribbonMat);
  tailL.position.set(-width * 0.1, height * 0.28, width * 0.12);
  tailL.rotation.set(0.18, 0.45, 0);
  const tailR = tailL.clone();
  tailR.position.x = width * 0.1;
  tailR.rotation.set(0.18, -0.45, 0);
  const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(width * 0.06, 7, 6), ribbonMat);
  bowCenter.position.y = height * 0.3;
  lidOffset.add(bowL, bowR, tailL, tailR, bowCenter);

  lidPivot.add(lidOffset);
  batchLocalPivot(lidPivot);
  root.add(lidPivot);

  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false });
  const glowOrb = new THREE.Mesh(new THREE.SphereGeometry(width * 0.28, 8, 6), glowMat);
  glowOrb.position.set(0, height * 0.72, 0);
  root.add(glowOrb);

  return { root, lidPivot, glowMat };
}

/** 创建带枝叶与可选小花的迷你桌面小盆栽 */
function createMiniTablePlant(scale: number, withFlower = false): THREE.Group {
  const plant = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.058 * scale, 0.12 * scale, 10), sharedMiniPotMat);
  pot.position.y = 0.06 * scale;
  plant.add(pot);
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.036 * scale, 7, 5), sharedLeafMat);
    leaf.scale.set(1.5, 0.3, 0.68);
    leaf.position.set(Math.cos(ang) * 0.055 * scale, 0.15 * scale, Math.sin(ang) * 0.055 * scale);
    leaf.rotation.y = -ang;
    leaf.rotation.z = -0.35;
    plant.add(leaf);
  }
  if (withFlower) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.028 * scale, 7, 5), sharedMiniFlowerMat);
    fl.position.set(0, 0.21 * scale, 0);
    plant.add(fl);
  }
  return plant;
}

/** 构建新 3室2厅2卫1厨 户型内全部 14 处可交互家具、软装与礼物道具 */
export function buildInteractiveProps(): PropsBuildResult {
  const group = new THREE.Group();
  group.name = 'interactive-props';
  const colliders: ColliderBox[] = [];

  const oakMat = new THREE.MeshStandardMaterial({ color: '#cfa575', roughness: 0.65 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#8d6746', roughness: 0.72 });
  const whiteMat = new THREE.MeshLambertMaterial({ color: '#f9f6f1' });
  const creamMat = new THREE.MeshLambertMaterial({ color: '#efe7da' });
  const insetCreamMat = new THREE.MeshLambertMaterial({ color: '#e2d7c7' });
  const sofaMat = new THREE.MeshLambertMaterial({ map: createFabricTexture('#8e949d') });
  const sofaBaseMat = new THREE.MeshLambertMaterial({ color: '#6e747d' });
  const sageMat = new THREE.MeshLambertMaterial({ color: '#8fa68e' });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d4af73', roughness: 0.34, metalness: 0.62 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#bcb6ab', roughness: 0.35, metalness: 0.6 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#2b2d32', roughness: 0.45, metalness: 0.35 });
  const staticPropsDecor = new THREE.Group();
  staticPropsDecor.name = 'static-props-decor';

  const addCol = (id: string, cx: number, cz: number, w: number, d: number): void => {
    colliders.push({ id, minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
  };

  // 1. 西侧入户露台条木花架（-8.15, -0.015, -2.02，朝东面朝入户通道）
  const flowerStand = new THREE.Group();
  flowerStand.position.set(-8.15, -0.015, -2.02);
  flowerStand.rotation.y = Math.PI / 2;
  [
    [-0.76, -0.24],
    [0.76, -0.24],
    [-0.76, 0.24],
    [0.76, 0.24]
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.06, 1.06, 0.06, 2, 0.015), darkWoodMat);
    leg.position.set(lx, 0.53, lz);
    flowerStand.add(leg);
  });
  [-0.76, 0.76].forEach((sx) => {
    [0.36, 0.92].forEach((sy) => {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.48), darkWoodMat);
      sideBar.position.set(sx, sy, 0);
      flowerStand.add(sideBar);
    });
  });
  [0.36, 0.94].forEach((sy) => {
    [-0.17, 0, 0.17].forEach((sz) => {
      const slat = new THREE.Mesh(new RoundedBoxGeometry(1.64, 0.036, 0.13, 2, 0.01), oakMat);
      slat.position.set(0, sy, sz);
      slat.castShadow = true;
      slat.receiveShadow = true;
      flowerStand.add(slat);
    });
  });

  const potMat = new THREE.MeshLambertMaterial({ color: '#d49d7a' });
  (['rose', 'sunflower', 'hydrangea'] as const).forEach((type, idx) => {
    const px = (idx - 1) * 0.48;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.095, 0.18, 10), potMat);
    pot.position.set(px, 1.04, 0);
    const potRim = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.132, 0.032, 10), potMat);
    potRim.position.set(px, 1.13, 0);
    const bouquet = createBouquetMesh(type, 1.1);
    bouquet.position.set(px, 0.98, 0);
    flowerStand.add(pot, potRim, bouquet);
  });

  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.2, 10), sageMat);
  canBody.position.set(-0.42, 0.47, 0);
  const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.028, 0.2, 8), brassMat);
  canSpout.position.set(-0.26, 0.53, 0);
  canSpout.rotation.z = -0.85;
  const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 6, 10, Math.PI), sageMat);
  canHandle.position.set(-0.52, 0.49, 0);
  canHandle.rotation.z = Math.PI / 2;
  flowerStand.add(canBody, canSpout, canHandle);
  batchLocalPivot(flowerStand);
  flowerStand.matrixAutoUpdate = false;
  flowerStand.updateMatrix();
  group.add(flowerStand);
  addCol('flower-stand', -8.15, -2.02, 0.64, 1.72);

  // 2. 客厅现代灰色直排三座沙发（去掉贵妃位，三格全为普通座位，靠东墙面向满墙电视柜）
  const sofa = new THREE.Group();
  sofa.position.set(-1.4, 0, -2.28);
  sofa.rotation.y = -Math.PI / 2;
  [
    [-1.06, -0.34],
    [1.06, -0.34],
    [-1.06, 0.34],
    [1.06, 0.34]
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.09, 8), darkWoodMat);
    leg.position.set(lx, 0.045, lz);
    sofa.add(leg);
  });

  const sofaBaseTrim = new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.09, 0.88, 2, 0.025), sofaBaseMat);
  sofaBaseTrim.position.set(0, 0.125, 0);
  sofaBaseTrim.castShadow = true;
  sofa.add(sofaBaseTrim);

  [-0.7, 0, 0.7].forEach((sx) => {
    const seatPad = new THREE.Mesh(new RoundedBoxGeometry(0.67, 0.14, 0.76, 2, 0.05), sofaMat);
    seatPad.position.set(sx, 0.24, 0.05);
    seatPad.castShadow = true;
    seatPad.receiveShadow = true;

    const backPad = new THREE.Mesh(new RoundedBoxGeometry(0.67, 0.42, 0.2, 2, 0.06), sofaMat);
    backPad.position.set(sx, 0.51, -0.32);
    backPad.rotation.x = -0.06;
    backPad.castShadow = true;
    sofa.add(seatPad, backPad);
  });

  const armL = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.42, 0.9, 2, 0.06), sofaMat);
  armL.position.set(-1.08, 0.38, 0);
  armL.castShadow = true;
  const armR = armL.clone();
  armR.position.x = 1.08;
  const blanket = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.11, 0.58, 2, 0.04), sageMat);
  blanket.position.set(-1.04, 0.58, 0.04);
  const cushionColors = ['#d99684', '#e8d7be', '#9fb39f'];
  [-0.66, 0.02, 0.66].forEach((cx, idx) => {
    const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.3, 0.13, 2, 0.045), new THREE.MeshLambertMaterial({ color: cushionColors[idx] }));
    cushion.position.set(cx, 0.47, -0.14);
    cushion.rotation.x = -0.22;
    cushion.rotation.z = (idx - 1) * 0.09;
    sofa.add(cushion);
  });
  sofa.add(armL, armR, blanket);
  batchLocalPivot(sofa);
  sofa.matrixAutoUpdate = false;
  sofa.updateMatrix();
  group.add(sofa);
  addCol('sofa-main', -1.4, -2.28, 0.94, 2.32);

  // 3. 客厅长方形原木质茶几（-2.82, 0, -2.28）与礼物盒 #1
  const coffeeTable = new THREE.Group();
  coffeeTable.position.set(-2.82, 0, -2.28);

  const woodTableTop = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.052, 1.24, 2, 0.018), oakMat);
  woodTableTop.position.y = 0.39;
  woodTableTop.castShadow = true;
  woodTableTop.receiveShadow = true;
  const woodTableApron = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.045, 1.12), darkWoodMat);
  woodTableApron.position.y = 0.345;
  const woodLowerShelf = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.026, 1.06, 2, 0.008), oakMat);
  woodLowerShelf.position.y = 0.15;
  coffeeTable.add(woodTableTop, woodTableApron, woodLowerShelf);
  [
    [-0.25, -0.52],
    [0.25, -0.52],
    [-0.25, 0.52],
    [0.25, 0.52]
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.37, 8), darkWoodMat);
    leg.position.set(lx, 0.185, lz);
    coffeeTable.add(leg);
  });

  const tableBook = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.03, 0.16, 2, 0.008), sageMat);
  tableBook.position.set(0.05, 0.43, -0.36);
  tableBook.rotation.y = 0.35;
  const tableMug = createHeldCoffeeCup();
  tableMug.position.set(-0.08, 0.416, 0.36);
  coffeeTable.add(tableBook, tableMug);
  staticPropsDecor.add(coffeeTable);
  addCol('coffee-table', -2.82, -2.28, 0.68, 1.28);

  const livingGiftBuilt = createGiftBoxMesh(0.38, 0.24, 0.38, '#faf7f2', '#c8424d');
  livingGiftBuilt.root.position.set(-2.82, 0.418, -2.18);
  group.add(livingGiftBuilt.root);

  // 4. 客厅百褶落地灯（-1.26, 0, -3.52，位于沙发北侧与阳台推拉门旁）
  const livingLamp = new THREE.Group();
  livingLamp.position.set(-1.26, 0, -3.52);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.04, 12), brassMat);
  lampBase.position.y = 0.02;
  const lampBaseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.03, 10), brassMat);
  lampBaseCap.position.y = 0.055;
  const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.54, 8), brassMat);
  lampPole.position.y = 0.82;
  const livingShadeMat = new THREE.MeshStandardMaterial({ color: '#f4ebdc', emissive: '#ffcf87', emissiveIntensity: 0.45, roughness: 0.7 });
  const lampShade = createPleatedLampshade(0.15, 0.25, 0.29, livingShadeMat);
  lampShade.position.y = 1.6;
  const livingLampLight = new THREE.PointLight('#ffd191', 0.95, 7.2, 1.5);
  livingLampLight.position.set(0, 1.52, 0);
  livingLamp.add(lampBase, lampBaseCap, lampPole, lampShade, livingLampLight);
  batchLocalPivot(livingLamp);
  livingLamp.matrixAutoUpdate = false;
  livingLamp.updateMatrix();
  group.add(livingLamp);
  addCol('living-lamp', -1.26, -3.52, 0.36, 0.36);

  // 5. 嵌于整面满墙电视柜中间镂空位内的客厅液晶电视（-4.24, 0.473, -2.50，面向东侧灰色沙发）
  const livingTv = new THREE.Group();
  livingTv.position.set(-4.24, 0.473, -2.5);
  livingTv.rotation.y = -Math.PI / 2;
  const tvLegL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.16), darkMetalMat);
  tvLegL.position.set(-0.4, 0.07, 0);
  const tvLegR = tvLegL.clone();
  tvLegR.position.x = 0.4;
  const tvFrame = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.8, 0.045, 2, 0.015), darkMetalMat);
  tvFrame.position.set(0, 0.54, 0);
  tvFrame.castShadow = true;
  const tvOffTex = createTvScreenTexture(false);
  const tvOnTex = createTvScreenTexture(true);
  const tvScreenMat = new THREE.MeshStandardMaterial({ map: tvOffTex, roughness: 0.25, emissive: '#000000', emissiveMap: tvOffTex, emissiveIntensity: 0 });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.72), tvScreenMat);
  tvScreen.position.set(0, 0.54, -0.025);
  tvScreen.rotation.y = Math.PI;
  const tvPlant = createMiniTablePlant(0.72, false);
  tvPlant.position.set(0.64, 0, -0.06);
  livingTv.add(tvLegL, tvLegR, tvFrame, tvScreen, tvPlant);
  batchLocalPivot(livingTv);
  livingTv.matrixAutoUpdate = false;
  livingTv.updateMatrix();
  group.add(livingTv);

  // 6. 主卧进门右手边西墙整墙通顶衣柜（3.41, 0, 1.81，铺满 z ∈ [0.58, 3.04] 整面墙，正对红床，中间双门可开合藏礼盒 #2）
  const wardrobe = new THREE.Group();
  wardrobe.position.set(3.41, 0, 1.81);
  wardrobe.rotation.y = Math.PI / 2;
  const wardrobeStatic = new THREE.Group();
  const wW = 2.46;
  const wH = 2.38;
  const wD = 0.56;
  const openSpan = 1.32;
  const sideBayW = (wW - openSpan) / 2;

  const wPlinth = new THREE.Mesh(new THREE.BoxGeometry(wW - 0.04, 0.1, wD - 0.06), darkWoodMat);
  wPlinth.position.set(0, 0.05, -0.02);
  const wBack = new THREE.Mesh(new THREE.BoxGeometry(wW, wH - 0.1, 0.04), whiteMat);
  wBack.position.set(0, 0.1 + (wH - 0.1) / 2, -wD / 2 + 0.02);
  const wLeftSide = new THREE.Mesh(new THREE.BoxGeometry(0.045, wH - 0.1, wD), whiteMat);
  wLeftSide.position.set(-wW / 2 + 0.022, 0.1 + (wH - 0.1) / 2, 0);
  wLeftSide.castShadow = true;
  const wRightSide = wLeftSide.clone();
  wRightSide.position.x = wW / 2 - 0.022;
  const wMidL = new THREE.Mesh(new THREE.BoxGeometry(0.04, wH - 0.1, wD - 0.02), whiteMat);
  wMidL.position.set(-openSpan / 2, 0.1 + (wH - 0.1) / 2, 0);
  const wMidR = wMidL.clone();
  wMidR.position.x = openSpan / 2;
  const wTop = new THREE.Mesh(new RoundedBoxGeometry(wW + 0.02, 0.06, wD + 0.04, 2, 0.015), oakMat);
  wTop.position.set(0, wH - 0.01, 0.01);
  wTop.castShadow = true;
  const wBottom = new THREE.Mesh(new THREE.BoxGeometry(wW, 0.06, wD), oakMat);
  wBottom.position.set(0, 0.11, 0);
  const wShelf = new THREE.Mesh(new THREE.BoxGeometry(openSpan - 0.06, 0.04, wD - 0.08), oakMat);
  wShelf.position.set(0, 0.72, -0.02);
  const wRod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, openSpan - 0.08, 8), metalMat);
  wRod.rotation.z = Math.PI / 2;
  wRod.position.set(0, 1.98, 0);
  wardrobeStatic.add(wPlinth, wBack, wLeftSide, wRightSide, wMidL, wMidR, wTop, wBottom, wShelf, wRod);

  // 左右两侧整墙通顶侧柜门（与中间可开双门无缝齐平）
  const doorH = wH - 0.18;
  const sideDoorL = createFramedDoorPanel(sideBayW - 0.03, doorH, 0.04, creamMat, insetCreamMat, brassMat, 1, false);
  sideDoorL.position.set(-openSpan / 2 - sideBayW / 2, 0.14 + doorH / 2, wD / 2);
  const sideDoorR = createFramedDoorPanel(sideBayW - 0.03, doorH, 0.04, creamMat, insetCreamMat, brassMat, -1, false);
  sideDoorR.position.set(openSpan / 2 + sideBayW / 2, 0.14 + doorH / 2, wD / 2);
  wardrobeStatic.add(sideDoorL, sideDoorR);

  const coatColors = ['#c9a98d', '#88a092', '#dfcbc4', '#6d7a8c'];
  [-0.4, -0.14, 0.12, 0.38].forEach((cx, idx) => {
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), metalMat);
    hanger.position.set(cx, 1.94, 0);
    const shirt = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.68 + (idx % 2) * 0.12, 0.09, 2, 0.03), new THREE.MeshLambertMaterial({ color: coatColors[idx] }));
    shirt.position.set(cx, 1.56, 0);
    wardrobeStatic.add(hanger, shirt);
  });

  const foldedA = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.1, 0.34, 2, 0.02), creamMat);
  foldedA.position.set(-0.3, 0.19, 0);
  const foldedB = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.09, 0.32, 2, 0.02), sageMat);
  foldedB.position.set(-0.3, 0.28, 0);
  wardrobeStatic.add(foldedA, foldedB);
  batchLocalPivot(wardrobeStatic);
  wardrobeStatic.matrixAutoUpdate = false;
  wardrobeStatic.updateMatrix();
  wardrobe.add(wardrobeStatic);

  // 中间两扇可向外推开的交互柜门
  const doorW = openSpan / 2 - 0.022;
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-openSpan / 2 + 0.015, 0.14 + doorH / 2, wD / 2);
  const leftDoorPanel = createFramedDoorPanel(doorW, doorH, 0.04, creamMat, insetCreamMat, brassMat, 1, false);
  leftDoorPanel.position.set(doorW / 2, 0, 0);
  leftDoorPivot.add(leftDoorPanel);
  batchLocalPivot(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(openSpan / 2 - 0.015, 0.14 + doorH / 2, wD / 2);
  const rightDoorPanel = createFramedDoorPanel(doorW, doorH, 0.04, creamMat, insetCreamMat, brassMat, -1, false);
  rightDoorPanel.position.set(-doorW / 2, 0, 0);
  rightDoorPivot.add(rightDoorPanel);
  batchLocalPivot(rightDoorPivot);

  wardrobe.add(leftDoorPivot, rightDoorPivot);

  const wardrobeGiftBuilt = createGiftBoxMesh(0.32, 0.22, 0.32, '#f8e6dc', '#d49456');
  wardrobeGiftBuilt.root.position.set(0.28, 0.14, 0.04);
  wardrobe.add(wardrobeGiftBuilt.root);
  group.add(wardrobe);
  addCol('wardrobe', 3.41, 1.81, 0.58, 2.48);

  // 7. 入户玄关南墙换鞋圆凳与可背负双肩包（-5.45, 0, -0.10；客卧2已按要求清空书桌与凳子）
  const backpackRoot = new THREE.Group();
  backpackRoot.position.set(-5.45, 0, -0.1);
  const stoolGroup = new THREE.Group();
  const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.045, 14), oakMat);
  stoolTop.position.y = 0.42;
  stoolTop.castShadow = true;
  stoolGroup.add(stoolTop);
  [-0.12, 0.12].forEach((sx) => {
    [-0.12, 0.12].forEach((sz) => {
      const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.41, 7), darkWoodMat);
      sLeg.position.set(sx, 0.205, sz);
      stoolGroup.add(sLeg);
    });
  });
  batchLocalPivot(stoolGroup);
  stoolGroup.matrixAutoUpdate = false;
  stoolGroup.updateMatrix();
  backpackRoot.add(stoolGroup);

  const backpackOnStool = new THREE.Group();
  backpackOnStool.position.set(0, 0.63, 0);
  backpackOnStool.rotation.y = 0.25;
  const bpBody = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.36, 0.16, 2, 0.05), new THREE.MeshLambertMaterial({ color: '#3b3e46' }));
  bpBody.castShadow = true;
  const bpPocket = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.16, 0.055, 2, 0.025), new THREE.MeshLambertMaterial({ color: '#26282e' }));
  bpPocket.position.set(0, -0.06, 0.09);
  backpackOnStool.add(bpBody, bpPocket);
  batchLocalPivot(backpackOnStool);
  backpackRoot.add(backpackOnStool);
  group.add(backpackRoot);
  addCol('backpack-stool', -5.45, -0.1, 0.44, 0.44);

  // 8. 主卧对称双侧床头柜 + 两侧床头上方垂吊暖光吊灯（位于红色主卧大床南北两侧 z = 0.06 & z = 2.42）
  const bedsideLamp = new THREE.Group();
  bedsideLamp.position.set(6.14, 0, 1.24);
  const bedsideShadeMat = new THREE.MeshStandardMaterial({ color: '#faf2e6', emissive: '#ffcc80', emissiveIntensity: 0.55, roughness: 0.55 });

  [-1.18, 1.18].forEach((offsetZ) => {
    const unit = new THREE.Group();
    unit.position.set(0, 0, offsetZ);
    unit.rotation.y = -Math.PI / 2;

    [
      [-0.19, -0.17],
      [0.19, -0.17],
      [-0.19, 0.17],
      [0.19, 0.17]
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.1, 7), darkWoodMat);
      leg.position.set(lx, 0.05, lz);
      unit.add(leg);
    });
    const nightstand = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.42, 0.44, 2, 0.02), oakMat);
    nightstand.position.y = 0.31;
    nightstand.castShadow = true;
    nightstand.receiveShadow = true;
    const nsTop = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.04, 0.48, 2, 0.015), creamMat);
    nsTop.position.y = 0.53;
    [0.21, 0.4].forEach((dy) => {
      const drw = createFramedDoorPanel(0.4, 0.16, 0.028, creamMat, insetCreamMat, brassMat, 1, true);
      drw.position.set(0, dy, 0.225);
      unit.add(drw);
    });
    unit.add(nightstand, nsTop);

    // 床头柜正上方悬垂黄铜细杆暖光吊灯（吊顶灯盘 y=2.48 垂至灯罩 y=1.36）
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.025, 10), brassMat);
    canopy.position.set(0, 2.48, 0.02);
    const dropCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.96, 6), brassMat);
    dropCord.position.set(0, 1.99, 0.02);
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.06, 8), brassMat);
    socket.position.set(0, 1.49, 0.02);
    const pendantShade = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), bedsideShadeMat);
    pendantShade.scale.set(1, 0.92, 1);
    pendantShade.position.set(0, 1.36, 0.02);
    const brassRing = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.008, 6, 14), brassMat);
    brassRing.rotation.x = Math.PI / 2;
    brassRing.position.set(0, 1.39, 0.02);
    unit.add(canopy, dropCord, socket, pendantShade, brassRing);

    bedsideLamp.add(unit);
  });

  const bedsideLight = new THREE.PointLight('#ffce89', 1.0, 7.2, 1.5);
  bedsideLight.position.set(-0.32, 1.45, 0);
  bedsideLamp.add(bedsideLight);
  batchLocalPivot(bedsideLamp);
  bedsideLamp.matrixAutoUpdate = false;
  bedsideLamp.updateMatrix();
  group.add(bedsideLamp);
  addCol('nightstand-north', 6.14, 0.06, 0.5, 0.52);
  addCol('nightstand-south', 6.14, 2.42, 0.5, 0.52);

  // 9. 客卧1（靠公卫南次卧）全原木色书桌（0.76, 0, 3.54；主卧书桌已按要求去掉，绘本与抽屉礼盒 #3 迁至此原木书桌）
  const studyDeskGroup = new THREE.Group();
  studyDeskGroup.position.set(0.76, 0, 3.54);
  studyDeskGroup.rotation.y = Math.PI;
  const desktop = new THREE.Mesh(new RoundedBoxGeometry(1.14, 0.055, 0.54, 2, 0.02), oakMat);
  desktop.position.y = 0.75;
  desktop.castShadow = true;
  desktop.receiveShadow = true;
  [-0.2, 0.2].forEach((lz) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.72, 7), oakMat);
    leg.position.set(-0.5, 0.36, lz);
    studyDeskGroup.add(leg);
  });
  const sideBrace = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.4), oakMat);
  sideBrace.position.set(-0.5, 0.22, 0);
  studyDeskGroup.add(sideBrace);

  const pedPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.46), darkWoodMat);
  pedPlinth.position.set(0.34, 0.04, -0.02);
  const rightPedestal = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.64, 0.5, 2, 0.02), oakMat);
  rightPedestal.position.set(0.34, 0.4, 0);
  rightPedestal.castShadow = true;
  [0.18, 0.37].forEach((dy) => {
    const staticDrw = createFramedDoorPanel(0.36, 0.165, 0.028, oakMat, creamMat, brassMat, 1, true);
    staticDrw.position.set(0.34, dy, 0.255);
    studyDeskGroup.add(staticDrw);
  });
  studyDeskGroup.add(desktop, pedPlinth, rightPedestal);

  const deskLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.03, 10), brassMat);
  deskLampBase.position.set(-0.42, 0.795, -0.14);
  const deskLampArmA = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 7), brassMat);
  deskLampArmA.position.set(-0.44, 0.89, -0.14);
  deskLampArmA.rotation.z = 0.2;
  const deskLampArmB = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.18, 7), brassMat);
  deskLampArmB.position.set(-0.39, 1.03, -0.12);
  deskLampArmB.rotation.z = -0.5;
  const deskLampCap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.11, 10), sageMat);
  deskLampCap.position.set(-0.32, 1.08, -0.11);
  deskLampCap.rotation.z = -0.55;
  studyDeskGroup.add(deskLampBase, deskLampArmA, deskLampArmB, deskLampCap);

  const penCup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.09, 8), darkWoodMat);
  penCup.position.set(0.42, 0.82, -0.14);
  ['#c95e5b', '#e5b557', '#6c92b0'].forEach((pHex, idx) => {
    const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.13, 5), new THREE.MeshLambertMaterial({ color: pHex }));
    pencil.position.set(0.42 + (idx - 1) * 0.012, 0.87, -0.14);
    pencil.rotation.z = (idx - 1) * 0.14;
    studyDeskGroup.add(pencil);
  });
  studyDeskGroup.add(penCup);

  const deskChair = new THREE.Group();
  deskChair.position.set(-0.18, 0, 0.42);
  const dcSeat = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.048, 0.38, 2, 0.02), oakMat);
  dcSeat.position.y = 0.43;
  const dcCushion = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.038, 0.32, 2, 0.02), creamMat);
  dcCushion.position.y = 0.465;
  const dcBack = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.32, 0.045, 2, 0.02), oakMat);
  dcBack.position.set(0, 0.64, 0.16);
  [-0.15, 0.15].forEach((cx) => {
    [-0.14, 0.14].forEach((cz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.42, 7), oakMat);
      leg.position.set(cx, 0.21, cz);
      deskChair.add(leg);
    });
  });
  deskChair.add(dcSeat, dcCushion, dcBack);
  studyDeskGroup.add(deskChair);
  staticPropsDecor.add(studyDeskGroup);

  const storybook = new THREE.Group();
  storybook.position.set(0.92, 0.785, 3.52);
  storybook.rotation.y = Math.PI + 0.12;
  const pageMat = new THREE.MeshLambertMaterial({ color: '#fbf7ee' });
  const bookCover = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.025, 0.3, 2, 0.008), new THREE.MeshLambertMaterial({ color: '#b57459' }));
  const pageLeft = new THREE.Mesh(new RoundedBoxGeometry(0.185, 0.03, 0.27, 2, 0.008), pageMat);
  pageLeft.position.set(-0.095, 0.015, 0);
  pageLeft.rotation.z = 0.06;
  const pageRight = new THREE.Mesh(new RoundedBoxGeometry(0.185, 0.03, 0.27, 2, 0.008), pageMat);
  pageRight.position.set(0.095, 0.015, 0);
  pageRight.rotation.z = -0.06;
  storybook.add(bookCover, pageLeft, pageRight);
  batchLocalPivot(storybook);
  storybook.matrixAutoUpdate = false;
  storybook.updateMatrix();

  // 可向北滑出的客卧1原木书桌顶层抽屉（世界坐标 0.42, 0.56, 3.28，旋转 π 朝向北侧）
  const deskDrawerPivot = new THREE.Group();
  deskDrawerPivot.position.set(0.42, 0.56, 3.28);
  deskDrawerPivot.rotation.y = Math.PI;
  const drawerStatic = new THREE.Group();
  const drawerTray = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.13, 0.44, 2, 0.015), oakMat);
  drawerTray.position.set(0, 0, -0.2);
  const drawerFace = createFramedDoorPanel(0.36, 0.165, 0.032, oakMat, creamMat, brassMat, 1, true);
  drawerFace.position.set(0, 0, 0.028);
  drawerStatic.add(drawerTray, drawerFace);
  batchLocalPivot(drawerStatic);
  deskDrawerPivot.add(drawerStatic);

  const deskGiftBuilt = createGiftBoxMesh(0.24, 0.11, 0.2, '#f9efe2', '#b84752');
  deskGiftBuilt.root.position.set(0, 0.03, -0.15);
  deskDrawerPivot.add(deskGiftBuilt.root);

  group.add(storybook, deskDrawerPivot);
  addCol('study-desk', 0.76, 3.54, 1.16, 0.58);
  addCol('study-chair', 0.94, 3.12, 0.42, 0.4);

  // 10. 复古意式咖啡机（置于厨房西侧橱柜南端台面上 -6.44, 0.9, -1.78，朝东面对厨房中心）
  const coffeeMachine = new THREE.Group();
  coffeeMachine.position.set(-6.44, 0.9, -1.78);
  coffeeMachine.rotation.y = Math.PI / 2;
  const cmStatic = new THREE.Group();
  const cmBody = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.42, 0.34, 2, 0.04), creamMat);
  cmBody.position.y = 0.21;
  cmBody.castShadow = true;
  const cmHead = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.1, 0.36, 2, 0.03), whiteMat);
  cmHead.position.set(0, 0.37, 0.04);
  const cmTray = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.04, 0.18, 2, 0.01), metalMat);
  cmTray.position.set(0, 0.02, 0.16);
  const cmGroupHead = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.05, 9), metalMat);
  cmGroupHead.position.set(0, 0.28, 0.15);
  const portafilter = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 7), darkWoodMat);
  portafilter.rotation.x = Math.PI / 2;
  portafilter.position.set(0, 0.26, 0.23);
  const cmGauge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 10), metalMat);
  cmGauge.rotation.x = Math.PI / 2;
  cmGauge.position.set(0.09, 0.37, 0.22);
  const cmLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), new THREE.MeshBasicMaterial({ color: '#ffbd69' }));
  cmLed.position.set(-0.09, 0.37, 0.222);
  cmStatic.add(cmBody, cmHead, cmTray, cmGroupHead, portafilter, cmGauge, cmLed);
  batchLocalPivot(cmStatic);
  cmStatic.matrixAutoUpdate = false;
  cmStatic.updateMatrix();
  const coffeeMugOnTray = createHeldCoffeeCup();
  coffeeMugOnTray.position.set(0, 0.04, 0.16);
  coffeeMachine.add(cmStatic, coffeeMugOnTray);
  group.add(coffeeMachine);

  // 11. 餐厅橡木长餐桌、南北四把软垫餐椅（呼应酷家乐平面图）与 5 支蜡烛生日蛋糕（-2.90, 0, 1.68）
  const diningGroup = new THREE.Group();
  diningGroup.position.set(-2.9, 0, 1.68);
  const dTableTop = new THREE.Mesh(new RoundedBoxGeometry(1.22, 0.06, 0.86, 2, 0.03), whiteMat);
  dTableTop.position.y = 0.74;
  dTableTop.castShadow = true;
  dTableTop.receiveShadow = true;
  const dApron = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.055, 0.68), oakMat);
  dApron.position.y = 0.69;
  diningGroup.add(dTableTop, dApron);
  [
    [-0.5, -0.32],
    [0.5, -0.32],
    [-0.5, 0.32],
    [0.5, 0.32]
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.71, 9), oakMat);
    leg.position.set(lx, 0.355, lz);
    diningGroup.add(leg);
  });

  // 南北两侧各 2 把软垫餐椅（与酷家乐 2D 平面图完全一致，东西两侧留足过道）
  const chairSpecs: Array<[number, number, number]> = [
    [-0.32, -0.58, 0],
    [0.32, -0.58, 0],
    [-0.32, 0.58, Math.PI],
    [0.32, 0.58, Math.PI]
  ];
  chairSpecs.forEach(([cx, cz, ry]) => {
    const ch = new THREE.Group();
    ch.position.set(cx, 0, cz);
    ch.rotation.y = ry;
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.045, 0.4, 2, 0.02), oakMat);
    seat.position.y = 0.425;
    seat.castShadow = true;
    const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.04, 0.34, 2, 0.018), creamMat);
    cushion.position.y = 0.46;
    const backTop = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.14, 0.045, 2, 0.018), oakMat);
    backTop.position.set(0, 0.78, -0.17);
    [-0.15, 0.15].forEach((bx) => {
      const stile = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 7), oakMat);
      stile.position.set(bx, 0.62, -0.17);
      ch.add(stile);
    });
    [-0.15, 0.15].forEach((lx) => {
      [-0.15, 0.15].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.41, 7), darkWoodMat);
        leg.position.set(lx, 0.205, lz);
        ch.add(leg);
      });
    });
    ch.add(seat, cushion, backTop);
    diningGroup.add(ch);
  });

  [
    [-0.4, 0.16],
    [0.4, -0.16]
  ].forEach(([px, pz]) => {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.02, 14), creamMat);
    plate.position.set(px, 0.782, pz);
    const mug = createHeldCoffeeCup();
    mug.position.set(px + 0.12, 0.778, pz - 0.06);
    diningGroup.add(plate, mug);
  });
  const diningFlower = createMiniTablePlant(0.75, true);
  diningFlower.position.set(-0.44, 0.77, -0.24);
  diningGroup.add(diningFlower);
  staticPropsDecor.add(diningGroup);

  group.add(batchStaticMeshes(staticPropsDecor, 'PropsDecor'));

  // 生日蛋糕本体（-2.90, 0.78, 1.68）
  const birthdayCake = new THREE.Group();
  birthdayCake.position.set(-2.9, 0.78, 1.68);
  const cakeStatic = new THREE.Group();
  const cakeStand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 0.08, 16), whiteMat);
  cakeStand.position.y = 0.04;
  const cakeCreamMat = new THREE.MeshLambertMaterial({ color: '#fcf3e6' });
  const cakeBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.13, 18), cakeCreamMat);
  cakeBottom.position.y = 0.145;
  cakeBottom.castShadow = true;
  const cakeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.1, 18), cakeCreamMat);
  cakeTop.position.y = 0.26;
  cakeTop.castShadow = true;
  cakeStatic.add(cakeStand, cakeBottom, cakeTop);

  const pearlMat = new THREE.MeshLambertMaterial({ color: '#fffaf3' });
  for (let i = 0; i < 12; i += 1) {
    const ang = (i / 12) * Math.PI * 2;
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), pearlMat);
    pearl.position.set(Math.cos(ang) * 0.215, 0.09, Math.sin(ang) * 0.215);
    cakeStatic.add(pearl);
  }

  const strawberryMat = new THREE.MeshLambertMaterial({ color: '#d84752' });
  for (let i = 0; i < 6; i += 1) {
    const ang = (i / 6) * Math.PI * 2;
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 6), strawberryMat);
    berry.position.set(Math.cos(ang) * 0.175, 0.22, Math.sin(ang) * 0.175);
    cakeStatic.add(berry);
  }

  const candleFlames: THREE.Mesh[] = [];
  const candleMats = ['#f4a29e', '#f7cf86', '#98c4b6'].map((hex) => new THREE.MeshLambertMaterial({ color: hex }));
  const flameGeo = new THREE.SphereGeometry(0.016, 7, 6);
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffcb6b' });
  for (let i = 0; i < 5; i += 1) {
    const ang = (i / 5) * Math.PI * 2;
    const cx = Math.cos(ang) * 0.082;
    const cz = Math.sin(ang) * 0.082;
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 7), candleMats[i % candleMats.length]);
    candle.position.set(cx, 0.365, cz);
    cakeStatic.add(candle);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.scale.set(0.7, 1.55, 0.7);
    flame.position.set(cx, 0.44, cz);
    candleFlames.push(flame);
    birthdayCake.add(flame);
  }
  batchLocalPivot(cakeStatic);
  cakeStatic.matrixAutoUpdate = false;
  cakeStatic.updateMatrix();
  birthdayCake.add(cakeStatic);

  const cakeLight = new THREE.PointLight('#ffb75e', 0.85, 6.2, 1.6);
  cakeLight.position.set(0, 0.52, 0);
  birthdayCake.add(cakeLight);

  group.add(birthdayCake);
  addCol('dining-table', -2.9, 1.68, 1.24, 1.58);

  return {
    group,
    colliders,
    wardrobeDoors: { leftPivot: leftDoorPivot, rightPivot: rightDoorPivot },
    deskDrawerPivot,
    giftLids: {
      living: livingGiftBuilt.lidPivot,
      wardrobe: wardrobeGiftBuilt.lidPivot,
      desk: deskGiftBuilt.lidPivot
    },
    giftGlowMats: {
      living: livingGiftBuilt.glowMat,
      wardrobe: wardrobeGiftBuilt.glowMat,
      desk: deskGiftBuilt.glowMat
    },
    lamps: {
      livingLight: livingLampLight,
      livingShadeMat,
      bedsideLight,
      bedsideShadeMat
    },
    tvScreenMat,
    tvTextures: { off: tvOffTex, on: tvOnTex },
    backpackOnStool,
    coffeeMugOnTray,
    candleFlames,
    cakeLight,
    seatAnchors: {
      sofaPos: new THREE.Vector3(-1.56, 0.42, -2.35),
      sofaYaw: -Math.PI / 2,
      sofaStandPos: new THREE.Vector3(-2.22, 0, -2.35),
      cakePos: new THREE.Vector3(-2.58, 0.44, 1.1),
      cakeYaw: 0,
      cakeStandPos: new THREE.Vector3(-2.58, 0, 0.42)
    },
    propRoots: {
      flowerStand,
      sofa,
      livingGift: livingGiftBuilt.root,
      livingLamp,
      livingTv,
      wardrobe,
      wardrobeGift: wardrobeGiftBuilt.root,
      backpack: backpackRoot,
      bedsideLamp,
      storybook,
      deskDrawer: deskDrawerPivot,
      deskGift: deskGiftBuilt.root,
      coffeeMachine,
      birthdayCake
    }
  };
}
