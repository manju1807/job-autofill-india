/**
 * Field detection: find every fillable control in this frame (incl. open shadow
 * roots), derive its label, and read its current value.
 */
import { isPlaceholderText, type FieldContext } from '@/shared/format';
import { normalize } from '@/shared/matching';
import {
  allRoots, cleanText, comboContainer, deriveLabel, enhancedSibling, fileLabel, groupLabel, inSearchBox,
  isComboInput, isOurs, isPlausibleTarget, isVisible, labelFor, looksSensitive, optionLabel, precedingText,
} from './dom';

export type FieldKind = 'text' | 'select' | 'radio' | 'checkboxGroup' | 'checkbox' | 'combobox' | 'file';
export type FileKind = 'resume' | 'cover' | 'other';

export interface Field extends FieldContext {
  kind: FieldKind;
  el: HTMLElement;
  label: string;
  group?: HTMLInputElement[];
  options?: string[];
  fileKind?: FileKind;
}

const SKIP_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'password', 'search', 'range', 'color']);
const FILE_HINT = /resume|cv|cover|photo|document|upload|attach/i;
const RESUME_RE = /resume|\bcv\b|curriculum/i;
const DROPZONE_SEL = '[class*="dropzone" i], [class*="drop-zone" i], [class*="file-drop" i], [data-testid*="upload" i], button, [role="button"], label';
const DROPZONE_TEXT = /(upload|attach|drop|choose|add|browse)\b.{0,30}\b(resume|cv)\b|\b(resume|cv)\b.{0,30}\b(upload|attach|drop|browse)/i;

export function fileKindOf(label: string): FileKind {
  if (RESUME_RE.test(label)) return 'resume';
  if (/cover/i.test(label)) return 'cover';
  return 'other';
}

type RawField = Omit<Field, keyof FieldContext> & { inputType?: string };

function collectInput(el: HTMLInputElement, root: Document | ShadowRoot, seenGroups: Set<string>, out: RawField[]): void {
  const type = (el.getAttribute('type') || 'text').toLowerCase();
  if (SKIP_TYPES.has(type) || looksSensitive(el) || inSearchBox(el)) return;
  if (type === 'file') {
    const label = fileLabel(el);
    if (isVisible(el) || FILE_HINT.test(`${label} ${el.name} ${el.id}`)) {
      out.push({ kind: 'file', el, label: label || 'File upload', fileKind: fileKindOf(`${label} ${el.name} ${el.id}`) });
    }
    return;
  }
  if (type === 'radio' || type === 'checkbox') {
    const name = el.name;
    const scope: ParentNode = el.form || root;
    const group = name
      ? [...scope.querySelectorAll<HTMLInputElement>(`input[type="${type}"][name="${CSS.escape(name)}"]`)].filter((i) => !i.disabled)
      : [el];
    const gkey = type + '|' + (name || Math.random());
    if (name && seenGroups.has(gkey)) return;
    seenGroups.add(gkey);
    const vis = group.filter((i) => isVisible(i) || isVisible(i.closest('label')) || isVisible(labelFor(i)));
    if (!vis.length) return;
    if (type === 'radio' || vis.length > 1) {
      out.push({ kind: type === 'radio' ? 'radio' : 'checkboxGroup', el: vis[0], group: vis, label: groupLabel(vis), options: vis.map(optionLabel) });
    } else {
      out.push({ kind: 'checkbox', el, label: deriveLabel(el) });
    }
    return;
  }
  if (el.readOnly && !isComboInput(el)) return;
  const ok = isComboInput(el) ? isVisible(el) && isPlausibleTarget(comboContainer(el)) : isPlausibleTarget(el);
  if (!ok) return;
  out.push({ kind: isComboInput(el) ? 'combobox' : 'text', el, inputType: type, label: deriveLabel(el) });
}

/** "Upload resume" buttons / drop zones without a detectable file input. */
function collectDropzones(out: RawField[]): void {
  if (out.some((f) => f.kind === 'file' && f.fileKind === 'resume')) return;
  for (const el of document.querySelectorAll<HTMLElement>(DROPZONE_SEL)) {
    if (isOurs(el) || !isVisible(el)) continue;
    const text = cleanText(el) || el.getAttribute('aria-label') || '';
    if (!DROPZONE_TEXT.test(text)) continue;
    out.push({ kind: 'file', el, label: precedingText(el) && !DROPZONE_TEXT.test(precedingText(el)) ? `${precedingText(el)} — ${text}`.slice(0, 140) : text.slice(0, 140), fileKind: 'resume' });
    return; // one resume reminder is enough
  }
}

