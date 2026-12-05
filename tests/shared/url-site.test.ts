/** Log keys never keep secrets; shared hosting is not "same site". */
import { describe, expect, it } from 'vitest';
import { pageKey } from '@/shared/url';

describe('pageKey', () => {
  it('keeps Greenhouse token but drops tokens elsewhere', () => {
    expect(pageKey('https://boards.greenhouse.io/embed/job_app?token=123&utm_source=x')).toBe('https://boards.greenhouse.io/embed/job_app?token=123');
    expect(pageKey('https://careers.acme.com/apply?token=SECRET&jobId=9')).toBe('https://careers.acme.com/apply?jobId=9');
  });
  it('drops generic id/pid params', () => {
    expect(pageKey('https://acme.com/apply?id=abc&pid=7')).toBe('https://acme.com/apply');
  });
});
