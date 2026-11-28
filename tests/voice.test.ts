import { describe, expect, it } from 'vitest';
import { cleanTranscript, isQuestion } from '../src/core/voice';

describe('voice helpers', () => {
  it('cleans quotes and spacing from a transcript', () => {
    expect(cleanTranscript('  "Renew my   car registration."  ')).toBe('Renew my car registration.');
  });
  it('tells questions from tasks', () => {
    expect(isQuestion('what is a vehicle registration')).toBe(true);
    expect(isQuestion('Why do I need a smog check?')).toBe(true);
    expect(isQuestion('how do I renew my registration')).toBe(false);
    expect(isQuestion('renew my car registration')).toBe(false);
    expect(isQuestion('show me where to pay')).toBe(false);
  });
});
