import * as React from 'react';

/**
 * Where Radix portals (Sheet, Select, Tooltip, AlertDialog) render.
 * In the popup/options page this is `undefined` (document.body).
 * Inside the in-page panel it is an element in our shadow root, so portalled
 * content keeps our styles and stays isolated from the host page.
 */
const PortalContainerContext = React.createContext<HTMLElement | undefined>(undefined);

export function PortalContainerProvider({ container, children }: { container: HTMLElement | undefined; children: React.ReactNode }) {
  return <PortalContainerContext.Provider value={container}>{children}</PortalContainerContext.Provider>;
}

/** @returns the portal container for the current UI surface. */
export function usePortalContainer(): HTMLElement | undefined {
  return React.useContext(PortalContainerContext);
}
