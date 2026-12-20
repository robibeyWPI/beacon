import { useEffect, useRef, useState } from 'react';
import { addDays, isSameDay, startOfDay } from 'date-fns';

export function useDashboardDate() {
  const [selectedDate, setSelectedDate] = useState(() => startOfDay(new Date()));
  const lastToday = useRef(selectedDate);

  useEffect(() => {
    let timer: number;
    function syncDate() {
      window.clearTimeout(timer);
      const now = new Date();
      const today = startOfDay(now);
      const previous = lastToday.current;
      if (!isSameDay(previous, today)) {
        lastToday.current = today;
        // Follow today unless someone is browsing another date.
        setSelectedDate(selected => isSameDay(selected, previous) ? today : selected);
      }

      // Local days can be shorter or longer than 24 hours.
      timer = window.setTimeout(syncDate, addDays(today, 1).getTime() - now.getTime());
    }

    syncDate();
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);

  return [selectedDate, setSelectedDate] as const;
}
