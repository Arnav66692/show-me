import { extractElements, isVisible } from './elements';
import { closeForced, reveal } from './reveal';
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
  private labels = new Map<number, string>();
  private inside = new Map<number, number>();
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
    this.labels = new Map(result.snapshot.elements.map((e) => [e.id, e.label]));
    this.inside = new Map(result.snapshot.elements.flatMap((e) => (e.inside ? [[e.id, e.inside] as [number, number]] : [])));
    return result.snapshot;
  }

  private resolveId(id: number, label?: string): number | undefined {
    if (!label || this.labels.get(id) === label) return this.nodes.has(id) ? id : undefined;
    for (const [k, v] of this.labels) if (v === label) return k;
    return undefined;
  }

  private resolve(id: number, label?: string): Element | undefined {
    const k = this.resolveId(id, label);
    return k === undefined ? undefined : this.nodes.get(k);
  }

  private async uncover(id: number, label: string | undefined, say: string): Promise<{ target: Element; say: string } | undefined> {
    const k = this.resolveId(id, label);
    const target = k === undefined ? undefined : this.nodes.get(k);
    if (!target?.isConnected) return undefined;
    const openerId = k === undefined ? undefined : this.inside.get(k);
    const opener = openerId === undefined ? undefined : this.nodes.get(openerId);
    closeForced(this.doc);
    if (!opener || isVisible(target)) return { target, say };
    this.armed = null;
    if (await reveal(opener, target, isVisible)) return { target, say };
    return { target: opener, say: `Open ${this.labels.get(openerId!) ?? 'this menu'} first. ${this.labels.get(k!) ?? 'It'} is inside.` };
  }

  async point(id: number, say: string, source: Source, rerouted = false, label?: string): Promise<void> {
    const found = await this.uncover(id, label, say);
    if (!found) throw new Error('That button is no longer on the page.');
    const { target } = found;
    this.armed = target;
    await this.ensurePointer().show({ target, say: found.say, source, rerouted, needsTyping: target.matches(TYPING) });
  }

  showBuddy(): void {
    this.ensurePointer();
  }

  setVoice(state: VoiceState): void {
    this.ensurePointer().setVoice(state);
  }

  async answerAt(id: number | null, text: string, source: Source, label?: string): Promise<void> {
    const found = id === null ? undefined : await this.uncover(id, label, text);
    if (!found) return this.sayHere(text, source);
    await this.ensurePointer().show({ target: found.target, say: found.say === text ? text : `${text} ${found.say}`, source, needsTyping: false, answer: true });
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
    closeForced(this.doc);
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
