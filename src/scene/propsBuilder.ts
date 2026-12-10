import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { BouquetOption, ColliderBox } from '../types';
import { batchLocalPivot, batchStaticMeshes } from './batching';
import {
  createBanknote50Texture,
  createFabricTexture,
  createFridgeMagnetsAtlasTexture,
  createTvScreenTexture,
  type FridgeMagnetCityId
} from './textures';

/** 跨道具复用的轻量材质缓存，便于合批器将相同材质的装饰件合并为单次绘制调用 */
const sharedBouquetPaperMat = new THREE.MeshLambertMaterial({ color: '#e9dac5' });
const sharedBouquetRibbonMat = new THREE.MeshLambertMaterial({ color: '#c85a53' });
const sharedLeafMat = new THREE.MeshLambertMaterial({ color: '#5b8451' });
const sharedCeramicMat = new THREE.MeshLambertMaterial({ color: '#fbf8f2' });
const sharedCoffeeMat = new THREE.MeshLambertMaterial({ color: '#7d4f32' });
const sharedMiniPotMat = new THREE.MeshLambertMaterial({ color: '#d8cab8' });
const sharedMiniFlowerMat = new THREE.MeshLambertMaterial({ color: '#e99882' });
const sharedPleatMat = new THREE.MeshLambertMaterial({ color: '#efe5d4' });

/** 卫生间淋浴出水动画节点句柄（InstancedMesh 合批水柱降低 Draw Calls） */
export interface ShowerWaterRig {
  root: THREE.Group;
  streamsGroup: THREE.Group;
  dropletInstanced: THREE.InstancedMesh;
  dropletSpecs: Array<{ x: number; z: number; phase: number; speed: number }>;
  ripples: THREE.Mesh[];
}

/** 场景全部交互道具与动态动画控制器句柄 */
export interface PropsBuildResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  wardrobeDoors: { leftPivot: THREE.Group; rightPivot: THREE.Group };
  guest1WardrobeDoors: { leftPivot: THREE.Group; rightPivot: THREE.Group };
  guest2WardrobeDoors: { leftPivot: THREE.Group; rightPivot: THREE.Group };
  deskDrawerPivot: THREE.Group;
  masterNightstandDrawerPivot: THREE.Group;
  balconyDrawerPivot: THREE.Group;
  lollipopWrapper: THREE.Group;
  lollipopCandy: THREE.Group;
  showers: {
    guest: ShowerWaterRig;
    master: ShowerWaterRig;
  };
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
  livingLuluPivot: THREE.Group;
  deskPerfumePivot: THREE.Group;
  lamps: {
    livingLight: THREE.PointLight;
    livingShadeMat: THREE.MeshStandardMaterial;
    bedsideLight: THREE.PointLight;
    bedsideShadeMat: THREE.MeshStandardMaterial;
    bedsideWallGlowMat: THREE.MeshStandardMaterial;
    bedsideWallBeamMat: THREE.MeshBasicMaterial;
  };
  tvScreenMat: THREE.MeshStandardMaterial;
  tvTextures: { off: THREE.CanvasTexture; on: THREE.CanvasTexture };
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
    masterBedPos: THREE.Vector3;
    masterBedYaw: number;
    masterBedStandPos: THREE.Vector3;
  };
  propRoots: {
    flowerStand: THREE.Group;
    sofa: THREE.Group;
    livingGift: THREE.Group;
    livingLamp: THREE.Group;
    livingTv: THREE.Group;
    wardrobe: THREE.Group;
    wardrobeGift: THREE.Group;
    guest1Wardrobe: THREE.Group;
    guest2Wardrobe: THREE.Group;
    bedsideLamp: THREE.Group;
    masterNightstand: THREE.Group;
    masterBed: THREE.Group;
    guestShower: THREE.Group;
    masterShower: THREE.Group;
    balconyCabinet: THREE.Group;
    deskDrawer: THREE.Group;
    deskGift: THREE.Group;
    coffeeMachine: THREE.Group;
    fridgeMagnets: THREE.Group;
    birthdayCake: THREE.Group;
  };
}

const showerDummyMat = new THREE.Matrix4();

/** 每帧更新淋浴水流下落水柱（单 InstancedMesh 批渲染）与地面涟漪动画 */
export function updateShowerWaterRig(rig: ShowerWaterRig, active: boolean, dt: number, elapsedSec: number): void {
  rig.streamsGroup.visible = active;
  if (!active) {
    return;
  }
  rig.dropletSpecs.forEach((drop, idx) => {
    drop.phase = (drop.phase + dt * drop.speed) % 1;
    const y = 1.94 - drop.phase * 1.88;
    showerDummyMat.makeTranslation(drop.x, y, drop.z);
    rig.dropletInstanced.setMatrixAt(idx, showerDummyMat);
  });
  rig.dropletInstanced.instanceMatrix.needsUpdate = true;
  rig.ripples.forEach((ring, idx) => {
    const t = (elapsedSec * 1.6 + idx * 0.5) % 1;
    const scale = 0.55 + t * 1.35;
    ring.scale.set(scale, scale, 1);
    (ring.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.45;
  });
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

/** 创建口含棒棒糖模型（糖果含在口腔内，仅露出自然往前往下伸出的白色糖棍） */
export function createMouthLollipopMesh(): THREE.Group {
  const lollipop = new THREE.Group();
  const stickMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });

  // 白色纸棍从口腔内侧（z = -0.02）平滑伸出至口外（z = +0.14），末端配圆润收口
  const stickLen = 0.16;
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, stickLen, 8), stickMat);
  stick.rotation.x = Math.PI / 2;
  stick.position.set(0, 0, stickLen / 2 - 0.02);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6), stickMat);
  tip.position.set(0, 0, stickLen - 0.02);

  lollipop.add(stick, tip);
  batchLocalPivot(lollipop);
  return lollipop;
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

