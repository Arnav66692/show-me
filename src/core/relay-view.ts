import QRCode from 'qrcode';
import { familyLink } from './relay-doc';

export interface RelayHandle {
  stop: () => void;
}

export interface RelayDeps {
  create: () => Promise<string>;
  watch: (id: string, onAnswer: (elementId: number) => void, onError: (e: Error) => void) => () => void;
  onAnswer: (elementId: number) => void;
  baseUrl: string;
}

export async function openRelay(box: HTMLElement, deps: RelayDeps): Promise<RelayHandle> {
  box.hidden = false;
  box.replaceChildren(Object.assign(document.createElement('p'), { className: 'relay-wait', textContent: 'Making a help link...' }));
  const id = await deps.create();
  const link = familyLink(deps.baseUrl, id);
  const qr = document.createElement('img');
  qr.className = 'relay-qr';
  qr.alt = 'QR code for the help link';
  qr.width = 132;
  qr.height = 132;
  qr.src = await QRCode.toDataURL(link, { margin: 1, width: 264, color: { dark: '#141821', light: '#fffdf8' } });
  const text = document.createElement('div');
  text.className = 'relay-text';
  const title = Object.assign(document.createElement('p'), { className: 'relay-title', textContent: 'Send this to family' });
  const help = Object.assign(document.createElement('p'), { className: 'relay-help', textContent: 'They scan it or open the link, then tap the right button. Only button names are shared, never your screen. It works for 30 minutes.' });
  const copy = Object.assign(document.createElement('button'), { type: 'button', className: 'relay-copy', textContent: 'Copy link' });
  copy.onclick = async () => {
    await navigator.clipboard.writeText(link);
    copy.textContent = 'Copied';
  };
  const waiting = Object.assign(document.createElement('p'), { className: 'relay-wait', textContent: 'Waiting for them to tap...' });
  text.append(title, help, copy, waiting);
  box.dataset.link = link;
  box.replaceChildren(qr, text);
  const unsubscribe = deps.watch(
    id,
    (elementId) => {
      waiting.textContent = 'They picked a button.';
      deps.onAnswer(elementId);
    },
    () => {
      waiting.textContent = 'The help link stopped working. Tap Ask family again.';
    },
  );
  return {
    stop: () => {
      unsubscribe();
      box.hidden = true;
      box.replaceChildren();
    },
  };
}
