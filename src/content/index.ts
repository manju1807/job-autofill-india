/**
 * Content script (every frame). Detects application forms, runs the fill engine
 * when asked, and — in the top frame only — drives the review panel.
 *
 * NO-AUTO-SUBMIT: nothing here clicks Submit/Next/Apply (see engine/interact.ts),
 * and file inputs are never set. No network requests are made.
 */
import { countFillable, looksLikeJobPage } from './engine/detect';
import { IS_TOP, applyAnswerQueued, flashField, frameTrust, isFilling, runFill } from './engine/run';
import { addRows, initTop, onNavigate, send, sessionBusy, setProgress, showButton, startSession } from './top';
import type { ContentMessage, Row } from './types';

declare global {
  interface Window {
    __JAF_PRO_ALIVE__?: () => boolean;
  }
}

const MAX_DETECT_ATTEMPTS = 25;
const DETECT_DEBOUNCE_MS = 800;
/** busy pages (carousels, chat widgets) mutate constantly: check at least this often */
const DETECT_MAX_WAIT_MS = 2500;
const URL_POLL_MS = 1000;
const MIN_FORM_FIELDS = 2;

const onWebPage = /^(https?|file):$/.test(location.protocol) || location.href === 'about:blank' || location.href === 'about:srcdoc';
const alreadyRunning = typeof window.__JAF_PRO_ALIVE__ === 'function' && window.__JAF_PRO_ALIVE__();

if (onWebPage && !alreadyRunning) {
  window.__JAF_PRO_ALIVE__ = () => {
    try {
      return !!chrome.runtime?.id;
    } catch {
      return false;
    }
  };
  boot();
}

function fillAndReport(sessionId: string, approved = false): void {
  const report = (rows: Row[], done: boolean): void => {
    if (IS_TOP) addRows(sessionId, 0, rows, done);
    else if (rows.length || done) void send({ type: 'JAF_ROWS', sessionId, rows, done });
  };
  void runFill({
    approved,
    onRow: (row) => report([row], false),
    onProgress: (p) => { if (IS_TOP) setProgress(p); },
  }).then(
    (rows) => {
      if (rows !== null) report([], true); // null: a run is already in progress in this frame
    },
    () => report([], true), // storage unavailable etc.: never leave the Sheet "Filling…"
  );
}

function onMessage(msg: ContentMessage, sendResponse: (r: unknown) => void): boolean {
  switch (msg.type) {
    case 'JAF_START':
      if (IS_TOP) {
        const busy = isFilling() || sessionBusy(); // second press while any frame is still filling
        if (!busy) startSession(String(msg.sessionId));
        sendResponse({ ok: true, busy });
      }
      return false;
    case 'JAF_FILL':
      fillAndReport(String(msg.sessionId));
      return false;
    case 'JAF_FILL_FRAME':
      fillAndReport(String(msg.sessionId), true);
      sendResponse({ ok: true });
      return false;
    case 'JAF_ROWS':
      if (IS_TOP && typeof msg.frameId === 'number' && Array.isArray(msg.rows)) addRows(String(msg.sessionId), msg.frameId, msg.rows, !!msg.done);
      return false;
    case 'JAF_SHOW_BUTTON':
      if (IS_TOP) showButton();
      return false;
    case 'JAF_APPLY_ANSWER':
      applyAnswerQueued(String(msg.fieldId), String(msg.answer)).then(sendResponse, (e: unknown) => sendResponse({ ok: false, reason: String(e) }));
      return true;
    case 'JAF_FLASH':
      flashField(String(msg.fieldId));
      return false;
    default:
      return false;
  }
}

/** Form detection → floating button. Bounded, and re-armed on SPA navigation. */
function createDetector(): { rearm: () => void } {
  let attempts = 0;
  let announced = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastCheck = Date.now();
  const check = (): void => {
    lastCheck = Date.now();
    if (announced) return;
    if (++attempts > MAX_DETECT_ATTEMPTS) {
      observer.disconnect();
      return;
    }
    if (looksLikeJobPage() && countFillable() >= MIN_FORM_FIELDS) {
      announced = true;
      observer.disconnect();
      if (IS_TOP) showButton();
      else if (frameTrust() === 'ok') void send({ type: 'JAF_HAS_FORM' }); // ads/widgets cannot summon the button
    }
  };
  const observer = new MutationObserver(() => {
    clearTimeout(timer);
    if (Date.now() - lastCheck > DETECT_MAX_WAIT_MS) check();
    else timer = setTimeout(check, DETECT_DEBOUNCE_MS);
  });
  const arm = (): void => {
    if (document.documentElement) observer.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(check, 600);
  };
  arm();
  return {
    rearm: () => {
      attempts = 0;
      announced = false;
      observer.disconnect();
      arm();
    },
  };
}

/** SPA navigation (pushState / replaceState / popstate): re-run form detection. */
function watchNavigation(onChange: () => void): void {
  let last = location.href;
  const check = (): void => {
    if (location.href === last) return;
    last = location.href;
    onChange();
  };
  addEventListener('popstate', check);
  addEventListener('hashchange', check);
  // Navigation API sees the page's own pushState/replaceState (patching history
  // in this isolated world would not).
  const nav = (window as Window & { navigation?: EventTarget }).navigation;
  nav?.addEventListener('navigatesuccess', check);
  setInterval(check, URL_POLL_MS);
}

function boot(): void {
  chrome.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || !msg || typeof (msg as { type?: unknown }).type !== 'string') return false;
    return onMessage(msg as ContentMessage, sendResponse);
  });

  // Fallback shortcut (when the Chrome command is unassigned). Only real key presses:
  // a page could dispatch a synthetic Ctrl+Shift+F to make us fill and read back.
  document.addEventListener('keydown', (e) => {
    if (!e.isTrusted) return;
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === 'KeyF') {
      e.preventDefault();
      e.stopPropagation();
      void send({ type: 'JAF_TRIGGER' });
    }
  }, true);

  if (IS_TOP) initTop();
  const detector = createDetector();
  watchNavigation(() => {
    if (IS_TOP) onNavigate();
    detector.rearm();
  });
}
