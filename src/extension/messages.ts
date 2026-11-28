import type { PageSnapshot, Source } from '../core/types';
import type { VoiceState } from '../core/pointer';

export type ToContent =
  | { type: 'extract' }
  | { type: 'point'; id: number; say: string; source: Source; rerouted?: boolean; label?: string }
  | { type: 'clear' }
  | { type: 'buddy' }
  | { type: 'voice'; state: VoiceState }
  | { type: 'say'; text: string; source: Source }
  | { type: 'answer'; id: number | null; text: string; source: Source; label?: string };

export type FromContent =
  | { type: 'target-clicked' }
  | { type: 'reject' }
  | { type: 'done' }
  | { type: 'ptt'; down: boolean };

export type ExtractReply = { ok: true; snapshot: PageSnapshot } | { ok: false; error: string };
export type PointReply = { ok: true } | { ok: false; error: string };
