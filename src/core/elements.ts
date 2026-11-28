import type { FieldState, PageElement, PageSnapshot } from './types';

const SELECTOR =
  'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=tab],[role=menuitem],summary';
const MAX_ELEMENTS = 120;
const MAX_LABEL = 60;

function ownText(label: Element): string {
  const parts: string[] = [];
  for (const n of label.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) parts.push(n.textContent ?? '');
    else if (n instanceof HTMLElement && !/hint|help|example/i.test(n.className)) parts.push(n.textContent ?? '');
  }
  return parts.join(' ').trim() || (label.textContent ?? '');
}

function labelFor(el: Element): string {
  const h = el as HTMLInputElement;
  const forLabel = h.id ? el.ownerDocument.querySelector(`label[for="${CSS.escape(h.id)}"]`) : null;
  const byFor = forLabel ? ownText(forLabel) : '';
  const raw =
    el.getAttribute('aria-label') ||
    byFor ||
    (el.closest('label')?.textContent ?? '') ||
    (el as HTMLElement).innerText ||
    h.value ||
    h.placeholder ||
    el.getAttribute('title') ||
    h.name ||
    '';
  return raw
    .replace(/\s+/g, ' ')
    .replace(/menu has additional options.*$/i, '')
    .replace(/^tab \d+ of \d+( selected)?/i, '')
    .trim()
    .slice(0, MAX_LABEL);
}

export interface ToggleAttrs {
  ariaExpanded: string | null;
  ariaHaspopup: string | null;
  ariaControls: string | null;
  role: string | null;
}

export function looksLikeMenuToggle(a: ToggleAttrs): boolean {
  return a.ariaExpanded !== null || (a.ariaHaspopup !== null && a.ariaHaspopup !== 'false') || a.ariaControls !== null || a.role === 'button';
}

function isMenuToggle(el: Element): boolean {
  return looksLikeMenuToggle({
    ariaExpanded: el.getAttribute('aria-expanded'),
    ariaHaspopup: el.getAttribute('aria-haspopup'),
    ariaControls: el.getAttribute('aria-controls'),
    role: el.getAttribute('role'),
  });
}

function roleOf(el: Element): string {
  if (el.tagName === 'A' && isMenuToggle(el)) return 'menu';
  if (el.tagName === 'A') return 'link';
  if (el.tagName === 'INPUT') return `input:${(el as HTMLInputElement).type}`;
  return el.getAttribute('role') || el.tagName.toLowerCase();
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function clippedAway(box: Box, clips: Box[]): boolean {
  return clips.some((c) => box.right <= c.left || box.left >= c.right || box.bottom <= c.top || box.top >= c.bottom);
}

const MAX_CLIP_DEPTH = 12;

function isVisible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  const docWidth = el.ownerDocument.documentElement.scrollWidth;
  if (r.right <= 0 || r.left >= Math.max(docWidth, window.innerWidth)) return false;
  const check = (el as HTMLElement & { checkVisibility?: (o: object) => boolean }).checkVisibility;
  if (check && !check.call(el, { opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false;
  const st = getComputedStyle(el);
  if (st.visibility === 'hidden' || st.display === 'none' || st.opacity === '0') return false;
  const clips: Box[] = [];
  let p = el.parentElement;
  for (let i = 0; p && i < MAX_CLIP_DEPTH; i++, p = p.parentElement) {
    const ps = getComputedStyle(p);
    if (/(hidden|clip|auto|scroll)/.test(ps.overflow + ps.overflowX + ps.overflowY)) clips.push(p.getBoundingClientRect());
  }
  return !clippedAway(r, clips);
}

function stateOf(el: Element): FieldState | undefined {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'radio' || el.type === 'checkbox') return el.checked ? 'chosen' : 'not chosen';
    if (['submit', 'button', 'reset', 'image'].includes(el.type)) return undefined;
    return el.value.trim() ? 'filled' : 'empty';
  }
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return el.value.trim() ? 'filled' : 'empty';
  return undefined;
}

const MAX_TEXT = 400;

function pageText(root: Document, skip?: (el: Element) => boolean): { heading?: string; text?: string } {
  const main = root.querySelector('main, [role=main]') ?? root.body;
  const h1 = main.querySelector('h1') ?? root.querySelector('h1');
  const heading = h1?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 120) || undefined;
  const parts: string[] = [];
  for (const p of main.querySelectorAll('p, li, .alert, td')) {
    if (skip?.(p) || !isVisible(p)) continue;
    parts.push((p.textContent ?? '').replace(/\s+/g, ' ').trim());
    if (parts.join(' ').length > MAX_TEXT) break;
  }
  const text = parts.filter(Boolean).join(' ').slice(0, MAX_TEXT) || undefined;
  return { heading, text };
}

export interface Extraction {
  snapshot: PageSnapshot;
  nodes: Map<number, Element>;
}

export function extractElements(root: Document, skip?: (el: Element) => boolean): Extraction {
  const here = root.location.href.split('#')[0].split('?')[0].replace(/\/$/, '');
  const seen = new Set<string>();
  const elements: PageElement[] = [];
  const nodes = new Map<number, Element>();
  const forms = [...root.forms];
  for (const el of root.querySelectorAll(SELECTOR)) {
    if (skip?.(el) || !isVisible(el)) continue;
    const rawHref = el.getAttribute('href');
    const toggle = isMenuToggle(el);
    if (!toggle && el.tagName === 'A' && rawHref && (rawHref.startsWith('#') && !rawHref.startsWith('#/') || rawHref.startsWith('javascript'))) continue;
    const href = ((el as HTMLAnchorElement).href || '').split('?')[0];
    if (!toggle && el.tagName === 'A' && href.split('#')[0].replace(/\/$/, '') === here && !rawHref?.startsWith('#/')) continue;
    const label = labelFor(el);
    if (!label) continue;
    const role = roleOf(el);
    if (seen.has(role + label)) continue;
    seen.add(role + label);
    const id = elements.length + 1;
    const item: PageElement = { id, role, label };
    if (href) item.href = href;
    const state = stateOf(el);
    if (state) item.state = state;
    const form = (el as HTMLInputElement).form;
    if (form) item.form = forms.indexOf(form) + 1;
    elements.push(item);
    nodes.set(id, el);
    if (elements.length >= MAX_ELEMENTS) break;
  }
  return { snapshot: { title: root.title, url: root.location.href, ...pageText(root, skip), elements }, nodes };
}
