import { guideModels, planTask, deviceModelStatus, NotConfiguredError, answerQuestion, transcribeInCloud } from '../core/ai';
import { bindPushToTalk, isQuestion, Recorder, transcribe } from '../core/voice';
import { answerPrompt, pointTarget } from '../core/prompts';
import { directSay, directTarget } from '../core/direct';
import { GuideError, redactPage } from '../core/guide';
import { explain, GuideSession, type PageAdapter } from '../core/session';
import { LogView } from '../core/logview';
import { warmUpDeviceModel } from '../core/warmup';
import { openRelay, type RelayHandle } from '../core/relay-view';
import { createRelay, watchRelay } from '../core/relay';
import { FAMILY_PAGE_URL } from '../config';
import type { ExtractReply, FromContent, PointReply, ToContent } from './messages';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const goalEl = $<HTMLTextAreaElement>('goal');
const startBtn = $<HTMLButtonElement>('start');
const stopBtn = $<HTMLButtonElement>('stop');
const statusEl = $('status');
const logView = new LogView($<HTMLOListElement>('log'), { device: $('n-device'), cloud: $('n-cloud') }, () => {
  $('log-wrap').hidden = false;
});

let session: GuideSession | null = null;
let sessionTab = -1;
let relay: RelayHandle | null = null;
const familyBtn = $<HTMLButtonElement>('family');

function setStatus(text: string, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
}

const pinnedTab = Number(new URLSearchParams(location.search).get('tab')) || null;

async function activeTabId(): Promise<number> {
  if (pinnedTab !== null) return pinnedTab;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) throw new GuideError('Open a website in this tab first.');
  return tab.id;
}

const REPLY_TIMEOUT_MS = 8000;

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The page did not answer.')), REPLY_TIMEOUT_MS);
    p.then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e) => (clearTimeout(timer), reject(e)),
    );
  });
}

async function toContent<T>(tabId: number, msg: ToContent): Promise<T> {
  try {
    return (await withTimeout(chrome.tabs.sendMessage(tabId, msg))) as T;
  } catch {
    try {
      await withTimeout(chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] }));
      return (await withTimeout(chrome.tabs.sendMessage(tabId, msg))) as T;
    } catch {
      throw new GuideError('This page is still loading or stopped answering. Wait a moment and try again.');
    }
  }
}

function tabAdapter(tabId: number): PageAdapter {
  return {
    snapshot: async () => {
      const r = await toContent<ExtractReply>(tabId, { type: 'extract' });
      if (!r.ok) throw new GuideError(r.error);
      return r.snapshot;
    },
    point: async (id, say, source, rerouted, label) => {
      const r = await toContent<PointReply>(tabId, { type: 'point', id, say, source, rerouted, label });
      if (!r.ok) throw new GuideError(r.error);
    },
    clear: async () => {
      await toContent(tabId, { type: 'clear' });
    },
  };
}

function renderPlan(steps: string[]) {
  $('plan').replaceChildren(...steps.map((s) => Object.assign(document.createElement('li'), { textContent: s })));
  $('plan-wrap').hidden = steps.length === 0;
}

async function start(goal: string) {
  await session?.stop();
  const tabId = await activeTabId();
  const tab = await chrome.tabs.get(tabId);
  const s = new GuideSession(goal, tabAdapter(tabId), guideModels, { status: setStatus, log: (e) => logView.handle(e) });
  session = s;
  sessionTab = tabId;
  stopBtn.hidden = false;
  familyBtn.hidden = false;
  logView.reset();
  setStatus('Looking up the official steps...');
  try {
    const { steps } = await planTask(goal, tab.url ?? '');
    s.plan = steps;
    renderPlan(steps);
  } catch (err) {
    if (err instanceof NotConfiguredError) throw err;
    renderPlan([]);
  }
  await s.guide();
}

async function stop() {
  relay?.stop();
  relay = null;
  familyBtn.hidden = true;
  await session?.stop();
  session = null;
  startBtn.disabled = false;
  stopBtn.hidden = true;
  setStatus('Stopped.');
}

async function answer(question: string) {
  const tabId = await activeTabId();
  const page = tabAdapter(tabId);
  await toContent(tabId, { type: 'voice', state: 'processing' });
  setStatus('Thinking on your laptop...');
  const snap = await page.snapshot();
  const reply = await answerQuestion(answerPrompt(question, redactPage(snap)));
  const target = pointTarget(reply, snap.elements);
  await toContent(tabId, { type: 'voice', state: 'idle' });
  await toContent(tabId, { type: 'answer', id: target?.id ?? null, text: reply.answer, source: reply.source, label: target?.label });
  setStatus(reply.source === 'on_device' ? 'Answered on this laptop.' : 'Answered in the cloud.');
}

