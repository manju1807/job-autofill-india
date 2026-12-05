import { describe, expect, it } from 'vitest';
import { buildCsv, escapeCsvCell, logToCsv } from '../../src/app/lib/csv';
import type { LogEntry } from '../../src/shared/types';

describe('escapeCsvCell', () => {
  it('leaves plain text untouched', () => {
    expect(escapeCsvCell('Software Engineer')).toBe('Software Engineer');
  });

  it('quotes cells containing commas', () => {
    expect(escapeCsvCell('Pune, India')).toBe('"Pune, India"');
  });

  it('doubles embedded quotes and wraps the cell', () => {
    expect(escapeCsvCell('He said "hi"')).toBe('"He said ""hi"""');
  });

  it('quotes cells containing line breaks', () => {
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(escapeCsvCell('line1\r\nline2')).toBe('"line1\r\nline2"');
  });

  it.each(['=SUM(A1:A2)', '+91 98', '-1+1', '@cmd', '\tx'])('neutralises formula-like cell %j', (input) => {
    expect(escapeCsvCell(input).replace(/^"/, '').startsWith("'")).toBe(true);
  });

  it('neutralises and quotes a formula that also contains a comma', () => {
    expect(escapeCsvCell('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
  });

  it('writes numbers verbatim, including negatives', () => {
    expect(escapeCsvCell(12)).toBe('12');
    expect(escapeCsvCell(-3)).toBe('-3');
  });

  it('writes null and undefined as empty cells', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
  });
});

describe('buildCsv', () => {
  it('joins rows with CRLF and ends with a newline', () => {
    expect(buildCsv(['a', 'b'], [[1, 'x,y']])).toBe('a,b\r\n1,"x,y"\r\n');
  });

  it('returns only the header for no rows', () => {
    expect(buildCsv(['a'], [])).toBe('a\r\n');
  });
});

describe('logToCsv', () => {
  const entry: LogEntry = {
    id: '1',
    url: 'https://jobs.example.com/apply?jobid=7',
    domain: 'jobs.example.com',
    title: 'Backend Engineer, Payments',
    date: '2026-12-05T08:35:00.000Z',
    filled: 14,
  };

  it('emits the date,domain,title,url,filled columns', () => {
    const lines = logToCsv([entry]).split('\r\n');
    expect(lines[0]).toBe('date,domain,title,url,filled');
    expect(lines[1]).toBe(
      '2026-12-05T08:35:00.000Z,jobs.example.com,"Backend Engineer, Payments",https://jobs.example.com/apply?jobid=7,14',
    );
  });

  it('guards against hostile page titles', () => {
    const csv = logToCsv([{ ...entry, title: '=cmd|"/c calc"!A1' }]);
    expect(csv).toContain(`"'=cmd|""/c calc""!A1"`);
  });

  it('writes 0 when filled is not a finite number', () => {
    const csv = logToCsv([{ ...entry, filled: Number.NaN }]);
    expect(csv.split('\r\n')[1].endsWith(',0')).toBe(true);
  });
});
