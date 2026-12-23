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
}

async function nativeScriptDevice() {
    const { Device, Screen } = await import('@nativescript/core');
    const { widthDIPs, heightDIPs, scale } = Screen.mainScreen;
    return { os: Device.os, osVersion: Device.osVersion, model: Device.model, screen: { width: widthDIPs, height: heightDIPs, scale } };
}

export function appTools({ info = {}, navigate, device = nativeScriptDevice, journal, animations = navigationAnimations }: AppToolsOptions = {}): Record<string, ToolEntry> {
    const tools: Record<string, ToolEntry> = {
        'app.info': {
            description: 'About the app and the device it runs on.',
            handler: async () => ({ ...info, ...(await device()) })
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
