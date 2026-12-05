/**
 * React-safe interaction with page controls. NO-AUTO-SUBMIT: every click goes
 * through safeClick(), which refuses submit-like elements.
 */
import { NO, YES, pickFor, pickOption, renderText } from '@/shared/format';
import { normalize, type Resolved } from '@/shared/matching';
import { currentValue, type Field } from './detect';
import { byId, cleanText, isOurs, isVisible, rootOf, sleep } from './dom';

export interface FillResult {
  ok: boolean;
  answer?: string;
  reason?: string;
}

const SUBMITISH = /^(submit|apply|apply now|next|continue|review|save|save and continue|send|finish|done|sign in|sign up|log in|log out|register|withdraw|delete|remove|confirm|proceed|accept|pay|upload)\b/i;
/** a real link (navigates when clicked, even synthetically) */
const isNavLink = (el: Element): boolean => {
  const a = el.closest('a[href]');
  const href = a?.getAttribute('href')?.trim() ?? '';
  return !!a && href !== '' && !href.startsWith('#') && !/^javascript:\s*(void|;|$)/i.test(href);
};

/** True for anything that is, or sits inside, a submit / navigation button. */
export function isSubmitLike(el: Element | null | undefined): boolean {
  if (!el || !el.closest) return true;
  if (el.closest('input[type=submit], input[type=image], button[type=submit]')) return true;
  if (isNavLink(el)) return true;
  const btn = el.closest('button');
  if (btn) {
    const t = (btn.getAttribute('type') || '').toLowerCase();
    if ((t === '' && btn.form) || t === 'submit') return true;
  }
  const actor = el.closest('button, [role="button"], a[href], input[type="button"], input[type="reset"]');
  if (actor && actor.getAttribute('aria-haspopup') !== 'listbox') {
    const text = cleanText(actor) || (actor as HTMLInputElement).value || actor.getAttribute('aria-label') || '';
    if (SUBMITISH.test(String(text).trim())) return true;
  }
  return false;
}

/** Full pointer/mouse click sequence; refuses submit-like targets. */
export function safeClick(el: Element): boolean {
  if (isSubmitLike(el)) return false;
  const r = el.getBoundingClientRect();
  const o: MouseEventInit = {
    bubbles: true, cancelable: true, composed: true, view: window, button: 0,
    clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
  };
  el.dispatchEvent(new PointerEvent('pointerover', o));
  el.dispatchEvent(new MouseEvent('mouseover', o));
  el.dispatchEvent(new PointerEvent('pointerdown', o));
  el.dispatchEvent(new MouseEvent('mousedown', o));
  el.dispatchEvent(new PointerEvent('pointerup', o));
  el.dispatchEvent(new MouseEvent('mouseup', o));
  el.dispatchEvent(new MouseEvent('click', o));
  return true;
}

export function fireBlur(el: HTMLElement): void {
  if (el.ownerDocument.activeElement === el) el.blur();
  else {
    el.dispatchEvent(new FocusEvent('blur'));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }
}

type Settable = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** React-safe setter: native prototype setter → input + change (bubbling) → blur. */
export function setNativeValue(el: Settable, value: string, opts?: { keepFocus?: boolean }): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  try { el.focus({ preventScroll: true }); } catch { /* not focusable */ }
  if (setter) setter.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  if (!opts?.keepFocus) fireBlur(el);
}

/** Resolve when pred() is truthy, re-checking on each DOM mutation; null on timeout. */
export function waitFor<T>(pred: () => T | null | undefined | false, timeout: number): Promise<T | null> {
  return new Promise((resolve) => {
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const mo = new MutationObserver(() => check());
    const finish = (v: T | null): void => {
      if (done) return;
      done = true;
      mo.disconnect();
      clearTimeout(timer);
      resolve(v);
    };
    const check = (): void => {
      try {
        const v = pred();
        if (v) finish(v);
      } catch { /* keep waiting */ }
    };
    mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
    timer = setTimeout(() => finish(null), timeout);
    check();
  });
}

interface MenuOption {
  el: Element;
  text: string;
}

const OPTION_SEL = '[role="option"], [data-automation-id="promptOption"], [data-automation-id="menuItem"]';

/**
 * Options of the menu `el` opened. Prefers its aria-controls/aria-owns listbox;
 * ignores options already on screen before we opened it (another widget's list).
 */
