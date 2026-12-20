import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDashboardDate } from './useDashboardDate';

describe('useDashboardDate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 7, 23, 59, 59));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('advances at each local midnight, including across daylight saving changes', () => {
    const { result } = renderHook(useDashboardDate);
    const advanceTo = (date: Date) => act(() => {
      vi.advanceTimersByTime(date.getTime() - Date.now());
    });

    for (const day of [8, 9]) {
      const midnight = new Date(2026, 2, day);
      advanceTo(new Date(midnight.getTime() - 1));
      expect(result.current[0]).toEqual(new Date(2026, 2, day - 1));
      advanceTo(midnight);
      expect(result.current[0]).toEqual(midnight);
    }
  });

  it('preserves manual navigation and resumes after returning to today', () => {
    const { result } = renderHook(useDashboardDate);
    const other = new Date(2026, 2, 5);
    act(() => result.current[1](other));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current[0]).toEqual(other);

    act(() => result.current[1](new Date(2026, 2, 8)));
    act(() => { vi.advanceTimersToNextTimer(); });
    expect(result.current[0]).toEqual(new Date(2026, 2, 9));
  });

  it('catches up after sleeping through multiple midnights', () => {
    const { result } = renderHook(useDashboardDate);
    vi.setSystemTime(new Date(2026, 2, 10, 9));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(result.current[0]).toEqual(new Date(2026, 2, 10));
  });
});
