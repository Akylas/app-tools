import { describe, expect, it, vi } from 'vitest';
import { createJournal } from '../journal';
import { type ScreenHost, type ViewLike, screenTools } from './screen';

interface Spec {
    type?: string;
    id?: string;
    text?: string;
    visibility?: string;
    isEnabled?: boolean;
    listeners?: string[];
    rect?: [number, number, number, number];
    extra?: Record<string, unknown>;
    children?: Spec[];
}

function makeView(spec: Spec, parent: ViewLike | null = null): ViewLike {
    const notified: object[] = [];
    const children: ViewLike[] = [];
    const view: ViewLike = {
        typeName: spec.type ?? 'StackLayout',
        id: spec.id,
        text: spec.text,
        visibility: spec.visibility ?? 'visible',
        isEnabled: spec.isEnabled ?? true,
        parent,
        notified,
        eachChild: (callback) => children.forEach((child) => callback(child)),
        hasListeners: (name) => spec.listeners?.includes(name) ?? false,
        getLocationOnScreen: () => (spec.rect ? { x: spec.rect[0], y: spec.rect[1] } : undefined),
        getActualSize: () => (spec.rect ? { width: spec.rect[2], height: spec.rect[3] } : undefined),
        notify: (data) => notified.push(data),
        ...spec.extra
    };
    (spec.children ?? []).forEach((child) => children.push(makeView(child, view)));
    return view;
}

function find(view: ViewLike, id: string): ViewLike {
    let found: ViewLike | undefined;
    const visit = (current: ViewLike) => {
        if (current.id === id) {
            found = current;
        }
        current.eachChild((child) => visit(child));
    };
    visit(view);
    if (!found) {
        throw new Error(`no ${id}`);
    }
    return found;
}

function setup(roots: Spec[], host: Partial<ScreenHost> = {}, options: Parameters<typeof screenTools>[0] = {}) {
    const views = roots.map((root) => makeView(root));
    const tools = screenTools({ host: { roots: () => views, longPressType: 64, ...host }, ...options });
    const call = async (name: string, ...args: unknown[]): Promise<any> => {
        const entry = tools[name];
        return (typeof entry === 'function' ? entry : entry.handler)(...args);
    };
    return { views, call };
}

const page: Spec = {
    type: 'Page',
    rect: [0, 0, 400, 800],
    children: [
        { type: 'Button', id: 'save', text: 'Save', rect: [100, 100, 100, 40], listeners: ['tap'] },
        { type: 'Button', id: 'off', text: 'Off', rect: [100, 200, 100, 40], listeners: ['tap'], isEnabled: false },
        { type: 'Label', id: 'ghost', text: 'Ghost', rect: [100, 300, 100, 40], visibility: 'collapse', listeners: ['tap'] },
        { type: 'Button', id: 'flat', text: 'Flat', rect: [100, 400, 0, 0], listeners: ['tap'] }
    ]
};

describe('text of canvas shapes, accessibility labels and icons', () => {
    it('reads the spans and the groups of a canvas label, and a label of accessibility before the text', async () => {
        const group = { spans: [{ text: 'Rain' }, { getText: () => '3 mm' }] };
        const { call } = setup([
            {
                type: 'Page',
                children: [
                    { type: 'CanvasLabel', id: 'row', rect: [0, 0, 100, 20], extra: { shapes: [{ text: 'Monday' }, group, { text: null }] } },
                    { type: 'Button', id: 'menu', text: 'x', extra: { accessibilityLabel: 'Menu' } }
                ]
            }
        ]);
        const lines: string[] = (await call('screen.snapshot')).split('\n');
        expect(lines).toContain(' @2 CanvasLabel #row "Monday Rain 3 mm" [0,0,100,20]');
        expect(lines).toContain(' @3 Button #menu "Menu"');
    });

    it('shows the icon glyphs as [name] with the font of the view, and finds a view by that name', async () => {
        const heart = String.fromCodePoint(0xf02d1);
        const { call } = setup(
            [{ type: 'Page', children: [{ type: 'Button', id: 'fav', text: heart, listeners: ['tap'], extra: { fontFamily: 'ossweather-ui' } }] }],
            {},
            { iconFonts: () => ({ 'ossweather-ui': { [heart]: 'mdi-heart' } }) }
        );
        expect(await call('screen.snapshot')).toContain('Button #fav "[mdi-heart]" tap');
        expect(await call('screen.findText', 'mdi-heart')).toHaveLength(1);
        const pressed = await call('screen.press', '[mdi-heart]');
        expect(pressed.tap).toContain('#fav');
    });
});

