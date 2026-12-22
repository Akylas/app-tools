// Svelte 5 (svelte-native 5, custom renderer). Only bundled when __SVELTE5__ is true, see ./index.ts.
import { createEventDispatcher, flushSync } from 'svelte';
import { easings, fade as nativeFade, transition as nativeTransition } from '@nativescript-community/svelte-native/transitions';
import type { SvelteImpl } from './types';

/** The key svelte-native 5 reads to hand a handler the original event, not a CustomEvent wrapping it. */
const forwardedEvent = Symbol.for('svelte-native.forwarded-event');

const impl: SvelteImpl = {
    flush: () => flushSync(),
    createEventDispatcher() {
        const dispatch = createEventDispatcher();
        return (type, event?, options?) => dispatch(type, { [forwardedEvent]: event }, options);
    },
    fade(params = {}) {
        return nativeFade({ easing: easings.easeInOutQuart, ...params });
    },
    slide({ delay = 0, duration = 400, easing = easings.easeInOutQuart, translation = 200, ...options } = {}) {
        return nativeTransition(() => ({ delay, duration, curve: easing, props: (progress) => ({ translate: { x: 0, y: (1 - progress) * translation } }) }), options);
    },
    scale({ delay = 0, duration = 400, easing = easings.easeInOutQuart, ...options } = {}) {
        return nativeTransition((view) => {
            const { scaleX, scaleY } = view;
            return { delay, duration, curve: easing, props: (progress) => ({ scale: { x: progress * scaleX, y: progress * scaleY } }) };
        }, options);
    }
};
export default impl;
