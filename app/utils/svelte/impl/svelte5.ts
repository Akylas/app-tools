// Svelte 5 (svelte-native 5, custom renderer). Only bundled when __SVELTE5__ is true, see ./index.ts.
import * as svelte from 'svelte';
import * as transitions from '@nativescript-community/svelte-native/transitions';
import type { SvelteImpl } from './types';

// svelte-native 5's API, reached in a way that stays valid for the Svelte 4 types
const { easings } = transitions;
const nativeFade = Reflect.get(transitions, 'fade');
const nativeTransition = Reflect.get(transitions, 'transition');
/** The key svelte-native 5 reads to hand a handler the original event, not a CustomEvent wrapping it. */
const forwardedEvent = Symbol.for('svelte-native.forwarded-event');

const impl: SvelteImpl = {
    flush: () => Reflect.get(svelte, 'flushSync')(),
    createEventDispatcher() {
        const dispatch = Reflect.get(svelte, 'createEventDispatcher')();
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
