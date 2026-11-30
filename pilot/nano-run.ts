import { GUIDE_SCHEMA } from '../src/core/prompts';
import { parseAnswer, resolveAnswer } from '../src/core/decide';
import type { PageElement } from '../src/core/types';

declare const LanguageModel: { create: (o: object) => Promise<{ prompt: (p: string, o: object) => Promise<string>; destroy: () => void }> };
interface Snap { site: string; say: string; expect: string; prompt: string; elements: PageElement[]; direct: string | null }

async function run(): Promise<object[]> {
  const snaps: Snap[] = await (await fetch('nano-snaps.json')).json();
  const out = [];
  for (const s of snaps) {
    const session = await LanguageModel.create({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] });
    const t0 = performance.now();
    const raw = await session.prompt(s.prompt, { responseConstraint: GUIDE_SCHEMA }).catch((e: Error) => `ERR ${e.message}`);
    const ms = Math.round(performance.now() - t0);
    session.destroy();
    const a = parseAnswer(raw);
    const r = a ? resolveAnswer(a, s.elements) : null;
    const el = r && 'element' in r ? r.element : undefined;
    const want = new RegExp(s.expect, 'i');
    out.push({ site: s.site, say: s.say, n: s.elements.length, nanoLabel: el?.label ?? null, nanoRight: !!el && want.test(el.label), keptOnDevice: r?.kind === 'ok', reason: r?.kind === 'escalate' ? r.reason : null, sure: a?.sure ?? null, direct: s.direct, ms });
  }
  return out;
}
(window as unknown as { __run: typeof run }).__run = run;
