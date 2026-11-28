import { REASON_TEXT, type LogEvent } from './session';
import { CHECK_ICON, CLOUD_ICON, LAPTOP_ICON, PEOPLE_ICON } from './icons';
import type { Step } from './types';

export interface Counters {
  device: HTMLElement;
  cloud: HTMLElement;
}

function meta(icon: string, text: string, className = 'meta-item'): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = className;
  span.innerHTML = icon;
  span.append(text);
  return span;
}

export class LogView {
  private items = new Map<number, HTMLLIElement>();
  private counts = { device: 0, cloud: 0 };

  constructor(private readonly list: HTMLOListElement, private readonly counters: Counters, private readonly onShow: () => void) {}

  reset(): void {
    this.items.clear();
    this.list.replaceChildren();
  }

  handle(e: LogEvent): void {
    if (e.kind === 'finished') {
      const li = document.createElement('li');
      li.className = 'finished';
      li.append(meta(CHECK_ICON, `All done. ${e.say}`, 'done-line'));
      this.list.append(li);
      this.scroll(li);
      return;
    }
    if (e.kind === 'step') {
      this.items.set(e.key, this.add(e.step));
      return;
    }
    const li = this.items.get(e.key);
    if (!li) return;
    const row = li.querySelector('.meta');
    if (e.kind === 'agreed') row?.append(meta(CHECK_ICON, 'Cloud agreed', 'meta-item agreed'));
    if (e.kind === 'check-failed') row?.append(meta('', 'Cloud check unavailable'));
    if (e.kind === 'replaced') {
      li.classList.add('replaced');
      this.add(e.by);
    }
  }

  private scroll(li: HTMLElement) {
    li.scrollIntoView({ block: 'nearest' });
    this.onShow();
  }

  private add(step: Step): HTMLLIElement {
    const li = document.createElement('li');
    const say = document.createElement('p');
    say.className = 'say';
    say.textContent = step.say;
    const row = document.createElement('div');
    row.className = 'meta';
    const cloud = step.source === 'in_cloud';
    if (step.source === 'family') row.append(meta(PEOPLE_ICON, 'Picked by your family', 'meta-item family'));
    else row.append(meta(cloud ? CLOUD_ICON : LAPTOP_ICON, `${cloud ? 'Cloud' : 'Laptop'}, ${(step.ms / 1000).toFixed(1)} s`, cloud ? 'meta-item cloud' : 'meta-item'));
    if (step.escalation) row.append(meta('', REASON_TEXT[step.escalation].replace(/^./, (c) => c.toUpperCase())));
    li.append(say, row);
    this.list.append(li);
    if (step.source === 'in_cloud') this.counts.cloud++;
    else if (step.source === 'on_device') this.counts.device++;
    this.counters.device.textContent = String(this.counts.device);
    this.counters.cloud.textContent = String(this.counts.cloud);
    this.scroll(li);
    return li;
  }
}
