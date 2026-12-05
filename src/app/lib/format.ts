const DATE_TIME = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const DATE_ONLY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function toDate(iso: string): Date | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "5 Dec 2026, 14:05" (en-IN, local time); "—" for invalid input. */
export function formatDateTime(iso: string): string {
  const d = toDate(iso);
  return d ? DATE_TIME.format(d) : '—';
}

/** "5 Dec 2026" (en-IN, local time); "—" for invalid input. */
export function formatDate(iso: string): string {
  const d = toDate(iso);
  return d ? DATE_ONLY.format(d) : '—';
}

/** Hostname without a leading "www.". */
export function displayDomain(domain: string): string {
  return domain.replace(/^www\./i, '');
}

/** Human file size: "512 B", "240 KB", "1.2 MB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Readable message from anything thrown. */
export function errorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}

/** "Pune, Bengaluru ,, Remote" → ["Pune", "Bengaluru", "Remote"]. */
export function parseList(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** `url` if it is an http(s) URL, otherwise undefined (blocks javascript:, data:, …). */
export function safeHttpUrl(url: string): string | undefined {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:' ? url : undefined;
  } catch {
    return undefined;
  }
}
