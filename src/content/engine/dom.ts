/**
 * DOM helpers for the fill engine: visibility, text extraction and label
 * derivation. Framework-agnostic — never imports React.
 */
import { isPlaceholderText } from '@/shared/format';

/** Attribute on our own UI host; everything inside it is ignored by the engine. */
export const HOST_ATTR = 'data-jaf-host';

export const isOurs = (el: Element | null | undefined): boolean => !!(el && el.closest && el.closest(`[${HOST_ATTR}]`));

type VisibilityOpts = { checkVisibilityCSS?: boolean; checkOpacity?: boolean };
const checkVis = (el: Element, opts: VisibilityOpts): boolean =>
  typeof (el as Element & { checkVisibility?: unknown }).checkVisibility !== 'function' ||
  (el as Element & { checkVisibility: (o: VisibilityOpts) => boolean }).checkVisibility(opts);

export function isVisible(el: Element | null | undefined): boolean {
  if (!el || !el.isConnected) return false;
  if (!checkVis(el, { checkVisibilityCSS: true })) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

const MIN_FIELD_PX = 8;
const MIN_EFFECTIVE_OPACITY = 0.2;
const MAX_ANCESTORS = 30;

/**
 * Hidden-by-ancestor tricks: cumulative opacity below 0.2, clip/clip-path, or an
 * overflow-clipping ancestor that does not overlap the field (e.g. height:0).
 */
function hiddenByAncestors(el: Element, r: DOMRect): boolean {
  let opacity = 1;
  let n: Element | null = el;
  for (let i = 0; n && i < MAX_ANCESTORS; i++, n = n.parentElement) {
    const cs = getComputedStyle(n);
    opacity *= parseFloat(cs.opacity || '1');
    if (opacity < MIN_EFFECTIVE_OPACITY) return true;
    if (cs.clipPath && cs.clipPath !== 'none') return true;
    if (cs.position === 'absolute' && cs.clip && cs.clip !== 'auto') return true;
    if (n !== el && cs.overflow !== 'visible') {
      const a = n.getBoundingClientRect();
      // A tiny clipping box (height:0; overflow:hidden) hides everything inside it.
      if (a.width < MIN_FIELD_PX || a.height < MIN_FIELD_PX) return true;
      // overflow:hidden/clip boxes hide what lies outside them for good; scrollable
      // ones (modals, side panels) do not — the user can scroll there.
      if (/hidden|clip/.test(cs.overflow)) {
        const w = Math.min(r.right, a.right) - Math.max(r.left, a.left);
        const h = Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top);
        if (w < MIN_FIELD_PX / 2 || h < MIN_FIELD_PX / 2) return true;
      }
    }
  }
  return false;
}
/**
 * Stricter check for controls that would receive profile data: rejects the
 * classic autofill-exfiltration tricks (opacity:0, 1×1 px, positioned off the
 * page). Radios/checkboxes are judged by their visible label instead.
 */
export function isPlausibleTarget(el: Element | null | undefined): boolean {
  if (!el || !isVisible(el)) return false;
  if (!checkVis(el, { checkOpacity: true, checkVisibilityCSS: true })) return false;
  const r = el.getBoundingClientRect();
  if (r.width < MIN_FIELD_PX || r.height < MIN_FIELD_PX) return false;
  if (hiddenByAncestors(el, r)) return false;
  const docW = Math.max(document.documentElement.scrollWidth, innerWidth);
  const left = r.left + scrollX;
  const top = r.top + scrollY;
  return left + r.width > 0 && top + r.height > 0 && left < docW;
}

const MIN_COMBO_PX = 40;
/** Combobox inputs (react-select) are tiny; judge the nearest reasonably sized box around them. */
export function comboContainer(el: Element): Element {
  let c = el.parentElement;
  for (let i = 0; i < 6 && c; i++, c = c.parentElement) {
    if (c.getBoundingClientRect().width >= MIN_COMBO_PX) return c;
  }
  return el;
}

const SKIP_TEXT_TAGS = /^(SELECT|OPTION|TEXTAREA|INPUT|SCRIPT|STYLE|NOSCRIPT|BUTTON|SVG|TEMPLATE)$/i;
/** Text of a node, skipping form controls, option lists, scripts and hidden decorations. */
export function cleanText(node: Node | null | undefined): string {
  if (!node) return '';
  const parts: string[] = [];
  const walk = (n: Node, isRoot: boolean): void => {
    if (n.nodeType === Node.TEXT_NODE) {
      parts.push(n.nodeValue || '');
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const el = n as Element;
    if (!isRoot) {
      if (SKIP_TEXT_TAGS.test(el.tagName)) return;
      const role = el.getAttribute('role');
      if (role === 'listbox' || role === 'option') return;
      if (!checkVis(el, { checkVisibilityCSS: true, checkOpacity: true })) return; // "Loading", "No results", hidden decoys
      const fs = parseFloat(getComputedStyle(el).fontSize || '16');
      if (fs < 2) return; // font-size:0 text cannot be read by the user
    }
    for (const c of el.childNodes) walk(c, false);
  };
  walk(node, true);
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 300);
}

