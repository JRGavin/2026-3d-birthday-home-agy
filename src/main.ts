import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChibiCharacter } from './scene/character';
import { buildHouseScene } from './scene/houseBuilder';
import { buildInteractiveProps, createBouquetMesh, createHeldCoffeeCup, createMouthLollipopMesh, updateShowerWaterRig } from './scene/propsBuilder';
import { CameraController } from './systems/cameraController';
import { InteractionManager } from './systems/interactions';
import { MovementController } from './systems/movement';
import { CozyParticleSystem } from './systems/particles';
import type { AppState, GiftConfig, HouseConfig, InteractableItem } from './types';
import { HudController } from './ui/hud';
import { ModalManager } from './ui/modals';
import './ui/styles.css';
import { CozyAudioManager } from './utils/audio';
import { logger } from './utils/logger';

/** 读取内置配置；若远端 JSON 获取失败则回退到安全默认配置，保证网页始终可运行 */
async function loadHouseConfig(): Promise<HouseConfig> {
  try {
    const res = await fetch('./config/house-config.json');
    if (!res.ok) {
      logger.warn('Config', `配置文件返回状态 ${res.status}，将使用兜底配置`);
      throw new Error(`HTTP ${res.status}`);
    }
    const parsed = (await res.json()) as HouseConfig;
    logger.info('Config', `已成功加载小屋配置，定制对象为 ${parsed.partnerName}`);
    return parsed;
  } catch (err) {
    logger.warn('Config', '读取 house-config.json 失败，启用内置默认文案', err);
    return {
      partnerName: '亲爱的你',
      senderName: '一直在身边的我',
      houseTitle: '我把礼物藏进了这座小屋',
      welcomeSubtitle: '',
      bouquets: [
        { id: 'rose', key: 'A', name: '红玫瑰', subtitle: '', toast: '拿了一束红玫瑰。', colorHex: '#c94356' },
        { id: 'sunflower', key: 'B', name: '向日葵', subtitle: '', toast: '拿了一束向日葵。', colorHex: '#eab308' },
        { id: 'hydrangea', key: 'C', name: '蓝绣球', subtitle: '', toast: '拿了一束蓝绣球。', colorHex: '#60a5fa' }
      ],
      drinks: [
        { id: 'latte', name: '燕麦拿铁', subtitle: '', message: '热拿铁好了，慢慢逛吧。' },
        { id: 'cocoa', name: '肉桂热可可', subtitle: '', message: '热可可好了，暖暖手吧。' }
      ],
      gifts: [
        { id: 'living-gift', order: 1, badge: '礼物 01', title: '水豚噜噜', subtitle: '', message: '把这只噜噜送给你，希望你以后看到他，就能想起我。', clue: '', roomHint: '客厅茶几', image: './gifts/capybara-lulu.jpg' },
        { id: 'desk-gift', order: 2, badge: '礼物 02', title: 'Dior 真我香水', subtitle: '', message: '送你真我香水，愿你每天认真做自己', clue: '', roomHint: '客卧1书桌抽屉', image: './gifts/dior-jadore.jpg' },
        { id: 'wardrobe-gift', order: 3, badge: '礼物 03', title: '金色素圈戒指', subtitle: '', message: '一枚简单的金色素圈戒指，想一直陪在你身边。', clue: '', roomHint: '', hidden: true, image: './gifts/gold-ring.jpg' }
      ],
      storybook: [
        { page: 1, chapter: '第一页', title: '阳光落进窗台', body: '想到理想的生活，其实都有你的身影。', quote: '有你在的每天都很温柔。', image: './storybook/page1.jpg' }
      ],
      finale: {
        title: '生日快乐',
        subtitle: '',
        letter: '谢谢你来到我的生活里。这间小屋里的 3 份礼物是我准备的小小心意，愿往后的每一天都由我陪着你。',
        wishLine: '愿你永远自由、明朗、被深深爱着。'
      }
    };
  }
}

/** 多级兼容创建 WebGLRenderer：规避部分浏览器强制 high-performance 或 GPU 沙盒导致的上下文创建失败 */
function createSafeWebGLRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  const attempts: Array<{ label: string; create: () => THREE.WebGLRenderer }> = [
    {
      label: '标准 WebGL2 抗锯齿模式',
      create: () =>
        new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false
        })
    },
    {
      label: '低开销兼容模式',
      create: () =>
        new THREE.WebGLRenderer({
          canvas,
          antialias: false,
          alpha: false,
          stencil: false,
          powerPreference: 'low-power',
          failIfMajorPerformanceCaveat: false
        })
    },
    {
      label: 'WebGL1 软件回退模式',
      create: () => {
        const ctxAttrs: WebGLContextAttributes = {
          antialias: false,
          alpha: false,
          depth: true,
          stencil: false,
          failIfMajorPerformanceCaveat: false
        };
        const gl =
          (canvas.getContext('webgl2', ctxAttrs) as WebGL2RenderingContext | null) ||
          (canvas.getContext('webgl', ctxAttrs) as WebGLRenderingContext | null) ||
          (canvas.getContext('experimental-webgl', ctxAttrs) as WebGLRenderingContext | null);
        if (!gl) {
          throw new Error('浏览器未暴露可用的 WebGL 上下文');
        }
        return new THREE.WebGLRenderer({ canvas, context: gl, antialias: false });
      }
    }
  ];

  for (const attempt of attempts) {
    try {
      const created = attempt.create();
      logger.info('WebGL', `渲染器初始化成功（${attempt.label}）`);
      return created;
    } catch (err) {
      logger.warn('WebGL', `${attempt.label}创建失败，尝试降级初始化`, err);
    }
  }
  return null;
}

