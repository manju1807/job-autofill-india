import type { LogEntry, QaEntry } from '../../shared/types';

const EXTRA_KEY_RE = /^[\w.[\]-]{1,80}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const norm = (s: string) => s.toLowerCase();

/** Q&A entries whose label variants or answer contain `query` (case-insensitive). */
export function filterQa(entries: readonly QaEntry[], query: string): QaEntry[] {
  const q = norm(query.trim());
  if (!q) return [...entries];
  return entries.filter((e) => e.label_variants.some((v) => norm(v).includes(q)) || norm(e.answer).includes(q));
}

/** Log entries newest first, optionally filtered by domain / title / url. */
export function sortAndFilterLog(entries: readonly LogEntry[], query: string): LogEntry[] {
  const q = norm(query.trim());
  const matches = q
    ? entries.filter((e) => [e.domain, e.title, e.url].some((f) => norm(String(f ?? '')).includes(q)))
    : [...entries];
  return matches.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

/**
 * Validate a new "Other saved fields" key.
 * @returns an error message, or null when the key can be added.
 */
export function validateExtraKey(key: string, existing: Readonly<Record<string, string>>): string | null {
  if (!key) return 'Enter a field key.';
  if (!EXTRA_KEY_RE.test(key)) return 'Keys may only use letters, digits, _ . - [ ] (max 80).';
  if (FORBIDDEN_KEYS.has(key)) return 'That key is reserved.';
  if (Object.prototype.hasOwnProperty.call(existing, key)) return `"${key}" is already saved.`;
  return null;
}
