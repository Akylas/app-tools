import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createJournal } from '../journal';
import { type ScreenHost, type ViewLike, screenTools } from './screen';

interface Spec {
    type?: string;
    id?: string;
    text?: string;
    visibility?: string;
    isEnabled?: boolean;
    checked?: boolean;
    value?: number;
    selectedIndex?: number;
    listeners?: string[];
    rect?: [number, number, number, number];
    extra?: Record<string, unknown>;
    children?: Spec[];
}

function makeView(spec: Spec, parent: ViewLike | null = null): ViewLike {
    const notified: object[] = [];
    const view: ViewLike = {
        typeName: spec.type ?? 'StackLayout',
        id: spec.id,
        text: spec.text,
        visibility: spec.visibility ?? 'visible',
        isEnabled: spec.isEnabled ?? true,
        checked: spec.checked,
        value: spec.value,
        selectedIndex: spec.selectedIndex,
        parent,
        notified,
        eachChild(callback) {
            children.forEach((child) => callback(child));
        },
        hasListeners: (name) => spec.listeners?.includes(name) ?? false,
        getLocationOnScreen: () => (spec.rect ? { x: spec.rect[0], y: spec.rect[1] } : undefined),
        getActualSize: () => (spec.rect ? { width: spec.rect[2], height: spec.rect[3] } : undefined),
        notify: (data) => notified.push(data),
        ...spec.extra
    };
    const children: ViewLike[] = (spec.children ?? []).map((child) => makeView(child, view));
    return view;
}

function hostFor(...roots: Spec[]) {
    const views = roots.map((root) => makeView(root));
    const host: ScreenHost = { roots: () => views, longPressType: 64 };
    return { host, views };
}

function viewWhere(views: ViewLike[], matches: (view: ViewLike) => boolean): ViewLike {
    let found: ViewLike | undefined;
    const visit = (view: ViewLike) => {
        if (!found && matches(view)) {
            found = view;
        }
        view.eachChild((child) => visit(child));
    };
    views.forEach(visit);
    if (!found) {
        throw new Error('view not in the fixture');
    }
    return found;
}

const page: Spec = {
    type: 'Page',
    rect: [0, 0, 400, 800],
    children: [
        {
            type: 'GridLayout',
            children: [
                { type: 'Label', id: 'title', text: 'Settings', rect: [10, 20, 100, 30] },
                { type: 'Switch', id: 'wifi', checked: true, listeners: ['checkedChange'], rect: [300, 20, 50, 30] },
                { id: 'row', listeners: ['tap'], rect: [0, 100, 400, 60], children: [{ type: 'Label', id: 'rowLabel', text: 'Units', rect: [10, 110, 80, 20] }] },
                { type: 'Label', text: 'Hidden one', visibility: 'collapse', children: [{ type: 'Label', text: 'inside hidden' }] },
                { type: 'Button', id: 'off', text: 'Off', isEnabled: false, listeners: ['tap', 'longPress'] },
                { type: 'Slider', id: 'volume', value: 3 },
                { type: 'TextField', id: 'name', text: 'Ada' },
                { type: 'SegmentedBar', id: 'tabs', selectedIndex: 0 }
            ]
        }
    ]
};

let views: ViewLike[];
let tools: ReturnType<typeof screenTools>;
let journal = createJournal();

function setup(...roots: Spec[]) {
    const built = hostFor(...roots);
    views = built.views;
    journal = createJournal();
    tools = screenTools({ host: built.host, journal });
}

async function call(name: string, ...args: unknown[]): Promise<any> {
    const entry = tools[name];
    return (typeof entry === 'function' ? entry : entry.handler)(...args);
}

const byId = (id: string) => viewWhere(views, (view) => view.id === id);
const notifiedOf = (id: string) => byId(id).notified;

beforeEach(() => {
    setup(page);
});

