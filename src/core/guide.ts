import { parseAnswer, resolveAnswer, DEFAULT_SURE_THRESHOLD } from './decide';
import { guidePrompt } from './prompts';
import { redact } from './redact';
import { fieldsFirst } from './fields-first';
import { finishedPrompt, mayBeFinished, parseFinished } from './finished';
import type { EscalationReason, PageSnapshot, Source, Step } from './types';

export interface ModelReply {
  text: string;
  source: Source;
}

export interface GuideModels {
  local: (prompt: string) => Promise<ModelReply>;
  cloud: (prompt: string) => Promise<ModelReply>;
  localFinished?: (prompt: string) => Promise<ModelReply>;
}

export interface GuideRequest {
  goal: string;
  page: PageSnapshot;
  planStep?: string;
  exclude?: number[];
  forceCloud?: EscalationReason;
  sureThreshold?: number;
}

export class GuideError extends Error {}

export function redactPage(page: PageSnapshot): PageSnapshot {
  return {
    title: redact(page.title),
    url: page.url,
    heading: page.heading && redact(page.heading),
    text: page.text && redact(page.text),
    elements: page.elements.map((e) => ({ ...e, label: redact(e.label) })),
  };
}

async function askCloud(models: GuideModels, req: GuideRequest, reason: EscalationReason, t0: number): Promise<Step> {
  const safe = redactPage(req.page);
  const reply = await models.cloud(guidePrompt(req.goal, safe, req.planStep, req.exclude));
  const answer = parseAnswer(reply.text);
  if (!answer) throw new GuideError('The cloud model returned an answer I could not read.');
  const res = resolveAnswer(answer, req.page.elements, 0);
  const element = res.kind === 'ok' ? res.element : res.element;
  if (!element) throw new GuideError('Neither model found a matching button on this page.');
  return { element, say: answer.say, source: reply.source, escalation: reason, ms: Math.round(performance.now() - t0) };
}

async function checkFinished(models: GuideModels, req: GuideRequest): Promise<Step | null> {
  if (!models.localFinished || req.forceCloud || !mayBeFinished(req.page)) return null;
  const t0 = performance.now();
  const reply = await models.localFinished(finishedPrompt(req.goal, redactPage(req.page)));
  const v = parseFinished(reply.text);
  if (!v?.finished) return null;
  return { finished: true, element: req.page.elements[0], say: v.say, source: reply.source, ms: Math.round(performance.now() - t0) };
}

export async function nextStep(models: GuideModels, req: GuideRequest): Promise<Step> {
  const done = await checkFinished(models, req);
  if (done) return done;
  const step = await pickStep(models, req);
  if (step.finished) return step;
  const fix = fieldsFirst(step.element, req.page.elements);
  return fix ? { ...step, element: fix.element, say: fix.say } : step;
}

async function pickStep(models: GuideModels, req: GuideRequest): Promise<Step> {
  const t0 = performance.now();
  if (req.forceCloud) return askCloud(models, req, req.forceCloud, t0);

  const reply = await models.local(guidePrompt(req.goal, redactPage(req.page), req.planStep, req.exclude));
  const answer = parseAnswer(reply.text);
  if (reply.source === 'in_cloud') {
    const res = answer ? resolveAnswer(answer, req.page.elements, 0) : null;
    const element = res && (res.kind === 'ok' ? res.element : res.element);
    if (answer && element) {
      return { element, say: answer.say, source: 'in_cloud', escalation: 'no_device_model', ms: Math.round(performance.now() - t0) };
    }
    return askCloud(models, req, 'no_device_model', t0);
  }
  if (!answer) return askCloud(models, req, 'not_found', t0);
  if (answer.finished) {
    return { finished: true, element: req.page.elements[0], say: answer.say, source: 'on_device', ms: Math.round(performance.now() - t0) };
  }

  const res = resolveAnswer(answer, req.page.elements, req.sureThreshold ?? DEFAULT_SURE_THRESHOLD);
  if (res.kind === 'ok') {
    return { element: res.element, say: answer.say, source: 'on_device', ms: Math.round(performance.now() - t0) };
  }
  return askCloud(models, req, res.reason, t0);
}

export type CheckResult =
  | { kind: 'agree' }
  | { kind: 'finished'; say: string }
  | { kind: 'reroute'; step: Step };

export async function cloudCheck(models: GuideModels, req: GuideRequest, first: Step): Promise<CheckResult> {
  const t0 = performance.now();
  const reply = await models.cloud(guidePrompt(req.goal, redactPage(req.page), req.planStep, req.exclude));
  const answer = parseAnswer(reply.text);
  if (!answer) return { kind: 'agree' };
  if (answer.finished) return { kind: 'finished', say: answer.say };
  const res = resolveAnswer(answer, req.page.elements, 0);
  const picked = res.kind === 'ok' ? res.element : res.element;
  if (!picked) return { kind: 'agree' };
  const fix = fieldsFirst(picked, req.page.elements);
  const element = fix ? fix.element : picked;
  if (element.id === first.element.id) return { kind: 'agree' };
  return {
    kind: 'reroute',
    step: { element, say: fix ? fix.say : answer.say, source: reply.source, escalation: 'cloud_disagreed', ms: Math.round(performance.now() - t0) },
  };
}
