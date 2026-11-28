import type { PageSnapshot, Source } from '../core/types';

export type ToContent =
  | { type: 'extract' }
  | { type: 'point'; id: number; say: string; source: Source; rerouted?: boolean }
  | { type: 'clear' };

export type FromContent =
  | { type: 'target-clicked' }
  | { type: 'reject' }
  | { type: 'done' };

export type ExtractReply = { ok: true; snapshot: PageSnapshot } | { ok: false; error: string };
export type PointReply = { ok: true } | { ok: false; error: string };
