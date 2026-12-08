import type { BouquetOption, DrinkOption, GiftConfig, HouseConfig, StorySpread } from '../types';
import { escapeHtml } from './hud';

/** 弹窗管理器，负责全部沉浸式互动卡片与双页绘本视图的挂载、键盘快捷键及关闭 */
export class ModalManager {
  private readonly root: HTMLElement;
  private onCloseCallback: (() => void) | null = null;
  private keyHandler: ((e: KeyboardEvent) => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  /** 判断当前是否有打开中的模态框 */
  public isOpen(): boolean {
    return this.root.innerHTML.trim().length > 0;
  }

  /** 关闭当前弹窗并触发回调 */
  public close(): void {
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    this.root.innerHTML = '';
    const cb = this.onCloseCallback;
    this.onCloseCallback = null;
    if (cb) {
      cb();
    }
  }

  /** 打开门口花架 A/B/C 选花弹窗（还原视频 00:07 互动卡片） */
  public openFlowerPicker(bouquets: BouquetOption[], onPick: (opt: BouquetOption) => void, onClose: () => void): void {
    this.prepareModal(onClose);
    const cardsHtml = bouquets
      .map(
        (b, idx) => `
          <button class="choice-card-btn" data-idx="${idx}" type="button">
            <span class="choice-key">${escapeHtml(b.key)}</span>
            <span class="choice-title">${escapeHtml(b.name)}</span>
            <span class="choice-desc">${escapeHtml(b.subtitle)}</span>
          </button>
        `
      )
      .join('');

    this.root.innerHTML = `
      <div class="modal-bottom-dock">
        <div class="dark-dialogue-card">
          <h3>今天挑一束花回家吧。</h3>
          <div class="sub">按数字键 1 / 2 / 3 或点击下方卡片选一束捧在手里</div>
          <div class="choice-grid-3">${cardsHtml}</div>
          <div class="dark-footer-row">
            <button class="ghost-dark-btn" id="modal-close-btn" type="button">先逛逛 (ESC)</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('.choice-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const selected = bouquets[idx];
        this.close();
        if (selected) {
          onPick(selected);
        }
      });
    });
    this.root.querySelector('#modal-close-btn')!.addEventListener('click', () => this.close());

    this.bindKeys((e) => {
      if (e.key === 'Escape') this.close();
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        const selected = bouquets[Number(e.key) - 1];
        if (selected) {
          this.close();
          onPick(selected);
        }
      }
    });
  }

  /** 打开意式咖啡机暖心对话窗（还原视频 06:39 咖啡互动） */
  public openCoffeeMenu(drinks: DrinkOption[], onBrew: (drink: DrinkOption) => void, onClose: () => void): void {
    this.prepareModal(onClose);
    const cardsHtml = drinks
      .map(
        (d, idx) => `
          <button class="choice-card-btn" data-idx="${idx}" type="button">
            <span class="choice-key">${idx + 1}</span>
            <span class="choice-title">${escapeHtml(d.name)}</span>
            <span class="choice-desc">${escapeHtml(d.subtitle)}</span>
          </button>
        `
      )
      .join('');

    this.root.innerHTML = `
      <div class="modal-bottom-dock">
        <div class="dark-dialogue-card">
          <h3>想喝一杯现磨热饮吗？</h3>
          <div class="sub">刚萃好的热饮可以端在手里继续逛小屋</div>
          <div class="choice-grid-2">${cardsHtml}</div>
          <div class="dark-footer-row">
            <button class="ghost-dark-btn" id="modal-close-btn" type="button">不了，谢谢 (ESC)</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('.choice-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = drinks[Number(btn.dataset.idx)];
        if (!chosen) return;
        onBrew(chosen);
        this.showCoffeeMessage(chosen, onClose);
      });
    });
    this.root.querySelector('#modal-close-btn')!.addEventListener('click', () => this.close());
    this.bindKeys((e) => {
      if (e.key === 'Escape') this.close();
      if (e.key === '1' || e.key === '2') {
        const chosen = drinks[Number(e.key) - 1];
        if (chosen) {
          onBrew(chosen);
          this.showCoffeeMessage(chosen, onClose);
        }
      }
    });
  }

  /** 打开双页交互式绘本阅读器（还原视频 00:04-00:05 翻页绘本效果） */
  public openStorybook(spreads: StorySpread[], onPageFlip: () => void, onClose: () => void): void {
    this.prepareModal(onClose);
    let pageIndex = 0;

    const renderSpread = (): void => {
      const spread = spreads[pageIndex];
      const dotsHtml = spreads.map((_, idx) => `<span class="page-dot ${idx === pageIndex ? 'active' : ''}"></span>`).join('');
      const fallbackSvg = buildStorybookFallbackSvg(pageIndex);

      this.root.innerHTML = `
        <div class="modal-backdrop" id="modal-backdrop">
          <div class="storybook-shell">
            <div class="storybook-spread">
              <div class="storybook-page">
                <div class="storybook-art-wrap">
                  <img id="story-img" src="${escapeHtml(spread.image)}" alt="${escapeHtml(spread.title)}" />
                </div>
              </div>
              <div class="storybook-page">
                <div>
                  <div class="storybook-chapter">${escapeHtml(spread.chapter)}</div>
                  <h2 class="storybook-title">${escapeHtml(spread.title)}</h2>
                  <p class="storybook-body">${escapeHtml(spread.body)}</p>
                </div>
                <div class="storybook-quote">${escapeHtml(spread.quote)}</div>
              </div>
            </div>
            <div class="storybook-footer">
              <button class="secondary-btn" id="story-prev" type="button" ${pageIndex === 0 ? 'disabled style="opacity:0.45;cursor:not-allowed"' : ''}>← 上一页</button>
              <div class="page-dots">${dotsHtml}</div>
              <div style="display:flex;gap:10px;">
                <button class="secondary-btn" id="story-next" type="button">${pageIndex === spreads.length - 1 ? '合上绘本' : '下一页 →'}</button>
                <button class="secondary-btn" id="story-close" type="button">关闭</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const img = this.root.querySelector<HTMLImageElement>('#story-img');
      if (img) {
        img.addEventListener('error', () => {
          img.replaceWith(fallbackSvg);
        });
      }

      this.root.querySelector('#modal-backdrop')!.addEventListener('click', (e) => {
        if (e.target === e.currentTarget) this.close();
      });
      this.root.querySelector('#story-prev')!.addEventListener('click', () => {
        if (pageIndex > 0) {
          pageIndex -= 1;
          onPageFlip();
          renderSpread();
        }
      });
      this.root.querySelector('#story-next')!.addEventListener('click', () => {
        if (pageIndex < spreads.length - 1) {
          pageIndex += 1;
          onPageFlip();
          renderSpread();
        } else {
          this.close();
        }
      });
      this.root.querySelector('#story-close')!.addEventListener('click', () => this.close());
    };

    renderSpread();
    this.bindKeys((e) => {
      if (e.key === 'Escape') this.close();
      if (e.key === 'ArrowRight' && pageIndex < spreads.length - 1) {
        pageIndex += 1;
        onPageFlip();
        renderSpread();
      } else if (e.key === 'ArrowLeft' && pageIndex > 0) {
        pageIndex -= 1;
        onPageFlip();
        renderSpread();
      }
    });
  }

  /** 打开礼物惊喜揭晓弹窗（副标题与线索为空时自动隐藏，保持卡片纯粹干净） */
  public openGiftReveal(gift: GiftConfig, foundCount: number, onClose: () => void): void {
    this.prepareModal(onClose);
    const subtitleHtml = gift.subtitle && gift.subtitle.trim() ? `<div class="gift-subtitle">${escapeHtml(gift.subtitle)}</div>` : '';
    const giftImageHtml = gift.image
      ? `<div class="gift-photo-wrap"><img src="${escapeHtml(gift.image)}" alt="${escapeHtml(gift.title)}" /></div>`
      : '';
    const clueHtml = gift.clue && gift.clue.trim() ? `<div class="gift-clue-box">${escapeHtml(gift.clue)}</div>` : '';
    this.root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="gift-reveal-card">
          <div class="gift-pill">${escapeHtml(gift.badge)} · 已解锁 ${foundCount} / 3</div>
          <h2>${escapeHtml(gift.title)}</h2>
          ${subtitleHtml}
          ${giftImageHtml}
          <p class="gift-message">${escapeHtml(gift.message)}</p>
          ${clueHtml}
          <div style="display:flex;justify-content:flex-end;">
            <button class="primary-warm-btn" id="gift-close-btn" type="button">收下这份心意</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#modal-backdrop')!.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    this.root.querySelector('#gift-close-btn')!.addEventListener('click', () => this.close());
    this.bindKeys((e) => {
      if (e.key === 'Escape' || e.key === 'Enter') this.close();
    });
  }

  /** 打开礼物收集清单（隐藏礼物仅显示编号，不泄露任何房间或位置提示） */
  public openChecklist(gifts: GiftConfig[], discovered: Set<GiftConfig['id']>, onClose: () => void): void {
    this.prepareModal(onClose);
    const sorted = [...gifts].sort((a, b) => a.order - b.order);
    const itemsHtml = sorted
      .map((g) => {
        const isFound = discovered.has(g.id);
        const detailLine = isFound
          ? escapeHtml(g.clue || g.message)
          : g.hidden || !g.roomHint
            ? ''
            : `提示：${escapeHtml(g.roomHint)}`;
        const detailHtml = detailLine ? `<div style="font-size:12.5px;color:#6f6258;">${detailLine}</div>` : '';
        return `
          <div class="checklist-item ${isFound ? 'found' : ''}">
            <div>
              <div style="font-size:14px;font-weight:600;${detailLine ? 'margin-bottom:4px;' : ''}">${isFound ? `🎁 ${escapeHtml(g.title)}` : `🔒 神秘礼物 #${g.order}`}</div>
              ${detailHtml}
            </div>
            <span style="font-size:12px;font-weight:600;color:${isFound ? '#457b4c' : '#9c8978'};white-space:nowrap;">${isFound ? '已发现' : '待寻找'}</span>
          </div>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="gift-reveal-card">
          <div class="gift-pill">小屋藏宝进度 · ${discovered.size} / 3</div>
          <h2>藏在房间里的三份礼物</h2>
          <div class="gift-subtitle">在小屋的各个角落慢慢探索，把藏起来的惊喜都找到吧</div>
          <div class="checklist-list">${itemsHtml}</div>
          <div style="display:flex;justify-content:flex-end;">
            <button class="primary-warm-btn" id="checklist-close" type="button">继续探索</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#modal-backdrop')!.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    this.root.querySelector('#checklist-close')!.addEventListener('click', () => this.close());
    this.bindKeys((e) => {
      if (e.key === 'Escape') this.close();
    });
  }

  /** 打开操作说明弹窗 */
  public openHelp(onClose: () => void): void {
    this.prepareModal(onClose);
    this.root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="gift-reveal-card">
          <div class="gift-pill">操作指南</div>
          <h2>怎么在这座小屋里玩？</h2>
          <div class="checklist-list">
            <div class="checklist-item"><div><strong>走动探索</strong><div style="font-size:12.5px;color:#6f6258;">使用键盘 WASD 或方向键（手机端用左下角摇杆）自由走进各个房间</div></div></div>
            <div class="checklist-item"><div><strong>与物品互动</strong><div style="font-size:12.5px;color:#6f6258;">走近物品看到底部提示时按 E 键，或直接用鼠标点击场景中的物品</div></div></div>
            <div class="checklist-item"><div><strong>调整视角</strong><div style="font-size:12.5px;color:#6f6258;">按住鼠标左键拖拽旋转视角，滚轮缩放，也可点击右上角“全景视角”</div></div></div>
            <div class="checklist-item"><div><strong>烛光仪式</strong><div style="font-size:12.5px;color:#6f6258;">走到餐厅生日蛋糕旁互动，就可以坐下来点亮烛光并吹灭蜡烛许愿</div></div></div>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button class="primary-warm-btn" id="help-close" type="button">知道啦</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#modal-backdrop')!.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    this.root.querySelector('#help-close')!.addEventListener('click', () => this.close());
    this.bindKeys((e) => {
      if (e.key === 'Escape') this.close();
    });
  }

  /** 冰箱旅行冰箱贴放大特写底部提示条（不遮挡上方 9 枚城市冰箱贴） */
  public openFridgeMagnetsBar(onClose: () => void): void {
    this.prepareModal(onClose);
    this.root.innerHTML = `
      <div class="modal-bottom-dock">
        <div class="dark-dialogue-card" style="text-align:center;">
          <h3>愿以后的日子里继续与你环球旅行。</h3>
          <div class="dark-footer-row" style="justify-content:center;margin-top:14px;">
            <button class="ghost-dark-btn" id="magnets-close-btn" type="button">收起 (ESC)</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#magnets-close-btn')!.addEventListener('click', () => this.close());
    this.bindKeys((e) => {
      if (e.key === 'Escape' || e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
        e.preventDefault();
        this.close();
      }
    });
  }

  /** 烛光生日时刻悬停许愿交互卡（不遮挡 3D 人物与蛋糕） */
  public openCandlelightWishBar(onBlow: () => void, onLeave: () => void): void {
    this.prepareModal(onLeave);
    this.root.innerHTML = `
      <div class="modal-bottom-dock">
        <div class="dark-dialogue-card" style="text-align:center;">
          <h3 style="margin-bottom:16px;">🕯️ 闭上眼睛许个愿，然后吹灭蜡烛吧</h3>
          <div style="display:flex;justify-content:center;gap:12px;">
            <button class="primary-warm-btn" id="btn-blow-candles" type="button">许下心愿，吹灭蜡烛（E）</button>
            <button class="ghost-dark-btn" id="btn-leave-cake" type="button">起身再逛逛</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#btn-blow-candles')!.addEventListener('click', () => onBlow());
    this.root.querySelector('#btn-leave-cake')!.addEventListener('click', () => this.close());
    this.bindKeys((e) => {
      if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') {
        e.preventDefault();
        onBlow();
      } else if (e.key === 'Escape') {
        this.close();
      }
    });
  }

  /** 打开吹灭蜡烛后的生日终章告白信弹窗 */
  public openBirthdayFinale(config: HouseConfig, discoveredCount: number, onClose: () => void): void {
    this.prepareModal(onClose);
    this.root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="gift-reveal-card">
          <div class="gift-pill">🎂 生日终章 · 已发现礼物 ${discoveredCount} / 3</div>
          <h2>${escapeHtml(config.finale.title)}</h2>
          <div class="gift-subtitle">${escapeHtml(config.finale.subtitle)}</div>
          <p class="gift-message">${escapeHtml(config.finale.letter)}</p>
          <div class="gift-clue-box">✨ ${escapeHtml(config.finale.wishLine)}<br/>—— ${escapeHtml(config.senderName)} 写给 ${escapeHtml(config.partnerName)}</div>
          <div style="display:flex;justify-content:flex-end;">
            <button class="primary-warm-btn" id="finale-close" type="button">继续在小屋逛逛</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#modal-backdrop')!.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    this.root.querySelector('#finale-close')!.addEventListener('click', () => this.close());
    this.bindKeys((e) => {
      if (e.key === 'Escape') this.close();
    });
  }

  private showCoffeeMessage(drink: DrinkOption, onClose: () => void): void {
    this.prepareModal(onClose);
    this.root.innerHTML = `
      <div class="modal-bottom-dock">
        <div class="dark-dialogue-card">
          <h3>☕ ${escapeHtml(drink.name)}好啦</h3>
          <div class="sub" style="color:#f4ebe0;font-size:14px;line-height:1.75;margin-top:8px;">${escapeHtml(drink.message)}</div>
          <div class="dark-footer-row">
            <button class="primary-warm-btn" id="coffee-ok-btn" type="button" style="padding:9px 22px;font-size:13.5px;">端着咖啡继续逛</button>
          </div>
        </div>
      </div>
    `;
    this.root.querySelector('#coffee-ok-btn')!.addEventListener('click', () => this.close());
    this.bindKeys((e) => {
      if (e.key === 'Escape' || e.key === 'Enter') this.close();
    });
  }

  private prepareModal(onClose: () => void): void {
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
    this.onCloseCallback = onClose;
  }

  private bindKeys(handler: (e: KeyboardEvent) => void): void {
    this.keyHandler = handler;
    window.addEventListener('keydown', handler);
  }
}

/** 当本地图片意外缺失时，生成治愈系暖色插画 SVG 作为优雅兜底 */
function buildStorybookFallbackSvg(index: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 400 400');
  svg.style.width = '100%';
  svg.style.height = '100%';
  const palettes = [
    ['#f7dfc2', '#e8a87c'],
    ['#f2e2ce', '#c9936e'],
    ['#f6d6c2', '#9ab899'],
    ['#4b3b36', '#f4bd6e']
  ];
  const [c1, c2] = palettes[index % palettes.length];
  svg.innerHTML = `
    <defs>
      <linearGradient id="fb${index}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}" />
        <stop offset="100%" stop-color="${c2}" />
      </linearGradient>
    </defs>
    <rect width="400" height="400" fill="url(#fb${index})" />
    <circle cx="200" cy="180" r="78" fill="rgba(255,250,242,0.45)" />
    <path d="M90 315 Q200 250 310 315 L310 400 L90 400 Z" fill="rgba(255,248,238,0.35)" />
  `;
  return svg;
}