async function pointByName(goal: string): Promise<boolean> {
  const tabId = await activeTabId();
  const snap = await tabAdapter(tabId).snapshot();
  const hit = directTarget(goal, snap.elements);
  if (!hit) return false;
  await session?.stop();
  session = null;
  await toContent(tabId, { type: 'answer', id: hit.id, text: directSay(hit), source: 'name_match', label: hit.label });
  setStatus(`Showing you "${hit.label}".`);
  return true;
}

function go(goal: string) {
  if (!goal) {
    setStatus('Type what you want to do first.', true);
    return;
  }
  const run = pointByName(goal).then((done) => (done ? undefined : isQuestion(goal) ? answer(goal) : start(goal)));
  run.catch((err) => {
    setStatus(explain(err), true);
    startBtn.disabled = false;
  });
}

$('goal-form').addEventListener('submit', (e) => {
  e.preventDefault();
  go(goalEl.value.trim());
});

const recorder = new Recorder();

async function pttDown() {
  if (recorder.active) return;
  try {
    setStatus('Listening...');
    await recorder.start();
  } catch {
    await recorder.stop().catch(() => undefined);
    setStatus('Allow the microphone once in the tab that just opened, then hold Control and Option again.', true);
    await chrome.tabs.create({ url: chrome.runtime.getURL('mic.html') });
  }
}

async function pttUp(tabId: number) {
  if (!recorder.active) {
    await toContent(tabId, { type: 'voice', state: 'idle' }).catch(() => undefined);
    return;
  }
  setStatus('Listening on your laptop...');
  try {
    const heard = await transcribe(await recorder.stop(), transcribeInCloud);
    goalEl.value = heard.text;
    await toContent(tabId, { type: 'voice', state: 'idle' });
    go(heard.text);
  } catch (err) {
    await toContent(tabId, { type: 'voice', state: 'idle' }).catch(() => undefined);
    setStatus(explain(err), true);
  }
}
stopBtn.addEventListener('click', () => void stop());
familyBtn.addEventListener('click', async () => {
  const s = session;
  if (!s) return;
  relay?.stop();
  try {
    const page = await s.currentPage();
    relay = await openRelay($('relay'), {
      create: () => createRelay(s.goal, page),
      watch: watchRelay,
      onAnswer: (id) => void s.familyPick(id),
      baseUrl: FAMILY_PAGE_URL,
    });
  } catch (err) {
    setStatus(explain(err), true);
  }
});

chrome.runtime.onMessage.addListener((msg: FromContent, sender) => {
  if (msg.type === 'ptt' && sender.tab?.id !== undefined) {
    if (msg.down) void pttDown();
    else void pttUp(sender.tab.id);
    return;
  }
  if (!session || sender.tab?.id !== sessionTab) return;
  if (msg.type === 'target-clicked' || msg.type === 'done') session.advance(1200);
  if (msg.type === 'reject') session.reject();
});

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (session && tabId === sessionTab && info.status === 'complete') session.advance(700);
});

async function talkStart() {
  const tabId = await activeTabId().catch(() => -1);
  if (tabId >= 0) await toContent(tabId, { type: 'voice', state: 'listening' }).catch(() => undefined);
  await pttDown();
}

async function talkStop() {
  const tabId = await activeTabId().catch(() => -1);
  if (tabId >= 0) {
    await toContent(tabId, { type: 'voice', state: 'processing' }).catch(() => undefined);
    await pttUp(tabId);
  } else if (recorder.active) {
    await recorder.stop().catch(() => undefined);
    setStatus('Open a website in this tab first.', true);
  }
}

bindPushToTalk(window, { onStart: () => void talkStart(), onStop: () => void talkStop() });
const talkBtn = $<HTMLButtonElement>('talk');
talkBtn.addEventListener('pointerdown', (e) => {
  talkBtn.setPointerCapture(e.pointerId);
  talkBtn.classList.add('on');
  void talkStart();
});
talkBtn.addEventListener('pointerup', () => {
  talkBtn.classList.remove('on');
  void talkStop();
});

async function wakeBuddy() {
  const tabId = await activeTabId().catch(() => -1);
  if (tabId >= 0) await toContent(tabId, { type: 'buddy' }).catch(() => undefined);
}
void wakeBuddy();
chrome.tabs.onActivated.addListener(() => void wakeBuddy());

deviceModelStatus().then((s) => {
  $('device').textContent = s === 'available' ? 'Gemini Nano is ready on this laptop.' : `Gemini Nano on this laptop: ${s}. Steps will use the cloud until it is ready.`;
});
void warmUpDeviceModel().catch(() => undefined);
