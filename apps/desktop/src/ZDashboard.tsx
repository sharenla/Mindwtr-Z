import { useEffect, useId, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { ArrowUpRight, CalendarDays, ChevronDown, Layers, Star, Sun, Users } from 'lucide-react';
import {
    getFocusStarBlockedText,
    isTaskVisibleInArea,
    normalizeFocusTaskLimit,
    useTaskStore,
    type Task,
} from '@mindwtr/core';

import { StoreTaskItem } from './components/views/list/StoreTaskItem';
import { useTaskListScope } from './components/views/list/task-list-scope';
import { useLanguage } from './contexts/language-context';
import { useAreaVisibility } from './hooks/useVisibleTaskContext';
import { useUiStore } from './store/ui-store';
import { derive } from './z/logic';
import './z-dashboard.css';

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
});

const sections = {
    focus: { title: '今日焦点', icon: Star, empty: '点亮个人行动右侧的星标，将它加入今日焦点。' },
    today: { title: '今日待办', icon: CalendarDays, empty: '今天没有其他待办。' },
    team: { title: '团队跟进', icon: Users, empty: '今天没有到期的团队跟进。' },
    first: { title: '项目首行动', icon: Layers, empty: '活跃项目目前没有可执行的行动。' },
} as const;

type DashboardMode = 'today' | 'team' | 'first';
type SectionKey = keyof typeof sections;
type BuildFocusToggle = NonNullable<ComponentProps<typeof StoreTaskItem>['buildFocusToggle']>;

function DashboardSection({ section, count, open, onToggle, children }: {
    section: SectionKey;
    count: string | number;
    open: boolean;
    onToggle: () => void;
    children: ReactNode;
}) {
    const contentId = useId();
    const { title, icon: Icon } = sections[section];
    return (
        <section className="z-dashboard__section" data-section={section}>
            <h2>
                <button type="button" className="z-dashboard__section-toggle" onClick={onToggle} aria-expanded={open} aria-controls={contentId}>
                    <span className="z-dashboard__icon"><Icon aria-hidden="true" /></span>
                    <span className="z-dashboard__section-title">{title}</span>
                    <span className="z-dashboard__count">{count}</span>
                    <ChevronDown className="z-dashboard__chevron" aria-hidden="true" />
                </button>
            </h2>
            <div id={contentId} hidden={!open}>{open && children}</div>
        </section>
    );
}

function revealDashboardTask(rowId: string) {
    const row = document.getElementById(rowId);
    row?.scrollIntoView?.({ block: 'nearest' });
    row?.querySelector<HTMLElement>('[data-task-view-toggle]')?.focus({ preventScroll: true });
}

