import { extractElements } from '../src/core/elements';
import { guidePrompt } from '../src/core/prompts';
import { redactPage } from '../src/core/guide';
import { directTarget } from '../src/core/direct';
import { clickableOnly } from '../src/core/types';

(window as unknown as { __snap: (goal: string) => object }).__snap = (goal) => {
  const page = clickableOnly(extractElements(document).snapshot);
  return {
    prompt: guidePrompt(goal, redactPage(page)),
    elements: page.elements.map((e) => ({ id: e.id, label: e.label })),
    direct: directTarget(goal, page.elements)?.label ?? null,
  };
};
