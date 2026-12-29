import { describe, expect, it } from 'vitest';

import { createDemoData, readDemoWorkspace } from './demo';

describe('demo workspace', () => {
    it('opens only for the demo address and takes the theme from it', () => {
        expect(readDemoWorkspace('')).toBeNull();
        expect(readDemoWorkspace('?view=agenda')).toBeNull();
        expect(readDemoWorkspace('?demo')?.settings.theme).toBeUndefined();
        expect(readDemoWorkspace('?demo=dark&view=agenda')?.settings.theme).toBe('dark');
    });

    it('covers every priority and keeps its references valid', () => {
        const { tasks, projects, areas } = createDemoData(new Date(2026, 11, 31, 12));
        const projectIds = new Set(projects.map((project) => project.id));
        const areaIds = new Set(areas.map((area) => area.id));

        expect(new Set(tasks.map((task) => task.id)).size).toBe(tasks.length);
        expect(new Set(tasks.map((task) => task.priority))).toEqual(new Set(['urgent', 'high', 'medium', 'low', undefined]));
        for (const task of tasks) {
            if (task.projectId) expect(projectIds).toContain(task.projectId);
            if (task.areaId) expect(areaIds).toContain(task.areaId);
        }
        expect(tasks.find((task) => task.id === 'demo-upcoming')?.startTime).toBe('2027-01-03');
    });
});
