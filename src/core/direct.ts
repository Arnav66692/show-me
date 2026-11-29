import type { PageElement } from './types';

const LEAD = /^(where('s| is| are)?|show me|find|go to|open|take me to|the|a|an|my)\s+/;
const MAX_WORDS = 6;
const ROLE_RANK: Record<string, number> = { menu: 0, link: 1, button: 1, tab: 1, menuitem: 2, heading: 4 };

function norm(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function stripLead(s: string): string {
  let out = s;
  for (let i = 0; i < 4; i++) {
    const next = out.replace(LEAD, '');
    if (next === out) break;
    out = next;
  }
  return out.replace(/\s+(page|menu|button|link|tab|section|part|area|bit)$/, '');
}

export function directTarget(goal: string, elements: PageElement[]): PageElement | null {
  const wanted = stripLead(norm(goal));
  if (!wanted || wanted.split(' ').length > MAX_WORDS) return null;
  const hits = elements.filter((e) => norm(e.label) === wanted);
  if (!hits.length) return null;
  return [...hits].sort((a, b) => Number(!!a.inside) - Number(!!b.inside) || (ROLE_RANK[a.role] ?? 3) - (ROLE_RANK[b.role] ?? 3) || a.id - b.id)[0];
}

export function directSay(el: PageElement): string {
  if (el.role === 'heading') return `Here is the ${el.label} section.`;
  if (el.role === 'menu') return `Here is ${el.label}. Click it to open its menu.`;
  if (el.role.startsWith('input')) return `Here is the ${el.label} box.`;
  return `Here is ${el.label}. Click it to go there.`;
}
