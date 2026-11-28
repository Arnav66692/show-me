interface LM {
  availability: (o: object) => Promise<string>;
  create: (o: object) => Promise<{ destroy: () => void }>;
}

const OPTS = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };

export async function warmUpDeviceModel(): Promise<void> {
  const lm = (globalThis as { LanguageModel?: LM }).LanguageModel;
  if (!lm || (await lm.availability(OPTS)) !== 'available') return;
  const s = await lm.create(OPTS);
  s.destroy();
}
