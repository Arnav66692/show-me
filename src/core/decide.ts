import type { EscalationReason, GuideAnswer, PageElement } from './types';

export const DEFAULT_SURE_THRESHOLD = 4;

export type Resolution =
  | { kind: 'ok'; element: PageElement }
  | { kind: 'escalate'; reason: EscalationReason; element?: PageElement };

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function resolveAnswer(
  answer: GuideAnswer,
  elements: PageElement[],
  sureThreshold = DEFAULT_SURE_THRESHOLD,
): Resolution {
  const byLabel = elements.find((e) => norm(e.label) === norm(answer.label));
  const byId = elements.find((e) => e.id === answer.element_id);

  if (!byLabel && !byId) return { kind: 'escalate', reason: 'not_found' };
  if (byLabel && byId && byLabel.id !== byId.id) {
    return { kind: 'escalate', reason: 'label_mismatch', element: byLabel };
  }
  const element = (byLabel ?? byId) as PageElement;
  if (!byLabel) return { kind: 'escalate', reason: 'label_mismatch', element };
  if (!(answer.sure >= sureThreshold)) return { kind: 'escalate', reason: 'unsure', element };
  return { kind: 'ok', element };
}

export function parseAnswer(raw: string): GuideAnswer | null {
  try {
    const v = JSON.parse(raw) as Partial<GuideAnswer>;
    if (typeof v.element_id !== 'number' || typeof v.label !== 'string' || typeof v.say !== 'string') return null;
    const sure = typeof v.sure === 'number' ? v.sure : 0;
    return { element_id: v.element_id, label: v.label, say: oneSentence(v.say), sure, finished: v.finished === true };
  } catch {
    return null;
  }
}

const MAX_SAY = 160;

export function oneSentence(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const m = t.match(/^.+?[.!?](?=\s|$)/);
  const first = m ? m[0] : t;
  return first.length <= MAX_SAY ? first : `${first.slice(0, MAX_SAY - 1).replace(/\s+\S*$/, '')}.`;
}
