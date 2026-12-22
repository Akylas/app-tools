import { Device } from '@nativescript/core';
import type { WebSocketConstructor } from './transport';

export const DEFAULT_PORT = 8099;

export type Platform = 'ios' | 'android';

// an Android emulator reaches the host as 10.0.2.2, an iOS simulator shares its network
export function defaultHost(platform: Platform) {
    return platform === 'android' ? '10.0.2.2' : '127.0.0.1';
}

export function currentPlatform(): Platform {
    return Device.os === 'Android' ? 'android' : 'ios';
}

export function simulatorUdid(): string | undefined {
    if (typeof NSProcessInfo === 'undefined') {
        return undefined;
    }
    const udid = NSProcessInfo.processInfo.environment.objectForKey('SIMULATOR_UDID');
    return typeof udid === 'string' ? udid : undefined;
}

export function randomId() {
    return Array.from({ length: 4 }, () =>
        Math.floor(Math.random() * 0x100000000)
            .toString(16)
            .padStart(8, '0')
    ).join('');
}

function isWebSocketConstructor(value: unknown): value is WebSocketConstructor {
    return typeof value === 'function';
}

export function globalWebSocket(): WebSocketConstructor {
    const candidate: unknown = Reflect.get(globalThis, 'WebSocket');
    if (!isWebSocketConstructor(candidate)) {
        throw new Error('agent-bridge: no global WebSocket, pass `WebSocket` in the options (see tools/agents/agent-bridge.md)');
    }
    return candidate;
}
