import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_DELAY, MAX_DELAY, STABLE_AFTER, type TransportOptions, type WebSocketLike, createTransport } from './transport';
import { createRegistry } from './registry';

class FakeSocket implements WebSocketLike {
    static instances: FakeSocket[] = [];
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: ((event?: unknown) => void) | null = null;
    sent: any[] = [];
    closed = false;
    constructor(public url: string) {
        FakeSocket.instances.push(this);
    }
    send(text: string) {
        this.sent.push(JSON.parse(text));
    }
    close() {
        this.closed = true;
        this.readyState = 3;
        this.onclose?.();
    }
    open() {
        this.readyState = 1;
        this.onopen?.();
    }
    receive(frame: unknown) {
        this.onmessage?.({ data: typeof frame === 'string' ? frame : JSON.stringify(frame) });
    }
    drop() {
        this.readyState = 3;
        this.onclose?.();
    }
}

const device = { deviceId: 'dev-1', name: 'demo', platform: 'android', protocol: 1, runtime: 'android' as const };

function setup(overrides: Partial<TransportOptions> = {}) {
    const registry = createRegistry();
    registry.add('echo', { description: 'Echoes', handler: (value: unknown) => value });
    const transport = createTransport({ url: 'ws://10.0.2.2:8099', WebSocket: FakeSocket, registry, device, ...overrides });
    transport.start();
    return { registry, transport, socket: () => FakeSocket.instances[FakeSocket.instances.length - 1] };
}

function welcomed(overrides: Partial<TransportOptions> = {}) {
    const context = setup(overrides);
    context.socket().open();
    context.socket().receive({ type: 'welcome', protocolVersion: 1 });
    context.socket().sent.length = 0;
    return context;
}

beforeEach(() => {
    FakeSocket.instances = [];
    vi.useFakeTimers();
});
afterEach(() => {
    vi.useRealTimers();
});

describe('handshake', () => {
    it('opens the url and says hello with the device and its tools', () => {
        const { socket } = setup({ token: 'secret' });
        expect(socket().url).toBe('ws://10.0.2.2:8099');
        socket().open();
        expect(socket().sent).toEqual([{ type: 'hello', protocolVersion: 1, token: 'secret', device: { ...device, tools: [{ name: 'echo', description: 'Echoes' }] } }]);
    });

    it('leaves the token out when there is none', () => {
        const { socket } = setup();
        socket().open();
        expect(socket().sent[0]).not.toHaveProperty('token');
    });

    it('reports the connection once welcomed', () => {
        const onStatus = vi.fn();
        const { socket } = setup({ onStatus });
        socket().open();
        expect(onStatus).not.toHaveBeenCalledWith('connected');
        socket().receive({ type: 'welcome', protocolVersion: 1 });
        expect(onStatus).toHaveBeenCalledWith('connected');
    });

    it('reports why a socket failed', () => {
        const onStatus = vi.fn();
        const { socket } = setup({ onStatus });
        socket().onerror?.('CLEARTEXT communication not permitted');
        expect(onStatus).toHaveBeenCalledWith('error', 'CLEARTEXT communication not permitted');
    });
});

describe('calls', () => {
    it('answers a call with its result and the time it took', async () => {
        const { socket } = welcomed({ now: () => Date.now() });
        socket().receive({ type: 'call', id: '1', tool: 'echo', args: [{ a: 1 }] });
        await vi.advanceTimersByTimeAsync(0);
        expect(socket().sent).toEqual([{ type: 'result', id: '1', from: 'dev-1', ok: true, value: { a: 1 }, ms: 0 }]);
    });

    it('answers an unknown tool with an error', async () => {
        const { socket } = welcomed();
        socket().receive({ type: 'call', id: 2, tool: 'nope' });
        await vi.advanceTimersByTimeAsync(0);
        expect(socket().sent).toEqual([{ type: 'result', id: 2, from: 'dev-1', ok: false, error: "unknown tool 'nope'", ms: 0 }]);
    });

    it('answers a handler that throws or rejects with its message', async () => {
        const { socket, registry } = welcomed();
        registry.add('boom', () => {
            throw new Error('bad');
        });
        registry.add('reject', async () => {
            throw new Error('later');
        });
        socket().sent.length = 0;
        socket().receive({ type: 'call', id: 'a', tool: 'boom' });
        socket().receive({ type: 'call', id: 'b', tool: 'reject' });
        await vi.advanceTimersByTimeAsync(0);
        expect(socket().sent.map(({ id, ok, error }) => ({ id, ok, error }))).toEqual([
            { id: 'a', ok: false, error: 'bad' },
            { id: 'b', ok: false, error: 'later' }
        ]);
    });

    it('lets calls overlap: a slow call does not hold back a fast one', async () => {
        const { socket, registry } = welcomed();
        registry.add('slow', () => new Promise((resolve) => setTimeout(() => resolve('slow'), 100)));
        socket().sent.length = 0;
        socket().receive({ type: 'call', id: 'slow-call', tool: 'slow' });
        socket().receive({ type: 'call', id: 'fast-call', tool: 'echo', args: ['fast'] });
        await vi.advanceTimersByTimeAsync(0);
        expect(socket().sent.map(({ id }) => id)).toEqual(['fast-call']);
        await vi.advanceTimersByTimeAsync(100);
        expect(socket().sent.map(({ id }) => id)).toEqual(['fast-call', 'slow-call']);
        expect(socket().sent[1].ms).toBe(100);
    });

    it('answers a value that is not JSON with an error', async () => {
        const { socket, registry } = welcomed();
        registry.add('loop', () => {
            const value: Record<string, unknown> = {};
            value.self = value;
            return value;
        });
        socket().sent.length = 0;
        socket().receive({ type: 'call', id: 'c', tool: 'loop' });
        await vi.advanceTimersByTimeAsync(0);
        expect(socket().sent[0]).toMatchObject({ id: 'c', ok: false });
    });

    it('sends the errors logged since the last reply', async () => {
        const entry = { level: 'error' as const, message: 'oops', at: 5 };
        const drainLogs = vi.fn().mockReturnValueOnce([entry]).mockReturnValue([]);
        const { socket } = welcomed({ drainLogs });
        socket().receive({ type: 'call', id: '1', tool: 'echo', args: [1] });
        socket().receive({ type: 'call', id: '2', tool: 'echo', args: [2] });
        await vi.advanceTimersByTimeAsync(0);
        expect(socket().sent[0].logs).toEqual([entry]);
        expect(socket().sent[1]).not.toHaveProperty('logs');
    });

    it('does not answer on a connection that dropped meanwhile', async () => {
        const { socket, registry } = welcomed();
        registry.add('slow', () => new Promise((resolve) => setTimeout(() => resolve('late'), 100)));
        const first = socket();
        first.receive({ type: 'call', id: 'x', tool: 'slow' });
        first.drop();
        await vi.advanceTimersByTimeAsync(INITIAL_DELAY);
        const second = socket();
        second.open();
        second.receive({ type: 'welcome', protocolVersion: 1 });
        second.sent.length = 0;
        await vi.advanceTimersByTimeAsync(200);
        expect(second.sent).toEqual([]);
        expect(first.sent.filter((frame) => frame.type === 'result')).toEqual([]);
    });

    it('ignores a frame it does not understand', async () => {
        const { socket } = welcomed();
        socket().receive('nonsense');
        socket().receive({ type: 'future', x: 1 });
        await vi.advanceTimersByTimeAsync(0);
        expect(socket().sent).toEqual([]);
    });
});