export function visibleOptions(el: Element, exclude?: Set<Element>): MenuOption[] {
  const ids = [el.getAttribute('aria-controls'), el.getAttribute('aria-owns')].filter(Boolean).join(' ').split(/\s+/).filter(Boolean);
  let scope: HTMLElement | null = null;
  for (const id of ids) {
    scope = byId(el, id);
    if (scope) break;
  }
  let opts = [...(scope || document).querySelectorAll(OPTION_SEL)];
  if (!opts.length && scope) opts = [...document.querySelectorAll(OPTION_SEL)];
  if (exclude?.size) opts = opts.filter((o) => !exclude.has(o));
  return opts
    .filter((o) => !isOurs(o) && isVisible(o) && o.getAttribute('aria-disabled') !== 'true')
    .map((o) => ({ el: o, text: (o.getAttribute('data-automation-label') || cleanText(o) || o.getAttribute('aria-label') || '').trim() }))
    .filter((o) => o.text);
}

/** Close a menu we opened. No synthetic Escape: modal dialogs would close. */
export function closeCombo(el: HTMLElement): void {
  if (el instanceof HTMLInputElement) {
    try { el.blur(); } catch { /* ignore */ }
    return;
  }
  if (el.getAttribute('aria-expanded') === 'true') safeClick(el);
}

const TYPEABLE_KINDS: ReadonlySet<string> = new Set(['text', 'list', 'cc']);
const SENSITIVE_QUERY = /\b(pan|aadha?ar|passport|uan|bank|ifsc|account|birth|dob|salary|ctc|compensation|phone|mobile|email)\b/i;

const compact = (t: string): string => normalize(t).replace(/[^\p{L}\p{N}]+/gu, '');

/** Custom dropdown: open → wait for options (MutationObserver) → click best → confirm. */
export async function fillCombobox(f: Field, cand: Resolved): Promise<FillResult> {
  const el = f.el;
  const input = el instanceof HTMLInputElement ? el : null;
  el.scrollIntoView({ block: 'center' });
  const opener = input ? el.closest('[class*="control"]') || el : el;
  if (isSubmitLike(opener)) return { ok: false, reason: 'Dropdown is a submit-type button — fill manually' };
  const preexisting = new Set(visibleOptions(el).map((o) => o.el));
  safeClick(opener);
  if (input) try { input.focus(); } catch { /* ignore */ }
  const optsReady = (): MenuOption[] | null => {
    const o = visibleOptions(el, preexisting);
    return o.length ? o : null;
  };
  let opts = (await waitFor(optsReady, input ? 700 : 1500)) || [];
  if (!opts.length && input) {
    // react-select: ArrowDown on the focused input opens the menu.
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true, cancelable: true }));
    opts = (await waitFor(optsReady, 1200)) || [];
  }
  let idx = opts.length ? pickFor(cand, opts.map((o) => o.text), f) : -1;
  const sawOptions = opts.length > 0;
  let typedQuery = '';
  // Typing a query exposes the value to the page even if no option matches, so
  // only non-sensitive kinds (names, places, sources) are ever typed.
  if (idx < 0 && input && TYPEABLE_KINDS.has(cand.kind) && !SENSITIVE_QUERY.test(`${f.hint} ${'key' in cand ? String(cand.key ?? '') : ''}`)) {
    const q = cand.kind === 'list' ? String(cand.value[0] || '') : renderText(cand, f);
    typedQuery = q;
    if (q) {
      setNativeValue(input, q, { keepFocus: true });
      await sleep(150);
      opts = (await waitFor(optsReady, 2500)) || [];
      idx = opts.length ? pickFor(cand, opts.map((o) => o.text), f) : -1;
    }
  }
  if (idx < 0) {
    if (input?.value) setNativeValue(input, '', { keepFocus: true });
    closeCombo(el);
    return { ok: false, reason: opts.length || sawOptions ? 'No dropdown option matched — pick manually' : 'Dropdown options did not appear — pick manually' };
  }
  const chosen = opts[idx];
  chosen.el.scrollIntoView({ block: 'nearest' });
  if (!safeClick(chosen.el)) return { ok: false, reason: 'Refused to click a submit-like element' };
  await waitFor(() => !chosen.el.isConnected || !isVisible(chosen.el), 1500);
  await sleep(100);
  const shownRaw = currentValue(f);
  const shown = compact(shownRaw);
  const want = compact(chosen.text);
  const stillTyped = !!input && !!typedQuery && compact(input.value) === compact(typedQuery) && want !== compact(typedQuery);
  if (shown && !stillTyped && (shown.includes(want) || want.includes(shown))) return { ok: true, answer: chosen.text };
  closeCombo(el);
  return {
    ok: false,
    reason: `Could not confirm the dropdown selection (shows "${shownRaw.slice(0, 40)}", wanted "${chosen.text.slice(0, 40)}"${stillTyped ? ', typed text still in box' : ''}) — check it`,
  };
}

