import { describe, expect, it } from 'vitest';
import { dateStamp } from '../../src/app/lib/download';
import { filterQa, sortAndFilterLog, validateExtraKey } from '../../src/app/lib/filters';
import { displayDomain, errorMessage, formatBytes, formatDateTime, parseList, safeHttpUrl } from '../../src/app/lib/format';
import type { LogEntry, QaEntry } from '../../src/shared/types';

describe('format helpers', () => {
  it('formats en-IN date and 24h time', () => {
    const text = formatDateTime(new Date(2026, 11, 5, 14, 5).toISOString());
    expect(text).toMatch(/5 Dec 2026/);
    expect(text).toMatch(/14:05/);
  });

  it('returns a dash for invalid dates', () => {
    expect(formatDateTime('not a date')).toBe('—');
  });

  it('strips a leading www.', () => {
    expect(displayDomain('www.naukri.com')).toBe('naukri.com');
    expect(displayDomain('careers.www.io')).toBe('careers.www.io');
  });

  it('formats byte sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(245_760)).toBe('240 KB');
    expect(formatBytes(1_258_291)).toBe('1.2 MB');
  });

  it('parses comma-separated lists', () => {
    expect(parseList(' Pune, Bengaluru ,, Remote ')).toEqual(['Pune', 'Bengaluru', 'Remote']);
    expect(parseList('')).toEqual([]);
  });

  it('extracts error messages', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage(42, 'fallback')).toBe('fallback');
  });

  it('only allows http(s) links', () => {
    expect(safeHttpUrl('https://jobs.example.com/a')).toBe('https://jobs.example.com/a');
    expect(safeHttpUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeHttpUrl('not a url')).toBeUndefined();
  });

  it('builds a local YYYY-MM-DD stamp', () => {
    expect(dateStamp(new Date(2026, 0, 9))).toBe('2026-01-09');
  });
});

describe('filterQa', () => {
  const qa: QaEntry[] = [
    { id: 'a', label_variants: ['Notice period?', 'How soon can you join?'], answer: '30 days', type: 'text' },
    { id: 'b', label_variants: ['Expected CTC'], answer: '18 LPA', type: 'number' },
  ];

  it('returns everything for an empty query', () => {
    expect(filterQa(qa, '  ')).toHaveLength(2);
  });

  it('matches any label variant, case-insensitively', () => {
    expect(filterQa(qa, 'JOIN').map((e) => e.id)).toEqual(['a']);
  });

  it('matches the answer', () => {
    expect(filterQa(qa, 'lpa').map((e) => e.id)).toEqual(['b']);
  });
});

describe('sortAndFilterLog', () => {
  const log: LogEntry[] = [
    { id: '1', url: 'https://a.com/x', domain: 'a.com', title: 'Old', date: '2026-12-01T10:00:00.000Z', filled: 3 },
    { id: '2', url: 'https://b.com/y', domain: 'b.com', title: 'New role', date: '2026-12-05T10:00:00.000Z', filled: 8 },
  ];

  it('sorts newest first without mutating the input', () => {
    expect(sortAndFilterLog(log, '').map((e) => e.id)).toEqual(['2', '1']);
    expect(log[0].id).toBe('1');
  });

  it('filters by domain or title', () => {
    expect(sortAndFilterLog(log, 'a.com').map((e) => e.id)).toEqual(['1']);
    expect(sortAndFilterLog(log, 'role').map((e) => e.id)).toEqual(['2']);
  });
});

describe('validateExtraKey', () => {
  it('accepts catalog-style keys', () => {
    expect(validateExtraKey('pan_number', {})).toBeNull();
    expect(validateExtraKey('languages[0].name', {})).toBeNull();
  });

  it('rejects empty, malformed, reserved and duplicate keys', () => {
    expect(validateExtraKey('', {})).not.toBeNull();
    expect(validateExtraKey('has space', {})).not.toBeNull();
    expect(validateExtraKey('x'.repeat(81), {})).not.toBeNull();
    expect(validateExtraKey('__proto__', {})).not.toBeNull();
    expect(validateExtraKey('pan_number', { pan_number: 'X' })).not.toBeNull();
  });
});