describe('screen.setValue undo', () => {
    it('does not set a view that is not loaded anymore, and says so', async () => {
        const journal = createJournal();
        const views = [makeView({ type: 'Page', children: [{ type: 'Switch', id: 'wifi', extra: { checked: false } }] })];
        const tools = screenTools({ host: { roots: () => views, longPressType: 64 }, journal });
        const entry = tools['screen.setValue'];
        await (typeof entry === 'function' ? entry : entry.handler)('wifi', true);
        const wifi = find(views[0], 'wifi');
        wifi.isLoaded = false;
        const result = await journal.restore();
        expect(wifi.checked).toBe(true);
        expect(result.failed).toEqual([{ label: 'screen.setValue wifi', error: expect.stringContaining('the view is gone') }]);
    });
});

describe('roots', () => {
    it('leaves out a root that holds another root, like the root view of the app that holds the page', async () => {
        const views = [makeView({ type: 'Page', children: [{ type: 'Label', id: 'title', text: 'Title' }] })];
        const holder: ViewLike = { ...makeView({ type: 'ContentView', id: 'appRoot' }), eachChild: (callback) => callback(views[0]) };
        views[0].parent = holder;
        const tools = screenTools({ host: { roots: () => views, longPressType: 64 }, extraRoots: () => [holder] });
        const entry = tools['screen.snapshot'];
        const lines = String(await (typeof entry === 'function' ? entry : entry.handler)()).split('\n');
        expect(lines.filter((line) => !line.startsWith(' '))).toEqual(['@1 Page']);
    });
});

