import { redact } from './redact';
import type { PageSnapshot } from './types';

export const RELAY_TTL_MS = 30 * 60 * 1000;
export const MAX_RELAY_ELEMENTS = 120;
export const MAX_GOAL = 300;
export const MAX_TITLE = 200;
export const MAX_LABEL = 80;

export interface RelayElement {
  id: number;
  role: string;
  label: string;
}

export interface RelayPayload {
  goal: string;
  title: string;
  origin: string;
  elements: RelayElement[];
}

export function buildRelayPayload(goal: string, page: PageSnapshot): RelayPayload {
  let origin = '';
  try {
    origin = new URL(page.url).origin;
  } catch {
    origin = '';
  }
  return {
    goal: redact(goal).slice(0, MAX_GOAL),
    title: redact(page.title).slice(0, MAX_TITLE),
    origin,
    elements: page.elements.slice(0, MAX_RELAY_ELEMENTS).map((e) => ({
      id: e.id,
      role: e.role,
      label: redact(e.label).slice(0, MAX_LABEL),
    })),
  };
}

export function familyLink(base: string, relayId: string): string {
  return `${base}#${encodeURIComponent(relayId)}`;
}

export function relayIdFromHash(hash: string): string | null {
  const id = decodeURIComponent(hash.replace(/^#/, ''));
  return /^[A-Za-z0-9]{20}$/.test(id) ? id : null;
}
