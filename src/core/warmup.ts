interface LM {
  availability: (o: object) => Promise<string>;
  create: (o: object) => Promise<{ prompt: (text: string) => Promise<string>; destroy: () => void }>;
}

const OPTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };

export async function warmUpDeviceModel(): Promise<number> {
  const lm = (globalThis as { LanguageModel?: LM }).LanguageModel;
  if (!lm || (await lm.availability(OPTS)) !== 'available') return -1;
  const t0 = performance.now();
  const s = await lm.create(OPTS);
  try {
    await s.prompt('Reply with the word ok.');
  } finally {
    s.destroy();
  }
  const audioOpts = { expectedInputs: [{ type: 'audio' }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
  if ((await lm.availability(audioOpts)) === 'available') (await lm.create(audioOpts)).destroy();
  return Math.round(performance.now() - t0);
}
