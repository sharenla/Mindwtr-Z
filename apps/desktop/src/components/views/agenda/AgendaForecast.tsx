import { useState, type DragEvent } from 'react';
import { safeFormatDate, tFallback } from '@mindwtr/core';

import { getCalendarTaskDragTaskId, hasCalendarTaskDragData } from '../../../lib/calendar-task-drag';
import type { ForecastDay } from './forecast';

type AgendaForecastProps = {
    days: ForecastDay[];
    onDropTask: (taskId: string, date: Date) => void;
    onSelectDay: (key: string | null) => void;
    selectedKey: string | null;
    t: (key: string) => string;
};

/**
 * The coming days at a glance. Choosing one narrows the page to it, and choosing it again shows
 * everything. Dropping a task on one moves the task to that day.
 */
export function AgendaForecast({ days, onDropTask, onSelectDay, selectedKey, t }: AgendaForecastProps) {
    const [dropKey, setDropKey] = useState<string | null>(null);
    const handleDragOver = (event: DragEvent<HTMLButtonElement>, day: ForecastDay) => {
        if (!hasCalendarTaskDragData(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDropKey(day.key);
    };
    const handleDragLeave = (event: DragEvent<HTMLButtonElement>, day: ForecastDay) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        // The next day is entered before this one is left, so clear only this day's highlight.
        setDropKey((current) => (current === day.key ? null : current));
    };
    const handleDrop = (event: DragEvent<HTMLButtonElement>, day: ForecastDay) => {
        setDropKey(null);
        const taskId = getCalendarTaskDragTaskId(event.dataTransfer);
        if (!taskId) return;
        event.preventDefault();
        onDropTask(taskId, day.date);
    };
    const groupLabel = tFallback(t, 'review.upcoming14', 'Next 7 Days');
    const allLabel = tFallback(t, 'common.all', 'All');
    return (
        <div role="group" aria-label={groupLabel} className="z-agenda__forecast">
            <button
                type="button"
                aria-pressed={selectedKey === null}
                // The saved filters above have their own "All".
                aria-label={`${groupLabel}: ${allLabel}`}
                onClick={() => onSelectDay(null)}
                className="z-agenda__day z-agenda__day--all"
            >
                {allLabel}
            </button>
            {days.map((day, index) => {
                const count = day.tasks.length;
                const isSelected = day.key === selectedKey;
                const label = [
                    safeFormatDate(day.date, 'PPPP'),
                    `${count} ${tFallback(t, 'common.tasks', 'tasks')}`,
                    ...(day.overdueCount > 0 ? [`${tFallback(t, 'agenda.overdue', 'Overdue')}: ${day.overdueCount}`] : []),
                ].join(', ');
                return (
                    <button
                        key={day.key}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={label}
                        title={label}
                        data-forecast-day={index}
                        data-empty={count === 0 || undefined}
                        data-drop-target={day.key === dropKey || undefined}
                        onDragEnter={(event) => handleDragOver(event, day)}
                        onDragOver={(event) => handleDragOver(event, day)}
                        onDragLeave={(event) => handleDragLeave(event, day)}
                        onDrop={(event) => handleDrop(event, day)}
                        onClick={() => onSelectDay(isSelected ? null : day.key)}
                        className="z-agenda__day"
                    >
                        <span className="z-agenda__day-name">
                            {index === 0 ? tFallback(t, 'focus.schedule', 'Today') : safeFormatDate(day.date, 'EEE')}
                        </span>
                        <span className="z-agenda__day-number">
                            {safeFormatDate(day.date, 'd')}
                            {day.overdueCount > 0 && <span className="z-agenda__overdue-dot" />}
                        </span>
                        {count > 0 && <span className="z-dashboard__count">{count}</span>}
                    </button>
                );
            })}
        </div>
    );
}
