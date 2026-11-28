import { extractElements } from '../src/core/elements';
import { GUIDE_SCHEMA, guidePrompt } from '../src/core/prompts';
import { parseAnswer, resolveAnswer } from '../src/core/decide';

declare const LanguageModel: { create: (o: object) => Promise<{ prompt: (p: string, o: object) => Promise<string>; destroy: () => void }> };

(window as unknown as { __smRun3: unknown }).__smRun3 = async (goal: string) => {
  const { snapshot } = extractElements(document);
  const s = await LanguageModel.create({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] });
  const t0 = performance.now();
  const raw = await s.prompt(guidePrompt(goal, snapshot), { responseConstraint: GUIDE_SCHEMA });
  const ms = Math.round(performance.now() - t0);
  s.destroy();
  const a = parseAnswer(raw);
  if (!a) return { ms, error: 'unparsed', raw: raw.slice(0, 200) };
  const r = resolveAnswer(a, snapshot.elements);
  const el = r.kind === 'ok' ? r.element : r.element;
  return { ms, n: snapshot.elements.length, sure: a.sure, decision: r.kind === 'ok' ? 'device' : `escalate:${r.reason}`, label: el?.label, href: el?.href?.replace(location.origin, '').split('?')[0], say: a.say };
};
