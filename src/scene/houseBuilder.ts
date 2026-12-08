import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { ColliderBox } from '../types';
import { batchStaticMeshes } from './batching';
import {
  createBalconyTileTexture,
  createDaySkyTexture,
  createDeckWoodTexture,
  createFabricTexture,
  createFramedArtTexture,
  createGardenGrassTexture,
  createNightSkyTexture,
  createOakFloorTexture,
  createSubwayTileTexture,
  createWhiteMarbleTileTexture
} from './textures';

/** 夜晚模式各独立区域默认照明光源配置 */
export interface NightZoneLight {
  light: THREE.PointLight;
  baseIntensity: number;
}

/** 小屋建筑生成结果，包含合批后的静态场景节点、碰撞盒、墙体材质、门灯自发光、夜晚各区照明与星空材质 */
export interface HouseBuildResult {
  group: THREE.Group;
  colliders: ColliderBox[];
  wallMat: THREE.MeshLambertMaterial;
  wallCapMat: THREE.MeshLambertMaterial;
  porchBulbMat: THREE.MeshStandardMaterial;
  nightSkyMat: THREE.MeshBasicMaterial;
  nightRoomLights: NightZoneLight[];
}

/** 共享静态材质表：哑光墙体与自然远景采用轻量 Lambert 材质，兼顾奶白明快画质与 60FPS 流畅度 */
interface SharedHousePalette {
  oakMat: THREE.MeshStandardMaterial;
  darkWoodMat: THREE.MeshStandardMaterial;
  walnutMat: THREE.MeshStandardMaterial;
  charcoalMat: THREE.MeshLambertMaterial;
  whiteMat: THREE.MeshLambertMaterial;
  creamMat: THREE.MeshLambertMaterial;
  sageMat: THREE.MeshLambertMaterial;
  sageCabMat: THREE.MeshLambertMaterial;
  sageCabInsetMat: THREE.MeshLambertMaterial;
  terracottaMat: THREE.MeshLambertMaterial;
  greyFabricMat: THREE.MeshLambertMaterial;
  brassMat: THREE.MeshStandardMaterial;
  metalMat: THREE.MeshStandardMaterial;
  stoveDarkMat: THREE.MeshStandardMaterial;
  blackFrameMat: THREE.MeshStandardMaterial;
  mirrorMat: THREE.MeshStandardMaterial;
  curtainMat: THREE.MeshLambertMaterial;
  leafMat: THREE.MeshLambertMaterial;
  leafLightMat: THREE.MeshLambertMaterial;
  flowerPeachMat: THREE.MeshLambertMaterial;
  flowerCreamMat: THREE.MeshLambertMaterial;
  flowerCenterMat: THREE.MeshLambertMaterial;
  soilMat: THREE.MeshLambertMaterial;
  treeTrunkMat: THREE.MeshLambertMaterial;
  treeCanopyMatA: THREE.MeshLambertMaterial;
  treeCanopyMatB: THREE.MeshLambertMaterial;
}

/** 根据中心点和宽高深向碰撞列表追加轴对齐碰撞盒 */
function addBoxCollider(colliders: ColliderBox[], id: string, cx: number, cz: number, width: number, depth: number): void {
  colliders.push({
    id,
    minX: cx - width / 2,
    maxX: cx + width / 2,
    minZ: cz - depth / 2,
    maxZ: cz + depth / 2
  });
}

/** 创建带外框、中梃与半透明玻璃的窗户单元（宽度略收避免与邻墙共面闪烁） */
function createWindowUnit(width: number, height: number, frameMat: THREE.Material, glassMat: THREE.Material, panes = 2): THREE.Group {
  const win = new THREE.Group();
  const safeW = width - 0.008;
  const frameT = 0.052;
  const frameD = 0.21;

  const top = new THREE.Mesh(new THREE.BoxGeometry(safeW, frameT, frameD), frameMat);
  top.position.y = height / 2 - frameT / 2;
  const bottom = top.clone();
  bottom.position.y = -height / 2 + frameT / 2;
  const left = new THREE.Mesh(new THREE.BoxGeometry(frameT, height - frameT * 2 - 0.004, frameD), frameMat);
  left.position.x = -safeW / 2 + frameT / 2;
  const right = left.clone();
  right.position.x = safeW / 2 - frameT / 2;
  win.add(top, bottom, left, right);

  for (let i = 1; i < panes; i += 1) {
    const mx = -safeW / 2 + (safeW * i) / panes;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.032, height - frameT * 2 - 0.004, 0.06), frameMat);
    mullion.position.x = mx;
    win.add(mullion);
  }
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(safeW - frameT * 2, height - frameT * 2), glassMat);
  win.add(pane);
  return win;
}

/** 创建黑色细框多格玻璃移门固定扇（呼应酷家乐厨房与阳台黑框玻璃门） */
function createBlackGlassDoorPanel(width: number, height: number, frameMat: THREE.Material, glassMat: THREE.Material): THREE.Group {
  const panel = new THREE.Group();
  const t = 0.04;
  const d = 0.055;
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, t, d), frameMat);
  top.position.y = height - t / 2;
  const bot = new THREE.Mesh(new THREE.BoxGeometry(width, t * 1.4, d), frameMat);
  bot.position.y = t * 0.7;
  const left = new THREE.Mesh(new THREE.BoxGeometry(t, height - t * 2.4, d), frameMat);
  left.position.set(-width / 2 + t / 2, height / 2 + t * 0.2, 0);
  const right = left.clone();
  right.position.x = width / 2 - t / 2;
  panel.add(top, bot, left, right);

  [0.36, 0.68].forEach((ratio) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width - t * 2, 0.022, 0.03), frameMat);
    bar.position.y = height * ratio;
    panel.add(bar);
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - t * 2, height - t * 2.4), glassMat);
  glass.position.y = height / 2 + t * 0.2;
  panel.add(glass);
  return panel;
}

/** 创建窗帘杆与两侧垂褶布艺窗帘 */
function createCurtainsUnit(width: number, height: number, palette: SharedHousePalette): THREE.Group {
  const curtains = new THREE.Group();
  const rodW = width + 0.3;
  const rodY = height / 2 + 0.08;

  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, rodW, 7), palette.darkWoodMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, rodY, 0.14);
  curtains.add(rod);

  [-1, 1].forEach((side) => {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.025, 7, 6), palette.darkWoodMat);
    finial.position.set(side * (rodW / 2 + 0.01), rodY, 0.14);
    curtains.add(finial);
    for (let f = 0; f < 3; f += 1) {
      const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, height + 0.1, 7), palette.curtainMat);
      fold.scale.set(1, 1, 0.56);
      fold.position.set(side * (width / 2 + 0.02 - f * 0.05), 0.02, 0.135 + (f % 2) * 0.01);
      curtains.add(fold);
    }
  });
  return curtains;
}

/** 创建带陶土花盆边缘、错层茎叶的立体盆栽（关闭曲面自阴影以防闪烁） */
function createOrganicPlant(scale: number, palette: SharedHousePalette, withFlowers = false, ceramicPot = false): THREE.Group {
  const plant = new THREE.Group();
  const potMat = ceramicPot ? palette.creamMat : palette.terracottaMat;

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.142 * scale, 0.102 * scale, 0.21 * scale, 10), potMat);
  pot.position.y = 0.105 * scale;
  pot.castShadow = true;
  plant.add(pot);

  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.144 * scale, 0.018 * scale, 6, 12), potMat);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.218 * scale;
  plant.add(potRim);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.124 * scale, 0.124 * scale, 0.014 * scale, 10), palette.soilMat);
  soil.position.y = 0.214 * scale;
  plant.add(soil);

  const leafCount = 8;
  for (let i = 0; i < leafCount; i += 1) {
    const angle = (i / leafCount) * Math.PI * 2 + (i % 2) * 0.2;
    const tilt = 0.44 + (i % 3) * 0.22;
    const leafLen = (0.14 + (i % 2) * 0.045) * scale;
    const baseY = (0.225 + (i % 4) * 0.012) * scale;
    const leafGroup = new THREE.Group();
    leafGroup.position.set(Math.cos(angle) * 0.036 * scale, baseY, Math.sin(angle) * 0.036 * scale);
    leafGroup.rotation.y = -angle;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * scale, 0.01 * scale, 0.115 * scale, 5), palette.leafMat);
    stem.position.set(0.035 * scale, 0.058 * scale, 0);
    stem.rotation.z = -tilt * 0.6;
    leafGroup.add(stem);

    const blade = new THREE.Mesh(new THREE.SphereGeometry(0.05 * scale, 7, 5), i % 2 === 0 ? palette.leafMat : palette.leafLightMat);
    blade.scale.set(leafLen / (0.08 * scale), 0.26, 0.68);
    blade.position.set(0.084 * scale + (i % 2) * 0.02 * scale, 0.12 * scale + (i % 3) * 0.022 * scale, 0);
    blade.rotation.z = -tilt + 0.3;
    leafGroup.add(blade);
    plant.add(leafGroup);
  }

  if (withFlowers) {
    [
      [0, 0.42, 0],
      [-0.065, 0.37, 0.045],
      [0.06, 0.38, -0.04]
    ].forEach(([fx, fy, fz]) => {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006 * scale, 0.008 * scale, 0.16 * scale, 5), palette.leafMat);
      stalk.position.set(fx * scale, (fy - 0.08) * scale, fz * scale);
      const blossom = new THREE.Mesh(new THREE.SphereGeometry(0.034 * scale, 7, 5), palette.flowerPeachMat);
      blossom.scale.set(1.1, 0.65, 1.1);
      blossom.position.set(fx * scale, fy * scale, fz * scale);
      plant.add(stalk, blossom);
    });
  }
  return plant;
}

/** 创建带凹框线与铜把手的立体橱柜门板 */
function createShakerDoor(
  w: number,
  h: number,
  d: number,
  frameMat: THREE.Material,
  insetMat: THREE.Material,
  handleMat: THREE.Material,
  handleMode: 'top-h' | 'bottom-h' | 'side-v',
  handleSide = 1
): THREE.Group {
  const door = new THREE.Group();
  const inset = new THREE.Mesh(new THREE.BoxGeometry(w - 0.052, h - 0.052, d * 0.52), insetMat);
  inset.position.z = -d * 0.08;
  door.add(inset);

  const borderT = 0.032;
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(w, borderT, d), frameMat);
  topRail.position.y = h / 2 - borderT / 2;
  const botRail = topRail.clone();
  botRail.position.y = -h / 2 + borderT / 2;
  const leftStile = new THREE.Mesh(new THREE.BoxGeometry(borderT, h - borderT * 2, d), frameMat);
  leftStile.position.x = -w / 2 + borderT / 2;
  const rightStile = leftStile.clone();
  rightStile.position.x = w / 2 - borderT / 2;
  door.add(topRail, botRail, leftStile, rightStile);

  if (handleMode === 'top-h' || handleMode === 'bottom-h') {
    const hy = handleMode === 'top-h' ? h / 2 - 0.072 : -h / 2 + 0.072;
    const bar = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.015, 0.022, 2, 0.004), handleMat);
    bar.position.set(0, hy, d / 2 + 0.012);
    door.add(bar);
  } else {
    const hx = handleSide * (w / 2 - 0.058);
    const bar = new THREE.Mesh(new RoundedBoxGeometry(0.015, 0.14, 0.022, 2, 0.004), handleMat);
    bar.position.set(hx, -h * 0.06, d / 2 + 0.012);
    door.add(bar);
  }
  return door;
}

