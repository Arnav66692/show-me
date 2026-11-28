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

export class Recorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream, { mimeType: 'audio/webm' });
    this.recorder.ondataavailable = (e) => {
      if (e.data.size) this.chunks.push(e.data);
    };
    this.recorder.start();
  }

  stop(): Promise<Blob> {
    const rec = this.recorder;
    if (!rec) return Promise.resolve(new Blob());
    return new Promise((resolve) => {
      rec.onstop = () => {
        this.stream?.getTracks().forEach((t) => t.stop());
        this.stream = null;
        this.recorder = null;
        resolve(new Blob(this.chunks, { type: 'audio/webm' }));
      };
      rec.stop();
    });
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
    } finally {
      s.destroy();
    }
  }
  if (!cloud) throw new Error('I could not hear that. Try typing it instead.');
  return { text: cleanTranscript(await cloud(audio)), source: 'in_cloud' };
}

export function speak(text: string): void {
  if (!('speechSynthesis' in globalThis)) return;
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

const QUESTION = /^(what|why|how (much|many|long|does|do|is|are)|who|when|where|which|is|are|does|do|can i know|explain|tell me about)\b/i;

export function isQuestion(text: string): boolean {
  return QUESTION.test(text.trim()) && !/\b(how do i|how can i|help me|show me|i want to|i need to)\b/i.test(text);
}
