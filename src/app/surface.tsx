import { createContext, useContext, type ReactNode } from 'react';

/** Which extension page the shared UI is rendered in. */
export type Surface = 'popup' | 'options';

const SurfaceContext = createContext<Surface>('options');

type Props = { surface: Surface; children: ReactNode };

export function SurfaceProvider({ surface, children }: Props) {
  return <SurfaceContext.Provider value={surface}>{children}</SurfaceContext.Provider>;
}

/** @returns the current surface, so components can tighten spacing in the popup. */
export function useSurface(): Surface {
  return useContext(SurfaceContext);
}