describe('tools list', () => {
    it('answers listTools with toolsChanged', () => {
        const { socket } = welcomed();
        socket().receive({ type: 'listTools' });
        expect(socket().sent).toEqual([{ type: 'toolsChanged', tools: [{ name: 'echo', description: 'Echoes' }] }]);
    });

    it('sends toolsChanged when a tool is added after the welcome', () => {
        const { socket, registry } = welcomed();
        registry.add('extra', () => 1);
        expect(socket().sent).toEqual([{ type: 'toolsChanged', tools: [{ name: 'echo', description: 'Echoes' }, { name: 'extra' }] }]);
    });

    it('sends nothing for a change before the welcome', () => {
        const { socket, registry } = setup();
        socket().open();
        socket().sent.length = 0;
        registry.add('early', () => 1);
        expect(socket().sent).toEqual([]);
    });
});

describe('reconnect', () => {
    it('waits 250ms, then doubles up to 3s while connections fail', async () => {
        const { socket } = setup();
        const delays: number[] = [];
        for (let attempt = 0; attempt < 7; attempt++) {
            const before = FakeSocket.instances.length;
            socket().drop();
            let waited = 0;
            while (FakeSocket.instances.length === before) {
                await vi.advanceTimersByTimeAsync(10);
                waited += 10;
            }
            delays.push(waited);
        }
        expect(delays).toEqual([250, 500, 1000, 2000, MAX_DELAY, MAX_DELAY, MAX_DELAY]);
    });

    it('starts over once a welcomed connection lasted 10s', async () => {
        const { socket } = welcomed({ now: () => Date.now() });
        socket().drop();
        await vi.advanceTimersByTimeAsync(INITIAL_DELAY);
        socket().drop();
        await vi.advanceTimersByTimeAsync(500);
        socket().open();
        socket().receive({ type: 'welcome', protocolVersion: 1 });
        await vi.advanceTimersByTimeAsync(STABLE_AFTER);
        const before = FakeSocket.instances.length;
        socket().drop();
        await vi.advanceTimersByTimeAsync(INITIAL_DELAY);
        expect(FakeSocket.instances.length).toBe(before + 1);
    });

    it('says hello again on the new connection', async () => {
        const { socket } = welcomed();
        socket().drop();
        await vi.advanceTimersByTimeAsync(INITIAL_DELAY);
        socket().open();
        expect(socket().sent[0].type).toBe('hello');
        expect(socket().sent[0].device.deviceId).toBe('dev-1');
    });

    it('does not reconnect after stop, and closes the socket', async () => {
        const { socket, transport } = welcomed();
        const current = socket();
        transport.stop();
        expect(current.closed).toBe(true);
        await vi.advanceTimersByTimeAsync(MAX_DELAY * 2);
        expect(FakeSocket.instances.length).toBe(1);
    });

    it('reconnects after an error frame closes the socket', async () => {
        const { socket } = setup();
        socket().open();
        socket().receive({ type: 'error', code: 'unauthorized', message: 'bad token' });
        socket().drop();
        await vi.advanceTimersByTimeAsync(INITIAL_DELAY);
        expect(FakeSocket.instances.length).toBe(2);
    });
});

describe('events', () => {
    it('sends an event once welcomed', () => {
        const { socket, transport } = welcomed();
        transport.sendEvent('navigated', { route: 'settings' });
        expect(socket().sent).toEqual([{ type: 'event', name: 'navigated', data: { route: 'settings' } }]);
    });
});
