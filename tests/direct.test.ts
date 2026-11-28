import { describe, expect, it } from 'vitest';
import { directSay, directTarget } from '../src/core/direct';
import type { PageElement } from '../src/core/types';

const els: PageElement[] = [
  { id: 3, role: 'menu', label: 'Vehicle Registration' },
  { id: 9, role: 'link', label: 'Renew Registration' },
  { id: 20, role: 'link', label: 'Vehicle Registration' },
  { id: 4, role: 'menu', label: 'Make a Payment' },
];

describe('direct name match', () => {
  it('points a bare name at the top menu, not a page link', () => {
    expect(directTarget('vehicle registration', els)?.id).toBe(3);
  });
  it('handles where is, show me and punctuation', () => {
    expect(directTarget('Where is Make a Payment?', els)?.id).toBe(4);
    expect(directTarget('show me the vehicle registration menu', els)?.id).toBe(3);
  });
  it('leaves tasks and questions to the models', () => {
    expect(directTarget('renew my car registration', els)).toBeNull();
    expect(directTarget('what is a payment', els)).toBeNull();
  });
  it('says what a menu does', () => {
    expect(directSay(els[0])).toBe('Here is Vehicle Registration. Click it to open its menu.');
  });
});
