/**
 * Resume variants: file bytes in the EXTENSION's IndexedDB (popup/options
 * origin), metadata in chrome.storage.local so content scripts can list names.
 * Files never leave this computer and are never put into a page's file input.
 */
import { newId } from './profile';
import { loadResumeMetas, saveResumeMetas } from './storage';
import { MAX_RESUMES, type ResumeMeta } from './types';

const DB_NAME = 'jaf-resumes';
const STORE_NAME = 'files';
export const MAX_RESUME_BYTES = 10 * 1024 * 1024;
export const RESUME_ACCEPT = '.pdf,.doc,.docx,.rtf,.txt,.odt';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE_NAME, mode);
      const req = run(t.objectStore(STORE_NAME));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

/** Store a new resume variant; throws a user-readable Error when not allowed. */
export async function addResume(name: string, file: File): Promise<ResumeMeta> {
  const metas = await loadResumeMetas();
  if (metas.length >= MAX_RESUMES) throw new Error(`You can keep up to ${MAX_RESUMES} resume variants.`);
  if (file.size > MAX_RESUME_BYTES) throw new Error('Resume files must be 10 MB or smaller.');
  const meta: ResumeMeta = {
    id: newId(),
    name: name.trim().slice(0, 60) || file.name,
    fileName: file.name.slice(0, 200),
    size: file.size,
    type: file.type || 'application/octet-stream',
    addedAt: new Date().toISOString(),
  };
  await tx('readwrite', (s) => s.put(file, meta.id));
  await saveResumeMetas([...metas, meta]);
  return meta;
}

export async function getResumeBlob(id: string): Promise<Blob | undefined> {
  const v = await tx<unknown>('readonly', (s) => s.get(id));
  return v instanceof Blob ? v : undefined;
}

export async function renameResume(id: string, name: string): Promise<void> {
  const metas = await loadResumeMetas();
  await saveResumeMetas(metas.map((m) => (m.id === id ? { ...m, name: name.trim().slice(0, 60) || m.name } : m)));
}

export async function deleteResume(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
  await saveResumeMetas((await loadResumeMetas()).filter((m) => m.id !== id));
}
