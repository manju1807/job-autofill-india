/**
 * Label matching: normalise → synonyms/core → similarity → candidates → decision.
 * Pure functions only (no DOM), shared by the content engine, the UI and tests.
 */
import { CATALOG } from './catalog';
import { newId } from './profile';
import type { Education, Profile, QaEntry, QaType } from './types';

// ── Normalisation & similarity ──────────────────────────────────────────

/** Lowercase, trim, strip punctuation and asterisks. */
export function normalize(s: unknown): string {
  return String(s ?? '')
    .toLowerCase()
    .replace(/\((optional|required|mandatory)\)/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}%+#\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Phrase-level synonym map (applied on normalised text, before stop-words).
const PHRASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(mobile|contact|cell|telephone|phone|ph|whatsapp) (number|no|num)\b/g, 'phone number'],
  [/\b(mobile|cell|telephone|contact no)\b/g, 'phone'],
  [/\b(date of birth|birth date|dob|d o b)\b/g, 'birthdate'],
  [/\be ?mail( id| address)?\b/g, 'email'],
  [/\b(zip code|zipcode|zip|postal code|postcode|post code|pin code|pin)\b/g, 'pincode'],
  [/\b(surname|family name)\b/g, 'last name'],
  [/\b(given name|forename)\b/g, 'first name'],
  [/\b(organi[sz]ation|employer|firm)\b/g, 'company'],
  [/\b(job title|current role|title)\b/g, 'designation'],
  [/\b(lakhs?|lacs?|lpa)\b/g, 'lpa'],
  [/\b(salary|compensation|package|remuneration|ctc)\b/g, 'ctc'],
  [/\b(present|existing)\b/g, 'current'],
  [/\b(yrs?)\b/g, 'years'],
  [/\b(exp)\b/g, 'experience'],
  [/\bcurrent location\b/g, 'current city'],
  [/\b(linked in)\b/g, 'linkedin'],
];
const STOP = new Set('what is your you please enter mention specify provide kindly the a an do does are of in for to me tell us share state give indicate would be can could will this my i have has did here below'.split(' '));
// Extra tokens allowed when one label contains the other (units / filler).
const HINT_TOKENS = new Set('lpa inr rs rupees days day months month weeks week years year annual annually yearly monthly per annum numbers number numeric only figures amount value approx approximately total current exact absolute digits dd mm yyyy yy format eg e g'.split(' '));

/** Canonical "core" of a normalised label: synonyms applied, filler removed. */
export function core(norm: string): string {
  let s = ' ' + norm + ' ';
  for (const [re, rep] of PHRASES) s = s.replace(re, rep);
  return s.split(/\s+/).filter((t) => t && !STOP.has(t)).join(' ');
}

/** Levenshtein similarity ratio in [0,1]. */
export function levRatio(a: string, b: string): number {
  if (a === b) return 1;
  const la = a.length;
  const lb = b.length;
  if (!la || !lb) return 0;
  let prev = new Array<number>(lb + 1);
  let cur = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return 1 - prev[lb] / Math.max(la, lb);
}

export const MIN_SCORE = 0.8;

/**
 * How well a field label matches a known label variant:
 * exact (1.0) → synonym map (0.95) → containment with unit/filler tokens (≤0.92) → fuzzy (ratio ≥ 0.8).
 */
export function similarity(aNorm: string, bNorm: string, aCore?: string, bCore?: string): number {
  if (!aNorm || !bNorm) return 0;
  if (aNorm === bNorm) return 1;
  const ac = aCore ?? core(aNorm);
  const bc = bCore ?? core(bNorm);
  if (!ac || !bc) return 0;
  if (ac === bc) return 0.95;
  const at = ac.split(' ');
  const bt = bc.split(' ');
  const [shortT, longT] = at.length <= bt.length ? [at, bt] : [bt, at];
  const shortS = shortT.join(' ');
  if ((' ' + longT.join(' ') + ' ').includes(' ' + shortS + ' ')) {
    const leftover = longT.filter((t) => !shortT.includes(t));
    if (leftover.length && leftover.every((t) => HINT_TOKENS.has(t) || /^\d+$/.test(t))) {
      return 0.85 + 0.07 * (shortS.length / longT.join(' ').length);
    }
  }
  const la = ac.length;
  const lb = bc.length;
  if (Math.abs(la - lb) / Math.max(la, lb) > 0.2) return 0;
  const r = levRatio(ac, bc);
  return r >= MIN_SCORE ? r * 0.94 : 0;
}