/** 创建客卧书桌抽屉内的白金翻盖 Dior 真我香水礼盒（默认合盖平放，开盒后细颈水滴瓶身优雅立起） */
function createDiorPerfumeGiftMesh(): { root: THREE.Group; lidPivot: THREE.Group; perfumePivot: THREE.Group; glowMat: THREE.MeshBasicMaterial } {
  const root = new THREE.Group();
  const w = 0.24;
  const baseH = 0.082;
  const d = 0.2;
  const wallT = 0.014;

  const boxMat = new THREE.MeshLambertMaterial({ color: '#fdfaf4' });
  const cushionMat = new THREE.MeshLambertMaterial({ color: '#f9ece4' });
  const goldRibbonMat = new THREE.MeshStandardMaterial({ color: '#dfb860', roughness: 0.26, metalness: 0.78 });
  const bottleGoldMat = new THREE.MeshStandardMaterial({
    color: '#e5be62',
    emissive: '#543a0a',
    emissiveIntensity: 0.16,
    roughness: 0.2,
    metalness: 0.86
  });
  const perfumeGlassMat = new THREE.MeshStandardMaterial({
    color: '#f5d284',
    emissive: '#6e4d12',
    emissiveIntensity: 0.16,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.88
  });
  const crystalCapMat = new THREE.MeshStandardMaterial({
    color: '#f7fbff',
    roughness: 0.06,
    metalness: 0.15,
    transparent: true,
    opacity: 0.74
  });

  // 1. 象牙白鎏金丝带中空香水礼盒箱体
  const baseGroup = new THREE.Group();
  const bot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.014, d), boxMat);
  bot.position.y = 0.007;
  const liner = new THREE.Mesh(new THREE.BoxGeometry(w - wallT * 2, 0.01, d - wallT * 2), cushionMat);
  liner.position.y = 0.018;
  const wFront = new THREE.Mesh(new THREE.BoxGeometry(w, baseH, wallT), boxMat);
  wFront.position.set(0, baseH / 2, d / 2 - wallT / 2);
  wFront.castShadow = true;
  const wBack = wFront.clone();
  wBack.position.z = -d / 2 + wallT / 2;
  const wLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, baseH, d - wallT * 2), boxMat);
  wLeft.position.set(-w / 2 + wallT / 2, baseH / 2, 0);
  const wRight = wLeft.clone();
  wRight.position.x = w / 2 - wallT / 2;
  const rFront = new THREE.Mesh(new THREE.BoxGeometry(0.032, baseH + 0.002, 0.005), goldRibbonMat);
  rFront.position.set(0, baseH / 2, d / 2 + 0.002);
  const rBack = rFront.clone();
  rBack.position.z = -d / 2 - 0.002;
  const rLeft = new THREE.Mesh(new THREE.BoxGeometry(0.005, baseH + 0.002, 0.032), goldRibbonMat);
  rLeft.position.set(-w / 2 - 0.002, baseH / 2, 0);
  const rRight = rLeft.clone();
  rRight.position.x = w / 2 + 0.002;
  baseGroup.add(bot, liner, wFront, wBack, wLeft, wRight, rFront, rBack, rLeft, rRight);
  batchLocalPivot(baseGroup);
  root.add(baseGroup);

  // 2. 经典 Dior 真我香水（J'adore）水滴形金液瓶身 + 细密金色环纹长颈 + 透明水晶圆球盖
  const perfumePivot = new THREE.Group();
  // 默认平躺收纳在礼盒中避免穿透盒盖，开盖后优雅竖立升出展示
  perfumePivot.position.set(0.045, 0.045, 0);
  perfumePivot.rotation.z = Math.PI / 2;
  perfumePivot.scale.setScalar(0.66);

  const bodyPoints = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.028, 0.003),
    new THREE.Vector2(0.038, 0.02),
    new THREE.Vector2(0.042, 0.048),
    new THREE.Vector2(0.036, 0.078),
    new THREE.Vector2(0.025, 0.098),
    new THREE.Vector2(0.001, 0.1)
  ];
  const bottleBody = new THREE.Mesh(new THREE.LatheGeometry(bodyPoints, 18), perfumeGlassMat);
  bottleBody.castShadow = true;

  const neckPoints = [
    new THREE.Vector2(0.024, 0.097),
    new THREE.Vector2(0.017, 0.122),
    new THREE.Vector2(0.011, 0.155),
    new THREE.Vector2(0.01, 0.172),
    new THREE.Vector2(0.018, 0.184),
    new THREE.Vector2(0.001, 0.185)
  ];
  const bottleNeck = new THREE.Mesh(new THREE.LatheGeometry(neckPoints, 16), bottleGoldMat);
  perfumePivot.add(bottleBody, bottleNeck);

  // 细颈外圈标志性精致金色环纹
  [0.108, 0.12, 0.132, 0.144, 0.156, 0.168].forEach((ry, idx) => {
    const r = 0.021 - idx * 0.0018;
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0022, 6, 16), bottleGoldMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = ry;
    perfumePivot.add(collarRing);
  });

  // 顶部透明水晶圆球瓶盖，并合批香水瓶不透明金属件降低绘制调用
  const crystalOrb = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 12), crystalCapMat);
  crystalOrb.position.y = 0.202;
  perfumePivot.add(crystalOrb);
  batchLocalPivot(perfumePivot);
  root.add(perfumePivot);

  // 3. 白金丝带蝴蝶结铰链盒盖
  const lidH = 0.032;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, baseH, -d / 2);
  const lidOffset = new THREE.Group();
  lidOffset.position.set(0, 0, d / 2);
  const lidBox = new THREE.Mesh(new RoundedBoxGeometry(w + 0.016, lidH, d + 0.016, 2, 0.01), boxMat);
  lidBox.position.y = lidH / 2;
  const lidRibA = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, lidH + 0.003, 0.032), goldRibbonMat);
  lidRibA.position.y = lidH / 2;
  const lidRibB = new THREE.Mesh(new THREE.BoxGeometry(0.032, lidH + 0.003, d + 0.02), goldRibbonMat);
  lidRibB.position.y = lidH / 2;
  const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 10), goldRibbonMat);
  bowL.position.set(-0.024, lidH + 0.012, 0);
  bowL.rotation.set(0.35, 0.25, 0.42);
  const bowR = bowL.clone();
  bowR.position.x = 0.024;
  bowR.rotation.set(0.35, -0.25, -0.42);
  lidOffset.add(lidBox, lidRibA, lidRibB, bowL, bowR);
  lidPivot.add(lidOffset);
  batchLocalPivot(lidPivot);
  root.add(lidPivot);

  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffe5a3', transparent: true, opacity: 0, depthWrite: false });
  const glowOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), glowMat);
  glowOrb.position.set(0, 0.14, 0);
  root.add(glowOrb);

  return { root, lidPivot, perfumePivot, glowMat };
}

