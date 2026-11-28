import { cloudCheck, GuideError, nextStep, type GuideModels, type GuideRequest } from './guide';
import type { EscalationReason, PageSnapshot, Source, Step } from './types';
import { RecordingError } from './voice';

export interface PageAdapter {
  snapshot: () => Promise<PageSnapshot>;
  point: (id: number, say: string, source: Source, rerouted?: boolean) => Promise<void>;
  clear: () => Promise<void>;
}

export type LogEvent =
  | { kind: 'step'; key: number; step: Step }
  | { kind: 'agreed'; key: number }
  | { kind: 'replaced'; key: number; by: Step }
  | { kind: 'check-failed'; key: number }
  | { kind: 'finished'; say: string };

export interface SessionView {
  status: (text: string, isError?: boolean) => void;
  log: (event: LogEvent) => void;
}

export const REASON_TEXT: Record<EscalationReason, string> = {
  unsure: 'the laptop model was unsure',
  label_mismatch: 'the laptop answer did not match the page',
  not_found: 'the laptop model could not find a match',
  user_rejected: 'you said the first pick was wrong',
  no_device_model: 'no model on this laptop yet',
  cloud_disagreed: 'the cloud check picked a different button',
};

export function explain(err: unknown): string {
  if (err instanceof GuideError || err instanceof RecordingError) return err.message;
  const msg = err instanceof Error ? err.message : String(err);
  return /firebase is not set up/i.test(msg) ? msg : `Something went wrong: ${msg}`;
}

export class GuideSession {
  plan: string[] = [];
  private lastStep?: Step;
  private rejected: number[] = [];
  private busy = false;
  private token = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private stopped = false;
  private nextKey = 0;
  private lastPage?: PageSnapshot;

  constructor(
    readonly goal: string,
    private readonly page: PageAdapter,
    private readonly models: GuideModels,
    private readonly view: SessionView,
    private readonly cloudCheckEnabled = true,
  ) {}

  async guide(forceCloud?: EscalationReason): Promise<void> {
    if (this.busy || this.stopped) return;
    this.busy = true;
    const token = ++this.token;
    this.view.status(forceCloud ? 'Asking the cloud for a better pick...' : 'Reading this page on your laptop...');
    try {
      const snap = await this.page.snapshot();
      this.lastPage = snap;
      if (snap.elements.length === 0) throw new GuideError('I could not find any buttons on this page yet.');
      const req: GuideRequest = {
        goal: this.goal,
        page: snap,
        planStep: this.plan.length ? this.plan.join('; ') : undefined,
        exclude: [...this.rejected],
        forceCloud,
      };
      const step = await nextStep(this.models, req);
      if (this.stopped || token !== this.token) return;
      if (step.finished) {
        this.view.status('');
        this.view.log({ kind: 'finished', say: step.say });
        await this.stop();
        return;
      }
      await this.page.point(step.element.id, step.say, step.source);
      this.lastStep = step;
      const key = this.nextKey++;
      this.view.log({ kind: 'step', key, step });
      this.view.status('Follow the arrow.');
      if (this.cloudCheckEnabled && step.source === 'on_device') void this.check(req, step, key, token);
    } catch (err) {
      this.view.status(explain(err), true);
    } finally {
      this.busy = false;
    }
  }

  private async check(req: GuideRequest, first: Step, key: number, token: number): Promise<void> {
    try {
      const result = await cloudCheck(this.models, req, first);
      if (this.stopped || token !== this.token) return;
      if (result.kind === 'agree') {
        this.view.log({ kind: 'agreed', key });
        return;
      }
      if (result.kind === 'finished') {
        this.view.status('');
        this.view.log({ kind: 'finished', say: result.say });
        await this.stop();
        return;
      }
      await this.page.point(result.step.element.id, result.step.say, 'in_cloud', true);
      this.lastStep = result.step;
      this.view.log({ kind: 'replaced', key, by: result.step });
      this.view.status('The cloud check found a better button. Follow the arrow.');
    } catch {
      if (!this.stopped && token === this.token) this.view.log({ kind: 'check-failed', key });
    }
  }

  advance(delay: number): void {
    if (this.stopped) return;
    this.token++;
    this.rejected = [];
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.guide(), delay);
  }

  async currentPage(): Promise<PageSnapshot> {
    this.lastPage = await this.page.snapshot();
    return this.lastPage;
  }

  async familyPick(elementId: number): Promise<void> {
    const element = this.lastPage?.elements.find((e) => e.id === elementId);
    if (!element || this.stopped) return;
    this.token++;
    const say = `Your family says to press "${element.label}".`;
    try {
      await this.page.point(element.id, say, 'family');
    } catch (err) {
      this.view.status(explain(err), true);
      return;
    }
    const step: Step = { element, say, source: 'family', ms: 0 };
    this.lastStep = step;
    this.view.log({ kind: 'step', key: this.nextKey++, step });
    this.view.status('Your family picked this. Follow the arrow.');
  }

  reject(): void {
    if (!this.lastStep || this.stopped) return;
    this.rejected.push(this.lastStep.element.id);
    void this.guide('user_rejected');
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.page.clear().catch(() => undefined);
  }
}
