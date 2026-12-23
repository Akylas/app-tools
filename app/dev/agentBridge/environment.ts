import { Device } from '@nativescript/core';

export const DEFAULT_PORT = 8099;

export type Platform = 'ios' | 'android';

// an iOS simulator shares the network of the Mac. An Android device reaches it through `adb reverse tcp:8099 tcp:8099`
// (Deckhand does it): its own loopback, which the network security config of an app allows for cleartext, unlike 10.0.2.2
export function defaultHost() {
    return '127.0.0.1';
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