/** 创建客厅默认合上的红丝带礼物盒，内藏 3D 蓝被窝水豚噜噜（按 E 翻盖后水豚噜噜顺势升出礼盒） */
function createCapybaraLuluGiftMesh(): { root: THREE.Group; lidPivot: THREE.Group; luluPivot: THREE.Group; glowMat: THREE.MeshBasicMaterial } {
  const root = new THREE.Group();
  const w = 0.38;
  const baseH = 0.17;
  const d = 0.34;
  const wallT = 0.022;

  // 1. 中空礼盒下箱体（四壁 + 盒底 + 柔粉内衬 + 外侧红丝带），默认完整包裹水豚噜噜
  const boxMat = new THREE.MeshLambertMaterial({ color: '#faf7f2' });
  const ribbonMat = new THREE.MeshLambertMaterial({ color: '#c8424d' });
  const boxInnerMat = new THREE.MeshLambertMaterial({ color: '#fbe6ec' });
  const baseGroup = new THREE.Group();

  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), boxMat);
  floorSlab.position.y = 0.01;
  floorSlab.receiveShadow = true;
  const innerLiner = new THREE.Mesh(new THREE.BoxGeometry(w - wallT * 2, 0.012, d - wallT * 2), boxInnerMat);
  innerLiner.position.y = 0.024;
  const wallFront = new THREE.Mesh(new THREE.BoxGeometry(w, baseH, wallT), boxMat);
  wallFront.position.set(0, baseH / 2, d / 2 - wallT / 2);
  wallFront.castShadow = true;
  const wallBack = wallFront.clone();
  wallBack.position.z = -d / 2 + wallT / 2;
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(wallT, baseH, d - wallT * 2), boxMat);
  wallLeft.position.set(-w / 2 + wallT / 2, baseH / 2, 0);
  wallLeft.castShadow = true;
  const wallRight = wallLeft.clone();
  wallRight.position.x = w / 2 - wallT / 2;

  const ribFront = new THREE.Mesh(new THREE.BoxGeometry(0.056, baseH + 0.002, 0.006), ribbonMat);
  ribFront.position.set(0, baseH / 2, d / 2 + 0.002);
  const ribBack = ribFront.clone();
  ribBack.position.z = -d / 2 - 0.002;
  const ribLeft = new THREE.Mesh(new THREE.BoxGeometry(0.006, baseH + 0.002, 0.056), ribbonMat);
  ribLeft.position.set(-w / 2 - 0.002, baseH / 2, 0);
  const ribRight = ribLeft.clone();
  ribRight.position.x = w / 2 + 0.002;

  baseGroup.add(floorSlab, innerLiner, wallFront, wallBack, wallLeft, wallRight, ribFront, ribBack, ribLeft, ribRight);
  batchLocalPivot(baseGroup);
  root.add(baseGroup);

  // 2. 盒内水豚噜噜毛绒挂件本体（默认收纳于盒内缩放 0.68 避免穿透盒盖，开盖后流畅升起展示）
  const luluPivot = new THREE.Group();
  luluPivot.position.set(0, 0.015, 0);
  luluPivot.scale.setScalar(0.68);
  const luluGroup = new THREE.Group();

  const blueBlanketMat = new THREE.MeshLambertMaterial({ color: '#79b0eb' });
  const blueRimMat = new THREE.MeshLambertMaterial({ color: '#699fde' });
  const pinkPadMat = new THREE.MeshLambertMaterial({ color: '#f9d7df' });
  const yellowFurMat = new THREE.MeshLambertMaterial({ color: '#f8d367' });
  const snoutMat = new THREE.MeshLambertMaterial({ color: '#ee9b58' });
  const darkEyeMat = new THREE.MeshLambertMaterial({ color: '#1d222c' });
  const eyeRimMat = new THREE.MeshLambertMaterial({ color: '#dbe9fa' });
  const mouthMat = new THREE.MeshLambertMaterial({ color: '#6b2f21' });
  const tangerineMat = new THREE.MeshLambertMaterial({ color: '#f39c44' });
  const leafGreenMat = new THREE.MeshLambertMaterial({ color: '#78b848' });
  const claspGoldMat = new THREE.MeshStandardMaterial({ color: '#d9ae4c', roughness: 0.24, metalness: 0.85 });

  // 蓝边粉芯毛绒小睡垫
  const padOuter = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.024, 0.21, 3, 0.012), blueRimMat);
  padOuter.position.set(0.01, 0.012, 0);
  padOuter.castShadow = true;
  const padPink = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.022, 0.17, 2, 0.01), pinkPadMat);
  padPink.position.set(-0.005, 0.018, 0);
  luluGroup.add(padOuter, padPink);

  // 软乎乎的天蓝色半圆小被窝（包裹右侧身体）
  const blanketDome = new THREE.Mesh(new THREE.SphereGeometry(0.102, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), blueBlanketMat);
  blanketDome.scale.set(1.05, 1.08, 0.96);
  blanketDome.position.set(0.055, 0.022, 0);
  blanketDome.castShadow = true;
  const blanketCuff = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.016, 8, 16, Math.PI), blueBlanketMat);
  blanketCuff.rotation.y = Math.PI / 2;
  blanketCuff.position.set(-0.018, 0.028, 0);
  luluGroup.add(blanketDome, blanketCuff);

  // 被窝表面点缀的刺绣小橘子与小绿叶
  [
    [0.05, 0.118, 0.048],
    [0.105, 0.095, -0.042],
    [0.02, 0.078, 0.082],
    [0.125, 0.072, 0.036]
  ].forEach(([ox, oy, oz]) => {
    const miniOrange = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), tangerineMat);
    miniOrange.scale.set(1, 0.85, 1);
    miniOrange.position.set(ox, oy, oz);
    const miniLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.005, 0.008), leafGreenMat);
    miniLeaf.position.set(ox - 0.012, oy + 0.006, oz + 0.004);
    miniLeaf.rotation.z = 0.4;
    luluGroup.add(miniOrange, miniLeaf);
  });

  // 歪头钻出被窝的胖嘟嘟鹅黄色水豚脑袋
  const headGroup = new THREE.Group();
  headGroup.position.set(-0.056, 0.092, 0.004);
  headGroup.rotation.z = 0.18;
  headGroup.rotation.y = 0.22;

  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 12), yellowFurMat);
  headSphere.scale.set(1.08, 0.94, 0.98);
  headSphere.castShadow = true;
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), snoutMat);
  snout.scale.set(0.95, 0.82, 0.86);
  snout.position.set(-0.022, -0.016, 0.045);
  const mouthDot = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), mouthMat);
  mouthDot.scale.set(0.7, 1.15, 0.5);
  mouthDot.position.set(-0.032, -0.024, 0.088);

  [
    [-0.012, 0.026, 0.06],
    [-0.056, -0.012, 0.048]
  ].forEach(([ex, ey, ez]) => {
    const rim = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), eyeRimMat);
    rim.scale.set(1.1, 0.65, 0.5);
    rim.position.set(ex, ey, ez - 0.002);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 8, 6), darkEyeMat);
    eye.scale.set(1.05, 0.58, 0.5);
    eye.position.set(ex, ey + 0.001, ez + 0.002);
    headGroup.add(rim, eye);
  });

  const earTop = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), yellowFurMat);
  earTop.scale.set(0.9, 1.1, 0.6);
  earTop.position.set(0.022, 0.068, -0.01);
  const earSide = earTop.clone();
  earSide.position.set(-0.062, -0.035, -0.02);
  earSide.rotation.z = 1.1;

  const paw = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), yellowFurMat);
  paw.scale.set(1.15, 0.82, 0.88);
  paw.position.set(0.038, -0.052, 0.036);

  const headOrange = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), tangerineMat);
  headOrange.scale.set(1.06, 0.92, 1.0);
  headOrange.position.set(-0.072, 0.052, 0.005);
  headOrange.castShadow = true;
  const headLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), leafGreenMat);
  headLeaf.scale.set(1.4, 0.45, 0.72);
  headLeaf.position.set(-0.105, 0.062, 0.008);
  headLeaf.rotation.z = 0.42;

  headGroup.add(headSphere, snout, mouthDot, earTop, earSide, paw, headOrange, headLeaf);
  luluGroup.add(headGroup);

  const ringLoop = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 8, 16), claspGoldMat);
  ringLoop.position.set(-0.108, 0.175, -0.015);
  ringLoop.scale.set(0.75, 1.25, 1);
  const smallRing = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0035, 8, 14), claspGoldMat);
  smallRing.position.set(-0.108, 0.215, -0.015);
  const claspBody = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.044, 0.01, 2, 0.004), claspGoldMat);
  claspBody.position.set(-0.108, 0.248, -0.015);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), claspGoldMat);
  bell.position.set(-0.125, 0.068, -0.015);
  luluGroup.add(ringLoop, smallRing, claspBody, bell);

  batchLocalPivot(luluGroup);
  luluPivot.add(luluGroup);
  root.add(luluPivot);

  // 3. 完整红丝带蝴蝶结铰链盒盖（默认完全盖紧礼盒，按 E 后向后翻开）
  const lidH = 0.072;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, baseH, -d / 2);
  const lidOffset = new THREE.Group();
  lidOffset.position.set(0, 0, d / 2);

  const lidBox = new THREE.Mesh(new RoundedBoxGeometry(w + 0.028, lidH, d + 0.028, 2, 0.016), boxMat);
  lidBox.position.y = lidH / 2;
  lidBox.castShadow = true;
  const lidRibA = new THREE.Mesh(new THREE.BoxGeometry(w + 0.036, lidH + 0.004, 0.056), ribbonMat);
  lidRibA.position.y = lidH / 2;
  const lidRibB = new THREE.Mesh(new THREE.BoxGeometry(0.056, lidH + 0.004, d + 0.036), ribbonMat);
  lidRibB.position.y = lidH / 2;
  const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.013, 6, 12), ribbonMat);
  bowL.position.set(-0.044, lidH + 0.02, 0);
  bowL.rotation.set(0.35, 0.25, 0.42);
  const bowR = bowL.clone();
  bowR.position.x = 0.044;
  bowR.rotation.set(0.35, -0.25, -0.42);
  const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), ribbonMat);
  bowCenter.position.y = lidH + 0.018;
  lidOffset.add(lidBox, lidRibA, lidRibB, bowL, bowR, bowCenter);

  lidPivot.add(lidOffset);
  batchLocalPivot(lidPivot);
  root.add(lidPivot);

  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffe29c', transparent: true, opacity: 0, depthWrite: false });
  const glowOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), glowMat);
  glowOrb.position.set(0, 0.21, 0);
  root.add(glowOrb);

  return { root, lidPivot, luluPivot, glowMat };
}

