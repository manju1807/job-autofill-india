// End-to-end acceptance test for the built extension (dist/). Loads it unpacked
// into Edge/Chromium, drives it over the DevTools protocol (Node 22+ built-in
// WebSocket — no npm deps), and checks the README acceptance tests.
//
//   npm run build && node tests/e2e/e2e.cjs [--headed] [--debug] [--browser "path\to\msedge.exe"] [--url https://...]
//
// With --url it runs a live check on a public job form (fills, never submits).
'use strict';
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const args = process.argv.slice(2);
const argVal = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const ROOT = path.resolve(__dirname, '..', '..');
const EXT = path.join(ROOT, 'dist');
const HARNESS = path.join(__dirname, 'harness');
const BROWSER = argVal('--browser') || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const LIVE_URL = argVal('--url');
const HEADED = args.includes('--headed');
const DEBUG = args.includes('--debug');
const PORT = 9334;
const SHOTS = args.includes('--shots') ? path.join(__dirname, 'shots') : null;

async function shot(cdp, s, name, clip) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }, s);
  fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); this.listeners = new Set(); }
  open() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(new Error('ws error ' + (e.message || '')));
      this.ws.onmessage = (m) => {
        const d = JSON.parse(m.data);
        if (d.id && this.pending.has(d.id)) {
          const p = this.pending.get(d.id);
          this.pending.delete(d.id);
          if (d.error) p.reject(new Error(d.error.message)); else p.resolve(d.result);
        } else for (const l of this.listeners) l(d);
      };
    });
  }
  close() { try { this.ws.close(); } catch (e) { /* */ } }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(sessionId, expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error('eval failed: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result.value;
  }
}

async function waitUntil(fn, timeout, every = 300) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = null; }
    await sleep(every);
  }
  return last;
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + String(detail).slice(0, 300) : ''}\n`);
}

// ── Browser lifecycle ─────────────────────────────────────────────────
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jafpro-e2e-'));
const dlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jafpro-dl-'));
const errors = []; // uncaught exceptions + extension console errors

function killBrowser() {
  if (process.platform !== 'win32') return;
  // Edge's launcher exits early: kill every process using this run's unique profile dir.
  const ps = `Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like '*${path.basename(profileDir)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  try { execFileSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'ignore' }); } catch (e) { /* */ }
}

/** Number of browser processes still using this run's profile dir. */
function browserProcessCount() {
  if (process.platform !== 'win32') return 0;
  const ps = `@(Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'msedge*' -and $_.CommandLine -like '*${path.basename(profileDir)}*' }).Count`;
  try { return Number(execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim()) || 0; } catch (e) { return 0; }
}

async function launch() {
  const flags = [
    `--user-data-dir=${profileDir}`, `--remote-debugging-port=${PORT}`, `--load-extension=${EXT}`, `--disable-extensions-except=${EXT}`,
    '--host-resolver-rules=MAP widget.test 127.0.0.1', '--no-first-run', '--no-default-browser-check',
    '--disable-features=DisableLoadExtensionCommandLineSwitch', '--window-size=1280,900', ...(HEADED ? [] : ['--headless=new']), 'about:blank',
  ];
  spawn(BROWSER, flags, { stdio: 'ignore' });
  const ver = await waitUntil(() => fetch(`http://127.0.0.1:${PORT}/json/version`).then((r) => r.json()), 20000, 500);
  if (!ver) throw new Error('browser did not expose DevTools');
  const cdp = new CDP(ver.webSocketDebuggerUrl);
  await cdp.open();
  await cdp.send('Target.setDiscoverTargets', { discover: true });
  cdp.listeners.add((d) => {
    if (d.method === 'Runtime.exceptionThrown') {
      const ex = d.params.exceptionDetails;
      const text = (ex.exception && ex.exception.description) || ex.text || '';
      if (!/unpkg|react-dom\.development/.test(text)) errors.push(text.slice(0, 300));
      if (DEBUG) process.stdout.write(`[exception] ${text.slice(0, 500)}\n`);
    }
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
      const text = d.params.args.map((a) => a.value || a.description).join(' ');
      const frame = (d.params.stackTrace && d.params.stackTrace.callFrames[0]) || {};
      if (/^chrome-extension:/.test(frame.url || '')) errors.push('console.error ' + text.slice(0, 300));
      if (DEBUG) process.stdout.write(`[console.error] ${text.slice(0, 400)} @ ${frame.url || ''}\n`);
    }
    if (d.method === 'Target.attachedToTarget') {
      cdp.send('Runtime.enable', {}, d.params.sessionId).catch(() => 0);
    }
    if (d.method === 'Page.javascriptDialogOpening') cdp.send('Page.handleJavaScriptDialog', { accept: true }, d.sessionId).catch(() => 0);
  });
  return cdp;
}

