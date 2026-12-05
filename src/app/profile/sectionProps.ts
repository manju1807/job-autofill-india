/** Props shared by every profile section editor. */
export type SectionProps<S> = {
  value: S;
  /** Immutable updater, applied to the latest saved state. */
  onChange: (update: (prev: S) => S) => void;
};

/**
 * Curried field setter: `set('email')(value)` produces an immutable update
 * of one key of a section.
 */
export function makeSetter<S extends object>(onChange: (update: (prev: S) => S) => void) {
  return <K extends keyof S>(key: K) =>
    (value: S[K]): void =>
      onChange((prev) => ({ ...prev, [key]: value }));
}
