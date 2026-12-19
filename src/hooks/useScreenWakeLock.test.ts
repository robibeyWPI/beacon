import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useScreenWakeLock } from './useScreenWakeLock';

describe('Always-On Display', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('requests a visible browser lock only when enabled and reacquires it after hiding', async () => {
    const release = vi.fn().mockResolvedValue(undefined);
    const request = vi.fn().mockResolvedValue({ release });
    vi.stubGlobal('navigator', { userAgent: 'Browser', wakeLock: { request } });
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    const { rerender } = renderHook((enabled) => useScreenWakeLock(enabled), { initialProps: false });
    expect(request).not.toHaveBeenCalled();
    await act(async () => rerender(true));
    expect(request).toHaveBeenCalledWith('screen');
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(release).toHaveBeenCalledOnce();
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(request).toHaveBeenCalledTimes(2);
    // A pending request that resolves after disabling must also be released.
    rerender(false);
    await Promise.resolve();
    expect(release).toHaveBeenCalledTimes(2);
  });

  it('leaves the Android shell in charge of its own window', () => {
    const request = vi.fn();
    vi.stubGlobal('navigator', { userAgent: 'BeaconAndroidShell', wakeLock: { request } });
    renderHook(() => useScreenWakeLock(true));
    expect(request).not.toHaveBeenCalled();
  });
});
