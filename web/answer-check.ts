import { answerQuestion } from '../src/core/ai';
import { answerPrompt, pointTarget } from '../src/core/prompts';
import type { PageSnapshot } from '../src/core/types';

async function main() {
  const tasks = (await (await fetch('snapshots.json')).json()) as { task: number; snapshot: PageSnapshot }[];
  const dmv = tasks[0].snapshot;
  const out: unknown[] = [];
  for (let i = 0; i < 3; i++) {
    const r = await answerQuestion(answerPrompt('what is a payment', dmv));
    const t = pointTarget(r, dmv.elements);
    out.push({ id: r.elementId, label: r.label, source: r.source, matched: t ? `${t.id} ${t.label}` : null, answer: r.answer.slice(0, 90) });
  }
  (document.getElementById('out') as HTMLElement).textContent = JSON.stringify(out, null, 1);
}
void main();
