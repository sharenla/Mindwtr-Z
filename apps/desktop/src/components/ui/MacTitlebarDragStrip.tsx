import { isMacRuntime, isTauriRuntime } from '../../lib/runtime';

/** The macOS window has no title bar, so a screen that covers the whole page needs its own place to drag it. */
export function MacTitlebarDragStrip({ className }: { className: string }) {
    if (!isTauriRuntime() || !isMacRuntime()) return null;
    return <div className={className} data-tauri-drag-region aria-hidden="true" />;
}