type Prepped = { key: string; norm: string; core: string };
let PREPPED: Prepped[] | null = null;
function preppedCatalog(): Prepped[] {
  if (PREPPED) return PREPPED;
  const out: Prepped[] = [];
  for (const [key, variants] of Object.entries(CATALOG)) {
    for (const v of variants) {
      const n = normalize(v);
      if (n) out.push({ key, norm: n, core: core(n) });
    }
  }
  PREPPED = out;
  return out;
}

// ── Candidates ──────────────────────────────────────────────────────────

export interface NoticeValue {
  days: number;
  serving: boolean;
  lwd: string;
}

/** A value the engine could put into a field, with how to render it. */
export type Resolved =
  | { kind: 'text' | 'date' | 'phone' | 'cc' | 'years' | 'months'; value: string }
  | { kind: 'ctc'; value: number; monthly?: boolean }
  | { kind: 'notice'; value: NoticeValue }
  | { kind: 'list'; value: string[] };

export type Candidate = Resolved & {
  source: 'qa' | 'profile' | 'manual';
  score: number;
  /** canonical catalog key (profile candidates) */
  key?: string;
  /** qa_bank index (qa candidates) */
  idx?: number;
};

const filledStr = (v: unknown): boolean =>
  v !== undefined && v !== null && String(v).trim() !== '' && !(Array.isArray(v) && !v.length);
