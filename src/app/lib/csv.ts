import type { LogEntry } from '../../shared/types';

/** Characters that make spreadsheet apps treat a cell as a formula. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
/** Characters that force a cell to be quoted (RFC 4180). */
const NEEDS_QUOTES = /[",\r\n]/;

/** Columns of the applications export, in order. */
export const LOG_CSV_COLUMNS = ['date', 'domain', 'title', 'url', 'filled'] as const;

/**
 * Encode one CSV cell (RFC 4180).
 * - Strings starting with = + - @ (or tab / CR) get a leading single quote so
 *   Excel / Sheets never evaluate them as formulas (CSV formula injection).
 * - Cells containing a comma, quote or line break are wrapped in quotes,
 *   with embedded quotes doubled.
 * Numbers and booleans are written as-is; null / undefined become empty.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  let text = String(value);
  if (FORMULA_PREFIX.test(text)) text = `'${text}`;
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Build a CSV document (CRLF line endings, header row first). */
export function buildCsv(header: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n') + '\r\n';
}

/** CSV of the application log with columns date,domain,title,url,filled. */
export function logToCsv(entries: readonly LogEntry[]): string {
  return buildCsv(
    LOG_CSV_COLUMNS,
    entries.map((e) => [e.date, e.domain, e.title, e.url, Number.isFinite(e.filled) ? e.filled : 0]),
  );
}
