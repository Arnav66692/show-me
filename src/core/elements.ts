import { OVERLAY_HOST_ID } from './overlay-id';
import { openerOf } from './reveal';
import type { FieldState, PageElement, PageSnapshot } from './types';

const SELECTOR =
  'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=tab],[role=menuitem],summary';
const MAX_ELEMENTS = 110;
const MAX_HIDDEN = 40;
const HEADINGS = 'h1,h2,h3,[role=heading]';
const MAX_HEADINGS = 20;
const HIDDEN_BUDGET_MS = 250;
const VALUE_AS_HINT = /^(enter|search|type|find|your)\b/i;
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

export function isVisible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return false;
  const docWidth = el.ownerDocument.documentElement.scrollWidth;
  if (r.right <= 0 || r.left >= Math.max(docWidth, window.innerWidth)) return false;
  if (r.top + r.height / 2 + window.scrollY < 0) return false;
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
  return !clippedAway(r, clips) && !covered(el, r);
}

function pinned(el: Element): boolean {
  for (let a: Element | null = el; a; a = a.parentElement) {
    const p = getComputedStyle(a).position;
    if (p === 'fixed' || p === 'sticky') return true;
  }
  return false;
}

function covered(el: Element, r: DOMRect): boolean {
  const x = r.left + r.width / 2;
  const y = r.top + Math.min(r.height / 2, 12);
  const win = el.ownerDocument.defaultView;
  if (!win || x < 0 || y < 0 || x >= win.innerWidth || y >= win.innerHeight) return false;
  const root = el.getRootNode() as Document | ShadowRoot;
  const hit = root.elementsFromPoint(x, y).find((h) => h.id !== OVERLAY_HOST_ID && !h.closest(`#${OVERLAY_HOST_ID}`) && !seeThrough(h));
  if (!hit || el.contains(hit) || hit.contains(el) || labelPair(el, hit)) return false;
  return !pinned(hit);
}

function seeThrough(el: Element): boolean {
  const st = getComputedStyle(el);
  return st.opacity === '0' || st.visibility === 'hidden';
}

function labelPair(a: Element, b: Element): boolean {
  const labels = (el: Element) => [...((el as HTMLInputElement).labels ?? [])];
  return labels(a).some((l) => l === b || l.contains(b)) || labels(b).some((l) => l === a || l.contains(a));
}

function stateOf(el: Element): FieldState | undefined {
  if (el instanceof HTMLInputElement) {
    if (el.type === 'radio' || el.type === 'checkbox') return el.checked ? 'chosen' : 'not chosen';
    if (['submit', 'button', 'reset', 'image'].includes(el.type)) return undefined;
    const v = el.value.trim();
    if (v && v === el.getAttribute('value')?.trim() && VALUE_AS_HINT.test(v)) return 'empty';
    return v ? 'filled' : 'empty';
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
  for (const el of deepQuery(root, SELECTOR)) {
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
  addHeadings(root, skip, seen, elements, nodes);
  addHidden(root, skip, here, seen, elements, nodes);
  return { snapshot: { title: root.title, url: root.location.href, ...pageText(root, skip), elements }, nodes };
}

function skippedLink(el: Element, here: string): boolean {
  if (el.tagName !== 'A') return false;
  const raw = el.getAttribute('href') ?? '';
  if (raw.startsWith('javascript') || (raw.startsWith('#') && !raw.startsWith('#/'))) return true;
  return ((el as HTMLAnchorElement).href || '').split('#')[0].split('?')[0].replace(/\/$/, '') === here && !raw.startsWith('#/');
}

function addHidden(root: Document, skip: ((el: Element) => boolean) | undefined, here: string, seen: Set<string>, elements: PageElement[], nodes: Map<number, Element>): void {
  const ids = new Map<Element, number>();
  for (const [id, el] of nodes) ids.set(el, id);
  let added = 0;
  const deadline = performance.now() + HIDDEN_BUDGET_MS;
  for (const el of deepQuery(root, SELECTOR)) {
    if (added >= MAX_HIDDEN || performance.now() > deadline) return;
    if (ids.has(el) || skip?.(el) || skippedLink(el, here) || isVisible(el)) continue;
    const label = labelFor(el);
    const role = roleOf(el);
    if (!label || seen.has(role + label)) continue;
    const opener = openerOf(el, isVisible);
    if (!opener || skip?.(opener)) continue;
    let inside = ids.get(opener);
    if (inside === undefined) {
      const openerLabel = labelFor(opener);
      if (!openerLabel) continue;
      inside = elements.length + 1;
      elements.push({ id: inside, role: 'menu', label: openerLabel });
      nodes.set(inside, opener);
      ids.set(opener, inside);
    }
    seen.add(role + label);
    const id = elements.length + 1;
    const href = ((el as HTMLAnchorElement).href || '').split('?')[0];
    elements.push(href ? { id, role, label, href, inside } : { id, role, label, inside });
    nodes.set(id, el);
    ids.set(el, id);
    added++;
  }
}

const MAX_SHADOW_DEPTH = 6;

export function deepQuery(root: Document | ShadowRoot, selector: string, depth = 0): Element[] {
  const out = [...root.querySelectorAll(selector)];
  if (depth >= MAX_SHADOW_DEPTH) return out;
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) out.push(...deepQuery(el.shadowRoot, selector, depth + 1));
  }
  return out;
}

function addHeadings(root: Document, skip: ((el: Element) => boolean) | undefined, seen: Set<string>, elements: PageElement[], nodes: Map<number, Element>): void {
  let added = 0;
  for (const el of deepQuery(root, HEADINGS)) {
    if (added >= MAX_HEADINGS) return;
    if (skip?.(el) || !isVisible(el)) continue;
    const label = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL);
    if (!label || seen.has('heading' + label)) continue;
    seen.add('heading' + label);
    const id = elements.length + 1;
    elements.push({ id, role: 'heading', label });
    nodes.set(id, el);
    added++;
  }
}
