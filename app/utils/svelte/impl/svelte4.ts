// Svelte 4 (svelte-native 1.x). Only bundled when __SVELTE5__ is false, see ./index.ts.
import * as transitions from '@nativescript-community/svelte-native/transitions';
import type { SvelteImpl } from './types';

declare const require: any;
// `svelte/internal` and `asSvelteTransition` do not exist with Svelte 5: they are reached in a way that stays valid for its types
const { flush, get_current_component } = require('svelte/internal');
const asSvelteTransition = (transitions as any)['asSvelteTransition'];
const { easings } = transitions;

const impl: SvelteImpl = {
    flush,
    // by identity: the flush guard recognizes the scheduler's own callback
    schedulerFlush: flush,
    createEventDispatcher() {
        const component = get_current_component();
        return (type, event?) => {
            const callbacks = component.$$.callbacks[type];
            if (callbacks) {
                callbacks.slice().forEach((fn) => {
                    fn.call(component, event);
                });
            }
            return true;
        };
    },
    fade(node, { delay = 0, duration = 400, easing = easings.easeInOutQuart } = {}) {
        const opacity = node.nativeView.opacity;
        return asSvelteTransition(node, delay, duration, easing, (t) => ({ opacity: t * opacity }));
    },
    slide(node, { delay = 0, duration = 400, easing = easings.easeInOutQuart, translation = 200 } = {}) {
        return asSvelteTransition(node, delay, duration, easing, (t) => ({ translate: { x: 0, y: (1 - t) * translation } }));
    },
    scale(node, { delay = 0, duration = 400, easing = easings.easeInOutQuart } = {}) {
        const scaleX = node.nativeView.scaleX;
        const scaleY = node.nativeView.scaleY;
        return asSvelteTransition(node, delay, duration, easing, (t) => ({ scale: { x: t * scaleX, y: t * scaleY } }));
    }
};
export default impl;