describe('screen.snapshot', () => {
    it('lists one line per useful view with a ref, class, id, text, rect and flags', async () => {
        expect(await call('screen.snapshot')).toBe(
            [
                '@1 Page [0,0,400,800]',
                ' @2 Label #title "Settings" [10,20,100,30]',
                ' @3 Switch #wifi [300,20,50,30] checked=true',
                ' @4 StackLayout #row [0,100,400,60] tap',
                '  @5 Label #rowLabel "Units" [10,110,80,20]',
                ' @6 Button #off "Off" disabled tap longPress',
                ' @7 Slider #volume value=3',
                ' @8 TextField #name "Ada"',
                ' @9 SegmentedBar #tabs index=0'
            ].join('\n')
        );
    });

    it('reads the text of a formatted text or of html when the view has no plain text', async () => {
        setup({
            type: 'Page',
            children: [
                { type: 'Label', extra: { formattedText: { spans: [{ text: 'Units' }, { text: null }, { text: ' (m)' }] } } },
                { type: 'Label', extra: { html: '<b>Theme</b> &amp; <i>colors</i>' } }
            ]
        });
        const lines: string[] = (await call('screen.snapshot')).split('\n');
        expect(lines).toContain(' @2 Label "Units (m)"');
        expect(lines).toContain(' @3 Label "Theme & colors"');
    });

    it('flags a view whose tap is a gesture observer, not an event listener', async () => {
        setup({ type: 'Page', children: [{ type: 'CanvasView', id: 'row', extra: { getGestureObservers: (type: number) => (type === 1 ? [{ callback: () => {}, context: undefined }] : undefined) } }] });
        expect(await call('screen.snapshot')).toContain(' @2 CanvasView #row tap');
    });

    it('lists the extra roots of the app after the page, and finds their views', async () => {
        setup(page);
        const extra = makeView({ type: 'GridLayout', id: 'dialog', children: [{ type: 'Label', id: 'choice', text: 'Alpha', listeners: ['tap'] }] });
        tools = screenTools({ host: hostFor(page).host, extraRoots: () => [extra] });
        const lines: string[] = (await call('screen.snapshot')).split('\n');
        expect(lines[lines.length - 2]).toBe('@10 GridLayout #dialog');
        await call('screen.press', 'Alpha');
        expect(viewWhere([extra], (view) => view.id === 'choice').notified).toEqual([expect.objectContaining({ eventName: 'tap' })]);
    });

    it('leaves out a collapsed view and what is inside it', async () => {
        const text = await call('screen.snapshot', { all: true });
        expect(text).not.toContain('Hidden one');
        expect(text).not.toContain('inside hidden');
    });

    it('lists every view with all, and cuts at maxDepth', async () => {
        expect(await call('screen.snapshot', { all: true })).toContain('GridLayout');
        expect((await call('screen.snapshot', { all: true, maxDepth: 1 })).split('\n')).toHaveLength(2);
    });

    it('shortens a long text', async () => {
        setup({ type: 'Label', text: 'x'.repeat(200) });
        const text: string = await call('screen.snapshot');
        expect(text.length).toBeLessThan(80);
        expect(text).toContain('…');
    });

    it('lists a modal after the page, numbering on', async () => {
        setup(page, { type: 'Page', id: 'sheet', text: 'Sheet' });
        const lines: string[] = (await call('screen.snapshot')).split('\n');
        expect(lines[lines.length - 1]).toBe('@10 Page #sheet "Sheet"');
    });
});

describe('screen.press', () => {
    it('presses the view of a ref of the last snapshot', async () => {
        await call('screen.snapshot');
        await call('screen.press', '@4');
        expect(notifiedOf('row')).toEqual([{ eventName: 'tap', object: byId('row') }]);
    });

    it('refuses a ref no snapshot gave', async () => {
        await expect(call('screen.press', '@99')).rejects.toThrow(/unknown ref @99/);
    });

    it('finds a view by id, by its exact text, then by part of its text', async () => {
        await call('screen.press', 'row');
        await call('screen.press', 'Units');
        await call('screen.press', 'unit');
        expect(notifiedOf('row')).toHaveLength(3);
    });

    it('goes up to the nearest ancestor that listens to taps', async () => {
        await call('screen.press', 'rowLabel');
        expect(notifiedOf('rowLabel')).toEqual([]);
        expect(notifiedOf('row')).toHaveLength(1);
    });

    it('does not find a collapsed view', async () => {
        await expect(call('screen.press', 'inside hidden')).rejects.toThrow(/not found/);
    });

    it('looks in the frontmost root first', async () => {
        const button: Spec = { type: 'Button', id: 'ok', listeners: ['tap'] };
        setup({ type: 'Page', children: [button] }, { type: 'Page', children: [button] });
        await call('screen.press', 'ok');
        const [back, front] = views.map((root) => viewWhere([root], (view) => view.id === 'ok'));
        expect(back.notified).toEqual([]);
        expect(front.notified).toHaveLength(1);
    });
});

describe('screen.press on a gesture observer', () => {
    it('calls the callback of the observer of the view with the event, up from a child', async () => {
        const callback = vi.fn();
        const context = {};
        setup({
            type: 'Page',
            children: [
                { type: 'CanvasView', id: 'row', extra: { getGestureObservers: (type: number) => (type === 1 ? [{ callback, context }] : undefined) }, children: [{ type: 'Label', id: 'title', text: 'Units' }] }
            ]
        });
        await call('screen.press', 'Units');
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback.mock.contexts[0]).toBe(context);
        expect(callback.mock.calls[0][0]).toMatchObject({ eventName: 'tap', type: 1, object: byId('row') });
    });
});

describe('screen.longPress', () => {
    it('notifies a longPress with the gesture type', async () => {
        setup({ type: 'Page', children: [{ type: 'Button', id: 'on', text: 'On', listeners: ['tap', 'longPress'] }] });
        await call('screen.longPress', 'on');
        expect(notifiedOf('on')).toEqual([{ eventName: 'longPress', object: byId('on'), view: byId('on'), type: 64, state: 1 }]);
    });

    it('refuses a disabled view like a finger would', async () => {
        await expect(call('screen.longPress', 'off')).rejects.toThrow("'off' is disabled");
    });
});