export default function ZDashboard({ mode }: { mode: DashboardMode }) {
    const tasks = useTaskStore((state) => state.tasks);
    const projects = useTaskStore((state) => state.projects);
    const areas = useTaskStore((state) => state.areas);
    const projectSections = useTaskStore((state) => state.sections);
    const focusLimit = useTaskStore((state) => normalizeFocusTaskLimit(state.settings.gtd?.focusTaskLimit));
    const focusedCount = useTaskStore((state) => state.getFocusedCount());
    const areaVisibility = useAreaVisibility();
    const { t } = useLanguage();
    const dashboardId = useId();
    const [now, setNow] = useState(() => new Date());
    const [open, setOpen] = useState<Record<SectionKey, boolean>>({ focus: true, today: true, team: true, first: false });
    const [selectedIndex, setSelectedIndex] = useState(0);

    useEffect(() => {
        const refresh = () => setNow(new Date());
        const timer = window.setInterval(refresh, 30_000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);

    const dashboard = useMemo(() => derive(tasks, projects, areas, now, projectSections), [tasks, projects, areas, now, projectSections]);
    const visible = useMemo(() => {
        const areaMatches = (task: Task) => isTaskVisibleInArea(task, areaVisibility);
        return {
            focus: dashboard.focus.filter(areaMatches),
            today: dashboard.today.filter(areaMatches),
            team: dashboard.team.filter(areaMatches),
            first: dashboard.first.filter(areaMatches),
        };
    }, [dashboard, areaVisibility]);
    const personalActionIds = useMemo(() => new Set(dashboard.next.map((task) => task.id)), [dashboard.next]);
    const earlierRows = new Set([
        ...(open.focus ? visible.focus : []),
        ...(open.today ? visible.today : []),
    ].map((task) => task.id));
    const displayedTasks = mode === 'today'
        ? [
            ...(open.focus ? visible.focus : []),
            ...(open.today ? visible.today : []),
            ...(open.team ? visible.team : []),
            ...(open.first ? visible.first.filter((task) => !earlierRows.has(task.id)) : []),
        ]
        : visible[mode];
    useTaskListScope({
        getTasks: () => displayedTasks,
        getSelectedIndex: () => selectedIndex,
        setSelectedIndex,
        t,
    });

    const buildFocusToggle: BuildFocusToggle = (task) => {
        const isFocused = task.isFocusedToday === true;
        const isActionable = personalActionIds.has(task.id);
        const canToggle = isFocused || (isActionable && focusedCount < focusLimit);
        const label = isFocused ? '移出今日焦点' : '加入今日焦点';
        const title = canToggle ? label : isActionable ? `今日焦点已满（${focusLimit} 项）` : '当前可执行的个人行动可以加入今日焦点';
        return {
            isFocused,
            canToggle,
            title,
            ariaLabel: title,
            alwaysVisible: true,
            onToggle: () => {
                const state = useTaskStore.getState();
                const liveTask = state._tasksById.get(task.id);
                if (!liveTask || (!liveTask.isFocusedToday && !isActionable)) return;
                const action = state.getFocusStarAction(liveTask);
                const { showToast } = useUiStore.getState();
                if (!action.canToggle) {
                    showToast(getFocusStarBlockedText(t, action, focusLimit) ?? '暂时无法更改今日焦点', 'info');
                    return;
                }
                void state.updateTask(liveTask.id, action.patch).then((result) => {
                    if (!result.success) showToast(result.error || '未能更新今日焦点', 'error');
                });
            },
        };
    };

    const renderRows = (section: SectionKey) => {
        const rows = visible[section];
        if (!rows.length) return <p className="z-dashboard__empty">{sections[section].empty}</p>;
        return (
            <ul className="z-dashboard__rows">
                {rows.map((task) => {
                    const rowId = `${dashboardId}-${task.id}`;
                    if (mode === 'today' && section === 'first' && earlierRows.has(task.id)) {
                        const project = task.projectId ? areaVisibility.projectById.get(task.projectId) : undefined;
                        return (
                            <li key={task.id}>
                                <button type="button" className="z-dashboard__row-link" onClick={() => revealDashboardTask(rowId)}>
                                    <span>{task.title}</span>
                                    {project && <small>{project.title}</small>}
                                    <ArrowUpRight aria-hidden="true" />
                                </button>
                            </li>
                        );
                    }
                    return (
                        <li key={task.id} id={rowId}>
                            <StoreTaskItem
                                taskId={task.id}
                                buildFocusToggle={section === 'team' ? undefined : buildFocusToggle}
                                editorPresentation="modal"
                                enableDoubleClickEdit
                                showQuickDone
                                showProjectBadgeInMetadata
                                showProjectBadgeInActions={false}
                            />
                        </li>
                    );
                })}
            </ul>
        );
    };

    const PageIcon = mode === 'today' ? Sun : sections[mode].icon;
    const pageTitle = mode === 'today' ? '今日工作台' : sections[mode].title;

    return (
        <div className="z-dashboard" data-mode={mode} lang="zh-CN">
            <header className="z-dashboard__header">
                <span className="z-dashboard__icon z-dashboard__page-icon"><PageIcon aria-hidden="true" /></span>
                <h1>{pageTitle}</h1>
                {mode !== 'first' && <p className="z-dashboard__date">{dateFormatter.format(now)}</p>}
                {mode !== 'today' && <span className="z-dashboard__count">{visible[mode].length}</span>}
            </header>
            {mode === 'today' ? (
                <div className="z-dashboard__sections">
                    {(['focus', 'today', 'team', 'first'] as const).map((section) => (
                        <DashboardSection
                            key={section}
                            section={section}
                            open={open[section]}
                            count={section === 'focus' ? `${visible.focus.length} / ${focusLimit}` : visible[section].length}
                            onToggle={() => setOpen((current) => ({ ...current, [section]: !current[section] }))}
                        >
                            {open[section] ? renderRows(section) : null}
                        </DashboardSection>
                    ))}
                </div>
            ) : (
                <section className="z-dashboard__section z-dashboard__section--standalone" data-section={mode} aria-label={pageTitle}>
                    {renderRows(mode)}
                </section>
            )}
        </div>
    );
}
