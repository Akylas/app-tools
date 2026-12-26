import { beforeEach, describe, expect, it, vi } from 'vitest';
import { navigationAnimations } from './animations';

const core = vi.hoisted(() => ({ Frame: { defaultTransition: { name: 'slide', duration: 300 } } as { defaultTransition: unknown } | undefined }));
vi.mock('@nativescript/core', () => core);

beforeEach(async () => {
    core.Frame = { defaultTransition: { name: 'slide', duration: 300 } };
    await navigationAnimations.set(true);
    core.Frame = { defaultTransition: { name: 'slide', duration: 300 } };
});

describe('navigationAnimations', () => {
    it('makes the transitions of every frame instant, then gives the default transition back', async () => {
        expect(await navigationAnimations.set(false)).toBe(true);
        expect(core.Frame?.defaultTransition).toEqual({ name: 'fade', duration: 1 });
        expect(await navigationAnimations.set(false)).toBe(false);
        expect(await navigationAnimations.set(true)).toBe(false);
        expect(core.Frame?.defaultTransition).toEqual({ name: 'slide', duration: 300 });
    });

    it('does nothing when there is no frame class', async () => {
        core.Frame = undefined;
        expect(await navigationAnimations.set(false)).toBeUndefined();
    });
});
