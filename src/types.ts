import type * as THREE from 'three';

/** 花束选项配置 */
export interface BouquetOption {
  id: 'rose' | 'sunflower' | 'hydrangea';
  key: string;
  name: string;
  subtitle: string;
  toast: string;
  colorHex: string;
}

/** 饮品选项配置 */
export interface DrinkOption {
  id: 'latte' | 'cocoa';
  name: string;
  subtitle: string;
  message: string;
}

/** 隐藏礼物配置 */
export interface GiftConfig {
  id: 'living-gift' | 'wardrobe-gift' | 'desk-gift';
  order: number;
  badge: string;
  title: string;
  subtitle?: string;
  message: string;
  clue?: string;
  roomHint?: string;
  image?: string;
  hidden?: boolean;
}

/** 绘本跨页配置 */
export interface StorySpread {
  page: number;
  chapter: string;
  title: string;
  body: string;
  quote: string;
  image: string;
}

/** 生日终章配置 */
export interface FinaleConfig {
  title: string;
  subtitle: string;
  letter: string;
  wishLine: string;
}

/** 小屋全局可配置内容 */
export interface HouseConfig {
  partnerName: string;
  senderName: string;
  houseTitle: string;
  welcomeSubtitle: string;
  bouquets: BouquetOption[];
  drinks: DrinkOption[];
  gifts: GiftConfig[];
  storybook: StorySpread[];
  finale: FinaleConfig;
}

/** 轴对齐碰撞盒（用于角色走动防穿墙） */
export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** 相机特写目标点 */
export interface CameraFocusTarget {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
}

/** 房屋内外部独立空间分区标识（用于同空间交互与区域名称判定） */
export type SpaceId =
  | 'outdoor'
  | 'balcony'
  | 'kitchen'
  | 'foyer'
  | 'living'
  | 'dining'
  | 'hallway'
  | 'public-bath'
  | 'guest-room-1'
  | 'guest-room-2'
  | 'master-bath'
  | 'master-bedroom';

/** 轴对齐平面范围盒（用于精确计算人物到物品边缘的贴近距离） */
export interface InteractBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** 场景中可交互物体标识 */
export type InteractableId =
  | 'flower-stand'
  | 'sofa'
  | 'living-gift'
  | 'living-lamp'
  | 'living-tv'
  | 'wardrobe'
  | 'wardrobe-gift'
  | 'bedside-lamp'
  | 'master-nightstand'
  | 'master-bed'
  | 'guest1-wardrobe'
  | 'guest2-wardrobe'
  | 'guest-shower'
  | 'master-shower'
  | 'balcony-drawer'
  | 'desk-drawer'
  | 'desk-gift'
  | 'coffee-machine'
  | 'fridge-magnets'
  | 'birthday-cake';

/** 场景可交互对象描述 */
export interface InteractableItem {
  id: InteractableId;
  root: THREE.Object3D;
  anchor: THREE.Vector3;
  bounds?: InteractBounds[];
  allowedSpaces: SpaceId[];
  interactRadius: number;
  priority: number;
  /** 隐藏交互项：底部不显示 [E] 提示条，但正对靠近按 E 或点击仍可触发 */
  silentPrompt?: boolean;
  /** 极少数特殊状态（如已坐在沙发上时起身）允许豁免正脸朝向判定 */
  allowWithoutFacing?: () => boolean;
  isAvailable: () => boolean;
  getPrompt: () => string;
  getFocusTarget?: () => CameraFocusTarget;
  onInteract: () => void;
}

/** 应用运行状态快照 */
export interface AppState {
  started: boolean;
  isDaylight: boolean;
  overviewMode: boolean;
  candlelightMode: boolean;
  candlesLit: boolean;
  isSitting: boolean;
  sitTarget: 'sofa' | 'cake' | null;
  isLying: boolean;
  wardrobeOpen: boolean;
  guest1WardrobeOpen: boolean;
  guest2WardrobeOpen: boolean;
  drawerOpen: boolean;
  masterNightstandOpen: boolean;
  balconyDrawerOpen: boolean;
  lollipopStage: 'wrapped' | 'unwrapped' | 'eaten';
  guestShowerOn: boolean;
  masterShowerOn: boolean;
  livingLampOn: boolean;
  bedsideLampOn: boolean;
  tvOn: boolean;
  heldBouquet: BouquetOption['id'] | null;
  discoveredGifts: Set<GiftConfig['id']>;
  modalOpen: boolean;
}