type QueryRoot = Document | ShadowRoot;
export function rootOf(el: Element): QueryRoot {
  const r = el.getRootNode();
  return r instanceof ShadowRoot || r instanceof Document ? r : el.ownerDocument;
}

export function byId(el: Element, id: string): HTMLElement | null {
  const r = rootOf(el);
  return (r.getElementById ? r.getElementById(id) : null) || el.ownerDocument.getElementById(id);
}

export function labelFor(el: Element): HTMLLabelElement | null {
  if (!el.id) return null;
  try {
    return rootOf(el).querySelector<HTMLLabelElement>(`label[for="${CSS.escape(el.id)}"]`);
  } catch {
    return null;
  }
}

const idsText = (el: Element, ids: string): string =>
  ids.split(/\s+/).map((id) => cleanText(byId(el, id))).filter(Boolean).join(' ').trim();

const EXAMPLE_PH = /^\s*(e\.?\s?g\.?|eg\b|ex\b|example|type here|type your|enter here|your answer|start typing|search|select|choose|dd|mm|yyyy|\d)/i;

export function precedingText(el: Element): string {
  let node: Element | null = el;
  for (let depth = 0; depth < 5 && node && node.parentElement; depth++) {
    let sib: ChildNode | null = node.previousSibling;
    let hops = 0;
    while (sib && hops++ < 8) {
      if (sib.nodeType === Node.TEXT_NODE) {
        const t = (sib.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (t.length > 1) return t.slice(0, 300);
      } else if (sib.nodeType === Node.ELEMENT_NODE) {
        const se = sib as Element;
        if (!isOurs(se) && !/^(SCRIPT|STYLE|NOSCRIPT|BR|HR|TEMPLATE)$/.test(se.tagName)) {
          if (se.matches('input,select,textarea')) {
            sib = sib.previousSibling;
            continue;
          }
          if (se.querySelector('input:not([type=hidden]),select,textarea,[role=combobox]')) return '';
          const t = cleanText(se);
          if (t.length > 1) return t;
        }
      }
      sib = sib.previousSibling;
    }
    node = node.parentElement;
    if (node && /^(FORM|BODY|HTML)$/.test(node.tagName)) break;
  }
  return '';
}

export function tableCellText(el: Element): string {
  const td = el.closest('td');
  if (!td) return '';
  let prev = td.previousElementSibling;
  while (prev) {
    const t = cleanText(prev);
    if (t) return t;
    prev = prev.previousElementSibling;
  }
  const table = td.closest('table');
  const th = table ? table.querySelectorAll('th')[td.cellIndex] : undefined;
  return th ? cleanText(th) : '';
}

/**
 * Label priority: <label for> → wrapping label → aria-label → aria-labelledby →
 * placeholder → preceding text → table cell → select placeholder option.
 */
export function deriveLabel(el: Element): string {
  const lf = cleanText(labelFor(el));
  if (lf) return lf;
  const wrap = el.closest('label');
  if (wrap) {
    const t = cleanText(wrap);
    if (t) return t;
  }
  const al = (el.getAttribute('aria-label') || '').trim();
  if (al && !EXAMPLE_PH.test(al)) return al;
  const lb = el.getAttribute('aria-labelledby');
  if (lb) {
    const t = idsText(el, lb);
    if (t) return t;
  }
  const ph = (el.getAttribute('placeholder') || '').trim();
  if (ph && !EXAMPLE_PH.test(ph)) return ph;
  const pt = precedingText(el);
  if (pt) return pt;
  const tc = tableCellText(el);
  if (tc) return tc;
  if (el instanceof HTMLSelectElement && el.options.length) {
    const first = el.options[0].text;
    if (isPlaceholderText(first) && first.trim().length > 8) return first;
  }
  return al || ph || '';
}

export function optionLabel(inp: HTMLInputElement): string {
  const lf = cleanText(labelFor(inp));
  if (lf) return lf;
  const wrap = inp.closest('label');
  if (wrap) {
    const t = cleanText(wrap);
    if (t) return t;
  }
  const al = inp.getAttribute('aria-label');
  if (al) return al.trim();
  let n: ChildNode | null = inp.nextSibling;
  while (n && n.nodeType === Node.TEXT_NODE && !(n.nodeValue || '').trim()) n = n.nextSibling;
  if (n) {
    const t = n.nodeType === Node.TEXT_NODE ? (n.nodeValue || '').trim() : cleanText(n);
    if (t) return t.slice(0, 120);
  }
  return inp.value || '';
}

export function commonAncestor(nodes: Element[]): Element | null {
  let a = nodes[0]?.parentElement ?? null;
  while (a && !nodes.every((n) => a!.contains(n))) a = a.parentElement;
  return a;
}

export function groupLabel(inputs: HTMLInputElement[]): string {
  const first = inputs[0];
  const fs = first.closest('fieldset');
  if (fs && inputs.every((i) => fs.contains(i))) {
    const t = cleanText(fs.querySelector('legend'));
    if (t) return t;
  }
  const rg = first.closest('[role=radiogroup],[role=group]');
  if (rg && inputs.every((i) => rg.contains(i))) {
    const al = rg.getAttribute('aria-label');
    if (al) return al.trim();
    const lb = rg.getAttribute('aria-labelledby');
    const t = lb ? idsText(rg, lb) : '';
    if (t) return t;
  }
  const cont = commonAncestor(inputs);
  if (!cont) return '';
  const lead: string[] = [];
  for (const c of cont.childNodes) {
    if (c.nodeType === Node.ELEMENT_NODE) {
      const ce = c as Element;
      if (ce.contains(first) || ce.matches('label') || ce.querySelector('input')) break;
    }
    const t = c.nodeType === Node.TEXT_NODE ? (c.nodeValue || '').trim() : cleanText(c);
    if (t) lead.push(t);
  }
  if (lead.length) return lead.join(' ').slice(0, 300);
  const al = cont.getAttribute('aria-label');
  if (al) return al.trim();
  const lb = cont.getAttribute('aria-labelledby');
  const t = lb ? idsText(cont, lb) : '';
  return t || precedingText(cont) || tableCellText(first);
}

const GENERIC_UPLOAD = /^(attach|upload|browse|choose|select|add|drop)\b/i;
/** File inputs often have a generic "Attach" label; prefer the group's caption ("Resume/CV"). */
export function fileLabel(el: Element): string {
  const own = deriveLabel(el) || '';
  if (own && !GENERIC_UPLOAD.test(own.trim()) && own.length > 3) return own;
  const g = el.closest('[role=group], fieldset');
  if (g) {
    const lb = g.getAttribute('aria-labelledby');
    const t = (lb && idsText(g, lb)) || cleanText(g.querySelector('legend')) || cleanText(g.firstElementChild);
    if (t && !/^(attach|upload)/i.test(t)) return t;
  }
  return precedingText(el.parentElement || el) || own || el.getAttribute('name') || 'File upload';
}

const SENSITIVE_RE = /captcha|recaptcha|otp|one.?time|verification.?code|passw|cvv|card.?number/i;
export function looksSensitive(el: Element): boolean {
  const s = [el.getAttribute('name'), el.id, el.getAttribute('autocomplete'), String(el.getAttribute('class') || '')].join(' ');
  return SENSITIVE_RE.test(s) || el.getAttribute('autocomplete') === 'one-time-code';
}

export function inSearchBox(el: Element): boolean {
  return !!el.closest('[role=search]') || /^(q|query|search|keywords?)$/i.test(el.getAttribute('name') || '') || el.getAttribute('role') === 'searchbox';
}

const ENHANCED_RE = /select2|chosen|selectize|choices|ts-wrapper|nice-select|bootstrap-select/i;
export function enhancedSibling(sel: Element): Element | null {
  const sib = sel.nextElementSibling;
  if (sib && ENHANCED_RE.test(String(sib.getAttribute('class') || ''))) return sib;
  const p = sel.parentElement;
  if (p && ENHANCED_RE.test(String(p.getAttribute('class') || ''))) return p;
  return null;
}

/** All open shadow roots under the document (some ATS use web components). */
export function allRoots(doc: Document): QueryRoot[] {
  const roots: QueryRoot[] = [doc];
  const stack: QueryRoot[] = [doc];
  while (stack.length) {
    const r = stack.pop()!;
    const walker = doc.createTreeWalker(r, NodeFilter.SHOW_ELEMENT);
    let n: Node | null = walker.currentNode;
    while (n) {
      const el = n as Element;
      if (el.shadowRoot && !isOurs(el)) {
        roots.push(el.shadowRoot);
        stack.push(el.shadowRoot);
      }
      n = walker.nextNode();
    }
  }
  return roots;
}

export function isComboInput(el: Element): boolean {
  return el.getAttribute('role') === 'combobox' || (el.getAttribute('aria-autocomplete') === 'list' && el.hasAttribute('aria-expanded'));
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** Human pacing between fills: 250–600 ms. */
export const humanDelay = (): Promise<void> => sleep(250 + Math.floor(Math.random() * 351));
