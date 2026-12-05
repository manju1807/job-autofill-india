/**
 * Top-frame controller: owns the review session (rows from every frame), the
 * application log entry, learned answers, and the lazily mounted React panel.
 */
import { learnAnswer, normalize } from '@/shared/matching';
import { appendLog, countToday, getResumeChoice, loadLog, loadResumeMetas, previousVisits, setResumeChoice, updateLogFilled, updateQa } from '@/shared/storage';
import { STORE } from '@/shared/types';
import { pageKey } from '@/shared/url';
import { applyAnswerQueued, flashField } from './engine/run';
import type { ApplyResult, FramePayload, Progress, Row, WorkerMessage } from './types';
import { INITIAL_STATE, createStore, rowKey, type AnswerOutcome, type PanelActions, type PanelState } from './panel/store';

const TOP_RUN_FALLBACK_MS = 60_000;
const LOG_DEBOUNCE_MS = 600;
const ACCEPTED_SESSIONS = 4;
/** A reload / re-press on the same page within this window reuses its log entry. */
const SAME_VISIT_MS = 2 * 60 * 60 * 1000;
const MAX_ROWS = 400;

export const store = createStore<PanelState>(INITIAL_STATE);

export function send<T = unknown>(msg: WorkerMessage): Promise<T | undefined> {
  try {
    return chrome.runtime.sendMessage(msg).catch(() => undefined) as Promise<T | undefined>;
  } catch {
    return Promise.resolve(undefined); // extension reloaded: this copy is orphaned
  }
}

// ── Session bookkeeping (not rendered) ──────────────────────────────────
let accept: string[] = [];
let logId: string | null = null;
let loggedThisPage: { key: string; id: string; duplicateOf: string | null } | null = null;
let logTimer: ReturnType<typeof setTimeout> | undefined;
let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
/** rows of the previous run by label, so "Fill remaining" keeps what was filled */
let previousByLabel = new Map<string, Row[]>();
/** frames that sent rows for the current run but no "done" yet (0 = top) */
let busyFrames = new Set<number>();

const syncFilling = (): void => {
  const filling = busyFrames.size > 0;
  if (store.get().filling !== filling) store.set({ filling });
};

/** True while any frame of the current run is still filling (blocks a second run). */
export const sessionBusy = (): boolean => busyFrames.size > 0;

const labelKey = (frameId: number, label: string): string => `${frameId}|${normalize(label)}`;

// ── Panel mount (React is loaded only when first needed) ───────────────
let mounting: Promise<void> | null = null;
function ensureMounted(): Promise<void> {
  if (!mounting) {
    mounting = import('./panel/mount').then((m) => m.mountPanel(store, actions)).catch(() => {
      mounting = null;
    });
  }
  return mounting;
}

export function showButton(): void {
  if (!store.get().fab) store.set({ fab: true });
  void ensureMounted();
}

async function refreshSideData(): Promise<void> {
  const [log, resumes, choice] = await Promise.all([loadLog(), loadResumeMetas(), getResumeChoice(location.hostname)]);
  const valid = choice && resumes.some((r) => r.id === choice) ? choice : resumes[0]?.id ?? null;
  store.set({ today: countToday(log), resumes, resumeChoice: valid });
}

/**
 * One log entry per visit: pressing again, reloading, or the next step of the same
 * page within SAME_VISIT_MS updates that entry instead of logging a "new" application.
 */
async function logApplication(): Promise<void> {
  const key = pageKey(location.href);
  if (loggedThisPage?.key !== key) {
    const prev = await previousVisits(location.href);
    const last = prev.length ? prev[prev.length - 1] : undefined;
    const recent = !!last && Date.now() - new Date(last.date).getTime() < SAME_VISIT_MS;
    const earlier = recent ? prev.slice(0, -1) : prev;
    const duplicateOf = earlier.length ? earlier[earlier.length - 1].date : null;
    const id = recent && last ? last.id : (await appendLog(location.href, document.title)).id;
    loggedThisPage = { key, id, duplicateOf };
  }
  logId = loggedThisPage.id;
  store.set({ duplicateOf: loggedThisPage.duplicateOf });
}

export function startSession(sessionId: string): void {
  // Frames still busy with the previous run report under the old id: keep accepting it.
  accept = [...accept, sessionId].slice(-ACCEPTED_SESSIONS);
  previousByLabel = new Map();
  for (const r of store.get().rows.values()) {
    const k = labelKey(r.frameId ?? 0, r.label);
    previousByLabel.set(k, [...(previousByLabel.get(k) || []), r]);
  }
  busyFrames = new Set([0]);
  store.set({ fab: true, open: true, sessionId, rows: new Map(), progress: null, filling: true, pending: new Set() });
  void ensureMounted();
  logApplication().then(refreshSideData).catch(() => undefined);
  clearTimeout(fallbackTimer);
  fallbackTimer = setTimeout(() => {
    if (store.get().sessionId !== sessionId) return;
    busyFrames = new Set(); // a frame that never reported "done" (crashed / navigated away)
    syncFilling();
  }, TOP_RUN_FALLBACK_MS);
}