/** 创建带灌木基座的柔和风格化远景绿树 */
function createOutsideTree(scale: number, palette: SharedHousePalette): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.17 * scale, 1.45 * scale, 7), palette.treeTrunkMat);
  trunk.position.y = 0.72 * scale;
  tree.add(trunk);

  const baseBushes: Array<[number, number, number, number]> = [
    [-0.26, 0.14, 0.1, 0.24],
    [0.24, 0.12, -0.08, 0.22],
    [0.02, 0.14, 0.22, 0.2]
  ];
  baseBushes.forEach(([bx, by, bz, br], idx) => {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(br * scale, 8, 6), idx % 2 === 0 ? palette.treeCanopyMatA : palette.treeCanopyMatB);
    mound.scale.set(1.2, 0.65, 1.1);
    mound.position.set(bx * scale, by * scale, bz * scale);
    tree.add(mound);
  });

  const puffs: Array<[number, number, number, number, boolean]> = [
    [0, 1.88, 0, 0.68, true],
    [-0.44, 1.6, 0.18, 0.48, false],
    [0.45, 1.66, -0.15, 0.5, true],
    [0.08, 2.34, 0.12, 0.45, false]
  ];
  puffs.forEach(([x, y, z, r, useA]) => {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(r * scale, 10, 8), useA ? palette.treeCanopyMatA : palette.treeCanopyMatB);
    crown.position.set(x * scale, y * scale, z * scale);
    tree.add(crown);
  });
  return tree;
}

/** 创建屋外低矮绿灌木与五瓣粉桃/奶白小野花簇 */
function createWildflowerPatch(scale: number, palette: SharedHousePalette, peachVariant = true): THREE.Group {
  const patch = new THREE.Group();
  const petalMat = peachVariant ? palette.flowerPeachMat : palette.flowerCreamMat;

  [
    [0, 0.14, 0, 0.24],
    [-0.18, 0.1, 0.12, 0.16],
    [0.19, 0.11, -0.09, 0.17]
  ].forEach(([bx, by, bz, br], idx) => {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(br * scale, 8, 6), idx % 2 === 0 ? palette.leafMat : palette.leafLightMat);
    bush.scale.set(1.15, 0.72, 1.1);
    bush.position.set(bx * scale, by * scale, bz * scale);
    patch.add(bush);
  });

  const flowerOffsets: Array<[number, number, number, number]> = [
    [-0.1, 0.34, 0.08, 1.0],
    [0.12, 0.29, -0.04, 0.88],
    [0.02, 0.25, 0.16, 0.8]
  ];
  flowerOffsets.forEach(([fx, fy, fz, fScale]) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01 * scale, 0.012 * scale, fy * scale, 5), palette.leafMat);
    stem.position.set(fx * scale, fy * 0.5 * scale, fz * scale);
    patch.add(stem);

    const head = new THREE.Group();
    head.position.set(fx * scale, fy * scale, fz * scale);
    head.rotation.x = 0.25;
    for (let p = 0; p < 5; p += 1) {
      const ang = (p / 5) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.036 * scale * fScale, 6, 5), petalMat);
      petal.scale.set(1.15, 0.45, 0.9);
      petal.position.set(Math.cos(ang) * 0.042 * scale * fScale, 0, Math.sin(ang) * 0.042 * scale * fScale);
      head.add(petal);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.024 * scale * fScale, 6, 5), palette.flowerCenterMat);
    core.scale.set(1, 0.6, 1);
    core.position.y = 0.008 * scale;
    head.add(core);
    patch.add(head);
  });
  return patch;
}

/** 创建现代白色陶瓷一体式马桶模型 */
function createToiletUnit(palette: SharedHousePalette): THREE.Group {
  const toilet = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.38, 0.54, 2, 0.06), palette.whiteMat);
  base.position.set(0, 0.19, 0.06);
  base.castShadow = true;
  const tank = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.44, 0.18, 2, 0.03), palette.whiteMat);
  tank.position.set(0, 0.56, -0.18);
  tank.castShadow = true;
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.04, 0.42, 2, 0.02), palette.creamMat);
  seat.position.set(0, 0.4, 0.08);
  const flushBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 8), palette.metalMat);
  flushBtn.position.set(0, 0.785, -0.18);
  toilet.add(base, tank, seat, flushBtn);
  return toilet;
}

/** 创建带悬挂浴室柜、陶瓷洗手台、水龙头与暖光镜的现代洗漱台 */
function createVanityUnit(width: number, palette: SharedHousePalette): THREE.Group {
  const vanity = new THREE.Group();
  const cab = new THREE.Mesh(new RoundedBoxGeometry(width, 0.5, 0.46, 2, 0.02), palette.whiteMat);
  cab.position.set(0, 0.54, 0);
  cab.castShadow = true;
  const drawerLine = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.015, 0.02), palette.oakMat);
  drawerLine.position.set(0, 0.55, 0.235);
  const top = new THREE.Mesh(new RoundedBoxGeometry(width + 0.04, 0.05, 0.5, 2, 0.015), palette.creamMat);
  top.position.set(0, 0.815, 0.01);
  const basin = new THREE.Mesh(new RoundedBoxGeometry(width * 0.58, 0.02, 0.32, 2, 0.01), palette.greyFabricMat);
  basin.position.set(0, 0.842, 0.02);
  const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.15, 7), palette.metalMat);
  faucet.position.set(0, 0.91, -0.14);
  const mirrorFrame = new THREE.Mesh(new RoundedBoxGeometry(width * 0.86, 0.76, 0.035, 2, 0.01), palette.oakMat);
  mirrorFrame.position.set(0, 1.48, -0.2);
  const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.78, 0.68), palette.mirrorMat);
  mirrorGlass.position.set(0, 1.48, -0.178);
  vanity.add(cab, drawerLine, top, basin, faucet, mirrorFrame, mirrorGlass);
  return vanity;
}

/** 创建带顶喷花洒、混水阀、手持花洒与地漏的立体淋浴花洒套装（朝向局部 +Z） */
function createShowerAssembly(palette: SharedHousePalette): THREE.Group {
  const shower = new THREE.Group();
  const chromeMat = palette.metalMat;
  const darkMat = palette.blackFrameMat;

  // 墙面混水阀主体与双旋钮
  const valveBody = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.052, 0.085, 2, 0.015), chromeMat);
  valveBody.position.set(0, 1.04, 0.045);
  [-0.1, 0.1].forEach((kx) => {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.036, 8), darkMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(kx, 1.04, 0.06);
    shower.add(knob);
  });

  // 竖直淋浴立管与上下固定座
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.06, 8), darkMat);
  riser.position.set(0, 1.56, 0.06);
  [1.22, 1.98].forEach((by) => {
    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 7), darkMat);
    bracket.rotation.x = Math.PI / 2;
    bracket.position.set(0, by, 0.03);
    shower.add(bracket);
  });

  // 顶部横臂与大口径顶喷花洒（银色出水盘，俯瞰与平视皆清晰可见）
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 8), darkMat);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, 2.08, 0.22);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 7), darkMat);
  neck.position.set(0, 2.05, 0.37);
  const rainHeadTop = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.022, 14), darkMat);
  rainHeadTop.position.set(0, 2.01, 0.37);
  const rainNozzleFace = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.008, 14), chromeMat);
  rainNozzleFace.position.set(0, 1.996, 0.37);

  // 侧挂手持花洒与软管弯环
  const handHolder = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.07), darkMat);
  handHolder.position.set(0.14, 1.38, 0.04);
  const handStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.15, 7), darkMat);
  handStem.position.set(0.14, 1.43, 0.1);
  handStem.rotation.x = 0.55;
  const handHead = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.02, 10), chromeMat);
  handHead.position.set(0.14, 1.5, 0.14);
  handHead.rotation.x = 1.0;
  const hoseLoop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 6, 12, Math.PI), chromeMat);
  hoseLoop.position.set(0.07, 1.0, 0.09);
  hoseLoop.rotation.z = Math.PI;

  // 地面不锈钢方形地漏
  const drain = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.008, 0.12), chromeMat);
  drain.position.set(0, 0.005, 0.36);

  shower.add(valveBody, riser, arm, neck, rainHeadTop, rainNozzleFace, handHolder, handStem, handHead, hoseLoop, drain);
  return shower;
}

/** 创建带软包靠背、床垫（支持自定义床单材质）、被褥与双枕的温馨卧室双人/单人床 */
function createBedroomBed(
  width: number,
  length: number,
  duvetTex: THREE.CanvasTexture,
  palette: SharedHousePalette,
  accentMat: THREE.Material,
  pillowAMat?: THREE.Material,
  pillowBMat?: THREE.Material,
  sheetMat?: THREE.Material
): THREE.Group {
  const bed = new THREE.Group();
  const frame = new THREE.Mesh(new RoundedBoxGeometry(width, 0.2, length, 2, 0.03), palette.oakMat);
  frame.position.y = 0.16;
  frame.castShadow = true;
  frame.receiveShadow = true;

  const headboard = new THREE.Mesh(new RoundedBoxGeometry(width + 0.04, 0.88, 0.11, 2, 0.04), accentMat);
  headboard.position.set(0, 0.52, -length / 2 + 0.06);
  headboard.castShadow = true;

  const mattress = new THREE.Mesh(new RoundedBoxGeometry(width - 0.08, 0.2, length - 0.14, 2, 0.05), sheetMat ?? palette.whiteMat);
  mattress.position.set(0, 0.34, 0.02);
  mattress.castShadow = true;

  const duvet = new THREE.Mesh(
    new RoundedBoxGeometry(width - 0.04, 0.13, length * 0.66, 2, 0.05),
    new THREE.MeshLambertMaterial({ map: duvetTex })
  );
  duvet.position.set(0, 0.43, length * 0.15);
  duvet.castShadow = true;

  const throwBlanket = new THREE.Mesh(new RoundedBoxGeometry(width - 0.02, 0.055, 0.34, 2, 0.02), accentMat);
  throwBlanket.position.set(0, 0.49, length * 0.36);

  const pillowW = Math.min(0.56, width * 0.36);
  [-width * 0.23, width * 0.23].forEach((px, idx) => {
    const pMat = idx === 0 ? (pillowAMat ?? palette.creamMat) : (pillowBMat ?? accentMat);
    const pillow = new THREE.Mesh(new RoundedBoxGeometry(pillowW, 0.13, 0.34, 2, 0.05), pMat);
    pillow.position.set(px, 0.49, -length / 2 + 0.32);
    pillow.rotation.x = 0.16;
    bed.add(pillow);
  });

  bed.add(frame, headboard, mattress, duvet, throwBlanket);
  return bed;
}

