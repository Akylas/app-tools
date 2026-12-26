import { type IconFonts, createIconNamer } from '../icons';
import type { Journal } from '../journal';
import type { ToolEntry } from '../registry';

export interface ViewLike {
    id?: string;
    text?: unknown;
    visibility?: string;
    isEnabled?: boolean;
    checked?: unknown;
    value?: unknown;
    selectedIndex?: unknown;
    parent?: ViewLike | null;
    typeName?: string;
    eachChild(callback: (child: ViewLike) => boolean | void): void;
    hasListeners?(eventName: string): boolean;
    // a gesture (tap, longPress) of a view that does not declare it as an event is not a listener: it is an observer
    getGestureObservers?(type: number): { callback?: (event: object) => void; context?: unknown }[] | undefined;
    getLocationOnScreen?(): { x: number; y: number } | undefined;
    getActualSize?(): { width: number; height: number };
    notify(data: object): void;
    [key: string]: any;
}

export interface ScreenHost {
    // back to front: the page first, then the modals and sheets above it
    roots(): ViewLike[];
    longPressType: number;
    // a real touch at the centre of the view held for holdMs, where the platform lets us: false when it does not
    touch?(view: ViewLike, holdMs: number): Promise<boolean>;
    // resolves once the screen takes touches again: a page transition ignores them. startWindowMs: after a press, how long
    // to wait for a transition that has not started yet. Says whether a navigation was seen
    settle?(startWindowMs?: number): Promise<boolean | void>;
}

export interface ScreenOptions {
    host?: ScreenHost | (() => Promise<ScreenHost>);
    // views the page and modals do not reach, such as the content of a native alert: after them in the snapshot
    extraRoots?: () => ViewLike[];
    // the icon fonts of the app (font family -> glyph -> name): the glyphs of a text show as [name]
    iconFonts?: IconFonts | (() => IconFonts);
    // resolves when an overlay (a dialog, a popover) closes, or after timeoutMs: a press inside one usually closes it
    overlayClosed?: (overlay: ViewLike, timeoutMs: number) => Promise<void>;
    journal?: Journal;
}

export interface SnapshotOptions {
    // list every view, not only the ones with an id, a text, a listener or a value
    all?: boolean;
    maxDepth?: number;
}

export interface ScrollOptions {
    direction?: 'up' | 'down' | 'left' | 'right';
    // fraction of the viewport, 0.8 by default
    amount?: number;
    to?: 'top' | 'bottom';
    index?: number;
}

interface WaitOptions {
    timeoutMs?: number;
    gone?: boolean;
}

const MAX_TEXT = 60;
const POLL_MS = 100;
const DEFAULT_SCROLL_AMOUNT = 0.8;
const LONG_PRESS_BEGAN = 1;
// GestureTypes of @nativescript/core
const GESTURE_TYPES: Record<string, number> = { tap: 1, longPress: 64 };

const SETTLE_TIMEOUT_MS = 3000;
// how long a press may take to start a navigation before we call the screen settled
const PRESS_START_WINDOW_MS = 60;
// the longest we wait for the overlay a press was made in to close
const AFTER_OVERLAY_PRESS_MS = 450;
const SETTLE_POLL_MS = 16;
// the throttle of `navigate` in tools/app/utils/svelte/ui.ts
const NAVIGATION_THROTTLE_MS = 500;
const TAP_HOLD_MS = 40;
const LONG_PRESS_HOLD_MS = 700;

// Android: the down and up events go through the window of the view, so its own hit testing and gesture detectors see them
async function dispatchAndroidTouch(view: ViewLike, holdMs: number) {
    const native = view.nativeViewProtected;
    if (!native || typeof native.getLocationInWindow !== 'function') {
        return false;
    }
    const location = Array.create('int', 2);
    native.getLocationInWindow(location);
    const x = location[0] + native.getWidth() / 2;
    const y = location[1] + native.getHeight() / 2;
    const root = native.getRootView();
    const downTime = android.os.SystemClock.uptimeMillis();
    const down = android.view.MotionEvent.obtain(downTime, downTime, android.view.MotionEvent.ACTION_DOWN, x, y, 0);
    root.dispatchTouchEvent(down);
    await sleep(holdMs);
    const up = android.view.MotionEvent.obtain(downTime, android.os.SystemClock.uptimeMillis(), android.view.MotionEvent.ACTION_UP, x, y, 0);
    root.dispatchTouchEvent(up);
    down.recycle();
    up.recycle();
    return true;
}

