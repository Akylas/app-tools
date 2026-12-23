import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAgentBridge } from './index';
import { AGENT_BRIDGE_SENTINEL } from './sentinel';
import type { WebSocketLike } from './transport';

const platform = vi.hoisted(() => ({ os: 'Android' }));
vi.mock('@nativescript/core', () => ({ Device: platform }));
const native = vi.hoisted(() => ({ urls: [] as string[] }));
vi.mock('./websocket', () => ({
    NativeWebSocket: class {
        readyState = 0;
        constructor(url: string) {
            native.urls.push(url);
        }
        send() {}
        close() {}
    }
}));

class FakeSocket implements WebSocketLike {
    static instances: FakeSocket[] = [];
    readyState = 1;
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: (() => void) | null = null;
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
    }
}

const latest = () => FakeSocket.instances[FakeSocket.instances.length - 1];

beforeEach(() => {
    FakeSocket.instances = [];
    platform.os = 'Android';
    vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('startAgentBridge', () => {
    it('dials the loopback of the device, which adb reverse maps to the host, on Android and says hello as a native Android app of NativeScript', () => {
        const bridge = startAgentBridge({ name: 'demo', WebSocket: FakeSocket });
        latest().onopen?.();
        expect(latest().url).toBe('ws://127.0.0.1:8099');
        const { device } = latest().sent[0];
        expect(device).toMatchObject({ name: 'demo', platform: 'android', protocol: 1, runtime: 'android', framework: 'nativescript' });
        expect(device.deviceId).toMatch(/^[0-9a-f]{32}$/);
        bridge.stop();
    });

    it('dials the loopback of an iOS simulator, on the port it is given', () => {
        platform.os = 'iOS';
        startAgentBridge({ name: 'demo', port: 9000, WebSocket: FakeSocket }).stop();
        expect(latest().url).toBe('ws://127.0.0.1:9000');
    });

    it('offers the built-in tools and the ones of the app, which win', () => {
        const bridge = startAgentBridge({ name: 'demo', WebSocket: FakeSocket, tools: { 'app.info': () => 'mine', 'demo.hello': () => 'hi' } });
        const names = bridge.registry.list().map(({ name }) => name);
        expect(names).toEqual(expect.arrayContaining(['screen.snapshot', 'screen.press', 'settings.get', 'bridge.restore', 'demo.hello']));
        expect(names).not.toContain('app.navigate');
        expect(bridge.registry.get('app.info')?.()).toBe('mine');
        bridge.stop();
    });

    it('undoes what the agent changed with bridge.restore', async () => {
        const store = new Map<string, string>([['mode', 'a']]);
        const settingsStore = {
            getAllKeys: () => [...store.keys()],
            hasKey: (key: string) => store.has(key),
            getString: (key: string) => store.get(key) ?? '',
            getNumber: () => 0,
            getBoolean: () => false,
            setString: (key: string, value: string) => store.set(key, value),
            setNumber: () => {},
            setBoolean: () => {},
            remove: (key: string) => store.delete(key)
        };
        const bridge = startAgentBridge({ name: 'demo', WebSocket: FakeSocket, settingsStore });
        await bridge.registry.get('settings.set')?.('mode', 'b');
        expect(await bridge.registry.get('bridge.pending')?.()).toEqual(['settings.set mode']);
        await bridge.registry.get('bridge.restore')?.();
        expect(store.get('mode')).toBe('a');
        bridge.stop();
    });

    it('logs its status with the sentinel, and stops cleanly', () => {
        const bridge = startAgentBridge({ name: 'demo', WebSocket: FakeSocket });
        expect(console.log).toHaveBeenCalledWith(expect.stringContaining(AGENT_BRIDGE_SENTINEL));
        const socket = latest();
        bridge.stop();
        expect(socket.closed).toBe(true);
    });

    it('uses the platform WebSocket when the app gives none', () => {
        native.urls.length = 0;
        startAgentBridge({ name: 'demo' }).stop();
        expect(native.urls).toEqual(['ws://127.0.0.1:8099']);
    });
});
