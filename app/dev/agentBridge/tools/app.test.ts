import { describe, expect, it, vi } from 'vitest';
import { createJournal } from '../journal';
import { appTools } from './app';

async function call(tools: ReturnType<typeof appTools>, name: string, ...args: unknown[]) {
    const entry = tools[name];
    return (typeof entry === 'function' ? entry : entry.handler)(...args);
}

describe('app tools', () => {
    it('describes the app and the device', async () => {
        const tools = appTools({ info: { name: 'demo', version: '1.2' }, device: async () => ({ os: 'iOS' }) });
        expect(await call(tools, 'app.info')).toEqual({ name: 'demo', version: '1.2', os: 'iOS' });
    });

    it('opens a screen through the hook of the app', async () => {
        const navigate = vi.fn();
        const tools = appTools({ navigate });
        expect(await call(tools, 'app.navigate', 'settings', { page: 2 })).toEqual({ navigated: 'settings' });
        expect(navigate).toHaveBeenCalledWith('settings', { page: 2 });
    });

    it('turns the animations on or off and puts them back on restore', async () => {
        let current = true;
        const animations = {
            set: async (enabled: boolean) => {
                const previous = current;
                current = enabled;
                return previous;
            }
        };
        const journal = createJournal();
        const tools = appTools({ animations, journal });
        expect(await call(tools, 'app.setAnimations', false)).toEqual({ was: true, now: false });
        expect(current).toBe(false);
        await journal.restore();
        expect(current).toBe(true);
    });

    it('waits for the frame to stop navigating and says how long it waited', async () => {
        const settleFrame = vi.fn(async (_timeoutMs: number) => {
            await new Promise((resolve) => setTimeout(resolve, 20));
        });
        const tools = appTools({ settleFrame });
        const result = (await call(tools, 'app.settle', 1500)) as { waitedMs: number };
        expect(settleFrame).toHaveBeenCalledWith(1500);
        expect(result.waitedMs).toBeGreaterThanOrEqual(15);
    });

    it('has no navigate tool when the app gave no hook', () => {
        expect(appTools()).not.toHaveProperty('app.navigate');
    });
});
