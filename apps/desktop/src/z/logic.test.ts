import type { Project, Section, Task } from '@mindwtr/core';
import { derive } from './logic';

const bunTest = 'bun:test';
const { describe, expect, test } = (await (process.env.VITEST
    ? import('vitest')
    : import(bunTest))) as typeof import('vitest');

const now = new Date(2026, 11, 25, 12);
const stamp = '2026-12-01T00:00:00.000Z';

function task(id: string, fields: Partial<Task> = {}): Task {
    return { id, title: id, status: 'next', tags: [], contexts: [], createdAt: stamp, updatedAt: stamp, ...fields };
}

function project(id: string, fields: Partial<Project> = {}): Project {
    return { id, title: id, status: 'active', color: '#888', order: 0, tagIds: [], createdAt: stamp, updatedAt: stamp, ...fields };
}

const ids = (tasks: Task[]) => tasks.map((item) => item.id);

describe('derive dashboard tasks', () => {
    test('separates personal focus, today and team follow-ups using local day boundaries', () => {
        const result = derive([
            task('focus-later', { isFocusedToday: true, focusOrder: 2, startTime: '2026-12-25T18:00' }),
            task('focus-due', { isFocusedToday: true, focusOrder: 1, dueDate: '2026-12-24' }),
            task('team-focus', { isFocusedToday: true, tags: ['#跟进'], dueDate: '2026-12-25' }),
            task('team-overdue', { tags: ['跟进'], dueDate: '2026-12-23' }),
            task('team-review', { tags: ['跟进'], reviewAt: '2026-12-24' }),
            task('team-future', { tags: ['跟进'], dueDate: '2026-12-26' }),
            task('team-undated', { tags: ['跟进'] }),
            task('team-deferred', { tags: ['跟进'], dueDate: '2026-12-24', startTime: '2026-12-26' }),
            task('today', { dueDate: '2026-12-25' }),
            task('old-start', { startTime: '2026-12-23' }),
            task('starts-today', { startTime: '2026-12-25T18:00' }),
            task('overdue', { dueDate: '2026-12-24' }),
            task('similar-tag', { tags: ['#跟进/子标签'], dueDate: '2026-12-25', priority: 'high' }),
            task('focus-tomorrow', { isFocusedToday: true, startTime: '2026-12-26' }),
        ], [], [], now);

        expect(ids(result.focus)).toEqual(['focus-due', 'focus-later']);
        expect(ids(result.today)).toEqual(['overdue', 'starts-today', 'similar-tag', 'today']);
        expect(ids(result.team)).toEqual(['team-overdue', 'team-review', 'team-focus']);
        expect(new Set([...ids(result.focus), ...ids(result.today), ...ids(result.team)]).size).toBe(9);
        expect(ids(result.next)).toEqual(['focus-due', 'old-start', 'overdue', 'similar-tag', 'today']);
    });

    test('uses project order, skips unavailable individual actions and keeps full next list', () => {
        const result = derive([
            task('later-project', { projectId: 'later', orderNum: 1 }),
            task('parallel-second', { projectId: 'parallel', order: 4 }),
            task('parallel-first', { projectId: 'parallel', order: 3 }),
            task('delegated', { projectId: 'parallel', order: 0, assignedTo: '示例成员', dueDate: '2026-12-25' }),
            task('waiting', { projectId: 'parallel', order: 1, status: 'waiting', assignedTo: '示例成员', dueDate: '2026-12-25' }),
            task('future', { projectId: 'parallel', order: 2, startTime: '2026-12-26', dueDate: '2026-12-24' }),
            task('future-recurring', { projectId: 'parallel', order: 2, recurrence: 'daily', dueDate: '2026-12-26' }),
            task('inactive', { projectId: 'inactive' }),
            task('deleted-project', { projectId: 'deleted', isFocusedToday: true }),
            task('deleted-task', { projectId: 'parallel', order: -1, deletedAt: stamp }),
            task('standalone', { areaId: 'area' }),
        ], [
            project('later', { order: 2 }),
            project('parallel', { order: 1 }),
            project('inactive', { status: 'someday' }),
            project('deleted', { deletedAt: stamp }),
        ], [{ id: 'area', name: '个人', order: 0, createdAt: stamp, updatedAt: stamp }], now);

        expect(ids(result.first)).toEqual(['parallel-first', 'later-project']);
        expect(ids(result.next)).toEqual(['parallel-first', 'parallel-second', 'later-project', 'standalone']);
        expect(ids(result.waiting)).toEqual(['waiting']);
        expect(result.today).toEqual([]);
        expect(result.focus).toEqual([]);
    });

    test('matches the native next list for whole-project and section sequences', () => {
        const makeSection = (id: string, isSequential: boolean): Section => ({
            id, projectId: 'by-section', title: id, isSequential, order: 0, createdAt: stamp, updatedAt: stamp,
        });
        const result = derive([
            task('deleted-head', { projectId: 'sequence', order: 0, deletedAt: stamp }),
            task('completed-head', { projectId: 'sequence', order: 1, status: 'done' }),
            task('sequence-head', { projectId: 'sequence', order: 2 }),
            task('sequence-tail', { projectId: 'sequence', order: 3 }),
            task('waiting-head', { projectId: 'blocked', order: 0, status: 'waiting' }),
            task('waiting-tail', { projectId: 'blocked', order: 1 }),
            task('deferred-head', { projectId: 'future-sequence', order: 0, startTime: '2026-12-26' }),
            task('deferred-tail', { projectId: 'future-sequence', order: 1 }),
            task('section-head', { projectId: 'by-section', sectionId: 'ordered', order: 0 }),
            task('section-tail', { projectId: 'by-section', sectionId: 'ordered', order: 1 }),
            task('parallel-in-section', { projectId: 'by-section', sectionId: 'parallel', order: 2 }),
        ], [
            project('sequence', { order: 0, isSequential: true }),
            project('blocked', { order: 1, isSequential: true }),
            project('future-sequence', { order: 2, isSequential: true }),
            project('by-section', { order: 3, perSectionFlow: true }),
        ], [], now, [makeSection('ordered', true), makeSection('parallel', false)]);

        expect(ids(result.first)).toEqual(['sequence-head', 'section-head']);
        expect(ids(result.next)).toEqual(['sequence-head', 'section-head', 'parallel-in-section']);
        expect(ids(result.waiting)).toEqual(['waiting-head']);
    });

    test('keeps Inbox and Done available and removes deleted or purged rows', () => {
        const result = derive([
            task('inbox', { status: 'inbox' }),
            task('deleted-inbox', { status: 'inbox', deletedAt: stamp }),
            task('archived', { status: 'archived' }),
            task('reference', { status: 'reference', isFocusedToday: true, dueDate: '2026-12-25' }),
            task('someday', { status: 'someday', dueDate: '2026-12-25' }),
            task('earlier', { status: 'done', completedAt: '2026-12-23' }),
            task('latest', { status: 'done', completedAt: '2026-12-25', projectId: 'archived' }),
            task('purged', { status: 'done', purgedAt: stamp }),
        ], [project('archived', { status: 'archived' })], [], now);

        expect(ids(result.inbox)).toEqual(['inbox']);
        expect(ids(result.done)).toEqual(['latest', 'earlier']);
        expect(result.today).toEqual([]);
        expect(result.focus).toEqual([]);
        expect(result.next).toEqual([]);
    });
});
