/**
 * Formatting: render a candidate for a text field, or pick the right option.
 * Pure functions (no DOM).
 */
import { lakhs, levRatio, normalize, num, type Candidate, type NoticeValue, type Resolved } from './matching';

/** What the formatter needs to know about the target field. */
export interface FieldContext {
  /** normalised label + placeholder */
  hint: string;
  /** raw label + placeholder (keeps date separators like DD/MM/YYYY) */
  rawHint: string;
  /** input type attribute, or 'textarea' */
  inputType: string;
  placeholder: string;
  step?: string;
  /** phone country code from the profile, e.g. "+91" */
  cc?: string;
}

function firstNumber(text: string): number | null {
  const m = String(text).replace(/(\d),(?=\d)/g, '$1').match(/\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
}

/** Render a CTC stored in LPA according to the label/placeholder hint. */
export function formatCtc(lpa: number, hint: string, inputType: string, opts?: { monthly?: boolean }): string {
  const annual = Math.round(lpa * 100000);
  const h = ' ' + normalize(hint) + ' ';
  if (opts?.monthly || /\b(month|monthly|per month|pm|p m)\b/.test(h)) return String(Math.round(annual / 12));
  if (/\b(crore|crores|cr)\b/.test(h)) return String(Math.round((lpa / 100) * 100) / 100);
  if (/\b(lpa|lakh|lakhs|lac|lacs)\b/.test(h)) return lakhs(lpa);
  if (/\b(per annum|annual|annually|yearly|inr|rupees|rs|in numbers|absolute|exact|digits)\b/.test(h)) return String(annual);
  const n = firstNumber(h);
  if (n !== null && n >= 10000) return String(annual);
  if (n !== null && n < 1000) return lakhs(lpa);
  if (inputType === 'number') return String(annual);
  return `${lakhs(lpa)} LPA`;
}

/** Notice period as free text for the field. */
export function renderNotice(n: NoticeValue, hint: string, inputType: string): string {
  const h = ' ' + normalize(hint) + ' ';
  if (/\bmonths?\b/.test(h) && !/\bdays?\b/.test(h)) return String(Math.round((n.days / 30) * 10) / 10);
  if (/\bweeks?\b/.test(h) && !/\bdays?\b/.test(h)) return String(Math.ceil(n.days / 7));
  if (/\bdays?\b/.test(h) || inputType === 'number') return String(n.days);
  if (n.serving) return n.lwd ? `Serving notice period, last working day ${formatDate(n.lwd, '', 'text')}` : 'Serving notice period';
  return n.days === 0 ? 'Immediate' : `${n.days} days`;
}

export interface Range {
  lo: number;
  hi: number;
  loExcl?: boolean;
  hiExcl?: boolean;
}

/** Parse a bucket label like "30-60 days", "Less than 30", "7+", "3 Months". */
export function parseRange(text: string, asNotice = false): Range | null {
  const raw = String(text).toLowerCase();
  if (/fresher|no experience|^\s*none\b/.test(raw)) return { lo: 0, hi: 0.99 };
  const nums = (raw.replace(/(\d),(?=\d)/g, '$1').match(/\d+(\.\d+)?/g) || []).map(Number);
  if (!nums.length) return null;
  let mult = 1;
  if (asNotice) {
    if (/month/.test(raw)) mult = 30;
    else if (/week/.test(raw)) mult = 7;
    else if (/year/.test(raw)) mult = 365;
  }
  const v = nums.map((x) => x * mult);
  if (/less than|below|under|fewer than|</.test(raw)) return { lo: -Infinity, hi: v[0], hiExcl: true };
  if (/up ?to|within|or less|maximum|max\b/.test(raw)) return { lo: -Infinity, hi: v[v.length - 1] };
  if (/more than|above|over|greater than|or more|\+|>|beyond/.test(raw)) {
    return { lo: v[0], hi: Infinity, loExcl: /more than|above|over|greater than|>|beyond/.test(raw) };
  }
  if (v.length >= 2) return { lo: v[0], hi: v[1] };
  return asNotice ? { lo: -Infinity, hi: v[0] } : { lo: v[0], hi: v[0] };
}

function inRange(x: number, r: Range): boolean {
  const loOk = r.loExcl ? x > r.lo : x >= r.lo;
  const hiOk = r.hiExcl ? x < r.hi : x <= r.hi;
  return loOk && hiOk;
}

const PLACEHOLDER_RE = /^\s*(select|choose|please select|please choose|pick|--+|—+|none selected|select one|select an option|select\.\.\.|-- select --)?\s*[.…]*\s*$/i;
/** True for "Select…", "-- choose --", empty option texts. */
export function isPlaceholderText(t: unknown): boolean {
  const s = String(t ?? '').trim();
  return !s || PLACEHOLDER_RE.test(s) || /^(select|choose|please select)\b/i.test(s);
}

/** Pick the bucket containing a numeric value (e.g. experience years). */
export function pickRange(value: number, options: readonly string[]): number {
  const parsed = options.map((o) => (isPlaceholderText(o) ? null : parseRange(o)));
  const tryPick = (x: number): number => {
    let bestI = -1;
    let bestW = Infinity;
    parsed.forEach((r, i) => {
      if (r && inRange(x, r)) {
        const w = r.hi - r.lo;
        if (bestI < 0 || w < bestW) {
          bestW = w;
          bestI = i;
        }
      }
    });
    return bestI;
  };
  let i = tryPick(value);
  if (i < 0) i = tryPick(Math.floor(value));
  if (i < 0) {
    let bestD = Infinity;
    parsed.forEach((r, j) => {
      if (!r) return;
      const d = Math.min(Math.abs(value - r.lo), Math.abs(value - r.hi));
      if (d < bestD) {
        bestD = d;
        i = j;
      }
    });
  }
  return i;
}

/** Pick a notice-period option, snapping UP to the nearest bucket. */
export function pickNotice(n: Pick<NoticeValue, 'days' | 'serving'>, options: readonly string[]): number {
  const items = options.map((o, i) => ({ i, raw: String(o).toLowerCase(), ph: isPlaceholderText(o) }));
  if (n.serving) {
    const s = items.find((x) => !x.ph && /serv/.test(x.raw));
    if (s) return s.i;
  }
  const isImm = (x: { raw: string }) => /immediate|no notice|available now|^0\s*(days?)?$|^0\b/.test(x.raw.trim());
  if (n.days === 0) {
    const imm = items.find((x) => !x.ph && isImm(x));
    if (imm) return imm.i;
  }
  let best = -1;
  let bestHi = Infinity;
  for (const x of items) {
    if (x.ph || /serv/.test(x.raw) || isImm(x)) continue;
    const r = parseRange(x.raw, true);
    if (r && inRange(n.days, r) && r.hi < bestHi) {
      bestHi = r.hi;
      best = x.i;
    } else if (r && r.hi === Infinity && n.days >= r.lo && best < 0) {
      best = x.i;
    }
  }
  if (best >= 0) return best;
  let maxHi = -Infinity;
  for (const x of items) {
    if (x.ph) continue;
    const r = parseRange(x.raw, true);
    if (r && r.hi > maxHi && r.hi <= n.days) {
      maxHi = r.hi;
      best = x.i;
    }
  }
  return best;
}

export const YES = new Set(['yes', 'y', 'true', 'agree', 'i agree']);
export const NO = new Set(['no', 'n', 'false']);

function degreeAlias(a: string): string {
  const s = a.replace(/\s+/g, '');
  if (/^(btech|be|bsc|bcom|ba|bca|bba|barch|bpharm|bds|mbbs|bachelors?|graduate|graduation|ug)$/.test(s)) return 'bachelor';
  if (/^(mtech|me|msc|mcom|ma|mca|mba|ms|mpharm|march|pgdm|masters?|postgraduate|pg)$/.test(s)) return 'master';
  if (/^(phd|doctorate)$/.test(s)) return 'phd';
  if (/^diploma$/.test(s)) return 'diploma';
  return '';
}

/** Generic option matcher: exact → yes/no → prefix → number → whole-word → fuzzy (≥ 0.6) → degree alias. */
export function pickOption(answer: string, options: readonly string[]): number {
  const a = normalize(answer);
  if (!a) return -1;
  const opts = options.map((o, i) => ({ i, n: normalize(o), ph: isPlaceholderText(o) })).filter((o) => !o.ph && o.n);
  let hit = opts.find((o) => o.n === a);
  if (hit) return hit.i;
  if (YES.has(a) || NO.has(a)) {
    const want = YES.has(a) ? 'yes' : 'no';
    hit = opts.find((o) => o.n === want || o.n.startsWith(want + ' '));
    if (hit) return hit.i;
  }
  hit = opts.find((o) => o.n.startsWith(a + ' ') || a.startsWith(o.n + ' '));
  if (hit) return hit.i;
  const an = firstNumber(a);
  if (an !== null && /^[\d.,+\s]+(days?|years?|months?|lpa|%)?$/.test(a)) {
    hit = opts.find((o) => firstNumber(o.n) === an);
    if (hit) return hit.i;
  }
  hit = opts.find((o) => (' ' + o.n + ' ').includes(' ' + a + ' ') || (' ' + a + ' ').includes(' ' + o.n + ' '));
  if (hit) return hit.i;
  let best = -1;
  let bestR = 0.6;
  for (const o of opts) {
    const r = levRatio(a, o.n);
    if (r >= bestR) {
      bestR = r;
      best = o.i;
    }
  }
  if (best >= 0) return best;
  const alias = degreeAlias(a);
  if (alias) {
    hit = opts.find((o) => (' ' + o.n + ' ').includes(' ' + alias + ' ') || (' ' + o.n + ' ').includes(' ' + alias + 's '));
    if (hit) return hit.i;
  }
  return -1;
}

/** Format an ISO date (YYYY-MM-DD) for a field. Indian default is DD/MM/YYYY. */
export function formatDate(iso: string, hint: string, inputType: string): string {
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(iso);
  const [, y, mo, d] = m;
  if (inputType === 'date') return `${y}-${mo}-${d}`;
  if (inputType === 'month') return `${y}-${mo}`;
  const h = String(hint || '').toLowerCase();
  const sepM = h.match(/(dd|mm|yyyy)([/.\- ])(dd|mm|yyyy)/);
  const sep = sepM ? sepM[2] : '/';
  if (/yyyy[/.\- ]mm[/.\- ]dd/.test(h)) return [y, mo, d].join(sep);
  if (/mm[/.\- ]dd[/.\- ]yyyy/.test(h)) return [mo, d, y].join(sep);
  if (/mm[/.\- ]yyyy/.test(h) && !/dd/.test(h)) return [mo, y].join(sep);
  return [d, mo, y].join(sep);
}

/** 10-digit number, or "+CC number" when the field asks for a country code. */
export function formatPhone(cc: string, phone: string, hint: string, placeholder: string): string {
  const digits = String(phone).replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  const code = String(cc || '+91').trim();
  const h = normalize(hint);
  if (/country code|with code|international|isd/.test(h) || /^\s*\+/.test(placeholder || '')) {
    return `${code.startsWith('+') ? code : '+' + code} ${digits}`;
  }
  return digits;
}

/** Text to type for a candidate in a free-text field. */
export function renderText(cand: Resolved, field: FieldContext): string {
  const hint = field.hint || '';
  const it = field.inputType || 'text';
  switch (cand.kind) {
    case 'ctc':
      return formatCtc(cand.value, hint, it, { monthly: cand.monthly });
    case 'notice':
      return renderNotice(cand.value, hint, it);
    case 'years': {
      const v = num(cand.value);
      if (v === null) return cand.value;
      const h = normalize(hint);
      if (/\bmonths?\b/.test(h) && !/\byears?\b/.test(h)) return String(Math.round(v * 12));
      if (it === 'number' && !/any|\./.test(field.step || '')) return String(Math.floor(v));
      return String(v);
    }
    case 'months': {
      const v = num(cand.value);
      if (v === null) return cand.value;
      return /total|experience|overall/.test(normalize(hint)) ? String(Math.round(v * 12)) : String(Math.round((v - Math.floor(v)) * 12));
    }
    case 'date':
      return formatDate(cand.value, field.rawHint || '', it);
    case 'phone':
      return formatPhone(field.cc || '+91', cand.value, hint, field.placeholder);
    case 'list':
      return cand.value.join(', ');
    default:
      return cand.value;
  }
}

/** Choose an option index for a candidate. */
export function pickFor(cand: Resolved, options: readonly string[], field: FieldContext): number {
  switch (cand.kind) {
    case 'notice':
      return pickNotice(cand.value, options);
    case 'years': {
      const v = num(cand.value);
      if (v === null) return pickOption(cand.value, options);
      const direct = pickOption(String(Math.floor(v)), options);
      return options.some((o) => /[-+<>]|to|less|more|above|below|fresher/i.test(o)) ? pickRange(v, options) : direct;
    }
    case 'ctc': {
      const anyLakh = options.some((o) => /lakh|lpa|lac|\bl\b/i.test(o));
      if (options.some((o) => /\d\s*[-–]\s*\d|less|more|above|below|\+/i.test(o))) {
        return pickRange(anyLakh ? cand.value : cand.value * 100000, options);
      }
      return pickOption(renderText(cand, field), options);
    }
    case 'list': {
      for (const item of cand.value) {
        const i = pickOption(item, options);
        if (i >= 0) return i;
      }
      return -1;
    }
    case 'phone':
      return pickOption(cand.value, options);
    default:
      return pickOption(renderText(cand, field), options);
  }
}

/** Candidate built from text the user typed in the review panel. */
export function manualCandidate(answer: string): Candidate {
  return { source: 'manual', score: 1, kind: 'text', value: answer };
}
