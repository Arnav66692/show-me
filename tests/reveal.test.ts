import { describe, expect, it } from 'vitest';
import { oneSentence } from '../src/core/decide';
import { directTarget } from '../src/core/direct';
import { formatElements } from '../src/core/prompts';

describe('oneSentence', () => {
  it('keeps only the first sentence of a rambling reply', () => {
    expect(oneSentence("Since there is no link visible, try search. Wait, let's look again. Actually pick 1.")).toBe('Since there is no link visible, try search.');
  });
  it('caps a long sentence without cutting a word', () => {
    const out = oneSentence(`Click ${'very '.repeat(60)}carefully`);
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out.endsWith('.')).toBe(true);
  });
  it('leaves a short sentence alone', () => {
    expect(oneSentence('Click Pay.')).toBe('Click Pay.');
  });
});

describe('hidden menu items', () => {
  const els = [
    { id: 1, role: 'menu', label: 'Main menu' },
    { id: 2, role: 'link', label: 'Random article', inside: 1 },
    { id: 3, role: 'link', label: 'Donate' },
  ];
  it('lists the menu an item sits in', () => {
    expect(formatElements(els)).toContain('2 link "Random article" (inside menu 1)');
  });
  it('matches a name that is inside a menu', () => {
    expect(directTarget('random article', els)?.id).toBe(2);
  });
  it('prefers a visible copy over a hidden one', () => {
    const dup = [{ id: 1, role: 'link', label: 'Sign up', inside: 9 }, { id: 2, role: 'link', label: 'Sign up' }];
    expect(directTarget('sign up', dup)?.id).toBe(2);
  });
});
