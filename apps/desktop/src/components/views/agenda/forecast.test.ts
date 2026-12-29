import { UPCOMING_DEFERRED_WINDOW_DAYS, type Task } from '@mindwtr/core';
import { describe, expect, it } from 'vitest';

import { buildForecast, FORECAST_DAY_COUNT } from './forecast';

const now = new Date(2026, 11, 29, 12);
const task = (id: string, options: Partial<Task> = {}): Task => ({
    id, title: id, status: 'next', tags: [], contexts: [],
    createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z', ...options,
});
const build = (pool: Task[], options: Partial<Parameters<typeof buildForecast>[0]> = {}) => buildForecast({
    now, pool, todayTasks: [], blockedIds: new Set(), includeStartDates: true,
    prioritiesEnabled: true, projects: [], sortBy: 'default', ...options,
});
const ids = (days: ReturnType<typeof build>) => days.map((day) => day.tasks.map((item) => item.id));

describe('buildForecast', () => {
    it('covers today and the days that Upcoming covers, across a year boundary', () => {
        const days = build([]);
        expect(days).toHaveLength(UPCOMING_DEFERRED_WINDOW_DAYS + 1);
        expect(days.map((day) => day.date.getDate())).toEqual([29, 30, 31, 1, 2, 3, 4, 5]);
        expect(new Set(days.map((day) => day.key)).size).toBe(FORECAST_DAY_COUNT);
    });

    it('places due, starting, waiting and review work on its day and leaves the rest out', () => {
        const days = build([
            task('due', { dueDate: '2026-12-31' }),
            task('starts', { startTime: '2026-12-31T10:00' }),
            task('waiting', { status: 'waiting', dueDate: '2026-12-31' }),
            task('someday-review', { status: 'someday', reviewAt: '2026-12-31' }),
            task('someday-due', { status: 'someday', dueDate: '2026-12-31' }),
            task('blocked', { dueDate: '2026-12-31' }),
            task('last-day', { startTime: '2027-01-05' }),
            task('too-late', { startTime: '2027-01-06' }),
            task('undated'),
        ], { blockedIds: new Set(['blocked']) });

        expect(new Set(ids(days)[2])).toEqual(new Set(['due', 'starts', 'waiting', 'someday-review']));
        expect(ids(days)[7]).toEqual(['last-day']);
        expect(days.flatMap((day) => day.tasks)).toHaveLength(5);
        expect([...days[2].reviewOnlyIds]).toEqual(['someday-review']);
    });

    it('counts a task once per day, but on both its start day and its due day', () => {
        expect(ids(build([
            task('one-day', { startTime: '2026-12-30T09:00', dueDate: '2026-12-30', reviewAt: '2026-12-30' }),
            task('span', { startTime: '2026-12-31', dueDate: '2027-01-02' }),
        ]))).toEqual([[], ['one-day'], ['span'], [], ['span'], [], [], []]);
    });

    it('hides a due date that falls before the task starts, and start dates when the setting is off', () => {
        const pool = [task('deferred', { startTime: '2027-01-02', dueDate: '2026-12-30' })];
        expect(ids(build(pool))).toEqual([[], [], [], [], ['deferred'], [], [], []]);
        expect(ids(build(pool, { includeStartDates: false })).flat()).toEqual([]);
    });

    it('orders a day by time, then priority, unless another sort is chosen', () => {
        const pool = [
            task('b-low', { dueDate: '2026-12-30', priority: 'low' }),
            task('c-urgent', { dueDate: '2026-12-30', priority: 'urgent' }),
            task('a-timed', { startTime: '2026-12-30T08:00' }),
        ];
        expect(ids(build(pool))[1]).toEqual(['a-timed', 'c-urgent', 'b-low']);
        expect(ids(build(pool, { sortBy: 'title' }))[1]).toEqual(['a-timed', 'b-low', 'c-urgent']);
    });

    it('uses the page lists for today, without duplicates, and counts overdue work', () => {
        const overdue = task('overdue', { dueDate: '2026-12-28' });
        const dueToday = task('due-today', { dueDate: '2026-12-29' });
        const [today] = build([overdue, dueToday], { todayTasks: [overdue, dueToday, overdue] });
        expect(today.tasks).toEqual([overdue, dueToday]);
        expect(today.overdueCount).toBe(1);
    });
});
