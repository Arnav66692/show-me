import type { Source } from './types';
import { CLOUD_ICON, LAPTOP_ICON, PEOPLE_ICON } from './icons';

const HOST_ID = 'show-me-overlay-host';
const FONT_STYLE_ID = 'show-me-font-face';
const FLIGHT_MS = 820;
const PAD = 8;

export const FONT_FAMILY = '"Show Me Hyperlegible", ui-sans-serif, system-ui, sans-serif';

const CSS_TEXT = `
:host { all: initial; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; font-family: ${FONT_FAMILY}; color: #141821; }
.spot { position: fixed; left: 0; top: 0; width: 0; height: 0; border-radius: 14px; opacity: 0;
  box-shadow: 0 0 0 2px #1f5eff, 0 0 0 7px rgba(31,94,255,.16), 0 0 0 200vmax rgba(12,16,28,.26);
  transition: opacity .3s cubic-bezier(.2,.8,.2,1), left .45s cubic-bezier(.2,.8,.2,1), top .45s cubic-bezier(.2,.8,.2,1), width .45s cubic-bezier(.2,.8,.2,1), height .45s cubic-bezier(.2,.8,.2,1); }
.spot.on { opacity: 1; }
.spot.cloud { box-shadow: 0 0 0 2px #1f5eff, 0 0 0 7px rgba(31,94,255,.22), 0 0 0 200vmax rgba(12,16,28,.26); }
.ghost { position: fixed; border-radius: 14px; border: 2px dashed rgba(20,24,33,.45); opacity: 0; }
.ghost.fade { animation: ghost 1.1s ease-out forwards; }
@keyframes ghost { 0% { opacity: .9; } 100% { opacity: 0; transform: scale(.96); } }
.trail { position: fixed; inset: 0; width: 100vw; height: 100vh; overflow: visible; }
.trail path { fill: none; stroke: #1f5eff; stroke-width: 2; stroke-linecap: round; stroke-dasharray: 1 7; opacity: 0; }
.pointer { position: fixed; left: 0; top: 0; width: 30px; height: 30px; will-change: transform; filter: drop-shadow(0 4px 6px rgba(12,16,28,.28)) drop-shadow(0 10px 18px rgba(31,94,255,.18)); }
.card { position: fixed; width: 340px; max-width: calc(100vw - 24px); background: #fffdf8; border-radius: 16px; padding: 16px 18px 14px; pointer-events: auto;
  box-shadow: 0 1px 2px rgba(12,16,28,.08), 0 12px 32px -8px rgba(12,16,28,.28); opacity: 0; transform: translateY(6px) scale(.98); transform-origin: top left;
  transition: opacity .28s cubic-bezier(.2,.8,.2,1), transform .28s cubic-bezier(.2,.8,.2,1); }
.card.on { opacity: 1; transform: none; }
.note { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-size: 13px; color: #1f45b8; }
.say { font-size: 19px; line-height: 1.4; margin: 0 0 14px; letter-spacing: -0.005em; text-wrap: pretty; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px; justify-content: space-between; }
.src { white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: #4f5664; }
.src svg, .note svg { width: 15px; height: 15px; flex: none; }
.actions { display: flex; gap: 6px; }
button { font: inherit; font-size: 14px; white-space: nowrap; border: 0; border-radius: 10px; padding: 8px 12px; cursor: pointer; background: #efece4; color: #141821; transition: background .15s ease; }
button:hover { background: #e4e0d5; }
button.primary { background: #1f5eff; color: #fff; font-weight: 700; }
button.primary:hover { background: #164de0; }
button:focus-visible { outline: 2px solid #1f5eff; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .spot, .card { transition: none; } .ghost.fade { animation: none; } }
`;

const POINTER_SVG = `<svg viewBox="0 0 30 30" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M4.5 3.2 L26 14.6 L16.4 17.1 L11.9 26.6 Z" fill="#1f5eff" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>`;

export interface PointerHandlers {
  onReject: () => void;
  onDone: () => void;
  reservedRight?: () => number;
}

export interface ShowArgs {
  target: Element;
  say: string;
  source: Source;
  needsTyping: boolean;
  rerouted?: boolean;
}

