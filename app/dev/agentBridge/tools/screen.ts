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
}

export interface ScreenOptions {
    host?: ScreenHost | (() => Promise<ScreenHost>);
    // views the page and modals do not reach, such as the content of a native alert: after them in the snapshot
    extraRoots?: () => ViewLike[];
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

async function nativeScriptHost(): Promise<ScreenHost> {
    const { Application, Frame, GestureTypes } = await import('@nativescript/core');
    return {
        roots() {
            const page = Frame.topmost()?.currentPage;
            const modals = Application.getRootView()?._getRootModalViews?.() ?? [];
            return [...(page ? [page] : []), ...modals];
        },
        longPressType: GestureTypes.longPress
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

// a label can hold its text as a formatted text or as html: the plain `text` is then blank
function textOf(view: ViewLike) {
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
    let hostPromise: Promise<ScreenHost> | undefined;
    let refs = new Map<number, ViewLike>();
    let lastRef = 0;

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

    function describe(view: ViewLike, ref: number) {
        const text = textOf(view);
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
        [...host.roots(), ...(options.extraRoots?.() ?? [])].forEach((root) => visit(root, 0, true));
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
        [...host.roots(), ...(options.extraRoots?.() ?? [])].reverse().forEach(visit);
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
            views.find((view) => textOf(view).trim().toLowerCase() === wanted) ??
            views.find((view) => textOf(view).toLowerCase().includes(wanted))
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

    async function dispatch(target: string, eventName: string, extra: (view: ViewLike) => object = () => ({})) {
        const view = listening(await find(target), eventName);
        const event = { eventName, object: view, ...extra(view) };
        view.notify(event);
        observersOf(view, eventName).forEach(({ callback, context }) => callback?.call(context, { ...event, type: GESTURE_TYPES[eventName] }));
        return { [eventName]: describe(view, refOf(view)) };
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
                return entries.filter(({ view }) => textOf(view).toLowerCase().includes(wanted) || (view.id ?? '').toLowerCase().includes(wanted)).map(({ line }) => line.trim());
            }
        },
        'screen.press': {
            description: 'Taps a view given by @ref, id or text (exact, then part of it); goes up to the nearest parent that listens to taps.',
            handler: (target: string) => dispatch(target, 'tap')
        },
        'screen.longPress': {
            description: 'Long press on a view given by @ref, id or text.',
            handler: async (target: string) => {
                const { longPressType } = await getHost();
                return dispatch(target, 'longPress', (view) => ({ view, type: longPressType, state: LONG_PRESS_BEGAN }));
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
