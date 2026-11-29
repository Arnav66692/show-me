import { describe, expect, it } from 'vitest';
import { directSay, directTarget } from '../src/core/direct';
import { clickableOnly } from '../src/core/types';

const page = [
  { id: 3, role: 'link', label: 'Vehicle Registration' },
  { id: 12, role: 'heading', label: 'Vehicles' },
  { id: 13, role: 'link', label: 'Registration services' },
];

describe('section headings', () => {
  it('answers "where are vehicles" with the Vehicles section, not a related link', () => {
    const hit = directTarget('where are vehicles', page);
    expect(hit?.label).toBe('Vehicles');
    expect(directSay(hit!)).toBe('Here is the Vehicles section.');
  });
  it('prefers a link over a heading with the same name', () => {
    const both = [{ id: 1, role: 'heading', label: 'Pricing' }, { id: 2, role: 'link', label: 'Pricing' }];
    expect(directTarget('pricing', both)?.id).toBe(2);
  });
  it('keeps headings out of the guided steps', () => {
    const snap = clickableOnly({ title: 't', url: 'u', elements: page });
    expect(snap.elements.map((e) => e.role)).not.toContain('heading');
  });
});

describe('filler words', () => {
  it('treats "the online services part" as the Online Services section', () => {
    const els = [{ id: 1, role: 'link', label: 'See all online services' }, { id: 2, role: 'heading', label: 'Online Services' }];
    expect(directTarget('show me the online services part', els)?.id).toBe(2);
  });
});

import { withinTime } from '../src/core/session';
describe('step time limit', () => {
  it('turns a stalled model call into a clear error', async () => {
    await expect(withinTime(new Promise(() => undefined), 20)).rejects.toThrow('taking too long');
  });
  it('passes a fast answer through', async () => {
    await expect(withinTime(Promise.resolve(7), 20)).resolves.toBe(7);
  });
});
