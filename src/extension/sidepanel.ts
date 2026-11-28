import { guideModels, planTask, deviceModelStatus, NotConfiguredError } from '../core/ai';
import { GuideError } from '../core/guide';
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

async function activeTabId(): Promise<number> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) throw new GuideError('Open a website in this tab first.');
  return tab.id;
}

async function toContent<T>(tabId: number, msg: ToContent): Promise<T> {
  try {
    return (await chrome.tabs.sendMessage(tabId, msg)) as T;
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    return (await chrome.tabs.sendMessage(tabId, msg)) as T;
  }
}

function tabAdapter(tabId: number): PageAdapter {
  return {
    snapshot: async () => {
      const r = await toContent<ExtractReply>(tabId, { type: 'extract' });
      if (!r.ok) throw new GuideError(r.error);
      return r.snapshot;
    },
    point: async (id, say, source, rerouted) => {
      const r = await toContent<PointReply>(tabId, { type: 'point', id, say, source, rerouted });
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
  startBtn.disabled = true;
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

$('goal-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const goal = goalEl.value.trim();
  if (!goal) {
    setStatus('Type what you want to do first.', true);
    return;
  }
  start(goal).catch((err) => {
    setStatus(explain(err), true);
    startBtn.disabled = false;
  });
});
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
  if (!session || sender.tab?.id !== sessionTab) return;
  if (msg.type === 'target-clicked' || msg.type === 'done') session.advance(1200);
  if (msg.type === 'reject') session.reject();
});

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (session && tabId === sessionTab && info.status === 'complete') session.advance(700);
});

deviceModelStatus().then((s) => {
  $('device').textContent = s === 'available' ? 'Gemini Nano is ready on this laptop.' : `Gemini Nano on this laptop: ${s}. Steps will use the cloud until it is ready.`;
});
void warmUpDeviceModel().catch(() => undefined);
