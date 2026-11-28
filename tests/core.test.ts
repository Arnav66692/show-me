import { describe, expect, it } from 'vitest';
import { parseAnswer, resolveAnswer } from '../src/core/decide';
import { redact } from '../src/core/redact';
import { parsePlan, guidePrompt } from '../src/core/prompts';
import { nextStep, type GuideModels } from '../src/core/guide';
import type { PageSnapshot } from '../src/core/types';

const page: PageSnapshot = {
  title: 'DMV',
  url: 'https://example.test/',
  elements: [
    { id: 1, role: 'link', label: 'Renew Registration' },
    { id: 2, role: 'link', label: 'Driver License' },
    { id: 3, role: 'input:text', label: 'Search' },
  ],
};

const reply = (o: object, source: 'on_device' | 'in_cloud' = 'on_device') => async () => ({ text: JSON.stringify(o), source });

describe('resolveAnswer', () => {
  it('accepts a sure answer whose label matches', () => {
    expect(resolveAnswer({ element_id: 1, label: 'Renew Registration', say: 'x', sure: 5, finished: false }, page.elements)).toEqual({ kind: 'ok', element: page.elements[0] });
  });
  it('matches labels ignoring case and spacing', () => {
    expect(resolveAnswer({ element_id: 9, label: ' renew  registration', say: 'x', sure: 5, finished: false }, page.elements).kind).toBe('ok');
  });
  it('escalates when id and label point at different elements', () => {
    expect(resolveAnswer({ element_id: 2, label: 'Renew Registration', say: 'x', sure: 5, finished: false }, page.elements)).toMatchObject({ kind: 'escalate', reason: 'label_mismatch' });
  });
  it('escalates when the label is invented', () => {
    expect(resolveAnswer({ element_id: 2, label: 'Renew now', say: 'x', sure: 5, finished: false }, page.elements)).toMatchObject({ kind: 'escalate', reason: 'label_mismatch' });
  });
  it('escalates when nothing matches', () => {
    expect(resolveAnswer({ element_id: 40, label: 'Nope', say: 'x', sure: 5, finished: false }, page.elements)).toMatchObject({ kind: 'escalate', reason: 'not_found' });
  });
  it('escalates when the model is unsure', () => {
    expect(resolveAnswer({ element_id: 1, label: 'Renew Registration', say: 'x', sure: 3, finished: false }, page.elements)).toMatchObject({ kind: 'escalate', reason: 'unsure' });
  });
});

describe('parseAnswer', () => {
  it('rejects broken JSON and missing fields', () => {
    expect(parseAnswer('{')).toBeNull();
    expect(parseAnswer('{"label":"a"}')).toBeNull();
  });
  it('treats a missing sure as 0', () => {
    expect(parseAnswer('{"element_id":1,"label":"a","say":"b"}')?.sure).toBe(0);
  });
});

describe('redact', () => {
  it('removes emails and long numbers', () => {
    expect(redact('Signed in as jo.smith@gmail.com, case 1234 5678 90')).toBe('Signed in as [email], case [number]');
    expect(redact('Call (619) 555-1234')).toBe('Call [number]');
  });
  it('keeps short numbers like years and steps', () => {
    expect(redact('Step 2 of 5, 2026 forms')).toBe('Step 2 of 5, 2026 forms');
  });
});

describe('parsePlan', () => {
  it('strips numbering and blank lines', () => {
    expect(parsePlan('1. Click Renew\n\n2) Enter plate\n- Pay')).toEqual(['Click Renew', 'Enter plate', 'Pay']);
  });
});

describe('guidePrompt', () => {
  it('lists excluded elements', () => {
    expect(guidePrompt('renew', page, undefined, [2])).toContain('do not pick them: 2');
  });
});