export const num = (v: unknown): number | null => {
  const n = parseFloat(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
};
export const lakhs = (v: number): string => String(Math.round(v * 100) / 100);

const EDU_RANK: Record<string, number> = { '10th': 1, '12th': 2, Diploma: 2.5, "Bachelor's": 3, "Master's": 4, PhD: 5, Other: 0 };
function eduSorted(P: Profile): Education[] {
  return [...P.education].sort(
    (a, b) => (EDU_RANK[b.level] || 0) - (EDU_RANK[a.level] || 0) || (num(b.year_of_passing) || 0) - (num(a.year_of_passing) || 0),
  );
}
const highestEdu = (P: Profile): Education | null => eduSorted(P)[0] || null;
const eduLevel = (P: Profile, levels: string[]): Education | null => P.education.find((e) => levels.includes(e.level)) || null;

/** Notice period as days (+ serving flag), or null when not set. */
export function noticeInfo(P: Profile, now = Date.now()): NoticeValue | null {
  const np = String(P.notice.notice_period || '').trim().toLowerCase();
  if (!np) return null;
  if (np === 'serving') {
    const lwd = P.notice.last_working_day;
    let days = 30;
    if (lwd) {
      const ms = new Date(lwd + 'T00:00:00').getTime() - now;
      if (Number.isFinite(ms)) days = Math.max(0, Math.ceil(ms / 86400000));
    }
    return { days, serving: true, lwd: lwd || '' };
  }
  const d = np === 'immediate' ? 0 : num(np);
  return d === null ? null : { days: d, serving: false, lwd: '' };
}

type Resolver = (P: Profile) => Resolved | null;
type TextKind = 'text' | 'date' | 'phone' | 'cc' | 'years' | 'months';

const text = (pick: (P: Profile) => string, kind: TextKind = 'text'): Resolver => (P) => {
  const v = pick(P);
  return filledStr(v) ? { kind, value: String(v).trim() } : null;
};
const eduField = (pick: (P: Profile) => Education | null, field: keyof Education, kind: TextKind = 'text'): Resolver => (P) => {
  const e = pick(P);
  return e && filledStr(e[field]) ? { kind, value: String(e[field]).trim() } : null;
};
const ctc = (pick: (P: Profile) => string, monthly = false): Resolver => (P) => {
  const v = num(pick(P));
  return v === null ? null : { kind: 'ctc', value: v, monthly };
};
/** Composed legal name: full_name override, else first + middle + last. */
export function fullNameOf(P: Profile): string {
  if (filledStr(P.personal.full_name)) return P.personal.full_name.trim();
  return [P.personal.first_name, P.personal.middle_name, P.personal.last_name].filter(filledStr).map((s) => s.trim()).join(' ');
}
const fullName: Resolver = (P) => {
  const n = fullNameOf(P);
  return n ? { kind: 'text', value: n } : null;
};
const highest = (f: keyof Education) => eduField(highestEdu, f);
const tenth = (f: keyof Education) => eduField((P) => eduLevel(P, ['10th']), f);
const twelfth = (f: keyof Education) => eduField((P) => eduLevel(P, ['12th', 'Diploma']), f);
const notice: Resolver = (P) => {
  const n = noticeInfo(P);
  return n ? { kind: 'notice', value: n } : null;
};
const noticeYesNo = (test: (n: NoticeValue) => boolean): Resolver => (P) => {
  const n = noticeInfo(P);
  return n ? { kind: 'text', value: test(n) ? 'Yes' : 'No' } : null;
};

/** canonical_key → profile value */
const RESOLVERS: Record<string, Resolver> = {
  first_name: text((P) => P.personal.first_name),
  middle_name: text((P) => P.personal.middle_name),
  last_name: text((P) => P.personal.last_name),
  full_name: fullName,
  name_as_per_aadhaar: fullName,
  name_as_per_pan: fullName,
  name_as_per_10th_marksheet: fullName,
  esignature_full_name: fullName,
  preferred_name: (P) => text((p) => p.personal.preferred_name)(P) || text((p) => p.personal.first_name)(P),
  fathers_name: text((P) => P.personal.fathers_name),
  date_of_birth: text((P) => P.personal.date_of_birth, 'date'),
  gender: text((P) => P.personal.gender),
  marital_status: text((P) => P.personal.marital_status),
  nationality: text((P) => P.personal.nationality),
  is_indian_citizen: (P) => (filledStr(P.personal.nationality) ? { kind: 'text', value: /india/i.test(P.personal.nationality) ? 'Yes' : 'No' } : null),
  email: text((P) => P.contact.email),
  confirm_email: text((P) => P.contact.email),
  phone_country_code: text((P) => P.contact.phone_country_code, 'cc'),
  phone_number: text((P) => P.contact.phone, 'phone'),
  alternate_phone: text((P) => P.contact.alternate_phone, 'phone'),
  current_city: text((P) => P.contact.current_city),
  current_state: text((P) => P.contact.current_state),
  country: text((P) => P.contact.country),
  country_of_residence: text((P) => P.contact.country),
  address_line1: text((P) => P.contact.address_line1),
  address_line2: text((P) => P.contact.address_line2),
  pincode: text((P) => P.contact.pincode),
  permanent_address_line: text((P) => P.contact.permanent_address),
  home_address_full: text((P) => P.contact.permanent_address),
  hometown: text((P) => P.contact.hometown),
  linkedin_url: text((P) => P.contact.linkedin_url),
  github_url: text((P) => P.contact.github_url),
  portfolio_url: text((P) => P.contact.portfolio_url),
  website_url: text((P) => P.contact.portfolio_url),
  skills: text((P) => P.experience.skills),
  total_experience_years: text((P) => P.experience.total_experience_years, 'years'),
  total_experience_months: text((P) => P.experience.total_experience_years, 'months'),
  relevant_experience_years: text((P) => P.experience.relevant_experience_years, 'years'),
  current_company: text((P) => P.experience.current_company),
  current_title: text((P) => P.experience.current_designation),
  current_industry: text((P) => P.experience.current_industry),
  'work_experience[].job_title': text((P) => P.experience.current_designation),
  'work_experience[].company': text((P) => P.experience.current_company),
  current_ctc: ctc((P) => P.compensation.current_ctc_lpa),
  current_fixed_ctc: ctc((P) => P.compensation.current_fixed_lpa),
  current_variable_pay: ctc((P) => P.compensation.current_variable_lpa),
  current_ctc_breakup_text: (P) => {
    const t = num(P.compensation.current_ctc_lpa);
    if (t === null) return null;
    const f = num(P.compensation.current_fixed_lpa);
    const v = num(P.compensation.current_variable_lpa);
    const parts: string[] = [];
    if (f !== null) parts.push(`Fixed: ${lakhs(f)} LPA`);
    if (v !== null) parts.push(`Variable: ${lakhs(v)} LPA`);
    parts.push(`Total CTC: ${lakhs(t)} LPA`);
    return { kind: 'text', value: parts.join(', ') };
  },
  expected_ctc: ctc((P) => P.compensation.expected_ctc_lpa),
  expected_fixed_ctc: ctc((P) => P.compensation.expected_ctc_lpa),
  expected_monthly_salary: ctc((P) => P.compensation.expected_ctc_lpa, true),
  ctc_negotiable: text((P) => P.compensation.expected_ctc_negotiable),
  notice_period: notice,
  notice_period_official: notice,
  currently_serving_notice: noticeYesNo((n) => n.serving),
  last_working_day: (P) => {
    const n = noticeInfo(P);
    return n && n.serving && n.lwd ? { kind: 'date', value: n.lwd } : null;
  },
  immediate_joiner: noticeYesNo((n) => n.days === 0),
  notice_negotiable: text((P) => P.notice.notice_negotiable),
  offer_in_hand: text((P) => P.notice.offer_in_hand),
  highest_qualification: highest('degree'),
  'education[].education_type': highest('level'),
  'education[].degree': highest('degree'),
  'education[].specialization': highest('specialization'),
  'education[].institution': highest('institution'),
  'education[].board_university': highest('board_university'),
  'education[].year_of_passing': highest('year_of_passing'),
  'education[].score_type': highest('score_type'),
  'education[].score_value': highest('score_value'),
  'education[].cgpa_scale': highest('cgpa_scale'),
  class_10_board: tenth('board_university'),
  class_10_score: tenth('score_value'),
  class_10_year: tenth('year_of_passing'),
  class_12_or_diploma_board: twelfth('board_university'),
  class_12_or_diploma_score: twelfth('score_value'),
  class_12_or_diploma_year: twelfth('year_of_passing'),
  preferred_locations: (P) => (P.preferences.preferred_locations.length ? { kind: 'list', value: [...P.preferences.preferred_locations] } : null),
  willing_to_relocate: text((P) => P.preferences.willing_to_relocate),
  willing_to_relocate_to_city: text((P) => P.preferences.willing_to_relocate),
  work_mode_preference: text((P) => P.preferences.work_mode),
  wfo_days_ok: text((P) => P.preferences.office_ok),
  hybrid_ok: text((P) => P.preferences.office_ok),
  comfortable_commuting: text((P) => P.preferences.office_ok),
  us_shift_ok: text((P) => P.preferences.shift_ok),
  rotational_shift_ok: text((P) => P.preferences.shift_ok),
  night_shift_ok: text((P) => P.preferences.night_shift_ok),
  travel_willingness: text((P) => P.preferences.travel_ok),
  contract_or_c2h_ok: text((P) => P.preferences.contract_ok),
  work_authorized: text((P) => P.screening.work_authorized_india),
  requires_sponsorship: text((P) => P.screening.requires_sponsorship),
  source_how_heard: text((P) => P.screening.how_heard),
  over_18: text((P) => P.screening.over_18),
  background_check_ok: text((P) => P.screening.background_check_ok),
  previously_employed_here: text((P) => P.screening.previously_employed_here),
  relatives_at_company: text((P) => P.screening.relatives_at_company),
  disability_status: text((P) => P.screening.disability),
  pwd_status_india: text((P) => P.screening.disability),
  cover_letter: text((P) => P.default_cover_letter),
};

/**
 * Keys whose answers differ per job: filled with the default but always shown
 * amber in the review Sheet so the user checks them before submitting.
 */
export const REVIEW_KEYS: ReadonlySet<string> = new Set([
  'cover_letter', 'expected_ctc', 'expected_fixed_ctc', 'expected_monthly_salary', 'expected_ctc_range', 'expected_ctc_band',
  'why_this_company', 'message_to_hiring_team',
]);
export const COVER_LETTER_KEY = 'cover_letter';

/** Resolve a canonical key to a profile value. Unmapped keys fall back to profile.extra[key]. */
export function resolveKey(key: string, P: Profile): Resolved | null {
  const r = Object.prototype.hasOwnProperty.call(RESOLVERS, key) ? RESOLVERS[key] : undefined;
  if (r) return r(P);
  const x = Object.prototype.hasOwnProperty.call(P.extra, key) ? P.extra[key] : undefined;
  return filledStr(x) ? { kind: 'text', value: String(x).trim() } : null;
}

export interface CandidateSet {
  cands: Candidate[];
  /** catalog keys the label matched but the profile has no value for */
  knownKeys: string[];
  labelNorm: string;
}

/** All saved answers that match a label (qa_bank + profile via catalog). */
export function candidatesFor(label: string, P: Profile, qa: readonly QaEntry[]): CandidateSet {
  const ln = normalize(label).slice(0, 300);
  const cands: Candidate[] = [];
  const knownKeys: string[] = [];
  if (!ln) return { cands, knownKeys, labelNorm: ln };
  // Long labels are also scored sentence by sentence (slightly discounted).
  const forms = [{ n: ln, c: core(ln), w: 1 }];
  if (ln.length > 60) {
    for (const s of String(label).split(/(?<=[.?!])\s+|\n+/)) {
      const n = normalize(s);
      if (n && n !== ln && n.split(' ').length >= 2) forms.push({ n, c: core(n), w: 0.97 });
    }
  }
  const score = (vn: string, vc: string): number => {
    let best = 0;
    for (const f of forms) best = Math.max(best, similarity(f.n, vn, f.c, vc) * f.w);
    return best;
  };
  qa.forEach((e, i) => {
    if (!filledStr(e.answer)) return;
    let best = 0;
    for (const v of e.label_variants) {
      const vn = normalize(v);
      best = Math.max(best, score(vn, core(vn)));
    }
    if (best >= MIN_SCORE) cands.push({ source: 'qa', idx: i, score: best, kind: 'text', value: String(e.answer) });
  });
  const perKey = new Map<string, number>();
  for (const p of preppedCatalog()) {
    const s = score(p.norm, p.core);
    if (s >= MIN_SCORE && s > (perKey.get(p.key) || 0)) perKey.set(p.key, s);
  }
  for (const [key, s] of perKey) {
    const r = resolveKey(key, P);
    if (r) cands.push({ ...r, source: 'profile', key, score: s });
    else knownKeys.push(key);
  }
  return { cands, knownKeys, labelNorm: ln };
}

const COUNTRYISH = new Set(['country', 'country_of_residence', 'phone_country_code', 'nationality', 'is_indian_citizen']);
const answerKey = (c: Candidate): string =>
  c.kind === 'notice' ? 'notice' : c.kind + ':' + normalize(Array.isArray(c.value) ? c.value.join(',') : c.value);

export type Decision =
  | { status: 'ok'; cand: Candidate; knownKeys: string[] }
  | { status: 'ambiguous'; choices: Candidate[]; knownKeys: string[] }
  | { status: 'none'; knownKeys: string[] };

/**
 * Decide what to fill. User-learned exact matches (qa_bank, score ≥ 0.95) take priority;
 * if two different answers score high (within 0.05) → ambiguous (do not fill).
 */
export function decide(res: CandidateSet): Decision {
  const { cands, knownKeys } = res;
  const tier1 = cands.filter((c) => c.source === 'qa' && c.score >= 0.95);
  const pool = (tier1.length ? tier1 : cands).slice().sort((a, b) => b.score - a.score);
  if (!pool.length) return { status: 'none', knownKeys };
  const best = pool[0];
  const rivals = pool.filter((c) => c !== best && c.score >= best.score - 0.05 && answerKey(c) !== answerKey(best));
  // "Country" matches both country (India) and phone code (+91): same intent — prefer the country.
  const group = [best, ...rivals];
  if (rivals.length && group.every((c) => c.key && COUNTRYISH.has(c.key))) {
    const pick = group.find((c) => c.key === 'country') || group.find((c) => c.key === 'country_of_residence');
    if (pick) return { status: 'ok', cand: pick, knownKeys };
  }
  if (rivals.length) {
    const seen = new Set<string>();
    const choices = group.filter((c) => {
      const k = answerKey(c);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { status: 'ambiguous', choices, knownKeys };
  }
  return { status: 'ok', cand: best, knownKeys };
}

/**
 * Add a learned answer to the qa bank (returns a NEW array). The same label is
 * removed from entries with a different answer so the decision sticks.
 */
export function learnAnswer(qa: readonly QaEntry[], label: string, answer: string, type: QaType = 'text'): QaEntry[] {
  const ln = normalize(label);
  const an = normalize(answer);
  let next = qa
    .map((e) => ({
      ...e,
      label_variants: normalize(e.answer) === an ? [...e.label_variants] : e.label_variants.filter((v) => normalize(v) !== ln),
    }))
    .filter((e) => e.label_variants.length);
  const target = next.find((e) => normalize(e.answer) === an && e.label_variants.some((v) => similarity(ln, normalize(v)) >= MIN_SCORE));
  if (target) {
    if (!target.label_variants.some((v) => normalize(v) === ln)) {
      next = next.map((e) => (e === target ? { ...e, label_variants: [...e.label_variants, String(label).trim()] } : e));
    }
    return next;
  }
  return [...next, { id: newId(), label_variants: [String(label).trim()], answer: String(answer), type }];
}

/** Human-readable value of a candidate (panel display). */
export function displayValue(c: Resolved): string {
  switch (c.kind) {
    case 'notice':
      return c.value.serving ? 'Serving notice' : c.value.days === 0 ? 'Immediate' : `${c.value.days} days`;
    case 'ctc':
      return `${lakhs(c.value)} LPA`;
    case 'list':
      return c.value.join(', ');
    default:
      return String(c.value);
  }
}
