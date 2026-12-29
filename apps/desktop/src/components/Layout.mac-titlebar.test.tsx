import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { useTaskStore } from '@mindwtr/core';

import { LanguageProvider } from '../contexts/language-context';
import { KeybindingProvider } from '../contexts/keybinding-context';
import { useUiStore } from '../store/ui-store';
import { Layout } from './Layout';

const nativeWindow = vi.hoisted(() => ({
    fullscreen: false,
    listeners: new Set<() => void>(),
}));
const sandbox = vi.hoisted(() => ({ active: false }));

vi.mock('@mindwtr/core', async (importOriginal) => ({
    ...await importOriginal<typeof import('@mindwtr/core')>(),
    isSandboxMode: () => sandbox.active,
}));

vi.mock('@tauri-apps/api/window', () => ({
    getCurrentWindow: () => ({
        isFullscreen: async () => nativeWindow.fullscreen,
        onResized: async (listener: () => void) => {
            nativeWindow.listeners.add(listener);
            return () => nativeWindow.listeners.delete(listener);
        },
    }),
}));

const initialTaskState = useTaskStore.getState();
const initialUiState = useUiStore.getState();
const MAC_USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';

const useMac = () => {
    vi.stubGlobal('__TAURI_INTERNALS__', { invoke: async () => null });
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(MAC_USER_AGENT);
};

const setSettings = (settings: Record<string, unknown>) => act(() => {
    useTaskStore.setState((state) => ({ settings: { ...state.settings, ...settings } }));
});

const setFullscreen = async (fullscreen: boolean) => {
    nativeWindow.fullscreen = fullscreen;
    await act(async () => {
        for (const listener of nativeWindow.listeners) listener();
    });
};

const renderLayout = async () => {
    const view = render(
        <LanguageProvider>
            <KeybindingProvider currentView="inbox" onNavigate={vi.fn()}>
                <Layout currentView="inbox" onViewChange={vi.fn()}><div>Main content</div></Layout>
            </KeybindingProvider>
        </LanguageProvider>
    );
    const find = (selector: string) => view.container.querySelector<HTMLElement>(selector);
    return {
        ...view,
        sidebar: () => find('aside'),
        sidebarHeader: () => find('aside > div:first-child'),
        strip: () => find('[data-titlebar-strip]'),
        content: () => find('[data-main-content] > div'),
    };
};

beforeEach(() => {
    nativeWindow.fullscreen = false;
    sandbox.active = false;
});

afterEach(() => {
    cleanup();
    act(() => {
        useTaskStore.setState(initialTaskState, true);
        useUiStore.setState(initialUiState, true);
    });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    expect(nativeWindow.listeners.size).toBe(0);
});

describe('Layout with the window buttons in the sidebar', () => {
    it('leaves the header alone outside the macOS app', async () => {
        const view = await renderLayout();

        expect(view.sidebar()).not.toHaveAttribute('data-z-titlebar');
        expect(view.sidebar()?.querySelector('h1')).toHaveTextContent('Mindwtr Z');
        expect(view.container.querySelector('[data-tauri-drag-region]')).toBeNull();
        expect(view.content()).toHaveClass('pt-4', 'lg:pt-6');
    });

    it('replaces the logo row with a draggable row that holds the buttons', async () => {
        useMac();
        const view = await renderLayout();

        expect(view.sidebar()).toHaveAttribute('data-z-titlebar');
        expect(view.sidebar()?.querySelector('h1, img')).toBeNull();
        expect(view.sidebarHeader()).toHaveClass('h-[52px]');
        expect(view.sidebarHeader()).toHaveAttribute('data-tauri-drag-region');
        expect(view.getByRole('button', { name: 'Toggle sidebar' }).closest('aside > div')).toBe(view.sidebarHeader());
        expect(view.strip()).toHaveClass('h-7');
        expect(view.content()).toHaveClass('pt-0');
        expect(view.content()).not.toHaveClass('pt-4');
        await waitFor(() => expect(nativeWindow.listeners.size).toBe(1));
    });

    it('widens the collapsed sidebar and keeps its icons below the buttons', async () => {
        useMac();
        setSettings({ sidebarCollapsed: true });
        const view = await renderLayout();

        expect(view.sidebar()).toHaveClass('w-[86px]');
        expect(view.sidebar()).not.toHaveClass('w-16');
        expect(view.sidebarHeader()?.firstElementChild).toHaveClass('h-[52px]');
        await waitFor(() => expect(nativeWindow.listeners.size).toBe(1));
    });

    it('clears a taller row for the buttons in focus mode', async () => {
        useMac();
        act(() => useUiStore.setState({ isFocusMode: true }));
        const view = await renderLayout();

        expect(view.sidebar()).toBeNull();
        expect(view.strip()).toHaveClass('h-[52px]');
        await waitFor(() => expect(nativeWindow.listeners.size).toBe(1));
    });

    it('gives the space back in full screen and takes it again afterwards', async () => {
        useMac();
        setSettings({ sidebarCollapsed: true });
        const view = await renderLayout();
        await waitFor(() => expect(nativeWindow.listeners.size).toBe(1));

        await setFullscreen(true);
        expect(view.sidebar()).toHaveClass('w-16');
        expect(view.strip()).toBeNull();
        expect(view.content()).toHaveClass('pt-4');

        await setFullscreen(false);
        expect(view.sidebar()).toHaveClass('w-[86px]');
        expect(view.strip()).not.toBeNull();
    });

    it('keeps a place to drag the window when the buttons are turned off', async () => {
        useMac();
        setSettings({ sidebarCollapsed: true, window: { decorations: false } });
        const view = await renderLayout();

        expect(view.sidebar()).toHaveClass('w-16');
        expect(view.sidebarHeader()).toHaveClass('pt-2');
        expect(view.strip()).toHaveClass('h-7');
        await waitFor(() => expect(nativeWindow.listeners.size).toBe(1));
    });

    it('moves the buttons into the sandbox banner', async () => {
        useMac();
        sandbox.active = true;
        setSettings({ sidebarCollapsed: true });
        const view = await renderLayout();
        const banner = view.container.querySelector('[data-sandbox-banner]');

        expect(banner).toHaveClass('h-[52px]', 'pl-[86px]');
        expect(banner).toHaveAttribute('data-tauri-drag-region');
        expect(view.container.firstElementChild).toHaveClass('pt-[52px]');
        expect(view.sidebar()).toHaveClass('w-16');
        expect(view.strip()).toBeNull();
        await waitFor(() => expect(nativeWindow.listeners.size).toBe(1));
    });
});
