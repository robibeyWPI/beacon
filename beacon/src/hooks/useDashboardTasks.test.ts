import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { callHaService } from '../api/ha-rest';
import { useDashboardTasks } from './useDashboardTasks';

vi.mock('../api/ha-rest', () => ({
  haFetch: async () => [{ entity_id: 'todo.family', state: '3', attributes: {} }],
  callHaService: vi.fn(async () => ({
    service_response: {
      'todo.family': {
        items: [
          { uid: '1', summary: 'Overdue', due: '2026-11-20', status: 'needs_action' },
          { uid: '2', summary: 'Tomorrow', due: '2026-11-22', status: 'needs_action' },
          { uid: '3', summary: 'Any day', status: 'needs_action' },
        ],
      },
    },
  })),
}));

vi.mock('./useTaskmate', () => ({
  useTaskmate: () => ({
    users: [], listByUser: {},
    completions: [{ uid: '4', summary: 'TaskMate today', userId: 'sam' }],
  }),
}));

afterEach(() => vi.useRealTimers());

it('filters dated tasks and completions without reloading the task lists for each day', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 21, 12));
  localStorage.setItem('beacon-local-tasks', JSON.stringify([{
    id: '5', summary: 'Yesterday', status: 'completed', listId: 'beacon-todo',
    completedAt: '2026-11-20T21:00:00',
  }]));
  const lists: string[] = [];
  const { result, rerender } = renderHook((day) => useDashboardTasks(true, lists, day), {
    initialProps: '2026-11-21',
  });
  const labels = () => result.current.items.map(item => item.summary);
  await waitFor(() => expect(labels()).toEqual(['Overdue', 'Any day', 'TaskMate today']));
  rerender('2026-11-22');
  expect(labels()).toEqual(['Tomorrow', 'Any day']);
  rerender('2026-11-20');
  expect(labels()).toEqual(['Yesterday', 'Overdue', 'Any day']);
  expect(callHaService).toHaveBeenCalledOnce();
});
