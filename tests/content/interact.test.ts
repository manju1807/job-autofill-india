// @vitest-environment jsdom
/** DOM-level rules of the fill engine: never submit, React-safe setter, never uncheck, never set files. */
import { beforeAll, describe, expect, it } from 'vitest';
import { fileKindOf, type Field } from '@/content/engine/detect';
import { fillWith, isSubmitLike, safeClick, setNativeValue } from '@/content/engine/interact';
import { COVER_LETTER_KEY, REVIEW_KEYS, candidatesFor, decide } from '@/shared/matching';
import { mergeProfile } from '@/shared/profile';
import type { Resolved } from '@/shared/matching';

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined; // not implemented in jsdom
});

const text = (value: string): Resolved => ({ kind: 'text', value });

function field(el: HTMLElement, kind: Field['kind'], extra: Partial<Field> = {}): Field {
  return { el, kind, label: 'x', hint: 'x', rawHint: 'x', inputType: 'text', placeholder: '', ...extra };
}

function html(markup: string): HTMLElement {
  document.body.innerHTML = markup;
  return document.body;
}

describe('isSubmitLike (NO-AUTO-SUBMIT guard)', () => {
  it('flags submit buttons, default-type form buttons and "Next"/"Apply" actors', () => {
    html(`<form><button id="a">Go</button><button id="b" type="button">Next</button><input id="c" type="submit"></form>
      <a id="d" href="#">Apply now</a><button id="e" type="button" aria-haspopup="listbox">Select…</button><div id="f">option</div>`);
    for (const id of ['a', 'b', 'c', 'd']) expect(isSubmitLike(document.getElementById(id))).toBe(true);
    expect(isSubmitLike(document.getElementById('e'))).toBe(false);
    expect(isSubmitLike(document.getElementById('f'))).toBe(false);
  });

  it('safeClick refuses submit-like elements', () => {
    html('<form><button id="s" type="submit">Submit</button></form>');
    let clicked = false;
    const s = document.getElementById('s') as HTMLButtonElement;
    s.addEventListener('click', () => { clicked = true; });
    expect(safeClick(s)).toBe(false);
    expect(clicked).toBe(false);
  });
});

describe('setNativeValue', () => {
  it('sets the value and fires bubbling input + change events', () => {
    html('<input id="i">');
    const i = document.getElementById('i') as HTMLInputElement;
    const seen: string[] = [];
    document.body.addEventListener('input', () => seen.push('input'));
    document.body.addEventListener('change', () => seen.push('change'));
    setNativeValue(i, 'Asha');
    expect(i.value).toBe('Asha');
    expect(seen).toEqual(['input', 'change']);
  });
});

describe('fillWith', () => {
  it('picks the closest native select option', async () => {
    html('<select id="n"><option value="">Select</option><option>15 Days</option><option>30 Days</option></select>');
    const s = document.getElementById('n') as HTMLSelectElement;
    const res = await fillWith(field(s, 'select'), { kind: 'notice', value: { days: 30, serving: false, lwd: '' } });
    expect(res).toEqual({ ok: true, answer: '30 Days' });
    expect(s.value).toBe('30 Days');
  });

  it('never overwrites a text value unless asked (review edits)', async () => {
    html('<textarea id="t">Existing</textarea>');
    const t = document.getElementById('t') as HTMLTextAreaElement;
    expect((await fillWith(field(t, 'text'), text('New'))).ok).toBe(false);
    expect(t.value).toBe('Existing');
    expect((await fillWith(field(t, 'text'), text('New'), { overwrite: true })).ok).toBe(true);
    expect(t.value).toBe('New');
  });

  it('never unticks a checkbox', async () => {
    html('<input id="c" type="checkbox" checked>');
    const c = document.getElementById('c') as HTMLInputElement;
    const res = await fillWith(field(c, 'checkbox'), text('No'));
    expect(res.ok).toBe(false);
    expect(c.checked).toBe(true);
  });

  it('never sets a file input', async () => {
    html('<input id="f" type="file">');
    const f = document.getElementById('f') as HTMLInputElement;
    const res = await fillWith(field(f, 'file'), text('C:\\resume.pdf'));
    expect(res.ok).toBe(false);
    expect(f.files?.length ?? 0).toBe(0);
  });
});

describe('per-job answers', () => {
  it('classifies upload labels', () => {
    expect(fileKindOf('Upload Resume/CV')).toBe('resume');
    expect(fileKindOf('Cover letter (PDF)')).toBe('cover');
    expect(fileKindOf('Photo')).toBe('other');
  });

  it('cover letter resolves to the default and is a review key', () => {
    const P = mergeProfile({ default_cover_letter: 'Dear Hiring Team' });
    const d = decide(candidatesFor('Cover Letter', P, []));
    expect(d.status).toBe('ok');
    if (d.status !== 'ok') return;
    expect(d.cand.key).toBe(COVER_LETTER_KEY);
    expect(d.cand.value).toBe('Dear Hiring Team');
    expect(REVIEW_KEYS.has(COVER_LETTER_KEY)).toBe(true);
  });
});

describe('security hardening', () => {
  it('refuses navigation links and destructive buttons', () => {
    html(`<a id="nav" href="/jobs/other">Other job</a><a id="hash" href="#">Pick</a>
      <button id="w" type="button">Withdraw application</button><div role="option" id="o">Accept offer letter</div>`);
    expect(isSubmitLike(document.getElementById('nav'))).toBe(true);
    expect(isSubmitLike(document.getElementById('hash'))).toBe(false);
    expect(isSubmitLike(document.getElementById('w'))).toBe(true);
    expect(isSubmitLike(document.getElementById('o'))).toBe(false); // options are judged by role, not text
  });
});
