/**
 * Background service worker.
 *
 * Turns the keyboard command / floating button into a fill run across every
 * frame of the tab, and relays messages between iframes and the top frame
 * (which owns the review panel).
 *
 * NO-AUTO-SUBMIT: this worker never clicks, submits or navigates a page.
 * It makes no network requests.
 */
import { FRAME_PAYLOAD_TYPES, type ContentMessage, type StartReply, type WorkerMessage } from '@/content/types';

const DEBOUNCE_MS = 1500;
const lastTrigger = new Map<number, number>();
const OPTION_TABS = new Set(['resumes', 'profile', 'qa', 'applications']);
const MAX_ROWS_PER_MESSAGE = 300;

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'fill-form') return;
  const t = tab?.id != null ? tab : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (t?.id != null) void trigger(t.id);
});

function sendTo(tabId: number, msg: ContentMessage, frameId?: number): Promise<StartReply | null> {
  const opts = frameId === undefined ? {} : { frameId };
  return chrome.tabs.sendMessage(tabId, msg, opts).then(
    (r: unknown) => (r && typeof r === 'object' && (r as StartReply).ok ? (r as StartReply) : null),
    () => null,
  );
}

/** Inject the content script into a tab opened before the extension was (re)loaded. */
async function injectContentScript(tabId: number): Promise<boolean> {
  const files = chrome.runtime.getManifest().content_scripts?.[0]?.js ?? [];
  if (!files.length) return false;
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files });
    return true;
  } catch {
    return false; // chrome:// pages, Web Store, PDF viewer…
  }
}

/** Start a fill run in every frame of a tab. */
async function trigger(tabId: number): Promise<void> {
  const now = Date.now();
  if (now - (lastTrigger.get(tabId) || 0) < DEBOUNCE_MS) return; // shortcut + fallback listener
  lastTrigger.set(tabId, now);
  const sessionId = now.toString(36);
  let res = await sendTo(tabId, { type: 'JAF_START', sessionId }, 0);
  if (!res) {
    if (!(await injectContentScript(tabId))) return;
    // The module loader needs a moment before its listener exists.
    for (let i = 0; i < 10 && !res; i++) {
      await new Promise((r) => setTimeout(r, 150));
      res = await sendTo(tabId, { type: 'JAF_START', sessionId }, 0);
    }
    if (!res) return;
  }
  if (res.busy) return; // previous run still filling — let it finish
  // No frameId → every frame with the content script.
  chrome.tabs.sendMessage(tabId, { type: 'JAF_FILL', sessionId } satisfies ContentMessage).catch(() => undefined);
}

function isWorkerMessage(m: unknown): m is WorkerMessage {
  return !!m && typeof m === 'object' && typeof (m as { type?: unknown }).type === 'string';
}

chrome.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !isWorkerMessage(msg)) return false;
  const tabId = sender.tab?.id;
  if (msg.type === 'JAF_OPEN_OPTIONS') {
    const hash = msg.tab && OPTION_TABS.has(msg.tab) ? `#${msg.tab}` : '';
    void chrome.tabs.create({ url: chrome.runtime.getURL(`src/options/index.html${hash}`) });
    return false;
  }
  if (tabId == null) return false;
  switch (msg.type) {
    case 'JAF_TRIGGER':
      void trigger(tabId);
      return false;
    case 'JAF_ROWS': {
      if (typeof sender.frameId !== 'number' || !Array.isArray(msg.rows)) return false;
      const rows = msg.rows.slice(0, MAX_ROWS_PER_MESSAGE).filter((r) => r && typeof r === 'object' && typeof r.id === 'string' && typeof r.label === 'string');
      const out: ContentMessage = { type: 'JAF_ROWS', sessionId: String(msg.sessionId).slice(0, 40), frameId: sender.frameId, rows, done: !!msg.done };
      chrome.tabs.sendMessage(tabId, out, { frameId: 0 }).catch(() => undefined);
      return false;
    }
    case 'JAF_HAS_FORM':
      chrome.tabs.sendMessage(tabId, { type: 'JAF_SHOW_BUTTON' } satisfies ContentMessage, { frameId: 0 }).catch(() => undefined);
      return false;
    case 'JAF_TO_FRAME': {
      // Only the top frame (the panel) may address other frames, and only with known payloads.
      if (sender.frameId !== 0 || typeof msg.frameId !== 'number' || !msg.payload || !FRAME_PAYLOAD_TYPES.has(msg.payload.type)) return false;
      chrome.tabs.sendMessage(tabId, msg.payload, { frameId: msg.frameId }).then(
        (r: unknown) => sendResponse(r || { ok: false, reason: 'No response from the form frame' }),
        (e: unknown) => sendResponse({ ok: false, reason: e instanceof Error ? e.message : String(e) }),
      );
      return true;
    }
    default:
      return false;
  }
});

chrome.tabs.onRemoved.addListener((tabId) => lastTrigger.delete(tabId));
