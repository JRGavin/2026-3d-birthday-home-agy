import * as THREE from 'three';

/** 确定性伪随机数生成器，避免线性取模公式在贴图上形成规律斜向点状条纹 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 创建 CanvasTexture 并统一配置 sRGB 色彩空间与重复平铺参数 */
function makeCanvasTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isColor = true): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  if (isColor) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** 生成室内浅橡木拼花地板贴图 */
export function createOakFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d9bf9d';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  const tones = ['#d7bc97', '#dfc6a4', '#d2b68f', '#dcc19d'];
  for (let row = 0; row < 8; row += 1) {
    const y = row * plankH;
    const offset = (row % 2) * 128;
    for (let col = -1; col < 3; col += 1) {
      const x = col * 256 + offset;
      ctx.fillStyle = tones[(row + col + 4) % tones.length];
      ctx.fillRect(x + 1, y + 1, 254, plankH - 2);
      ctx.strokeStyle = 'rgba(130, 96, 58, 0.14)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 6; g += 1) {
        const gy = y + 8 + g * 9;
        ctx.beginPath();
        ctx.moveTo(x + 6, gy);
        ctx.bezierCurveTo(x + 80, gy + (g % 2 === 0 ? 2 : -2), x + 170, gy + (g % 2 === 0 ? -2 : 2), x + 248, gy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(105, 76, 46, 0.25)';
      ctx.strokeRect(x, y, 256, plankH);
    }
  }
  return makeCanvasTexture(canvas, 4.5, 4.5, true);
}

/** 生成客厅米白色几何菱格带双边框地毯贴图（呼应参考图精致织物感） */
export function createGeometricRugTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f2ede3';
  ctx.fillRect(0, 0, 512, 512);

  // 使用真正随机分布的轻柔织物噪点，避免规律斜线
  const rand = createSeededRandom(101);
  for (let i = 0; i < 2400; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(186,174,158,0.12)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(Math.floor(rand() * 512), Math.floor(rand() * 512), 2, 2);
  }

  // 外圈双层编织装饰边框
  ctx.strokeStyle = 'rgba(148, 134, 118, 0.42)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.strokeStyle = 'rgba(148, 134, 118, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, 452, 452);

  ctx.save();
  ctx.beginPath();
  ctx.rect(42, 42, 428, 428);
  ctx.clip();

  ctx.strokeStyle = 'rgba(92, 82, 72, 0.22)';
  ctx.lineWidth = 2.5;
  const step = 64;
  for (let y = 32; y <= 512; y += step) {
    for (let x = 32; x <= 512; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, y - step / 2);
      ctx.lineTo(x + step / 2, y);
      ctx.lineTo(x, y + step / 2);
      ctx.lineTo(x - step / 2, y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(128, 114, 98, 0.22)';
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  }
  ctx.restore();
  return makeCanvasTexture(canvas, 1, 1, true);
}

