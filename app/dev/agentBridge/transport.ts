import { type AppFrame, type DeviceInfo, type LogEntry, PROTOCOL_VERSION, decodeDaemonFrame, encodeFrame } from './protocol';
import type { Registry } from './registry';

export const INITIAL_DELAY = 250;
export const MAX_DELAY = 3000;
export const STABLE_AFTER = 10000;

export interface WebSocketLike {
    readyState: number;
    onopen: (() => void) | null;
    onmessage: ((event: { data: unknown }) => void) | null;
    onclose: (() => void) | null;
    onerror: ((event?: unknown) => void) | null;
    send(text: string): void;
    close(): void;
}

export type WebSocketConstructor = new (url: string) => WebSocketLike;

export interface TransportOptions {
    url: string;
    WebSocket: WebSocketConstructor;
    registry: Registry;
    device: Omit<DeviceInfo, 'tools'>;
    token?: string;
    drainLogs?: () => LogEntry[];
    now?: () => number;
    onStatus?: (status: 'connecting' | 'connected' | 'disconnected' | 'error' | 'stopped', detail?: string) => void;
}

export interface Transport {
    start(): void;
    stop(): void;
    sendEvent(name: string, data?: unknown): void;
}

const OPEN = 1;

function errorMessage(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

export function createTransport(options: TransportOptions): Transport {
    const { url, WebSocket, registry, device, token, drainLogs, onStatus } = options;
    const now = options.now ?? Date.now;
    let socket: WebSocketLike | null = null;
    let welcomedAt: number | null = null;
    let delay = INITIAL_DELAY;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    let unsubscribe: (() => void) | null = null;

    function send(target: WebSocketLike, frame: AppFrame) {
        if (target.readyState === OPEN) {
            target.send(encodeFrame(frame));
        }
    }

    function sendTools(target: WebSocketLike) {
        send(target, { type: 'toolsChanged', tools: registry.list() });
    }

    async function handleCall(target: WebSocketLike, id: string | number, tool: string, args: unknown[]) {
        const started = now();
        const frame: AppFrame = { type: 'result', id, from: device.deviceId, ok: true, ms: 0 };
        try {
            const handler = registry.get(tool);
            if (!handler) {
                throw new Error(`unknown tool '${tool}'`);
            }
            const value = await handler(...args);
            if (value !== undefined) {
                // a value JSON cannot hold must fail this call, not the connection
                frame.value = JSON.parse(JSON.stringify(value));
            }
        } catch (error) {
            frame.ok = false;
            frame.error = errorMessage(error);
            delete frame.value;
        }
        frame.ms = now() - started;
        const logs = drainLogs?.();
        if (logs?.length) {
            frame.logs = logs;
        }
        // a call in flight when the connection drops is not answered: `target` is closed, a new connection is never used
        try {
            send(target, frame);
        } catch (error) {
            send(target, { type: 'result', id, from: device.deviceId, ok: false, error: errorMessage(error), ms: frame.ms });
        }
    }

    function handleMessage(target: WebSocketLike, data: unknown) {
        const frame = decodeDaemonFrame(data);
        switch (frame?.type) {
            case 'welcome':
                welcomedAt = now();
                onStatus?.('connected');
                break;
            case 'error':
                onStatus?.('disconnected', `${frame.code}: ${frame.message}`);
                break;
            case 'listTools':
                sendTools(target);
                break;
            case 'call':
                handleCall(target, frame.id, frame.tool, frame.args);
                break;
        }
    }

    function scheduleReconnect() {
        if (stopped) {
            return;
        }
        if (welcomedAt !== null && now() - welcomedAt >= STABLE_AFTER) {
            delay = INITIAL_DELAY;
        }
        welcomedAt = null;
        reconnectTimer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, MAX_DELAY);
    }

    function connect() {
        reconnectTimer = null;
        onStatus?.('connecting');
        const current = new WebSocket(url);
        socket = current;
        current.onopen = () => {
            send(current, { type: 'hello', protocolVersion: PROTOCOL_VERSION, ...(token ? { token } : {}), device: { ...device, tools: registry.list() } });
        };
        current.onmessage = (event) => handleMessage(current, event.data);
        current.onclose = () => {
            if (socket !== current) {
                return;
            }
            socket = null;
            onStatus?.('disconnected');
            scheduleReconnect();
        };
        // the close that follows an error does the reconnecting
        current.onerror = (reason) => onStatus?.('error', typeof reason === 'string' ? reason : undefined);
    }

    return {
        start() {
            stopped = false;
            unsubscribe = registry.onChange(() => {
                if (socket && welcomedAt !== null) {
                    sendTools(socket);
                }
            });
            connect();
        },
        stop() {
            stopped = true;
            unsubscribe?.();
            if (reconnectTimer) {
                clearTimeout(reconnectTimer);
                reconnectTimer = null;
            }
            const current = socket;
            socket = null;
            current?.close();
            onStatus?.('stopped');
        },
        sendEvent(name, data) {
            if (socket && welcomedAt !== null) {
                send(socket, { type: 'event', name, data });
            }
        }
    };
}
