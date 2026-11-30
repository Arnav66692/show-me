import { describe, expect, it } from 'vitest';
import { nextStep, type GuideModels } from '../src/core/guide';

const page = {
  title: 'Account for jo.smith@gmail.com',
  url: 'https://example.gov/acct?id=5551234567',
  text: 'Signed in as jo.smith@gmail.com, case 1234 5678 90',
  elements: [{ id: 1, role: 'link', label: 'Renew Registration' }],
};

describe('nothing personal reaches any model prompt', () => {
  it('redacts the page for the on-device pick, which can fall back to the cloud', async () => {
    const prompts: string[] = [];
    const models: GuideModels = {
      local: async (p) => (prompts.push(p), { text: JSON.stringify({ element_id: 1, label: 'Renew Registration', say: 'Click Renew.', sure: 5, finished: false }), source: 'in_cloud' }),
      cloud: async (p) => (prompts.push(p), { text: JSON.stringify({ element_id: 1, label: 'Renew Registration', say: 'Click Renew.', sure: 5, finished: false }), source: 'in_cloud' }),
      localFinished: async (p) => (prompts.push(p), { text: JSON.stringify({ finished: false, say: '' }), source: 'in_cloud' }),
    };
    await nextStep(models, { goal: 'renew', page });
    expect(prompts.length).toBeGreaterThan(0);
    for (const p of prompts) {
      expect(p).not.toContain('jo.smith@gmail.com');
      expect(p).not.toContain('1234 5678 90');
    }
  });
});