/** 创建主卧衣柜内的深红丝绒戒指盒与光泽金色素圈戒指（盒盖可铰链翻开展示戒指） */
function createRingBoxMesh(): { root: THREE.Group; lidPivot: THREE.Group; glowMat: THREE.MeshBasicMaterial } {
  const root = new THREE.Group();
  const w = 0.24;
  const h = 0.17;
  const d = 0.24;

  const velvetOuterMat = new THREE.MeshLambertMaterial({ color: '#6f1a29' });
  const velvetInnerMat = new THREE.MeshLambertMaterial({ color: '#8a2335' });
  const slotMat = new THREE.MeshLambertMaterial({ color: '#390b14' });
  const satinLiningMat = new THREE.MeshLambertMaterial({ color: '#faf3e6' });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: '#e5c16c', roughness: 0.24, metalness: 0.82 });
  const pureGoldRingMat = new THREE.MeshStandardMaterial({
    color: '#f7cb57',
    emissive: '#6e4908',
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.92
  });

  // 下半部丝绒戒指盒底座、金色开合按扣与内衬丝绒戒托槽
  const baseGroup = new THREE.Group();
  const lowerBox = new THREE.Mesh(new RoundedBoxGeometry(w, h * 0.62, d, 3, 0.018), velvetOuterMat);
  lowerBox.position.y = h * 0.31;
  lowerBox.castShadow = true;
  lowerBox.receiveShadow = true;
  const goldRim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.006, 0.012, d + 0.006), goldTrimMat);
  goldRim.position.y = h * 0.61;
  const frontClasp = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.022, 0.016, 2, 0.005), goldTrimMat);
  frontClasp.position.set(0, h * 0.58, d / 2 + 0.006);
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(w - 0.036, 0.024, d - 0.036, 2, 0.01), velvetInnerMat);
  cushion.position.y = h * 0.62;
  const ringSlot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.016), slotMat);
  ringSlot.position.set(0, h * 0.695, 0);

  // 端立于戒托中央的亮泽金色素圈戒指（素雅饱满圆环）
  const goldRing = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0115, 16, 32), pureGoldRingMat);
  goldRing.position.set(0, h * 0.72 + 0.026, 0);
  goldRing.rotation.y = 0.28;
  goldRing.castShadow = true;

  baseGroup.add(lowerBox, goldRim, frontClasp, cushion, ringSlot, goldRing);
  batchLocalPivot(baseGroup);
  root.add(baseGroup);

  // 带后侧铰链与米白缎面内衬的可翻开丝绒戒指盒盖
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, h * 0.62, -d / 2);
  const lidOffset = new THREE.Group();
  lidOffset.position.set(0, 0, d / 2);
  const lidShell = new THREE.Mesh(new RoundedBoxGeometry(w + 0.008, h * 0.38, d + 0.008, 3, 0.02), velvetOuterMat);
  lidShell.position.y = h * 0.19;
  const lidLining = new THREE.Mesh(new THREE.BoxGeometry(w - 0.034, 0.014, d - 0.034), satinLiningMat);
  lidLining.position.y = 0.009;
  lidOffset.add(lidShell, lidLining);
  lidPivot.add(lidOffset);
  batchLocalPivot(lidPivot);
  root.add(lidPivot);

  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffe18c', transparent: true, opacity: 0, depthWrite: false });
  const glowOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), glowMat);
  glowOrb.position.set(0, h * 0.82, 0);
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

  const oakMat = new THREE.MeshLambertMaterial({ color: '#cfa575' });
  const darkWoodMat = new THREE.MeshLambertMaterial({ color: '#8d6746' });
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
  // 从西侧面向花架时，左→中→右依次对应 A 红玫瑰 / B 向日葵 / C 蓝绣球
  (['hydrangea', 'sunflower', 'rose'] as const).forEach((type, idx) => {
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

  const livingGiftBuilt = createCapybaraLuluGiftMesh();
  livingGiftBuilt.root.position.set(-2.82, 0.418, -2.18);
  livingGiftBuilt.root.rotation.y = 1.05;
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

  const wardrobeGiftBuilt = createRingBoxMesh();
  wardrobeGiftBuilt.root.position.set(0.28, 0.14, 0.04);
  wardrobe.add(wardrobeGiftBuilt.root);
  group.add(wardrobe);
  addCol('wardrobe', 3.41, 1.81, 0.58, 2.48);

  // 7. 主卧两侧床头柜与床头灯：进门左手边（北侧 z = 0.06）改为长方形白色垂直下照壁挂灯；右手边（南侧 z = 2.42）保留暖光吊灯
  const bedsideLamp = new THREE.Group();
  bedsideLamp.position.set(6.14, 0, 1.24);
  const bedsideShadeMat = new THREE.MeshStandardMaterial({ color: '#faf2e6', emissive: '#ffcc80', emissiveIntensity: 0.55, roughness: 0.55 });
  const wallLampBodyMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const bedsideWallGlowMat = new THREE.MeshStandardMaterial({ color: '#fff8eb', emissive: '#ffd592', emissiveIntensity: 0.95, roughness: 0.35 });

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
      // 进门左手边床头柜（offsetZ < 0）的顶层抽屉改为独立可抽出抽屉（内藏 50 块私房钱）
      if (offsetZ < 0 && dy > 0.3) {
        return;
      }
      const drw = createFramedDoorPanel(0.4, 0.16, 0.028, creamMat, insetCreamMat, brassMat, 1, true);
      drw.position.set(0, dy, 0.225);
      unit.add(drw);
    });
    unit.add(nightstand, nsTop);

    if (offsetZ < 0) {
      // 进门左手边床头柜上方：白色长方形壁挂灯（紧贴东墙，底部发光面向下垂直照射）
      const sconceBack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.095, 0.018), wallLampBodyMat);
      sconceBack.position.set(0, 1.44, -0.33);
      const sconceHousing = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.115, 0.095, 2, 0.012), wallLampBodyMat);
      sconceHousing.position.set(0, 1.44, -0.285);
      sconceHousing.castShadow = true;
      const sconceDiffuser = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.014, 0.068), bedsideWallGlowMat);
      sconceDiffuser.position.set(0, 1.38, -0.282);
      unit.add(sconceBack, sconceHousing, sconceDiffuser);
    } else {
      // 进门右手边床头柜上方保留悬垂黄铜细杆暖光吊灯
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
    }

    bedsideLamp.add(unit);
  });

  batchLocalPivot(bedsideLamp);

  // 合批后挂接床头共用柔光光源与左壁挂灯垂直向下光束锥 + 桌面暖光光斑（避免全局编译 SpotLight 着色器分支拖慢帧率）
  const bedsideLight = new THREE.PointLight('#ffce89', 0.95, 7.6, 1.4);
  bedsideLight.position.set(-0.24, 1.4, 0);

  const bedsideWallBeamMat = new THREE.MeshBasicMaterial({
    color: '#ffe1a8',
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const wallBeamCone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.84, 16, 1, true), bedsideWallBeamMat);
  wallBeamCone.position.set(0.27, 0.95, -1.18);
  const wallPoolDisc = new THREE.Mesh(new THREE.CircleGeometry(0.21, 16), bedsideWallBeamMat);
  wallPoolDisc.rotation.x = -Math.PI / 2;
  wallPoolDisc.position.set(0.18, 0.554, -1.18);

  bedsideLamp.add(bedsideLight, wallBeamCone, wallPoolDisc);
  bedsideLamp.matrixAutoUpdate = false;
  bedsideLamp.updateMatrix();
  group.add(bedsideLamp);
  addCol('nightstand-north', 6.14, 0.06, 0.5, 0.52);
  addCol('nightstand-south', 6.14, 2.42, 0.5, 0.52);

  // 7b. 主卧进门左手边床头柜顶层可拉抽屉 + 翠绿色 50 块私房钱纸币
  const masterNightstandDrawerPivot = new THREE.Group();
  masterNightstandDrawerPivot.position.set(6.14, 0.4, 0.06);
  masterNightstandDrawerPivot.rotation.y = -Math.PI / 2;
  const nsDrwStatic = new THREE.Group();
  const nsTrayBot = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.38), oakMat);
  nsTrayBot.position.set(0, -0.055, 0.02);
  const nsTrayL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.11, 0.38), oakMat);
  nsTrayL.position.set(-0.18, 0, 0.02);
  const nsTrayR = nsTrayL.clone();
  nsTrayR.position.x = 0.18;
  const nsTrayBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.02), oakMat);
  nsTrayBack.position.set(0, 0, -0.16);
  const nsDrwFace = createFramedDoorPanel(0.4, 0.16, 0.028, creamMat, insetCreamMat, brassMat, 1, true);
  nsDrwFace.position.set(0, 0, 0.225);
  nsDrwStatic.add(nsTrayBot, nsTrayL, nsTrayR, nsTrayBack, nsDrwFace);
  batchLocalPivot(nsDrwStatic);
  const banknoteTex = createBanknote50Texture();
  const banknote50 = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.005, 0.082),
    new THREE.MeshLambertMaterial({ map: banknoteTex })
  );
  banknote50.position.set(0.01, -0.04, 0.05);
  banknote50.rotation.y = 0.16;
  masterNightstandDrawerPivot.add(nsDrwStatic, banknote50);
  group.add(masterNightstandDrawerPivot);

  // 7c. 主卧大床交互拾取区域代理（支持正对按 E 或点击大床躺上去休息）
  const masterBedProxy = new THREE.Group();
  masterBedProxy.position.set(5.46, 0.45, 1.24);
  const bedHitBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.56, 1.6),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  masterBedProxy.add(bedHitBox);
  group.add(masterBedProxy);

  // 8. 两个次卧三扇门原木衣柜（客卧1 + 客卧2：三扇等宽门，最左门固定不可开，仅右侧两扇门可对开）
  const createGuestOpenableWardrobe = (
    wWidth: number,
    wDepth: number,
    coats: string[]
  ): { root: THREE.Group; openableRoot: THREE.Group; leftPivot: THREE.Group; rightPivot: THREE.Group } => {
    const wRoot = new THREE.Group();
    const wHeight = 2.15;
    const outerMargin = 0.024;
    const doorGap = 0.014;
    const doorW = (wWidth - outerMargin * 2 - doorGap * 2) / 3;
    // 左侧固定单门区与右侧双门对开区以竖向木隔板明确分隔
    const dividerX = -doorW / 2 - doorGap / 2;
    const rightBayMinX = dividerX + 0.022;
    const rightBayMaxX = wWidth / 2 - 0.042;
    const rightBayW = rightBayMaxX - rightBayMinX;
    const rightBayCenterX = (rightBayMinX + rightBayMaxX) / 2;
    const wStatic = new THREE.Group();

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(wWidth - 0.04, 0.09, wDepth - 0.05), darkWoodMat);
    plinth.position.set(0, 0.045, -0.02);
    const back = new THREE.Mesh(new THREE.BoxGeometry(wWidth, wHeight - 0.09, 0.036), oakMat);
    back.position.set(0, 0.09 + (wHeight - 0.09) / 2, -wDepth / 2 + 0.018);
    const leftSide = new THREE.Mesh(new THREE.BoxGeometry(0.042, wHeight - 0.09, wDepth), oakMat);
    leftSide.position.set(-wWidth / 2 + 0.021, 0.09 + (wHeight - 0.09) / 2, 0);
    leftSide.castShadow = true;
    const rightSide = leftSide.clone();
    rightSide.position.x = wWidth / 2 - 0.021;
    const midDivider = new THREE.Mesh(new THREE.BoxGeometry(0.036, wHeight - 0.14, wDepth - 0.06), oakMat);
    midDivider.position.set(dividerX, 0.1 + (wHeight - 0.14) / 2, -0.01);
    const topCap = new THREE.Mesh(new RoundedBoxGeometry(wWidth + 0.02, 0.052, wDepth + 0.03, 2, 0.014), oakMat);
    topCap.position.set(0, wHeight - 0.01, 0.01);
    const botBoard = new THREE.Mesh(new THREE.BoxGeometry(wWidth - 0.04, 0.04, wDepth - 0.04), oakMat);
    botBoard.position.set(0, 0.1, 0);
    const midShelf = new THREE.Mesh(new THREE.BoxGeometry(rightBayW - 0.01, 0.036, wDepth - 0.08), oakMat);
    midShelf.position.set(rightBayCenterX, 0.66, -0.02);
    const hangRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, rightBayW - 0.02, 8), metalMat);
    hangRod.rotation.z = Math.PI / 2;
    hangRod.position.set(rightBayCenterX, 1.82, 0);
    wStatic.add(plinth, back, leftSide, rightSide, midDivider, topCap, botBoard, midShelf, hangRod);

    const doorHeight = wHeight - 0.16;
    const doorCenterY = 0.12 + doorHeight / 2;
    // 最左侧固定柜门（等宽三门之一，不可打开）
    const fixedLeftDoor = createFramedDoorPanel(doorW, doorHeight, 0.036, oakMat, creamMat, brassMat, 1, false);
    fixedLeftDoor.position.set(-doorW - doorGap, doorCenterY, wDepth / 2);
    wStatic.add(fixedLeftDoor);

    coats.forEach((hex, idx) => {
      const cx = rightBayMinX + 0.13 + (idx / Math.max(1, coats.length - 1)) * Math.max(0.2, rightBayW - 0.26);
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.07, 6), metalMat);
      hanger.position.set(cx, 1.78, 0);
      const cloth = new THREE.Mesh(
        new RoundedBoxGeometry(0.16, 0.62 + (idx % 2) * 0.1, 0.085, 2, 0.028),
        new THREE.MeshLambertMaterial({ color: hex })
      );
      cloth.position.set(cx, 1.44, 0);
      wStatic.add(hanger, cloth);
    });
    const knitA = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.09, 0.3, 2, 0.02), creamMat);
    knitA.position.set(rightBayCenterX - rightBayW * 0.22, 0.17, 0);
    const knitB = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.085, 0.28, 2, 0.02), sageMat);
    knitB.position.set(rightBayCenterX + rightBayW * 0.22, 0.17, 0);
    wStatic.add(knitA, knitB);
    batchLocalPivot(wStatic);
    wStatic.matrixAutoUpdate = false;
    wStatic.updateMatrix();
    wRoot.add(wStatic);

    // 仅右侧两扇门挂载到可交互子组：中间门左轴外开、最右门右轴外开，左门彻底固定不可交互
    const openableRoot = new THREE.Group();
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-doorW / 2, doorCenterY, wDepth / 2);
    const middleLeaf = createFramedDoorPanel(doorW, doorHeight, 0.036, oakMat, creamMat, brassMat, 1, false);
    middleLeaf.position.set(doorW / 2, 0, 0);
    leftPivot.add(middleLeaf);
    batchLocalPivot(leftPivot);

    const rightPivot = new THREE.Group();
    rightPivot.position.set(doorW * 1.5 + doorGap, doorCenterY, wDepth / 2);
    const rightLeaf = createFramedDoorPanel(doorW, doorHeight, 0.036, oakMat, creamMat, brassMat, -1, false);
    rightLeaf.position.set(-doorW / 2, 0, 0);
    rightPivot.add(rightLeaf);
    batchLocalPivot(rightPivot);

    openableRoot.add(leftPivot, rightPivot);
    wRoot.add(openableRoot);
    return { root: wRoot, openableRoot, leftPivot, rightPivot };
  };

  // 客卧 1（南次卧）可开原木衣柜
  const guest1WardrobeBuilt = createGuestOpenableWardrobe(1.58, 0.54, ['#d8b9a0', '#96adc0', '#e3d5c3', '#a7b89c']);
  guest1WardrobeBuilt.root.position.set(2.1, 0, 1.04);
  group.add(guest1WardrobeBuilt.root);
  addCol('south-wardrobe', 2.1, 1.04, 1.62, 0.58);

  // 客卧 2（北次卧）可开原木衣柜
  const guest2WardrobeBuilt = createGuestOpenableWardrobe(1.74, 0.52, ['#c4a48b', '#879d95', '#e4cfc5', '#7b8fa8']);
  guest2WardrobeBuilt.root.position.set(1.68, 0, -2.84);
  guest2WardrobeBuilt.root.rotation.y = -Math.PI / 2;
  group.add(guest2WardrobeBuilt.root);
  addCol('north-wardrobe', 1.68, -2.84, 0.56, 1.78);

  // 8b. 公卫与主卫可开关并出水的淋浴花洒水流特效组件
  const createShowerWaterRig = (wx: number, wz: number): ShowerWaterRig => {
    const sRoot = new THREE.Group();
    sRoot.position.set(wx, 0, wz);
    const hitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 2.05, 0.56),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitProxy.position.set(-0.14, 1.05, 0);
    sRoot.add(hitProxy);

    const streamsGroup = new THREE.Group();
    streamsGroup.visible = false;
    const dropCount = 20;
    const dropMat = new THREE.MeshBasicMaterial({ color: '#baeaff', transparent: true, opacity: 0.72, depthWrite: false });
    const dropGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 5);
    const dropletInstanced = new THREE.InstancedMesh(dropGeo, dropMat, dropCount);
    const dropletSpecs: Array<{ x: number; z: number; phase: number; speed: number }> = [];
    for (let i = 0; i < dropCount; i += 1) {
      const ang = (i / dropCount) * Math.PI * 2 + (i % 3) * 0.25;
      const rad = (i % 4) * 0.028 + 0.015;
      const dx = Math.cos(ang) * rad;
      const dz = Math.sin(ang) * rad;
      dropletSpecs.push({ x: dx, z: dz, phase: (i * 0.17) % 1, speed: 1.55 + (i % 3) * 0.22 });
      showerDummyMat.makeTranslation(dx, 1.2, dz);
      dropletInstanced.setMatrixAt(i, showerDummyMat);
    }
    dropletInstanced.instanceMatrix.needsUpdate = true;
    streamsGroup.add(dropletInstanced);
    const mistCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.21, 1.94, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: '#d7f3ff', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide })
    );
    mistCone.position.y = 0.99;
    streamsGroup.add(mistCone);

    const ripples: THREE.Mesh[] = [];
    for (let r = 0; r < 2; r += 1) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.11, 0.14, 20),
        new THREE.MeshBasicMaterial({ color: '#bce9ff', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.015;
      streamsGroup.add(ring);
      ripples.push(ring);
    }

    sRoot.add(streamsGroup);
    group.add(sRoot);
    return { root: sRoot, streamsGroup, dropletInstanced, dropletSpecs, ripples };
  };
  const guestShowerRig = createShowerWaterRig(-1.17, 2.98);
  const masterShowerRig = createShowerWaterRig(2.53, -2.74);

  // 8c. 阳台多分区储物柜（上层开放三格 + 中层双抽屉 + 下层双开门；第二层抽屉可抽出，内藏可拆糖衣并吃掉的棒棒糖）
  const balconyCabinet = new THREE.Group();
  balconyCabinet.position.set(-1.18, 0, -4.68);
  balconyCabinet.rotation.y = -Math.PI / 2;
  const bcStatic = new THREE.Group();
  const bcW = 1.12;
  const bcH = 1.48;
  const bcD = 0.54;

  // 外框、隔板与上下分格
  const bcBack = new THREE.Mesh(new THREE.BoxGeometry(bcW, bcH, 0.032), oakMat);
  bcBack.position.set(0, bcH / 2, -bcD / 2 + 0.016);
  const bcSideL = new THREE.Mesh(new THREE.BoxGeometry(0.04, bcH, bcD), oakMat);
  bcSideL.position.set(-bcW / 2 + 0.02, bcH / 2, 0);
  bcSideL.castShadow = true;
  const bcSideR = bcSideL.clone();
  bcSideR.position.x = bcW / 2 - 0.02;
  const bcTop = new THREE.Mesh(new RoundedBoxGeometry(bcW + 0.02, 0.04, bcD + 0.02, 2, 0.012), oakMat);
  bcTop.position.set(0, bcH - 0.015, 0);
  const bcPlinth = new THREE.Mesh(new THREE.BoxGeometry(bcW - 0.04, 0.06, bcD - 0.04), darkWoodMat);
  bcPlinth.position.set(0, 0.03, -0.01);
  // 分隔层板：y=0.46 下柜顶，y=0.96 中抽屉区顶
  [0.46, 0.96].forEach((sy) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(bcW - 0.08, 0.032, bcD - 0.04), oakMat);
    shelf.position.set(0, sy, 0);
    bcStatic.add(shelf);
  });
  // 上层开放储物区两条竖隔板（划分三个开放储物格）
  [-0.18, 0.18].forEach((dx) => {
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.49, bcD - 0.05), oakMat);
    divider.position.set(dx, 1.21, 0);
    bcStatic.add(divider);
  });
  // 开放格内的藤编篮、折叠毛巾与小花罐装饰
  const wovenBasket = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.2, 0.34, 2, 0.025), darkWoodMat);
  wovenBasket.position.set(-0.36, 1.08, 0.02);
  const towelA = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.07, 0.28, 2, 0.02), creamMat);
  towelA.position.set(0, 1.015, 0.02);
  const towelB = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.065, 0.26, 2, 0.02), sageMat);
  towelB.position.set(0, 1.08, 0.02);
  const cubbyJar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.16, 10), whiteMat);
  cubbyJar.position.set(0.35, 1.06, 0.02);
  // 中层第一层固定抽屉（y = 0.83）
  const bcDrawer1 = createFramedDoorPanel(bcW - 0.1, 0.21, 0.032, creamMat, insetCreamMat, brassMat, 1, true);
  bcDrawer1.position.set(0, 0.83, bcD / 2 - 0.01);
  // 下层双开门储物区（y ∈ [0.07, 0.45]）
  const bcDoorL = createFramedDoorPanel((bcW - 0.12) / 2, 0.36, 0.032, creamMat, insetCreamMat, brassMat, 1, false);
  bcDoorL.position.set(-(bcW - 0.1) / 4, 0.26, bcD / 2 - 0.01);
  const bcDoorR = createFramedDoorPanel((bcW - 0.12) / 2, 0.36, 0.032, creamMat, insetCreamMat, brassMat, -1, false);
  bcDoorR.position.set((bcW - 0.1) / 4, 0.26, bcD / 2 - 0.01);
  const bcTopPlant = createMiniTablePlant(1.35, true);
  bcTopPlant.position.set(0.28, bcH + 0.005, 0);
  bcStatic.add(bcBack, bcSideL, bcSideR, bcTop, bcPlinth, wovenBasket, towelA, towelB, cubbyJar, bcDrawer1, bcDoorL, bcDoorR, bcTopPlant);
  batchLocalPivot(bcStatic);
  bcStatic.matrixAutoUpdate = false;
  bcStatic.updateMatrix();
  balconyCabinet.add(bcStatic);

  // 阳台柜第二层可抽出抽屉（位于 y = 0.59，沿局部 +Z 即世界 -X 向阳台滑出）
  const balconyDrawerPivot = new THREE.Group();
  balconyDrawerPivot.position.set(0, 0.59, 0);
  const bcDrwStatic = new THREE.Group();
  const bcDrwBot = new THREE.Mesh(new THREE.BoxGeometry(bcW - 0.12, 0.02, bcD - 0.08), oakMat);
  bcDrwBot.position.set(0, -0.075, 0);
  const bcDrwL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, bcD - 0.08), oakMat);
  bcDrwL.position.set(-(bcW - 0.14) / 2, -0.01, 0);
  const bcDrwR = bcDrwL.clone();
  bcDrwR.position.x = (bcW - 0.14) / 2;
  const bcDrwBack = new THREE.Mesh(new THREE.BoxGeometry(bcW - 0.12, 0.14, 0.022), oakMat);
  bcDrwBack.position.set(0, -0.01, -(bcD - 0.08) / 2);
  const bcDrwFace = createFramedDoorPanel(bcW - 0.1, 0.21, 0.032, creamMat, insetCreamMat, brassMat, 1, true);
  bcDrwFace.position.set(0, 0, bcD / 2 - 0.01);
  bcDrwStatic.add(bcDrwBot, bcDrwL, bcDrwR, bcDrwBack, bcDrwFace);
  batchLocalPivot(bcDrwStatic);
  balconyDrawerPivot.add(bcDrwStatic);

  // 抽屉里的草莓旋涡棒棒糖 + 透明玻璃纸糖衣（支持先剥开糖衣，再吃掉棒棒糖）
  const lollipopRoot = new THREE.Group();
  lollipopRoot.position.set(0, -0.04, 0.05);
  lollipopRoot.rotation.y = 0.35;
  const lollipopCandy = new THREE.Group();
  const candyStick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8), whiteMat);
  candyStick.rotation.z = Math.PI / 2;
  candyStick.position.set(-0.07, 0, 0);
  const candyDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.022, 18),
    new THREE.MeshLambertMaterial({ color: '#f46d86' })
  );
  candyDisc.position.set(0.04, 0, 0);
  const candySwirlOuter = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0055, 6, 18), whiteMat);
  candySwirlOuter.rotation.x = Math.PI / 2;
  candySwirlOuter.position.set(0.04, 0.011, 0);
  const candySwirlInner = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0048, 6, 14), whiteMat);
  candySwirlInner.rotation.x = Math.PI / 2;
  candySwirlInner.position.set(0.04, 0.012, 0);
  lollipopCandy.add(candyStick, candyDisc, candySwirlOuter, candySwirlInner);
  batchLocalPivot(lollipopCandy);

  // 透明脆感棒棒糖糖衣（含两侧扎口小耳朵与金色扎丝）
  const lollipopWrapper = new THREE.Group();
  const wrapMat = new THREE.MeshStandardMaterial({
    color: '#fff6fb',
    transparent: true,
    opacity: 0.52,
    roughness: 0.18,
    metalness: 0.12,
    depthWrite: false
  });
  const wrapShell = new THREE.Mesh(new THREE.SphereGeometry(0.064, 14, 10), wrapMat);
  wrapShell.scale.set(1.06, 0.56, 1.06);
  wrapShell.position.set(0.04, 0.002, 0);
  const wrapTailL = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.048, 7), wrapMat);
  wrapTailL.rotation.z = -Math.PI / 2;
  wrapTailL.position.set(-0.035, 0.002, 0);
  const wrapTailR = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.044, 7), wrapMat);
  wrapTailR.rotation.z = Math.PI / 2;
  wrapTailR.position.set(0.115, 0.002, 0);
  const wrapTie = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.003, 6, 10), brassMat);
  wrapTie.rotation.y = Math.PI / 2;
  wrapTie.position.set(-0.016, 0.002, 0);
  lollipopWrapper.add(wrapShell, wrapTailL, wrapTailR, wrapTie);
  batchLocalPivot(lollipopWrapper);

  lollipopRoot.add(lollipopCandy, lollipopWrapper);
  balconyDrawerPivot.add(lollipopRoot);
  balconyCabinet.add(balconyDrawerPivot);
  group.add(balconyCabinet);
  addCol('balcony-shelf', -1.18, -4.68, 0.58, 1.14);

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

  // 可向北滑出的客卧1原木书桌顶层抽屉（世界坐标 0.42, 0.56, 3.28，旋转 π 朝向北侧；桌上手绘板已按要求移除）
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

  const deskGiftBuilt = createDiorPerfumeGiftMesh();
  deskGiftBuilt.root.position.set(0, 0.02, -0.15);
  deskDrawerPivot.add(deskGiftBuilt.root);

  group.add(deskDrawerPivot);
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

  // 10b. 厨房双开门冰箱上的 9 枚环球旅行城市冰箱贴（单张 3×3 高清合图 + 合批，仅占 2 次 Draw Call）
  const fridgeMagnets = new THREE.Group();
  fridgeMagnets.position.set(-5.295, 0, -1.61);
  fridgeMagnets.rotation.y = -Math.PI / 2;
  const magnetCities: Array<{ city: FridgeMagnetCityId; x: number; y: number; tilt: number }> = [
    { city: 'tokyo', x: -0.185, y: 1.42, tilt: 0.05 },
    { city: 'kyoto', x: -0.025, y: 1.415, tilt: -0.04 },
    { city: 'hongkong', x: 0.135, y: 1.425, tilt: 0.035 },
    { city: 'guilin', x: -0.182, y: 1.21, tilt: -0.045 },
    { city: 'yangshuo', x: -0.022, y: 1.205, tilt: 0.04 },
    { city: 'dali', x: 0.132, y: 1.212, tilt: -0.05 },
    { city: 'lijiang', x: -0.185, y: 0.995, tilt: 0.04 },
    { city: 'bangkok', x: -0.025, y: 0.99, tilt: -0.035 },
    { city: 'phuket', x: 0.135, y: 0.998, tilt: 0.05 }
  ];
  const magnetBodyMat = new THREE.MeshLambertMaterial({ color: '#fffdf7' });
  const magnetAtlasTex = createFridgeMagnetsAtlasTexture(magnetCities.map((m) => m.city));
  const magnetFaceMat = new THREE.MeshLambertMaterial({
    map: magnetAtlasTex,
    emissive: '#ffffff',
    emissiveMap: magnetAtlasTex,
    emissiveIntensity: 0.24
  });
  magnetCities.forEach(({ x, y, tilt }, idx) => {
    const tile = new THREE.Group();
    tile.position.set(x, y, 0.005);
    tile.rotation.z = tilt;
    const plaque = new THREE.Mesh(new RoundedBoxGeometry(0.134, 0.146, 0.011, 2, 0.004), magnetBodyMat);
    const faceGeo = new THREE.PlaneGeometry(0.126, 0.138);
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const u0 = col / 3;
    const v0 = 1 - (row + 1) / 3;
    const uvAttr = faceGeo.attributes.uv;
    for (let k = 0; k < uvAttr.count; k += 1) {
      uvAttr.setXY(k, u0 + uvAttr.getX(k) / 3, v0 + uvAttr.getY(k) / 3);
    }
    uvAttr.needsUpdate = true;
    const face = new THREE.Mesh(faceGeo, magnetFaceMat);
    face.position.z = 0.0062;
    tile.add(plaque, face);
    fridgeMagnets.add(tile);
  });
  // 覆盖冰箱贴区域的轻量点击拾取背板（透明不渲染像素但支持鼠标点击放大）
  const magnetHitPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.64),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  magnetHitPlane.position.set(-0.025, 1.205, 0.002);
  fridgeMagnets.add(magnetHitPlane);
  batchLocalPivot(fridgeMagnets);
  fridgeMagnets.matrixAutoUpdate = false;
  fridgeMagnets.updateMatrix();
  group.add(fridgeMagnets);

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
    guest1WardrobeDoors: { leftPivot: guest1WardrobeBuilt.leftPivot, rightPivot: guest1WardrobeBuilt.rightPivot },
    guest2WardrobeDoors: { leftPivot: guest2WardrobeBuilt.leftPivot, rightPivot: guest2WardrobeBuilt.rightPivot },
    deskDrawerPivot,
    masterNightstandDrawerPivot,
    balconyDrawerPivot,
    lollipopWrapper,
    lollipopCandy,
    showers: {
      guest: guestShowerRig,
      master: masterShowerRig
    },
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
    livingLuluPivot: livingGiftBuilt.luluPivot,
    deskPerfumePivot: deskGiftBuilt.perfumePivot,
    lamps: {
      livingLight: livingLampLight,
      livingShadeMat,
      bedsideLight,
      bedsideShadeMat,
      bedsideWallGlowMat,
      bedsideWallBeamMat
    },
    tvScreenMat,
    tvTextures: { off: tvOffTex, on: tvOnTex },
    coffeeMugOnTray,
    candleFlames,
    cakeLight,
    seatAnchors: {
      sofaPos: new THREE.Vector3(-1.56, 0.42, -2.35),
      sofaYaw: -Math.PI / 2,
      sofaStandPos: new THREE.Vector3(-2.22, 0, -2.35),
      cakePos: new THREE.Vector3(-2.58, 0.44, 1.1),
      cakeYaw: 0,
      cakeStandPos: new THREE.Vector3(-2.58, 0, 0.42),
      masterBedPos: new THREE.Vector3(5.06, 0.62, 1.24),
      masterBedYaw: -Math.PI / 2,
      masterBedStandPos: new THREE.Vector3(4.12, 0, 1.24)
    },
    propRoots: {
      flowerStand,
      sofa,
      livingGift: livingGiftBuilt.root,
      livingLamp,
      livingTv,
      wardrobe,
      wardrobeGift: wardrobeGiftBuilt.root,
      guest1Wardrobe: guest1WardrobeBuilt.openableRoot,
      guest2Wardrobe: guest2WardrobeBuilt.openableRoot,
      bedsideLamp,
      masterNightstand: masterNightstandDrawerPivot,
      masterBed: masterBedProxy,
      guestShower: guestShowerRig.root,
      masterShower: masterShowerRig.root,
      balconyCabinet,
      deskDrawer: deskDrawerPivot,
      deskGift: deskGiftBuilt.root,
      coffeeMachine,
      fridgeMagnets,
      birthdayCake
    }
  };
}
