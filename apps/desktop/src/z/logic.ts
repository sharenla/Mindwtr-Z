import {
    buildProjectOrderMap,
    compareTasksByProjectThenOrder,
    getFocusSequentialFirstTaskIds,
    getSequentialFirstTaskIds,
    getTaskSequencing,
    getTodayBounds,
    isDueForReview,
    isSequentialChainStatus,
    isTaskActionable,
    isTaskFocusedNow,
    isTaskInActiveProject,
    isTaskSequenceBlocked,
    isTodayScheduleCandidate,
    PRIORITY_RANK,
    safeParseDate,
    safeParseDueDate,
    shouldShowTaskForStart,
    sortByPrecomputedKey,
    sortDoneTasksForListView,
    sortTasksByFocusOrder,
    type Area,
    type Project,
    type Section,
    type Task,
} from '@mindwtr/core';

export type DashboardTasks = Record<'focus' | 'today' | 'team' | 'first' | 'next' | 'waiting' | 'inbox' | 'done', Task[]>;

function isTeamFollowUp(task: Task): boolean {
    return task.tags.some((tag) => tag.trim().replace(/^#/, '') === '跟进');
}

function sortScheduled(tasks: Task[], now: Date, includeReview = false): Task[] {
    const { startOfToday, endOfToday } = getTodayBounds(now);
    return sortByPrecomputedKey(tasks, (task) => {
        const start = safeParseDate(task.startTime);
        const review = includeReview && isDueForReview(task.reviewAt, now) ? safeParseDate(task.reviewAt) : null;
        return {
            time: Math.min(
                safeParseDueDate(task.dueDate)?.getTime() ?? Infinity,
                start && start >= startOfToday && start <= endOfToday ? start.getTime() : Infinity,
                review?.getTime() ?? Infinity,
            ),
            priority: task.priority ? PRIORITY_RANK[task.priority] : 0,
        };
    }, (a, b) => (a.time - b.time) || (b.priority - a.priority));
}

export function derive(
    tasks: Task[],
    projects: Project[],
    _areas: Area[],
    now: Date,
    sections: Section[] = [],
): DashboardTasks {
    const liveTasks = tasks.filter((task) => !task.deletedAt && !task.purgedAt);
    const projectMap = new Map(projects.map((project) => [project.id, project]));
    const projectTasks = liveTasks.filter((task) => isTaskInActiveProject(task, projectMap));
    const sequencing = getTaskSequencing(projects, sections);
    const sequenceOptions = { ...sequencing, sections };
    const chain = projectTasks.filter((task) => isSequentialChainStatus(task.status));
    const nextHeads = getSequentialFirstTaskIds(chain, sequencing.sequentialProjectIds, sequenceOptions);
    const focusHeads = getFocusSequentialFirstTaskIds(
        projectTasks.filter(isTaskActionable),
        sequencing.sequentialProjectIds,
        { ...sequenceOptions, now },
    );
    const bounds = getTodayBounds(now);
    const first: Task[] = [];
    const next: Task[] = [];
    const focus: Task[] = [];
    const today: Task[] = [];
    const team: Task[] = [];
    const waiting: Task[] = [];
    const inbox: Task[] = [];

    for (const task of projectTasks) {
        if (task.status === 'inbox') inbox.push(task);
        if (task.status === 'waiting') waiting.push(task);
        if (task.status !== 'next' && task.status !== 'waiting') continue;

        const startsByToday = shouldShowTaskForStart(task, { now });
        if (isTeamFollowUp(task)) {
            if (startsByToday && (isTodayScheduleCandidate(task, now, bounds) || isDueForReview(task.reviewAt, now))) {
                team.push(task);
            }
            continue;
        }
        if (task.status !== 'next' || task.assignedTo?.trim() || !startsByToday) continue;

        if (isTaskFocusedNow(task, now)) {
            focus.push(task);
        } else if (
            !isTaskSequenceBlocked(task, sequencing, focusHeads)
            && isTodayScheduleCandidate(task, now, bounds)
        ) {
            today.push(task);
        }
        if (!isTaskSequenceBlocked(task, sequencing, nextHeads)
            && shouldShowTaskForStart(task, { now, granularity: 'time' })) {
            next.push(task);
        }
    }

    next.sort(compareTasksByProjectThenOrder(buildProjectOrderMap(projects)));
    const representedProjects = new Set<string>();
    for (const task of next) {
        const id = task.projectId;
        if (!id || projectMap.get(id)?.status !== 'active' || representedProjects.has(id)) continue;
        representedProjects.add(id);
        first.push(task);
    }

    return {
        focus: sortTasksByFocusOrder(focus),
        today: sortScheduled(today, now),
        team: sortScheduled(team, now, true),
        first,
        next,
        waiting,
        inbox,
        done: sortDoneTasksForListView(liveTasks.filter((task) => task.status === 'done')),
    };
}
