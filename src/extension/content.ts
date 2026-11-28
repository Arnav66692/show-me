import { InPageGuide } from '../core/in-page';
import { bindPushToTalk, speak, stopSpeaking } from '../core/voice';
import type { FromContent, ToContent } from './messages';

const TAKEOVER = 'show-me-takeover';

window.dispatchEvent(new CustomEvent(TAKEOVER));

const send = (msg: FromContent) => chrome.runtime.sendMessage(msg).catch(() => undefined);
const guide = new InPageGuide(
  document,
  { onAdvance: () => send({ type: 'target-clicked' }), onReject: () => send({ type: 'reject' }) },
  { regular: chrome.runtime.getURL('fonts/hyperlegible-400.woff2'), bold: chrome.runtime.getURL('fonts/hyperlegible-700.woff2') },
);

const unbindKeys = bindPushToTalk(window, {
  onStart: () => {
    stopSpeaking();
    guide.setVoice('listening');
    void send({ type: 'ptt', down: true });
  },
  onStop: () => {
    guide.setVoice('processing');
    void send({ type: 'ptt', down: false });
  },
});

function onMessage(msg: ToContent, _sender: chrome.runtime.MessageSender, reply: (r: unknown) => void): boolean {
  if (msg.type === 'buddy') {
    guide.showBuddy();
    reply({ ok: true });
    return false;
  }
  if (msg.type === 'voice') {
    guide.setVoice(msg.state);
    reply({ ok: true });
    return false;
  }
  if (msg.type === 'say') {
    speak(msg.text);
    void guide.sayHere(msg.text, msg.source);
    reply({ ok: true });
    return false;
  }
  if (msg.type === 'answer') {
    speak(msg.text);
    void guide.answerAt(msg.id, msg.text, msg.source, msg.label);
    reply({ ok: true });
    return false;
  }
  if (msg.type === 'extract') {
    reply({ ok: true, snapshot: guide.snapshot() });
    return false;
  }
  if (msg.type === 'point') {
    speak(msg.say);
    guide
      .point(msg.id, msg.say, msg.source, msg.rerouted, msg.label)
      .then(() => reply({ ok: true }))
      .catch((err: unknown) => reply({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return true;
  }
  stopSpeaking();
  guide.clear(true);
  reply({ ok: true });
  return false;
}

chrome.runtime.onMessage.addListener(onMessage);

window.addEventListener(
  TAKEOVER,
  () => {
    chrome.runtime.onMessage.removeListener(onMessage);
    unbindKeys();
    guide.dispose();
  },
  { once: true },
);
