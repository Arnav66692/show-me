import { InPageGuide } from '../src/core/in-page';
import { answerPrompt, ANSWER_SCHEMA, parseAnswerReply, pointTarget } from '../src/core/prompts';
import { deviceOnlyModels } from '../src/core/device-only';
import { nextStep } from '../src/core/guide';

declare const LanguageModel: { create: (o: object) => Promise<{ prompt: (p: string, o: object) => Promise<string>; destroy: () => void }> };

const guide = new InPageGuide(document, { onAdvance: () => undefined, onReject: () => undefined }, { regular: '', bold: '' });
guide.showBuddy();

async function ask(question: string) {
  const snap = guide.snapshot();
  const s = await LanguageModel.create({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] });
  const t0 = performance.now();
  const raw = await s.prompt(answerPrompt(question, snap), { responseConstraint: ANSWER_SCHEMA });
  s.destroy();
  const reply = parseAnswerReply(raw);
  const target = pointTarget(reply, snap.elements);
  await guide.answerAt(target?.id ?? null, reply.answer, 'on_device');
  return { ms: Math.round(performance.now() - t0), n: snap.elements.length, hasPayment: snap.elements.some((e) => /payment/i.test(e.label)), reply: { id: reply.elementId, label: reply.label }, pointedAt: target?.label ?? null, answer: reply.answer };
}

async function task(goal: string) {
  const snap = guide.snapshot();
  const step = await nextStep(deviceOnlyModels, { goal, page: snap });
  await guide.point(step.element.id, step.say, step.source);
  return { pointedAt: step.element.label, say: step.say, ms: step.ms };
}

(window as unknown as { __live: unknown }).__live = { ask, task };
