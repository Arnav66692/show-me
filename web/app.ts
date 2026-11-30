import type { Source } from '../src/core/types';
import { routes, notFound } from './routes';
import { InPageGuide } from '../src/core/in-page';
import { GuideSession, explain } from '../src/core/session';
import { LogView } from '../src/core/logview';
import { isConfigured } from '../src/config';
import { deviceOnlyModels } from '../src/core/device-only';
import { redactPage, type GuideModels } from '../src/core/guide';
import { warmUpDeviceModel } from '../src/core/warmup';
import { openRelay, type RelayHandle } from '../src/core/relay-view';
import { bindPushToTalk, isQuestion, Recorder, speak, stopSpeaking, transcribe } from '../src/core/voice';
import { answerPrompt, pointTarget } from '../src/core/prompts';
import { directSay, directTarget } from '../src/core/direct';

const site = document.getElementById('site') as HTMLElement;
const widget = document.getElementById('show-me') as HTMLElement;

function render() {
  const path = location.hash.replace(/^#/, '') || '/';
  const view = routes[path] ?? notFound(path);
  document.title = view.title;
  site.innerHTML = view.html;
  for (const form of site.querySelectorAll<HTMLFormElement>('form[data-next]')) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const texts = [...form.querySelectorAll<HTMLInputElement>('input[type=text]')];
      const radios = [...form.querySelectorAll<HTMLInputElement>('input[type=radio]')];
      const ok = texts.every((i) => i.value.trim()) && (radios.length === 0 || radios.some((r) => r.checked));
      const err = form.querySelector<HTMLElement>('.error');
      if (!ok) {
        if (err) err.hidden = false;
        return;
      }
      location.hash = form.dataset.next ?? '#/';
    });
  }
  window.scrollTo(0, 0);
}

widget.innerHTML = `
<form class="sm-box">
  <div class="sm-head"><strong>Show Me</strong><span>Say what you want to do. An arrow shows you each step.</span></div>
  <button type="button" class="sm-talk" aria-describedby="sm-talk-hint"><span class="sm-dot" aria-hidden="true"></span>Hold to talk</button>
  <p id="sm-talk-hint" class="sm-hint">Or hold Control and Option anywhere on the page.</p>
  <label for="sm-goal">What do you want to do on this site?</label>
  <textarea id="sm-goal" rows="2">Renew my car registration</textarea>
  <div class="sm-actions"><button class="sm-primary" type="submit">Show me</button><button type="button" class="sm-family" hidden>Ask family</button><button type="button" class="sm-stop" hidden>Stop</button></div>
  <div class="relay" hidden></div>
  <p class="sm-status" role="status" aria-live="polite"></p>
  <ol class="sm-log"></ol>
  <div class="sm-count"><div><strong class="sm-n-device">0</strong><span>picked on this laptop</span></div><div><strong class="sm-n-cloud">0</strong><span>picked in the cloud</span></div></div><p class="sm-hint">Only button names and short page text leave this laptop, never a screenshot.</p>
</form>`;

const q = <T extends HTMLElement>(sel: string) => widget.querySelector(sel) as T;
const statusEl = q<HTMLElement>('.sm-status');
const stopBtn = q<HTMLButtonElement>('.sm-stop');
const setStatus = (text: string, isError = false) => {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
};
const logView = new LogView(q<HTMLOListElement>('.sm-log'), { device: q('.sm-n-device'), cloud: q('.sm-n-cloud') }, () => undefined);

let session: GuideSession | null = null;
let relay: RelayHandle | null = null;
const familyBtn = q<HTMLButtonElement>('.sm-family');
const inPage = new InPageGuide(
  document,
  {
    onAdvance: () => session?.advance(900),
    onReject: () => session?.reject(),
    reservedRight: () => (window.innerWidth > 720 ? widget.getBoundingClientRect().width + 20 : 0),
  },
  { regular: new URL('fonts/hyperlegible-400.woff2', location.href).href, bold: new URL('fonts/hyperlegible-700.woff2', location.href).href },
  (el) => widget.contains(el) || !!el.closest('.practice-bar'),
);

async function models(): Promise<{ models: GuideModels; cloud: boolean }> {
  if (!isConfigured()) return { models: deviceOnlyModels, cloud: false };
  const ai = await import('../src/core/ai');
  return { models: ai.guideModels, cloud: true };
}

