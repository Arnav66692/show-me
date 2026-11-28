import type { Source } from './types';

const HOST_ID = 'show-me-overlay-host';
const FLIGHT_MS = 900;

const CSS_TEXT = `
:host { all: initial; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
.ring { position: fixed; border-radius: 12px; box-shadow: 0 0 0 3px #1f5eff, 0 0 0 9px rgba(31,94,255,.18); opacity: 0; transition: opacity .25s ease; }
.ring.on { opacity: 1; animation: breathe 1.8s ease-in-out infinite; }
@keyframes breathe { 50% { box-shadow: 0 0 0 3px #1f5eff, 0 0 0 14px rgba(31,94,255,.08); } }
.pointer { position: fixed; left: 0; top: 0; width: 34px; height: 34px; filter: drop-shadow(0 6px 10px rgba(10,20,60,.35)); will-change: transform; }
.card { position: fixed; max-width: 320px; background: #fffdf8; color: #141821; border-radius: 14px; padding: 14px 16px 12px; box-shadow: 0 18px 40px rgba(10,20,60,.22), 0 0 0 1px rgba(10,20,60,.06); pointer-events: auto; opacity: 0; transform: translateY(6px); transition: opacity .25s ease, transform .25s ease; }
.card.on { opacity: 1; transform: none; }
.say { font-size: 17px; line-height: 1.4; margin: 0 0 10px; }
.row { display: flex; align-items: center; gap: 8px; justify-content: space-between; }
.badge { font-size: 12px; letter-spacing: .02em; padding: 3px 8px; border-radius: 99px; background: #e8f5ec; color: #17603a; }
.badge.cloud { background: #eaf0ff; color: #1f45b8; }
button { font: inherit; font-size: 13px; border: 0; border-radius: 8px; padding: 6px 10px; cursor: pointer; background: #eef0f4; color: #141821; }
button.primary { background: #1f5eff; color: white; }
button:focus-visible { outline: 2px solid #1f5eff; outline-offset: 2px; }
`;

const POINTER_SVG = `<svg viewBox="0 0 34 34" xmlns="http://www.w3.org/2000/svg"><path d="M5 3 L29 16 L18 19 L13 30 Z" fill="#1f5eff" stroke="white" stroke-width="2.5" stroke-linejoin="round"/></svg>`;

export interface PointerHandlers {
  onReject: () => void;
  onDone: () => void;
}

export interface ShowArgs {
  target: Element;
  say: string;
  source: Source;
  needsTyping: boolean;
}

export class Pointer {
  private host: HTMLElement;
  private ring: HTMLElement;
  private arrow: HTMLElement;
  private card: HTMLElement;
  private pos = { x: window.innerWidth - 80, y: window.innerHeight - 80 };
  private target: Element | null = null;
  private raf = 0;
  private handlers: PointerHandlers;