describe('nextStep', () => {
  it('stays on device when the local answer is sure', async () => {
    const models: GuideModels = { local: reply({ element_id: 1, label: 'Renew Registration', say: 'Click Renew.', sure: 5 }), cloud: async () => { throw new Error('should not call cloud'); } };
    const step = await nextStep(models, { goal: 'renew', page });
    expect(step).toMatchObject({ source: 'on_device', element: { id: 1 } });
    expect(step.escalation).toBeUndefined();
  });
  it('asks the cloud when the local answer is unsure', async () => {
    const models: GuideModels = { local: reply({ element_id: 2, label: 'Driver License', say: 'x', sure: 2 }), cloud: reply({ element_id: 1, label: 'Renew Registration', say: 'Click Renew.', sure: 5 }, 'in_cloud') };
    const step = await nextStep(models, { goal: 'renew', page });
    expect(step).toMatchObject({ source: 'in_cloud', escalation: 'unsure', element: { id: 1 } });
  });
  it('sends redacted labels to the cloud', async () => {
    let sent = '';
    const p: PageSnapshot = { ...page, elements: [...page.elements, { id: 4, role: 'link', label: 'jo@x.com' }] };
    const models: GuideModels = { local: reply({ element_id: 9, label: 'zzz', say: 'x', sure: 5 }), cloud: async (prompt) => { sent = prompt; return { text: JSON.stringify({ element_id: 1, label: 'Renew Registration', say: 'ok', sure: 5 }), source: 'in_cloud' }; } };
    await nextStep(models, { goal: 'renew', page: p });
    expect(sent).toContain('[email]');
    expect(sent).not.toContain('jo@x.com');
  });
  it('goes straight to the cloud when the person rejects a step', async () => {
    const models: GuideModels = { local: async () => { throw new Error('no local'); }, cloud: reply({ element_id: 2, label: 'Driver License', say: 'ok', sure: 5 }, 'in_cloud') };
    const step = await nextStep(models, { goal: 'renew', page, forceCloud: 'user_rejected', exclude: [1] });
    expect(step.escalation).toBe('user_rejected');
  });
  it('labels SDK cloud fallback as no device model', async () => {
    const models: GuideModels = { local: reply({ element_id: 1, label: 'Renew Registration', say: 'ok', sure: 2 }, 'in_cloud'), cloud: async () => { throw new Error('no'); } };
    const step = await nextStep(models, { goal: 'renew', page });
    expect(step).toMatchObject({ source: 'in_cloud', escalation: 'no_device_model' });
  });
  it('throws a readable error when neither model finds a match', async () => {
    const models: GuideModels = { local: reply({ element_id: 99, label: 'x', say: 'x', sure: 5 }), cloud: reply({ element_id: 98, label: 'y', say: 'y', sure: 5 }, 'in_cloud') };
    await expect(nextStep(models, { goal: 'renew', page })).rejects.toThrow('Neither model');
  });
});

import { cloudCheck } from '../src/core/guide';

describe('cloudCheck', () => {
  const first = { element: page.elements[1], say: 'x', source: 'on_device' as const, ms: 1 };
  it('agrees when the cloud picks the same element', async () => {
    const models: GuideModels = { local: async () => { throw new Error('no'); }, cloud: reply({ element_id: 2, label: 'Driver License', say: 'y', sure: 5 }, 'in_cloud') };
    expect(await cloudCheck(models, { goal: 'g', page }, first)).toEqual({ kind: 'agree' });
  });
  it('reroutes when the cloud picks a different element', async () => {
    const models: GuideModels = { local: async () => { throw new Error('no'); }, cloud: reply({ element_id: 1, label: 'Renew Registration', say: 'Click Renew.', sure: 5 }, 'in_cloud') };
    const r = await cloudCheck(models, { goal: 'g', page }, first);
    expect(r).toMatchObject({ kind: 'reroute', step: { element: { id: 1 }, source: 'in_cloud', escalation: 'cloud_disagreed' } });
  });
  it('keeps the first pick when the cloud answer cannot be read', async () => {
    const models: GuideModels = { local: async () => { throw new Error('no'); }, cloud: async () => ({ text: 'oops', source: 'in_cloud' }) };
    expect(await cloudCheck(models, { goal: 'g', page }, first)).toEqual({ kind: 'agree' });
  });
});

describe('page text', () => {
  it('puts heading and text in the prompt and redacts them for the cloud', async () => {
    let sent = '';
    const p: PageSnapshot = { ...page, heading: 'You are all set', text: 'Receipt sent to jo@x.com' };
    expect(guidePrompt('renew', p)).toContain('Main heading: You are all set');
    const models: GuideModels = { local: async () => ({ text: 'bad', source: 'on_device' }), cloud: async (prompt) => { sent = prompt; return { text: JSON.stringify({ element_id: 1, label: 'Renew Registration', say: 'ok', sure: 5, finished: false }), source: 'in_cloud' }; } };
    await nextStep(models, { goal: 'renew', page: p });
    expect(sent).toContain('Receipt sent to [email]');
  });
  it('lets the cloud check end the task', async () => {
    const first = { element: page.elements[0], say: 'x', source: 'on_device' as const, ms: 1 };
    const models: GuideModels = { local: async () => { throw new Error('no'); }, cloud: reply({ element_id: 1, label: 'Renew Registration', say: 'Your renewal is done.', sure: 5, finished: true }, 'in_cloud') };
    expect(await cloudCheck(models, { goal: 'g', page }, first)).toEqual({ kind: 'finished', say: 'Your renewal is done.' });
  });
});