const yesish = (s: string): boolean => YES.has(normalize(s)) || /^(yes|true|checked|i agree|agree)\b/i.test(s.trim());

export interface FillOptions {
  /** replace an existing text value (review rows the user edits in the Sheet) */
  overwrite?: boolean;
}

function fillText(f: Field, cand: Resolved, opts?: FillOptions): FillResult {
  const el = f.el as HTMLInputElement | HTMLTextAreaElement;
  const v = renderText(cand, f);
  if (!v.trim()) return { ok: false, reason: 'Empty answer' };
  if (el.value && !opts?.overwrite) return { ok: false, reason: 'Field already has a value' };
  el.scrollIntoView({ block: 'center' });
  setNativeValue(el, v);
  return el.value ? { ok: true, answer: v } : { ok: false, reason: 'The page rejected the value' };
}

function fillSelect(f: Field, cand: Resolved): FillResult {
  const el = f.el as HTMLSelectElement;
  const opts = [...el.options];
  const idx = pickFor(cand, opts.map((o) => o.text), f);
  if (idx < 0) return { ok: false, reason: 'No option matched' };
  el.scrollIntoView({ block: 'center' });
  setNativeValue(el, opts[idx].value);
  if (el.selectedIndex !== idx) {
    el.selectedIndex = idx;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return { ok: true, answer: opts[idx].text.trim() };
}

function fillRadio(f: Field, cand: Resolved): FillResult {
  const group = f.group || [];
  const options = f.options || [];
  const idx = pickFor(cand, options, f);
  if (idx < 0) return { ok: false, reason: 'No option matched' };
  const inp = group[idx];
  inp.scrollIntoView({ block: 'center' });
  if (!inp.checked) inp.click();
  if (!inp.checked) {
    const lab = inp.closest('label') || (inp.id ? rootOf(inp).querySelector(`label[for="${CSS.escape(inp.id)}"]`) : null);
    if (lab instanceof HTMLElement && !isSubmitLike(lab)) lab.click();
  }
  return inp.checked ? { ok: true, answer: options[idx] } : { ok: false, reason: 'Radio did not stay selected' };
}

async function fillCheckboxGroup(f: Field, cand: Resolved): Promise<FillResult> {
  const group = f.group || [];
  const options = f.options || [];
  const items = cand.kind === 'list' ? cand.value : renderText(cand, f).split(/\s*[,;]\s*/);
  const picked: number[] = [];
  for (const it of items) {
    const i = pickOption(it, options);
    if (i >= 0 && !picked.includes(i)) picked.push(i);
  }
  if (!picked.length) return { ok: false, reason: 'No option matched' };
  for (const i of picked) {
    // Only ever tick — never untick a box the user (or page) ticked.
    if (!group[i].checked) {
      group[i].click();
      await sleep(60);
    }
  }
  return { ok: true, answer: picked.map((i) => options[i]).join(', ') };
}

function fillCheckbox(f: Field, cand: Resolved): FillResult {
  const el = f.el as HTMLInputElement;
  const v = renderText(cand, f);
  if (yesish(v)) {
    if (!el.checked) el.click();
    return el.checked ? { ok: true, answer: 'Checked' } : { ok: false, reason: 'Checkbox did not stay checked' };
  }
  if (NO.has(normalize(v))) {
    return el.checked ? { ok: false, reason: 'Box is already ticked — untick it yourself if needed' } : { ok: true, answer: 'Left unchecked' };
  }
  return { ok: false, reason: 'Answer is not Yes/No' };
}

/** Fill one field with a candidate. Never submits; never touches file inputs. */
export async function fillWith(f: Field, cand: Resolved, opts?: FillOptions): Promise<FillResult> {
  switch (f.kind) {
    case 'text': return fillText(f, cand, opts);
    case 'select': return fillSelect(f, cand);
    case 'radio': return fillRadio(f, cand);
    case 'checkboxGroup': return fillCheckboxGroup(f, cand);
    case 'checkbox': return fillCheckbox(f, cand);
    case 'combobox': return fillCombobox(f, cand);
    case 'file': return { ok: false, reason: 'Files must be uploaded manually' };
    default: return { ok: false, reason: 'Unsupported field' };
  }
}
