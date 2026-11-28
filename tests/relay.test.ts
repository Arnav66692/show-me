import { describe, expect, it } from 'vitest';
import { buildRelayPayload, familyLink, relayIdFromHash, MAX_RELAY_ELEMENTS } from '../src/core/relay-doc';
import type { PageSnapshot } from '../src/core/types';

const page: PageSnapshot = {
  title: 'Account for jo@x.com',
  url: 'https://www.example.gov/renew?session=abc123&ssn=123456789',
  elements: [{ id: 1, role: 'link', label: 'Renew', href: 'https://www.example.gov/renew?token=zzz', state: undefined }, { id: 2, role: 'input:text', label: 'Case 123 456 789', state: 'filled' }],
};

describe('relay payload', () => {
  it('keeps only the origin, redacted labels and no hrefs or field values', () => {
    const p = buildRelayPayload('renew for jo@x.com', page);
    expect(p.origin).toBe('https://www.example.gov');
    expect(p.title).toBe('Account for [email]');
    expect(p.goal).toBe('renew for [email]');
    expect(p.elements).toEqual([{ id: 1, role: 'link', label: 'Renew' }, { id: 2, role: 'input:text', label: 'Case [number]' }]);
    expect(JSON.stringify(p)).not.toMatch(/token|session|123456789|jo@x/);
  });
  it('caps the element count', () => {
    const many: PageSnapshot = { ...page, elements: Array.from({ length: 200 }, (_, i) => ({ id: i + 1, role: 'link', label: `L${i}` })) };
    expect(buildRelayPayload('g', many).elements).toHaveLength(MAX_RELAY_ELEMENTS);
  });
});

describe('relay links', () => {
  it('round trips a Firestore auto id and rejects anything else', () => {
    const id = 'AbCdEfGhIjKlMnOpQrSt';
    const link = familyLink('https://show-me-hybrid.web.app/family.html', id);
    expect(relayIdFromHash(new URL(link).hash)).toBe(id);
    expect(relayIdFromHash('#../../etc')).toBeNull();
    expect(relayIdFromHash('#short')).toBeNull();
  });
});
