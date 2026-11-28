const TOGGLE = '[aria-expanded],[aria-haspopup]:not([aria-haspopup=false]),summary,label,input[type=checkbox],button,[role=button]';
const MAX_CLIMB = 10;
const REVEAL_WAIT_MS = 900;

type Visible = (el: Element) => boolean;

export function hiddenPanel(el: Element, visible: Visible): Element | null {
  let panel = el;
  for (let i = 0; i < MAX_CLIMB; i++) {
    const p = panel.parentElement;
    if (!p || p === el.ownerDocument.body) return null;
    if (visible(p)) return panel === el ? null : panel;
    panel = p;
  }
  return null;
}

function controller(el: Element, panel: Element, visible: Visible): Element | null {
  for (let a: Element | null = el; a && a !== panel.parentElement; a = a.parentElement) {
    if (!a.id) continue;
    const c = el.ownerDocument.querySelector(`[aria-controls~="${CSS.escape(a.id)}"]`);
    if (c && visible(c)) return c;
  }
  return null;
}

function before(a: Element, b: Element): boolean {
  return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
}

export function openerOf(el: Element, visible: Visible): Element | null {
  const panel = hiddenPanel(el, visible);
  if (!panel?.parentElement) return null;
  const direct = controller(el, panel, visible);
  if (direct) return direct;
  const scope = panel.parentElement;
  const outside = (c: Element) => !panel.contains(c) && visible(c);
  const toggles = [...scope.querySelectorAll(TOGGLE)].filter(outside);
  const nearest = (list: Element[]) => list.filter((c) => before(c, panel)).at(-1);
  const toggle = nearest(toggles) ?? toggles[0];
  if (toggle) return toggle;
  return nearest([...scope.querySelectorAll('a')].filter(outside)) ?? null;
}

function safeToClick(el: Element): boolean {
  if (el.tagName !== 'A') return true;
  const href = el.getAttribute('href');
  return !href || href.startsWith('#') || href.startsWith('javascript');
}

async function waitVisible(target: Element, visible: Visible, ms: number): Promise<boolean> {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    if (visible(target)) return true;
    await new Promise((r) => setTimeout(r, 60));
  }
  return visible(target);
}

function hover(el: Element): void {
  for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter']) {
    el.dispatchEvent(new MouseEvent(type, { bubbles: type.endsWith('over'), view: el.ownerDocument.defaultView }));
  }
  if (el instanceof HTMLElement) el.focus({ preventScroll: true });
}

const FORCE = 'data-show-me-opened';
const MIN_SIZE = 4;

function overrides(el: HTMLElement): string {
  const st = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const out: string[] = [];
  if (st.display === 'none') out.push('display:block !important');
  if (st.visibility === 'hidden') out.push('visibility:visible !important');
  if (st.opacity === '0') out.push('opacity:1 !important');
  if (r.height < MIN_SIZE || r.width < MIN_SIZE) out.push('height:auto !important', 'max-height:none !important', 'overflow:visible !important');
  if (st.clipPath !== 'none') out.push('clip-path:none !important');
  if (st.clip !== 'auto' && st.position === 'absolute') out.push('clip:auto !important');
  return out.join(';');
}

const ON_TOP = 'z-index:2147483000 !important';

function force(el: HTMLElement, extra: string): void {
  if (!el.hasAttribute(FORCE)) el.setAttribute(FORCE, el.getAttribute('style') ?? '');
  el.setAttribute('style', `${el.getAttribute('style') ?? ''};${extra}`);
}

function forceOpen(target: Element, visible: Visible): void {
  let outer: HTMLElement | null = null;
  for (let a: Element | null = target; a && !visible(a); a = a.parentElement) {
    if (!(a instanceof HTMLElement) || a === target.ownerDocument.body) break;
    const extra = overrides(a);
    if (extra) force(a, extra);
    outer = a;
  }
  if (outer && getComputedStyle(outer).position !== 'static') force(outer, ON_TOP);
}

export function onTop(target: Element): boolean {
  const r = target.getBoundingClientRect();
  const doc = target.ownerDocument;
  const points = [
    [r.left + r.width / 2, r.top + r.height / 2],
    [r.left + r.width / 2, r.top + Math.min(r.height / 4, 12)],
  ];
  return points.some(([x, y]) => {
    const hit = doc.elementFromPoint(x, y);
    return !!hit && (target.contains(hit) || hit.contains(target));
  });
}

export function closeForced(doc: Document): void {
  for (const el of doc.querySelectorAll(`[${FORCE}]`)) {
    const prior = el.getAttribute(FORCE) ?? '';
    if (prior) el.setAttribute('style', prior);
    else el.removeAttribute('style');
    el.removeAttribute(FORCE);
  }
}

export async function reveal(opener: Element, target: Element, visible: Visible): Promise<boolean> {
  hover(opener);
  if (opener.parentElement) hover(opener.parentElement);
  if (await waitVisible(target, visible, REVEAL_WAIT_MS / 3)) return true;
  if (safeToClick(opener) && opener instanceof HTMLElement) {
    opener.click();
    if (await waitVisible(target, visible, REVEAL_WAIT_MS)) return true;
  }
  forceOpen(target, visible);
  if ((await waitVisible(target, visible, REVEAL_WAIT_MS / 3)) && onTop(target)) return true;
  closeForced(target.ownerDocument);
  return false;
}
