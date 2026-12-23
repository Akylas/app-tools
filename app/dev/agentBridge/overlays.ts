import type { Journal } from './journal';
import type { ViewLike } from './tools/screen';

const CLOSE_LABEL = 'close the dialogs, popovers and sheets opened since';
// the whole restore waits at most this long for the overlays to unload
const CLOSE_TIMEOUT_MS = 300;

export interface OverlayOptions {
    journal: Journal;
    // how long bridge.restore waits, in all, for the overlays it closes to unload
    closeTimeoutMs?: number;
    // closes an overlay the bridge does not know how to close (a popover, a bottom sheet...): true when it did
    dismiss?: (view: ViewLike) => unknown;
    // the root view of the app: it, its content and the views of its content are not overlays. Dialogs are loaded
    // parentless, or (iOS) with the root view as parent
    appRoot?: () => ViewLike | null | undefined;
}

export interface OverlayTracker {
    roots(): ViewLike[];
    // resolves when the overlay unloads (at once when it is not open), or after timeoutMs
    untilClosed(view: ViewLike, timeoutMs: number): Promise<void>;
    stop(): void;
}

// what of the class of the views the tracker needs: the lifecycle of ViewBase
interface ViewClass {
    prototype: object;
}

function wrap(prototype: object, name: 'callLoaded' | 'callUnloaded', around: (view: ViewLike) => void) {
    const original = Reflect.get(prototype, name);
    if (typeof original !== 'function') {
        return () => {};
    }
    const own = Object.prototype.hasOwnProperty.call(prototype, name);
    Reflect.set(prototype, name, function wrapped(this: ViewLike, ...args: unknown[]) {
        around(this);
        return Reflect.apply(original, this, args);
    });
    return () => {
        if (own) {
            Reflect.set(prototype, name, original);
        } else {
            Reflect.deleteProperty(prototype, name);
        }
    };
}

// Dialogs, popovers and sheets are loaded as roots, outside the page: follow the views that load without a parent
export function trackOverlays({ journal, dismiss, appRoot = () => undefined, closeTimeoutMs = CLOSE_TIMEOUT_MS }: OverlayOptions, viewClass: ViewClass): OverlayTracker {
    const opened = new Set<ViewLike>();
    const unloadWaiters = new Map<ViewLike, Set<() => void>>();
    // a view that unloaded without telling us (a dialog torn down by the platform) is closed too
    const isOpen = (view: ViewLike) => opened.has(view) && view.isLoaded !== false;

    // resolves when the view unloads (the event), at once when it is not open, or after timeoutMs
    function untilClosed(view: ViewLike, timeoutMs: number) {
        if (!isOpen(view) || timeoutMs <= 0) {
            return Promise.resolve();
        }
        return new Promise<void>((resolve) => {
            const waiters = unloadWaiters.get(view) ?? new Set<() => void>();
            unloadWaiters.set(view, waiters);
            const done = () => {
                clearTimeout(timer);
                waiters.delete(done);
                resolve();
            };
            const timer = setTimeout(done, timeoutMs);
            waiters.add(done);
        });
    }

    async function dismissView(view: ViewLike) {
        const handled = await dismiss?.(view);
        if (!handled) {
            if (typeof view.closeModal === 'function') {
                view.closeModal();
            } else if (typeof view.bindingContext?.closeCallback === 'function') {
                view.bindingContext.closeCallback();
            }
        }
    }

    // last opened first, then one wait for all of them, within one budget
    async function closeAll() {
        const views = [...opened].reverse().filter(isOpen);
        const deadline = Date.now() + closeTimeoutMs;
        for (const view of views) {
            await dismissView(view);
        }
        await Promise.all(views.map((view) => untilClosed(view, deadline - Date.now())));
    }

    const restoreLoaded = wrap(viewClass.prototype, 'callLoaded', (view) => {
        const root = appRoot();
        const loadedAsRoot = !view.parent || (!!root && view.parent === root);
        if (!loadedAsRoot || view === root || (root && view === root.content)) {
            return;
        }
        opened.add(view);
        if (!journal.pending().includes(CLOSE_LABEL)) {
            journal.record(CLOSE_LABEL, closeAll);
        }
    });
    const restoreUnloaded = wrap(viewClass.prototype, 'callUnloaded', (view) => {
        opened.delete(view);
        unloadWaiters.get(view)?.forEach((done) => done());
    });
    return {
        untilClosed,
        roots: () => [...opened].filter((view) => view.isLoaded !== false),
        stop() {
            restoreLoaded();
            restoreUnloaded();
            opened.clear();
        }
    };
}
