import type { AppState } from '../types';

/** 顶栏全局控制按钮精简矢量图标（随开关状态即时切换） */
const HUD_ICONS = {
  followCam:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/><path d="M3 7V4h3M21 7V4h-3"/></svg>',
  overviewCam:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9V4h5M21 9V4h-5M3 15v5h5M21 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1.5"/></svg>',
  sun:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>',
  moon:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.2 14.4A8.2 8.2 0 1 1 9.6 3.8a6.6 6.6 0 0 0 10.6 10.6z"/></svg>',
  soundOn:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2.5 9 2.5 15 6 15 11 19 11 5"/><path d="M15.2 8.8a4.8 4.8 0 0 1 0 6.4"/><path d="M18.4 6a8.8 8.8 0 0 1 0 12"/></svg>',
  soundOff:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2.5 9 2.5 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>',
  help:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.3-2.6 3.9"/><circle cx="12" cy="17.3" r="0.6" fill="currentColor"/></svg>'
};

/** HUD 顶栏按钮回调集合 */
export interface HudCallbacks {
  onStartExplore: () => void;
  onToggleOverview: () => void;
  onToggleDayNight: () => void;
  onOpenChecklist: () => void;
  onToggleMute: () => void;
  onOpenHelp: () => void;
  onTriggerPrompt: () => void;
  onTouchMove: (x: number, y: number) => void;
}

/** 界面 HUD 控制器，负责房间指示器、礼物计数、交互胶囊提示、欢迎遮罩与触控摇杆 */
export class HudController {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private roomTextEl!: HTMLElement;
  private giftCountEl!: HTMLElement;
  private overviewBtn!: HTMLButtonElement;
  private dayNightBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private promptEl!: HTMLButtonElement;
  private promptLabelEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private welcomeEl: HTMLElement | null = null;
  private toastTimer: number | null = null;
  // 脏检查缓存，防止无变化时每帧重复写入 DOM
  private lastRoom = '';
  private lastGifts = -1;
  private lastOverview: boolean | null = null;
  private lastDaylight: boolean | null = null;
  private lastMuted: boolean | null = null;
  private lastPrompt: string | null | undefined = undefined;

  constructor(root: HTMLElement, callbacks: HudCallbacks, title: string, subtitle: string) {
    this.root = root;
    this.callbacks = callbacks;
    this.renderBase(title, subtitle);
  }

  /** 关闭开场欢迎遮罩 */
  public hideWelcome(): void {
    if (this.welcomeEl) {
      this.welcomeEl.remove();
      this.welcomeEl = null;
    }
  }

  /** 同步更新房间名称、礼物进度及图标按钮状态（仅在状态变化时操作 DOM） */
  public syncState(roomName: string, state: AppState, muted: boolean): void {
    if (this.lastRoom !== roomName) {
      this.lastRoom = roomName;
      this.roomTextEl.textContent = roomName;
    }
    if (this.lastGifts !== state.discoveredGifts.size) {
      this.lastGifts = state.discoveredGifts.size;
      this.giftCountEl.textContent = `${state.discoveredGifts.size} / 3`;
    }
    if (this.lastOverview !== state.overviewMode) {
      this.lastOverview = state.overviewMode;
      this.overviewBtn.classList.toggle('is-active', state.overviewMode);
      this.overviewBtn.innerHTML = state.overviewMode ? HUD_ICONS.overviewCam : HUD_ICONS.followCam;
      const tip = state.overviewMode ? '当前：全景视角（点击切回跟随）' : '当前：跟随视角（点击切换全景）';
      this.overviewBtn.title = tip;
      this.overviewBtn.setAttribute('aria-label', tip);
    }
    if (this.lastDaylight !== state.isDaylight) {
      this.lastDaylight = state.isDaylight;
      this.dayNightBtn.classList.toggle('is-active', !state.isDaylight);
      this.dayNightBtn.innerHTML = state.isDaylight ? HUD_ICONS.sun : HUD_ICONS.moon;
      const tip = state.isDaylight ? '当前：白天模式（点击切换夜晚）' : '当前：夜晚模式（点击回到白天）';
      this.dayNightBtn.title = tip;
      this.dayNightBtn.setAttribute('aria-label', tip);
    }
    if (this.lastMuted !== muted) {
      this.lastMuted = muted;
      this.muteBtn.classList.toggle('is-muted', muted);
      this.muteBtn.innerHTML = muted ? HUD_ICONS.soundOff : HUD_ICONS.soundOn;
      const tip = muted ? '当前：音效已关闭（点击开启）' : '当前：音效已开启（点击静音）';
      this.muteBtn.title = tip;
      this.muteBtn.setAttribute('aria-label', tip);
    }
  }

  /** 显示或隐藏底部居中交互提示胶囊（仅在文本变更时更新 DOM） */
  public setPrompt(label: string | null): void {
    if (this.lastPrompt === label) {
      return;
    }
    this.lastPrompt = label;
    if (!label) {
      this.promptEl.classList.remove('visible');
      return;
    }
    this.promptLabelEl.textContent = label;
    this.promptEl.classList.add('visible');
  }

