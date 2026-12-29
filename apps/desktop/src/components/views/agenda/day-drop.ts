import { isTaskDateCoherent, safeFormatDate, safeParseDate, tFallback, updateTaskFromLatest, useTaskStore, type Task } from '@mindwtr/core';
import { joinDateTime, splitDateTime } from '@mindwtr/core/date-draft';

import { reportError } from '../../../lib/report-error';
import { showUndoToast } from '../../../lib/undo-registry';
import { useUiStore } from '../../../store/ui-store';
import { formatDateInputValue } from '../calendar/calendar-primitives';

type DateField = 'dueDate' | 'startTime' | 'reviewAt';

const DATE_LABELS: Record<DateField, [key: string, fallback: string]> = {
    dueDate: ['taskEdit.dueDateLabel', 'Due Date'],
    startTime: ['taskEdit.startDateLabel', 'Start Date'],
    reviewAt: ['taskEdit.reviewDateLabel', 'Review Date'],
};

/** The date that decides which day of the strip lists this task (see forecast.ts). */
function getDropField(task: Task): DateField {
    if (task.dueDate && (task.status === 'next' || task.status === 'waiting')) return 'dueDate';
    return task.status === 'next' ? 'startTime' : 'reviewAt';
}

/** The updates that move a task to a day, or null when it is already there. Times of day are kept. */
export function planDayDrop(task: Task, date: Date): Partial<Pick<Task, DateField>> | null {
    if (task.deletedAt) return null;
    const day = formatDateInputValue(date);
    const moveToDay = (value: string | undefined) => joinDateTime(day, splitDateTime(value).time);
    const field = getDropField(task);
    const current = safeParseDate(task[field]);
    if (current && formatDateInputValue(current) === day) return null;

    const moved = moveToDay(task[field]);
    if (field !== 'dueDate') return { [field]: moved };
    // A start relative to the due date follows on its own.
    if (task.relativeStartOffset || isTaskDateCoherent({ startTime: task.startTime, dueDate: moved })) return { dueDate: moved };
    // Starting after the new due date would hide the task on that day, so the start moves too.
    const startTime = moveToDay(task.startTime);
    return { dueDate: moved, startTime: isTaskDateCoherent({ startTime, dueDate: moved }) ? startTime : day };
}

export async function dropTaskOnDay(taskId: string, date: Date, t: (key: string) => string): Promise<void> {
    const { showToast } = useUiStore.getState();
    const failed = (error?: unknown) => {
        if (error) reportError('Failed to move task to another day', error);
        showToast(tFallback(t, 'task.updateFailed', 'Could not update task.'), 'error');
    };
    const drop: { before?: Task; updates?: Partial<Pick<Task, DateField>> | null } = {};
    try {
        const result = await updateTaskFromLatest(taskId, (latest) => {
            drop.before = latest;
            drop.updates = planDayDrop(latest, date);
            return drop.updates;
        });
        if (!result.success) return failed();
    } catch (error) {
        return failed(error);
    }

    const { before, updates } = drop;
    if (!before || !updates) return;
    const fields = Object.keys(updates) as DateField[];
    const restored: Partial<Task> = updates.reviewAt
        ? { reviewAt: before.reviewAt }
        : {
            dueDate: before.dueDate,
            startTime: before.startTime,
            relativeStartOffset: before.relativeStartOffset,
            pushCount: before.pushCount,
        };
    const labels = fields.map((field) => tFallback(t, ...DATE_LABELS[field])).join(' + ');
    const message = `${labels}: ${safeFormatDate(date, 'PPPP')} · ${before.title}`;
    showUndoToast(message, () => {
        // Leave the task alone if its dates were changed again in the meantime.
        void updateTaskFromLatest(taskId, (latest) => (
            fields.every((field) => latest[field] === updates[field]) ? restored : null
        )).then((result) => { if (!result.success) failed(); }).catch(failed);
    }, t);
    if (useTaskStore.getState().settings?.undoNotificationsEnabled === false) showToast(message, 'success');
}
