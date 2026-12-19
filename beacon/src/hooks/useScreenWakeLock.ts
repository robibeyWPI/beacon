import { useEffect } from 'react';
import { androidShellMarkerPresent } from '../native/android-shell';

/** The native Android window already stays awake. Browsers need a visible page. */
export function useScreenWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || androidShellMarkerPresent() || !navigator.wakeLock) return;

    let lock: WakeLockSentinel | undefined;
    let revision = 0;
    const release = () => {
      revision++;
      void lock?.release().catch(() => {});
      lock = undefined;
    };
    const sync = async () => {
      release();
      if (document.hidden) return;
      const request = revision;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (request === revision) lock = next;
        else await next.release();
      } catch {
        // Power saving or browser policy may deny the request. Retry on return.
      }
    };

    void sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      release();
    };
  }, [enabled]);
}