async function findWorker(cdp) {
  const attached = new Map();
  return waitUntil(async () => {
    for (const t of (await cdp.send('Target.getTargets')).targetInfos) {
      if (t.type !== 'service_worker' || !/^chrome-extension:.*\/service-worker-loader\.js$/.test(t.url)) continue;
      if (!attached.has(t.targetId)) attached.set(t.targetId, (await cdp.send('Target.attachToTarget', { targetId: t.targetId, flatten: true })).sessionId);
      const s = attached.get(t.targetId);
      const name = await cdp.eval(s, `chrome.runtime.getManifest().name`).catch(() => '');
      if (name === 'Job Autofill India') return { extId: t.url.split('/')[2], s };
    }
    return null;
  }, 15000, 500);
}

async function openPage(cdp, url) {
  const { targetId } = await cdp.send('Target.createTarget', { url });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true }, sessionId);
  return { targetId, sessionId };
}

// ── Panel access (closed shadow root → DevTools DOM domain pierces it) ──
async function inPanel(cdp, s, fnDecl) {
  const doc = await cdp.send('DOM.getDocument', { depth: -1, pierce: true }, s);
  const find = (n) => {
    if (n.attributes && n.attributes.includes('data-jaf-host')) return n;
    for (const c of n.children || []) { const r = find(c); if (r) return r; }
    return null;
  };
  const host = find(doc.root);
  if (!host || !host.shadowRoots || !host.shadowRoots.length) return null;
  const { object } = await cdp.send('DOM.resolveNode', { nodeId: host.shadowRoots[0].nodeId }, s);
  const r = await cdp.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: fnDecl, returnByValue: true, awaitPromise: true }, s);
  return r.result ? r.result.value : null;
}

const PANEL_STATE = `function () {
  const sr = this;
  const sheet = sr.querySelector('[data-jaf-sheet]');
  const label = (r) => { const b = r.querySelector('button'); return b ? b.textContent.trim() : ''; };
  return {
    fab: !!sr.querySelector('[data-jaf-fab]'),
    sheet: !!sheet,
    filling: !!(sheet && sheet.querySelector('[aria-live]')),
    dup: (sr.querySelector('[data-jaf-duplicate]') || {}).textContent || '',
    counts: [...sr.querySelectorAll('[data-jaf-count]')].map((b) => b.textContent.trim()),
    resumeRadios: [...sr.querySelectorAll('[role=radio]')].map((r) => ({ checked: r.getAttribute('aria-checked') === 'true', id: r.id })),
    toasts: [...sr.querySelectorAll('[data-sonner-toast]')].map((t) => t.textContent.trim()),
    rows: [...sr.querySelectorAll('[data-jaf-row]')].map((r) => ({
      status: r.dataset.status, review: r.hasAttribute('data-review'), label: label(r), text: r.textContent,
      textarea: r.querySelector('textarea') ? r.querySelector('textarea').value : null,
    })),
  };
}`;

const panelState = (cdp, s) => inPanel(cdp, s, PANEL_STATE).catch(() => null);

/** Real (trusted) click at the centre of a panel element chosen by `selectorFn(shadowRoot)`. */
async function clickInPanel(cdp, s, selectorFn) {
  const pt = await inPanel(cdp, s, `function () { const el = (${selectorFn})(this); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }`);
  if (!pt) return false;
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y }, s);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', { type, x: pt.x, y: pt.y, button: 'left', clickCount: 1 }, s);
  }
  return true;
}

