/**
 * Tiny external store for the in-page panel (top frame). The non-React
 * controller writes; the React panel reads via useSyncExternalStore.
 */
import type { ResumeMeta } from '@/shared/types';
import type { Progress, Row } from '../types';

export interface PanelState {
  fab: boolean;
  open: boolean;
  sessionId: string | null;
  /** rows keyed `${frameId}:${id}`, in arrival order */
  rows: ReadonlyMap<string, Row>;
  progress: Progress | null;
  /** true while the top frame is still filling */
  filling: boolean;
  /** ISO date of the last earlier application on this page */
  duplicateOf: string | null;
  today: number;
  resumes: readonly ResumeMeta[];
  resumeChoice: string | null;
  /** row keys with an answer being applied */
  pending: ReadonlySet<string>;
}

export const INITIAL_STATE: PanelState = {
  fab: false,
  open: false,
  sessionId: null,
  rows: new Map(),
  progress: null,
  filling: false,
  duplicateOf: null,
  today: 0,
  resumes: [],
  resumeChoice: null,
  pending: new Set(),
};

export interface Store<S> {
  get: () => S;
  set: (patch: Partial<S> | ((s: S) => Partial<S>)) => void;
  subscribe: (fn: () => void) => () => void;
}

export function createStore<S extends object>(initial: S): Store<S> {
  let state = initial;
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set: (patch) => {
      const next = typeof patch === 'function' ? patch(state) : patch;
      state = { ...state, ...next };
      subs.forEach((fn) => fn());
    },
    subscribe: (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export const rowKey = (r: Pick<Row, 'id' | 'frameId'>): string => `${r.frameId ?? 0}:${r.id}`;

export type AnswerOutcome = { ok: true; learned: boolean } | { ok: false; reason: string };

export interface PanelActions {
  /** FAB click / shortcut: start a fill run in every frame */
  trigger: () => void;
  dismiss: () => void;
  closeSheet: () => void;
  /** fill an amber row with the user's answer (learned into the Q&A bank unless per-job) */
  answer: (row: Row, answer: string) => Promise<AnswerOutcome>;
  flash: (row: Row) => void;
  approveFrame: (row: Row) => void;
  chooseResume: (id: string) => void;
  openResumes: () => void;
}