describe('screen.setValue', () => {
    it('sets a switch, a slider, a text field and a segmented bar', async () => {
        await call('screen.setValue', 'wifi', false);
        await call('screen.setValue', 'volume', '7');
        await call('screen.setValue', 'name', 'Grace');
        await call('screen.setValue', 'tabs', 2);
        expect([byId('wifi').checked, byId('volume').value, byId('name').text, byId('tabs').selectedIndex]).toEqual([false, 7, 'Grace', 2]);
    });

    it('tells what it changed', async () => {
        expect(await call('screen.setValue', 'volume', 9)).toEqual({ target: 'volume', was: 3, now: 9 });
    });

    it('can be undone, last change first', async () => {
        await call('screen.setValue', 'volume', 5);
        await call('screen.setValue', 'volume', 9);
        await journal.restore();
        expect(byId('volume').value).toBe(3);
    });

    it('refuses a view it cannot set', async () => {
        await expect(call('screen.setValue', 'row', 1)).rejects.toThrow(/cannot set a value/);
    });
});

describe('screen.findText', () => {
    it('lists the views whose text or id has the text, with fresh refs', async () => {
        const result = await call('screen.findText', 'UNIT');
        expect(result).toEqual(['@5 Label #rowLabel "Units" [10,110,80,20]']);
        await call('screen.press', '@5');
        expect(notifiedOf('row')).toHaveLength(1);
    });
});

describe('screen.scroll', () => {
    it('scrolls a scroll view down by a part of its height', async () => {
        const scrollToVerticalOffset = vi.fn();
        setup({ type: 'ScrollView', id: 'list', rect: [0, 0, 400, 500], extra: { verticalOffset: 100, scrollableHeight: 2000, scrollToVerticalOffset } });
        await call('screen.scroll', 'list', { direction: 'down' });
        expect(scrollToVerticalOffset).toHaveBeenCalledWith(500, false);
    });

    it('goes to the bottom, never past it', async () => {
        const scrollToVerticalOffset = vi.fn();
        setup({ type: 'ScrollView', id: 'list', rect: [0, 0, 400, 500], extra: { verticalOffset: 1900, scrollableHeight: 2000, scrollToVerticalOffset } });
        await call('screen.scroll', 'list', { direction: 'down', amount: 2 });
        expect(scrollToVerticalOffset).toHaveBeenCalledWith(2000, false);
        await call('screen.scroll', 'list', { to: 'top' });
        expect(scrollToVerticalOffset).toHaveBeenLastCalledWith(0, false);
    });

    it('scrolls a list to an index, and the first scrollable view is the default', async () => {
        const scrollToIndex = vi.fn();
        setup({ type: 'Page', children: [{ type: 'CollectionView', id: 'items', extra: { scrollToIndex } }] });
        await call('screen.scroll', undefined, { index: 12 });
        expect(scrollToIndex).toHaveBeenCalledWith(12, false);
    });

    it('refuses a view that does not scroll', async () => {
        await expect(call('screen.scroll', 'row', { direction: 'down' })).rejects.toThrow(/does not scroll/);
    });
});

describe('screen.waitFor', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    it('answers at once for a view that is there', async () => {
        const result = await call('screen.waitFor', 'wifi');
        expect(result).toMatchObject({ found: true, waitedMs: 0 });
    });

    it('waits until the view appears', async () => {
        setup({ type: 'Page', children: [] });
        const waiting = call('screen.waitFor', 'late', 1000);
        await vi.advanceTimersByTimeAsync(300);
        views[0] = makeView({ type: 'Page', children: [{ type: 'Label', id: 'late', text: 'late' }] });
        await vi.advanceTimersByTimeAsync(200);
        expect(await waiting).toMatchObject({ found: true, waitedMs: 400 });
    });

    it('waits until a view is gone with state absent', async () => {
        const waiting = call('screen.waitFor', 'title', 1000, 'absent');
        await vi.advanceTimersByTimeAsync(100);
        views[0] = makeView({ type: 'Page', children: [] });
        await vi.advanceTimersByTimeAsync(100);
        expect(await waiting).toMatchObject({ found: true });
    });

    it('takes the options of agent-bridge: { gone, timeoutMs }', async () => {
        const waiting = call('screen.waitFor', 'title', { gone: true, timeoutMs: 1000 });
        await vi.advanceTimersByTimeAsync(100);
        views[0] = makeView({ type: 'Page', children: [] });
        await vi.advanceTimersByTimeAsync(100);
        expect(await waiting).toMatchObject({ found: true });
        setup({ type: 'Page', children: [] });
        const failing = call('screen.waitFor', 'never', { timeoutMs: 300 });
        const failure = expect(failing).rejects.toThrow(/timed out after 300ms/);
        await vi.advanceTimersByTimeAsync(400);
        await failure;
    });

    it('fails after the timeout', async () => {
        setup({ type: 'Page', children: [] });
        const waiting = call('screen.waitFor', 'never', 300);
        const failure = expect(waiting).rejects.toThrow(/timed out after 300ms/);
        await vi.advanceTimersByTimeAsync(400);
        await failure;
    });
});