async function nativeScriptHost(): Promise<ScreenHost> {
    const { Application, Device, Frame, GestureTypes } = await import('@nativescript/core');
    return {
        roots() {
            const page = Frame.topmost()?.currentPage;
            const modals = Application.getRootView()?._getRootModalViews?.() ?? [];
            return [...(page ? [page] : []), ...modals];
        },
        longPressType: GestureTypes.longPress,
        async settle(startWindowMs = 0) {
            // the frame has an executing context for as long as it navigates: give a press a moment to start one, then wait for its end
            const navigating = () => !!Reflect.get(Frame.topmost() ?? {}, '_executingContext');
            for (let waited = 0; !navigating() && waited < startWindowMs; waited += SETTLE_POLL_MS) {
                await sleep(SETTLE_POLL_MS);
            }
            let navigated = false;
            for (let waited = 0; navigating() && waited < SETTLE_TIMEOUT_MS; waited += SETTLE_POLL_MS) {
                navigated = true;
                await sleep(SETTLE_POLL_MS);
            }
            return navigated;
        },
        touch: async (view, holdMs) => (Device.os === 'Android' ? dispatchAndroidTouch(view, holdMs) : false)
    };
}

function typeNameOf(view: ViewLike) {
    return view.typeName ?? view.constructor?.name ?? 'View';
}

function isVisible(view: ViewLike) {
    return view.visibility !== 'collapse' && view.visibility !== 'hidden';
}

function stripHtml(html: string) {
    return html
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ');
}

// a span without text must not read "null"
function formattedTextOf(formattedText: any) {
    if (!formattedText) {
        return '';
    }
    if (formattedText.spans?.forEach) {
        const parts: string[] = [];
        formattedText.spans.forEach((span: { text?: unknown }) => typeof span?.text === 'string' && parts.push(span.text));
        return parts.join('');
    }
    const text = String(formattedText);
    return text === '[object Object]' ? '' : text;
}

function collectShapeText(shape: any, owner: ViewLike, parts: string[]) {
    if (shape?.spans?.forEach) {
        shape.spans.forEach((child: unknown) => collectShapeText(child, owner, parts));
        return;
    }
    let value: unknown;
    try {
        value = typeof shape?.getText === 'function' ? shape.getText(owner) : shape?.text;
    } catch {
        // a span that cannot resolve its text yet
    }
    if (typeof value === 'string' && value.trim()) {
        parts.push(value);
    } else if (typeof value === 'number') {
        parts.push(String(value));
    }
}

// the text of the spans and groups of a CanvasLabel (or any canvas with text shapes). Text drawn in onDraw is not there to read
function shapesText(view: ViewLike) {
    const parts: string[] = [];
    view.shapes?.forEach?.((shape: unknown) => collectShapeText(shape, view, parts));
    return parts.join(' ');
}

// a label can hold its text as a formatted text or as html: the plain `text` is then blank
function textOf(view: ViewLike) {
    if (typeof view.accessibilityLabel === 'string' && view.accessibilityLabel.trim()) {
        return view.accessibilityLabel;
    }
    if (typeof view.text === 'string' && view.text.trim()) {
        return view.text;
    }
    const formatted = formattedTextOf(view.formattedText);
    if (formatted.trim()) {
        return formatted;
    }
    if (typeof view.html === 'string' && view.html.trim()) {
        return stripHtml(view.html);
    }
    const shapes = shapesText(view);
    if (shapes) {
        return shapes;
    }
    return typeof view.text === 'string' ? view.text : '';
}

function shorten(text: string) {
    const oneLine = text.replace(/\s+/g, ' ');
    return oneLine.length > MAX_TEXT ? `${oneLine.slice(0, MAX_TEXT - 1)}…` : oneLine;
}