async function pressShortcut(cdp, s) {
  for (const type of ['keyDown', 'keyUp']) {
    await cdp.send('Input.dispatchKeyEvent', { type, modifiers: 2 | 8, key: 'F', code: 'KeyF', windowsVirtualKeyCode: 70 }, s);
  }
}

const waitPanelDone = (cdp, s, minRows) => waitUntil(async () => {
  const p = await panelState(cdp, s);
  return p && p.sheet && !p.filling && p.rows.length >= minRows && p.rows.every((r) => r.label) ? p : null;
}, 45000, 700);

const rowBy = (p, re) => p && p.rows.find((r) => re.test(r.label));
const rowSel = (re) => `(sr) => [...sr.querySelectorAll('[data-jaf-row]')].find((r) => ${re}.test(r.querySelector('button').textContent))`;
const readState = async (cdp, s) => JSON.parse(await cdp.eval(s, `document.querySelector('#state').textContent`));

async function addResumeViaOptions(cdp, extId) {
  const opt = await openPage(cdp, `chrome-extension://${extId}/src/options/index.html#resumes`);
  await waitUntil(() => cdp.eval(opt.sessionId, `!!document.querySelector('#resume-name')`), 10000);
  const resumeFile = path.join(dlDir, 'Asha_Rao_Backend.pdf');
  fs.writeFileSync(resumeFile, '%PDF-1.4\n% test resume\n');
  await cdp.eval(opt.sessionId, `(() => { const i = document.querySelector('#resume-name'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'Backend'); i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const doc = await cdp.send('DOM.getDocument', {}, opt.sessionId);
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: 'input[type=file]:not([accept*=json])' }, opt.sessionId);
  await cdp.send('DOM.setFileInputFiles', { nodeId, files: [resumeFile] }, opt.sessionId);
  await sleep(300);
  await cdp.eval(opt.sessionId, `[...document.querySelectorAll('button[type=submit]')].find((b) => /add resume/i.test(b.textContent)).click(), true`);
  return opt;
}

async function main() {
  if (!fs.existsSync(path.join(EXT, 'manifest.json'))) throw new Error('dist/ missing — run npm run build first');
  const servers = LIVE_URL ? [] : [8775, 8776, 8777].map((p) => spawn('python', ['-m', 'http.server', String(p), '--bind', '127.0.0.1', '--directory', HARNESS], { stdio: 'ignore' }));
  process.on('exit', () => { killBrowser(); servers.forEach((sv) => { try { sv.kill(); } catch (e) { /* */ } }); });

  let cdp = await launch();
  const found = await findWorker(cdp);
  check('AT1 Built dist/ loads unpacked (service worker running)', !!found, found ? found.extId : 'no service worker');
  if (!found) return;
  const { extId } = found;
  let swS = found.s;
  const fixture = fs.readFileSync(path.join(__dirname, 'fixture.json'), 'utf8');
  await cdp.eval(swS, `chrome.storage.local.clear().then(() => { const d = ${fixture}; return chrome.storage.local.set({ jaf_profile: d.profile, jaf_qa_bank: d.qa_bank }); })`);

  if (LIVE_URL) return liveRun(cdp);

  // Resume variant (IndexedDB) so the Sheet can offer it.
  const opt = await addResumeViaOptions(cdp, extId);
  const metas = await waitUntil(() => cdp.eval(swS, `chrome.storage.local.get('jaf_resumes').then((d) => d.jaf_resumes || [])`).then((m) => (m.length ? m : null)), 8000);
  check('Resume variant stored (metadata in storage, bytes in IndexedDB)', metas && metas.length === 1 && metas[0].name === 'Backend', JSON.stringify(metas));
  await cdp.send('Target.closeTarget', { targetId: opt.targetId });

  // ── AT2/3: React harness — values persist, Sheet rows, select + custom dropdown
  const pg = await openPage(cdp, 'http://localhost:8775/index.html');
  const S = pg.sessionId;
  await waitUntil(() => cdp.eval(S, `document.readyState === 'complete' && !!document.querySelector('#state') && !!window.React`), 20000);
  const fab = await waitUntil(async () => { const p = await panelState(cdp, S); return p && p.fab; }, 8000);
  check('Lavender FAB appears on a page with a form', !!fab);
  check('Panel is a closed shadow root (page cannot read answers)', await cdp.eval(S, `document.querySelector('[data-jaf-host]').shadowRoot === null`));
  check('Nothing injected into the page <head> (no modulepreload / sonner styles)', await cdp.eval(S, `![...document.head.children].some((n) => /chrome-extension:|data-sonner/.test(n.outerHTML))`));
  await clickInPanel(cdp, S, `(sr) => sr.querySelector('[data-jaf-fab]')`);
  const p1 = await waitPanelDone(cdp, S, 14);
  await shot(cdp, S, 'sheet');
  const st = await readState(cdp, S);
  const errs = await cdp.eval(S, `document.querySelectorAll('[data-err]').length`);
  check('AT2 React state holds text values after blur', st.firstName === 'Asha' && st.lastName === 'Rao' && st.email === 'asha.rao@example.com' && st.phone === '9876543210', JSON.stringify({ f: st.firstName, l: st.lastName, e: st.email, p: st.phone }));
  check('AT2 No "required" errors after fill', errs === 0, `errors=${errs}`);
  check('AT2 Sheet shows rows with count badges', p1 && p1.rows.length >= 14 && p1.counts.length === 3, p1 && p1.counts.join(' | '));
  check('CTC formatted per label (LPA text / INR number)', st.ctc === '12.5' && st.ectc === '1800000', `ctc=${st.ctc} ectc=${st.ectc}`);
  check('AT3 Native select filled (notice → 30 Days, exp 4.5 → 4-6 years)', st.notice === '30 Days' && st.exp === '4-6 years', `${st.notice} / ${st.exp}`);
  check('AT3 Custom div dropdown filled', st.source === 'LinkedIn (Job Posting)', st.source);
  check('Radio filled, consent checkbox NOT ticked', st.relocate === 'Yes' && st.consent === false, `${st.relocate} ${st.consent}`);
  const cityRow = rowBy(p1, /current city/i);
  check('Pre-filled field kept and shown grey', st.city === 'Mumbai' && cityRow && cityRow.status === 'grey', cityRow && cityRow.text);
  const ectcRow = rowBy(p1, /expected ctc/i);
  check('Per-job answer (expected CTC) filled but amber for review', ectcRow && ectcRow.status === 'amber' && ectcRow.review, ectcRow && ectcRow.text);
  // AT5 cover letter
  const coverRow = rowBy(p1, /cover letter/i);
  check('AT5 Cover letter prefilled on the page', /^Dear Hiring Team/.test(st.cover), st.cover.slice(0, 40));
  check('AT5 …and amber with an editable Textarea holding the default', coverRow && coverRow.status === 'amber' && coverRow.review && /^Dear Hiring Team/.test(coverRow.textarea || ''), coverRow && `${coverRow.status} ${String(coverRow.textarea).slice(0, 30)}`);
  // AT6 file input
  const fileRow = rowBy(p1, /resume\/cv/i);
  const fileCount = await cdp.eval(S, `document.querySelector('#resume').files.length`);
  check('AT6 File input → amber "Resume upload — choose file manually", never set', fileRow && fileRow.status === 'amber' && /choose file manually/i.test(fileRow.text) && fileCount === 0, fileRow && fileRow.text.slice(0, 120));
  check('Resume variant RadioGroup shown with the saved variant pre-selected', p1 && p1.resumeRadios.length === 1 && p1.resumeRadios[0].checked, JSON.stringify(p1 && p1.resumeRadios));

  // Cross-origin ATS iframe + third-party widget gate
  const iframeRows = ['Pincode', 'Date of Birth', 'Highest Qualification', 'Gender'].map((l) => rowBy(p1, new RegExp(l, 'i')));
  check('Cross-origin iframe rows streamed into the top Sheet (green)', iframeRows.every((r) => r && r.status === 'green'), iframeRows.map((r) => (r ? r.label + ':' + r.status : 'missing')).join(' | '));
  const ifr = (await cdp.send('Target.getTargets')).targetInfos.find((t) => t.type === 'iframe' && /iframe\.html/.test(t.url));
  if (ifr) {
    const { sessionId: is } = await cdp.send('Target.attachToTarget', { targetId: ifr.targetId, flatten: true });
    const v = await cdp.eval(is, `({ pin: pin.value, dob: dob.value, deg: deg.value, gender: gender.value, submitted: !!window.__SUBMITTED__ })`);
    check('Iframe inputs hold values (pincode, DD/MM/YYYY dob, degree, gender), not submitted', v.pin === '560038' && v.dob === '09/04/1996' && v.deg === 'B.Tech' && v.gender === 'F' && !v.submitted, JSON.stringify(v));
  } else check('Iframe is an out-of-process frame', false, 'no iframe target');
  const gateRow = rowBy(p1, /form inside widget\.test/i);
  const wTarget = (await cdp.send('Target.getTargets')).targetInfos.find((t) => t.type === 'iframe' && /widget\.html/.test(t.url));
  const ws = wTarget ? (await cdp.send('Target.attachToTarget', { targetId: wTarget.targetId, flatten: true })).sessionId : null;
  const wVals = () => (ws ? cdp.eval(ws, `({ email: document.querySelector('#w-email').value })`) : null);
  const w1 = await wVals();
  check('Third-party iframe NOT auto-filled (amber "Form inside" row)', gateRow && gateRow.status === 'amber' && w1 && !w1.email, gateRow && gateRow.label);
  await clickInPanel(cdp, S, `(sr) => [...sr.querySelectorAll('[data-jaf-row] button')].find((b) => /fill this frame/i.test(b.textContent))`);
  const w2 = await waitUntil(async () => { const v = await wVals(); return v && v.email ? v : null; }, 10000, 500);
  check('…filled only after the user clicks "Fill this frame"', w2 && w2.email === 'asha.rao@example.com', JSON.stringify(w2));
  check('Main form not submitted', !(await cdp.eval(S, `!!window.__SUBMITTED__`)));

  // Untrusted clicks are ignored (page scripts cannot drive the Sheet)
  await inPanel(cdp, S, `function () { [...this.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Dismiss').click(); }`);
  await sleep(500);
  const pAfterFake = await panelState(cdp, S);
  check('Untrusted click on "Dismiss" is ignored', pAfterFake && pAfterFake.sheet && pAfterFake.rows.length > 0);

  // ── AT4: learn mode — answer amber → toast → persists → green after reload
  // "Why…" is a <textarea> on the page, so its row edits with a Textarea + "Fill & save".
  const why = rowSel('/why do you want/i');
  await clickInPanel(cdp, S, `(sr) => (${why})(sr).querySelector('textarea, input')`);
  await cdp.send('Input.insertText', { text: 'Strong product engineering culture.' }, S);
  await clickInPanel(cdp, S, `(sr) => [...(${why})(sr).querySelectorAll('button')].find((b) => /fill & save/i.test(b.textContent))`);
  const toast = await waitUntil(async () => { const p = await panelState(cdp, S); return p && p.toasts.find((t) => /will auto-fill next time/i.test(t)); }, 6000);
  await shot(cdp, S, 'sheet-toast');
  const pWhy = await panelState(cdp, S);
  check('AT4 Answer → toast "Saved — will auto-fill next time"', !!toast, toast || JSON.stringify({ row: rowBy(pWhy, /why do you want/i), toasts: pWhy && pWhy.toasts }));
  const answered = await readState(cdp, S);
  check('AT4 Answer fills the page field; earlier values survive the re-render', answered.why === 'Strong product engineering culture.' && answered.firstName === 'Asha' && answered.source === 'LinkedIn (Job Posting)', answered.why);
  const qa = await cdp.eval(swS, `chrome.storage.local.get('jaf_qa_bank').then((d) => d.jaf_qa_bank)`);
  check('AT4 Saved to qa_bank with the label as a variant (and an id)', qa.some((e) => e.id && e.answer === 'Strong product engineering culture.' && e.label_variants.some((v) => /why do you want to join us/i.test(v))));
  // Editing the cover-letter review row updates the page but is NOT learned.
  await clickInPanel(cdp, S, `(sr) => (${rowSel('/cover letter/i')})(sr).querySelector('textarea')`);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'End', code: 'End', windowsVirtualKeyCode: 35, modifiers: 2 }, S);
  await cdp.send('Input.insertText', { text: ' PS: excited about payments.' }, S);
  await clickInPanel(cdp, S, `(sr) => [...(${rowSel('/cover letter/i')})(sr).querySelectorAll('button')].find((b) => /update/i.test(b.textContent))`);
  await sleep(1200);
  const coverAfter = (await readState(cdp, S)).cover;
  const qa2 = await cdp.eval(swS, `chrome.storage.local.get('jaf_qa_bank').then((d) => d.jaf_qa_bank)`);
  check('Edited cover letter replaces the page text, not saved to Q&A bank', /PS: excited about payments\.$/.test(coverAfter) && !qa2.some((e) => /PS: excited/.test(e.answer)), coverAfter.slice(-40));

  // A reload within the same visit reuses its log entry; a revisit days later is new.
  const reused = await cdp.eval(swS, `chrome.storage.local.get('jaf_log').then((d) => d.jaf_log.length)`);
  check('Same-visit re-press keeps one log entry', reused === 1, `entries=${reused}`);
  await cdp.eval(swS, `chrome.storage.local.get('jaf_log').then((d) => chrome.storage.local.set({ jaf_log: d.jaf_log.map((e) => ({ ...e, date: new Date(Date.now() - 86400000).toISOString() })) }))`);
  await cdp.send('Page.reload', {}, S);
  await waitUntil(() => cdp.eval(S, `document.readyState === 'complete' && !!document.querySelector('#state') && !!window.React`), 20000);
  await sleep(1500);
  // A page script faking the shortcut must NOT start a fill.
  await cdp.eval(S, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F', code: 'KeyF', ctrlKey: true, shiftKey: true, bubbles: true })), true`);
  await sleep(2000);
  const pFake = await panelState(cdp, S);
  check('Synthetic (untrusted) Ctrl+Shift+F from the page is ignored', !(pFake && pFake.sheet) && (await readState(cdp, S)).firstName === '');
  await pressShortcut(cdp, S);
  const p2 = await waitPanelDone(cdp, S, 14);
  check('AT4 Learned answer auto-fills green after reload (Ctrl+Shift+F)', rowBy(p2, /why do you want/i) && rowBy(p2, /why do you want/i).status === 'green');
  check('AT8 Duplicate banner "You already applied here on <date>"', p2 && /already applied here on/i.test(p2.dup), p2 && p2.dup);
  const log = await cdp.eval(swS, `chrome.storage.local.get('jaf_log').then((d) => d.jaf_log)`);
  check('Log: 2 entries {url without query, domain, title, date}', log.length === 2 && log.every((e) => e.url === 'http://localhost:8775/index.html' && e.domain === 'localhost' && /Pro harness/.test(e.title) && e.date) && log[0].filled > 5, JSON.stringify(log.map((e) => ({ url: e.url, filled: e.filled }))));

  // ── AT7: export → wipe → import is lossless
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir });
  const op2 = await openPage(cdp, `chrome-extension://${extId}/src/options/index.html`);
  await waitUntil(() => cdp.eval(op2.sessionId, `[...document.querySelectorAll('button')].some((b) => /export/i.test(b.textContent))`), 10000);
  await shot(cdp, op2.sessionId, 'options-profile');
  if (SHOTS) {
    const pop = await openPage(cdp, `chrome-extension://${extId}/src/popup/index.html`);
    await sleep(1500);
    await shot(cdp, pop.sessionId, 'popup', { x: 0, y: 0, width: 420, height: 600 });
    for (const tab of ['Q&A Bank', 'Resumes', 'Applications']) {
      await cdp.eval(pop.sessionId, `(() => { const t = [...document.querySelectorAll('[role=tab]')].find((b) => b.textContent.trim() === ${JSON.stringify(tab)}); t.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); t.click(); return true; })()`);
      await sleep(600);
      await shot(cdp, pop.sessionId, 'popup-' + tab.toLowerCase().replace(/[^a-z]+/g, '-'), { x: 0, y: 0, width: 420, height: 600 });
    }
  }
  await cdp.eval(op2.sessionId, `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Export').click(), true`);
  const file = await waitUntil(() => fs.readdirSync(dlDir).find((f) => /^job-autofill-profile-.*\.json$/.test(f)), 8000);
  let exported = null;
  try { exported = JSON.parse(fs.readFileSync(path.join(dlDir, file), 'utf8')); } catch (e) { /* */ }
  check('AT7 Export produces a backup JSON', exported && exported.profile && Array.isArray(exported.qa_bank), file || 'no file');
  await cdp.eval(swS, `chrome.storage.local.remove(['jaf_profile','jaf_qa_bank'])`);
  const doc = await cdp.send('DOM.getDocument', {}, op2.sessionId);
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: 'input[type=file][accept*=json]' }, op2.sessionId);
  await cdp.send('DOM.setFileInputFiles', { nodeId, files: [path.join(dlDir, file)] }, op2.sessionId);
  await waitUntil(() => cdp.eval(op2.sessionId, `[...document.querySelectorAll('[role=alertdialog] button')].some((b) => b.textContent.trim() === 'Replace')`), 8000);
  await cdp.eval(op2.sessionId, `[...document.querySelectorAll('[role=alertdialog] button')].find((b) => b.textContent.trim() === 'Replace').click(), true`);
  await waitUntil(() => cdp.eval(swS, `chrome.storage.local.get('jaf_profile').then((d) => !!d.jaf_profile)`), 8000);
  await sleep(800);
  const after = await cdp.eval(swS, `chrome.storage.local.get(['jaf_profile','jaf_qa_bank'])`);
  // chrome.storage returns object keys sorted, so compare canonically.
  const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
  const same = exported && canon(after.jaf_profile) === canon(exported.profile) && canon(after.jaf_qa_bank) === canon(exported.qa_bank);
  check('AT7 Import restores the exported profile + Q&A bank exactly', same, exported && `${JSON.stringify(after).length} vs ${JSON.stringify({ a: exported.profile, b: exported.qa_bank }).length}`);

  // ── AT7: resume survives a browser restart
  // Like a real user (Load unpacked needs it), turn Developer mode on — otherwise
  // Chromium disables the unpacked extension on the next browser start.
  const extPage = await openPage(cdp, 'edge://extensions/');
  const dev = await waitUntil(() => cdp.eval(extPage.sessionId, `new Promise((res) => { if (!(window.chrome && chrome.developerPrivate)) return res(null); chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }, () => chrome.developerPrivate.getProfileConfiguration((c) => res(c.inDeveloperMode))); })`), 8000);
  if (DEBUG) process.stdout.write(`[restart] developer mode: ${dev}
`);
  await cdp.send('Browser.close').catch(() => 0);
  cdp.close();
  const gone = await waitUntil(() => browserProcessCount() === 0, 20000, 1000);
  if (DEBUG) process.stdout.write(`[restart] previous browser exited: ${!!gone}
`);
  if (!gone) killBrowser();
  await sleep(1000);

  cdp = await launch();
  const again = await findWorker(cdp);
  swS = again && again.s;
  const optUrl = `chrome-extension://${extId}/src/options/index.html#resumes`;
  const op3 = await openPage(cdp, optUrl);
  const ready = () => cdp.eval(op3.sessionId, `location.protocol === 'chrome-extension:' && !!document.querySelector('#root') && document.querySelector('#root').children.length > 0`);
  if (!(await waitUntil(ready, 5000))) {
    await cdp.send('Page.navigate', { url: optUrl }, op3.sessionId);
    await waitUntil(ready, 10000);
  }
  if (DEBUG) process.stdout.write(`[restart] targets=${JSON.stringify((await cdp.send('Target.getTargets')).targetInfos.map((t) => t.type + ' ' + t.url))}
`);
  if (DEBUG) process.stdout.write(`[restart] worker=${!!again} url=${await cdp.eval(op3.sessionId, 'location.href').catch((e) => e.message)}
`);
  const blob = await cdp.eval(op3.sessionId, `new Promise((res) => { const r = indexedDB.open('jaf-resumes', 1); r.onsuccess = () => { const db = r.result; const q = db.transaction('files').objectStore('files').getAll(); q.onsuccess = () => res(q.result.map((b) => b.size)); q.onerror = () => res(null); }; r.onerror = () => res(null); })`);
  check('AT7 Resume file persists across a browser restart (IndexedDB)', Array.isArray(blob) && blob.length === 1 && blob[0] > 0, JSON.stringify(blob));

  // ── AT10: zero network APIs in src/ (and the built bundle)
  const scan = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? scan(path.join(dir, d.name)) : [path.join(dir, d.name)]));
  const NET = /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/;
  const srcHits = scan(path.join(ROOT, 'src')).filter((f) => NET.test(fs.readFileSync(f, 'utf8')));
  const distHits = scan(EXT).filter((f) => /\.(js|html)$/.test(f) && NET.test(fs.readFileSync(f, 'utf8')));
  check('AT10 Zero fetch/XMLHttpRequest/WebSocket in src/ and dist/', srcHits.length === 0 && distHits.length === 0, [...srcHits, ...distHits].join(', '));
  check('AT1 No uncaught exceptions or extension console errors', errors.length === 0, errors.slice(0, 3).join(' || '));

  const failed = results.filter((r) => !r.ok).length;
  process.stdout.write(`\n${results.length - failed}/${results.length} checks passed\n`);
  process.exitCode = failed ? 1 : 0;
}

