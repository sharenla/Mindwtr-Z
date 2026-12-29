import { act, createEvent, fireEvent, render, within } from '@testing-library/react';
import { useTaskStore, type Task } from '@mindwtr/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LanguageProvider } from '../../contexts/language-context';
import { CALENDAR_TASK_DRAG_MIME } from '../../lib/calendar-task-drag';
import { takeUndoableAction } from '../../lib/undo-registry';
import { useUiStore } from '../../store/ui-store';
import { AgendaView } from './AgendaView';

const createdAt = '2026-02-01T12:00:00.000Z';
const task = (id: string, options: Partial<Task> = {}): Task => ({
    id, title: id, status: 'next', tags: [], contexts: [], createdAt, updatedAt: createdAt, ...options,
});

const setTasks = (tasks: Task[]) => useTaskStore.setState({
    tasks, _allTasks: tasks, projects: [], _allProjects: [], areas: [], _allAreas: [], settings: {}, highlightTaskId: null,
});

const dragData = (types: string[], id = '') => ({ types, getData: (type: string) => (type === types[0] ? id : ''), dropEffect: 'none' });
const dropOn = async (target: HTMLElement, id: string) => {
    fireEvent.dragOver(target, { dataTransfer: dragData([CALENDAR_TASK_DRAG_MIME], id) });
    fireEvent.drop(target, { dataTransfer: dragData([CALENDAR_TASK_DRAG_MIME], id) });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
};
const stored = (id: string) => useTaskStore.getState()._tasksById.get(id)!;

const renderAgenda = () => {
    const view = render(<LanguageProvider><AgendaView /></LanguageProvider>);
    const strip = () => within(view.getByRole('group', { name: 'Next 7 Days' }));
    return {
        ...view,
        strip,
        day: (index: number) => view.container.querySelector<HTMLElement>(`[data-forecast-day="${index}"]`)!,
        rows: () => Array.from(view.container.querySelectorAll('[data-task-id]'), (row) => row.getAttribute('data-task-id')),
    };
};

