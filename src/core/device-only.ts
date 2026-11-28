import { GUIDE_SCHEMA } from './prompts';
import { FINISHED_SCHEMA } from './finished';
import type { GuideModels } from './guide';

interface PromptSession {
  prompt: (text: string, opts: object) => Promise<string>;
  destroy: () => void;
}
declare const LanguageModel: { create: (o: object) => Promise<PromptSession> };

const OPTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };

async function ask(prompt: string, schema: object) {
  const s = await LanguageModel.create(OPTS);
  try {
    return { text: await s.prompt(prompt, { responseConstraint: schema }), source: 'on_device' as const };
  } finally {
    s.destroy();
  }
}

export const deviceOnlyModels: GuideModels = {
  local: (prompt) => ask(prompt, GUIDE_SCHEMA),
  localFinished: (prompt) => ask(prompt, FINISHED_SCHEMA),
  cloud: async () => {
    throw new Error('Cloud check needs the Firebase config.');
  },
};