/** A field we filled last run now reads "already filled": keep showing what we filled. */
function carryOver(r: Row): Row {
  if (r.status !== 'grey') return r;
  const k = labelKey(r.frameId ?? 0, r.label);
  const list = previousByLabel.get(k);
  const prev = list?.shift();
  if (!prev || !(prev.status === 'green' || prev.review)) return r;
  return { ...prev, id: r.id, frameId: r.frameId };
}

export function addRows(sessionId: string, frameId: number, rows: readonly Row[], done: boolean): void {
  if (!accept.includes(sessionId)) return;
  if (sessionId === store.get().sessionId) {
    if (done) busyFrames.delete(frameId);
    else busyFrames.add(frameId);
  }
  store.set((s) => {
    const next = new Map(s.rows);
    if (rows.length && !rows.some((r) => r.frameGate)) next.delete(`${frameId}:frame`);
    for (const r of rows) {
      if (next.size >= MAX_ROWS) break;
      const withFrame = carryOver({ ...r, frameId });
      next.set(rowKey(withFrame), withFrame);
    }
    return { rows: next };
  });
  syncFilling();
  scheduleLogUpdate();
}

export function setProgress(p: Progress): void {
  store.set({ progress: p });
}

function scheduleLogUpdate(): void {
  clearTimeout(logTimer);
  logTimer = setTimeout(() => {
    if (!logId) return;
    const count = [...store.get().rows.values()].filter((r) => r.status === 'green' || r.review).length;
    void updateLogFilled(logId, count);
  }, LOG_DEBOUNCE_MS);
}

function toFrame<T>(frameId: number, payload: FramePayload): Promise<T | undefined> {
  return send<T>({ type: 'JAF_TO_FRAME', frameId, payload });
}

function setPending(key: string, on: boolean): void {
  store.set((s) => {
    const next = new Set(s.pending);
    if (on) next.add(key);
    else next.delete(key);
    return { pending: next };
  });
}

async function answer(row: Row, value: string): Promise<AnswerOutcome> {
  const text = value.trim();
  const key = rowKey(row);
  if (!text) return { ok: false, reason: 'Type an answer first' };
  if (store.get().pending.has(key)) return { ok: false, reason: 'Still applying the previous answer' };
  const sessionId = store.get().sessionId;
  setPending(key, true);
  try {
    const frameId = row.frameId ?? 0;
    const res = frameId === 0
      ? await applyAnswerQueued(row.id, text)
      : await toFrame<ApplyResult>(frameId, { type: 'JAF_APPLY_ANSWER', fieldId: row.id, answer: text });
    if (!res?.ok) return { ok: false, reason: res?.reason || 'Could not fill — try another wording' };
    // Per-job answers (cover letter, expected CTC) are not learned: the default stays the default.
    const learned = !row.review && !row.sensitive;
    if (learned) {
      // Learn under the field's full label (row labels are shortened for display).
      try {
        await updateQa((qa) => learnAnswer(qa, res.label || row.label, text, res.type || row.type));
      } catch (e) {
        return { ok: false, reason: `Filled, but the answer could not be saved: ${e instanceof Error ? e.message : String(e)}` };
      }
    }
    if (store.get().sessionId === sessionId) {
      store.set((s) => {
        const next = new Map(s.rows);
        next.set(key, { ...row, status: 'green', review: false, answer: (res.answer || text).slice(0, 4000), source: 'you', reason: undefined });
        return { rows: next };
      });
      scheduleLogUpdate();
    }
    return { ok: true, learned };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  } finally {
    setPending(key, false);
  }
}

/** Forget the current review (Dismiss, or SPA navigation to another page). */
function resetSession(): void {
  accept = [];
  busyFrames = new Set();
  previousByLabel = new Map();
  store.set({ open: false, sessionId: null, rows: new Map(), progress: null, filling: false, pending: new Set(), duplicateOf: null });
}

/** SPA navigation: rows and the banner belong to the previous page; detection decides the button. */
export function onNavigate(): void {
  loggedThisPage = null;
  if (sessionBusy()) return; // let the running fill finish; its rows still apply
  resetSession();
  store.set({ fab: false });
}

export const actions: PanelActions = {
  trigger: () => void send({ type: 'JAF_TRIGGER' }),
  dismiss: resetSession,
  closeSheet: () => store.set({ open: false }),
  answer,
  flash: (row) => {
    const frameId = row.frameId ?? 0;
    if (frameId === 0) flashField(row.id);
    else void toFrame(frameId, { type: 'JAF_FLASH', fieldId: row.id });
  },
  approveFrame: (row) => {
    const sessionId = store.get().sessionId;
    if (sessionId && row.frameId) void toFrame(row.frameId, { type: 'JAF_FILL_FRAME', sessionId });
  },
  chooseResume: (id) => {
    store.set({ resumeChoice: id });
    void setResumeChoice(location.hostname, id);
  },
  openResumes: () => void send({ type: 'JAF_OPEN_OPTIONS', tab: 'resumes' }),
};

/** Top-frame setup: keep the resume list / pace badge current. */
export function initTop(): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[STORE.resumes] || changes[STORE.log]) void refreshSideData().catch(() => undefined);
  });
}