describe('AgendaView forecast strip', () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 1, 25, 12));
        useUiStore.setState({ isFocusMode: false });
        setTasks([
            task('starred', { isFocusedToday: true }),
            task('overdue', { dueDate: '2026-02-24' }),
            task('undated'),
            task('due-friday', { dueDate: '2026-02-27' }),
            task('delegated-friday', { status: 'waiting', dueDate: '2026-02-27' }),
        ]);
    });
    afterEach(() => {
        useUiStore.setState({ isFocusMode: false });
        vi.useRealTimers();
    });

    it('shows one card for a later day, including delegated work, and returns to everything', () => {
        const { day, rows, strip, getByTestId } = renderAgenda();
        const everything = rows();
        expect(everything).not.toContain('delegated-friday');
        expect(day(2)).toHaveAccessibleName(/February 27th, 2026, 2 tasks$/);

        fireEvent.click(day(2));
        expect(day(2)).toHaveAttribute('aria-pressed', 'true');
        expect(new Set(rows())).toEqual(new Set(['due-friday', 'delegated-friday']));
        expect(getByTestId('forecast-day-section')).toHaveTextContent('(2)');

        fireEvent.click(strip().getByRole('button', { name: 'Next 7 Days: All' }));
        expect(rows()).toEqual(everything);

        fireEvent.click(day(2));
        fireEvent.click(day(2));
        expect(rows()).toEqual(everything);
    });

    it('keeps only the sections for today, and flags overdue work', () => {
        const { day, rows, queryByRole } = renderAgenda();
        expect(day(0)).toHaveAccessibleName(/2 tasks, Overdue: 1$/);
        fireEvent.click(day(0));
        expect(rows()).toEqual(['starred', 'overdue']);
        expect(queryByRole('heading', { name: /^Next Actions/ })).not.toBeInTheDocument();
    });

    it('says so when a day is free', () => {
        const { day, rows, getByText, queryByText } = renderAgenda();
        fireEvent.click(day(4));
        expect(rows()).toEqual([]);
        expect(getByText('No tasks for this day')).toBeInTheDocument();
        expect(queryByText('All Clear!')).not.toBeInTheDocument();
    });

    it('drops the chosen day when a hidden task is highlighted', () => {
        const { day, rows } = renderAgenda();
        fireEvent.click(day(2));
        expect(rows()).not.toContain('undated');
        act(() => useTaskStore.setState({ highlightTaskId: 'undated' }));
        expect(rows()).toContain('undated');
    });

    it('never filters by a strip that focus mode hides', () => {
        const { day, rows, queryByRole } = renderAgenda();
        fireEvent.click(day(2));
        act(() => useUiStore.setState({ isFocusMode: true }));
        expect(queryByRole('group', { name: 'Next 7 Days' })).not.toBeInTheDocument();
        expect(rows()).toContain('starred');
    });

    it('reschedules a dropped task, says which date moved, and undoes it', async () => {
        const { day } = renderAgenda();
        await dropOn(day(4), 'due-friday');
        expect(stored('due-friday').dueDate).toBe('2026-03-01');
        expect(day(2)).toHaveAccessibleName(/, 1 tasks$/);
        expect(day(4)).toHaveAccessibleName(/, 1 tasks$/);
        expect(useUiStore.getState().toasts.slice(-1)[0]?.message).toMatch(/^Due Date: .*March 1st, 2026 · due-friday$/);

        await act(async () => { takeUndoableAction()?.(); await vi.advanceTimersByTimeAsync(0); });
        expect(stored('due-friday').dueDate).toBe('2026-02-27');
        expect(stored('due-friday').pushCount ?? 0).toBe(0);
    });

    it('gives an undated task a start date and leaves a newer change alone on undo', async () => {
        const { day, rows } = renderAgenda();
        await dropOn(day(3), 'undated');
        expect(stored('undated')).toMatchObject({ startTime: '2026-02-28' });
        expect(stored('undated').dueDate).toBeUndefined();
        fireEvent.click(day(3));
        expect(rows()).toEqual(['undated']);

        await act(async () => { await useTaskStore.getState().updateTask('undated', { startTime: '2026-03-02' }); });
        await act(async () => { takeUndoableAction()?.(); await vi.advanceTimersByTimeAsync(0); });
        expect(stored('undated').startTime).toBe('2026-03-02');
    });

    it('still says what moved when undo notices are turned off', async () => {
        const { day } = renderAgenda();
        act(() => {
            useTaskStore.setState({ settings: { undoNotificationsEnabled: false } });
            useUiStore.setState({ toasts: [] });
        });
        await dropOn(day(4), 'due-friday');
        expect(useUiStore.getState().toasts).toHaveLength(1);
        expect(useUiStore.getState().toasts[0]).toMatchObject({ tone: 'success', message: expect.stringContaining('due-friday') });
        expect(useUiStore.getState().toasts[0].action).toBeUndefined();
    });

    it('lights up only the day under the dragged task', () => {
        const { day } = renderAgenda();
        const dataTransfer = dragData([CALENDAR_TASK_DRAG_MIME], 'undated');
        fireEvent.dragEnter(day(2), { dataTransfer });
        expect(day(2)).toHaveAttribute('data-drop-target');
        fireEvent.dragEnter(day(3), { dataTransfer });
        fireEvent.dragLeave(day(2), { dataTransfer });
        expect(day(2)).not.toHaveAttribute('data-drop-target');
        expect(day(3)).toHaveAttribute('data-drop-target');
        fireEvent.dragLeave(day(3), { dataTransfer });
        expect(day(3)).not.toHaveAttribute('data-drop-target');
    });

    it('ignores anything that is not a task', () => {
        const { day } = renderAgenda();
        const over = createEvent.dragOver(day(3), { dataTransfer: dragData(['Files']) });
        fireEvent(day(3), over);
        expect(over.defaultPrevented).toBe(false);
        expect(day(3)).not.toHaveAttribute('data-drop-target');
    });

    it('lets starred rows be dragged as well', () => {
        const { container } = renderAgenda();
        expect(container.querySelector('[data-task-id="starred"]')).toHaveAttribute('draggable', 'true');
    });

    it('opens quick add with the chosen day filled in', () => {
        const opened: unknown[] = [];
        const listener = (event: Event) => opened.push((event as CustomEvent).detail.initialProps);
        window.addEventListener('mindwtr:quick-add', listener);
        const { day, getByTestId } = renderAgenda();
        for (const index of [4, 0]) {
            fireEvent.click(day(index));
            fireEvent.click(within(getByTestId('forecast-day-section')).getByRole('button', { name: 'Add Task' }));
        }
        act(() => useTaskStore.setState({ settings: { gtd: { focusIncludeStartDates: false } } }));
        fireEvent.click(within(getByTestId('forecast-day-section')).getByRole('button', { name: 'Add Task' }));
        window.removeEventListener('mindwtr:quick-add', listener);
        expect(opened).toEqual([
            { status: 'next', startTime: '2026-03-01' },
            { status: 'next', startTime: '2026-02-25' },
            { status: 'next', dueDate: '2026-02-25' },
        ]);
    });

    it('stays away from an empty agenda', () => {
        setTasks([]);
        const { queryByRole, getByText } = renderAgenda();
        expect(queryByRole('group', { name: 'Next 7 Days' })).not.toBeInTheDocument();
        expect(getByText('All Clear!')).toBeInTheDocument();
    });
});