export function installFont(doc: Document, regularUrl: string, boldUrl: string): void {
  if (doc.getElementById(FONT_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = FONT_STYLE_ID;
  style.textContent = `@font-face{font-family:"Show Me Hyperlegible";src:url("${regularUrl}") format("woff2");font-weight:400;font-display:swap}@font-face{font-family:"Show Me Hyperlegible";src:url("${boldUrl}") format("woff2");font-weight:700;font-display:swap}`;
  doc.head.appendChild(style);
}

export class Pointer {
  private host: HTMLElement;
  private spot: HTMLElement;
  private ghost: HTMLElement;
  private trail: SVGPathElement;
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
    root.innerHTML = `<style>${CSS_TEXT}</style><div class="layer"><div class="spot"></div><div class="ghost"></div><svg class="trail"><path/></svg><div class="pointer">${POINTER_SVG}</div><div class="card" role="status" aria-live="polite"></div></div>`;
    this.spot = root.querySelector('.spot') as HTMLElement;
    this.ghost = root.querySelector('.ghost') as HTMLElement;
    this.trail = root.querySelector('.trail path') as SVGPathElement;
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

  async show({ target, say, source, needsTyping, rerouted }: ShowArgs): Promise<void> {
    if (rerouted && this.target) this.leaveGhost(this.target.getBoundingClientRect());
    this.target = target;
    this.card.classList.remove('on');
    if (!rerouted) this.spot.classList.remove('on');
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    await new Promise((r) => setTimeout(r, 350));
    const end = this.anchor(target.getBoundingClientRect());
    this.placeSpot();
    this.spot.classList.toggle('cloud', source === 'in_cloud');
    this.spot.classList.add('on');
    await this.fly(end);
    this.renderCard(say, source, needsTyping, !!rerouted);
    this.placeCard();
    this.card.classList.add('on');
  }

  hide(): void {
    this.target = null;
    this.spot.classList.remove('on');
    this.card.classList.remove('on');
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('scroll', this.follow, true);
    window.removeEventListener('resize', this.follow);
    this.host.remove();
  }

  private anchor(r: DOMRect) {
    return { x: r.left + Math.min(r.width * 0.5, 40) - 5, y: r.top + r.height * 0.62 - 4 };
  }

  private leaveGhost(r: DOMRect) {
    Object.assign(this.ghost.style, {
      left: `${r.left - PAD}px`,
      top: `${r.top - PAD}px`,
      width: `${r.width + PAD * 2}px`,
      height: `${r.height + PAD * 2}px`,
    });
    this.ghost.classList.remove('fade');
    void this.ghost.offsetWidth;
    this.ghost.classList.add('fade');
  }

  private fly(end: { x: number; y: number }): Promise<void> {
    const start = { ...this.pos };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lift = Math.min(150, Math.hypot(dx, dy) * 0.28);
    const ctrl = { x: start.x + dx * 0.5, y: Math.min(start.y, end.y) - lift };
    const frames: Keyframe[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const x = (1 - t) ** 2 * start.x + 2 * (1 - t) * t * ctrl.x + t ** 2 * end.x;
      const y = (1 - t) ** 2 * start.y + 2 * (1 - t) * t * ctrl.y + t ** 2 * end.y;
      const scale = 1 + Math.sin(Math.PI * t) * 0.22;
      frames.push({ transform: `translate(${x}px, ${y}px) scale(${scale})` });
    }
    this.pos = end;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.arrow.getAnimations().forEach((a) => a.cancel());
      this.arrow.style.transform = `translate(${end.x}px, ${end.y}px)`;
      return Promise.resolve();
    }
    this.trail.setAttribute('d', `M${start.x + 6} ${start.y + 6} Q${ctrl.x + 6} ${ctrl.y + 6} ${end.x + 6} ${end.y + 6}`);
    this.trail.animate([{ opacity: 0.7 }, { opacity: 0.5, offset: 0.6 }, { opacity: 0 }], { duration: FLIGHT_MS + 500, easing: 'ease-out' });
    const anim = this.arrow.animate(frames, { duration: FLIGHT_MS, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
    return anim.finished.then(() => undefined);
  }

  private renderCard(say: string, source: Source, needsTyping: boolean, rerouted: boolean) {
    const cloud = source === 'in_cloud';
    this.card.innerHTML = '';
    if (rerouted) {
      const note = document.createElement('p');
      note.className = 'note';
      note.innerHTML = CLOUD_ICON;
      note.append('The cloud check found a better button.');
      this.card.append(note);
    }
    const p = document.createElement('p');
    p.className = 'say';
    p.textContent = say;
    const row = document.createElement('div');
    row.className = 'row';
    const src = document.createElement('span');
    src.className = 'src';
    const family = source === 'family';
    src.innerHTML = family ? PEOPLE_ICON : cloud ? CLOUD_ICON : LAPTOP_ICON;
    src.append(family ? 'Picked by your family' : cloud ? 'Picked in the cloud' : 'Picked on this laptop');
    const actions = document.createElement('div');
    actions.className = 'actions';
    const reject = document.createElement('button');
    reject.textContent = 'Not this one';
    reject.onclick = () => this.handlers.onReject();
    actions.append(reject);
    if (needsTyping) {
      const done = document.createElement('button');
      done.className = 'primary';
      done.textContent = 'Done, next';
      done.onclick = () => this.handlers.onDone();
      actions.append(done);
    }
    row.append(src, actions);
    this.card.append(p, row);
  }

  private placeSpot() {
    if (!this.target) return;
    const r = this.target.getBoundingClientRect();
    Object.assign(this.spot.style, {
      left: `${r.left - PAD}px`,
      top: `${r.top - PAD}px`,
      width: `${r.width + PAD * 2}px`,
      height: `${r.height + PAD * 2}px`,
    });
  }

  private placeCard() {
    if (!this.target) return;
    const r = this.target.getBoundingClientRect();
    const cw = Math.min(340, this.card.offsetWidth || 340);
    const ch = this.card.offsetHeight || 120;
    const gap = 20;
    const right = window.innerWidth - (this.handlers.reservedRight?.() ?? 0);
    const fitsRight = r.right + gap + cw + 12 < right;
    let left: number;
    let top: number;
    if (fitsRight) {
      left = r.right + gap;
      top = Math.max(12, Math.min(window.innerHeight - ch - 12, r.top + r.height / 2 - ch / 2));
    } else {
      const below = r.bottom + gap + ch < window.innerHeight;
      top = below ? r.bottom + gap : Math.max(12, r.top - ch - gap);
      left = Math.max(12, Math.min(right - cw - 12, r.left));
    }
    Object.assign(this.card.style, { left: `${left}px`, top: `${top}px` });
  }

  private follow = () => {
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(() => {
      if (!this.target) return;
      this.spot.style.transition = 'opacity .3s';
      this.placeSpot();
      this.placeCard();
      requestAnimationFrame(() => this.spot.style.removeProperty('transition'));
      const end = this.anchor(this.target.getBoundingClientRect());
      this.pos = end;
      this.arrow.getAnimations().forEach((a) => a.cancel());
      this.arrow.style.transform = `translate(${end.x}px, ${end.y}px)`;
    });
  };
}