/** 生成带留白卡纸边饰的温馨墙面插画挂画贴图 */
export function createFramedArtTexture(theme: 'sunset-cat' | 'botanical' | 'warm-hills'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  // 外圈米白卡纸留白
  ctx.fillStyle = '#faf6ef';
  ctx.fillRect(0, 0, 384, 384);
  ctx.save();
  ctx.translate(32, 32);
  const w = 320;
  const h = 320;
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();

  if (theme === 'sunset-cat') {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#e8a88d');
    sky.addColorStop(0.55, '#f6d4a4');
    sky.addColorStop(1, '#c89b86');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255, 246, 224, 0.9)';
    ctx.beginPath();
    ctx.arc(218, 128, 42, 0, Math.PI * 2);
    ctx.fill();

    // 远山与窗台剪影
    ctx.fillStyle = 'rgba(136, 102, 108, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, 235);
    ctx.quadraticCurveTo(95, 185, 195, 220);
    ctx.quadraticCurveTo(265, 240, 320, 200);
    ctx.lineTo(320, 320);
    ctx.lineTo(0, 320);
    ctx.closePath();
    ctx.fill();

    // 窗台与小猫轮廓
    ctx.fillStyle = '#e7d8c6';
    ctx.fillRect(0, 265, w, 55);
    ctx.fillStyle = '#6f5547';
    ctx.beginPath();
    ctx.ellipse(115, 242, 24, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(115, 206, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(99, 196);
    ctx.lineTo(104, 178);
    ctx.lineTo(114, 192);
    ctx.moveTo(116, 192);
    ctx.lineTo(126, 178);
    ctx.lineTo(131, 196);
    ctx.fill();
  } else if (theme === 'botanical') {
    ctx.fillStyle = '#f2ece1';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#5d7c58';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(160, 290);
    ctx.quadraticCurveTo(155, 175, 168, 48);
    ctx.stroke();

    const leaves: Array<[number, number, number, number]> = [
      [162, 220, -0.7, 36],
      [164, 200, 0.65, 36],
      [160, 160, -0.75, 34],
      [164, 140, 0.72, 34],
      [163, 100, -0.65, 28],
      [166, 85, 0.6, 26]
    ];
    leaves.forEach(([lx, ly, rot, size], idx) => {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = idx % 2 === 0 ? '#74986d' : '#8dad82';
      ctx.beginPath();
      ctx.ellipse(size * 0.55, 0, size * 0.6, size * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#f3dec2');
    bg.addColorStop(1, '#e8be9c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 249, 232, 0.85)';
    ctx.beginPath();
    ctx.arc(96, 108, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9db493';
    ctx.beginPath();
    ctx.moveTo(0, 235);
    ctx.quadraticCurveTo(110, 170, 220, 225);
    ctx.quadraticCurveTo(280, 250, 320, 215);
    ctx.lineTo(320, 320);
    ctx.lineTo(0, 320);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return makeCanvasTexture(canvas, 1, 1, true);
}

/** 生成厨房白色工字砖防溅墙贴图 */
export function createSubwayTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e7e1d7';
  ctx.fillRect(0, 0, 256, 256);

  const tileW = 64;
  const tileH = 32;
  for (let r = 0; r < 8; r += 1) {
    const offset = (r % 2) * 32;
    for (let c = -1; c < 5; c += 1) {
      ctx.fillStyle = (r + c) % 3 === 0 ? '#faf8f4' : '#f4f0e8';
      ctx.fillRect(c * tileW + offset + 2, r * tileH + 2, tileW - 4, tileH - 4);
    }
  }
  return makeCanvasTexture(canvas, 3, 1.5, true);
}

/** 生成干净细腻的暖奶白哑光墙面贴图（无规律点线，放大观看也均匀柔和） */
export function createPlasterWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f3ece2';
  ctx.fillRect(0, 0, 256, 256);
  const rand = createSeededRandom(202);
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(220, 209, 194, 0.08)' : 'rgba(255, 253, 248, 0.1)';
    ctx.fillRect(Math.floor(rand() * 256), Math.floor(rand() * 256), 3, 3);
  }
  return makeCanvasTexture(canvas, 2, 2, true);
}

/** 生成柔和织物纹理贴图（用于沙发、床品、抱枕） */
export function createFabricTexture(baseHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 256; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  return makeCanvasTexture(canvas, 3, 3, true);
}

/** 生成门口木质露台甲板贴图 */
export function createDeckWoodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b9936c';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#be9972' : '#b28b64';
    ctx.fillRect(0, y + 1, 256, 30);
    ctx.fillStyle = 'rgba(84, 58, 36, 0.25)';
    ctx.fillRect(0, y + 30, 256, 2);
  }
  return makeCanvasTexture(canvas, 4, 2, true);
}

/** 生成宽阔柔和、无规律格子点纹的屋外草地贴图 */
export function createGardenGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9db287';
  ctx.fillRect(0, 0, 256, 256);
  const rand = createSeededRandom(303);
  for (let i = 0; i < 950; i += 1) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(168, 190, 146, 0.28)' : i % 3 === 1 ? 'rgba(140, 164, 118, 0.24)' : 'rgba(182, 200, 158, 0.24)';
    ctx.beginPath();
    ctx.ellipse(rand() * 256, rand() * 256, 4 + rand() * 6, 2 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  return makeCanvasTexture(canvas, 14, 14, true);
}

/** 生成白天暖阳渐层天空穹顶贴图（奶油桃地平线柔和过渡到清透浅天蓝） */
export function createDaySkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#aac8dc');
  grad.addColorStop(0.28, '#cfe0e8');
  grad.addColorStop(0.46, '#ede5d5');
  grad.addColorStop(0.55, '#f5e2c6');
  grad.addColorStop(0.7, '#d9d8c4');
  grad.addColorStop(1.0, '#a8b796');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // 点缀几朵极柔和的淡暖白云
  ctx.fillStyle = 'rgba(255, 251, 244, 0.34)';
  const clouds: Array<[number, number, number, number]> = [
    [90, 92, 46, 12],
    [130, 88, 32, 10],
    [290, 78, 54, 14],
    [332, 82, 34, 10],
    [435, 98, 42, 11]
  ];
  clouds.forEach(([cx, cy, rx, ry]) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 生成夜晚温柔暮色星空穹顶贴图（靛蓝渐变 + 微光星点 + 淡月，绝不死黑） */
export function createNightSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#141c32');
  grad.addColorStop(0.32, '#1f2b48');
  grad.addColorStop(0.49, '#333d5c');
  grad.addColorStop(0.58, '#3f425a');
  grad.addColorStop(1.0, '#1e2433');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // 绘制柔和星光
  for (let i = 0; i < 160; i += 1) {
    const sx = (i * 197 + 23) % 512;
    const sy = 10 + ((i * 83 + 17) % 108);
    const radius = i % 7 === 0 ? 1.6 : 0.9;
    ctx.fillStyle = i % 5 === 0 ? 'rgba(255, 236, 195, 0.85)' : 'rgba(232, 240, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 一轮柔光满月与淡淡月晕
  const moonGlow = ctx.createRadialGradient(360, 62, 6, 360, 62, 34);
  moonGlow.addColorStop(0, 'rgba(255, 248, 224, 0.92)');
  moonGlow.addColorStop(0.32, 'rgba(255, 242, 206, 0.35)');
  moonGlow.addColorStop(1, 'rgba(255, 242, 206, 0)');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(360, 62, 34, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 生成客厅电视屏幕贴图（区分关闭与温馨点亮状态） */
export function createTvScreenTexture(active: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d')!;

  if (!active) {
    const grad = ctx.createLinearGradient(0, 0, 512, 288);
    grad.addColorStop(0, '#1b1d22');
    grad.addColorStop(1, '#2a2d35');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 288);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(180, 0);
    ctx.lineTo(80, 288);
    ctx.lineTo(0, 288);
    ctx.closePath();
    ctx.fill();
    return makeCanvasTexture(canvas, 1, 1, true);
  }

  const grad = ctx.createLinearGradient(0, 0, 512, 288);
  grad.addColorStop(0, '#f4c79c');
  grad.addColorStop(0.55, '#e89d88');
  grad.addColorStop(1, '#786280');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 288);

  ctx.fillStyle = 'rgba(255, 245, 224, 0.9)';
  ctx.beginPath();
  ctx.arc(380, 96, 36, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(60, 42, 46, 0.68)';
  ctx.beginPath();
  ctx.moveTo(0, 288);
  ctx.quadraticCurveTo(150, 200, 320, 238);
  ctx.quadraticCurveTo(430, 255, 512, 210);
  ctx.lineTo(512, 288);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff9f0';
  ctx.font = 'bold 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('我们的电影之夜', 44, 134);
  ctx.font = '18px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = 'rgba(255, 249, 240, 0.92)';
  ctx.fillText('正在放映 · 把今天也放进回忆清单', 44, 170);

  return makeCanvasTexture(canvas, 1, 1, true);
}

/** 生成书房软木板备忘墙贴图 */
export function createCorkboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cfa77d';
  ctx.fillRect(0, 0, 512, 320);

  const rand = createSeededRandom(404);
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(155, 110, 68, 0.14)' : 'rgba(235, 206, 172, 0.13)';
    ctx.fillRect(Math.floor(rand() * 512), Math.floor(rand() * 320), 2, 2);
  }

  const cards = [
    { x: 42, y: 40, w: 120, h: 145, color: '#f3c6be', rot: -0.05 },
    { x: 196, y: 34, w: 124, h: 148, color: '#c6dccb', rot: 0.04 },
    { x: 350, y: 44, w: 118, h: 142, color: '#f5dfab', rot: -0.03 }
  ];
  cards.forEach((card) => {
    ctx.save();
    ctx.translate(card.x + card.w / 2, card.y + card.h / 2);
    ctx.rotate(card.rot);
    ctx.fillStyle = '#fdfaf5';
    ctx.fillRect(-card.w / 2, -card.h / 2, card.w, card.h);
    ctx.fillStyle = card.color;
    ctx.fillRect(-card.w / 2 + 10, -card.h / 2 + 10, card.w - 20, card.h - 42);
    ctx.fillStyle = '#d9534f';
    ctx.beginPath();
    ctx.arc(0, -card.h / 2 + 8, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  return makeCanvasTexture(canvas, 1, 1, true);
}

/** 生成客餐厅与过道现代柔光浅灰云纹瓷砖贴图（呼应酷家乐实景铺贴） */
export function createGreyStoneTileTexture(repeatX = 4, repeatY = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cfd3d7';
  ctx.fillRect(0, 0, 512, 512);

  const rand = createSeededRandom(505);
  for (let i = 0; i < 42; i += 1) {
    const cx = rand() * 512;
    const cy = rand() * 512;
    const rx = 38 + rand() * 88;
    const ry = 18 + rand() * 44;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(246, 248, 250, 0.22)' : 'rgba(155, 162, 170, 0.16)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // 800×800 大板通铺细缝
  ctx.strokeStyle = 'rgba(128, 134, 142, 0.28)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 256) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  return makeCanvasTexture(canvas, repeatX, repeatY, true);
}

/** 生成厨卫浅白大理石瓷砖贴图 */
export function createWhiteMarbleTileTexture(repeatX = 3, repeatY = 3): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5f3ef';
  ctx.fillRect(0, 0, 512, 512);

  const rand = createSeededRandom(606);
  ctx.strokeStyle = 'rgba(182, 186, 192, 0.26)';
  ctx.lineWidth = 2;
  for (let v = 0; v < 14; v += 1) {
    const sx = rand() * 512;
    const sy = rand() * 512;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + (rand() - 0.5) * 140, sy + (rand() - 0.5) * 140, sx + (rand() - 0.5) * 220, sy + (rand() - 0.5) * 220);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(190, 186, 180, 0.35)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  return makeCanvasTexture(canvas, repeatX, repeatY, true);
}

/** 生成阳光阳台浅暖米色水磨石瓷砖贴图 */
export function createBalconyTileTexture(repeatX = 5, repeatY = 1.4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efe7d9';
  ctx.fillRect(0, 0, 256, 256);

  const rand = createSeededRandom(707);
  for (let i = 0; i < 160; i += 1) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(186, 170, 148, 0.25)' : 'rgba(255, 252, 246, 0.35)';
    ctx.fillRect(Math.floor(rand() * 256), Math.floor(rand() * 256), 3, 3);
  }
  ctx.strokeStyle = 'rgba(180, 165, 145, 0.32)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }
  return makeCanvasTexture(canvas, repeatX, repeatY, true);
}
