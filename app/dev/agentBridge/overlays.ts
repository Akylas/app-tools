import type { Journal } from './journal';
import type { ViewLike } from './tools/screen';

const CLOSE_LABEL = 'close the dialogs, popovers and sheets opened since';
const CLOSE_WAIT_MS = 1000;
const POLL_MS = 50;

export interface OverlayOptions {
    journal: Journal;
    // closes an overlay the bridge does not know how to close (a popover, a bottom sheet...): true when it did
    dismiss?: (view: ViewLike) => unknown;
    // the root view of the app: it, its content and the views of its content are not overlays. Dialogs are loaded
    // parentless, or (iOS) with the root view as parent
    appRoot?: () => ViewLike | null | undefined;
}

export interface OverlayTracker {
    roots(): ViewLike[];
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

function sleep(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

// Dialogs, popovers and sheets are loaded as roots, outside the page: follow the views that load without a parent
export function trackOverlays({ journal, dismiss, appRoot = () => undefined }: OverlayOptions, viewClass: ViewClass): OverlayTracker {
    const opened = new Set<ViewLike>();
    // a view that unloaded without telling us (a dialog torn down by the platform) is closed too
    const isOpen = (view: ViewLike) => opened.has(view) && view.isLoaded !== false;

    async function close(view: ViewLike) {
        const handled = await dismiss?.(view);
        if (!handled) {
            if (typeof view.closeModal === 'function') {
                view.closeModal();
            } else if (typeof view.bindingContext?.closeCallback === 'function') {
                view.bindingContext.closeCallback();
            }
        }
        for (let waited = 0; isOpen(view) && waited < CLOSE_WAIT_MS; waited += POLL_MS) {
            await sleep(POLL_MS);
        }
    }

    async function closeAll() {
        for (const view of [...opened].reverse()) {
            if (isOpen(view)) {
                await close(view);
            }
        }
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
    });
    return {
        roots: () => [...opened].filter((view) => view.isLoaded !== false),
        stop() {
            restoreLoaded();
            restoreUnloaded();
            opened.clear();
        }
    };
}
