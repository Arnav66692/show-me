import type { Source } from './types';
import { OVERLAY_HOST_ID } from './overlay-id';
import { CLOUD_ICON, LAPTOP_ICON, PEOPLE_ICON } from './icons';
import {
  arcControl,
  bezier,
  flightScale,
  flightSeconds,
  FOLLOW_OFFSET,
  headingDegrees,
  LAND_OFFSET,
  letterDelayMs,
  REST_ANGLE,
  smoothstep,
  springStep,
  type Point,
  type SpringState,
} from './motion';

const HOST_ID = OVERLAY_HOST_ID;
const FONT_STYLE_ID = 'show-me-font-face';
const PAD = 8;
const BLUE = '#1f5eff';

export const FONT_FAMILY = '"Show Me Hyperlegible", ui-sans-serif, system-ui, sans-serif';

export type VoiceState = 'idle' | 'listening' | 'processing';
type Mode = 'follow' | 'fly' | 'point';

const CSS_TEXT = `
:host { all: initial; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; font-family: ${FONT_FAMILY}; color: #141821; }
.spot { position: fixed; left: 0; top: 0; width: 0; height: 0; border-radius: 14px; opacity: 0;
  box-shadow: 0 0 0 2px ${BLUE}, 0 0 0 7px rgba(31,94,255,.16), 0 0 0 200vmax rgba(12,16,28,.24);
  transition: opacity .3s cubic-bezier(.2,.8,.2,1), left .45s cubic-bezier(.2,.8,.2,1), top .45s cubic-bezier(.2,.8,.2,1), width .45s cubic-bezier(.2,.8,.2,1), height .45s cubic-bezier(.2,.8,.2,1); }
.spot.on { opacity: 1; }
.ghost { position: fixed; border-radius: 14px; border: 2px dashed rgba(20,24,33,.45); opacity: 0; }
.ghost.fade { animation: ghost 1.1s ease-out forwards; }
@keyframes ghost { 0% { opacity: .9; } 100% { opacity: 0; transform: scale(.96); } }
.buddy { position: fixed; left: 0; top: 0; width: 0; height: 0; will-change: transform; opacity: 0; transition: opacity .25s ease-in; }
.buddy.on { opacity: 1; }
.buddy > * { position: absolute; left: -11px; top: -11px; width: 22px; height: 22px; transition: opacity .15s ease-in; }
.tri { filter: drop-shadow(0 0 var(--glow, 8px) ${BLUE}); }
.wave, .spin { opacity: 0; }
.buddy[data-voice=listening] .tri, .buddy[data-voice=processing] .tri { opacity: 0; }
.buddy[data-voice=listening] .wave { opacity: 1; }
.buddy[data-voice=processing] .spin { opacity: 1; }
.wave { display: flex; align-items: center; justify-content: center; gap: 2px; filter: drop-shadow(0 0 6px ${BLUE}); }
.wave i { display: block; width: 3px; height: 6px; border-radius: 2px; background: ${BLUE}; animation: bar .9s ease-in-out infinite; }
.wave i:nth-child(2) { animation-delay: .12s; } .wave i:nth-child(3) { animation-delay: .24s; } .wave i:nth-child(4) { animation-delay: .36s; } .wave i:nth-child(5) { animation-delay: .48s; }
@keyframes bar { 0%, 100% { height: 5px; } 50% { height: 18px; } }
.spin { border-radius: 50%; border: 2.5px solid rgba(31,94,255,.25); border-top-color: ${BLUE}; box-sizing: border-box; animation: spin .8s linear infinite; filter: drop-shadow(0 0 6px ${BLUE}); }
@keyframes spin { to { transform: rotate(360deg); } }
.bubble { position: fixed; left: 0; top: 0; max-width: 300px; background: ${BLUE}; color: #fff; border-radius: 16px; padding: 9px 13px; font-size: 17px; line-height: 1.38; font-weight: 700; letter-spacing: -0.005em;
  box-shadow: 0 0 var(--bglow, 6px) rgba(31,94,255,var(--balpha, .5)); opacity: 0; transform: scale(.5); transform-origin: 0 50%;
  transition: opacity .3s ease-out, transform .4s cubic-bezier(.34,1.56,.64,1), --bglow .6s ease-out; }
.bubble.on { opacity: 1; transform: scale(1); }
.bubble.out { opacity: 0; transition: opacity .5s ease-out; }
.controls { position: fixed; left: 0; top: 0; display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 10px; background: #fffdf8; border-radius: 12px; pointer-events: auto;
  box-shadow: 0 1px 2px rgba(12,16,28,.08), 0 8px 24px -8px rgba(12,16,28,.3); opacity: 0; transform: translateY(-4px); transition: opacity .25s ease-out, transform .25s ease-out; }
.controls.on { opacity: 1; transform: none; }
.src { white-space: nowrap; display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: #4f5664; }
.src.cloud { color: #1f45b8; } .src.family { color: #17603a; }
.src svg { width: 14px; height: 14px; flex: none; }
button { font: inherit; font-size: 13.5px; white-space: nowrap; border: 0; border-radius: 9px; padding: 7px 11px; cursor: pointer; background: #efece4; color: #141821; transition: background .15s ease; }
button:hover { background: #e4e0d5; }
button.primary { background: ${BLUE}; color: #fff; font-weight: 700; }
button.primary:hover { background: #164de0; }
button:focus-visible { outline: 2px solid ${BLUE}; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { .spot, .bubble, .controls { transition: none; } .ghost.fade, .wave i, .spin { animation: none; } }
`;

