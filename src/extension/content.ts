import { InPageGuide } from '../core/in-page';
import { bindPushToTalk, speak, stopSpeaking } from '../core/voice';
import type { FromContent, ToContent } from './messages';

declare global {
  interface Window {
    __showMeLoaded?: boolean;
  }
}

if (!window.__showMeLoaded) {
  window.__showMeLoaded = true;
  const send = (msg: FromContent) => chrome.runtime.sendMessage(msg).catch(() => undefined);
  const guide = new InPageGuide(
    document,
    { onAdvance: () => send({ type: 'target-clicked' }), onReject: () => send({ type: 'reject' }) },
    { regular: chrome.runtime.getURL('fonts/hyperlegible-400.woff2'), bold: chrome.runtime.getURL('fonts/hyperlegible-700.woff2') },
  );

  bindPushToTalk(window, {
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

  chrome.runtime.onMessage.addListener((msg: ToContent, _sender, reply) => {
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
    if (msg.type === 'extract') {
      reply({ ok: true, snapshot: guide.snapshot() });
      return false;
    }
    if (msg.type === 'point') {
      speak(msg.say);
      guide
        .point(msg.id, msg.say, msg.source, msg.rerouted)
        .then(() => reply({ ok: true }))
        .catch((err: unknown) => reply({ ok: false, error: err instanceof Error ? err.message : String(err) }));
      return true;
    }
    guide.clear(true);
    reply({ ok: true });
    return false;
  });
}
