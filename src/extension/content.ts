import { InPageGuide } from '../core/in-page';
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

  chrome.runtime.onMessage.addListener((msg: ToContent, _sender, reply) => {
    if (msg.type === 'extract') {
      reply({ ok: true, snapshot: guide.snapshot() });
      return false;
    }
    if (msg.type === 'point') {
      guide
        .point(msg.id, msg.say, msg.source, msg.rerouted)
        .then(() => reply({ ok: true }))
        .catch((err: unknown) => reply({ ok: false, error: err instanceof Error ? err.message : String(err) }));
      return true;
    }
    guide.clear();
    reply({ ok: true });
    return false;
  });
}