  constructor(doc: Document, handlers: PointerHandlers) {
    this.handlers = handlers;
    doc.getElementById(HOST_ID)?.remove();
    this.host = doc.createElement('div');
    this.host.id = HOST_ID;
    const root = this.host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS_TEXT}</style><div class="layer"><div class="ring"></div><div class="pointer">${POINTER_SVG}</div><div class="card" role="status" aria-live="polite"></div></div>`;
    this.ring = root.querySelector('.ring') as HTMLElement;
    this.arrow = root.querySelector('.pointer') as HTMLElement;
    this.card = root.querySelector('.card') as HTMLElement;
    this.arrow.style.transform = `translate(${this.pos.x}px, ${this.pos.y}px)`;
    doc.documentElement.appendChild(this.host);
    window.addEventListener('scroll', this.follow, true);
    window.addEventListener('resize', this.follow);
  }

  static isOwn(el: Element): boolean {
    return el.id === HOST_ID || !!el.closest(`#${HOST_ID}`);
  }

  async show({ target, say, source, needsTyping }: ShowArgs): Promise<void> {
    this.target = target;
    this.ring.classList.remove('on');
    this.card.classList.remove('on');
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    await new Promise((r) => setTimeout(r, 350));
    const end = this.anchor(target.getBoundingClientRect());
    await this.fly(end);
    this.placeRing();
    this.ring.classList.add('on');
    this.renderCard(say, source, needsTyping);
    this.placeCard();
    this.card.classList.add('on');
  }

  hide(): void {
    this.target = null;
    this.ring.classList.remove('on');
    this.card.classList.remove('on');
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('scroll', this.follow, true);
    window.removeEventListener('resize', this.follow);
    this.host.remove();
  }

  private anchor(r: DOMRect) {
    return { x: r.left + Math.min(r.width * 0.5, 40) - 6, y: r.top + r.height * 0.6 - 4 };
  }

  private fly(end: { x: number; y: number }): Promise<void> {
    const start = { ...this.pos };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lift = Math.min(160, Math.hypot(dx, dy) * 0.3);
    const ctrl = { x: start.x + dx * 0.5, y: Math.min(start.y, end.y) - lift };
    const frames: Keyframe[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = (1 - t) ** 2 * start.x + 2 * (1 - t) * t * ctrl.x + t ** 2 * end.x;
      const y = (1 - t) ** 2 * start.y + 2 * (1 - t) * t * ctrl.y + t ** 2 * end.y;
      const scale = 1 + Math.sin(Math.PI * t) * 0.25;
      frames.push({ transform: `translate(${x}px, ${y}px) scale(${scale})` });
    }
    this.pos = end;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anim = this.arrow.animate(frames, {
      duration: reduce ? 1 : FLIGHT_MS,
      easing: 'cubic-bezier(.65,0,.35,1)',
      fill: 'forwards',
    });
    return anim.finished.then(() => undefined);
  }

  private renderCard(say: string, source: Source, needsTyping: boolean) {
    const cloud = source === 'in_cloud';
    this.card.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'say';
    p.textContent = say;
    const row = document.createElement('div');
    row.className = 'row';
    const badge = document.createElement('span');
    badge.className = cloud ? 'badge cloud' : 'badge';
    badge.textContent = cloud ? 'Asked the cloud' : 'On this laptop';
    const actions = document.createElement('div');
    const reject = document.createElement('button');
    reject.textContent = 'Not this one';
    reject.onclick = () => this.handlers.onReject();
    actions.append(reject);
    if (needsTyping) {
      const done = document.createElement('button');
      done.className = 'primary';
      done.textContent = 'Done, next';
      done.style.marginLeft = '6px';
      done.onclick = () => this.handlers.onDone();
      actions.append(done);
    }
    row.append(badge, actions);
    this.card.append(p, row);
  }

  private placeRing() {
    if (!this.target) return;
    const r = this.target.getBoundingClientRect();
    const pad = 6;
    Object.assign(this.ring.style, {
      left: `${r.left - pad}px`,
      top: `${r.top - pad}px`,
      width: `${r.width + pad * 2}px`,
      height: `${r.height + pad * 2}px`,
    });
  }

  private placeCard() {
    if (!this.target) return;
    const r = this.target.getBoundingClientRect();
    const cw = Math.min(320, this.card.offsetWidth || 320);
    const ch = this.card.offsetHeight || 110;
    const gap = 18;
    const fitsRight = r.right + gap + cw + 12 < window.innerWidth;
    let left: number;
    let top: number;
    if (fitsRight) {
      left = r.right + gap;
      top = Math.max(12, Math.min(window.innerHeight - ch - 12, r.top + r.height / 2 - ch / 2));
    } else {
      const below = r.bottom + gap + ch < window.innerHeight;
      top = below ? r.bottom + gap : Math.max(12, r.top - ch - gap);
      left = Math.max(12, Math.min(window.innerWidth - cw - 12, r.left));
    }
    Object.assign(this.card.style, { left: `${left}px`, top: `${top}px` });
  }

  private follow = () => {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
      if (!this.target) return;
      this.placeRing();
      this.placeCard();
      const end = this.anchor(this.target.getBoundingClientRect());
      this.pos = end;
      this.arrow.getAnimations().forEach((a) => a.cancel());
      this.arrow.style.transform = `translate(${end.x}px, ${end.y}px)`;
    });
  };
}
