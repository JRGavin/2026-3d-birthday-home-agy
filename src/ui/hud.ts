import type { AppState } from '../types';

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

  /** 同步更新房间名称、礼物进度及开关按钮高亮状态（仅在状态变化时操作 DOM） */
  public syncState(roomName: string, state: AppState, muted: boolean): void {
    if (this.lastRoom !== roomName) {
      this.lastRoom = roomName;
      this.roomTextEl.textContent = roomName;
    }
    if (this.lastGifts !== state.discoveredGifts.size) {
      this.lastGifts = state.discoveredGifts.size;
      this.giftCountEl.textContent = `已发现礼物 ${state.discoveredGifts.size} / 3`;
    }
    if (this.lastOverview !== state.overviewMode) {
      this.lastOverview = state.overviewMode;
      this.overviewBtn.classList.toggle('is-active', state.overviewMode);
      this.overviewBtn.textContent = state.overviewMode ? '跟随视角' : '全景视角';
    }
    if (this.lastDaylight !== state.isDaylight) {
      this.lastDaylight = state.isDaylight;
      this.dayNightBtn.textContent = state.isDaylight ? '切换夜晚' : '回到白天';
      this.dayNightBtn.classList.toggle('is-active', !state.isDaylight);
    }
    if (this.lastMuted !== muted) {
      this.lastMuted = muted;
      this.muteBtn.textContent = muted ? '音效：关' : '音效：开';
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
          <button class="hud-pill hud-btn" id="hud-gift-pill" type="button">
            <span>🎁</span>
            <span id="hud-gift-count">已发现礼物 0 / 3</span>
          </button>
        </div>
        <div class="hud-pill-group">
          <button class="hud-pill hud-btn" id="btn-overview" type="button">全景视角</button>
          <button class="hud-pill hud-btn" id="btn-daynight" type="button">切换夜晚</button>
          <button class="hud-pill hud-btn" id="btn-mute" type="button">音效：开</button>
          <button class="hud-pill hud-btn" id="btn-help" type="button">操作说明</button>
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
