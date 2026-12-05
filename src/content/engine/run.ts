/**
 * One fill run in this frame: detect → match → fill (human-paced) → result rows.
 * Framework-agnostic: rows are streamed through callbacks; the panel renders them.
 */
import { isPlaceholderText, manualCandidate } from '@/shared/format';
import { COVER_LETTER_KEY, REVIEW_KEYS, candidatesFor, decide, displayValue, normalize } from '@/shared/matching';
import { loadProfile, loadQa } from '@/shared/storage';
import type { QaType } from '@/shared/types';
import type { ApplyResult, Progress, Row } from '../types';
import { collectFields, countFillable, currentValue, type Field } from './detect';
import { commonAncestor, humanDelay } from './dom';
import { fillWith, type FillResult } from './interact';

export const IS_TOP = window.top === window;

// ── Frame gating (privacy) ──────────────────────────────────────────────
// Subframes fill automatically only when they plausibly ARE the job form: same
// site as the tab, a known ATS, or a local dev server. Others get one gate row.
const ATS_SUFFIXES = ['greenhouse.io', 'lever.co', 'myworkdayjobs.com', 'myworkdaysite.com', 'workday.com', 'icims.com',
  'smartrecruiters.com', 'successfactors.com', 'successfactors.eu', 'sapsf.com', 'sapsf.eu', 'taleo.net', 'oraclecloud.com',
  'ashbyhq.com', 'teamtailor.com', 'darwinbox.in', 'darwinbox.com', 'ripplehire.com', 'naukri.com', 'linkedin.com',
  'jobvite.com', 'bamboohr.com', 'recruitee.com', 'workable.com', 'keka.com', 'zohorecruit.com', 'zohorecruit.in',
  'freshteam.com', 'breezy.hr', 'hirist.tech', 'instahyre.com', 'mycareernet.in', 'hackerearth.com'];
// Oracle Cloud also hosts arbitrary user content (Object Storage): trust only Fusion HCM hosts.
const ORACLE_HCM = /\.fa\.[a-z0-9-]+\.oraclecloud\.com$/;
// Shared hosting suffixes: "a.github.io" and "b.github.io" are different sites.
const SHARED_SUFFIXES = ['github.io', 'gitlab.io', 'vercel.app', 'netlify.app', 'pages.dev', 'workers.dev', 'web.app', 'firebaseapp.com',
  'appspot.com', 'herokuapp.com', 'azurewebsites.net', 'azurestaticapps.net', 's3.amazonaws.com', 'cloudfront.net', 'amplifyapp.com',
  'onrender.com', 'fly.dev', 'glitch.me', 'repl.co', 'myshopify.com', 'blogspot.com', 'wordpress.com', 'wixsite.com', 'webflow.io',
  'notion.site', 'surge.sh', 'ngrok.io', 'ngrok-free.app', 'trycloudflare.com'];
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const CAPTCHA_HOST = /(^|\.)(hcaptcha\.com|recaptcha\.net|challenges\.cloudflare\.com|arkoselabs\.com|funcaptcha\.com)$/;
const MIN_FRAME_W = 120;
const MIN_FRAME_H = 60;
const MAX_LABEL = 140;
/** profile keys that are filled only on an explicit click in the panel */
// ID numbers themselves ("pan_number", "aadhaar", "bank_account_number"), not facts
// about them ("passport_available") or names printed on them ("name_as_per_aadhaar").
const SENSITIVE_KEY = /(^|[_.\s-])(pan|aadha?ar|passport|uan|pf|esic|voter_id|driving_licen[cs]e|ssn)([_.\s-](number|no|id|card))?$|bank|ifsc|account_number/i;
export const isSensitiveKey = (key: string): boolean => !/^name/i.test(key) && SENSITIVE_KEY.test(key);

const hostEndsWith = (host: string, suffix: string): boolean => host === suffix || host.endsWith('.' + suffix);
export function siteOf(host: string): string {
  const shared = SHARED_SUFFIXES.find((sfx) => hostEndsWith(host, sfx));
  if (shared) {
    const p = host.split('.');
    return p.slice(-(shared.split('.').length + 1)).join('.');
  }
  const p = host.split('.');
  const n = p.length > 2 && /^(co|com|net|org|gov|ac|edu)$/.test(p[p.length - 2]) ? 3 : 2;
  return p.slice(-n).join('.');
}

