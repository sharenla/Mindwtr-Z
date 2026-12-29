import { Component, type RefObject } from 'react';

type Props = {
    root: RefObject<HTMLDivElement | null>;
    taskId: string;
    expanded: boolean;
    disabled: boolean;
};

// Capture the old height before React swaps the summary and detail DOM.
// Only the two rows changing state need measurement, even in a long list.
export class TaskPreviewMotion extends Component<Props, unknown, number | null> {
    private motion?: Animation;

    getSnapshotBeforeUpdate(previous: Props) {
        const { root, disabled, expanded, taskId } = this.props;
        if (disabled || previous.disabled || previous.taskId !== taskId || previous.expanded === expanded) return null;
        const row = root.current;
        if (!row?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
        return row.getBoundingClientRect().height;
    }

    componentDidUpdate(previous: Props, _state: unknown, from: number | null) {
        const { root, disabled, expanded, taskId } = this.props;
        if (disabled || previous.taskId !== taskId || previous.expanded !== expanded) this.motion?.cancel();
        const row = root.current;
        if (!row || !from) return;
        const to = row.getBoundingClientRect().height;
        if (to === from) return;
        this.motion = row.animate([
            { height: from + 'px', overflow: 'hidden' },
            { height: to + 'px', overflow: 'hidden' },
        ], { duration: 220, easing: 'cubic-bezier(0.2, 0, 0.2, 1)' });
    }

    componentWillUnmount() {
        this.motion?.cancel();
    }

    render() {
        return null;
    }
}