/** 创建次卧通顶衣柜（支持原木色或深灰现代两种风格） */
function createStaticWardrobe(width: number, palette: SharedHousePalette, woodTone: 'oak' | 'charcoal' = 'oak', depth = 0.54): THREE.Group {
  const w = new THREE.Group();
  const h = 2.15;
  const bodyMat = woodTone === 'oak' ? palette.oakMat : palette.charcoalMat;
  const frameMat = woodTone === 'oak' ? palette.oakMat : palette.charcoalMat;
  const insetMat = woodTone === 'oak' ? palette.creamMat : palette.stoveDarkMat;

  const body = new THREE.Mesh(new RoundedBoxGeometry(width, h, depth, 2, 0.02), bodyMat);
  body.position.y = h / 2;
  body.castShadow = true;
  w.add(body);

  const doors = Math.max(2, Math.round(width / 0.48));
  const doorW = (width - 0.08) / doors;
  for (let i = 0; i < doors; i += 1) {
    const dx = -width / 2 + 0.04 + doorW * (i + 0.5);
    const panel = createShakerDoor(doorW - 0.02, h - 0.14, 0.03, frameMat, insetMat, palette.brassMat, 'side-v', i % 2 === 0 ? 1 : -1);
    panel.position.set(dx, h / 2, depth / 2 + 0.01);
    w.add(panel);
  }
  return w;
}