const TRIANGLE_SVG = `<svg class="tri" viewBox="0 0 22 22" aria-hidden="true"><path d="M11 2.5 L19.5 17.2 L2.5 17.2 Z" fill="${BLUE}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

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
  answer?: boolean;
}

export function installFont(doc: Document, regularUrl: string, boldUrl: string): void {
  if (doc.getElementById(FONT_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = FONT_STYLE_ID;
  style.textContent = `@font-face{font-family:"Show Me Hyperlegible";src:url("${regularUrl}") format("woff2");font-weight:400;font-display:swap}@font-face{font-family:"Show Me Hyperlegible";src:url("${boldUrl}") format("woff2");font-weight:700;font-display:swap}`;
  doc.head.appendChild(style);
}

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const SETTLE_MAX_MS = 1500;

async function settle(el: Element): Promise<void> {
  const t0 = performance.now();
  let last = el.getBoundingClientRect().top;
  let still = 0;
  while (still < 4 && performance.now() - t0 < SETTLE_MAX_MS) {
    await frame();
    const top = el.getBoundingClientRect().top;
    still = Math.abs(top - last) < 0.5 ? still + 1 : 0;
    last = top;
  }
}

export class Pointer {
  private host: HTMLElement;
  private spot: HTMLElement;
  private ghost: HTMLElement;
  private buddy: HTMLElement;
  private tri: SVGElement;
  private bubble: HTMLElement;
  private controls: HTMLElement;
  private mouse: Point = { x: window.innerWidth - 120, y: window.innerHeight - 120 };
  private spring: SpringState = { pos: { x: window.innerWidth - 85, y: window.innerHeight - 95 }, vel: { x: 0, y: 0 } };
  private angle = REST_ANGLE;
  private scale = 1;
  private mode: Mode = 'follow';
  private target: Element | null = null;
  private raf = 0;
  private last = performance.now();
  private flightId = 0;
  private textId = 0;
  private handlers: PointerHandlers;

  constructor(doc: Document, handlers: PointerHandlers) {
    this.handlers = handlers;
    doc.getElementById(HOST_ID)?.remove();
    this.host = doc.createElement('div');
    this.host.id = HOST_ID;
    const root = this.host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${CSS_TEXT}</style><div class="layer"><div class="spot"></div><div class="ghost"></div><div class="buddy" data-voice="idle">${TRIANGLE_SVG}<div class="wave"><i></i><i></i><i></i><i></i><i></i></div><div class="spin"></div></div><div class="bubble" role="status" aria-live="polite"></div><div class="controls"></div></div>`;
    this.spot = root.querySelector('.spot') as HTMLElement;
    this.ghost = root.querySelector('.ghost') as HTMLElement;
    this.buddy = root.querySelector('.buddy') as HTMLElement;
    this.tri = root.querySelector('.tri') as SVGElement;
    this.bubble = root.querySelector('.bubble') as HTMLElement;
    this.controls = root.querySelector('.controls') as HTMLElement;
    doc.documentElement.appendChild(this.host);
    window.addEventListener('mousemove', this.onMouse, true);
    window.addEventListener('scroll', this.follow, true);
    window.addEventListener('resize', this.follow);
    this.render();
    this.buddy.classList.add('on');
    this.raf = requestAnimationFrame(this.tick);
  }

  static isOwn(el: Element): boolean {
    return el.id === HOST_ID || !!el.closest(`#${HOST_ID}`);
  }

  setVoice(state: VoiceState): void {
    this.buddy.dataset.voice = state;
  }

  async show({ target, say, source, needsTyping, rerouted, answer }: ShowArgs): Promise<void> {
    if (rerouted && this.target) this.leaveGhost(this.target.getBoundingClientRect());
    this.target = target;
    this.hideBubble();
    if (!rerouted) this.spot.classList.remove('on');
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    await settle(target);
    this.placeSpot();
    this.spot.classList.add('on');
    await this.flyTo(this.landPoint(target.getBoundingClientRect()));
    this.mode = 'point';
    this.angle = REST_ANGLE;
    this.render();
    await this.speakBubble(say, source, needsTyping, !!rerouted, !!answer);
  }

  async sayHere(text: string, source: Source): Promise<void> {
    this.hideBubble();
    this.target = null;
    this.spot.classList.remove('on');
    await this.flyHome();
    await this.speakBubble(text, source, false, false, true);
  }

  hide(): void {
    this.target = null;
    this.spot.classList.remove('on');
    this.hideBubble();
    void this.flyHome();
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.flightId++;
    this.textId++;
    window.removeEventListener('mousemove', this.onMouse, true);
    window.removeEventListener('scroll', this.follow, true);
    window.removeEventListener('resize', this.follow);
    this.host.remove();
  }

  private onMouse = (e: MouseEvent) => {
    this.mouse = { x: e.clientX, y: e.clientY };
  };

  private tick = (now: number) => {
    const dt = (now - this.last) / 1000;
    this.last = now;
    if (this.mode === 'follow') {
      const goal = { x: this.mouse.x + FOLLOW_OFFSET.x, y: this.mouse.y + FOLLOW_OFFSET.y };
      this.spring = springStep(this.spring, goal, dt);
      this.render();
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private render() {
    const { x, y } = this.spring.pos;
    this.buddy.style.transform = `translate(${x}px, ${y}px)`;
    this.tri.style.transform = `rotate(${this.angle}deg) scale(${this.scale})`;
    this.tri.style.setProperty('--glow', `${8 + (this.scale - 1) * 20}px`);
  }

  private landPoint(r: DOMRect): Point {
    const x = r.left + Math.min(r.width / 2, 40) + LAND_OFFSET.x;
    const y = r.bottom + LAND_OFFSET.y;
    return { x: Math.max(20, Math.min(window.innerWidth - 20, x)), y: Math.max(20, Math.min(window.innerHeight - 20, y)) };
  }

  private flyTo(end: Point): Promise<void> {
    const id = ++this.flightId;
    this.mode = 'fly';
    const start = { ...this.spring.pos };
    if (reduceMotion()) {
      this.spring = { pos: end, vel: { x: 0, y: 0 } };
      this.render();
      return Promise.resolve();
    }
    const ctrl = arcControl(start, end);
    const seconds = flightSeconds(Math.hypot(end.x - start.x, end.y - start.y));
    const t0 = performance.now();
    return new Promise((resolve) => {
      const step = (now: number) => {
        if (id !== this.flightId) return resolve();
        const p = Math.min(1, (now - t0) / (seconds * 1000));
        const t = smoothstep(p);
        this.spring = { pos: bezier(start, ctrl, end, t), vel: { x: 0, y: 0 } };
        this.angle = headingDegrees(start, ctrl, end, Math.min(t, 0.999));
        this.scale = flightScale(p);
        this.render();
        if (p < 1) requestAnimationFrame(step);
        else {
          this.scale = 1;
          this.render();
          resolve();
        }
      };
      requestAnimationFrame(step);
    });
  }

  private async flyHome(): Promise<void> {
    const home = { x: this.mouse.x + FOLLOW_OFFSET.x, y: this.mouse.y + FOLLOW_OFFSET.y };
    if (this.mode === 'follow') return;
    await this.flyTo(home);
    if (this.target) return;
    this.angle = REST_ANGLE;
    this.mode = 'follow';
    this.render();
  }

  private hideBubble() {
    this.textId++;
    this.bubble.classList.remove('on');
    this.controls.classList.remove('on');
  }

  private async speakBubble(text: string, source: Source, needsTyping: boolean, rerouted: boolean, here = false): Promise<void> {
    const id = ++this.textId;
    this.bubble.textContent = '';
    this.bubble.classList.remove('out');
    this.bubble.style.setProperty('--bglow', '22px');
    this.bubble.style.setProperty('--balpha', '1');
    this.renderControls(source, needsTyping, rerouted, here);
    for (let i = 0; i < text.length; i++) {
      if (id !== this.textId) return;
      this.bubble.textContent = text.slice(0, i + 1);
      if (i === 0) {
        this.placeBubble();
        this.bubble.classList.add('on');
        requestAnimationFrame(() => {
          this.bubble.style.setProperty('--bglow', '6px');
          this.bubble.style.setProperty('--balpha', '.5');
        });
      }
      if (i % 6 === 0) this.placeBubble();
      if (!reduceMotion()) await wait(letterDelayMs(Math.random, text.length));
    }
    if (id !== this.textId) return;
    this.placeBubble();
    this.controls.classList.add('on');
  }

  private renderControls(source: Source, needsTyping: boolean, rerouted: boolean, here: boolean) {
    this.controls.replaceChildren();
    const src = document.createElement('span');
    const family = source === 'family';
    const cloud = source === 'in_cloud';
    src.className = family ? 'src family' : cloud ? 'src cloud' : 'src';
    src.innerHTML = family ? PEOPLE_ICON : cloud ? CLOUD_ICON : LAPTOP_ICON;
    const verb = here ? 'Answered' : 'Picked';
    src.append(rerouted ? 'Cloud check moved me here' : family ? 'Picked by your family' : source === 'name_match' ? 'Found by its name, no AI needed' : cloud ? `${verb} in the cloud` : `${verb} on this laptop`);
    this.controls.append(src);
    if (here) return;
    const reject = document.createElement('button');
    reject.textContent = 'Not this one';
    reject.onclick = () => this.handlers.onReject();
    this.controls.append(reject);
    if (needsTyping) {
      const done = document.createElement('button');
      done.className = 'primary';
      done.textContent = 'Done, next';
      done.onclick = () => this.handlers.onDone();
      this.controls.append(done);
    }
  }

  private placeBubble() {
    const { x, y } = this.spring.pos;
    const right = window.innerWidth - (this.handlers.reservedRight?.() ?? 0);
    const bw = this.bubble.offsetWidth || 200;
    const bh = this.bubble.offsetHeight || 40;
    const flip = x + 10 + bw + 12 > right;
    const left = flip ? Math.max(12, x - 14 - bw) : x + 10;
    const top = Math.max(12, Math.min(window.innerHeight - bh - 56, y + 10));
    this.bubble.style.transformOrigin = flip ? '100% 50%' : '0 50%';
    Object.assign(this.bubble.style, { left: `${left}px`, top: `${top}px` });
    const cw = this.controls.offsetWidth || 220;
    const cl = flip ? Math.max(12, left + bw - cw) : left;
    Object.assign(this.controls.style, { left: `${Math.min(cl, right - cw - 12)}px`, top: `${top + bh + 8}px` });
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

  private follow = () => {
    if (!this.target) return;
    this.spot.style.transition = 'opacity .3s';
    this.placeSpot();
    requestAnimationFrame(() => this.spot.style.removeProperty('transition'));
    if (this.mode !== 'point') return;
    this.spring = { pos: this.landPoint(this.target.getBoundingClientRect()), vel: { x: 0, y: 0 } };
    this.render();
    this.placeBubble();
  };
}
