import { guideModels } from '../src/core/ai';
import { deviceOnlyModels } from '../src/core/device-only';
import { guidePrompt } from '../src/core/prompts';
import { parseAnswer, resolveAnswer } from '../src/core/decide';
import { redactPage } from '../src/core/guide';
import type { PageSnapshot } from '../src/core/types';

interface Task { task: number; goal: string; snapshot?: PageSnapshot; error?: string }

const LEAK = /[\w.+-]+@[\w-]+\.[\w.-]+|\b\d[\d -]{5,}\d\b/;

async function pick(fn: (p: string) => Promise<{ text: string; source: string }>, prompt: string, page: PageSnapshot) {
  const t0 = performance.now();
  try {
    const reply = await fn(prompt);
    const ms = Math.round(performance.now() - t0);
    const a = parseAnswer(reply.text);
    if (!a) return { ms, source: reply.source, error: 'unparsed' };
    const r = resolveAnswer(a, page.elements, 0);
    const el = r.kind === 'ok' ? r.element : r.element;
    return { ms, source: reply.source, label: el?.label, href: el?.href?.split('?')[0], finished: a.finished };
  } catch (e) {
    return { ms: Math.round(performance.now() - t0), error: String(e).slice(0, 160) };
  }
}

async function main() {
  const out = document.getElementById('out') as HTMLElement;
  const tasks = (await (await fetch('snapshots.json')).json()) as Task[];
  const results: unknown[] = [];
  for (const t of tasks) {
    if (!t.snapshot) { results.push({ task: t.task, error: t.error ?? 'no snapshot' }); continue; }
    const safe = redactPage(t.snapshot);
    const cloudPrompt = guidePrompt(t.goal, safe);
    const local = await pick(deviceOnlyModels.local, guidePrompt(t.goal, t.snapshot), t.snapshot);
    const cloud = await pick(guideModels.cloud, cloudPrompt, t.snapshot);
    results.push({ task: t.task, n: t.snapshot.elements.length, leak: LEAK.test(cloudPrompt), local, cloud });
    out.textContent = `${results.length}/${tasks.length} done`;
  }
  (window as unknown as { __r: unknown }).__r = results;
  out.textContent = JSON.stringify(results, null, 1);
}

void main();
