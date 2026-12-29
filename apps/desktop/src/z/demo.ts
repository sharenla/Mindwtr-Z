import type { AppData, AppTheme, Task } from '@mindwtr/core';

import { DEMO_URL_PARAM } from '../lib/sandbox-session';
import { seed } from './seed';

const localDateTime = (now: Date, dayOffset: number, time = ''): string => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
    const pad = (value: number) => String(value).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return time ? `${day}T${time}` : day;
};

/** Fictional studio data that covers every task row state worth reviewing. */
export function createDemoData(now: Date = new Date(), theme?: string): AppData {
    const base = seed(now);
    const day = (offset: number, time?: string) => localDateTime(now, offset, time);
    const createdAt = day(-3, '09:00:00.000');
    const task = (id: string, title: string, options: Partial<Task> = {}): Task => ({
        id: `demo-${id}`,
        title,
        status: 'next',
        tags: [],
        contexts: [],
        createdAt,
        updatedAt: createdAt,
        ...options,
    });

    const notes: Record<string, Partial<Task>> = {
        'task-lantern-moodboard': { description: '确认本周的配色方案，先出 **三个方向**，再和客户对一次。' },
        'task-send-proof': { description: '附上打样照片和色号说明。' },
    };

    return {
        areas: base.areas,
        projects: base.projects.map((project) => (
            project.id === 'proj-portfolio' ? { ...project, reviewAt: day(-1) } : project
        )),
        sections: [],
        tasks: [
            ...base.tasks.map((item) => ({ ...item, ...notes[item.id] })),
            task('checklist', '整理开放日物料清单', {
                projectId: 'proj-open-day',
                areaId: 'area-studio',
                dueDate: day(0),
                priority: 'low',
                timeEstimate: '30min',
                checklist: [
                    { id: 'demo-check-1', title: '签到表', isCompleted: true },
                    { id: 'demo-check-2', title: '指示牌', isCompleted: true },
                    { id: 'demo-check-3', title: '伴手礼', isCompleted: false },
                    { id: 'demo-check-4', title: '投影设备', isCompleted: false },
                ],
            }),
            task('long-title', '把三家供应商的报价、交期和付款条件整理成一张对比表，并标出可以继续谈判的部分，方便周会上直接讨论', {
                areaId: 'area-studio',
                dueDate: day(0),
                priority: 'medium',
                tags: ['#采购', '#周会'],
            }),
            task('no-priority', '回复场地方的确认邮件', { dueDate: day(0) }),
            task('later-today', '和客户通电话，确认终稿', {
                projectId: 'proj-lantern',
                areaId: 'area-brand',
                startTime: day(0, '23:30'),
                priority: 'high',
                timeEstimate: '30min',
            }),
            task('weekly', '更新工作室周报', {
                areaId: 'area-studio',
                dueDate: day(1),
                recurrence: 'weekly',
                priority: 'medium',
            }),
            task('review', '跟进字体授权的回复', {
                areaId: 'area-brand',
                status: 'waiting',
                assignedTo: '林澄',
                reviewAt: day(0),
            }),
            task('upcoming', '准备森屿植物的季度复盘', {
                projectId: 'proj-plant',
                areaId: 'area-digital',
                startTime: day(3),
                priority: 'medium',
            }),
            task('press-check', '到印厂确认开机时间', {
                projectId: 'proj-lantern',
                areaId: 'area-brand',
                startTime: day(2, '10:00'),
                priority: 'high',
                timeEstimate: '1hr',
            }),
            task('caption-final', '提交展签终稿给施工方', {
                projectId: 'proj-museum',
                areaId: 'area-brand',
                dueDate: day(2),
                priority: 'urgent',
            }),
            task('venue-walk', '去开放日场地走一遍动线', {
                projectId: 'proj-open-day',
                areaId: 'area-studio',
                startTime: day(7),
                priority: 'medium',
            }),
            task('font-license', '重新评估字体采购方案', {
                areaId: 'area-brand',
                status: 'someday',
                reviewAt: day(4),
            }),
            task('done-logo', '定稿品牌标志', {
                projectId: 'proj-lantern',
                areaId: 'area-brand',
                status: 'done',
                priority: 'high',
                completedAt: day(-1, '16:20:00.000'),
            }),
            task('done-survey', '整理用户访谈记录', {
                projectId: 'proj-plant',
                areaId: 'area-digital',
                status: 'done',
                completedAt: day(-2, '11:05:00.000'),
            }),
            task('inbox-idea', '记下展览入口的灯光想法', { status: 'inbox' }),
        ],
        settings: {
            language: 'zh',
            ...(theme ? { theme: theme as AppTheme } : {}),
        },
    };
}

/** `?demo` opens the mock workspace. `?demo=dark` also picks a theme. */
export function readDemoWorkspace(search: string = window.location.search): AppData | null {
    const theme = new URLSearchParams(search).get(DEMO_URL_PARAM);
    return theme === null ? null : createDemoData(new Date(), theme);
}