/** 按酷家乐实景尺寸构建完整的 3室2厅2卫1厨 + 阳光阳台 + 门前草坪花草 3D 小屋 */
export function buildHouseScene(): HouseBuildResult {
  const group = new THREE.Group();
  group.name = 'cozy-house-root';
  const colliders: ColliderBox[] = [];

  const oakTex = createOakFloorTexture();
  oakTex.repeat.set(1, 1);
  const marbleTileTex = createWhiteMarbleTileTexture(2.6, 2.6);
  const balconyTileTex = createBalconyTileTexture(5.2, 1.4);
  const tileTex = createSubwayTileTexture();
  const deckTex = createDeckWoodTexture();
  const grassTex = createGardenGrassTexture();
  const duvetMasterTex = createFabricTexture('#b5232e');
  const sheetMasterTex = createFabricTexture('#cf3440');
  const duvetNorthTex = createFabricTexture('#ebe6dd');
  const duvetSouthTex = createFabricTexture('#dfe3e8');

  // 墙面统一使用高明度纯净奶白色并配置白天漫反射补光，彻底消除 ACES 色调映射下的偏灰暗沉
  const wallMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#fffdf8', emissiveIntensity: 0.42 });
  const wallCapMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#fffdf8', emissiveIntensity: 0.46 });
  const baseboardMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#fffdf8', emissiveIntensity: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#d7eaf7', roughness: 0.14, metalness: 0.18, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const showerGlassMat = new THREE.MeshStandardMaterial({ color: '#e6f4fb', roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide });

  const palette: SharedHousePalette = {
    oakMat: new THREE.MeshStandardMaterial({ color: '#cfa575', roughness: 0.68 }),
    darkWoodMat: new THREE.MeshStandardMaterial({ color: '#8d6948', roughness: 0.72 }),
    walnutMat: new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.65 }),
    charcoalMat: new THREE.MeshLambertMaterial({ color: '#393c42' }),
    whiteMat: new THREE.MeshLambertMaterial({ color: '#fbf8f3' }),
    creamMat: new THREE.MeshLambertMaterial({ color: '#f3ece0' }),
    sageMat: new THREE.MeshLambertMaterial({ color: '#8da38c' }),
    sageCabMat: new THREE.MeshLambertMaterial({ color: '#c7d5c6' }),
    sageCabInsetMat: new THREE.MeshLambertMaterial({ color: '#b7c7b7' }),
    terracottaMat: new THREE.MeshLambertMaterial({ color: '#c97b5d' }),
    greyFabricMat: new THREE.MeshLambertMaterial({ color: '#9ca3ad' }),
    brassMat: new THREE.MeshStandardMaterial({ color: '#cfa968', roughness: 0.32, metalness: 0.65 }),
    metalMat: new THREE.MeshStandardMaterial({ color: '#b8b2a8', roughness: 0.35, metalness: 0.55 }),
    stoveDarkMat: new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.42, metalness: 0.35 }),
    blackFrameMat: new THREE.MeshStandardMaterial({ color: '#23262b', roughness: 0.45, metalness: 0.35 }),
    mirrorMat: new THREE.MeshStandardMaterial({ color: '#dce8f0', roughness: 0.1, metalness: 0.78 }),
    curtainMat: new THREE.MeshLambertMaterial({ color: '#faf6ef' }),
    leafMat: new THREE.MeshLambertMaterial({ color: '#5b8451' }),
    leafLightMat: new THREE.MeshLambertMaterial({ color: '#7ba36a' }),
    flowerPeachMat: new THREE.MeshLambertMaterial({ color: '#eda18a' }),
    flowerCreamMat: new THREE.MeshLambertMaterial({ color: '#f8f2e2' }),
    flowerCenterMat: new THREE.MeshLambertMaterial({ color: '#efc658' }),
    soilMat: new THREE.MeshLambertMaterial({ color: '#4c382a' }),
    treeTrunkMat: new THREE.MeshLambertMaterial({ color: '#8a684b' }),
    treeCanopyMatA: new THREE.MeshLambertMaterial({ color: '#84a36d' }),
    treeCanopyMatB: new THREE.MeshLambertMaterial({ color: '#9ab47e' })
  };

  // =========================================================================
  // 1. 户外开阔草坪、西侧入户木质玄关露台、石板小路、14 棵远树与 16 簇花草（无山）
  // =========================================================================
  const meadowGround = new THREE.Mesh(
    new THREE.CircleGeometry(78, 48),
    new THREE.MeshLambertMaterial({ map: grassTex })
  );
  meadowGround.rotation.x = -Math.PI / 2;
  meadowGround.position.y = -0.075;
  meadowGround.receiveShadow = true;
  group.add(meadowGround);

  // 入户大门在西外墙 x = -6.89, z ∈ [-1.10, +0.12]，露台紧邻门外 x ∈ [-9.12, -6.98]
  const woodDeck = new THREE.Mesh(
    new THREE.BoxGeometry(2.14, 0.06, 4.4),
    new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.78 })
  );
  woodDeck.position.set(-8.05, -0.045, -0.95);
  woodDeck.receiveShadow = true;
  group.add(woodDeck);

  // 门外入户石板小路向西延伸到草坪
  const stoneMat = new THREE.MeshLambertMaterial({ color: '#d6cfc4' });
  [-9.52, -10.22, -10.95, -11.7, -12.45].forEach((sx, idx) => {
    const stone = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.04, 0.88 - idx * 0.03, 2, 0.02), stoneMat);
    stone.position.set(sx, -0.052, -0.49 + (idx % 2 === 0 ? -0.08 : 0.08));
    stone.receiveShadow = true;
    group.add(stone);
  });

  // 入户小院围栏（包裹西侧入户露台）
  const buildFence = (id: string, x1: number, z1: number, x2: number, z2: number): void => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const horiz = Math.abs(dx) >= Math.abs(dz);
    const fenceGroup = new THREE.Group();

    const railTop = new THREE.Mesh(new THREE.BoxGeometry(horiz ? len : 0.06, 0.06, horiz ? 0.06 : len), palette.oakMat);
    railTop.position.set(cx, 0.56, cz);
    const railLow = railTop.clone();
    railLow.position.y = 0.22;
    fenceGroup.add(railTop, railLow);

    const steps = Math.max(2, Math.floor(len / 0.55));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const post = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.72, 0.08, 2, 0.015), palette.darkWoodMat);
      post.position.set(THREE.MathUtils.lerp(x1, x2, t), 0.29, THREE.MathUtils.lerp(z1, z2, t));
      fenceGroup.add(post);
    }
    group.add(fenceGroup);
    addBoxCollider(colliders, id, cx, cz, horiz ? len : 0.18, horiz ? 0.18 : len);
  };
  buildFence('fence-porch-north', -10.0, -3.55, -6.98, -3.55);
  buildFence('fence-porch-south', -10.0, 1.55, -6.98, 1.55);
  buildFence('fence-porch-west-top', -10.0, -3.55, -10.0, -1.35);
  buildFence('fence-porch-west-bot', -10.0, 0.35, -10.0, 1.55);

  // 门外长椅与盆栽
  const porchBench = new THREE.Group();
  porchBench.position.set(-8.15, -0.015, 0.65);
  porchBench.rotation.y = Math.PI / 2;
  [-0.14, 0, 0.14].forEach((bz) => {
    const slat = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.045, 0.11, 2, 0.012), palette.oakMat);
    slat.position.set(0, 0.43, bz);
    slat.castShadow = true;
    porchBench.add(slat);
  });
  const benchRail = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.34), palette.darkWoodMat);
  benchRail.position.set(0, 0.38, 0);
  const benchLegL = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.38, 0.38, 2, 0.015), palette.darkWoodMat);
  benchLegL.position.set(-0.46, 0.19, 0);
  const benchLegR = benchLegL.clone();
  benchLegR.position.x = 0.46;
  porchBench.add(benchRail, benchLegL, benchLegR);
  group.add(porchBench);
  addBoxCollider(colliders, 'porch-bench', -8.15, 0.65, 0.5, 1.25);

  const porchPlantA = createOrganicPlant(0.95, palette, true, true);
  porchPlantA.position.set(-9.45, -0.075, -3.05);
  const porchPlantB = createOrganicPlant(0.92, palette, false, false);
  porchPlantB.position.set(-9.45, -0.075, 1.15);
  group.add(porchPlantA, porchPlantB);

  // 门口暖光壁灯
  const lanternBody = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.24, 0.16, 2, 0.02), palette.darkWoodMat);
  lanternBody.position.set(-7.05, 1.72, 0.28);
  const porchBulbMat = new THREE.MeshStandardMaterial({ color: '#ffe3b3', emissive: '#ffbd66', emissiveIntensity: 0.75, roughness: 0.4 });
  const lanternGlow = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), porchBulbMat);
  lanternGlow.position.set(-7.08, 1.7, 0.28);
  group.add(lanternBody, lanternGlow);

  // 14 棵与新三居室保持舒适间距的草地绿树（距建筑外缘约 8m~18m，视野开阔无山）
  const treeSpecs: Array<[number, number, number]> = [
    [-16.2, -1.8, 1.15],
    [-15.8, -11.5, 1.25],
    [-7.2, -16.2, 1.22],
    [2.8, -16.8, 1.28],
    [13.4, -12.6, 1.2],
    [16.8, -2.5, 1.18],
    [15.6, 8.2, 1.12],
    [6.5, 14.8, 1.16],
    [-5.2, 14.2, 1.1],
    [-14.8, 10.6, 1.08],
    [-22.8, -6.4, 1.32],
    [-1.6, -22.5, 1.35],
    [21.8, -8.5, 1.26],
    [19.5, 13.8, 1.22]
  ];
  treeSpecs.forEach(([tx, tz, sc], idx) => {
    const tree = createOutsideTree(sc, palette);
    tree.position.set(tx, -0.075, tz);
    group.add(tree);
    addBoxCollider(colliders, `garden-tree-${idx}`, tx, tz, 0.44 * sc, 0.44 * sc);
  });

  // 16 簇分布于小路两侧与建筑外围草坪的粉桃/奶白小花灌木丛
  const flowerSpecs: Array<[number, number, number, boolean]> = [
    [-11.2, -2.1, 1.02, true],
    [-11.4, 1.1, 0.98, false],
    [-13.0, -3.2, 1.05, false],
    [-12.8, 2.4, 1.02, true],
    [-7.6, -8.4, 1.05, true],
    [-1.2, -8.8, 1.0, false],
    [6.4, -7.8, 1.08, true],
    [10.2, -3.6, 1.04, false],
    [10.4, 3.8, 1.06, true],
    [6.2, 7.6, 1.02, false],
    [0.6, 7.8, 1.05, true],
    [-5.8, 6.8, 1.0, false],
    [-9.2, 5.4, 1.08, true],
    [-10.8, -7.8, 1.1, false],
    [12.8, -8.2, 1.12, true],
    [11.8, 8.6, 1.06, false]
  ];
  flowerSpecs.forEach(([fx, fz, fScale, peach]) => {
    const patch = createWildflowerPatch(fScale, palette, peach);
    patch.position.set(fx, -0.075, fz);
    group.add(patch);
  });

  // =========================================================================
  // 2. 分区地面系统（客餐厅/过道/厨房/三卧采用世界坐标等比例木纹砖无缝通铺，阳台与双卫保留瓷砖）
  // =========================================================================
  const marbleFloorMat = new THREE.MeshStandardMaterial({ map: marbleTileTex, roughness: 0.45 });
  const balconyFloorMat = new THREE.MeshStandardMaterial({ map: balconyTileTex, roughness: 0.72 });
  const oakFloorMat = new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.72 });

  const addFloorSlab = (x1: number, z1: number, x2: number, z2: number, mat: THREE.Material, worldTileSize?: number): void => {
    const w = x2 - x1;
    const d = z2 - z1;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const geom = new THREE.BoxGeometry(w, 0.1, d);
    if (worldTileSize) {
      const pos = geom.attributes.position;
      const norm = geom.attributes.normal;
      const uv = geom.attributes.uv;
      for (let i = 0; i < pos.count; i += 1) {
        if (norm.getY(i) > 0.5) {
          // 木纹砖长边沿 Z 轴通铺，与西侧入户大门门框保持平行（相对原方向旋转 90°）
          uv.setXY(i, (cz + pos.getZ(i)) / worldTileSize, (cx + pos.getX(i)) / worldTileSize);
        }
      }
      uv.needsUpdate = true;
    }
    const slab = new THREE.Mesh(geom, mat);
    slab.position.set(cx, -0.05, cz);
    slab.receiveShadow = true;
    group.add(slab);
  };

  addFloorSlab(-6.89, -5.49, -0.79, -3.89, balconyFloorMat); // 阳台
  addFloorSlab(-6.89, -3.89, -4.59, -1.19, oakFloorMat, 2.0); // 厨房木纹砖通铺
  addFloorSlab(-6.89, -1.19, -4.59, 0.21, oakFloorMat, 2.0); // 入户玄关木纹砖通铺
  addFloorSlab(-4.59, -3.89, -0.79, 0.64, oakFloorMat, 2.0); // 客厅木纹砖通铺
  addFloorSlab(-4.59, 0.64, -1.65, 2.79, oakFloorMat, 2.0); // 餐厅木纹砖通铺
  addFloorSlab(-0.79, -0.69, 2.05, 0.64, oakFloorMat, 2.0); // 室内过道木纹砖通铺
  addFloorSlab(-0.79, -3.89, 2.05, -0.69, oakFloorMat, 2.0); // 客卧2木纹砖通铺
  addFloorSlab(2.05, -3.19, 3.79, -0.69, marbleFloorMat); // 主卧卫生间
  addFloorSlab(-1.65, 0.64, 0.09, 3.54, marbleFloorMat); // 公卫向南外延
  addFloorSlab(0.09, 0.64, 3.03, 3.94, oakFloorMat, 2.0); // 客卧1木纹砖通铺
  addFloorSlab(2.05, -0.69, 3.03, 0.64, oakFloorMat, 2.0); // 主卧入户角木纹砖通铺
  addFloorSlab(3.03, -0.69, 6.57, 3.15, oakFloorMat, 2.0); // 主卧木纹砖通铺

  // 入户门槛与迎宾地垫（主卧与客厅均已去掉地毯）
  const doorThreshold = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.02, 1.24, 2, 0.006), palette.oakMat);
  doorThreshold.position.set(-6.89, 0.005, -0.49);
  doorThreshold.receiveShadow = true;
  const welcomeMat = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.022, 1.08, 2, 0.01), new THREE.MeshLambertMaterial({ color: '#b4875d' }));
  welcomeMat.position.set(-7.44, -0.001, -0.49);
  welcomeMat.receiveShadow = true;
  group.add(doorThreshold, welcomeMat);

  // =========================================================================
  // 3. 3室2厅2卫1厨墙体系统（水平贯通、竖向内收 4mm，窗台关闭 cap，彻底杜绝闪烁）
  // =========================================================================
  const wallH = 2.52;
  const southH = 2.36;
  const wallT = 0.18;

  const buildWall = (
    id: string,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    height = wallH,
    addCollider = true,
    withBaseboard = true,
    withCap = true,
    insetEnd = 0
  ): void => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.max(0.05, Math.hypot(dx, dz) - insetEnd);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const isHorizontal = Math.abs(dx) >= Math.abs(dz);

    const wall = new THREE.Mesh(new THREE.BoxGeometry(isHorizontal ? length : wallT, height, isHorizontal ? wallT : length), wallMat);
    wall.position.set(cx, height / 2, cz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    if (withCap) {
      const capLen = Math.max(0.05, length - 0.004);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(isHorizontal ? capLen : wallT + 0.024, 0.038, isHorizontal ? wallT + 0.024 : capLen), wallCapMat);
      cap.position.set(cx, height + 0.019, cz);
      group.add(cap);
    }

    if (withBaseboard) {
      const safeLen = Math.max(0.05, length - 0.014);
      const baseStrip = new THREE.Mesh(
        new THREE.BoxGeometry(isHorizontal ? safeLen : wallT + 0.032, 0.082, isHorizontal ? wallT + 0.032 : safeLen),
        baseboardMat
      );
      baseStrip.position.set(cx, 0.045, cz);
      group.add(baseStrip);
    }

    if (addCollider) {
      addBoxCollider(colliders, id, cx, cz, isHorizontal ? Math.hypot(dx, dz) : wallT, isHorizontal ? wallT : Math.hypot(dx, dz));
    }
  };

  /** 构建窗户或门洞上方过梁（厚度内收 6mm 避免端面闪烁） */
  const buildLintel = (x1: number, z1: number, x2: number, z2: number, bottomY: number, topY = wallH): void => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const length = Math.max(0.05, Math.hypot(dx, dz) - 0.01);
    const h = topY - bottomY;
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const isHorizontal = Math.abs(dx) >= Math.abs(dz);
    const t = wallT - 0.006;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(isHorizontal ? length : t, h, isHorizontal ? t : length), wallMat);
    lintel.position.set(cx, bottomY + h / 2, cz);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(isHorizontal ? length : wallT + 0.022, 0.038, isHorizontal ? wallT + 0.022 : length), wallCapMat);
    cap.position.set(cx, topY + 0.019, cz);
    group.add(lintel, cap);
  };

  /** 构建室内房门门框与微开木门扇（支持指定左/右合页方向，避开通道不卡人） */
  const addRoomDoorFrame = (cx: number, cz: number, span: number, horizontal: boolean, withLeaf = false, leafSign = 1, hingeSide: -1 | 1 = -1): void => {
    const postH = 2.18;
    const halfSpan = span / 2 - 0.028;
    const postGeo = new THREE.BoxGeometry(horizontal ? 0.052 : 0.21, postH, horizontal ? 0.21 : 0.052);
    const p1 = new THREE.Mesh(postGeo, palette.oakMat);
    const p2 = new THREE.Mesh(postGeo, palette.oakMat);
    if (horizontal) {
      p1.position.set(cx - halfSpan, postH / 2, cz);
      p2.position.set(cx + halfSpan, postH / 2, cz);
    } else {
      p1.position.set(cx, postH / 2, cz - halfSpan);
      p2.position.set(cx, postH / 2, cz + halfSpan);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? span : 0.21, 0.065, horizontal ? 0.21 : span), palette.oakMat);
    topBar.position.set(cx, postH + 0.032, cz);
    group.add(p1, p2, topBar);

    if (withLeaf) {
      const leaf = new THREE.Mesh(new RoundedBoxGeometry(0.045, 2.08, 0.76, 2, 0.012), palette.creamMat);
      if (horizontal) {
        leaf.position.set(cx + hingeSide * (halfSpan - 0.06), 1.04, cz + leafSign * 0.41);
      } else {
        leaf.rotation.y = Math.PI / 2;
        leaf.position.set(cx + leafSign * 0.41, 1.04, cz + hingeSide * (halfSpan - 0.06));
      }
      group.add(leaf);
    }
  };

  // --- A. 半开放阳光阳台（北侧去掉窗下墙与上方窗户，改为黑灰色通透铁艺栏杆） ---
  buildWall('w-bal-n-l', -6.98, -5.49, -6.38, -5.49);
  buildWall('w-bal-n-r', -1.22, -5.49, -0.7, -5.49);
  const balRailingGroup = new THREE.Group();
  const railSpan = 5.16;
  const railCx = -3.8;
  const railCurb = new THREE.Mesh(new THREE.BoxGeometry(railSpan, 0.1, 0.14), wallCapMat);
  railCurb.position.set(railCx, 0.05, -5.49);
  const railTop = new THREE.Mesh(new THREE.BoxGeometry(railSpan, 0.042, 0.052), palette.blackFrameMat);
  railTop.position.set(railCx, 1.12, -5.49);
  const railBot = new THREE.Mesh(new THREE.BoxGeometry(railSpan, 0.032, 0.042), palette.blackFrameMat);
  railBot.position.set(railCx, 0.16, -5.49);
  balRailingGroup.add(railCurb, railTop, railBot);

  const postCount = 6;
  for (let i = 0; i <= postCount; i += 1) {
    const px = -6.36 + (railSpan - 0.04) * (i / postCount);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.042, 1.04, 0.048), palette.blackFrameMat);
    post.position.set(px, 0.62, -5.49);
    balRailingGroup.add(post);
  }
  const barCount = 34;
  for (let i = 1; i < barCount; i += 1) {
    const bx = -6.36 + (railSpan - 0.04) * (i / barCount);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.94, 0.022), palette.blackFrameMat);
    bar.position.set(bx, 0.64, -5.49);
    balRailingGroup.add(bar);
  }
  group.add(balRailingGroup);
  addBoxCollider(colliders, 'bal-railing', railCx, -5.49, railSpan, 0.18);
  buildWall('w-bal-w', -6.89, -5.396, -6.89, -3.984);
  buildWall('w-bal-e', -0.79, -5.396, -0.79, -3.984);

  // --- B. 北向主轴线（Z = -3.89：厨房北窗、客厅阳台黑框移门、北次卧北窗） ---
  buildWall('w-z1-kit-l', -6.98, -3.89, -6.38, -3.89);
  buildWall('w-z1-kit-sill', -6.38, -3.89, -4.92, -3.89, 0.96, true, true, false, 0.008);
  buildLintel(-6.38, -3.89, -4.92, -3.89, 2.118);
  const kitWin = createWindowUnit(1.46, 1.15, palette.blackFrameMat, glassMat, 2);
  kitWin.position.set(-5.65, 0.96 + 1.15 / 2 + 0.003, -3.89);
  group.add(kitWin);
  buildWall('w-z1-kit-r', -4.92, -3.89, -4.25, -3.89);

  // 客厅至阳台黑框玻璃推拉门（中间留出 1.42m 宽敞敞口直通阳台）
  buildLintel(-4.25, -3.89, -1.55, -3.89, 2.18);
  const balDoorL = createBlackGlassDoorPanel(0.8, 2.16, palette.blackFrameMat, glassMat);
  balDoorL.position.set(-3.85, 0.01, -3.89);
  const balDoorR = createBlackGlassDoorPanel(0.48, 2.16, palette.blackFrameMat, glassMat);
  balDoorR.position.set(-1.79, 0.01, -3.89);
  group.add(balDoorL, balDoorR);
  addBoxCollider(colliders, 'bal-door-l', -3.85, -3.89, 0.8, 0.14);
  addBoxCollider(colliders, 'bal-door-r', -1.79, -3.89, 0.48, 0.14);

  buildWall('w-z1-liv-r', -1.55, -3.89, -0.32, -3.89);
  buildWall('w-z1-nbed-sill', -0.32, -3.89, 1.56, -3.89, 0.85, true, true, false, 0.008);
  buildLintel(-0.32, -3.89, 1.56, -3.89, 2.108);
  const nBedWin = createWindowUnit(1.88, 1.25, palette.blackFrameMat, glassMat, 2);
  nBedWin.position.set(0.62, 0.85 + 1.25 / 2 + 0.003, -3.89);
  const nBedCurtains = createCurtainsUnit(1.88, 1.25, palette);
  nBedCurtains.position.set(0.62, 1.48, -3.86);
  group.add(nBedWin, nBedCurtains);
  buildWall('w-z1-nbed-r', 1.56, -3.89, 2.14, -3.89);

  // --- C. 主卫北外墙与东外墙（Z = -3.19, X = +3.79） ---
  buildWall('w-mbath-n-l', 1.96, -3.19, 2.42, -3.19);
  buildWall('w-mbath-n-sill', 2.42, -3.19, 3.34, -3.19, 1.28, true, false, false, 0.008);
  buildLintel(2.42, -3.19, 3.34, -3.19, 2.148);
  const mbathWin = createWindowUnit(0.92, 0.86, palette.blackFrameMat, glassMat, 2);
  mbathWin.position.set(2.88, 1.28 + 0.86 / 2 + 0.003, -3.19);
  group.add(mbathWin);
  buildWall('w-mbath-n-r', 3.34, -3.19, 3.88, -3.19);
  buildWall('w-mbath-e', 3.79, -3.096, 3.79, -0.784);

  // --- D. 西外墙（厨房西墙 + 入户大门）与入户南墙 ---
  buildWall('w-kit-w', -6.89, -3.796, -6.89, -1.284);
  buildLintel(-6.89, -1.1, -6.89, 0.12, 2.18);
  addRoomDoorFrame(-6.89, -0.49, 1.22, false, false);
  // 敞开的深胡桃木入户大门（内开靠向玄关南墙）
  const entryDoorPivot = new THREE.Group();
  entryDoorPivot.position.set(-6.45, 1.04, 0.02);
  const entryDoorPanel = new THREE.Mesh(new RoundedBoxGeometry(0.92, 2.08, 0.055, 2, 0.015), palette.darkWoodMat);
  entryDoorPanel.castShadow = true;
  const entryHandle = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 6), palette.brassMat);
  entryHandle.position.set(0.34, -0.04, -0.045);
  entryDoorPivot.add(entryDoorPanel, entryHandle);
  group.add(entryDoorPivot);

  buildWall('w-entry-s', -6.98, 0.21, -4.5, 0.21);

  // --- E. 厨房南黑框移门墙（Z = -1.19）与厨房/电视/餐厅西纵墙（X = -4.59） ---
  buildWall('w-kit-s-l', -6.98, -1.19, -6.34, -1.19);
  buildLintel(-6.34, -1.19, -4.68, -1.19, 2.18);
  const kitGlassDoor = createBlackGlassDoorPanel(0.6, 2.16, palette.blackFrameMat, glassMat);
  kitGlassDoor.position.set(-4.98, 0.01, -1.19);
  group.add(kitGlassDoor);
  addBoxCollider(colliders, 'kit-door-r', -4.98, -1.19, 0.6, 0.14);

  buildWall('w-tv-divider', -4.59, -3.796, -4.59, -1.284);
  buildWall('w-din-w', -4.59, 0.304, -4.59, 2.696);

  // --- F. 客厅/客卧2分隔纵墙（X = -0.79）与过道北轴线（Z = -0.69，客卧2改为向右侧东墙开门） ---
  buildWall('w-liv-nbed', -0.79, -3.796, -0.79, -0.784);
  buildWall('w-nbed-s-l', -0.88, -0.69, 0.96, -0.69);
  buildLintel(0.96, -0.69, 1.94, -0.69, 2.2);
  addRoomDoorFrame(1.45, -0.69, 0.98, true, true, -1, 1);

  buildWall('w-hall-mbath-pier', 1.94, -0.69, 2.78, -0.69);
  buildLintel(2.78, -0.69, 3.66, -0.69, 2.2);
  addRoomDoorFrame(3.22, -0.69, 0.88, true, false);

  buildWall('w-mbed-n-l', 3.66, -0.69, 3.88, -0.69);
  buildWall('w-mbed-n-sill', 3.88, -0.69, 4.66, -0.69, 0.85, true, true, false, 0.008);
  buildLintel(3.88, -0.69, 4.66, -0.69, 2.108);
  const mBedNorthWin = createWindowUnit(0.78, 1.25, palette.blackFrameMat, glassMat, 1);
  mBedNorthWin.position.set(4.27, 0.85 + 1.25 / 2 + 0.003, -0.69);
  group.add(mBedNorthWin);
  buildWall('w-mbed-n-r', 4.66, -0.69, 6.66, -0.69);

  // 北次卧/主卫分隔纵墙 + 主卧入户门洞（X = +2.05）
  buildWall('w-nbed-mbath', 2.05, -3.796, 2.05, -0.784);
  buildLintel(2.05, -0.59, 2.05, 0.54, 2.2);
  addRoomDoorFrame(2.05, -0.025, 1.13, false, false);

  // --- G. 过道南轴线（Z = +0.64：客卫门、南次卧门）与各南侧纵墙 ---
  buildWall('w-gbath-n-l', -1.74, 0.64, -0.92, 0.64);
  buildLintel(-0.92, 0.64, -0.04, 0.64, 2.2);
  addRoomDoorFrame(-0.48, 0.64, 0.88, true, false);
  buildWall('w-gbath-sbed-pier', -0.04, 0.64, 0.26, 0.64);
  buildLintel(0.26, 0.64, 1.18, 0.64, 2.2);
  addRoomDoorFrame(0.72, 0.64, 0.92, true, true, 1);
  buildWall('w-sbed-n-r', 1.18, 0.64, 3.12, 0.64);

  buildWall('w-din-gbath', -1.65, 0.734, -1.65, 3.446);
  buildWall('w-gbath-sbed', 0.09, 0.734, 0.09, 3.846);
  buildWall('w-sbed-mbed', 3.03, 0.734, 3.03, 3.846);
  buildWall('w-mbed-e', 6.57, -0.596, 6.57, 3.056);

  // --- H. 南侧外墙（餐厅大窗、向外延伸的公卫南墙、客卧1大窗、主卧平齐无飘窗南墙） ---
  buildWall('w-din-s-l', -4.68, 2.79, -4.12, 2.79, southH);
  buildWall('w-din-s-sill', -4.12, 2.79, -2.14, 2.79, 0.74, true, true, false, 0.008);
  const dinWin = createWindowUnit(1.98, 1.32, palette.blackFrameMat, glassMat, 2);
  dinWin.position.set(-3.13, 0.74 + 1.32 / 2 + 0.003, 2.79);
  group.add(dinWin);
  buildWall('w-din-s-r', -2.14, 2.79, -1.56, 2.79, southH);

  // 公卫南外墙外延至 Z = +3.54
  buildWall('w-gbath-s-l', -1.74, 3.54, -1.25, 3.54, southH);
  buildWall('w-gbath-s-sill', -1.25, 3.54, -0.35, 3.54, 1.24, true, false, false, 0.008);
  const gbathWin = createWindowUnit(0.9, 0.85, palette.blackFrameMat, glassMat, 2);
  gbathWin.position.set(-0.8, 1.24 + 0.85 / 2 + 0.003, 3.54);
  group.add(gbathWin);
  buildWall('w-gbath-s-r', -0.35, 3.54, 0.18, 3.54, southH);

  // 客卧1（南次卧）南大窗（Z = +3.94）
  buildWall('w-sbed-s-l', 0.0, 3.94, 0.54, 3.94, southH);
  buildWall('w-sbed-s-sill', 0.54, 3.94, 2.54, 3.94, 0.76, true, true, false, 0.008);
  const sBedWin = createWindowUnit(2.0, 1.32, palette.blackFrameMat, glassMat, 2);
  sBedWin.position.set(1.54, 0.76 + 1.32 / 2 + 0.003, 3.94);
  group.add(sBedWin);
  buildWall('w-sbed-s-r', 2.54, 3.94, 3.12, 3.94, southH);

  // 主卧平齐南外墙（Z = +3.15，已去掉凸出飘窗台，改为简洁平窗）
  buildWall('w-mbed-s-l', 3.03, 3.15, 3.64, 3.15, southH);
  buildWall('w-mbed-s-sill', 3.64, 3.15, 5.98, 3.15, 0.76, true, true, false, 0.008);
  const mBedSouthWin = createWindowUnit(2.34, 1.32, palette.blackFrameMat, glassMat, 3);
  mBedSouthWin.position.set(4.81, 0.76 + 1.32 / 2 + 0.003, 3.15);
  group.add(mBedSouthWin);
  buildWall('w-mbed-s-r', 5.98, 3.15, 6.66, 3.15, southH);

  // =========================================================================
  // 4. 阳台固定家具（洗衣烘干双机柜、晾衣架、木质储物架）
  // =========================================================================
  const laundryGroup = new THREE.Group();
  laundryGroup.position.set(-6.44, 0, -4.68);
  const laundryTop = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.05, 1.32, 2, 0.015), palette.creamMat);
  laundryTop.position.y = 0.9;
  laundryGroup.add(laundryTop);
  [-0.32, 0.32].forEach((lz) => {
    const machine = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.84, 0.58, 2, 0.025), palette.greyFabricMat);
    machine.position.set(0, 0.43, lz);
    machine.castShadow = true;
    const drumRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 7, 14), palette.blackFrameMat);
    drumRim.rotation.y = Math.PI / 2;
    drumRim.position.set(0.285, 0.44, lz);
    const drumGlass = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), palette.stoveDarkMat);
    drumGlass.rotation.y = Math.PI / 2;
    drumGlass.position.set(0.29, 0.44, lz);
    laundryGroup.add(machine, drumRim, drumGlass);
  });
  const wallLaundryCab = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.62, 1.28, 2, 0.015), palette.whiteMat);
  wallLaundryCab.position.set(-0.12, 1.88, 0);
  laundryGroup.add(wallLaundryCab);
  group.add(laundryGroup);
  addBoxCollider(colliders, 'balcony-laundry', -6.44, -4.68, 0.66, 1.34);

  // 阳台右端原木收纳架（已去掉晾衣架，保留开阔半开放阳台活动区）
  const balShelf = new THREE.Group();
  balShelf.position.set(-1.18, 0, -4.68);
  const bsFrame = new THREE.Mesh(new RoundedBoxGeometry(0.54, 1.48, 1.12, 2, 0.02), palette.oakMat);
  bsFrame.position.y = 0.74;
  bsFrame.castShadow = true;
  const balPlant = createOrganicPlant(0.72, palette, true, true);
  balPlant.position.set(0, 1.48, 0.25);
  balShelf.add(bsFrame, balPlant);
  group.add(balShelf);
  addBoxCollider(colliders, 'balcony-shelf', -1.18, -4.68, 0.58, 1.14);

  // =========================================================================
  // 5. 厨房（U 型统一灰色台面 + 拿→洗→切→炒黄金动线：冰箱→东侧水槽→北窗砧板→西侧铁炒锅）
  // =========================================================================
  const kitchenGroup = new THREE.Group();
  // 三段 U 型橱柜共用统一现代灰石英石台面材质（关闭局部阴影投射，避免西墙斜影导致三边色差）
  const kitCounterMat = new THREE.MeshLambertMaterial({ color: '#a8adb5' });

  // 西侧炒菜主台面（x ∈ [-6.79, -6.11], z ∈ [-3.78, -1.34]）
  const kitWestBase = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.78, 2.4, 2, 0.015), palette.whiteMat);
  kitWestBase.position.set(-6.47, 0.45, -2.55);
  kitWestBase.castShadow = true;
  const kitWestKick = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 2.34), palette.darkWoodMat);
  kitWestKick.position.set(-6.49, 0.04, -2.55);
  const kitWestTop = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.06, 2.44, 2, 0.012), kitCounterMat);
  kitWestTop.position.set(-6.45, 0.87, -2.56);
  kitchenGroup.add(kitWestBase, kitWestKick, kitWestTop);

  [-3.38, -2.8, -2.22, -1.64].forEach((dz) => {
    const door = createShakerDoor(0.54, 0.72, 0.032, palette.sageCabMat, palette.sageCabInsetMat, palette.brassMat, 'top-h');
    door.rotation.y = Math.PI / 2;
    door.position.set(-6.15, 0.45, dz);
    kitchenGroup.add(door);
  });

  // 双眼燃气灶 + 带木柄中式铁炒锅 + 深灰油烟机
  const cooktop = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.022, 0.68, 2, 0.01), palette.stoveDarkMat);
  cooktop.position.set(-6.44, 0.912, -2.62);
  [-2.8, -2.44].forEach((bz) => {
    const burnerGrate = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.01, 6, 12), palette.metalMat);
    burnerGrate.rotation.x = Math.PI / 2;
    burnerGrate.position.set(-6.44, 0.928, bz);
    kitchenGroup.add(burnerGrate);
  });

  // 立体中式炒锅（宽口深弧黑铁锅体 + 木质长柄 + 侧边防烫耳柄）
  const wokIronMat = new THREE.MeshStandardMaterial({ color: '#222428', roughness: 0.4, metalness: 0.52, side: THREE.DoubleSide });
  const wokGroup = new THREE.Group();
  wokGroup.position.set(-6.44, 0.93, -2.44);
  const wokBowl = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44), wokIronMat);
  wokBowl.position.y = 0.16;
  const wokRim = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.009, 6, 16), wokIronMat);
  wokRim.rotation.x = Math.PI / 2;
  wokRim.position.y = 0.132;
  const wokHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.21, 7), palette.darkWoodMat);
  wokHandle.position.set(0.22, 0.175, 0.07);
  wokHandle.rotation.z = -1.18;
  wokHandle.rotation.y = -0.32;
  const wokEar = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 10, Math.PI), wokIronMat);
  wokEar.position.set(-0.17, 0.132, -0.02);
  wokEar.rotation.x = Math.PI / 2;
  wokEar.rotation.z = Math.PI / 2;
  wokGroup.add(wokBowl, wokRim, wokHandle, wokEar);

  const hoodChimney = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.34), palette.charcoalMat);
  hoodChimney.position.set(-6.64, 2.15, -2.62);
  const hoodCanopy = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.18, 0.78, 2, 0.02), palette.charcoalMat);
  hoodCanopy.position.set(-6.54, 1.78, -2.62);
  const kitTileBack = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.86, 2.38), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.42 }));
  kitTileBack.position.set(-6.78, 1.33, -2.55);
  kitchenGroup.add(cooktop, wokGroup, hoodChimney, hoodCanopy, kitTileBack);

  // 北窗下切菜备餐台面（x ∈ [-6.11, -4.69], z ∈ [-3.78, -3.12]，放砧板与菜刀，紧邻炒菜区）
  const kitNorthBase = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.78, 0.6, 2, 0.015), palette.whiteMat);
  kitNorthBase.position.set(-5.4, 0.45, -3.46);
  const kitNorthTop = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.06, 0.66, 2, 0.012), kitCounterMat);
  kitNorthTop.position.set(-5.4, 0.87, -3.45);
  [-5.76, -5.06].forEach((dx) => {
    const door = createShakerDoor(0.64, 0.72, 0.032, palette.sageCabMat, palette.sageCabInsetMat, palette.brassMat, 'top-h');
    door.position.set(dx, 0.45, -3.15);
    kitchenGroup.add(door);
  });
  // 原木大砧板与厨师刀位于北窗台面中央（洗→切→炒衔接位）
  const cutBoard = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.024, 0.3, 2, 0.008), palette.oakMat);
  cutBoard.position.set(-5.58, 0.912, -3.44);
  const knifeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.005, 0.048), palette.metalMat);
  knifeBlade.position.set(-5.6, 0.928, -3.43);
  knifeBlade.rotation.y = 0.28;
  const knifeHandle = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.014, 0.022, 2, 0.004), palette.darkWoodMat);
  knifeHandle.position.set(-5.49, 0.93, -3.46);
  knifeHandle.rotation.y = 0.28;
  kitchenGroup.add(kitNorthBase, kitNorthTop, cutBoard, knifeBlade, knifeHandle);

  // 东侧冰箱隔壁洗菜水槽台面（x ∈ [-5.31, -4.69], z ∈ [-3.12, -1.93]，拿完菜转身即洗）
  const kitEastBase = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.78, 1.19, 2, 0.015), palette.whiteMat);
  kitEastBase.position.set(-4.99, 0.45, -2.525);
  kitEastBase.castShadow = true;
  const kitEastKick = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 1.15), palette.darkWoodMat);
  kitEastKick.position.set(-4.97, 0.04, -2.525);
  const kitEastTop = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.06, 1.19, 2, 0.012), kitCounterMat);
  kitEastTop.position.set(-5.0, 0.87, -2.525);
  [-2.83, -2.23].forEach((dz) => {
    const door = createShakerDoor(0.56, 0.72, 0.032, palette.sageCabMat, palette.sageCabInsetMat, palette.brassMat, 'top-h');
    door.rotation.y = -Math.PI / 2;
    door.position.set(-5.29, 0.45, dz);
    kitchenGroup.add(door);
  });
  // 不锈钢水槽与弯颈水龙头移至冰箱隔壁东侧台面（朝向西侧站位）
  const sinkRim = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.025, 0.58, 2, 0.01), palette.metalMat);
  sinkRim.position.set(-5.02, 0.91, -2.48);
  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.012, 0.5), palette.stoveDarkMat);
  sinkBasin.position.set(-5.02, 0.924, -2.48);
  const faucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.24, 8), palette.metalMat);
  faucetStem.position.set(-4.82, 1.02, -2.48);
  const faucetSpout = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.013, 6, 10, Math.PI), palette.metalMat);
  faucetSpout.position.set(-4.9, 1.14, -2.48);
  kitchenGroup.add(kitEastBase, kitEastKick, kitEastTop, sinkRim, sinkBasin, faucetStem, faucetSpout);

  // 厨房东墙双开门冰箱紧贴南玻璃移门（x = -4.99, z = -1.61，北面与 U 型台面紧密贴合）
  const fridgeGroup = new THREE.Group();
  fridgeGroup.position.set(-4.99, 0, -1.61);
  const fridgeTop = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.98, 0.62, 2, 0.045), palette.creamMat);
  fridgeTop.position.y = 1.1;
  fridgeTop.castShadow = true;
  const fridgeBot = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.54, 0.62, 2, 0.045), palette.creamMat);
  fridgeBot.position.y = 0.32;
  fridgeBot.castShadow = true;
  const fridgeSeam = new THREE.Mesh(new THREE.BoxGeometry(0.615, 0.018, 0.635), palette.stoveDarkMat);
  fridgeSeam.position.y = 0.6;
  const fridgeHandleA = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.32, 0.036, 2, 0.008), palette.metalMat);
  fridgeHandleA.position.set(-0.312, 1.02, 0.14);
  const fridgeHandleB = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.2, 0.036, 2, 0.008), palette.metalMat);
  fridgeHandleB.position.set(-0.312, 0.38, 0.14);
  const stickyNote = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.11, 0.11), new THREE.MeshLambertMaterial({ color: '#f4df9a' }));
  stickyNote.position.set(-0.305, 1.25, -0.06);
  fridgeGroup.add(fridgeTop, fridgeBot, fridgeSeam, fridgeHandleA, fridgeHandleB, stickyNote);
  kitchenGroup.add(fridgeGroup);
  group.add(kitchenGroup);

  addBoxCollider(colliders, 'kitchen-west-counter', -6.45, -2.55, 0.68, 2.44);
  addBoxCollider(colliders, 'kitchen-north-counter', -5.42, -3.45, 1.46, 0.66);
  addBoxCollider(colliders, 'kitchen-east-counter', -5.0, -2.54, 0.62, 1.22);
  addBoxCollider(colliders, 'kitchen-fridge', -4.99, -1.61, 0.62, 0.64);

  // =========================================================================
  // 6. 客厅整面顶天立地满墙电视柜（中间镂空放电视）、餐厅原木餐边柜与挂画
  // =========================================================================
  // 整面满墙电视柜（x ∈ [-4.50, -4.08], z ∈ [-3.78, -1.22], 中间镂空 1.56m × 1.26m 电视位）
  const fullWallTvCab = new THREE.Group();
  fullWallTvCab.position.set(-4.29, 0, -2.5);
  // 底部通长地柜（y = 0..0.46）
  const tvBotBody = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.44, 2.54, 2, 0.015), palette.whiteMat);
  tvBotBody.position.y = 0.22;
  tvBotBody.castShadow = true;
  tvBotBody.receiveShadow = true;
  const tvBotTop = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.036, 2.56, 2, 0.01), palette.oakMat);
  tvBotTop.position.y = 0.455;
  fullWallTvCab.add(tvBotBody, tvBotTop);
  [-0.93, -0.31, 0.31, 0.93].forEach((dz) => {
    const drw = createShakerDoor(0.58, 0.36, 0.026, palette.creamMat, palette.whiteMat, palette.brassMat, 'top-h');
    drw.rotation.y = Math.PI / 2;
    drw.position.set(0.215, 0.22, dz);
    fullWallTvCab.add(drw);
  });

  // 北侧通顶高柜（z ∈ [-1.27, -0.79]）
  const tvLeftTower = new THREE.Mesh(new RoundedBoxGeometry(0.42, 1.94, 0.48, 2, 0.015), palette.whiteMat);
  tvLeftTower.position.set(0, 1.44, -1.03);
  tvLeftTower.castShadow = true;
  const tvLeftDoor = createShakerDoor(0.44, 1.84, 0.026, palette.creamMat, palette.whiteMat, palette.brassMat, 'side-v', 1);
  tvLeftDoor.rotation.y = Math.PI / 2;
  tvLeftDoor.position.set(0.215, 1.44, -1.03);
  fullWallTvCab.add(tvLeftTower, tvLeftDoor);

  // 南侧通顶高柜 + 开放展示格（z ∈ [+0.79, +1.27]）
  const tvRightBot = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.68, 0.48, 2, 0.015), palette.whiteMat);
  tvRightBot.position.set(0, 0.81, 1.03);
  const tvRightDoor = createShakerDoor(0.44, 0.62, 0.026, palette.creamMat, palette.whiteMat, palette.brassMat, 'side-v', -1);
  tvRightDoor.rotation.y = Math.PI / 2;
  tvRightDoor.position.set(0.215, 0.81, 1.03);
  const tvRightBack = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.26, 0.48), palette.oakMat);
  tvRightBack.position.set(-0.18, 1.78, 1.03);
  const tvRightSideA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.26, 0.036), palette.oakMat);
  tvRightSideA.position.set(0, 1.78, 0.8);
  const tvRightSideB = tvRightSideA.clone();
  tvRightSideB.position.z = 1.26;
  fullWallTvCab.add(tvRightBot, tvRightDoor, tvRightBack, tvRightSideA, tvRightSideB);
  [1.16, 1.56, 1.96, 2.38].forEach((sy) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.032, 0.46), palette.oakMat);
    shelf.position.set(0, sy, 1.03);
    fullWallTvCab.add(shelf);
  });

  // 顶部吊柜桥接（跨过电视镂空上方 y ∈ [1.76, 2.41]）
  const tvTopBridge = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.65, 1.58, 2, 0.015), palette.whiteMat);
  tvTopBridge.position.set(0, 2.085, 0);
  tvTopBridge.castShadow = true;
  fullWallTvCab.add(tvTopBridge);
  [-0.51, 0, 0.51].forEach((dz) => {
    const upDoor = createShakerDoor(0.49, 0.58, 0.026, palette.creamMat, palette.whiteMat, palette.brassMat, 'bottom-h');
    upDoor.rotation.y = Math.PI / 2;
    upDoor.position.set(0.215, 2.085, dz);
    fullWallTvCab.add(upDoor);
  });

  // 镂空电视位温润原木饰面背板
  const tvNicheBack = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.28, 1.58), palette.oakMat);
  tvNicheBack.position.set(-0.185, 1.11, 0);
  fullWallTvCab.add(tvNicheBack);
  group.add(fullWallTvCab);
  addBoxCollider(colliders, 'living-tv-wall-cab', -4.29, -2.5, 0.44, 2.56);

  // 餐厅西侧整墙延长通顶原木 + 奶白开放格餐边柜（满墙铺满 z ∈ [+0.30, +2.70]，原地面绿植移上台面）
  const sideboard = new THREE.Group();
  sideboard.position.set(-4.28, 0, 1.5);
  const sbLen = 2.4;
  const sbLower = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.82, sbLen, 2, 0.015), palette.whiteMat);
  sbLower.position.y = 0.41;
  sbLower.castShadow = true;
  const sbCounter = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.045, sbLen + 0.02, 2, 0.012), palette.oakMat);
  sbCounter.position.y = 0.84;
  const sbBackWood = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.54, sbLen), palette.oakMat);
  sbBackWood.position.set(-0.18, 1.62, 0);
  const sbUpper = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.78, sbLen, 2, 0.015), palette.oakMat);
  sbUpper.position.set(-0.02, 2.0, 0);
  const sbSideL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.38, 0.045), palette.oakMat);
  sbSideL.position.set(0, 1.19, -sbLen / 2 + 0.022);
  const sbSideR = sbSideL.clone();
  sbSideR.position.z = sbLen / 2 - 0.022;
  sideboard.add(sbLower, sbCounter, sbBackWood, sbUpper, sbSideL, sbSideR);
  [-0.94, -0.47, 0, 0.47, 0.94].forEach((dz) => {
    const lowDoor = createShakerDoor(0.45, 0.72, 0.026, palette.creamMat, palette.whiteMat, palette.brassMat, 'top-h');
    lowDoor.rotation.y = Math.PI / 2;
    lowDoor.position.set(0.205, 0.41, dz);
    const upDoor = createShakerDoor(0.45, 0.7, 0.026, palette.whiteMat, palette.creamMat, palette.brassMat, 'bottom-h');
    upDoor.rotation.y = Math.PI / 2;
    upDoor.position.set(0.165, 2.0, dz);
    sideboard.add(lowDoor, upDoor);
  });
  // 原餐柜旁绿植移至餐边柜开放台面北端，搭配酒瓶小摆件
  const sideboardPlant = createOrganicPlant(0.62, palette, false, true);
  sideboardPlant.position.set(0.02, 0.865, -0.88);
  sideboard.add(sideboardPlant);
  [-0.28, -0.1, 0.56].forEach((bz, idx) => {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.22, 8), idx === 1 ? palette.sageMat : palette.terracottaMat);
    bottle.position.set(0.04, 0.97, bz);
    sideboard.add(bottle);
  });
  group.add(sideboard);
  addBoxCollider(colliders, 'dining-sideboard', -4.28, 1.5, 0.46, sbLen);

  // 墙面温馨挂画（客厅沙发背景墙、过道端景与主卧床头）
  const addWallArt = (x: number, y: number, z: number, rotY: number, w: number, h: number, theme: 'sunset-cat' | 'botanical' | 'warm-hills'): void => {
    const frame = new THREE.Group();
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    const border = new THREE.Mesh(new RoundedBoxGeometry(w + 0.07, h + 0.07, 0.038, 2, 0.01), palette.darkWoodMat);
    const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: createFramedArtTexture(theme) }));
    canvasMesh.position.z = 0.022;
    frame.add(border, canvasMesh);
    group.add(frame);
  };
  addWallArt(-0.9, 1.58, -2.55, -Math.PI / 2, 0.62, 0.78, 'sunset-cat');
  addWallArt(-0.9, 1.58, -1.65, -Math.PI / 2, 0.62, 0.78, 'botanical');
  addWallArt(6.46, 1.58, 1.24, -Math.PI / 2, 0.86, 0.62, 'warm-hills');
  addWallArt(0.22, 1.58, -0.58, 0, 0.56, 0.7, 'botanical');

  // =========================================================================
  // 7. 双卫生间（主卫进门左手依次洗手台+镜子→马桶→最里侧花洒淋浴区；公卫外延且淋浴区位于马桶隔壁）
  // =========================================================================
  // 主卫（X ∈ [+2.14, +3.70], Z ∈ [-3.10, -0.78]，入口门在东南侧 x ∈ [2.78, 3.66]）
  const masterVanity = createVanityUnit(0.74, palette);
  masterVanity.rotation.y = Math.PI / 2;
  masterVanity.position.set(2.4, 0, -1.2);

  const masterToilet = createToiletUnit(palette);
  masterToilet.rotation.y = Math.PI / 2;
  masterToilet.position.set(2.44, 0, -1.94);

  const masterShowerScreen = new THREE.Group();
  masterShowerScreen.position.set(2.92, 0, -2.38);
  const msFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.036, 0.04), palette.blackFrameMat);
  msFrameTop.position.y = 2.02;
  const msFramePost = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.02, 0.04), palette.blackFrameMat);
  msFramePost.position.set(0.18, 1.01, 0);
  const msGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.98), showerGlassMat);
  msGlass.position.set(-0.28, 1.01, 0);
  masterShowerScreen.add(msFrameTop, msFramePost, msGlass);

  const masterShowerUnit = createShowerAssembly(palette);
  masterShowerUnit.rotation.y = Math.PI / 2;
  masterShowerUnit.position.set(2.16, 0, -2.74);

  group.add(masterVanity, masterToilet, masterShowerScreen, masterShowerUnit);
  addBoxCollider(colliders, 'mbath-vanity', 2.4, -1.2, 0.5, 0.78);
  addBoxCollider(colliders, 'mbath-toilet', 2.44, -1.94, 0.54, 0.42);
  addBoxCollider(colliders, 'mbath-shower-glass', 2.64, -2.38, 0.96, 0.08);

  // 公卫（向南外延至 X ∈ [-1.56, 0.00], Z ∈ [+0.73, +3.45]，沿西墙一字排开：洗手台→马桶→隔壁淋浴区）
  const guestVanity = createVanityUnit(0.76, palette);
  guestVanity.rotation.y = Math.PI / 2;
  guestVanity.position.set(-1.3, 0, 1.18);

  const guestToilet = createToiletUnit(palette);
  guestToilet.rotation.y = Math.PI / 2;
  guestToilet.position.set(-1.26, 0, 2.0);

  const guestShowerScreen = new THREE.Group();
  guestShowerScreen.position.set(-0.78, 0, 2.52);
  const gsTop = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.036, 0.04), palette.blackFrameMat);
  gsTop.position.y = 2.02;
  const gsPost = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.02, 0.04), palette.blackFrameMat);
  gsPost.position.set(0.18, 1.01, 0);
  const gsGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.98), showerGlassMat);
  gsGlass.position.set(-0.28, 1.01, 0);
  guestShowerScreen.add(gsTop, gsPost, gsGlass);

  const guestShowerUnit = createShowerAssembly(palette);
  guestShowerUnit.rotation.y = Math.PI / 2;
  guestShowerUnit.position.set(-1.54, 0, 2.98);

  group.add(guestVanity, guestToilet, guestShowerScreen, guestShowerUnit);
  addBoxCollider(colliders, 'gbath-vanity', -1.3, 1.18, 0.5, 0.8);
  addBoxCollider(colliders, 'gbath-toilet', -1.26, 2.0, 0.54, 0.42);
  addBoxCollider(colliders, 'gbath-shower-glass', -1.06, 2.52, 0.96, 0.08);

  // =========================================================================
  // 8. 三间卧室固定家具（客卧2靠主卫、客卧1靠公卫、主卧红色床品大床）
  // =========================================================================
  // (1) 客卧2（靠主卫北次卧，X ∈ [-0.70, +1.96], Z ∈ [-3.80, -0.78]）：
  // 房门向右内开；床逆时针旋转 90° 后床头紧挨南侧实墙（z = -0.79）；原木衣柜贴东墙（避开右开门扇）
  const northBed = createBedroomBed(1.44, 1.86, duvetNorthTex, palette, palette.greyFabricMat);
  northBed.rotation.y = Math.PI;
  northBed.position.set(0.06, 0, -1.72);
  const northWardrobe = createStaticWardrobe(1.74, palette, 'oak', 0.52);
  northWardrobe.rotation.y = -Math.PI / 2;
  northWardrobe.position.set(1.68, 0, -2.84);
  group.add(northBed, northWardrobe);
  addBoxCollider(colliders, 'north-bed', 0.06, -1.72, 1.48, 1.9);
  addBoxCollider(colliders, 'north-wardrobe', 1.68, -2.84, 0.56, 1.78);

  // (2) 客卧1（靠公卫南次卧，X ∈ [+0.18, +2.94], Z ∈ [+0.73, +3.85]）：
  // 南窗大床 + 原木色通顶衣柜（原木书桌由 propsBuilder 承载，含绘本与可拉开抽屉礼盒）
  const southBed = createBedroomBed(1.44, 1.9, duvetSouthTex, palette, palette.walnutMat);
  southBed.rotation.y = Math.PI;
  southBed.position.set(2.14, 0, 2.84);
  const southWardrobe = createStaticWardrobe(1.58, palette, 'oak', 0.54);
  southWardrobe.position.set(2.1, 0, 1.04);
  group.add(southBed, southWardrobe);
  addBoxCollider(colliders, 'south-bed', 2.14, 2.84, 1.48, 1.94);
  addBoxCollider(colliders, 'south-wardrobe', 2.1, 1.04, 1.62, 0.58);

  // (3) 主卧（X ∈ [+3.12, +6.48], Z ∈ [-0.60, +3.06]）：
  // 东向居中全红系列床品（红床单、红被褥、双红枕头；床底已去地毯；西墙整墙衣柜由 propsBuilder 构建）
  const redSheetMat = new THREE.MeshLambertMaterial({ map: sheetMasterTex });
  const redHeadboardMat = new THREE.MeshLambertMaterial({ color: '#8f1f2b' });
  const redPillowAMat = new THREE.MeshLambertMaterial({ color: '#d83a44' });
  const redPillowBMat = new THREE.MeshLambertMaterial({ color: '#c02834' });
  const masterBed = createBedroomBed(1.6, 1.98, duvetMasterTex, palette, redHeadboardMat, redPillowAMat, redPillowBMat, redSheetMat);
  masterBed.rotation.y = -Math.PI / 2;
  masterBed.position.set(5.46, 0, 1.24);
  group.add(masterBed);
  addBoxCollider(colliders, 'master-bed', 5.46, 1.24, 2.02, 1.64);

  // 合并全部静态建筑、远景树花、厨卫与静态家具
  const batchedGroup = batchStaticMeshes(group, 'HouseBuilder');

  // =========================================================================
  // 9. 昼夜渐层天空穹顶（半径 84m，完整包裹开阔草地与远树）
  // =========================================================================
  const daySkyMat = new THREE.MeshBasicMaterial({ map: createDaySkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false });
  const daySkyDome = new THREE.Mesh(new THREE.SphereGeometry(84, 22, 14), daySkyMat);
  daySkyDome.renderOrder = -2;
  daySkyDome.matrixAutoUpdate = false;
  daySkyDome.updateMatrix();

  const nightSkyMat = new THREE.MeshBasicMaterial({ map: createNightSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false, transparent: true, opacity: 0 });
  const nightSkyDome = new THREE.Mesh(new THREE.SphereGeometry(82, 22, 14), nightSkyMat);
  nightSkyDome.renderOrder = -1;
  nightSkyDome.matrixAutoUpdate = false;
  nightSkyDome.updateMatrix();

  batchedGroup.add(daySkyDome, nightSkyDome);

  // =========================================================================
  // 10. 夜晚模式全屋各分区默认暖光照明（覆盖 3室2厅2卫1厨、阳台、玄关过道与门口露台）
  // =========================================================================
  const nightZoneSpecs: Array<{ x: number; y: number; z: number; color: string; intensity: number; distance: number }> = [
    { x: -2.72, y: 2.38, z: -2.15, color: '#ffecd1', intensity: 1.6, distance: 7.4 }, // 客厅
    { x: -3.05, y: 2.38, z: 1.68, color: '#ffe7c4', intensity: 1.5, distance: 6.4 }, // 餐厅
    { x: -5.65, y: 2.36, z: -0.49, color: '#ffe8c6', intensity: 1.3, distance: 5.8 }, // 入户玄关
    { x: 0.62, y: 2.36, z: -0.02, color: '#ffe8c6', intensity: 1.35, distance: 6.0 }, // 室内过道
    { x: -5.72, y: 2.38, z: -2.52, color: '#fff3de', intensity: 1.5, distance: 5.8 }, // 暖心厨房
    { x: -0.78, y: 2.38, z: 2.1, color: '#fff6e8', intensity: 1.45, distance: 5.4 }, // 公共卫生间
    { x: 1.56, y: 2.38, z: 2.32, color: '#ffe9ca', intensity: 1.5, distance: 6.4 }, // 客卧 1
    { x: 0.64, y: 2.38, z: -2.28, color: '#ffe9ca', intensity: 1.5, distance: 6.4 }, // 客卧 2
    { x: 2.92, y: 2.38, z: -1.94, color: '#fff6e8', intensity: 1.45, distance: 5.4 }, // 主卧卫生间
    { x: 4.82, y: 2.38, z: 1.24, color: '#ffe8c6', intensity: 1.55, distance: 6.8 }, // 温馨主卧
    { x: -3.84, y: 2.36, z: -4.68, color: '#ffe7c2', intensity: 1.3, distance: 6.8 }, // 阳光阳台
    { x: -8.05, y: 2.1, z: -1.05, color: '#ffdfa8', intensity: 1.5, distance: 7.4 } // 门口花架露台
  ];
  const nightRoomLights: NightZoneLight[] = nightZoneSpecs.map((spec) => {
    const light = new THREE.PointLight(spec.color, 0, spec.distance, 1.5);
    light.position.set(spec.x, spec.y, spec.z);
    batchedGroup.add(light);
    return { light, baseIntensity: spec.intensity };
  });

  return {
    group: batchedGroup,
    colliders,
    wallMat,
    wallCapMat,
    porchBulbMat,
    nightSkyMat,
    nightRoomLights
  };
}