type Trust = 'ok' | 'tiny' | 'ask';
export function frameTrust(): Trust {
  if (IS_TOP) return 'ok';
  if (innerWidth < MIN_FRAME_W || innerHeight < MIN_FRAME_H) return 'tiny';
  const host = location.hostname;
  if (CAPTCHA_HOST.test(host) || (hostEndsWith(host, 'google.com') && /\/recaptcha\//.test(location.pathname))) return 'tiny';
  if (LOCAL_HOSTS.has(host) || ORACLE_HCM.test(host) || ATS_SUFFIXES.some((sfx) => hostEndsWith(host, sfx))) return 'ok';
  const ao = location.ancestorOrigins;
  const topOrigin = ao && ao.length ? ao[ao.length - 1] : '';
  if (!topOrigin) return 'ask';
  try {
    return siteOf(new URL(topOrigin).hostname) === siteOf(host) ? 'ok' : 'ask';
  } catch {
    return 'ask';
  }
}

// ── Registry ────────────────────────────────────────────────────────────
interface Entry {
  field: Field;
  review: boolean;
}
const registry = new Map<string, Entry>();
let nextId = 1;
let filling = false;
let frameApproved = false;

export const isFilling = (): boolean => filling;

function fieldType(f: Field): QaType {
  if (f.kind === 'text') return f.inputType === 'textarea' ? 'textarea' : f.inputType === 'number' ? 'number' : f.inputType === 'date' ? 'date' : 'text';
  if (f.kind === 'checkboxGroup' || f.kind === 'checkbox') return 'checkbox';
  if (f.kind === 'file') return 'text';
  return f.kind;
}

function optionsOf(f: Field): string[] | undefined {
  if (f.kind === 'select') {
    return [...(f.el as HTMLSelectElement).options].map((o) => o.text.trim()).filter((t) => t && !isPlaceholderText(t));
  }
  return f.options ? [...f.options] : undefined;
}

export interface RunCallbacks {
  onRow?: (row: Row) => void;
  onProgress?: (p: Progress) => void;
}

export interface RunOptions extends RunCallbacks {
  /** user approved filling this third-party frame */
  approved?: boolean;
}

function fileRow(base: Row, f: Field): Row {
  const kind = f.fileKind || 'other';
  return {
    ...base,
    status: 'amber',
    file: true,
    fileKind: kind,
    reason: kind === 'resume' ? 'Resume upload — choose file manually' : 'Upload this file manually',
  };
}

function filledRow(base: Row, res: FillResult, source: 'qa' | 'profile' | 'manual', review: boolean): Row {
  const answer = String(res.answer ?? '').slice(0, review ? 4000 : 160);
  if (review) {
    return { ...base, status: 'amber', review: true, answer, source: 'profile', reason: 'Default answer — check it for this job' };
  }
  return { ...base, status: 'green', answer, source: source === 'qa' ? 'Q&A bank' : 'profile' };
}

/** Decide + fill one field; returns its row. */
async function processField(f: Field, base: Row, P: Awaited<ReturnType<typeof loadProfile>>, qa: Awaited<ReturnType<typeof loadQa>>, pace: () => Promise<void>): Promise<Row | null> {
  const cur = currentValue(f);
  if (cur.trim()) return { ...base, status: 'grey', answer: cur.slice(0, 80), reason: 'Already had a value — left as is' };
  if (!normalize(f.label)) return null; // unlabelled control — nothing to match on
  const d = decide(candidatesFor(f.label, P, qa));
  const options = optionsOf(f);
  if (d.status === 'none') return { ...base, status: 'amber', reason: d.knownKeys.length ? 'No saved answer yet' : 'New question', options };
  if (d.status === 'ambiguous') {
    return { ...base, status: 'amber', reason: 'Matches more than one saved answer — choose one', choices: d.choices.map(displayValue), options };
  }
  // Government IDs / bank details are never typed in before the user sees them.
  if (d.cand.key && isSensitiveKey(d.cand.key)) {
    return { ...base, status: 'amber', sensitive: true, reason: 'Sensitive — click your saved value to fill it', choices: [displayValue(d.cand)] };
  }
  const review = !!d.cand.key && REVIEW_KEYS.has(d.cand.key);
  await pace();
  let res: FillResult;
  try {
    res = await fillWith(f, d.cand);
  } catch (e) {
    res = { ok: false, reason: 'Error while filling: ' + (e instanceof Error ? e.message : String(e)) };
  }
  const entry = registry.get(base.id);
  if (entry) registry.set(base.id, { ...entry, review });
  if (res.ok) return filledRow({ ...base, multiline: base.multiline || d.cand.key === COVER_LETTER_KEY }, res, d.cand.source, review);
  return { ...base, status: 'amber', reason: res.reason, options, suggested: displayValue(d.cand) };
}

/**
 * Scan this frame and fill. Streams rows via onRow; resolves with all rows, or
 * null when a run is already in progress in this frame.
 */
export function runFill(opts: RunOptions = {}): Promise<Row[] | null> {
  if (filling) return Promise.resolve(null);
  const run = runFillInner(opts);
  // Answers typed in the panel wait for the run: two fills racing on one open
  // menu could click the wrong option.
  applyQueue = applyQueue.then(() => run).catch(() => undefined);
  return run;
}

async function runFillInner(opts: RunOptions): Promise<Row[] | null> {
  if (opts.approved) frameApproved = true;
  const trust = frameTrust();
  if (trust === 'tiny') return [];
  if (trust === 'ask' && !frameApproved) {
    if (countFillable() === 0) return [];
    const gate: Row = {
      id: 'frame', frameGate: true, status: 'amber', type: 'text', label: `Form inside ${location.hostname}`,
      reason: 'Third-party frame — not filled automatically. Fill it only if this is the application form.',
    };
    opts.onRow?.(gate);
    return [gate];
  }
  filling = true;
  try {
    const [P, qa] = await Promise.all([loadProfile(), loadQa()]);
    registry.clear(); // drop element references from earlier runs (SPA memory)
    const cc = String(P.contact.phone_country_code || '+91');
    const fields = collectFields().map((f) => ({ ...f, cc }));
    const rows: Row[] = [];
    const seenFileLabels = new Set<string>();
    let fills = 0;
    const pace = async (): Promise<void> => {
      if (fills++ > 0) await humanDelay(); // human-paced, sequential
    };
    const emit = (row: Row): void => {
      rows.push(row);
      opts.onRow?.(row);
    };
    opts.onProgress?.({ done: 0, total: fields.length });
    for (const [i, f] of fields.entries()) {
      if (!f.el.isConnected) continue;
      const id = String(nextId++);
      registry.set(id, { field: f, review: false });
      const base: Row = { id, label: f.label.slice(0, MAX_LABEL), type: fieldType(f), status: 'amber', multiline: f.inputType === 'textarea' };
      if (f.kind === 'file') {
        const k = normalize(f.label);
        if (!seenFileLabels.has(k)) {
          seenFileLabels.add(k);
          emit(fileRow(base, f));
        }
      } else {
        const row = await processField(f, base, P, qa, pace);
        if (row) emit(row);
      }
      opts.onProgress?.({ done: i + 1, total: fields.length });
    }
    return rows;
  } finally {
    filling = false;
  }
}

// ── Answers typed in the panel ──────────────────────────────────────────
// Applied one at a time per frame: two concurrent dropdown fills would race.
let applyQueue: Promise<unknown> = Promise.resolve();

export function applyAnswerQueued(fieldId: string, answer: string): Promise<ApplyResult> {
  const run = applyQueue.then(() => applyAnswer(fieldId, answer));
  applyQueue = run.catch(() => undefined);
  return run;
}

async function applyAnswer(fieldId: string, answer: string): Promise<ApplyResult> {
  const entry = registry.get(String(fieldId));
  if (!entry || !entry.field.el.isConnected) return { ok: false, reason: 'Field is no longer on the page — press the shortcut again' };
  const f = entry.field;
  if (f.kind === 'file') return { ok: false, reason: 'Files must be uploaded manually' };
  try {
    // The user typed this answer for this exact field, so replacing text is intended.
    const res = await fillWith(f, manualCandidate(String(answer)), { overwrite: true });
    return { ...res, type: fieldType(f), label: f.label };
  } catch (e) {
    return { ok: false, reason: 'Error while filling: ' + (e instanceof Error ? e.message : String(e)) };
  }
}

const FLASH_MS = 1600;
/** original outline + pending restore timer of fields currently highlighted */
const flashing = new WeakMap<HTMLElement, { outline: string; timer: ReturnType<typeof setTimeout> }>();

/** Scroll to a field and outline it briefly. */
export function flashField(fieldId: string): void {
  const entry = registry.get(String(fieldId));
  if (!entry || !entry.field.el.isConnected) return;
  const f = entry.field;
  const target = (f.kind === 'radio' || f.kind === 'checkboxGroup') && f.group ? commonAncestor(f.group) || f.el : f.el;
  if (!(target instanceof HTMLElement)) return;
  target.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const prev = flashing.get(target);
  if (prev) clearTimeout(prev.timer);
  const outline = prev ? prev.outline : target.style.outline;
  target.style.outline = '3px solid #7C6CD9';
  const timer = setTimeout(() => {
    target.style.outline = outline;
    flashing.delete(target);
  }, FLASH_MS);
  flashing.set(target, { outline, timer });
}
