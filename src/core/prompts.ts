import type { PageElement, PageSnapshot } from './types';

export const GUIDE_SCHEMA = {
  type: 'object',
  properties: {
    element_id: { type: 'integer' },
    label: { type: 'string' },
    say: { type: 'string' },
    sure: { type: 'integer', minimum: 1, maximum: 5 },
    finished: { type: 'boolean' },
  },
  required: ['element_id', 'label', 'say', 'sure', 'finished'],
} as const;

export function formatElements(elements: PageElement[]): string {
  return elements.map((e) => `${e.id} ${e.role} "${e.label}"${e.state ? ` (${e.state})` : ''}${e.inside ? ` (inside menu ${e.inside})` : ''}`).join('\n');
}

export function guidePrompt(goal: string, page: PageSnapshot, planStep?: string, exclude: number[] = []): string {
  const plan = planStep ? `Official steps for this task, found online: ${planStep}\n` : '';
  const skip = exclude.length ? `The person said these are wrong, do not pick them: ${exclude.join(', ')}\n` : '';
  return `You guide a person who is not good with websites. Their goal: ${goal}
${plan}Page title: ${page.title}
${page.heading ? `Main heading: ${page.heading}\n` : ''}${page.text ? `Page text: ${page.text}\n` : ''}Clickable elements on this page:
${formatElements(page.elements)}
${skip}Pick the single element they should click or fill next to move toward the goal. Prefer the element whose words most directly match the goal. Fill empty fields before pressing a button that continues. Items marked inside a menu can be picked directly, the menu opens for them. Return its number, its exact label copied from the list, one short plain sentence, under 20 words, telling them what to click and what it will do, and how sure you are from 1 (guessing) to 5 (certain). If the page says the goal is already done, set finished to true and say so in one sentence. No jargon.`;
}

export function planPrompt(goal: string, url: string): string {
  return `A person on ${url} wants to: ${goal}
Search for the official instructions for doing this on that website. Reply with 3 to 8 short numbered steps in plain words, one per line, naming the buttons or links they will click. No other text.`;
}

export function parsePlan(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/^\s*(\d+[.)]|[-*])\s*/, '').trim())
    .filter((l) => l.length >= 2)
    .slice(0, 8);
}

export const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    answer: { type: 'string' },
    element_id: { type: 'integer' },
    label: { type: 'string' },
  },
  required: ['answer', 'element_id', 'label'],
} as const;

export function answerPrompt(question: string, page: PageSnapshot): string {
  return `A person who is not good with websites asks: ${question}
They are on a page titled "${page.title}".
${page.heading ? `Main heading: ${page.heading}\n` : ''}Page text: ${page.text ?? ''}
Clickable elements on this page:
${formatElements(page.elements)}
Answer in one or two short warm sentences, written to be spoken out loud. If it is about this page, use the page text. If it is general knowledge, answer it directly from what you know. Do not praise the question. No jargon, no lists.
Then point. Pick the element whose words match what they actually asked, not just something related. If they ask where something is and a heading names it, point at that heading. Otherwise, if one element is where they would go to do or see what they asked about, give its number and its exact label copied from the list, and mention it in your answer. Lean toward pointing. Only if nothing on the page relates to the question, give element_id 0 and an empty label.`;
}

export interface ParsedAnswer {
  answer: string;
  elementId: number;
  label: string;
}

export function parseAnswerReply(raw: string): ParsedAnswer {
  try {
    const v = JSON.parse(raw) as { answer?: unknown; element_id?: unknown; label?: unknown };
    const answer = typeof v.answer === 'string' ? v.answer.trim() : '';
    if (answer) {
      return {
        answer,
        elementId: typeof v.element_id === 'number' ? v.element_id : 0,
        label: typeof v.label === 'string' ? v.label : '',
      };
    }
  } catch {
    /* not JSON, use the raw text */
  }
  return { answer: raw.trim(), elementId: 0, label: '' };
}

export function pointTarget(reply: ParsedAnswer, elements: PageElement[]): PageElement | null {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  if (reply.label) {
    const byLabel = elements.find((e) => norm(e.label) === norm(reply.label));
    if (byLabel) return byLabel;
  }
  if (reply.elementId > 0 && reply.label) {
    const byId = elements.find((e) => e.id === reply.elementId);
    if (byId && norm(byId.label).includes(norm(reply.label).slice(0, 12))) return byId;
  }
  return null;
}
