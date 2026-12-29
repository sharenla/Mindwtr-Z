import { useEffect, useState } from 'react';
import { useTaskStore } from '@mindwtr/core';
import { logError } from './app-log';
import { isMacRuntime, isTauriRuntime } from './runtime';

/** The macOS app has no title bar of its own: the page reaches the top edge and the window buttons float over it. */
export type MacTitlebar = {
    /** The page draws the title bar area. False on the web, Windows and Linux. */
    integrated: boolean;
    /** The window can be moved, so the page must offer a place to drag it. False in full screen. */
    draggable: boolean;
    /** The close, minimize and zoom buttons cover part of the page. */
    buttons: boolean;
};

export function useMacTitlebar(): MacTitlebar {
    const integrated = isTauriRuntime() && isMacRuntime();
    const decorations = useTaskStore((state) => state.settings?.window?.decorations);
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        if (!integrated) return;
        let disposed = false;
        let unlisten: (() => void) | undefined;
        const reportFailure = (error: unknown) => void logError(error, { scope: 'window', step: 'macTitlebarFullscreen' });

        import('@tauri-apps/api/window')
            .then(async ({ getCurrentWindow }) => {
                const current = getCurrentWindow();
                const refresh = async () => {
                    const next = await current.isFullscreen();
                    if (!disposed) setIsFullscreen(next);
                };
                // Entering and leaving full screen both end with a resize event.
                const stop = await current.onResized(() => void refresh().catch(reportFailure));
                if (disposed) {
                    stop();
                    return;
                }
                unlisten = stop;
                await refresh();
            })
            .catch(reportFailure);

        return () => {
            disposed = true;
            unlisten?.();
        };
    }, [integrated]);

    const draggable = integrated && !isFullscreen;
    return { integrated, draggable, buttons: draggable && decorations !== false };
}
