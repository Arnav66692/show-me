import { describe, expect, it } from 'vitest';
import { fieldsFirst } from '../src/core/fields-first';
import type { PageElement } from '../src/core/types';

const els: PageElement[] = [
  { id: 1, role: 'link', label: 'Home' },
  { id: 2, role: 'input:text', label: 'License plate number', state: 'filled', form: 1 },
  { id: 3, role: 'input:text', label: 'Last 5 digits of the VIN', state: 'empty', form: 1 },
  { id: 4, role: 'button', label: 'Continue', form: 1 },
  { id: 5, role: 'input:radio', label: 'Yes', state: 'not chosen', form: 2 },
  { id: 6, role: 'input:radio', label: 'No', state: 'not chosen', form: 2 },
  { id: 7, role: 'button', label: 'Continue', form: 2 },
  { id: 8, role: 'button', label: 'Search', form: 3 },
];
const set = (list: PageElement[], id: number, state: PageElement['state']) => list.map((e) => (e.id === id ? { ...e, state } : e));

describe('fieldsFirst', () => {
  it('sends a submit pick to the first empty field in its form', () => {
    expect(fieldsFirst(els[3], els)).toMatchObject({ element: { id: 3 }, say: 'Type in this box: Last 5 digits of the VIN.' });
  });
  it('asks for a radio choice when none is chosen', () => {
    expect(fieldsFirst(els[6], els)?.element.id).toBe(5);
  });
  it('fills fields top to bottom', () => {
    const bothEmpty = set(els, 2, 'empty');
    expect(fieldsFirst(bothEmpty[2], bothEmpty)?.element.id).toBe(2);
  });
  it('moves on from a field that is already filled', () => {
    expect(fieldsFirst(els[1], els)?.element.id).toBe(3);
    const full = set(els, 3, 'filled');
    expect(fieldsFirst(full[2], full)).toMatchObject({ element: { id: 4 }, say: 'Now click "Continue".' });
  });
  it('leaves links, empty first fields and complete forms alone', () => {
    expect(fieldsFirst(els[0], els)).toBeNull();
    expect(fieldsFirst(els[7], els)).toBeNull();
    expect(fieldsFirst(els[2], els)).toBeNull();
    const full = set(els, 3, 'filled');
    expect(fieldsFirst(full[3], full)).toBeNull();
  });
});