  /** 在顶部居中弹出一段温暖短提示 */
  public showToast(message: string, duration = 3200): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
      this.toastTimer = null;
    }, duration);
  }

  private renderBase(title: string, subtitle: string): void {
    this.root.innerHTML = `
      <div class="hud-top-bar">
        <div class="hud-pill-group">
          <div class="hud-pill" id="hud-room-pill">
            <span class="room-dot"></span>
            <span id="hud-room-text">小院花架</span>
          </div>
          <button class="hud-pill hud-btn" id="hud-gift-pill" type="button" title="查看藏宝进度">
            <span>🎁</span>
            <span class="gift-label-prefix">已发现礼物</span>
            <span id="hud-gift-count">0 / 3</span>
          </button>
        </div>
        <div class="hud-pill-group hud-icon-group">
          <button class="hud-icon-btn hud-btn" id="btn-overview" type="button" title="切换全景/跟随视角" aria-label="切换全景/跟随视角">${HUD_ICONS.followCam}</button>
          <button class="hud-icon-btn hud-btn" id="btn-daynight" type="button" title="切换白天/夜晚" aria-label="切换白天/夜晚">${HUD_ICONS.sun}</button>
          <button class="hud-icon-btn hud-btn" id="btn-mute" type="button" title="开关音效" aria-label="开关音效">${HUD_ICONS.soundOn}</button>
          <button class="hud-icon-btn hud-btn" id="btn-help" type="button" title="操作说明" aria-label="操作说明">${HUD_ICONS.help}</button>
        </div>
      </div>

      <div class="toast-banner" id="hud-toast"></div>

      <button class="prompt-capsule" id="hud-prompt" type="button">
        <span class="key-badge">E</span>
        <span id="hud-prompt-label">看看这件物品</span>
      </button>

      <div class="touch-joystick" id="touch-joystick">
        <div class="touch-knob" id="touch-knob"></div>
      </div>

      <div class="welcome-overlay" id="welcome-overlay">
        <div class="welcome-card">
          <div class="welcome-badge">3D 互动惊喜小屋</div>
          <h1>${escapeHtml(title)}</h1>
          <p>${escapeHtml(subtitle)}</p>
          <div class="controls-chip-row">
            <span class="controls-chip">WASD / 方向键 走动</span>
            <span class="controls-chip">E 键 / 点击物品 互动</span>
            <span class="controls-chip">拖拽旋转 · 滚轮缩放</span>
          </div>
          <button class="primary-warm-btn" id="btn-start-explore" type="button">推门进入小屋</button>
        </div>
      </div>
    `;

    this.roomTextEl = this.root.querySelector('#hud-room-text')!;
    this.giftCountEl = this.root.querySelector('#hud-gift-count')!;
    this.overviewBtn = this.root.querySelector('#btn-overview')!;
    this.dayNightBtn = this.root.querySelector('#btn-daynight')!;
    this.muteBtn = this.root.querySelector('#btn-mute')!;
    this.promptEl = this.root.querySelector('#hud-prompt')!;
    this.promptLabelEl = this.root.querySelector('#hud-prompt-label')!;
    this.toastEl = this.root.querySelector('#hud-toast')!;
    this.welcomeEl = this.root.querySelector('#welcome-overlay');

    const bindBlurClick = (selector: string, action: () => void): void => {
      const btn = this.root.querySelector<HTMLElement>(selector)!;
      btn.addEventListener('click', () => {
        // 按钮点击后主动失焦，避免空格或回车等按键被按钮焦点劫持
        btn.blur();
        action();
      });
    };

    bindBlurClick('#btn-start-explore', () => this.callbacks.onStartExplore());
    bindBlurClick('#btn-overview', () => this.callbacks.onToggleOverview());
    bindBlurClick('#btn-daynight', () => this.callbacks.onToggleDayNight());
    bindBlurClick('#hud-gift-pill', () => this.callbacks.onOpenChecklist());
    bindBlurClick('#btn-mute', () => this.callbacks.onToggleMute());
    bindBlurClick('#btn-help', () => this.callbacks.onOpenHelp());
    bindBlurClick('#hud-prompt', () => this.callbacks.onTriggerPrompt());

    this.bindJoystick();
  }

  private bindJoystick(): void {
    const stick = this.root.querySelector('#touch-joystick') as HTMLElement;
    const knob = this.root.querySelector('#touch-knob') as HTMLElement;
    let activeId: number | null = null;
    const maxOffset = 32;

    const resetStick = (): void => {
      activeId = null;
      knob.style.transform = 'translate(-50%, -50%)';
      this.callbacks.onTouchMove(0, 0);
    };

    stick.addEventListener('pointerdown', (e) => {
      activeId = e.pointerId;
      stick.setPointerCapture(e.pointerId);
    });

    stick.addEventListener('pointermove', (e) => {
      if (activeId !== e.pointerId) {
        return;
      }
      const rect = stick.getBoundingClientRect();
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxOffset);
      const nx = dist > 1 ? (dx / dist) * (clamped / maxOffset) : 0;
      const ny = dist > 1 ? (dy / dist) * (clamped / maxOffset) : 0;
      knob.style.transform = `translate(calc(-50% + ${nx * maxOffset}px), calc(-50% + ${ny * maxOffset}px))`;
      this.callbacks.onTouchMove(nx, ny);
    });

    stick.addEventListener('pointerup', resetStick);
    stick.addEventListener('pointercancel', resetStick);
  }
}

/** 对动态文本进行基础 HTML 转义，防止配置文件出现特殊符号错位 */
export function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
