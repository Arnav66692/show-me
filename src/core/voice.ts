import type { Source } from './types';

interface AudioSession {
  prompt: (input: unknown) => Promise<string>;
  destroy: () => void;
}
interface LM {
  availability: (o: object) => Promise<string>;
  create: (o: object) => Promise<AudioSession>;
}

const AUDIO_OPTS = { expectedInputs: [{ type: 'audio' }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
const TRANSCRIBE = 'Write down exactly what the person says in this recording. Reply with only their words, no quotes and no notes.';

export type CloudTranscriber = (audio: Blob) => Promise<string>;

export interface Heard {
  text: string;
  source: Source;
}

export const MIN_RECORD_MS = 500;
export const MIN_BYTES = 2000;
export const SILENCE_PEAK = 0.02;

export type RecordingProblem = 'too_short' | 'silent' | null;

export function checkRecording(bytes: number, ms: number, peak: number | null): RecordingProblem {
  if (ms < MIN_RECORD_MS) return 'too_short';
  if (peak !== null && peak < SILENCE_PEAK) return 'silent';
  if (bytes < MIN_BYTES) return 'too_short';
  return null;
}

export const PROBLEM_TEXT: Record<Exclude<RecordingProblem, null>, string> = {
  too_short: 'I did not catch that. Keep holding the button the whole time you talk.',
  silent: 'I could not hear anything. Check that the right microphone is on, then try again.',
};

export class RecordingError extends Error {}

export class Recorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private starting: Promise<void> | null = null;
  private startedAt = 0;
  private peak = 0;
  private meterRan = false;
  private meter: { ctx: AudioContext; timer: ReturnType<typeof setInterval> } | null = null;

  start(): Promise<void> {
    if (this.starting) return this.starting;
    this.starting = this.open();
    return this.starting;
  }

  private async open(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    this.chunks = [];
    this.peak = 0;
    this.meterRan = false;
    this.recorder = new MediaRecorder(this.stream, { mimeType: 'audio/webm' });
    this.recorder.ondataavailable = (e) => {
      if (e.data.size) this.chunks.push(e.data);
    };
    this.recorder.start(250);
    this.startedAt = performance.now();
    this.watchLevel(this.stream);
  }

  private watchLevel(stream: MediaStream) {
    try {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      void ctx.resume().catch(() => undefined);
      const timer = setInterval(() => {
        if (ctx.state !== 'running') return;
        this.meterRan = true;
        analyser.getFloatTimeDomainData(data);
        for (const v of data) this.peak = Math.max(this.peak, Math.abs(v));
      }, 60);
      this.meter = { ctx, timer };
    } catch {
      this.meterRan = false;
    }
  }

  async stop(): Promise<Blob> {
    const starting = this.starting;
    if (!starting) throw new RecordingError(PROBLEM_TEXT.too_short);
    await starting;
    const held = performance.now() - this.startedAt;
    if (held < MIN_RECORD_MS) await new Promise((r) => setTimeout(r, MIN_RECORD_MS - held));
    const rec = this.recorder;
    const blob = await new Promise<Blob>((resolve) => {
      if (!rec) return resolve(new Blob());
      rec.onstop = () => resolve(new Blob(this.chunks, { type: 'audio/webm' }));
      rec.stop();
    });
    const ms = performance.now() - this.startedAt;
    if (this.meter) {
      clearInterval(this.meter.timer);
      void this.meter.ctx.close();
      this.meter = null;
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.recorder = null;
    this.starting = null;
    const problem = checkRecording(blob.size, held < MIN_RECORD_MS ? held : ms, this.meterRan ? this.peak : null);
    if (problem) throw new RecordingError(PROBLEM_TEXT[problem]);
    return blob;
  }

  get active(): boolean {
    return this.starting !== null;
  }
}

export function cleanTranscript(raw: string): string {
  return raw.replace(/^["'\s]+|["'\s]+$/g, '').replace(/\s+/g, ' ').trim();
}

export async function transcribe(audio: Blob, cloud?: CloudTranscriber): Promise<Heard> {
  const lm = (globalThis as { LanguageModel?: LM }).LanguageModel;
  if (lm && (await lm.availability(AUDIO_OPTS)) === 'available') {
    const s = await lm.create(AUDIO_OPTS);
    try {
      const raw = await s.prompt([{ role: 'user', content: [{ type: 'text', value: TRANSCRIBE }, { type: 'audio', value: audio }] }]);
      const text = cleanTranscript(raw);
      if (text) return { text, source: 'on_device' };
    } catch (err) {
      if (!cloud) throw err;
    } finally {
      s.destroy();
    }
  }
  if (!cloud) throw new Error('I could not hear that. Try typing it instead.');
  return { text: cleanTranscript(await cloud(audio)), source: 'in_cloud' };
}

declare const __SILENT__: boolean;

export function speak(text: string): void {
  if ((typeof __SILENT__ !== 'undefined' && __SILENT__) || !('speechSynthesis' in globalThis)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  const local = voices.find((v) => v.localService && /samantha|ava|allison|karen|daniel/i.test(v.name)) ?? voices.find((v) => v.localService);
  if (local) u.voice = local;
  u.rate = 0.95;
  speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in globalThis) speechSynthesis.cancel();
}

export interface HotkeyHandlers {
  onStart: () => void;
  onStop: () => void;
}

export function bindPushToTalk(target: Window, h: HotkeyHandlers): () => void {
  let held = false;
  const down = (e: KeyboardEvent) => {
    if (held || !(e.ctrlKey && e.altKey)) return;
    held = true;
    e.preventDefault();
    h.onStart();
  };
  const up = (e: KeyboardEvent) => {
    if (!held || (e.ctrlKey && e.altKey)) return;
    held = false;
    h.onStop();
  };
  const blur = () => {
    if (!held) return;
    held = false;
    h.onStop();
  };
  target.addEventListener('keydown', down, true);
  target.addEventListener('keyup', up, true);
  target.addEventListener('blur', blur);
  return () => {
    target.removeEventListener('keydown', down, true);
    target.removeEventListener('keyup', up, true);
    target.removeEventListener('blur', blur);
  };
}

const QUESTION = /^(what|wat|whats|what's|wht|why|how (much|many|long|does|is|are)|who|when|where|which|is|are|does|explain|tell me about|define|meaning of)\b/i;
const TASK = /\b(how do i|how can i|how to|help me|show me|i want to|i need to|take me|walk me)\b/i;

export function isQuestion(text: string): boolean {
  const t = text.trim();
  if (TASK.test(t)) return false;
  return QUESTION.test(t) || t.endsWith('?');
}
