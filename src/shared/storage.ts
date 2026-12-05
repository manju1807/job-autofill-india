/**
 * Typed wrappers around chrome.storage.local. No sync storage, no network.
 * Writes that read-modify-write go through one queue so concurrent updates
 * (popup + panel + log) never overwrite each other within a context.
 */
import { mergeProfile, newId, sanitizeQaBank } from './profile';
import { pageKey } from './url';
import { STORE, type LogEntry, type Profile, type QaEntry, type ResumeMeta } from './types';

const MAX_LOG = 3000;

let queue: Promise<unknown> = Promise.resolve();
/** Serialise read-modify-write operations. */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn);
  queue = run.catch(() => undefined);
  return run;
}

async function getKey<T>(key: string): Promise<T | undefined> {
  const d = await chrome.storage.local.get(key);
  return d[key] as T | undefined;
}

export async function loadProfile(): Promise<Profile> {
  return mergeProfile(await getKey<unknown>(STORE.profile));
}

export async function saveProfile(p: Profile): Promise<void> {
  await chrome.storage.local.set({ [STORE.profile]: p });
}

export async function loadQa(): Promise<QaEntry[]> {
  return sanitizeQaBank(await getKey<unknown>(STORE.qa));
}

export async function saveQa(qa: QaEntry[]): Promise<void> {
  await chrome.storage.local.set({ [STORE.qa]: qa });
}

/** Apply `update` to the stored Q&A bank atomically (within this context). */
export function updateQa(update: (qa: QaEntry[]) => QaEntry[]): Promise<QaEntry[]> {
  return serial(async () => {
    const next = update(await loadQa());
    await saveQa(next);
    return next;
  });
}

export async function loadLog(): Promise<LogEntry[]> {
  const raw = await getKey<unknown>(STORE.log);
  return Array.isArray(raw) ? (raw.filter((e) => e && typeof e === 'object') as LogEntry[]) : [];
}

export function clearLog(): Promise<void> {
  return serial(() => chrome.storage.local.set({ [STORE.log]: [] }));
}

/** Append a log entry for `url`; returns the new entry. */
export function appendLog(url: string, title: string, now = new Date()): Promise<LogEntry> {
  return serial(async () => {
    const key = pageKey(url);
    let domain = '';
    try { domain = new URL(url).hostname; } catch { domain = ''; }
    const entry: LogEntry = { id: newId(), url: key, domain, title: title.slice(0, 200), date: now.toISOString(), filled: 0 };
    const log = await loadLog();
    await chrome.storage.local.set({ [STORE.log]: [...log, entry].slice(-MAX_LOG) });
    return entry;
  });
}

export function updateLogFilled(id: string, filled: number): Promise<void> {
  return serial(async () => {
    const log = await loadLog();
    await chrome.storage.local.set({ [STORE.log]: log.map((e) => (e.id === id ? { ...e, filled } : e)) });
  });
}

/** Entries logged for the same page key, oldest first. */
export async function previousVisits(url: string): Promise<LogEntry[]> {
  const key = pageKey(url);
  return (await loadLog()).filter((e) => pageKey(e.url) === key);
}

/** Count of log entries made today (local time). */
export function countToday(log: LogEntry[], now = new Date()): number {
  const day = now.toDateString();
  return log.filter((e) => new Date(e.date).toDateString() === day).length;
}

export async function loadResumeMetas(): Promise<ResumeMeta[]> {
  const raw = await getKey<unknown>(STORE.resumes);
  return Array.isArray(raw) ? (raw as ResumeMeta[]) : [];
}

export async function saveResumeMetas(list: ResumeMeta[]): Promise<void> {
  await chrome.storage.local.set({ [STORE.resumes]: list });
}

export async function getResumeChoice(domain: string): Promise<string | undefined> {
  const map = (await getKey<Record<string, string>>(STORE.resumeByDomain)) || {};
  return Object.prototype.hasOwnProperty.call(map, domain) ? map[domain] : undefined;
}

export function setResumeChoice(domain: string, resumeId: string): Promise<void> {
  return serial(async () => {
    const map = (await getKey<Record<string, string>>(STORE.resumeByDomain)) || {};
    await chrome.storage.local.set({ [STORE.resumeByDomain]: { ...map, [domain]: resumeId } });
  });
}
