import {
    getTodayBounds,
    isTaskFutureStart,
    PRIORITY_RANK,
    safeParseDate,
    safeParseDueDate,
    sortByPrecomputedKey,
    sortTasksBySavedPreference,
    UPCOMING_DEFERRED_WINDOW_DAYS,
    type Project,
    type SortField,
    type Task,
} from '@mindwtr/core';

import { getLocalDayKey } from '../../../hooks/useLocalDayKey';

/** Today and the next seven days, the same reach as the page's Upcoming section. */
export const FORECAST_DAY_COUNT = UPCOMING_DEFERRED_WINDOW_DAYS + 1;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ForecastDay = {
    key: string;
    date: Date;
    tasks: Task[];
    /** Only today can carry overdue work. */
    overdueCount: number;
    /** Tasks that are here only because of their review date, which their row does not show. */
    reviewOnlyIds: ReadonlySet<string>;
};

type BuildForecastInput = {
    now: Date;
    /** Every task that passes the current filters, whether or not it has started. */
    pool: readonly Task[];
    /** What the page already lists for today: focus, today and review due. */
    todayTasks: readonly Task[];
    blockedIds: ReadonlySet<string>;
    includeStartDates: boolean;
    prioritiesEnabled: boolean;
    projects: Project[];
    sortBy: SortField;
    sortOrder?: 'asc' | 'desc';
};

type DayEntry = { task: Task; time: number; reviewOnly: boolean };

/**
 * Today and the days after it. A later day lists what would reach Today or Review Due
 * when that day comes: due, starting or up for review, and no longer deferred.
 */
export function buildForecast({
    now,
    pool,
    todayTasks,
    blockedIds,
    includeStartDates,
    prioritiesEnabled,
    projects,
    sortBy,
    sortOrder,
}: BuildForecastInput): ForecastDay[] {
    const startOfToday = getTodayBounds(now).startOfToday.getTime();
    const dates = Array.from({ length: FORECAST_DAY_COUNT }, (_, offset) => (
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    ));
    const entries = dates.map(() => new Map<string, DayEntry>());

    const place = (task: Task, date: Date | null | undefined, isReview = false) => {
        if (!date) return;
        const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
        // Rounding absorbs the 23 and 25 hour days around a clock change.
        const offset = Math.round((startOfDay - startOfToday) / DAY_MS);
        if (offset < 1 || offset >= FORECAST_DAY_COUNT) return;
        if (isTaskFutureStart(task, dates[offset])) return;
        const existing = entries[offset].get(task.id);
        entries[offset].set(task.id, {
            task,
            time: Math.min(existing?.time ?? Number.POSITIVE_INFINITY, date.getTime()),
            reviewOnly: isReview && (existing?.reviewOnly ?? true),
        });
    };

    for (const task of pool) {
        const actionable = task.status === 'next' && !blockedIds.has(task.id);
        if (actionable || task.status === 'waiting') place(task, safeParseDueDate(task.dueDate));
        if (actionable && includeStartDates) place(task, safeParseDate(task.startTime));
        place(task, safeParseDate(task.reviewAt), true);
    }

    const sortDay = (dayEntries: DayEntry[]): Task[] => {
        const tasks = dayEntries.map((entry) => entry.task);
        if (sortBy !== 'default') {
            return sortTasksBySavedPreference(tasks, sortBy, { projects, prioritizeByPriority: prioritiesEnabled, sortOrder });
        }
        const timeById = new Map(dayEntries.map((entry) => [entry.task.id, entry.time]));
        return sortByPrecomputedKey(
            tasks,
            (task) => ({
                time: timeById.get(task.id) ?? 0,
                priority: prioritiesEnabled && task.priority ? PRIORITY_RANK[task.priority] : 0,
                created: safeParseDate(task.createdAt)?.getTime() ?? 0,
            }),
            (a, b) => (a.time - b.time) || (b.priority - a.priority) || (a.created - b.created),
        );
    };

    return dates.map((date, offset) => {
        const key = getLocalDayKey(date);
        if (offset === 0) {
            const tasks = Array.from(new Map(todayTasks.map((task) => [task.id, task])).values());
            const overdueCount = tasks.filter((task) => {
                const due = safeParseDueDate(task.dueDate)?.getTime();
                return due !== undefined && due < startOfToday;
            }).length;
            return { key, date, tasks, overdueCount, reviewOnlyIds: new Set<string>() };
        }
        const dayEntries = Array.from(entries[offset].values());
        return {
            key,
            date,
            tasks: sortDay(dayEntries),
            overdueCount: 0,
            reviewOnlyIds: new Set(dayEntries.filter((entry) => entry.reviewOnly).map((entry) => entry.task.id)),
        };
    });
}
