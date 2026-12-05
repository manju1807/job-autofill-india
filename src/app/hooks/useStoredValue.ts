import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from '@/app/lib/format';

type StoredValue<T> = {
  value: T;
  loaded: boolean;
};

/**
 * Load a value from chrome.storage.local via `load` and keep it live: any
 * change to `key` (from this page, the popup, or a content script) reloads it.
 * `load` must be a stable function (e.g. a module-level loader).
 */
export function useStoredValue<T>(key: string, load: () => Promise<T>, initial: T): StoredValue<T> {
  const [state, setState] = useState<StoredValue<T>>({ value: initial, loaded: false });

  useEffect(() => {
    let alive = true;
    let seq = 0;
    const refresh = () => {
      const mine = ++seq;
      load()
        .then((value) => {
          if (alive && mine === seq) setState({ value, loaded: true });
        })
        .catch((err: unknown) => {
          if (alive) toast.error(`Could not load saved data: ${errorMessage(err)}`);
        });
    };
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && Object.prototype.hasOwnProperty.call(changes, key)) refresh();
    };
    refresh();
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      alive = false;
      chrome.storage.onChanged.removeListener(onChanged);
    };
  }, [key, load]);

  return state;
}