/** Collect fillable fields in DOM order. */
export function collectFields(): Field[] {
  const raw: RawField[] = [];
  const seenGroups = new Set<string>();
  for (const root of allRoots(document)) {
    const els = root.querySelectorAll<HTMLElement>('input, select, textarea, [role="combobox"], [aria-haspopup="listbox"]');
    for (const el of els) {
      if (isOurs(el) || (el as HTMLInputElement).disabled) continue;
      if (el instanceof HTMLInputElement) {
        collectInput(el, root, seenGroups, raw);
      } else if (el instanceof HTMLSelectElement) {
        const enh = enhancedSibling(el);
        if (!isPlausibleTarget(el) && !(enh && isPlausibleTarget(enh))) continue;
        raw.push({ kind: 'select', el, label: deriveLabel(el) || (enh ? precedingText(enh) : '') });
      } else if (el instanceof HTMLTextAreaElement) {
        if (!isPlausibleTarget(el) || el.readOnly || looksSensitive(el)) continue;
        raw.push({ kind: 'text', el, inputType: 'textarea', label: deriveLabel(el) });
      } else {
        // div/button-based dropdown. Skip containers whose inner input is handled already.
        if (el.querySelector('input:not([type=hidden]), select')) continue;
        if (!isPlausibleTarget(el)) continue;
        raw.push({ kind: 'combobox', el, label: deriveLabel(el) });
      }
    }
  }
  collectDropzones(raw);
  raw.sort((a, b) => (a.el === b.el ? 0 : a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  return raw.map((f) => {
    const placeholder = f.el.getAttribute('placeholder') || '';
    const rawHint = `${f.label} ${placeholder}`;
    return {
      ...f,
      placeholder,
      rawHint,
      hint: normalize(rawHint),
      step: f.el.getAttribute('step') || '',
      inputType: f.inputType || (f.kind === 'select' ? 'select' : f.kind),
    };
  });
}

/** Number of non-file fields (form detection for the floating button). */
export function countFillable(): number {
  try {
    return collectFields().filter((f) => f.kind !== 'file').length;
  } catch {
    return 0;
  }
}

// ── Current value / "already filled" detection ─────────────────────────

export function comboDisplayText(f: Field): string {
  const el = f.el;
  if (!(el instanceof HTMLInputElement)) return cleanText(el) || el.getAttribute('aria-valuetext') || '';
  if (el.value) return el.value;
  let c = el.parentElement;
  for (let i = 0; i < 5 && c; i++, c = c.parentElement) {
    const single = c.querySelector('[class*="single-value"],[class*="singleValue"],[class*="multi-value"],[class*="multiValue"],[class*="selected-value"]');
    if (single) return cleanText(single);
    if (/control/i.test(c.getAttribute('class') || '')) {
      const ph = [...c.querySelectorAll('[class*="placeholder"]')].map((n) => cleanText(n)).join(' ');
      return cleanText(c).replace(ph, '').trim();
    }
  }
  return '';
}

/** The value a field currently shows ('' when empty / placeholder). */
export function currentValue(f: Field): string {
  const el = f.el;
  switch (f.kind) {
    case 'text':
      return (el as HTMLInputElement | HTMLTextAreaElement).value;
    case 'select': {
      const s = el as HTMLSelectElement;
      const o = s.options[s.selectedIndex];
      return o && o.value !== '' && !isPlaceholderText(o.text) ? o.text.trim() : '';
    }
    case 'radio':
    case 'checkboxGroup': {
      const on = (f.group || []).filter((i) => i.checked);
      return on.length ? on.map(optionLabel).join(', ') : '';
    }
    case 'checkbox':
      return (el as HTMLInputElement).checked ? 'checked' : '';
    case 'combobox': {
      const t = comboDisplayText(f);
      return isPlaceholderText(t) || /^select|choose/i.test(t) ? '' : t;
    }
    default:
      return '';
  }
}

// Show the button only on pages that look like an application (cheap signals).
const JOBISH = /apply|application|career|job|resume|recruit|hiring|candidate|talent|vacanc|opening|naukri/i;
export function looksLikeJobPage(): boolean {
  if (JOBISH.test(location.href) || JOBISH.test(document.title || '')) return true;
  return !!document.querySelector('input[type="file"][name*="resume" i], input[type="file"][id*="resume" i], input[type="file"][name*="cv" i]');
}
