import type { Task } from '@mindwtr/core';
import { describe, expect, it } from 'vitest';

import { planDayDrop } from './day-drop';

const friday = new Date(2027, 0, 1);
const task = (options: Partial<Task> = {}): Task => ({
    id: 'task', title: 'Task', status: 'next', tags: [], contexts: [],
    createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z', ...options,
});

describe('planDayDrop', () => {
    it('moves the due date when there is one, and otherwise sets a start date', () => {
        expect(planDayDrop(task({ dueDate: '2026-12-30' }), friday)).toEqual({ dueDate: '2027-01-01' });
        expect(planDayDrop(task({ dueDate: '2027-01-04', startTime: '2026-12-30' }), friday)).toEqual({ dueDate: '2027-01-01' });
        expect(planDayDrop(task({ status: 'waiting', dueDate: '2026-12-30' }), friday)).toEqual({ dueDate: '2027-01-01' });
        expect(planDayDrop(task(), friday)).toEqual({ startTime: '2027-01-01' });
        expect(planDayDrop(task({ startTime: '2026-12-30' }), friday)).toEqual({ startTime: '2027-01-01' });
    });

    it('moves the review date of tasks that only a review brings to a day', () => {
        expect(planDayDrop(task({ status: 'someday', reviewAt: '2026-12-30' }), friday)).toEqual({ reviewAt: '2027-01-01' });
        expect(planDayDrop(task({ status: 'someday', dueDate: '2026-12-30' }), friday)).toEqual({ reviewAt: '2027-01-01' });
        expect(planDayDrop(task({ status: 'waiting' }), friday)).toEqual({ reviewAt: '2027-01-01' });
    });

    it('keeps the time of day', () => {
        expect(planDayDrop(task({ dueDate: '2026-12-30T15:30' }), friday)).toEqual({ dueDate: '2027-01-01T15:30' });
        expect(planDayDrop(task({ startTime: '2026-12-30T09:00' }), friday)).toEqual({ startTime: '2027-01-01T09:00' });
    });

    it('brings a later start along, so the task is not hidden on its due day', () => {
        const starts = (startTime: string, dueDate = '2027-01-04') => planDayDrop(task({ startTime, dueDate }), friday);
        expect(starts('2027-01-03')).toEqual({ dueDate: '2027-01-01', startTime: '2027-01-01' });
        expect(starts('2027-01-03T09:00')).toEqual({ dueDate: '2027-01-01', startTime: '2027-01-01T09:00' });
        expect(starts('2027-01-03T17:00', '2027-01-04T10:00')).toEqual({ dueDate: '2027-01-01T10:00', startTime: '2027-01-01' });
    });

    it('does nothing for the day a task is already on, or for a deleted task', () => {
        expect(planDayDrop(task({ dueDate: '2027-01-01T15:30' }), friday)).toBeNull();
        expect(planDayDrop(task({ deletedAt: '2026-12-29T09:00:00.000Z' }), friday)).toBeNull();
    });
});
