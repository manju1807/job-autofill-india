// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { siteOf } from '@/content/engine/run';

describe('siteOf', () => {
  it('treats shared-hosting subdomains as different sites', () => {
    expect(siteOf('acme.github.io')).toBe('acme.github.io');
    expect(siteOf('evil.github.io')).not.toBe(siteOf('acme.github.io'));
    expect(siteOf('bucket.s3.amazonaws.com')).toBe('bucket.s3.amazonaws.com');
  });
  it('groups normal subdomains and ccTLD second levels', () => {
    expect(siteOf('careers.acme.com')).toBe('acme.com');
    expect(siteOf('jobs.acme.co.in')).toBe('acme.co.in');
  });
});

import { isSensitiveKey } from '@/content/engine/run';

describe('isSensitiveKey', () => {
  it('flags government IDs and bank details, not words that merely contain them', () => {
    for (const k of ['pan_number', 'aadhaar_number', 'passport_number', 'uan_number', 'bank_account_number', 'ifsc_code', 'pan']) expect(isSensitiveKey(k)).toBe(true);
    for (const k of ['current_company', 'company', 'expected_ctc', 'passport_available', 'name_as_per_aadhaar']) expect(isSensitiveKey(k)).toBe(false);
  });
});
