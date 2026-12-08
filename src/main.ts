import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChibiCharacter } from './scene/character';
import { buildHouseScene } from './scene/houseBuilder';
import { buildInteractiveProps, createBouquetMesh, createHeldCoffeeCup } from './scene/propsBuilder';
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
      welcomeSubtitle: '屋子里藏着三份小礼物、一本记录日常的绘本，还有等你许愿的烛光蛋糕。',
      bouquets: [
        { id: 'rose', key: 'A', name: '红玫瑰花束', subtitle: '热烈的偏爱', toast: '你挑了一束红玫瑰带进屋里。', colorHex: '#c94356' },
        { id: 'sunflower', key: 'B', name: '向日葵花束', subtitle: '温暖与晴朗', toast: '温暖的一束向日葵，带进屋里吧。', colorHex: '#eab308' },
        { id: 'hydrangea', key: 'C', name: '蓝绣球花束', subtitle: '安静的温柔', toast: '一束清澈温柔的蓝绣球。', colorHex: '#60a5fa' }
      ],
      drinks: [
        { id: 'latte', name: '来一杯燕麦拿铁', subtitle: '微甜焦糖拉花', message: '热拿铁做好啦，慢慢逛屋子吧。' },
        { id: 'cocoa', name: '来一杯热可可', subtitle: '绵密奶泡', message: '暖乎乎的热可可递到你手里啦。' }
      ],
      gifts: [
        { id: 'living-gift', order: 1, badge: '礼物 01', title: '蓝被窝里的水豚噜噜', subtitle: '客厅茶几礼盒挂件', message: '把这只水豚噜噜送给老婆，希望你以后每次看见它，都能想起一直爱你的我。', clue: '线索：快把这只蓝被窝水豚噜噜挂在包包或钥匙上吧。', roomHint: '在客厅原木茶几上', image: './gifts/capybara-lulu.jpg' },
        { id: 'wardrobe-gift', order: 2, badge: '礼物 02', title: '丝绒盒里的金色素圈戒指', subtitle: '主卧衣柜丝绒戒指盒', message: '简简单单的金色素圈戒指，就像我想给你的长久偏爱。', clue: '线索：打开家里衣柜里的丝绒小戒指盒。', roomHint: '先打开主卧衣柜门' },
        { id: 'desk-gift', order: 3, badge: '礼物 03', title: '抽屉里的约定卡', subtitle: '客卧原木书桌抽屉', message: '周末随时一起出发。', clue: '线索：书桌抽屉里藏着一张手写券。', roomHint: '拉开客卧1原木书桌抽屉' }
      ],
      storybook: [
        { page: 1, chapter: '第一页', title: '阳光落进窗台', body: '想到理想的生活，其实都有你的身影。', quote: '有你在的每天都很温柔。', image: './storybook/page1.jpg' }
      ],
      finale: {
        title: '生日快乐',
        subtitle: '蜡烛吹熄啦',
        letter: '愿往后的每一天都自由、明朗、被深深爱着。',
        wishLine: '永远站在你这边。'
      }
    };
  }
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

  const state: AppState = {
    started: false,
    isDaylight: true,
    overviewMode: false,
    candlelightMode: false,
    candlesLit: true,
    isSitting: false,
    sitTarget: null,
    wardrobeOpen: false,
    drawerOpen: false,
    livingLampOn: true,
    bedsideLampOn: true,
    tvOn: false,
    heldBouquet: null,
    discoveredGifts: new Set(),
    modalOpen: false
  };

  // 1. 渲染器与场景光影设置（按视口像素上限动态限制 DPR 并采用 1024 阴影贴图，保障移动时稳定 60 FPS）
  const computeSafePixelRatio = (): number => {
    const area = Math.max(1, window.innerWidth * window.innerHeight);
    const areaCap = Math.sqrt(2_100_000 / area);
    return Math.min(window.devicePixelRatio || 1, Math.max(1, Math.min(1.35, areaCap)));
  };

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(computeSafePixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const dayBg = new THREE.Color('#f3eadb');
  const nightBg = new THREE.Color('#273147');
  const currentBg = dayBg.clone();
  scene.background = currentBg;
  // 加入柔和远景雾效（28m~86m），让开阔草地与远树自然融进晴朗天空地平线
  const sceneFog = new THREE.Fog(dayBg.clone(), 28, 86);
  scene.fog = sceneFog;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environmentIntensity = 0.44;

  // 提高近裁剪面至 0.25 显著增强深度缓冲精度，扩展远裁剪面至 180 完整包裹天空穹顶
  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.25, 180);
  const cameraController = new CameraController(camera, canvas);

  // 环境光采用高明度纯净暖白地面反射色，让奶白色墙面通透洁白、彻底去除偏灰感
  const hemiLight = new THREE.HemisphereLight('#ffffff', '#f5efe6', 1.38);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#fff2db', 1.78);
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

  /** 打开弹窗前清空残留移动按键，避免关闭后角色持续自动滑动或卡住 */
  const openModalState = (): void => {
    movement.clearInputs();
    state.modalOpen = true;
  };

  const claimGift = (id: GiftConfig['id'], worldPos: THREE.Vector3, focusPos: THREE.Vector3): void => {
    state.discoveredGifts.add(id);
    audio.playGiftChime();
    particles.spawnGiftSparkles(worldPos);
    cameraController.setFocus({ position: focusPos, lookAt: worldPos });
    openModalState();
    const gift = findGift(id);
    logger.info('Gift', `玩家已拆开礼物 ${id}，当前进度 ${state.discoveredGifts.size}/3`);
    modals.openGiftReveal(gift, state.discoveredGifts.size, () => {
      state.modalOpen = false;
      cameraController.setFocus(null);
    });
  };

  // 3. 注册 13 处可交互对象（严格同空间 + 墙体遮挡拦截 + 贴近家具边缘才可触发）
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
      getPrompt: () => '挑一束花带进屋',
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
      isAvailable: () => true,
      getPrompt: () => (state.isSitting && state.sitTarget === 'sofa' ? '从沙发上起身' : '坐到沙发上休息'),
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
        hud.showToast('窝在软绵绵的沙发里歇一会儿吧，按 W/S/A/D 或 E 随时起身。');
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
      getPrompt: () => (state.discoveredGifts.has('living-gift') ? '再看看茶几上的水豚噜噜' : '看看茶几礼盒上的水豚噜噜'),
      onInteract: () => {
        claimGift('living-gift', new THREE.Vector3(-2.82, 0.58, -2.18), new THREE.Vector3(-2.05, 1.18, -1.52));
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
      getPrompt: () => (state.livingLampOn ? '关掉客厅落地灯' : '点亮客厅落地灯'),
      onInteract: () => {
        state.livingLampOn = !state.livingLampOn;
        audio.playClick();
        hud.showToast(state.livingLampOn ? '暖黄色的落地灯亮起来了。' : '关掉了客厅落地灯。');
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
      getPrompt: () => (state.tvOn ? '关闭电视画面' : '打开客厅电视'),
      onInteract: () => {
        state.tvOn = !state.tvOn;
        audio.playClick();
        props.tvScreenMat.map = state.tvOn ? props.tvTextures.on : props.tvTextures.off;
        props.tvScreenMat.emissiveMap = state.tvOn ? props.tvTextures.on : props.tvTextures.off;
        props.tvScreenMat.emissive.set(state.tvOn ? '#ffffff' : '#000000');
        props.tvScreenMat.emissiveIntensity = state.tvOn ? 0.8 : 0;
        props.tvScreenMat.needsUpdate = true;
        hud.showToast(state.tvOn ? '电视里正在放映《我们的电影之夜》。' : '电视画面已关闭。');
      }
    },
    {
      id: 'wardrobe',
      root: props.propRoots.wardrobe,
      anchor: new THREE.Vector3(3.41, 0, 1.81),
      bounds: [{ minX: 3.12, maxX: 3.7, minZ: 1.05, maxZ: 2.55 }],
      allowedSpaces: ['master-bedroom'],
      interactRadius: 0.62,
      priority: 2,
      isAvailable: () => true,
      getPrompt: () => {
        if (state.wardrobeOpen && !state.discoveredGifts.has('wardrobe-gift')) {
          return '打开衣柜里的丝绒戒指盒';
        }
        return state.wardrobeOpen ? '关上主卧衣柜门' : '打开主卧衣柜门';
      },
      onInteract: () => {
        if (state.wardrobeOpen && !state.discoveredGifts.has('wardrobe-gift')) {
          claimGift('wardrobe-gift', new THREE.Vector3(3.45, 0.25, 1.53), new THREE.Vector3(4.38, 0.82, 1.16));
          return;
        }
        state.wardrobeOpen = !state.wardrobeOpen;
        audio.playDoor(state.wardrobeOpen);
        if (state.wardrobeOpen && !state.discoveredGifts.has('wardrobe-gift')) {
          hud.showToast('主卧衣柜打开了！下层右侧藏着一只深红丝绒戒指盒。');
        }
      }
    },
    {
      id: 'wardrobe-gift',
      root: props.propRoots.wardrobeGift,
      anchor: new THREE.Vector3(3.45, 0, 1.53),
      bounds: [{ minX: 3.12, maxX: 3.7, minZ: 1.15, maxZ: 2.25 }],
      allowedSpaces: ['master-bedroom'],
      interactRadius: 0.62,
      priority: 3,
      isAvailable: () => state.wardrobeOpen,
      getPrompt: () => (state.discoveredGifts.has('wardrobe-gift') ? '再看看衣柜里的金戒指盒' : '打开衣柜里的丝绒戒指盒'),
      onInteract: () => {
        claimGift('wardrobe-gift', new THREE.Vector3(3.45, 0.25, 1.53), new THREE.Vector3(4.38, 0.82, 1.16));
      }
    },
    {
      id: 'bedside-lamp',
      root: props.propRoots.bedsideLamp,
      anchor: new THREE.Vector3(6.14, 0, 0.06),
      bounds: [
        { minX: 5.89, maxX: 6.39, minZ: -0.2, maxZ: 0.32 },
        { minX: 5.89, maxX: 6.39, minZ: 2.16, maxZ: 2.68 }
      ],
      allowedSpaces: ['master-bedroom'],
      interactRadius: 0.68,
      priority: 1,
      isAvailable: () => true,
      getPrompt: () => (state.bedsideLampOn ? '关掉主卧床头壁灯与吊灯' : '点亮主卧床头壁灯与吊灯'),
      onInteract: () => {
        state.bedsideLampOn = !state.bedsideLampOn;
        audio.playClick();
        hud.showToast(state.bedsideLampOn ? '主卧壁挂灯与床头吊灯泛起柔和暖光。' : '关掉了主卧床头灯。');
      }
    },
    {
      id: 'storybook',
      root: props.propRoots.storybook,
      anchor: new THREE.Vector3(0.92, 0, 3.52),
      bounds: [{ minX: 0.72, maxX: 1.34, minZ: 2.92, maxZ: 3.83 }],
      allowedSpaces: ['guest-room-1'],
      interactRadius: 0.62,
      priority: 3,
      isAvailable: () => true,
      getPrompt: () => '翻开原木书桌上的手绘绘本',
      onInteract: () => {
        audio.playPageFlip();
        openModalState();
        cameraController.setFocus({
          position: new THREE.Vector3(0.92, 1.55, 2.25),
          lookAt: new THREE.Vector3(0.92, 0.8, 3.52)
        });
        modals.openStorybook(
          config.storybook,
          () => audio.playPageFlip(),
          () => {
            state.modalOpen = false;
            cameraController.setFocus(null);
          }
        );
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
          return '拆开抽屉里的信封礼盒';
        }
        return state.drawerOpen ? '推回书桌抽屉' : '拉开客卧原木书桌抽屉';
      },
      onInteract: () => {
        if (state.drawerOpen && !state.discoveredGifts.has('desk-gift')) {
          claimGift('desk-gift', new THREE.Vector3(0.42, 0.65, 3.1), new THREE.Vector3(0.85, 1.4, 2.0));
          return;
        }
        state.drawerOpen = !state.drawerOpen;
        audio.playDrawer(state.drawerOpen);
        if (state.drawerOpen && !state.discoveredGifts.has('desk-gift')) {
          hud.showToast('抽屉拉开了，里面藏着一封火漆纪念礼盒！');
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
      getPrompt: () => (state.discoveredGifts.has('desk-gift') ? '再看看抽屉里的信物' : '拆开抽屉里的信物'),
      onInteract: () => {
        claimGift('desk-gift', new THREE.Vector3(0.42, 0.65, 3.1), new THREE.Vector3(0.85, 1.4, 2.0));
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
      getPrompt: () => '用咖啡机做一杯热饮',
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
      id: 'birthday-cake',
      root: props.propRoots.birthdayCake,
      anchor: new THREE.Vector3(-2.9, 0, 1.68),
      bounds: [{ minX: -3.52, maxX: -2.28, minZ: 0.89, maxZ: 2.47 }],
      allowedSpaces: ['dining', 'living'],
      interactRadius: 0.62,
      priority: 3,
      isAvailable: () => true,
      getPrompt: () => '在生日蛋糕前坐下许愿',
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
        hud.showToast('欢迎回家！先在门口花架挑一束花，再进屋找找 3 份礼物吧。', 4200);
      },
      onToggleOverview: () => {
        audio.playClick();
        state.overviewMode = !state.overviewMode;
        cameraController.setOverview(state.overviewMode);
      },
      onToggleDayNight: () => {
        audio.playClick();
        state.isDaylight = !state.isDaylight;
        hud.showToast(state.isDaylight ? '切换到了明媚的午后阳光。' : '切换到了温柔的晚间灯光。');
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
        audio.setMuted(!audio.isMuted());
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

  // 键盘 E 交互
  window.addEventListener('keydown', (e) => {
    if (!state.started || state.modalOpen) {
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
    const picked = interactions.pickByScreenClick(e.clientX, e.clientY, canvas, camera, character.root.position);
    if (!picked) {
      return;
    }
    if (picked.withinReach) {
      picked.item.onInteract();
    } else if (!picked.sameSpace) {
      hud.showToast('先走进这个房间，再贴近物品互动哦。', 2200);
    } else {
      hud.showToast(`要再走近贴着物品一点，才能「${picked.item.getPrompt()}」哦。`, 2200);
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(computeSafePixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // 5. 动画主循环与只读性能诊断指标
  let lastTime = performance.now();
  let dayBlend = 1;
  let smoothedFps = 60;
  let prevCandlelightMode = false;
  let frameCount = 0;
  let perfLogged = false;

  (window as unknown as { __housePerf?: () => { calls: number; triangles: number; lights: number; fps: number } }).__housePerf = () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    lights: 3,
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

    // 若坐下时按下移动键则自动起身并落回安全通道
    if (state.isSitting && !state.modalOpen && movement.hasMoveInput()) {
      standUpFromSeat();
    }

    const moveDisabled = !state.started || state.modalOpen || state.isSitting;
    const speed = movement.update(dt, character.root, cameraController.getForwardXZ(), moveDisabled);
    if (speed > 0.1) {
      audio.playStep();
    }

    character.update(dt, speed);
    cameraController.update(dt, character.root.position);
    particles.update(dt);

    // 动画插值：衣柜双门外开、书桌抽屉滑出、礼物盒盖翻开与内部暖金微光
    const smooth = 1 - Math.exp(-9 * dt);
    props.wardrobeDoors.leftPivot.rotation.y = THREE.MathUtils.lerp(props.wardrobeDoors.leftPivot.rotation.y, state.wardrobeOpen ? -1.78 : 0, smooth);
    props.wardrobeDoors.rightPivot.rotation.y = THREE.MathUtils.lerp(props.wardrobeDoors.rightPivot.rotation.y, state.wardrobeOpen ? 1.78 : 0, smooth);
    props.deskDrawerPivot.position.z = THREE.MathUtils.lerp(props.deskDrawerPivot.position.z, state.drawerOpen ? 2.98 : 3.28, smooth);

    const updateGiftAnim = (lid: THREE.Group, glowMat: THREE.MeshBasicMaterial, opened: boolean, openAngle = -1.35): void => {
      lid.rotation.x = THREE.MathUtils.lerp(lid.rotation.x, opened ? openAngle : 0, smooth);
      glowMat.opacity = THREE.MathUtils.lerp(glowMat.opacity, opened ? 0.36 : 0, smooth);
    };
    updateGiftAnim(props.giftLids.living, props.giftGlowMats.living, state.discoveredGifts.has('living-gift'), -0.45);
    const ringLidTarget = state.discoveredGifts.has('wardrobe-gift') ? -1.6 : state.wardrobeOpen ? -0.35 : 0;
    props.giftLids.wardrobe.rotation.x = THREE.MathUtils.lerp(props.giftLids.wardrobe.rotation.x, ringLidTarget, smooth);
    props.giftGlowMats.wardrobe.opacity = THREE.MathUtils.lerp(props.giftGlowMats.wardrobe.opacity, state.discoveredGifts.has('wardrobe-gift') ? 0.36 : 0, smooth);
    updateGiftAnim(props.giftLids.desk, props.giftGlowMats.desk, state.discoveredGifts.has('desk-gift'), -1.35);

    // 昼夜与烛光氛围平滑过渡（夜晚为全屋各区域默认点亮暖光主照明，不再暗沉）
    const targetDay = state.isDaylight && !state.candlelightMode ? 1 : 0;
    if (Math.abs(dayBlend - targetDay) > 0.001 || prevCandlelightMode !== state.candlelightMode) {
      prevCandlelightMode = state.candlelightMode;
      dayBlend = THREE.MathUtils.lerp(dayBlend, targetDay, 1 - Math.exp(-5.5 * dt));
      if (Math.abs(dayBlend - targetDay) <= 0.001) {
        dayBlend = targetDay;
      }

      currentBg.copy(dayBg).lerp(nightBg, 1 - dayBlend);
      sceneFog.color.copy(currentBg);
      house.nightSkyMat.opacity = 1 - dayBlend;
      const candleEnvRatio = state.candlelightMode ? 0.28 : 1;
      const nightFactor = 1 - dayBlend;
      sunLight.intensity = THREE.MathUtils.lerp(0.28, 1.78, dayBlend) * candleEnvRatio;
      hemiLight.intensity = THREE.MathUtils.lerp(0.62, 1.38, dayBlend) * (state.candlelightMode ? 0.32 : 1);
      house.wallMat.emissiveIntensity = THREE.MathUtils.lerp(0.11, 0.42, dayBlend) * (state.candlelightMode ? 0.2 : 1);
      house.wallCapMat.emissiveIntensity = THREE.MathUtils.lerp(0.09, 0.46, dayBlend) * (state.candlelightMode ? 0.2 : 1);
      scene.environmentIntensity = THREE.MathUtils.lerp(0.26, 0.46, dayBlend) * (state.candlelightMode ? 0.35 : 1);
      house.porchBulbMat.emissiveIntensity = THREE.MathUtils.lerp(1.45, 0.7, dayBlend) * (state.candlelightMode ? 0.3 : 1);

      const zoneCandleRatio = state.candlelightMode ? 0.14 : 1;
      for (const zoneLight of house.nightRoomLights) {
        zoneLight.light.intensity = nightFactor * zoneLight.baseIntensity * zoneCandleRatio;
      }
    }

    const nightBoost = 1.45 - dayBlend * 0.55;
    const lampCandleRatio = state.candlelightMode ? 0.25 : 1;
    props.lamps.livingLight.intensity = state.livingLampOn ? 1.05 * nightBoost * lampCandleRatio : 0;
    props.lamps.livingShadeMat.emissiveIntensity = state.livingLampOn ? 0.55 : 0;
    props.lamps.bedsideLight.intensity = state.bedsideLampOn ? 0.9 * nightBoost * lampCandleRatio : 0;
    props.lamps.bedsideShadeMat.emissiveIntensity = state.bedsideLampOn ? 0.55 : 0;
    props.lamps.bedsideWallSpot.intensity = state.bedsideLampOn ? 1.75 * nightBoost * lampCandleRatio : 0;
    props.lamps.bedsideWallGlowMat.emissiveIntensity = state.bedsideLampOn ? 1.0 : 0;
    props.lamps.bedsideWallBeamMat.opacity = state.bedsideLampOn ? THREE.MathUtils.lerp(0.22, 0.08, dayBlend) * lampCandleRatio : 0;

    // 蛋糕 5 支烛焰闪烁动画
    props.candleFlames.forEach((flame, idx) => {
      flame.visible = state.candlesLit;
      if (state.candlesLit) {
        const flicker = 0.9 + Math.sin(now * 0.015 + idx * 1.7) * 0.16;
        flame.scale.set(0.7 * flicker, 1.55 * flicker, 0.7 * flicker);
      }
    });
    props.cakeLight.intensity = state.candlesLit ? (state.candlelightMode ? 2.5 : 0.8) + Math.sin(now * 0.012) * 0.16 : 0;

    // 交互就近检测与 HUD 刷新
    const nearest = state.started && !state.modalOpen ? interactions.updateNearest(character.root.position) : null;
    hud.setPrompt(nearest ? nearest.getPrompt() : null);
    hud.syncState(movement.getCurrentZoneName(character.root.position), state, audio.isMuted());

    renderer.render(scene, camera);

    frameCount += 1;
    if (frameCount === 90 || frameCount === 240) {
      const perfText = `calls=${renderer.info.render.calls}, triangles=${renderer.info.render.triangles}, fps=${Math.round(smoothedFps)}, dpr=${renderer.getPixelRatio().toFixed(2)}`;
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