function rectOf(view: ViewLike) {
    try {
        const location = view.getLocationOnScreen?.();
        const size = view.getActualSize?.();
        if (location && size) {
            return `[${[location.x, location.y, size.width, size.height].map(Math.round).join(',')}]`;
        }
    } catch {
        // a view that is not laid out yet has no rect
    }
    return '';
}

interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

function geometryOf(view: ViewLike): Rect | undefined {
    try {
        const location = view.getLocationOnScreen?.();
        const size = view.getActualSize?.();
        return location && size ? { x: location.x, y: location.y, width: size.width, height: size.height } : undefined;
    } catch {
        return undefined;
    }
}

function containsPoint(rect: Rect, x: number, y: number) {
    return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

function isWithin(inner: ViewLike, outer: ViewLike) {
    for (let current: ViewLike | null | undefined = inner; current; current = current.parent) {
        if (current === outer) {
            return true;
        }
    }
    return false;
}

function rootOf(view: ViewLike) {
    let current = view;
    while (current.parent) {
        current = current.parent;
    }
    return current;
}

// the view drawn on top at the point: later children are above earlier ones
function deepestAt(view: ViewLike, x: number, y: number): ViewLike | undefined {
    const rect = geometryOf(view);
    if (!isVisible(view) || !rect || !containsPoint(rect, x, y)) {
        return undefined;
    }
    const children: ViewLike[] = [];
    view.eachChild((child) => {
        children.push(child);
    });
    for (let index = children.length - 1; index >= 0; index--) {
        const hit = deepestAt(children[index], x, y);
        if (hit) {
            return hit;
        }
    }
    return view;
}

// what would take a touch at the centre of the view instead of it: a view of another root above it (a dialog, a popover),
// or a view of its own root that listens to touches and is not part of it
function coveringView(target: ViewLike, rootsBackToFront: ViewLike[]) {
    const rect = geometryOf(target);
    if (!rect) {
        return undefined;
    }
    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height / 2;
    const targetRoot = rootsBackToFront.find((root) => isWithin(target, root)) ?? rootOf(target);
    for (let index = rootsBackToFront.length - 1; index >= 0; index--) {
        const root = rootsBackToFront[index];
        const hit = deepestAt(root, x, y);
        if (!hit) {
            continue;
        }
        if (root !== targetRoot) {
            return hit;
        }
        if (isWithin(hit, target) || isWithin(target, hit)) {
            return undefined;
        }
        return listensTo(hit, 'tap') || listensTo(hit, 'longPress') || hit.hasListeners?.('touch') ? hit : undefined;
    }
    return undefined;
}

function isScrollable(view: ViewLike) {
    return ['scrollToVerticalOffset', 'scrollToHorizontalOffset', 'scrollToIndex'].some((method) => typeof view[method] === 'function');
}

function observersOf(view: ViewLike, eventName: string) {
    return view.getGestureObservers?.(GESTURE_TYPES[eventName]) ?? [];
}

function listensTo(view: ViewLike, eventName: string) {
    return !!view.hasListeners?.(eventName) || observersOf(view, eventName).length > 0;
}

function hasState(view: ViewLike) {
    return typeof view.checked === 'boolean' || typeof view.value === 'number' || typeof view.selectedIndex === 'number';
}

function isInteresting(view: ViewLike) {
    return !!view.id || !!textOf(view) || hasState(view) || isScrollable(view) || listensTo(view, 'tap') || listensTo(view, 'longPress');
}

function flagsOf(view: ViewLike) {
    const flags: string[] = [];
    if (view.isEnabled === false) {
        flags.push('disabled');
    }
    ['tap', 'longPress'].forEach((eventName) => listensTo(view, eventName) && flags.push(eventName));
    if (typeof view.checked === 'boolean') {
        flags.push(`checked=${view.checked}`);
    }
    if (typeof view.value === 'number') {
        flags.push(`value=${view.value}`);
    }
    if (typeof view.selectedIndex === 'number') {
        flags.push(`index=${view.selectedIndex}`);
    }
    return flags;
}

function toNumber(value: unknown) {
    const result = Number(value);
    if (Number.isNaN(result)) {
        throw new Error(`'${String(value)}' is not a number`);
    }
    return result;
}

function toBoolean(value: unknown) {
    return typeof value === 'string' ? ['true', 'on', '1', 'yes'].includes(value.toLowerCase()) : !!value;
}

function sleep(ms: number) {
    return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export function screenTools(options: ScreenOptions = {}): Record<string, ToolEntry> {
    const { journal } = options;
    const nameIcons = createIconNamer(options.iconFonts);
    const labelOf = (view: ViewLike) => nameIcons(textOf(view), view.fontFamily ?? view.style?.fontFamily);
    let hostPromise: Promise<ScreenHost> | undefined;
    let refs = new Map<number, ViewLike>();
    let lastRef = 0;
    let lastNavigationAt = 0;

    function getHost() {
        if (!hostPromise) {
            const { host } = options;
            hostPromise = Promise.resolve(typeof host === 'function' ? host() : (host ?? nativeScriptHost()));
        }
        return hostPromise;
    }

    function refOf(view: ViewLike) {
        for (const [ref, known] of refs) {
            if (known === view) {
                return ref;
            }
        }
        refs.set(++lastRef, view);
        return lastRef;
    }

    // the page and the modals first, then the overlays the app tells about (several lists can hold the same root)
    function rootsOf(host: ScreenHost) {
        const roots = [...new Set([...host.roots(), ...(options.extraRoots?.() ?? [])])];
        // a root that holds another one (the root view of the app, which holds the page) is not an overlay
        return roots.filter((root) => !roots.some((other) => other !== root && isWithin(other, root)));
    }

    function describe(view: ViewLike, ref: number) {
        const text = labelOf(view);
        return [`@${ref}`, typeNameOf(view), view.id && `#${view.id}`, text && `"${shorten(text)}"`, rectOf(view), ...flagsOf(view)].filter(Boolean).join(' ');
    }

    async function takeSnapshot({ all = false, maxDepth = Infinity }: SnapshotOptions = {}) {
        const host = await getHost();
        refs = new Map();
        lastRef = 0;
        const entries: { view: ViewLike; line: string }[] = [];
        const visit = (view: ViewLike, depth: number, isRoot: boolean) => {
            if (!isVisible(view) || depth > maxDepth) {
                return;
            }
            const printed = all || isRoot || isInteresting(view);
            if (printed) {
                const ref = refOf(view);
                entries.push({ view, line: ' '.repeat(depth) + describe(view, ref) });
            }
            view.eachChild((child) => visit(child, printed ? depth + 1 : depth, false));
        };
        rootsOf(host).forEach((root) => visit(root, 0, true));
        return entries;
    }

    async function visibleViews() {
        const host = await getHost();
        const views: ViewLike[] = [];
        const visit = (view: ViewLike) => {
            if (isVisible(view)) {
                views.push(view);
                view.eachChild((child) => visit(child));
            }
        };
        rootsOf(host).reverse().forEach(visit);
        return views;
    }

    async function tryFind(target: string) {
        const byRef = /^@(\d+)$/.exec(target);
        if (byRef) {
            const view = refs.get(Number(byRef[1]));
            if (!view) {
                throw new Error(`unknown ref ${target}: take a new snapshot`);
            }
            return view;
        }
        const wanted = target.trim().toLowerCase();
        const views = await visibleViews();
        return (
            views.find((view) => view.id === target) ??
            views.find((view) => labelOf(view).trim().toLowerCase() === wanted) ??
            views.find((view) => labelOf(view).toLowerCase().includes(wanted))
        );
    }

    async function find(target: string) {
        const view = await tryFind(target);
        if (!view) {
            throw new Error(`'${target}' not found`);
        }
        return view;
    }

    function listening(view: ViewLike, eventName: string) {
        for (let current: ViewLike | null | undefined = view; current; current = current.parent) {
            if (listensTo(current, eventName)) {
                return current;
            }
        }
        return view;
    }

    // why a real finger could not press the view, if so
    async function whyNotPressable(target: string, found: ViewLike, listener: ViewLike) {
        if (found.isLoaded === false) {
            return 'is not attached to a loaded page';
        }
        for (let current: ViewLike | null | undefined = found; current; current = current.parent) {
            if (!isVisible(current)) {
                return 'is hidden';
            }
        }
        if (found.isEnabled === false || listener.isEnabled === false) {
            return 'is disabled';
        }
        const rect = geometryOf(found);
        if (rect && (rect.width <= 0 || rect.height <= 0)) {
            return 'has no size';
        }
        const cover = coveringView(found, rootsOf(await getHost()));
        return cover ? `is covered by ${describe(cover, refOf(cover))}` : undefined;
    }

    async function dispatch(target: string, eventName: string, holdMs: number, extra: (view: ViewLike) => object = () => ({})) {
        await (await getHost()).settle?.();
        // the navigate helper of the apps (tools/app/utils/svelte/ui.ts) is throttled: a navigation that comes less than
        // NAVIGATION_THROTTLE_MS after the last one is dropped, whatever the animation. That, not the page, is why a press
        // right after a page change was lost
        const sinceNavigation = Date.now() - lastNavigationAt;
        if (sinceNavigation < NAVIGATION_THROTTLE_MS) {
            await sleep(NAVIGATION_THROTTLE_MS - sinceNavigation);
        }
        const found = await find(target);
        const view = listening(found, eventName);
        const problem = await whyNotPressable(target, found, view);
        if (problem) {
            throw new Error(`'${target}' ${problem}`);
        }
        const host = await getHost();
        const pressedAt = Date.now();
        const touched = !!host.touch && !!geometryOf(found) && (await host.touch(found, holdMs));
        if (!touched) {
            const event = { eventName, object: view, ...extra(view) };
            view.notify(event);
            observersOf(view, eventName).forEach(({ callback, context }) => callback?.call(context, { ...event, type: GESTURE_TYPES[eventName] }));
        }
        const result = { [eventName]: describe(view, refOf(view)), ...(touched ? { via: 'touch' } : {}) };
        // what the press started (a dialog that closes, a page that slides) is async: give it time to begin, then wait for it to end
        // a press in a dialog or a popover usually closes it, which UIKit takes a moment to do: a pop during it hangs the frame
        const overlay = rootsOf(host).find((root) => isWithin(found, root) && !host.roots().includes(root));
        if (overlay) {
            await (options.overlayClosed ? options.overlayClosed(overlay, AFTER_OVERLAY_PRESS_MS) : sleep(AFTER_OVERLAY_PRESS_MS));
        }
        if (await host.settle?.(PRESS_START_WINDOW_MS)) {
            lastNavigationAt = pressedAt;
        }
        return result;
    }

    return {
        'screen.snapshot': {
            description: 'The visible views, one line each: @ref Class #id "text" [x,y,w,h] flags. Options {all, maxDepth}. Refs are valid until the next snapshot.',
            handler: async (snapshotOptions?: SnapshotOptions) => (await takeSnapshot(snapshotOptions)).map(({ line }) => line).join('\n')
        },
        'screen.findText': {
            description: 'The snapshot lines of the views whose text or id has this text.',
            handler: async (text: string) => {
                const wanted = text.toLowerCase();
                const entries = await takeSnapshot();
                return entries.filter(({ view }) => labelOf(view).toLowerCase().includes(wanted) || (view.id ?? '').toLowerCase().includes(wanted)).map(({ line }) => line.trim());
            }
        },
        'screen.press': {
            description: 'Taps a view given by @ref, id or text (exact, then part of it); goes up to the nearest parent that listens to taps.',
            handler: (target: string) => dispatch(target, 'tap', TAP_HOLD_MS)
        },
        'screen.longPress': {
            description: 'Long press on a view given by @ref, id or text.',
            handler: async (target: string) => {
                const { longPressType } = await getHost();
                return dispatch(target, 'longPress', LONG_PRESS_HOLD_MS, (view) => ({ view, type: longPressType, state: LONG_PRESS_BEGAN }));
            }
        },
        'screen.setValue': {
            description: 'Sets a Switch / CheckBox (boolean), SegmentedBar (index), Slider (number) or a text field. Undone by bridge.restore.',
            handler: async (target: string, value: unknown) => {
                const view = await find(target);
                const property = (['checked', 'selectedIndex', 'value', 'text'] as const).find((key) => typeof view[key] === (key === 'checked' ? 'boolean' : key === 'text' ? 'string' : 'number'));
                if (!property) {
                    throw new Error(`'${target}' cannot set a value`);
                }
                const was = view[property];
                const now = property === 'checked' ? toBoolean(value) : property === 'text' ? String(value) : toNumber(value);
                view[property] = now;
                journal?.record(`screen.setValue ${target}`, () => {
                    // the page may be gone, and the cell of a list reused for another row: do not set a view that is not ours anymore
                    if (view.isLoaded === false) {
                        throw new Error('the view is gone, set the setting back with settings.set');
                    }
                    view[property] = was;
                });
                return { target, was, now };
            }
        },
        'screen.scroll': {
            description: 'Scrolls a view (the first scrollable one by default): {direction, amount} (fraction of the viewport), {to: top|bottom} or {index} for a list.',
            handler: async (target?: string | ScrollOptions, scrollOptions: ScrollOptions = {}) => {
                const settings = typeof target === 'object' ? target : scrollOptions;
                const view = typeof target === 'string' ? await find(target) : (await visibleViews()).find(isScrollable);
                if (!view || !isScrollable(view)) {
                    throw new Error(`'${typeof target === 'string' ? target : 'screen'}' does not scroll`);
                }
                scrollView(view, settings);
                return { scrolled: describe(view, refOf(view)) };
            }
        },
        'screen.waitFor': {
            description: 'Waits until a view (id or text) is on screen, or with { gone: true } until it is not. (target, { timeoutMs = 5000, gone = false }); the older (target, timeoutMs, "present" | "absent") works too.',
            handler: async (target: string, first: WaitOptions | number = {}, legacyState?: string) => {
                const options: WaitOptions = typeof first === 'number' ? { timeoutMs: first, gone: legacyState === 'absent' } : first;
                const timeoutMs = options.timeoutMs ?? 5000;
                const state = options.gone ? 'absent' : 'present';
                const started = Date.now();
                for (;;) {
                    const view = await tryFind(target);
                    if (!!view === (state === 'present')) {
                        return { found: true, waitedMs: Date.now() - started, ...(view ? { view: describe(view, refOf(view)) } : {}) };
                    }
                    if (Date.now() - started >= timeoutMs) {
                        throw new Error(`timed out after ${timeoutMs}ms waiting for '${target}'${state === 'absent' ? ' to go' : ''}`);
                    }
                    await sleep(POLL_MS);
                }
            }
        }
    };
}

function scrollView(view: ViewLike, { direction, amount = DEFAULT_SCROLL_AMOUNT, to, index }: ScrollOptions) {
    const size = view.getActualSize?.();
    if (index !== undefined && typeof view.scrollToIndex === 'function') {
        view.scrollToIndex(index, false);
    } else if (to && typeof view.scrollToVerticalOffset === 'function') {
        view.scrollToVerticalOffset(to === 'top' ? 0 : toNumber(view.scrollableHeight), false);
    } else if (to && typeof view.scrollToIndex === 'function') {
        view.scrollToIndex(to === 'top' ? 0 : Math.max(0, toNumber(view.items?.length ?? 1) - 1), false);
    } else if ((direction === 'up' || direction === 'down') && typeof view.scrollToVerticalOffset === 'function') {
        const delta = (direction === 'down' ? 1 : -1) * amount * (size?.height ?? 0);
        view.scrollToVerticalOffset(Math.min(Math.max(toNumber(view.verticalOffset) + delta, 0), toNumber(view.scrollableHeight)), false);
    } else if ((direction === 'left' || direction === 'right') && typeof view.scrollToHorizontalOffset === 'function') {
        const delta = (direction === 'right' ? 1 : -1) * amount * (size?.width ?? 0);
        view.scrollToHorizontalOffset(Math.min(Math.max(toNumber(view.horizontalOffset) + delta, 0), toNumber(view.scrollableWidth)), false);
    } else if (direction && typeof view.scrollBy === 'function') {
        const distance = amount * ((direction === 'up' || direction === 'down' ? size?.height : size?.width) ?? 0);
        const sign = direction === 'down' || direction === 'right' ? 1 : -1;
        view.scrollBy(direction === 'left' || direction === 'right' ? sign * distance : 0, direction === 'up' || direction === 'down' ? sign * distance : 0);
    } else {
        throw new Error('nothing to scroll: give a direction, to or index');
    }
}
