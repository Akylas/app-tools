import { type AnimationsController, navigationAnimations } from '../animations';
import type { Journal } from '../journal';
import type { ToolEntry } from '../registry';

export interface AppToolsOptions {
    // name, id, version... of the app
    info?: Record<string, unknown>;
    // opens a screen of the app: the hook is the app's own (a route name, a component...)
    navigate?: (route: string, params?: unknown) => unknown;
    // what the device is, by default from @nativescript/core
    device?: () => Promise<Record<string, unknown>>;
    journal?: Journal;
    animations?: AnimationsController;
    // resolves when the frames are done navigating, or after timeoutMs
    settleFrame?: (timeoutMs: number) => Promise<void>;
}

async function nativeScriptDevice() {
    const { Device, Screen } = await import('@nativescript/core');
    const { widthDIPs, heightDIPs, scale } = Screen.mainScreen;
    return { os: Device.os, osVersion: Device.osVersion, model: Device.model, screen: { width: widthDIPs, height: heightDIPs, scale } };
}

const SETTLE_POLL_MS = 16;

// the frame has an executing context for as long as it navigates
async function nativeScriptSettle(timeoutMs: number) {
    const { Frame } = await import('@nativescript/core');
    for (let waited = 0; Frame && Reflect.get(Frame.topmost() ?? {}, '_executingContext') && waited < timeoutMs; waited += SETTLE_POLL_MS) {
        await new Promise((resolve) => setTimeout(resolve, SETTLE_POLL_MS));
    }
}

export function appTools({ info = {}, navigate, device = nativeScriptDevice, journal, animations = navigationAnimations, settleFrame = nativeScriptSettle }: AppToolsOptions = {}): Record<string, ToolEntry> {
    const tools: Record<string, ToolEntry> = {
        'app.info': {
            description: 'About the app and the device it runs on.',
            handler: async () => ({ ...info, ...(await device()) })
        },
        'app.settle': {
            description: 'Waits until the frame is not navigating anymore: (timeoutMs = 3000). Call it after app.navigate or app.back, the frame queues what it is given.',
            handler: async (timeoutMs = 3000) => {
                const started = Date.now();
                await settleFrame(timeoutMs);
                return { waitedMs: Date.now() - started };
            }
        },
        'app.setAnimations': {
            description: 'Optional fast mode: turns the animation of the page transitions on or off for every frame: (enabled). They are on, as in production, until this is called with false; bridge.restore turns them back on.',
            handler: async (enabled: boolean) => {
                const was = await animations.set(!!enabled);
                if (was !== undefined) {
                    journal?.record('app.setAnimations', () => animations.set(was));
                }
                return { was: was ?? null, now: !!enabled };
            }
        }
    };
    if (navigate) {
        tools['app.navigate'] = {
            description: 'Opens a screen of the app: (route, params?).',
            handler: async (route: string, params?: unknown) => {
                await navigate(route, params);
                return { navigated: route };
            }
        };
    }
    return tools;
}