describe('screen.press like a finger', () => {
    it('refuses a disabled, a hidden and a zero size view, with the reason', async () => {
        const { call } = setup([page]);
        await expect(call('screen.press', 'off')).rejects.toThrow("'off' is disabled");
        await expect(call('screen.press', '@4')).rejects.toThrow(/is hidden|unknown ref/);
        await expect(call('screen.press', 'flat')).rejects.toThrow("'flat' has no size");
    });

    it('refuses a view of an unloaded tree', async () => {
        const { call } = setup([{ type: 'Page', children: [{ type: 'Button', id: 'late', text: 'Late', listeners: ['tap'], extra: { isLoaded: false } }] }]);
        await expect(call('screen.press', 'late')).rejects.toThrow("'late' is not attached");
    });

    it('presses a view of a page that has a parent which is not a root of the list', async () => {
        const views = [makeView({ type: 'Page', rect: [0, 0, 400, 800], children: [{ type: 'Button', id: 'save', text: 'Save', rect: [100, 100, 100, 40], listeners: ['tap'] }] })];
        views[0].parent = makeView({ type: 'Frame' });
        const tools = screenTools({ host: { roots: () => views, longPressType: 64 } });
        const entry = tools['screen.press'];
        await (typeof entry === 'function' ? entry : entry.handler)('save');
        expect(find(views[0], 'save').notified).toHaveLength(1);
    });

    it('refuses a view under a dialog, and names the view that covers it', async () => {
        const dialog: Spec = { type: 'GridLayout', id: 'dialog', rect: [50, 50, 300, 300], children: [{ type: 'Label', id: 'title', text: 'Title', rect: [60, 60, 280, 280] }] };
        const { call } = setup([page, dialog]);
        await expect(call('screen.press', 'save')).rejects.toThrow(/'save' is covered by @\d+ Label #title "Title"/);
    });

    it('refuses a view under a sibling that listens to taps, not under one that does not', async () => {
        const overlay = (listeners: string[]): Spec => ({
            type: 'Page',
            rect: [0, 0, 400, 800],
            children: [
                { type: 'Button', id: 'target', text: 'Target', rect: [100, 100, 100, 40], listeners: ['tap'] },
                { type: 'GridLayout', id: 'cover', rect: [90, 90, 120, 60], listeners }
            ]
        });
        await expect(setup([overlay(['tap'])]).call('screen.press', 'target')).rejects.toThrow(/covered by .* #cover/);
        const { call, views } = setup([overlay([])]);
        await call('screen.press', 'target');
        expect(find(views[0], 'target').notified).toHaveLength(1);
    });

    it('does not mind a view that is above its own parent or inside it', async () => {
        const { call, views } = setup([
            {
                type: 'Page',
                rect: [0, 0, 400, 800],
                children: [{ type: 'GridLayout', id: 'row', rect: [0, 0, 400, 80], listeners: ['tap'], children: [{ type: 'Label', id: 'label', text: 'Row', rect: [10, 10, 200, 40] }] }]
            }
        ]);
        await call('screen.press', 'Row');
        expect(find(views[0], 'row').notified).toHaveLength(1);
    });

    it('delivers a real touch when the host can, held longer for a long press, and does not notify then', async () => {
        const touch = vi.fn(async (_view: ViewLike, _holdMs: number) => true);
        const { call, views } = setup([page], { touch });
        const result = await call('screen.press', 'save');
        expect(result.via).toBe('touch');
        await call('screen.longPress', 'save');
        const [pressHold, longPressHold] = touch.mock.calls.map(([, holdMs]) => holdMs);
        expect(longPressHold).toBeGreaterThan(pressHold);
        expect(longPressHold).toBeGreaterThanOrEqual(500);
        expect(find(views[0], 'save').notified).toEqual([]);
    });

    it('waits for the screen to settle before it looks for the view', async () => {
        const order: string[] = [];
        const { call } = setup([page], {
            settle: async () => {
                order.push('settle');
            },
            touch: async () => {
                order.push('touch');
                return true;
            }
        });
        await call('screen.press', 'save');
        // and again after it, for what the press started
        expect(order).toEqual(['settle', 'touch', 'settle']);
    });

    it('lets the navigate throttle of the app pass after a press that navigated, and only then', async () => {
        const settle = vi.fn(async () => true);
        const { call } = setup([page], { settle });
        await call('screen.press', 'save');
        const started = Date.now();
        await call('screen.press', 'save');
        expect(Date.now() - started).toBeGreaterThanOrEqual(400);
        const idle = setup([page], { settle: async () => false });
        await idle.call('screen.press', 'save');
        const restarted = Date.now();
        await idle.call('screen.press', 'save');
        expect(Date.now() - restarted).toBeLessThan(200);
    });

    it('waits for the overlay a press was made in to close, not for a fixed time, and not for a page view', async () => {
        const overlayClosed = vi.fn(async () => {});
        const dialog: Spec = { type: 'GridLayout', id: 'dialog', rect: [50, 50, 300, 300], children: [{ type: 'Button', id: 'ok', text: 'Ok', rect: [60, 60, 100, 40], listeners: ['tap'] }] };
        const views = [makeView(page), makeView(dialog)];
        const tools = screenTools({ host: { roots: () => [views[0]], longPressType: 64 }, extraRoots: () => [views[1]], overlayClosed });
        const entry = tools['screen.press'];
        await (typeof entry === 'function' ? entry : entry.handler)('ok');
        expect(overlayClosed).toHaveBeenCalledWith(views[1], expect.any(Number));
        const pageTools = screenTools({ host: { roots: () => [views[0]], longPressType: 64 }, overlayClosed });
        const pageEntry = pageTools['screen.press'];
        await (typeof pageEntry === 'function' ? pageEntry : pageEntry.handler)('save');
        expect(overlayClosed).toHaveBeenCalledTimes(1);
    });

    it('notifies when the host has no real touch for the view', async () => {
        const { call, views } = setup([page], { touch: async () => false });
        await call('screen.press', 'save');
        expect(find(views[0], 'save').notified).toHaveLength(1);
    });
});