async function liveRun(cdp) {
  const pg = await openPage(cdp, LIVE_URL);
  const S = pg.sessionId;
  await waitUntil(() => cdp.eval(S, `document.readyState === 'complete'`), 30000);
  await sleep(4000);
  await pressShortcut(cdp, S);
  const p = await waitPanelDone(cdp, S, 3);
  process.stdout.write(`\nLIVE ${LIVE_URL}\n${p ? p.counts.join(' · ') : 'no panel'}\n`);
  for (const r of (p ? p.rows : [])) process.stdout.write(`  [${r.status}${r.review ? ' review' : ''}] ${r.label} — ${r.text.replace(r.label, '').trim().slice(0, 100)}\n`);
  const vals = await cdp.eval(S, `[...document.querySelectorAll('input[type=text],input[type=email],input[type=tel],input:not([type]),textarea')].filter((i) => i.value).map((i) => { i.focus(); i.blur(); return (i.id || i.name) + '=' + i.value.slice(0, 40); })`);
  await sleep(800);
  const errs = await cdp.eval(S, `[...document.querySelectorAll('[aria-invalid="true"], .error, .field-error, [class*="error"]')].filter((e) => e.offsetParent && (e.textContent || '').trim()).map((e) => e.textContent.trim().slice(0, 60))`);
  const combos = await cdp.eval(S, `[...document.querySelectorAll('[class*="single-value"],[class*="singleValue"]')].map((e) => e.textContent.trim().slice(0, 60))`);
  process.stdout.write(`values: ${JSON.stringify(vals)}\ndropdown values shown: ${JSON.stringify(combos)}\nvisible error texts: ${JSON.stringify(errs)}\nstill on: ${await cdp.eval(S, 'location.href')}\nerrors: ${JSON.stringify(errors.slice(0, 5))}\n`);
}

main().catch((e) => { process.stdout.write('ERROR ' + ((e && e.stack) || e) + '\n'); process.exitCode = 2; }).finally(() => setTimeout(() => process.exit(), 300));
