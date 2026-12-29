import { getProjectAccentColor, type Area } from '@mindwtr/core';
import type { CSSProperties, ReactNode } from 'react';
import { safeFormatDate, type Project, tFallback } from '@mindwtr/core';
import { ChevronDown, Folder, Plus, type LucideIcon } from 'lucide-react';

import '../../../z-dashboard.css';
import './agenda-z.css';

// Each value names a theme color token, without the leading dashes.
type SectionAccent = 'muted-foreground' | 'status-reference' | 'status-someday' | 'warning';

type AgendaCollapsibleSectionProps = {
    children: ReactNode;
    accent: SectionAccent;
    controlsId: string;
    count: number;
    expanded: boolean;
    icon: LucideIcon;
    onToggle: () => void;
    title: string;
};

/** Screen readers hear "Today (3)". On screen the badge shows only the number. */
export function SectionCount({ children }: { children: ReactNode }) {
    return (
        <span className="z-dashboard__count">
            <span className="sr-only">(</span>{children}<span className="sr-only">)</span>
        </span>
    );
}

export function AgendaCollapsibleSection({
    children,
    accent,
    controlsId,
    count,
    expanded,
    icon: Icon,
    onToggle,
    title,
}: AgendaCollapsibleSectionProps) {
    return (
        <section className="z-dashboard__section" style={{ '--z-dashboard-accent': `var(--${accent})` } as CSSProperties}>
            <h3>
                <button
                    type="button"
                    onClick={onToggle}
                    aria-expanded={expanded}
                    aria-controls={controlsId}
                    data-fold-toggle={controlsId}
                    className="z-dashboard__section-toggle"
                >
                    <span className="z-dashboard__icon"><Icon aria-hidden="true" /></span>
                    <span className="z-dashboard__section-title">{title}</span>
                    <SectionCount>{count}</SectionCount>
                    <ChevronDown className="z-dashboard__chevron" aria-hidden="true" />
                </button>
            </h3>
            {expanded ? <div id={controlsId} data-fold-member={controlsId}>{children}</div> : null}
        </section>
    );
}

type AgendaDaySectionProps = {
    addLabel: string;
    children?: ReactNode;
    count: number;
    emptyText: string;
    icon: LucideIcon;
    onAdd: () => void;
    title: string;
};

/** The card for a day chosen in the forecast strip. Today's tasks stay in their own sections below it. */
export function AgendaDaySection({ addLabel, children, count, emptyText, icon: Icon, onAdd, title }: AgendaDaySectionProps) {
    return (
        <section className="z-dashboard__section z-agenda__day-section" data-testid="forecast-day-section">
            <h3 className="z-agenda__day-heading">
                <span className="z-dashboard__icon"><Icon aria-hidden="true" /></span>
                <span className="z-dashboard__section-title">{title}</span>
                <SectionCount>{count}</SectionCount>
            </h3>
            <button type="button" onClick={onAdd} className="z-agenda__day-add">
                <Plus aria-hidden="true" />
                {addLabel}
            </button>
            {count > 0 || children ? children : <p className="z-dashboard__empty">{emptyText}</p>}
        </section>
    );
}

type AgendaProjectSectionProps = {
    accent: SectionAccent;
    controlsId: string;
    expanded: boolean;
    icon: LucideIcon;
    onToggle: () => void;
    onProjectPress: (projectId: string) => void;
    projects: Project[];
    areaById?: Map<string, Area>;
    t: (key: string) => string;
    theme?: string;
    title: string;
};

export function AgendaProjectSection({
    accent,
    controlsId,
    expanded,
    icon: Icon,
    onToggle,
    onProjectPress,
    projects,
    areaById = new Map(),
    t,
    theme,
    title,
}: AgendaProjectSectionProps) {
    if (projects.length === 0) return null;

    return (
        <AgendaCollapsibleSection
            accent={accent}
            controlsId={controlsId}
            count={projects.length}
            expanded={expanded}
            icon={Icon}
            onToggle={onToggle}
            title={title}
        >
            <div className="z-dashboard__rows">
                {projects.map((project) => (
                    <div key={project.id}>
                        <button
                            type="button"
                            aria-label={`${tFallback(t, 'common.open', 'Open')} ${project.title}`}
                            onClick={() => onProjectPress(project.id)}
                            className="z-agenda__project-row"
                        >
                            <Folder aria-hidden="true" style={{ color: getProjectAccentColor(project, areaById, theme) }} />
                            <span className="z-agenda__project-title">{project.title}</span>
                            <span>{t(`status.${project.status}`)}</span>
                            {project.reviewAt && <span>{safeFormatDate(project.reviewAt, 'P')}</span>}
                        </button>
                    </div>
                ))}
            </div>
        </AgendaCollapsibleSection>
    );
}
