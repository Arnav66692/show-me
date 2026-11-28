import { answerRelay, loadRelay } from '../src/core/relay';
import { relayIdFromHash, type RelayElement } from '../src/core/relay-doc';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const heading = $('heading');
const lead = $('lead');
const list = $<HTMLUListElement>('buttons');
const filter = $<HTMLInputElement>('filter');
const status = $('status');

function kindOf(role: string): string {
  if (role === 'link') return 'Link';
  if (role.startsWith('input')) return 'Box to fill in';
  if (role === 'select') return 'Choice list';
  return 'Button';
}

function fail(text: string) {
  heading.textContent = 'This help link is not working';
  lead.textContent = text;
  status.textContent = '';
}

function render(id: string, elements: RelayElement[]) {
  const q = filter.value.trim().toLowerCase();
  const shown = q ? elements.filter((e) => e.label.toLowerCase().includes(q)) : elements;
  list.replaceChildren(
    ...shown.map((e) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const label = Object.assign(document.createElement('span'), { textContent: e.label });
      const kind = Object.assign(document.createElement('span'), { className: 'kind', textContent: kindOf(e.role) });
      b.append(label, kind);
      b.onclick = async () => {
        for (const other of list.querySelectorAll('button')) other.disabled = true;
        status.classList.remove('error');
        status.textContent = 'Sending...';
        try {
          await answerRelay(id, e.id);
          b.classList.add('sent');
          status.textContent = `Sent. The arrow is moving to "${e.label}" on their screen.`;
        } catch {
          for (const other of list.querySelectorAll('button')) other.disabled = false;
          status.classList.add('error');
          status.textContent = 'That did not go through. The link may have expired. Ask them to tap Ask family again.';
        }
      };
      li.append(b);
      return li;
    }),
  );
}

async function main() {
  const id = relayIdFromHash(location.hash);
  if (!id) {
    heading.textContent = 'This page opens from a help link';
    lead.textContent = 'When someone using Show Me gets stuck, they tap Ask family and send you a link. It opens here with the buttons on their screen, and you tap the right one. To try it, open the practice site, click Show me, then Ask family.';
    return;
  }
  try {
    const relay = await loadRelay(id);
    if (!relay) return fail('It may have expired. Help links last 30 minutes.');
    heading.textContent = `They are trying to: ${relay.goal}`;
    lead.textContent = `They are on "${relay.title}" (${relay.origin.replace(/^https?:\/\//, '')}). Tap the one they should press next. Only button names were shared, never their screen.`;
    if (relay.status === 'answered') status.textContent = 'Someone already answered this one.';
    $('filter-label').hidden = false;
    filter.hidden = false;
    filter.oninput = () => render(id, relay.elements);
    render(id, relay.elements);
  } catch {
    fail('It may have expired. Help links last 30 minutes.');
  }
}

void main();
