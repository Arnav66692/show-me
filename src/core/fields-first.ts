import type { PageElement } from './types';

const SUBMITS = new Set(['button', 'input:submit', 'input:button', 'input:image']);
const isChoice = (e: PageElement) => e.role === 'input:radio' || e.role === 'input:checkbox';
const isTextField = (e: PageElement) => e.state === 'empty' || e.state === 'filled';

export interface Redirect {
  element: PageElement;
  say: string;
}

function firstMissing(inForm: PageElement[]): Redirect | null {
  const empty = inForm.find((e) => e.state === 'empty');
  if (empty) return { element: empty, say: `Type in this box: ${empty.label}.` };
  const radios = inForm.filter((e) => e.role === 'input:radio');
  if (radios.length && !radios.some((e) => e.state === 'chosen')) {
    return { element: radios[0], say: `Choose the answer that is true for you, like "${radios[0].label}".` };
  }
  return null;
}

export function fieldsFirst(pick: PageElement, elements: PageElement[]): Redirect | null {
  if (!pick.form) return null;
  const inForm = elements.filter((e) => e.form === pick.form);

  if (SUBMITS.has(pick.role)) return firstMissing(inForm);

  if (isTextField(pick) && !isChoice(pick)) {
    const earlier = inForm.find((e) => e.state === 'empty' && e.id < pick.id);
    if (earlier) return { element: earlier, say: `Type in this box: ${earlier.label}.` };
    if (pick.state === 'filled') {
      const missing = firstMissing(inForm);
      if (missing) return missing;
      const submit = inForm.find((e) => SUBMITS.has(e.role));
      if (submit) return { element: submit, say: `Now click "${submit.label}".` };
    }
  }
  return null;
}
