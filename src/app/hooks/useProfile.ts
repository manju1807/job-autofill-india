import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from '@/app/lib/format';
import { mergeProfile } from '@/shared/profile';
import { loadProfile, saveProfile } from '@/shared/storage';
import { STORE, type Profile } from '@/shared/types';

const SAVE_DELAY_MS = 400;

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Immutable updater for one top-level profile section. */
export type SectionUpdater<K extends keyof Profile> = (update: (prev: Profile[K]) => Profile[K]) => void;

type UseProfile = {
  profile: Profile | null;
  status: SaveStatus;
  /** Apply an immutable update to one section; autosaves after a short pause. */
  updateSection: <K extends keyof Profile>(key: K, update: (prev: Profile[K]) => Profile[K]) => void;
  /** Replace the whole profile in state (after an import already saved it). */
  replace: (next: Profile) => void;
};

/**
 * Profile state with debounced autosave. Pending edits are flushed when the
 * page is hidden or closed, and external changes (another surface, an import)
 * are picked up when there is nothing pending locally.
 */
export function useProfile(): UseProfile {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const latest = useRef<Profile | null>(null);
  const dirty = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (!dirty.current || !latest.current) return;
    dirty.current = false;
    setStatus('saving');
    saveProfile(latest.current)
      .then(() => setStatus((s) => (dirty.current ? s : 'saved')))
      .catch((err: unknown) => {
        dirty.current = true;
        setStatus('error');
        toast.error(`Could not save your profile: ${errorMessage(err)}`);
      });
  }, []);

  useEffect(() => {
    let alive = true;
    loadProfile()
      .then((p) => {
        if (alive && !latest.current) {
          latest.current = p;
          setProfile(p);
        }
      })
      .catch((err: unknown) => toast.error(`Could not load your profile: ${errorMessage(err)}`));

    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local' || !Object.prototype.hasOwnProperty.call(changes, STORE.profile)) return;
      if (dirty.current) return; // local edits win; they are about to be saved
      const next = mergeProfile(changes[STORE.profile].newValue);
      latest.current = next;
      setProfile(next);
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    chrome.storage.onChanged.addListener(onChanged);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      alive = false;
      flush();
      chrome.storage.onChanged.removeListener(onChanged);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [flush]);

  const updateSection = useCallback(
    <K extends keyof Profile>(key: K, update: (prev: Profile[K]) => Profile[K]) => {
      const current = latest.current;
      if (!current) return;
      const next: Profile = { ...current, [key]: update(current[key]) };
      latest.current = next;
      dirty.current = true;
      setProfile(next);
      setStatus('saving');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );

  const replace = useCallback((next: Profile) => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    dirty.current = false;
    latest.current = next;
    setProfile(next);
    setStatus('saved');
  }, []);

  return { profile, status, updateSection, replace };
}
