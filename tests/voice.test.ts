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
    expect(isQuestion('wat is a payment')).toBe(true);
    expect(isQuestion('Is my registration late?')).toBe(true);
    expect(isQuestion('how do I pay a ticket?')).toBe(false);
  });
});

import { checkRecording } from '../src/core/voice';

describe('recording check', () => {
  it('rejects a near-empty or very short recording before it reaches the model', () => {
    expect(checkRecording(110, 2000, 0.5)).toBe('too_short');
    expect(checkRecording(900, 1200, 0.001)).toBe('silent');
    expect(checkRecording(40000, 120, 0.5)).toBe('too_short');
  });
  it('flags a silent microphone', () => {
    expect(checkRecording(40000, 2000, 0.001)).toBe('silent');
  });
  it('does not call a recording silent when the level meter never ran', () => {
    expect(checkRecording(40000, 2000, null)).toBeNull();
  });
  it('passes a normal spoken recording', () => {
    expect(checkRecording(37004, 2280, 0.4)).toBeNull();
  });
});
