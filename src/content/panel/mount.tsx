/**
 * Mount the review panel in a CLOSED shadow root: page scripts cannot read the
 * answers shown in it or drive its controls, and page CSS cannot leak in.
 * Compiled Tailwind/shadcn CSS and Sonner's CSS are injected into the root.
 */
import { createRoot } from 'react-dom/client';
import sonnerCss from 'sonner/dist/styles.css?inline';
import appCss from '@/styles/globals.css?inline';
import { HOST_ATTR } from '../engine/dom';
import { Panel } from './Panel';
import type { PanelActions, PanelState, Store } from './store';

const SONNER_MARKER = '[data-sonner-toaster][dir=ltr]';

/** Sonner injects its CSS into the host page's <head> at import; keep the page clean. */
function removeSonnerHeadStyle(): void {
  for (const s of document.head?.querySelectorAll('style') ?? []) {
    if (s.textContent?.startsWith(SONNER_MARKER)) s.remove();
  }
}

export function mountPanel(store: Store<PanelState>, actions: PanelActions): void {
  removeSonnerHeadStyle();
  // A copy orphaned by an extension reload may have left its UI behind.
  document.querySelectorAll(`[${HOST_ATTR}]`).forEach((n) => n.remove());

  const host = document.createElement('div');
  host.setAttribute(HOST_ATTR, '');
  host.style.cssText = 'all: initial; position: fixed; z-index: 2147483647; inset: auto 0 0 auto; width: 0; height: 0;';
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `${appCss}\n${sonnerCss}\n.jaf-root{font-size:14px;line-height:1.45;color:rgb(var(--foreground));font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;}`;

  const wrap = document.createElement('div');
  wrap.className = 'jaf-root';
  // Keys typed into the panel must not reach the page's own shortcut handlers.
  for (const type of ['keydown', 'keyup', 'keypress'] as const) wrap.addEventListener(type, (e) => e.stopPropagation());
  const rootEl = document.createElement('div');
  const portalEl = document.createElement('div');
  wrap.append(rootEl, portalEl);
  shadow.append(style, wrap);
  (document.body || document.documentElement).appendChild(host);

  createRoot(rootEl).render(<Panel store={store} actions={actions} portal={portalEl} />);

  // Pages that rebuild <body> (SPA shells) can drop our host: put it back — but
  // only while this copy is alive (after an extension update the new copy owns the UI).
  const alive = (): boolean => {
    try {
      return !!chrome.runtime?.id;
    } catch {
      return false;
    }
  };
  const watch = (): void => {
    keepAlive.observe(document.documentElement, { childList: true });
    if (document.body) keepAlive.observe(document.body, { childList: true });
  };
  const keepAlive = new MutationObserver(() => {
    if (!alive()) {
      keepAlive.disconnect();
      host.remove();
      return;
    }
    if (!host.isConnected) {
      (document.body || document.documentElement).appendChild(host);
      watch(); // the body may be a new element
    }
  });
  watch();
}
