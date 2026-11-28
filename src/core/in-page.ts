import { extractElements } from './elements';
import { installFont, Pointer, type VoiceState } from './pointer';
import type { PageSnapshot, Source } from './types';

const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]),textarea,select';

export interface FontUrls {
  regular: string;
  bold: string;
}

export interface InPageEvents {
  onAdvance: () => void;
  onReject: () => void;
  reservedRight?: () => number;
}

export class InPageGuide {
  private nodes = new Map<number, Element>();
  private pointer: Pointer | null = null;
  private armed: Element | null = null;

  constructor(
    private readonly doc: Document,
    private readonly events: InPageEvents,
    fonts: FontUrls,
    private readonly skip?: (el: Element) => boolean,
  ) {
    installFont(doc, fonts.regular, fonts.bold);
    doc.addEventListener('click', this.onClick, true);
  }

  snapshot(): PageSnapshot {
    const result = extractElements(this.doc, (el) => Pointer.isOwn(el) || !!this.skip?.(el));
    this.nodes = result.nodes;
    return result.snapshot;
  }

  async point(id: number, say: string, source: Source, rerouted = false): Promise<void> {
    const target = this.nodes.get(id);
    if (!target || !target.isConnected) throw new Error('That button is no longer on the page.');
    this.armed = target;
    await this.ensurePointer().show({ target, say, source, rerouted, needsTyping: target.matches(TYPING) });
  }

  showBuddy(): void {
    this.ensurePointer();
  }

  setVoice(state: VoiceState): void {
    this.ensurePointer().setVoice(state);
  }

  async answerAt(id: number | null, text: string, source: Source): Promise<void> {
    const target = id === null ? undefined : this.nodes.get(id);
    if (!target || !target.isConnected) return this.sayHere(text, source);
    await this.ensurePointer().show({ target, say: text, source, needsTyping: false, answer: true });
  }

  async sayHere(text: string, source: Source): Promise<void> {
    await this.ensurePointer().sayHere(text, source);
  }

  dispose(): void {
    this.doc.removeEventListener('click', this.onClick, true);
    this.clear(true);
  }

  clear(destroy = false): void {
    this.armed = null;
    if (!destroy) {
      this.pointer?.hide();
      return;
    }
    this.pointer?.destroy();
    this.pointer = null;
  }

  private ensurePointer(): Pointer {
    this.pointer ??= new Pointer(this.doc, {
      onReject: () => this.events.onReject(),
      reservedRight: this.events.reservedRight,
      onDone: () => {
        this.armed = null;
        this.pointer?.hide();
        this.events.onAdvance();
      },
    });
    return this.pointer;
  }

  private onClick = (e: MouseEvent) => {
    const armed = this.armed;
    if (!armed || !(e.target instanceof Element)) return;
    if (armed !== e.target && !armed.contains(e.target) && !(armed instanceof HTMLInputElement && armed.labels && [...armed.labels].some((l) => l.contains(e.target as Node)))) return;
    if (armed.matches(TYPING)) return;
    this.armed = null;
    this.pointer?.hide();
    this.events.onAdvance();
  };
}
