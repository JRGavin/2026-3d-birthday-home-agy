import { logger } from './logger';

/** 基于 Web Audio API 合成的温馨交互音效管理器，无需额外外部音频资源 */
export class CozyAudioManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastStepTime = 0;

  /** 解锁或初始化音频上下文（需在用户手势后调用） */
  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      logger.warn('Audio', '当前浏览器不支持 Web Audio API，已静默降级');
      return;
    }
    this.ctx = new AudioCtx();
    logger.info('Audio', 'Web Audio 音效引擎已就绪');
  }

  /** 设置或切换静音状态 */
  public setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    logger.info('Audio', `音效状态已切换为 ${nextMuted ? '静音' : '开启'}`);
  }

  /** 获取当前是否静音 */
  public isMuted(): boolean {
    return this.muted;
  }

  /** 播放轻柔木地板脚步声 */
  public playStep(): void {
    const now = performance.now();
    if (now - this.lastStepTime < 310) {
      return;
    }
    this.lastStepTime = now;
    this.playTone(150 + Math.random() * 25, 95, 0.06, 'sine', 0.035);
  }

  /** 播放按钮轻点声 */
  public playClick(): void {
    this.playTone(540, 680, 0.07, 'triangle', 0.05);
  }

  /** 播放衣柜开关木门声 */
  public playDoor(opening: boolean): void {
    this.playTone(opening ? 210 : 280, opening ? 320 : 170, 0.22, 'triangle', 0.06);
  }

  /** 播放抽屉顺滑推拉声 */
  public playDrawer(opening: boolean): void {
    this.playTone(opening ? 260 : 310, opening ? 390 : 220, 0.18, 'sine', 0.055);
  }

  /** 播放绘本翻页声 */
  public playPageFlip(): void {
    this.playNoiseBurst(0.11, 1400, 0.045);
  }

  /** 播放咖啡萃取滴落声 */
  public playCoffeeBrew(): void {
    this.playTone(340, 440, 0.16, 'sine', 0.05);
    setTimeout(() => this.playTone(520, 620, 0.14, 'sine', 0.045), 160);
    setTimeout(() => this.playTone(660, 780, 0.18, 'triangle', 0.05), 340);
  }

  /** 播放发现礼物盒时的清亮风铃和弦 */
  public playGiftChime(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, freq * 1.01, 0.38, 'sine', 0.07), idx * 95);
    });
  }

  /** 播放吹灭蜡烛时的温柔气流声 */
  public playCandleBlow(): void {
    this.playNoiseBurst(0.45, 780, 0.08);
  }

  /** 播放淋浴水阀开关与水流洒下音效 */
  public playWaterToggle(on: boolean): void {
    this.playTone(on ? 380 : 460, on ? 560 : 280, 0.14, 'sine', 0.05);
    if (on) {
      setTimeout(() => this.playNoiseBurst(0.55, 2200, 0.055), 80);
    }
  }

  /** 播放拆棒棒糖糖衣的清脆沙沙声 */
  public playCandyUnwrap(): void {
    this.playNoiseBurst(0.18, 2800, 0.06);
    setTimeout(() => this.playTone(720, 960, 0.12, 'triangle', 0.05), 110);
  }

  /** 播放生日快乐温情分解和弦 */
  public playBirthdayChord(): void {
    const melody = [392.0, 392.0, 440.0, 392.0, 523.25, 493.88];
    const delays = [0, 220, 420, 680, 960, 1260];
    melody.forEach((freq, idx) => {
      setTimeout(() => this.playTone(freq, freq, 0.42, 'triangle', 0.075), delays[idx]);
    });
  }

  private playTone(startFreq: number, endFreq: number, duration: number, type: OscillatorType, volume: number): void {
    if (this.muted) {
      return;
    }
    this.unlock();
    if (!this.ctx) {
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number): void {
    if (this.muted) {
      return;
    }
    this.unlock();
    if (!this.ctx) {
      return;
    }
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    source.start();
  }
}
