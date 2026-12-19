import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFollowToday } from '../hooks/useLocalCalendarDay';
import { DashboardView } from './DashboardView';
import { MealsView } from './MealsView';

const events = [{
  id: 'practice', title: 'Soccer practice', calendarId: 'team', calendarName: 'Team',
  start: '2026-11-22T10:00:00', end: '2026-11-22T11:00:00', allDay: false, color: '#112233',
}];

function Dashboard({ layout }: { layout: 'classic' | 'default' | 'compact' }) {
  const [selectedDate, select] = useFollowToday();
  return (
    <DashboardView
      layout={layout}
      selectedDate={selectedDate}
      onSelectedDateChange={select}
      events={events}
      timeFormat="12h"
      weather={null}
      chores={[{ id: 'trash', name: 'Trash', assigned_to: [], frequency: 'daily', value_cents: 0 }]}
      completedChoreIds={new Set()}
      onToggleChore={() => {}}
    />
  );
}

describe('dashboard day navigation', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 21, 23, 30));
    localStorage.setItem('beacon_meal_plans', JSON.stringify([
      { date: '2026-11-21', meal_type: 'Dinner', name: 'Soup' },
      { date: '2026-11-22', meal_type: 'Dinner', name: 'Tacos' },
    ]));
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('/api/mealie/status')) return Response.json({ configured: true });
      const tomorrow = url.endsWith('start=2026-11-22&end=2026-11-22');
      return Response.json({ entries: tomorrow
        ? [{ date: '2026-11-22', meal_type: 'Lunch', name: 'Mealie salad' }]
        : [] });
    });
  });

  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(['classic', 'default', 'compact'] as const)('moves meals and events together in %s', async (layout) => {
    render(<Dashboard layout={layout} />);
    fireEvent.click(await screen.findByRole('button', { name: /Soup/ }));
    fireEvent.change(screen.getByLabelText('Meal name'), { target: { value: 'Draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect(screen.queryByLabelText('Meal name')).toBeNull();
    expect(screen.getByRole('button', { name: 'Complete Trash' })).toBeDisabled();
    expect(screen.queryByText('Soup')).toBeNull();
    expect(screen.getByText('Tacos')).toBeInTheDocument();
    expect(screen.getByText('Soccer practice')).toBeInTheDocument();
    expect(await screen.findByText('Mealie salad')).toBeInTheDocument();
    if (layout === 'classic') {
      expect(screen.getByText('Mon 23')).toBeInTheDocument();
      expect(screen.getByText('Sun 29')).toBeInTheDocument();
      expect(screen.queryByText('Sun 22')).toBeNull();
    }

    fireEvent.click(screen.getByRole('button', { name: /Tacos/ }));
    fireEvent.change(screen.getByLabelText('Meal name'), { target: { value: 'Pasta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByLabelText('Meal name')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(screen.getByRole('button', { name: 'Complete Trash' })).toBeEnabled();
    expect(screen.getByText('Soup')).toBeInTheDocument();
    expect(screen.queryByText('Mealie salad')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect(screen.getByText('Pasta')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect(screen.getAllByText('Add meal')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(screen.getByText('Pasta')).toBeInTheDocument();
  });

  it('opens the meal planner on the selected week across a Sunday boundary', async () => {
    render(<MealsView initialDate={new Date(2026, 10, 22)} weekStartsOn={0} />);
    expect(await screen.findByText('Tacos')).toBeInTheDocument();
    expect(screen.queryByText('Soup')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(screen.getByText('Soup')).toBeInTheDocument();
  });
});
