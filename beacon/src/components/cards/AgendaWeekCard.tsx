import { format } from 'date-fns';
import { DashboardCardProps } from '../../types/dashboard-cards';
import { EventCard } from '../EventCard';
import { useTranslation } from '../../i18n';

/** Classic layout's "This Week" agenda column. */
export function AgendaWeekCard({ context }: DashboardCardProps) {
  const { t, dateLocale } = useTranslation();
  const { weekEvents, onEventClick, isDayLoaded, isViewingToday } = context;
  const heading = isViewingToday || !weekEvents.length
    ? t('dashboard.thisWeek')
    : [weekEvents[0], weekEvents[weekEvents.length - 1]]
        .map(({ day }) => format(day, 'MMM d', { locale: dateLocale })).join(' – ');

  return (
    <section className="dash-classic-col">
      <h2 className="dashboard-section-title">{heading}</h2>
      <div className="dashboard-events-scroll">
        {weekEvents.map(({ day, events: dayEvents }) => (
          <div key={day.toISOString()} className="dash-week-day">
            <div className="dash-week-day-label">{format(day, 'EEE d', { locale: dateLocale })}</div>
            {dayEvents.length === 0 ? (
              <div className="dash-week-empty" aria-busy={isDayLoaded && !isDayLoaded(day) ? true : undefined}>
                {isDayLoaded && !isDayLoaded(day) ? t('dashboard.eventsLoading') : t('dashboard.weekEmpty')}
              </div>
            ) : (
              <div className="dashboard-events-list">
                {dayEvents.map((event) => (
                  <EventCard key={event.id} event={event} onClick={onEventClick} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
