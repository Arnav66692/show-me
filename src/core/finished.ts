import type { PageSnapshot } from './types';

const CUES = /\b(complete[d]?|all set|confirm(ed|ation)|submitted|success(ful(ly)?)?|thank you|received|you('| a)re done|updated|saved)\b/i;

export const FINISHED_SCHEMA = {
  type: 'object',
  properties: { finished: { type: 'boolean' }, say: { type: 'string' } },
  required: ['finished', 'say'],
} as const;

export function mayBeFinished(page: PageSnapshot): boolean {
  return CUES.test(`${page.title} ${page.heading ?? ''} ${page.text ?? ''}`);
}

export function finishedPrompt(goal: string, page: PageSnapshot): string {
  return `A person wanted to: ${goal}
They are now on a page titled "${page.title}".
${page.heading ? `Main heading: ${page.heading}\n` : ''}Page text: ${page.text ?? ''}
Does this page show that their goal is now complete? Answer finished true or false. For say, write one short plain sentence that tells them what is now done, for example "Your renewal is complete." Do not start with Yes or No.`;
}

export function parseFinished(raw: string): { finished: boolean; say: string } | null {
  try {
    const v = JSON.parse(raw) as { finished?: unknown; say?: unknown };
    if (typeof v.finished !== 'boolean' || typeof v.say !== 'string') return null;
    return { finished: v.finished, say: v.say };
  } catch {
    return null;
  }
}