async function answer(question: string) {
  const ai = await import('../src/core/ai');
  inPage.setVoice('processing');
  setStatus('Thinking on your laptop...');
  try {
    const snap = inPage.snapshot();
    const reply = await ai.answerQuestion(answerPrompt(question, redactPage(snap)));
    const target = pointTarget(reply, snap.elements);
    inPage.setVoice('idle');
    setStatus(target ? `Showing you "${target.label}".` : reply.source === 'on_device' ? 'Answered on this laptop.' : 'Answered in the cloud.');
    speak(reply.answer);
    await inPage.answerAt(target?.id ?? null, reply.answer, reply.source);
  } catch (err) {
    inPage.setVoice('idle');
    setStatus(explain(err), true);
  }
}

async function startGoal(goal: string) {
  if (!goal) return setStatus('Type what you want to do first.', true);
  const hit = directTarget(goal, inPage.snapshot().elements);
  if (hit) {
    await session?.stop();
    const say = directSay(hit);
    setStatus(`Showing you "${hit.label}".`);
    speak(say);
    return inPage.answerAt(hit.id, say, 'name_match', hit.label);
  }
  if (isConfigured() && isQuestion(goal)) return answer(goal);
  await session?.stop();
  logView.reset();
  try {
    const m = await models();
    if (!m.cloud) setStatus('Running on this laptop only. The cloud check turns on once Firebase is set up.');
    const point = (id: number, say: string, src: Source, rerouted?: boolean, label?: string) => {
      speak(say);
      return inPage.point(id, say, src, rerouted, label);
    };
    session = new GuideSession(goal, { snapshot: async () => inPage.snapshot(), point, clear: async () => inPage.clear() }, m.models, { status: setStatus, log: (ev) => logView.handle(ev) }, m.cloud);
    stopBtn.hidden = false;
    familyBtn.hidden = !m.cloud;
    await session.guide();
  } catch (err) {
    setStatus(explain(err), true);
  }
}

q<HTMLFormElement>('.sm-box').addEventListener('submit', (e) => {
  e.preventDefault();
  void startGoal(q<HTMLTextAreaElement>('#sm-goal').value.trim());
});

const recorder = new Recorder();

async function startListening() {
  if (recorder.active) return;
  stopSpeaking();
  inPage.setVoice('listening');
  setStatus('Listening...');
  try {
    await recorder.start();
  } catch {
    await recorder.stop().catch(() => undefined);
    inPage.setVoice('idle');
    setStatus('Allow the microphone to talk to Show Me.', true);
  }
}

async function stopListening() {
  if (!recorder.active) return;
  inPage.setVoice('processing');
  setStatus('Listening on your laptop...');
  try {
    const audio = await recorder.stop();
    const ai = isConfigured() ? await import('../src/core/ai') : null;
    const heard = await transcribe(audio, ai?.transcribeInCloud);
    q<HTMLTextAreaElement>('#sm-goal').value = heard.text;
    inPage.setVoice('idle');
    await startGoal(heard.text);
  } catch (err) {
    inPage.setVoice('idle');
    setStatus(explain(err), true);
  }
}

bindPushToTalk(window, { onStart: () => void startListening(), onStop: () => void stopListening() });
const talk = q<HTMLButtonElement>('.sm-talk');
talk.addEventListener('pointerdown', (e) => {
  talk.setPointerCapture(e.pointerId);
  talk.classList.add('on');
  void startListening();
});
talk.addEventListener('pointerup', () => {
  talk.classList.remove('on');
  void stopListening();
});
(window as unknown as { __smVoice: unknown }).__smVoice = { transcribe, startGoal, startListening, stopListening };

familyBtn.addEventListener('click', async () => {
  const s = session;
  if (!s) return;
  relay?.stop();
  try {
    const r = await import('../src/core/relay');
    const page = await s.currentPage();
    relay = await openRelay(q<HTMLElement>('.relay'), {
      create: () => r.createRelay(s.goal, page),
      watch: r.watchRelay,
      onAnswer: (id) => void s.familyPick(id),
      baseUrl: new URL('family.html', location.href).href,
    });
  } catch (err) {
    setStatus(explain(err), true);
  }
});

stopBtn.addEventListener('click', async () => {
  relay?.stop();
  relay = null;
  familyBtn.hidden = true;
  await session?.stop();
  session = null;
  stopBtn.hidden = true;
  setStatus('Stopped.');
});

window.addEventListener('hashchange', () => {
  render();
  session?.advance(500);
});
render();
inPage.showBuddy();
const warm = warmUpDeviceModel().catch(() => -1);
(window as unknown as { __smWarm: Promise<number> }).__smWarm = warm;
