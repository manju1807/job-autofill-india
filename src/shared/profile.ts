import { QA_TYPES, type BackupFile, type Education, type Profile, type QaEntry, type QaType } from './types';

export const DEFAULT_PROFILE: Readonly<Profile> = Object.freeze({
  personal: { first_name: '', middle_name: '', last_name: '', full_name: '', preferred_name: '', date_of_birth: '', gender: '', marital_status: '', nationality: 'Indian', fathers_name: '' },
  contact: { email: '', phone_country_code: '+91', phone: '', alternate_phone: '', current_city: '', current_state: '', country: 'India', address_line1: '', address_line2: '', pincode: '', hometown: '', permanent_address: '', linkedin_url: '', github_url: '', portfolio_url: '' },
  experience: { current_company: '', current_designation: '', total_experience_years: '', relevant_experience_years: '', current_industry: '', skills: '' },
  education: [],
  compensation: { current_ctc_lpa: '', current_fixed_lpa: '', current_variable_lpa: '', expected_ctc_lpa: '', expected_ctc_negotiable: '' },
  notice: { notice_period: '', last_working_day: '', notice_negotiable: '', offer_in_hand: '' },
  preferences: { willing_to_relocate: '', preferred_locations: [], work_mode: '', office_ok: '', shift_ok: '', night_shift_ok: '', travel_ok: '', contract_ok: '' },
  screening: { work_authorized_india: '', requires_sponsorship: '', how_heard: '', disability: '', over_18: '', background_check_ok: '', previously_employed_here: '', relatives_at_company: '' },
  default_cover_letter: '',
  extra: {},
}) as Readonly<Profile>;

export const EDU_DEFAULT: Readonly<Education> = Object.freeze({
  level: "Bachelor's", degree: '', specialization: '', institution: '', board_university: '', year_of_passing: '', score_type: 'Percentage', score_value: '', cgpa_scale: '10',
});

const MAX_TEXT = 5000;
const MAX_COVER = 20000;
export const MAX_QA = 2000;
const MAX_EDU = 20;
const MAX_EXTRA = 500;
const EXTRA_KEY_RE = /^[\w.[\]-]{1,80}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

type Scalar = string | number | boolean;
const isScalar = (v: unknown): v is Scalar => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
const asText = (v: Scalar, max = MAX_TEXT): string => String(v).slice(0, max);
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Copy only scalar leaves of `val` whose keys exist in `def`, as strings. */
function pickScalars<T extends object>(def: T, val: unknown): T {
  const out = { ...def } as Record<string, unknown>;
  if (!isRecord(val)) return out as unknown as T;
  for (const k of Object.keys(def)) {
    const v = val[k];
    if (isScalar(v)) out[k] = asText(v);
  }
  return out as unknown as T;
}

/**
 * Deep-merge a stored/imported profile onto the defaults (returns a new object).
 * Unknown keys are dropped and every leaf is coerced to a string, so a malformed
 * or hostile backup cannot inject objects, prototype keys or huge strings.
 */
export function mergeProfile(p: unknown): Profile {
  const src = isRecord(p) ? p : {};
  const extra: Record<string, string> = {};
  if (isRecord(src.extra)) {
    for (const [k, v] of Object.entries(src.extra).slice(0, MAX_EXTRA)) {
      if (EXTRA_KEY_RE.test(k) && !FORBIDDEN_KEYS.has(k) && isScalar(v)) extra[k] = asText(v);
    }
  }
  const prefs = pickScalars(DEFAULT_PROFILE.preferences, src.preferences);
  const rawLocs = isRecord(src.preferences) ? src.preferences.preferred_locations : undefined;
  const preferred_locations = Array.isArray(rawLocs)
    ? rawLocs.filter(isScalar).map((s) => asText(s, 200).trim()).filter(Boolean).slice(0, 50)
    : typeof rawLocs === 'string'
      ? rawLocs.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50)
      : [];
  return {
    personal: pickScalars(DEFAULT_PROFILE.personal, src.personal),
    contact: pickScalars(DEFAULT_PROFILE.contact, src.contact),
    experience: pickScalars(DEFAULT_PROFILE.experience, src.experience),
    education: Array.isArray(src.education)
      ? src.education.filter(isRecord).slice(0, MAX_EDU).map((e) => pickScalars(EDU_DEFAULT, e))
      : [],
    compensation: pickScalars(DEFAULT_PROFILE.compensation, src.compensation),
    notice: pickScalars(DEFAULT_PROFILE.notice, src.notice),
    preferences: { ...prefs, preferred_locations },
    screening: pickScalars(DEFAULT_PROFILE.screening, src.screening),
    default_cover_letter: isScalar(src.default_cover_letter) ? asText(src.default_cover_letter, MAX_COVER) : '',
    extra,
  };
}

/** Random id for qa entries / log rows / resumes (not security-sensitive). */
export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Normalise a qa_bank list: string-only, length-capped, known types, ids assigned. */
export function sanitizeQaBank(list: unknown): QaEntry[] {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, MAX_QA)
    .filter((e): e is Record<string, unknown> => isRecord(e) && Array.isArray(e.label_variants) && isScalar(e.answer))
    .map((e) => ({
      id: typeof e.id === 'string' && e.id ? e.id.slice(0, 40) : newId(),
      label_variants: (e.label_variants as unknown[]).filter(isScalar).map((v) => asText(v, 300)).filter(Boolean).slice(0, 50),
      answer: asText(e.answer as Scalar),
      type: (QA_TYPES as readonly string[]).includes(String(e.type)) ? (e.type as QaType) : 'text',
    }))
    .filter((e) => e.label_variants.length > 0);
}

export type ValidationResult = { ok: true } | { ok: false; error: string };

/** Validate an imported backup file before anything is replaced. */
export function validateImport(data: unknown): ValidationResult {
  if (!isRecord(data)) return { ok: false, error: 'File is not a JSON object.' };
  if (!isRecord(data.profile)) return { ok: false, error: 'Missing "profile" object.' };
  if (data.qa_bank !== undefined) {
    if (!Array.isArray(data.qa_bank)) return { ok: false, error: '"qa_bank" must be an array.' };
    if (data.qa_bank.length > MAX_QA) return { ok: false, error: `qa_bank has more than ${MAX_QA} entries.` };
    for (const e of data.qa_bank) {
      if (!isRecord(e) || !Array.isArray(e.label_variants) || typeof e.answer !== 'string') {
        return { ok: false, error: 'Each qa_bank entry needs label_variants (array) and answer (string).' };
      }
    }
  }
  return { ok: true };
}

/** Build the export file (pure; the caller downloads it). */
export function buildBackup(profile: Profile, qa: QaEntry[], now = new Date()): BackupFile {
  return { format: 'job-autofill-india', version: 2, exported_at: now.toISOString(), profile, qa_bank: qa };
}

/** Parse + validate + sanitise an imported backup. */
export function parseBackup(data: unknown): { ok: true; profile: Profile; qa: QaEntry[] } | { ok: false; error: string } {
  const v = validateImport(data);
  if (!v.ok) return v;
  const d = data as Record<string, unknown>;
  return { ok: true, profile: mergeProfile(d.profile), qa: sanitizeQaBank(d.qa_bank) };
}

export const MAX_IMPORT_BYTES = 1024 * 1024;
