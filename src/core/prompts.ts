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
  return elements.map((e) => `${e.id} ${e.role} "${e.label}"${e.state ? ` (${e.state})` : ''}`).join('\n');
}

export function guidePrompt(goal: string, page: PageSnapshot, planStep?: string, exclude: number[] = []): string {
  const plan = planStep ? `Official steps for this task, found online: ${planStep}\n` : '';
  const skip = exclude.length ? `The person said these are wrong, do not pick them: ${exclude.join(', ')}\n` : '';
  return `You guide a person who is not good with websites. Their goal: ${goal}
${plan}Page title: ${page.title}
${page.heading ? `Main heading: ${page.heading}\n` : ''}${page.text ? `Page text: ${page.text}\n` : ''}Clickable elements on this page:
${formatElements(page.elements)}
${skip}Pick the single element they should click or fill next to move toward the goal. Prefer the element whose words most directly match the goal. Fill empty fields before pressing a button that continues. Return its number, its exact label copied from the list, one short plain sentence telling them what to click and what it will do, and how sure you are from 1 (guessing) to 5 (certain). If the page says the goal is already done, set finished to true and say so in one sentence. No jargon.`;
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
  properties: { answer: { type: 'string' } },
  required: ['answer'],
} as const;

export function answerPrompt(question: string, page: PageSnapshot): string {
  return `A person who is not good with websites asks: ${question}
They are on a page titled "${page.title}".
${page.heading ? `Main heading: ${page.heading}\n` : ''}Page text: ${page.text ?? ''}
Answer in one or two short plain sentences, as if talking to them out loud. Use the page text when it helps. No jargon.`;
}
