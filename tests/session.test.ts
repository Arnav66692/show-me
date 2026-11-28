import { describe, expect, it } from 'vitest';
import { GuideSession, type LogEvent, type PageAdapter } from '../src/core/session';
import type { GuideModels } from '../src/core/guide';
import type { PageSnapshot } from '../src/core/types';

const snap: PageSnapshot = { title: 't', url: 'u', elements: [{ id: 1, role: 'link', label: 'Renew' }, { id: 2, role: 'link', label: 'Fees' }] };
const ans = (id: number, label: string) => JSON.stringify({ element_id: id, label, say: `Click ${label}.`, sure: 5 });

function harness(cloudLabel: [number, string], cloudDelay = 0) {
  const pointed: number[] = [];
  const events: LogEvent[] = [];
  const page: PageAdapter = { snapshot: async () => snap, point: async (id) => { pointed.push(id); }, clear: async () => undefined };
  const models: GuideModels = {
    local: async () => ({ text: ans(2, 'Fees'), source: 'on_device' }),
    cloud: async () => { await new Promise((r) => setTimeout(r, cloudDelay)); return { text: ans(...cloudLabel), source: 'in_cloud' }; },
  };
  const s = new GuideSession('renew', page, models, { status: () => undefined, log: (e) => events.push(e) });
  return { s, pointed, events };
}

const flush = () => new Promise((r) => setTimeout(r, 20));

describe('GuideSession', () => {
  it('points at the laptop pick first, then reroutes when the cloud disagrees', async () => {
    const { s, pointed, events } = harness([1, 'Renew']);
    await s.guide();
    await flush();
    expect(pointed).toEqual([2, 1]);
    expect(events.map((e) => e.kind)).toEqual(['step', 'replaced']);
  });
  it('marks the step agreed when the cloud picks the same button', async () => {
    const { s, pointed, events } = harness([2, 'Fees']);
    await s.guide();
    await flush();
    expect(pointed).toEqual([2]);
    expect(events.map((e) => e.kind)).toEqual(['step', 'agreed']);
  });
  it('ignores a late cloud answer after the person already moved on', async () => {
    const { s, pointed } = harness([1, 'Renew'], 30);
    await s.guide();
    s.advance(1000);
    await new Promise((r) => setTimeout(r, 60));
    expect(pointed).toEqual([2]);
    await s.stop();
  });
});

describe('finished pages', () => {
  it('stops and reports when the model says the goal is done', async () => {
    const pointed: number[] = [];
    const events: LogEvent[] = [];
    let cleared = false;
    const page: PageAdapter = { snapshot: async () => snap, point: async (id) => { pointed.push(id); }, clear: async () => { cleared = true; } };
    const models: GuideModels = {
      local: async () => ({ text: JSON.stringify({ element_id: 1, label: 'Renew', say: 'Your renewal is complete.', sure: 5, finished: true }), source: 'on_device' }),
      cloud: async () => { throw new Error('no cloud'); },
    };
    const s = new GuideSession('renew', page, models, { status: () => undefined, log: (e) => events.push(e) });
    await s.guide();
    expect(pointed).toEqual([]);
    expect(cleared).toBe(true);
    expect(events).toEqual([{ kind: 'finished', say: 'Your renewal is complete.' }]);
  });
});

describe('family pick', () => {
  it('points at the element the family chose and logs it as family', async () => {
    const pointed: Array<[number, string]> = [];
    const events: LogEvent[] = [];
    const page: PageAdapter = { snapshot: async () => snap, point: async (id, _say, source) => { pointed.push([id, source]); }, clear: async () => undefined };
    const models: GuideModels = { local: async () => { throw new Error('unused'); }, cloud: async () => { throw new Error('unused'); } };
    const s = new GuideSession('renew', page, models, { status: () => undefined, log: (e) => events.push(e) });
    await s.currentPage();
    await s.familyPick(1);
    expect(pointed).toEqual([[1, 'family']]);
    expect(events[0]).toMatchObject({ kind: 'step', step: { source: 'family', say: 'Your family says to press "Renew".' } });
  });
  it('ignores an id that is not on the page', async () => {
    const pointed: number[] = [];
    const page: PageAdapter = { snapshot: async () => snap, point: async (id) => { pointed.push(id); }, clear: async () => undefined };
    const models: GuideModels = { local: async () => { throw new Error('unused'); }, cloud: async () => { throw new Error('unused'); } };
    const s = new GuideSession('renew', page, models, { status: () => undefined, log: () => undefined });
    await s.currentPage();
    await s.familyPick(99);
    expect(pointed).toEqual([]);
  });
});