import { mayBeFinished } from '../src/core/finished';

describe('finished check', () => {
  const done: PageSnapshot = { ...page, heading: 'You are all set', text: 'Your practice renewal is complete.' };
  it('only runs on pages with finishing words', () => {
    expect(mayBeFinished(done)).toBe(true);
    expect(mayBeFinished({ ...page, heading: 'Vehicle Registration', text: 'Renew every year.' })).toBe(false);
  });
  it('ends the task when the laptop says the goal is done', async () => {
    const models: GuideModels = { local: async () => { throw new Error('should not pick'); }, cloud: async () => { throw new Error('no'); }, localFinished: async () => ({ text: JSON.stringify({ finished: true, say: 'Your renewal is complete.' }), source: 'on_device' }) };
    expect(await nextStep(models, { goal: 'renew', page: done })).toMatchObject({ finished: true, say: 'Your renewal is complete.' });
  });
  it('keeps guiding when the laptop says not done', async () => {
    const models: GuideModels = { local: reply({ element_id: 1, label: 'Renew Registration', say: 'Click Renew.', sure: 5, finished: false }), cloud: async () => { throw new Error('no'); }, localFinished: async () => ({ text: JSON.stringify({ finished: false, say: 'Not yet.' }), source: 'on_device' }) };
    expect((await nextStep(models, { goal: 'renew', page: done })).finished).toBeUndefined();
  });
});

import { parseAnswerReply, pointTarget, answerPrompt } from '../src/core/prompts';

describe('answers that point', () => {
  const els: PageSnapshot['elements'] = [
    { id: 1, role: 'link', label: 'Vehicle Registration' },
    { id: 2, role: 'link', label: 'Make a Payment' },
  ];
  it('lists the page elements in the answer prompt', () => {
    expect(answerPrompt('what is a payment', { ...page, elements: els })).toContain('2 link "Make a Payment"');
  });
  it('points at the element the answer names', () => {
    const r = parseAnswerReply(JSON.stringify({ answer: 'A payment is money you owe. Use Make a Payment.', element_id: 2, label: 'Make a Payment' }));
    expect(pointTarget(r, els)?.id).toBe(2);
  });
  it('matches the label even when the id is off by one', () => {
    expect(pointTarget({ answer: 'x', elementId: 1, label: 'make a payment' }, els)?.id).toBe(2);
  });
  it('does not point for general knowledge', () => {
    expect(pointTarget({ answer: 'x', elementId: 0, label: '' }, els)).toBeNull();
  });
  it('refuses an id whose label does not match', () => {
    expect(pointTarget({ answer: 'x', elementId: 1, label: 'Pay online' }, els)).toBeNull();
  });
  it('falls back to raw text when the reply is not JSON', () => {
    expect(parseAnswerReply('A payment is money.')).toEqual({ answer: 'A payment is money.', elementId: 0, label: '' });
  });
});

import { looksLikeMenuToggle } from '../src/core/elements';

describe('menu toggles', () => {
  const none = { ariaExpanded: null, ariaHaspopup: null, ariaControls: null, role: null };
  it('keeps a hash link that opens a menu, like the DMV Make a Payment button', () => {
    expect(looksLikeMenuToggle({ ...none, ariaExpanded: 'false' })).toBe(true);
    expect(looksLikeMenuToggle({ ...none, ariaHaspopup: 'true' })).toBe(true);
    expect(looksLikeMenuToggle({ ...none, role: 'button' })).toBe(true);
  });
  it('still drops a plain jump-to-section link', () => {
    expect(looksLikeMenuToggle(none)).toBe(false);
    expect(looksLikeMenuToggle({ ...none, ariaHaspopup: 'false' })).toBe(false);
  });
});

import { clippedAway } from '../src/core/elements';

describe('hidden menu items', () => {
  it('treats an item outside its collapsed dropdown as hidden', () => {
    const item = { left: 100, top: 140, right: 260, bottom: 170 };
    const collapsed = { left: 100, top: 120, right: 400, bottom: 120 };
    expect(clippedAway(item, [collapsed])).toBe(true);
  });
  it('keeps an item inside its open container', () => {
    const item = { left: 100, top: 140, right: 260, bottom: 170 };
    expect(clippedAway(item, [{ left: 0, top: 100, right: 900, bottom: 400 }])).toBe(false);
  });
});
