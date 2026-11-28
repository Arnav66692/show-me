import { REASON_TEXT, type LogEvent } from './session';
import type { Step } from './types';

export interface Counters {
  device: HTMLElement;
  cloud: HTMLElement;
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
      const li = Object.assign(document.createElement('li'), { className: 'finished', textContent: `All done. ${e.say}` });
      this.list.append(li);
      this.onShow();
      return;
    }
    if (e.kind === 'step') {
      this.items.set(e.key, this.add(e.step));
      return;
    }
    const li = this.items.get(e.key);
    if (!li) return;
    if (e.kind === 'agreed') li.querySelector('.meta')?.append(this.tag('Cloud agreed', 'tag check'));
    if (e.kind === 'check-failed') li.querySelector('.meta')?.append(this.tag('cloud check unavailable', ''));
    if (e.kind === 'replaced') {
      li.classList.add('replaced');
      this.add(e.by);
    }
  }

  private tag(text: string, className: string): HTMLSpanElement {
    return Object.assign(document.createElement('span'), { className, textContent: text });
  }

  private add(step: Step): HTMLLIElement {
    const li = document.createElement('li');
    li.textContent = step.say;
    const meta = document.createElement('div');
    meta.className = 'meta';
    const cloud = step.source === 'in_cloud';
    meta.append(this.tag(cloud ? 'Asked the cloud' : 'On this laptop', cloud ? 'tag cloud' : 'tag'));
    meta.append(this.tag(`${(step.ms / 1000).toFixed(1)} s`, ''));
    if (step.escalation) meta.append(this.tag(`because ${REASON_TEXT[step.escalation]}`, ''));
    li.append(meta);
    this.list.append(li);
    if (cloud) this.counts.cloud++;
    else this.counts.device++;
    this.counters.device.textContent = String(this.counts.device);
    this.counters.cloud.textContent = String(this.counts.cloud);
    this.onShow();
    return li;
  }
}