/** 当浏览器彻底禁用 GPU 硬件加速/WebGL 时，展示清晰友好的排查引导卡片而非白屏 */
function renderWebGLFallbackCard(modalRoot: HTMLElement): void {
  modalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="gift-reveal-card">
        <div class="gift-pill">3D 画面初始化提示</div>
        <h2>当前浏览器未能开启 WebGL 3D 渲染</h2>
        <p class="gift-message">
          页面资源已经正常加载，但当前浏览器暂时拒绝创建 WebGL 显卡上下文（常见于浏览器关闭了硬件加速，或同时打开了多个 3D 页面导致显卡进程受限）。
        </p>
        <div class="gift-clue-box">
          1. 关闭多余的 3D 标签页后，刷新当前页面重试；<br/>
          2. 在 Chrome / Edge「设置 → 系统和性能」中打开「使用图形加速」并重启浏览器；<br/>
          3. 或直接在手机微信 / Safari / Chrome 中打开此链接体验。
        </div>
        <div style="display:flex;justify-content:flex-end;">
          <button class="primary-warm-btn" id="btn-webgl-retry" type="button">刷新重试</button>
        </div>
      </div>
    </div>
  `;
  modalRoot.querySelector('#btn-webgl-retry')?.addEventListener('click', () => window.location.reload());
}

/** 初始化 3D 渲染器、房屋模型、角色交互与动画主循环 */
async function bootstrap(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene-canvas');
  const hudRoot = document.querySelector<HTMLElement>('#hud-root');
  const modalRoot = document.querySelector<HTMLElement>('#modal-root');
  if (!canvas || !hudRoot || !modalRoot) {
    logger.error('Main', '页面挂载容器缺失，无法启动 3D 小屋');
    return;
  }

  const config = await loadHouseConfig();
  const audio = new CozyAudioManager();
  const modals = new ModalManager(modalRoot);
  modals.preloadImages(config.gifts.map((g) => g.image ?? ''));

  const state: AppState = {
    started: false,
    isDaylight: true,
    overviewMode: false,
    candlelightMode: false,
    candlesLit: true,
    isSitting: false,
    sitTarget: null,
    isLying: false,
    wardrobeOpen: false,
    guest1WardrobeOpen: false,
    guest2WardrobeOpen: false,
    drawerOpen: false,
    masterNightstandOpen: false,
    balconyDrawerOpen: false,
    lollipopStage: 'wrapped',
    guestShowerOn: false,
    masterShowerOn: false,
    livingLampOn: true,
    bedsideLampOn: true,
    tvOn: false,
    heldBouquet: null,
    discoveredGifts: new Set(),
    modalOpen: false
  };

  // 1. 渲染器与全画质光影设置（永不降分辨率、永不关阴影与环境反射；改用按需阴影贴图更新实现零画质损失提速）
  const computeCrispPixelRatio = (): number => {
    const nativeDpr = window.devicePixelRatio || 1;
    const cap = window.innerWidth <= 720 ? 2 : 1.5;
    return Math.max(1, Math.min(nativeDpr, cap));
  };

  const renderer = createSafeWebGLRenderer(canvas);
  if (!renderer) {
    logger.error('WebGL', '全部 WebGL 兼容降级策略均失败，已展示排查引导页');
    renderWebGLFallbackCard(modalRoot);
    return;
  }

  renderer.setPixelRatio(computeCrispPixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // 关闭每帧无条件重绘阴影贴图，仅在角色移动或门/抽屉/礼盒动画时按需刷新，静止/转镜头零阴影通道开销
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;

  let contextLost = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    logger.warn('WebGL', '检测到 WebGL 上下文丢失，暂停渲染并等待恢复');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    renderer.shadowMap.needsUpdate = true;
    logger.info('WebGL', 'WebGL 上下文已自动恢复');
  });

  const scene = new THREE.Scene();
  const dayBg = new THREE.Color('#f5f7f0');
  const nightBg = new THREE.Color('#1c263b');
  const currentBg = dayBg.clone();
  scene.background = currentBg;
  // 加入柔和远景雾效（28m~86m），让开阔草地与远树自然融进晴朗天空地平线
  const sceneFog = new THREE.Fog(dayBg.clone(), 28, 86);
  scene.fog = sceneFog;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environmentIntensity = 0.5;

  // 提高近裁剪面至 0.25 显著增强深度缓冲精度，扩展远裁剪面至 180 完整包裹天空穹顶
  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.25, 180);
  const cameraController = new CameraController(camera, canvas);

  // 白天保留高明度柔和天光与清新浅色地反，让整体明快通透不沉闷；夜晚保持清冷夜色与室内暖灯对比
  const dayHemiSky = new THREE.Color('#ffffff');
  const nightHemiSky = new THREE.Color('#9ab2d9');
  const dayHemiGround = new THREE.Color('#faf2e6');
  const nightHemiGround = new THREE.Color('#4a5870');
  const daySunColor = new THREE.Color('#fff6e4');
  const nightSunColor = new THREE.Color('#bfd4f5');
  const dayWallEmissive = new THREE.Color('#fffdf9');
  const nightWallEmissive = new THREE.Color('#fff8ee');

  const hemiLight = new THREE.HemisphereLight(dayHemiSky.clone(), dayHemiGround.clone(), 1.44);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(daySunColor.clone(), 1.72);
  sunLight.position.set(-9.5, 14.5, 10.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 4;
  sunLight.shadow.camera.far = 34;
  sunLight.shadow.camera.left = -10.5;
  sunLight.shadow.camera.right = 10.5;
  sunLight.shadow.camera.top = 8.5;
  sunLight.shadow.camera.bottom = -8.5;
  sunLight.shadow.bias = -0.0008;
  sunLight.shadow.normalBias = 0.055;
  scene.add(sunLight);

  // 2. 构建 3室2厅2卫1厨 小屋、道具、角色与粒子系统
  const house = buildHouseScene();
  const props = buildInteractiveProps();
  const character = new ChibiCharacter();
  character.root.position.set(-7.95, 0, -0.49);
  character.root.rotation.y = Math.PI / 2;

  let shadowDirty = true;
  const markShadowDirty = (): void => {
    shadowDirty = true;
  };

  const particles = new CozyParticleSystem();
  scene.add(house.group, props.group, character.root, particles.group);

  const allColliders = [...house.colliders, ...props.colliders];
  // 筛选全部建筑墙体、固定玻璃隔断与围栏碰撞盒，用于交互视线遮挡拦截
  const wallColliders = house.colliders.filter(
    (c) => c.id.startsWith('w-') || c.id.startsWith('bal-') || c.id.startsWith('kit-door') || c.id.startsWith('fence-')
  );
  const movement = new MovementController(allColliders);
  const interactions = new InteractionManager(wallColliders, (pos) => movement.getSpaceId(pos));

  const findGift = (id: GiftConfig['id']): GiftConfig => config.gifts.find((g) => g.id === id) ?? config.gifts[0];

  /** 统一将角色从座椅安放回安全无碰撞通道，防止起身坐标落入家具内卡死 */
  const standUpFromSeat = (): void => {
    if (!state.isSitting) {
      logger.info('Sit', '当前未处于坐下状态，跳过起身逻辑');
      return;
    }
    const target = state.sitTarget;
    state.isSitting = false;
    state.sitTarget = null;
    character.setSitting(false);
    const standPos = target === 'cake' ? props.seatAnchors.cakeStandPos : props.seatAnchors.sofaStandPos;
    character.root.position.copy(standPos);
    movement.resolvePosition(character.root.position);
    logger.info('Sit', `角色已从 ${target ?? 'unknown'} 起身至安全通道 (${character.root.position.x.toFixed(2)}, ${character.root.position.z.toFixed(2)})`);
  };

  /** 统一将角色从主卧大床起身并安放回床前安全过道 */
  const standUpFromBed = (): void => {
    if (!state.isLying) {
      return;
    }
    state.isLying = false;
    character.setLying(false);
    character.root.position.copy(props.seatAnchors.masterBedStandPos);
    movement.resolvePosition(character.root.position);
    logger.info('Bed', `角色已从主卧大床起身至过道 (${character.root.position.x.toFixed(2)}, ${character.root.position.z.toFixed(2)})`);
  };

  /** 抽屉拉开特写聚焦状态（用于客卧1首次礼盒抽屉、主卧私房钱抽屉与阳台棒棒糖抽屉，避免人物遮挡视野） */
  let drawerInspect: 'desk' | 'nightstand' | 'balcony' | null = null;
  const enterDrawerInspect = (kind: 'desk' | 'nightstand' | 'balcony', position: THREE.Vector3, lookAt: THREE.Vector3): void => {
    drawerInspect = kind;
    movement.clearInputs();
    character.root.visible = false;
    cameraController.setFocus({ position, lookAt });
    markShadowDirty();
  };
  const exitDrawerInspect = (restoreCamera = true): void => {
    if (!drawerInspect) {
      return;
    }
    drawerInspect = null;
    character.root.visible = true;
    if (restoreCamera) {
      cameraController.setFocus(null);
    }
    markShadowDirty();
  };

  /** 打开弹窗前清空残留移动按键，避免关闭后角色持续自动滑动或卡住 */
  const openModalState = (preserveFocus = false): void => {
    exitDrawerInspect(!preserveFocus);
    movement.clearInputs();
    state.modalOpen = true;
  };

  let giftOpenTimerId: number | null = null;
  const claimGift = (
    id: GiftConfig['id'],
    worldPos: THREE.Vector3,
    focusPos: THREE.Vector3,
    openAnimDelayMs = 0,
    hideCharacter = false
  ): void => {
    const firstOpen = !state.discoveredGifts.has(id);
    state.discoveredGifts.add(id);
    audio.playGiftChime();
    particles.spawnGiftSparkles(worldPos);
    openModalState(true);
    if (hideCharacter) {
      character.root.visible = false;
      markShadowDirty();
    }
    cameraController.setFocus({ position: focusPos, lookAt: worldPos });
    const gift = findGift(id);
    logger.info('Gift', `玩家已拆开礼物 ${id}，当前进度 ${state.discoveredGifts.size}/3`);

    const showRevealModal = (): void => {
      giftOpenTimerId = null;
      modals.openGiftReveal(gift, state.discoveredGifts.size, () => {
        if (hideCharacter) {
          character.root.visible = true;
          markShadowDirty();
        }
        state.modalOpen = false;
        cameraController.setFocus(null);
      });
    };

    if (giftOpenTimerId !== null) {
      window.clearTimeout(giftOpenTimerId);
      giftOpenTimerId = null;
    }
    // 首次开盒留出约 680ms 让盒盖翻开与内部礼物升出动画完整呈现，再弹出惊喜卡片
    if (firstOpen && openAnimDelayMs > 0) {
      giftOpenTimerId = window.setTimeout(showRevealModal, openAnimDelayMs);
    } else {
      showRevealModal();
    }
  };

  // 3. 注册全屋 19 处可交互对象（严格同空间 + 正脸朝向 + 墙体遮挡拦截 + 贴近边缘触发；主卧衣柜与金戒指完全隐藏无提示）
  const interactables: InteractableItem[] = [
    {
      id: 'flower-stand',
      root: props.propRoots.flowerStand,
      anchor: new THREE.Vector3(-8.15, 0, -2.02),
      bounds: [{ minX: -8.47, maxX: -7.83, minZ: -2.88, maxZ: -1.16 }],
      allowedSpaces: ['outdoor'],
      interactRadius: 0.62,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => '挑一束花',
      onInteract: () => {
        audio.playClick();
        openModalState();
        // 切换为花架正西侧无遮挡第一人称特写镜头，隐藏人物本体让三束花完整展示在画面上方
        character.root.visible = false;
        cameraController.setFocus({
          position: new THREE.Vector3(-9.75, 1.48, -2.02),
          lookAt: new THREE.Vector3(-8.15, 0.94, -2.02)
        });
        modals.openFlowerPicker(
          config.bouquets,
          (opt) => {
            state.heldBouquet = opt.id;
            character.setHeldItem(createBouquetMesh(opt.id, 0.92));
            markShadowDirty();
            hud.showToast(opt.toast);
            logger.info('Flower', `玩家选择了花束: ${opt.name}`);
          },
          () => {
            character.root.visible = true;
            state.modalOpen = false;
            cameraController.setFocus(null);
          }
        );
      }
    },
    {
      id: 'sofa',
      root: props.propRoots.sofa,
      anchor: new THREE.Vector3(-1.4, 0, -2.28),
      bounds: [{ minX: -1.87, maxX: -0.93, minZ: -3.44, maxZ: -1.12 }],
      allowedSpaces: ['living'],
      interactRadius: 0.58,
      priority: 1,
      allowWithoutFacing: () => state.isSitting && state.sitTarget === 'sofa',
      isAvailable: () => true,
      getPrompt: () => (state.isSitting && state.sitTarget === 'sofa' ? '起身' : '坐下休息'),
      onInteract: () => {
        audio.playClick();
        if (state.isSitting && state.sitTarget === 'sofa') {
          standUpFromSeat();
          return;
        }
        movement.clearInputs();
        state.isSitting = true;
        state.sitTarget = 'sofa';
        character.setSitting(true, props.seatAnchors.sofaPos, props.seatAnchors.sofaYaw);
        hud.showToast('坐下歇会儿（移动或按 E 起身）');
      }
    },
    {
      id: 'living-gift',
      root: props.propRoots.livingGift,
      anchor: new THREE.Vector3(-2.82, 0, -2.18),
      bounds: [{ minX: -3.16, maxX: -2.48, minZ: -2.62, maxZ: -1.78 }],
      allowedSpaces: ['living'],
      interactRadius: 0.58,
      priority: 3,
      isAvailable: () => true,
      getPrompt: () => (state.discoveredGifts.has('living-gift') ? '查看水豚噜噜' : '打开礼物盒'),
      onInteract: () => {
        claimGift('living-gift', new THREE.Vector3(-2.82, 0.62, -2.18), new THREE.Vector3(-2.02, 1.18, -1.52), 680);
      }
    },
    {
      id: 'living-lamp',
      root: props.propRoots.livingLamp,
      anchor: new THREE.Vector3(-1.26, 0, -3.52),
      bounds: [{ minX: -1.44, maxX: -1.08, minZ: -3.7, maxZ: -3.34 }],
      allowedSpaces: ['living'],
      interactRadius: 0.62,
      priority: 1,
      isAvailable: () => true,
      getPrompt: () => (state.livingLampOn ? '关落地灯' : '开落地灯'),
      onInteract: () => {
        state.livingLampOn = !state.livingLampOn;
        audio.playClick();
        hud.showToast(state.livingLampOn ? '已开落地灯' : '已关落地灯');
      }
    },
    {
      id: 'living-tv',
      root: props.propRoots.livingTv,
      anchor: new THREE.Vector3(-4.24, 0, -2.5),
      bounds: [{ minX: -4.51, maxX: -4.07, minZ: -3.22, maxZ: -1.78 }],
      allowedSpaces: ['living'],
      interactRadius: 0.62,
      priority: 1,
      isAvailable: () => true,
      getPrompt: () => (state.tvOn ? '关电视' : '开电视'),
      onInteract: () => {
        state.tvOn = !state.tvOn;
        audio.playClick();
        props.tvScreenMat.map = state.tvOn ? props.tvTextures.on : props.tvTextures.off;
        props.tvScreenMat.emissiveMap = state.tvOn ? props.tvTextures.on : props.tvTextures.off;
        props.tvScreenMat.emissive.set(state.tvOn ? '#ffffff' : '#000000');
        props.tvScreenMat.emissiveIntensity = state.tvOn ? 0.8 : 0;
        props.tvScreenMat.needsUpdate = true;
        hud.showToast(state.tvOn ? '已开电视' : '已关电视');
      }
    },
    {
      // 主卧隐藏衣柜：完全静默无任何交互提示，正对贴近按 E 或点击可静默开关
      id: 'wardrobe',
      root: props.propRoots.wardrobe,
      anchor: new THREE.Vector3(3.41, 0, 1.81),
      bounds: [{ minX: 3.12, maxX: 3.7, minZ: 1.05, maxZ: 2.55 }],
      allowedSpaces: ['master-bedroom'],
      interactRadius: 0.62,
      priority: 2,
      silentPrompt: true,
      isAvailable: () => true,
      getPrompt: () => '',
      onInteract: () => {
        state.wardrobeOpen = !state.wardrobeOpen;
        audio.playDoor(state.wardrobeOpen);
      }
    },
    {
      // 主卧隐藏丝绒戒指盒：打开衣柜后同样无任何提示，正对按 E 或点击即可掀开戒指盒揭晓隐藏礼物 #3
      id: 'wardrobe-gift',
      root: props.propRoots.wardrobeGift,
      anchor: new THREE.Vector3(3.45, 0, 1.53),
      bounds: [{ minX: 3.12, maxX: 3.7, minZ: 1.15, maxZ: 2.25 }],
      allowedSpaces: ['master-bedroom'],
      interactRadius: 0.62,
      priority: 3,
      silentPrompt: true,
      isAvailable: () => state.wardrobeOpen,
      getPrompt: () => '',
      onInteract: () => {
        claimGift('wardrobe-gift', new THREE.Vector3(3.45, 0.25, 1.53), new THREE.Vector3(4.38, 0.82, 1.16), 680);
      }
    },
    {
      id: 'master-nightstand',
      root: props.propRoots.masterNightstand,
      anchor: new THREE.Vector3(6.14, 0, 0.06),
      bounds: [{ minX: 5.89, maxX: 6.39, minZ: -0.2, maxZ: 0.32 }],
      allowedSpaces: ['master-bedroom'],
      interactRadius: 0.68,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => (state.masterNightstandOpen ? '关抽屉' : '开床头柜抽屉'),
      onInteract: () => {
        state.masterNightstandOpen = !state.masterNightstandOpen;
        audio.playDrawer(state.masterNightstandOpen);
        if (state.masterNightstandOpen) {
          // 拉开床头柜后切至高位俯拍特写，避开人物与柜体遮挡，清晰露出 50 元私房钱
          enterDrawerInspect('nightstand', new THREE.Vector3(5.24, 1.12, 0.24), new THREE.Vector3(5.77, 0.36, 0.06));
          hud.showToast('没错，是我的私房钱50块。', 3800);
        } else if (drawerInspect === 'nightstand') {
          exitDrawerInspect();
        }
      }
    },
    {
      id: 'bedside-lamp',
      root: props.propRoots.bedsideLamp,
      anchor: new THREE.Vector3(6.14, 0, 2.42),
      bounds: [{ minX: 5.89, maxX: 6.39, minZ: 2.16, maxZ: 2.68 }],
      allowedSpaces: ['master-bedroom'],
      interactRadius: 0.68,
      priority: 1,
      isAvailable: () => true,
      getPrompt: () => (state.bedsideLampOn ? '关床头灯' : '开床头灯'),
      onInteract: () => {
        state.bedsideLampOn = !state.bedsideLampOn;
        audio.playClick();
        hud.showToast(state.bedsideLampOn ? '已开床头灯' : '已关床头灯');
      }
    },
    {
      id: 'master-bed',
      root: props.propRoots.masterBed,
      anchor: new THREE.Vector3(5.46, 0, 1.24),
      bounds: [{ minX: 4.45, maxX: 6.47, minZ: 0.42, maxZ: 2.06 }],
      allowedSpaces: ['master-bedroom'],
      interactRadius: 0.64,
      priority: 1,
      allowWithoutFacing: () => state.isLying,
      isAvailable: () => true,
      getPrompt: () => (state.isLying ? '起身' : '躺下休息'),
      onInteract: () => {
        audio.playClick();
        if (state.isLying) {
          standUpFromBed();
          return;
        }
        movement.clearInputs();
        state.isLying = true;
        character.setLying(true, props.seatAnchors.masterBedPos, props.seatAnchors.masterBedYaw);
        hud.showToast('躺下歇会儿（移动或按 E 起身）');
      }
    },
    {
      id: 'guest1-wardrobe',
      root: props.propRoots.guest1Wardrobe,
      anchor: new THREE.Vector3(2.36, 0, 1.04),
      bounds: [{ minX: 1.82, maxX: 2.91, minZ: 0.75, maxZ: 1.33 }],
      allowedSpaces: ['guest-room-1'],
      interactRadius: 0.54,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => (state.guest1WardrobeOpen ? '关衣柜门' : '开衣柜门'),
      onInteract: () => {
        state.guest1WardrobeOpen = !state.guest1WardrobeOpen;
        audio.playDoor(state.guest1WardrobeOpen);
      }
    },
    {
      id: 'guest2-wardrobe',
      root: props.propRoots.guest2Wardrobe,
      anchor: new THREE.Vector3(1.68, 0, -2.55),
      bounds: [{ minX: 1.4, maxX: 1.96, minZ: -3.14, maxZ: -1.95 }],
      allowedSpaces: ['guest-room-2'],
      interactRadius: 0.54,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => (state.guest2WardrobeOpen ? '关衣柜门' : '开衣柜门'),
      onInteract: () => {
        state.guest2WardrobeOpen = !state.guest2WardrobeOpen;
        audio.playDoor(state.guest2WardrobeOpen);
      }
    },
    {
      id: 'guest-shower',
      root: props.propRoots.guestShower,
      anchor: new THREE.Vector3(-1.35, 0, 2.98),
      bounds: [{ minX: -1.58, maxX: -0.96, minZ: 2.66, maxZ: 3.36 }],
      allowedSpaces: ['public-bath'],
      interactRadius: 0.72,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => (state.guestShowerOn ? '关花洒' : '开花洒'),
      onInteract: () => {
        state.guestShowerOn = !state.guestShowerOn;
        audio.playWaterToggle(state.guestShowerOn);
        hud.showToast(state.guestShowerOn ? '已开花洒' : '已关花洒');
      }
    },
    {
      id: 'master-shower',
      root: props.propRoots.masterShower,
      anchor: new THREE.Vector3(2.35, 0, -2.74),
      bounds: [{ minX: 2.14, maxX: 2.74, minZ: -3.08, maxZ: -2.42 }],
      allowedSpaces: ['master-bath'],
      interactRadius: 0.72,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => (state.masterShowerOn ? '关花洒' : '开花洒'),
      onInteract: () => {
        state.masterShowerOn = !state.masterShowerOn;
        audio.playWaterToggle(state.masterShowerOn);
        hud.showToast(state.masterShowerOn ? '已开花洒' : '已关花洒');
      }
    },
    {
      id: 'balcony-drawer',
      root: props.propRoots.balconyCabinet,
      anchor: new THREE.Vector3(-1.18, 0, -4.68),
      bounds: [{ minX: -1.47, maxX: -0.89, minZ: -5.25, maxZ: -4.11 }],
      allowedSpaces: ['balcony'],
      interactRadius: 0.64,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => {
        if (!state.balconyDrawerOpen) {
          return '拉开抽屉';
        }
        if (state.lollipopStage === 'wrapped') {
          return '剥开糖衣';
        }
        if (state.lollipopStage === 'unwrapped') {
          return '吃棒棒糖';
        }
        return '关上抽屉';
      },
      onInteract: () => {
        if (!state.balconyDrawerOpen) {
          state.balconyDrawerOpen = true;
          audio.playDrawer(true);
          if (state.lollipopStage !== 'eaten') {
            // 拉开抽屉发现棒棒糖时切至无遮挡俯拍特写，避免人物遮挡抽屉内部
            enterDrawerInspect('balcony', new THREE.Vector3(-2.12, 1.24, -4.48), new THREE.Vector3(-1.56, 0.55, -4.68));
          }
          if (state.lollipopStage === 'wrapped') {
            hud.showToast('发现一根草莓棒棒糖！');
          } else if (state.lollipopStage === 'unwrapped') {
            hud.showToast('棒棒糖还在抽屉里。');
          }
          return;
        }
        if (state.lollipopStage === 'wrapped') {
          state.lollipopStage = 'unwrapped';
          props.lollipopWrapper.visible = false;
          markShadowDirty();
          audio.playCandyUnwrap();
          particles.spawnGiftSparkles(new THREE.Vector3(-1.52, 0.62, -4.68));
          hud.showToast('糖衣剥开了。');
          return;
        }
        if (state.lollipopStage === 'unwrapped') {
          state.lollipopStage = 'eaten';
          props.lollipopCandy.visible = false;
          character.setMouthLollipop(createMouthLollipopMesh());
          exitDrawerInspect();
          markShadowDirty();
          audio.playGiftChime();
          particles.spawnGiftSparkles(new THREE.Vector3(-1.52, 0.66, -4.68));
          hud.showToast('棒棒糖含在嘴里啦 🍭');
          return;
        }
        state.balconyDrawerOpen = false;
        audio.playDrawer(false);
        if (drawerInspect === 'balcony') {
          exitDrawerInspect();
        }
      }
    },
    {
      id: 'desk-drawer',
      root: props.propRoots.deskDrawer,
      anchor: new THREE.Vector3(0.42, 0, 3.28),
      bounds: [{ minX: 0.18, maxX: 0.72, minZ: 3.12, maxZ: 3.83 }],
      allowedSpaces: ['guest-room-1'],
      interactRadius: 0.62,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => {
        if (state.drawerOpen && !state.discoveredGifts.has('desk-gift')) {
          return '打开礼盒';
        }
        return state.drawerOpen ? '关抽屉' : '开抽屉';
      },
      onInteract: () => {
        if (state.drawerOpen && !state.discoveredGifts.has('desk-gift')) {
          claimGift('desk-gift', new THREE.Vector3(0.42, 0.66, 3.12), new THREE.Vector3(0.76, 1.24, 2.28), 680, true);
          return;
        }
        state.drawerOpen = !state.drawerOpen;
        audio.playDrawer(state.drawerOpen);
        if (state.drawerOpen && !state.discoveredGifts.has('desk-gift')) {
          // 首次拉开书桌抽屉露出礼盒时聚焦礼盒特写，避免角色站在桌前挡住礼盒
          enterDrawerInspect('desk', new THREE.Vector3(0.76, 1.24, 2.28), new THREE.Vector3(0.42, 0.64, 3.12));
          hud.showToast('抽屉里有个礼盒！');
        } else if (!state.drawerOpen && drawerInspect === 'desk') {
          exitDrawerInspect();
        }
      }
    },
    {
      id: 'desk-gift',
      root: props.propRoots.deskGift,
      anchor: new THREE.Vector3(0.42, 0, 3.1),
      bounds: [{ minX: 0.18, maxX: 0.72, minZ: 2.95, maxZ: 3.83 }],
      allowedSpaces: ['guest-room-1'],
      interactRadius: 0.62,
      priority: 3,
      isAvailable: () => state.drawerOpen,
      getPrompt: () => (state.discoveredGifts.has('desk-gift') ? '查看香水' : '打开礼盒'),
      onInteract: () => {
        claimGift('desk-gift', new THREE.Vector3(0.42, 0.66, 3.12), new THREE.Vector3(0.76, 1.24, 2.28), 680, true);
      }
    },
    {
      id: 'coffee-machine',
      root: props.propRoots.coffeeMachine,
      anchor: new THREE.Vector3(-6.44, 0, -1.78),
      bounds: [{ minX: -6.79, maxX: -6.11, minZ: -2.02, maxZ: -1.52 }],
      allowedSpaces: ['kitchen'],
      interactRadius: 0.62,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => '做一杯咖啡',
      onInteract: () => {
        audio.playClick();
        openModalState();
        cameraController.setFocus({
          position: new THREE.Vector3(-5.2, 1.48, -1.3),
          lookAt: new THREE.Vector3(-6.35, 1.05, -1.78)
        });
        modals.openCoffeeMenu(
          config.drinks,
          (drink) => {
            audio.playCoffeeBrew();
            character.setHeldItem(createHeldCoffeeCup());
            markShadowDirty();
            particles.setCoffeeSteam(new THREE.Vector3(-6.28, 1.06, -1.78));
            logger.info('Coffee', `玩家制作了饮品: ${drink.name}`);
          },
          () => {
            state.modalOpen = false;
            cameraController.setFocus(null);
          }
        );
      }
    },
    {
      id: 'fridge-magnets',
      root: props.propRoots.fridgeMagnets,
      anchor: new THREE.Vector3(-5.29, 0, -1.61),
      bounds: [{ minX: -5.32, maxX: -4.68, minZ: -1.94, maxZ: -1.28 }],
      allowedSpaces: ['kitchen'],
      interactRadius: 0.64,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => '查看冰箱贴',
      onInteract: () => {
        audio.playClick();
        openModalState();
        // 切到正对冰箱门的近景特写，隐藏人物让 9 枚城市冰箱贴完整展示在画面中上方
        character.root.visible = false;
        cameraController.setFocus({
          position: new THREE.Vector3(-6.22, 1.24, -1.61),
          lookAt: new THREE.Vector3(-5.29, 1.12, -1.61)
        });
        modals.openFridgeMagnetsBar(() => {
          character.root.visible = true;
          state.modalOpen = false;
          cameraController.setFocus(null);
        });
      }
    },
    {
      id: 'birthday-cake',
      root: props.propRoots.birthdayCake,
      anchor: new THREE.Vector3(-2.9, 0, 1.68),
      bounds: [{ minX: -3.52, maxX: -2.28, minZ: 0.89, maxZ: 2.47 }],
      allowedSpaces: ['dining', 'living'],
      interactRadius: 0.62,
      priority: 3,
      isAvailable: () => true,
      getPrompt: () => '坐下许愿',
      onInteract: () => {
        audio.playClick();
        openModalState();
        state.isSitting = true;
        state.sitTarget = 'cake';
        state.candlelightMode = true;
        state.isDaylight = false;
        state.candlesLit = true;
        character.setSitting(true, props.seatAnchors.cakePos, props.seatAnchors.cakeYaw);

        cameraController.setFocus({
          position: new THREE.Vector3(-2.9, 1.72, 3.35),
          lookAt: new THREE.Vector3(-2.9, 1.0, 1.45)
        });

        let finaleTimerId: number | null = null;
        const exitCakeScene = (): void => {
          if (finaleTimerId !== null) {
            window.clearTimeout(finaleTimerId);
            finaleTimerId = null;
          }
          state.modalOpen = false;
          state.candlelightMode = false;
          standUpFromSeat();
          cameraController.setFocus(null);
        };

        modals.openCandlelightWishBar(
          () => {
            if (!state.candlesLit) {
              return;
            }
            state.candlesLit = false;
            audio.playCandleBlow();
            particles.spawnCandleSmoke(new THREE.Vector3(-2.9, 0.82, 1.68));
            particles.spawnCelebrationConfetti(new THREE.Vector3(-2.9, 1.05, 1.68));
            setTimeout(() => audio.playBirthdayChord(), 380);
            logger.info('Finale', '玩家已吹灭生日蜡烛，展开生日告白信');
            finaleTimerId = window.setTimeout(() => {
              finaleTimerId = null;
              modals.openBirthdayFinale(config, state.discoveredGifts.size, exitCakeScene);
            }, 680);
          },
          exitCakeScene
        );
      }
    }
  ];
  interactions.registerItems(interactables);

  // 4. 初始化 HUD 与按钮事件
  const hud = new HudController(
    hudRoot,
    {
      onStartExplore: () => {
        audio.unlock();
        audio.playClick();
        state.started = true;
        hud.hideWelcome();
        hud.showToast('欢迎回家，慢慢逛吧。', 3200);
      },
      onToggleOverview: () => {
        audio.playClick();
        exitDrawerInspect();
        state.overviewMode = !state.overviewMode;
        cameraController.setOverview(state.overviewMode);
        hud.showToast(state.overviewMode ? '全景视角' : '跟随视角');
      },
      onToggleDayNight: () => {
        audio.playClick();
        state.isDaylight = !state.isDaylight;
        hud.showToast(state.isDaylight ? '白天模式' : '夜晚模式');
      },
      onOpenChecklist: () => {
        if (state.modalOpen) return;
        audio.playClick();
        openModalState();
        modals.openChecklist(config.gifts, state.discoveredGifts, () => {
          state.modalOpen = false;
        });
      },
      onToggleMute: () => {
        const nextMuted = !audio.isMuted();
        audio.setMuted(nextMuted);
        if (!nextMuted) {
          audio.playClick();
        }
        hud.showToast(nextMuted ? '音效已关' : '音效已开');
      },
      onOpenHelp: () => {
        if (state.modalOpen) return;
        audio.playClick();
        openModalState();
        modals.openHelp(() => {
          state.modalOpen = false;
        });
      },
      onTriggerPrompt: () => {
        const nearest = interactions.getNearest();
        if (nearest && !state.modalOpen && state.started) {
          nearest.onInteract();
        }
      },
      onTouchMove: (x, y) => {
        movement.setTouchInput(x, y);
      }
    },
    config.houseTitle,
    config.welcomeSubtitle
  );

  // 键盘 E 交互与抽屉特写 ESC 退出
  window.addEventListener('keydown', (e) => {
    if (!state.started || state.modalOpen) {
      return;
    }
    if (e.key === 'Escape' && drawerInspect) {
      e.preventDefault();
      exitDrawerInspect();
      return;
    }
    if (e.key === 'e' || e.key === 'E') {
      const nearest = interactions.getNearest();
      if (nearest) {
        e.preventDefault();
        nearest.onInteract();
      }
    }
  });

  // 鼠标直接点击场景 3D 物体触发交互（或距离太远时提示走近一些）
  canvas.addEventListener('pointerup', (e) => {
    if (!state.started || state.modalOpen || !cameraController.wasClickNotDrag()) {
      return;
    }
    const picked = interactions.pickByScreenClick(e.clientX, e.clientY, canvas, camera, character.root.position, character.root.rotation.y);
    if (!picked) {
      return;
    }
    if (picked.withinReach) {
      picked.item.onInteract();
    } else if (picked.item.silentPrompt) {
      // 隐藏交互项在未满足靠近/正对条件时静默忽略，绝不泄露任何提示
      return;
    } else if (!picked.sameSpace) {
      hud.showToast('请先走进房间', 2000);
    } else if (!picked.facing) {
      hud.showToast('请正对物品', 2000);
    } else {
      hud.showToast('再走近一点', 2000);
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(computeCrispPixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // 5. 动画主循环与只读性能诊断指标
  let lastTime = performance.now();
  let dayBlend = 1;
  let smoothedFps = 60;
  let prevCandlelightMode = false;
  let frameCount = 0;
  let perfLogged = false;
  let prevSitting = false;
  let prevLying = false;
  let prevCharVisible = true;
  let prevDynamicShadow = false;

  const countActivePointLights = (): number => {
    let active = 3;
    for (const zoneLight of house.nightRoomLights) {
      if (zoneLight.light.visible) {
        active += 1;
      }
    }
    return active;
  };

  (window as unknown as { __housePerf?: () => { calls: number; triangles: number; lights: number; fps: number } }).__housePerf = () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    lights: countActivePointLights(),
    fps: Math.round(smoothedFps)
  });

  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    if (document.hidden) {
      lastTime = now;
      return;
    }
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (dt > 0.0001) {
      smoothedFps = smoothedFps * 0.92 + (1 / dt) * 0.08;
    }

    // 若处于抽屉特写、坐下或躺下状态且按下移动键，自动退出特写或起身回到安全通道
    if (!state.modalOpen && movement.hasMoveInput()) {
      if (drawerInspect) {
        exitDrawerInspect();
      }
      if (state.isSitting) {
        standUpFromSeat();
      } else if (state.isLying) {
        standUpFromBed();
      }
    }

    const moveDisabled = !state.started || state.modalOpen || state.isSitting || state.isLying;
    const speed = movement.update(dt, character.root, cameraController.getForwardXZ(), moveDisabled);
    if (speed > 0.1) {
      audio.playStep();
    }

    character.update(dt, speed);
    cameraController.update(dt, character.root.position);
    particles.update(dt);

    // 动画插值（到位后自动收敛跳过写入，并追踪是否需要按需更新阴影贴图）
    const smooth = 1 - Math.exp(-9 * dt);
    let animActive = false;
    const lerpProp = (current: number, target: number): number => {
      if (Math.abs(current - target) < 0.0008) {
        return target;
      }
      animActive = true;
      return THREE.MathUtils.lerp(current, target, smooth);
    };
    props.wardrobeDoors.leftPivot.rotation.y = lerpProp(props.wardrobeDoors.leftPivot.rotation.y, state.wardrobeOpen ? -1.78 : 0);
    props.wardrobeDoors.rightPivot.rotation.y = lerpProp(props.wardrobeDoors.rightPivot.rotation.y, state.wardrobeOpen ? 1.78 : 0);
    props.guest1WardrobeDoors.leftPivot.rotation.y = lerpProp(props.guest1WardrobeDoors.leftPivot.rotation.y, state.guest1WardrobeOpen ? -1.48 : 0);
    props.guest1WardrobeDoors.rightPivot.rotation.y = lerpProp(props.guest1WardrobeDoors.rightPivot.rotation.y, state.guest1WardrobeOpen ? 1.48 : 0);
    props.guest2WardrobeDoors.leftPivot.rotation.y = lerpProp(props.guest2WardrobeDoors.leftPivot.rotation.y, state.guest2WardrobeOpen ? -1.48 : 0);
    props.guest2WardrobeDoors.rightPivot.rotation.y = lerpProp(props.guest2WardrobeDoors.rightPivot.rotation.y, state.guest2WardrobeOpen ? 1.48 : 0);
    props.deskDrawerPivot.position.z = lerpProp(props.deskDrawerPivot.position.z, state.drawerOpen ? 2.98 : 3.28);
    props.masterNightstandDrawerPivot.position.x = lerpProp(props.masterNightstandDrawerPivot.position.x, state.masterNightstandOpen ? 5.84 : 6.14);
    props.balconyDrawerPivot.position.z = lerpProp(props.balconyDrawerPivot.position.z, state.balconyDrawerOpen ? 0.34 : 0);

    updateShowerWaterRig(props.showers.guest, state.guestShowerOn, dt, now * 0.001);
    updateShowerWaterRig(props.showers.master, state.masterShowerOn, dt, now * 0.001);

    const updateGiftAnim = (lid: THREE.Group, glowMat: THREE.MeshBasicMaterial, opened: boolean, openAngle = -1.35): void => {
      lid.rotation.x = lerpProp(lid.rotation.x, opened ? openAngle : 0);
      glowMat.opacity = lerpProp(glowMat.opacity, opened ? 0.36 : 0);
    };
    const luluOpened = state.discoveredGifts.has('living-gift');
    updateGiftAnim(props.giftLids.living, props.giftGlowMats.living, luluOpened, -1.85);
    props.livingLuluPivot.position.y = lerpProp(props.livingLuluPivot.position.y, luluOpened ? 0.165 : 0.015);
    const nextLuluScale = lerpProp(props.livingLuluPivot.scale.x, luluOpened ? 1 : 0.68);
    props.livingLuluPivot.scale.setScalar(nextLuluScale);

    // 主卧丝绒戒指盒在打开衣柜时保持完全合上，仅在主动打开戒指盒后翻盖
    updateGiftAnim(props.giftLids.wardrobe, props.giftGlowMats.wardrobe, state.discoveredGifts.has('wardrobe-gift'), -1.6);
    const perfumeOpened = state.discoveredGifts.has('desk-gift');
    updateGiftAnim(props.giftLids.desk, props.giftGlowMats.desk, perfumeOpened, -1.78);
    props.deskPerfumePivot.position.x = lerpProp(props.deskPerfumePivot.position.x, perfumeOpened ? 0 : 0.045);
    props.deskPerfumePivot.position.y = lerpProp(props.deskPerfumePivot.position.y, perfumeOpened ? 0.055 : 0.045);
    props.deskPerfumePivot.rotation.z = lerpProp(props.deskPerfumePivot.rotation.z, perfumeOpened ? 0 : Math.PI / 2);
    const nextPerfumeScale = lerpProp(props.deskPerfumePivot.scale.x, perfumeOpened ? 1 : 0.66);
    props.deskPerfumePivot.scale.setScalar(nextPerfumeScale);

    // 按需更新阴影贴图：静止与环绕视角时零重绘，移动或开关门期间隔帧（30Hz）刷新阴影，并在停止瞬间补齐收尾帧阴影
    if (prevSitting !== state.isSitting || prevLying !== state.isLying || prevCharVisible !== character.root.visible) {
      prevSitting = state.isSitting;
      prevLying = state.isLying;
      prevCharVisible = character.root.visible;
      markShadowDirty();
    }
    const isDynamicShadow = speed > 0.01 || animActive;
    if (prevDynamicShadow && !isDynamicShadow) {
      markShadowDirty();
    }
    prevDynamicShadow = isDynamicShadow;
    if (shadowDirty || (isDynamicShadow && (frameCount & 1) === 0)) {
      renderer.shadowMap.needsUpdate = true;
      shadowDirty = false;
    }

    // 昼夜与烛光氛围平滑过渡（室外冷月光 + 室内 6 组精准跨间暖白夜灯；白天自动隐藏夜灯免片元循环）
    const targetDay = state.isDaylight && !state.candlelightMode ? 1 : 0;
    if (Math.abs(dayBlend - targetDay) > 0.001 || prevCandlelightMode !== state.candlelightMode) {
      prevCandlelightMode = state.candlelightMode;
      dayBlend = THREE.MathUtils.lerp(dayBlend, targetDay, 1 - Math.exp(-5.5 * dt));
      if (Math.abs(dayBlend - targetDay) <= 0.001) {
        dayBlend = targetDay;
      }

      const nightFactor = 1 - dayBlend;
      currentBg.copy(dayBg).lerp(nightBg, nightFactor);
      sceneFog.color.copy(currentBg);
      house.nightSkyMat.opacity = nightFactor;
      house.nightSkyDome.visible = nightFactor > 0.01;
      house.daySkyDome.visible = nightFactor < 0.99;

      const candleEnvRatio = state.candlelightMode ? 0.25 : 1;
      hemiLight.color.copy(dayHemiSky).lerp(nightHemiSky, nightFactor);
      hemiLight.groundColor.copy(dayHemiGround).lerp(nightHemiGround, nightFactor);
      hemiLight.intensity = THREE.MathUtils.lerp(0.58, 1.44, dayBlend) * (state.candlelightMode ? 0.34 : 1);

      sunLight.color.copy(daySunColor).lerp(nightSunColor, nightFactor);
      sunLight.intensity = THREE.MathUtils.lerp(0.3, 1.72, dayBlend) * candleEnvRatio;

      house.wallMat.emissive.copy(dayWallEmissive).lerp(nightWallEmissive, nightFactor);
      house.wallCapMat.emissive.copy(dayWallEmissive).lerp(nightWallEmissive, nightFactor);
      house.wallMat.emissiveIntensity = THREE.MathUtils.lerp(0.18, 0.36, dayBlend) * (state.candlelightMode ? 0.14 : 1);
      house.wallCapMat.emissiveIntensity = THREE.MathUtils.lerp(0.14, 0.4, dayBlend) * (state.candlelightMode ? 0.14 : 1);
      scene.environmentIntensity = THREE.MathUtils.lerp(0.24, 0.5, dayBlend) * (state.candlelightMode ? 0.32 : 1);
      house.porchBulbMat.emissiveIntensity = THREE.MathUtils.lerp(1.5, 0.7, dayBlend) * (state.candlelightMode ? 0.3 : 1);

      // 坐到蛋糕前许愿时全屋顶灯柔和熄灭，白天彻底关闭 visible 免片元着色器开销
      const zoneCandleRatio = state.candlelightMode ? 0 : 1;
      const zoneVisible = nightFactor > 0.01 && !state.candlelightMode;
      for (const zoneLight of house.nightRoomLights) {
        zoneLight.light.visible = zoneVisible;
        zoneLight.light.intensity = nightFactor * zoneLight.baseIntensity * zoneCandleRatio;
      }
    }

    const nightBoost = 1.65 - dayBlend * 0.7;
    const lampCandleRatio = state.candlelightMode ? 0.25 : 1;
    props.lamps.livingLight.intensity = state.livingLampOn ? 1.25 * nightBoost * lampCandleRatio : 0;
    props.lamps.livingShadeMat.emissiveIntensity = state.livingLampOn ? 0.55 : 0;
    props.lamps.bedsideLight.intensity = state.bedsideLampOn ? 1.15 * nightBoost * lampCandleRatio : 0;
    props.lamps.bedsideShadeMat.emissiveIntensity = state.bedsideLampOn ? 0.55 : 0;
    props.lamps.bedsideWallGlowMat.emissiveIntensity = state.bedsideLampOn ? 1.0 : 0;
    props.lamps.bedsideWallBeamMat.opacity = state.bedsideLampOn ? THREE.MathUtils.lerp(0.26, 0.1, dayBlend) * lampCandleRatio : 0;

    // 蛋糕 5 支烛焰闪烁动画
    props.candleFlames.forEach((flame, idx) => {
      flame.visible = state.candlesLit;
      if (state.candlesLit) {
        const flicker = 0.9 + Math.sin(now * 0.015 + idx * 1.7) * 0.16;
        flame.scale.set(0.7 * flicker, 1.55 * flicker, 0.7 * flicker);
      }
    });
    const normalCakeIntensity = THREE.MathUtils.lerp(1.45, 0.75, dayBlend);
    props.cakeLight.intensity = state.candlesLit
      ? (state.candlelightMode ? 3.2 : normalCakeIntensity) + Math.sin(now * 0.012) * 0.2
      : 0;

    // 交互就近与正脸朝向检测（隐藏项静默不展示底部提示胶囊）
    const nearest = state.started && !state.modalOpen ? interactions.updateNearest(character.root.position, character.root.rotation.y) : null;
    hud.setPrompt(nearest && !nearest.silentPrompt ? nearest.getPrompt() : null);
    hud.syncState(movement.getCurrentZoneName(character.root.position), state, audio.isMuted());

    if (!contextLost) {
      renderer.render(scene, camera);
    }

    frameCount += 1;
    if (frameCount === 90 || frameCount % 180 === 0) {
      const perfText = `calls=${renderer.info.render.calls}, triangles=${renderer.info.render.triangles}, lights=${countActivePointLights()}, fps=${Math.round(smoothedFps)}, dpr=${renderer.getPixelRatio().toFixed(2)}`;
      canvas.setAttribute('aria-label', `3D 生日小屋画布 (${perfText})`);
      if (!perfLogged) {
        perfLogged = true;
        logger.info('Perf', `运行稳态指标: ${perfText}`);
      }
    }
  };

  logger.info('Main', '3D 小屋初始化完成，启动渲染循环');
  requestAnimationFrame(animate);
}

void bootstrap();
