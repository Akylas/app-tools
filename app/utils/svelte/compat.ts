// What differs between Svelte 4 (svelte-native 1.x) and Svelte 5 (svelte-native 5, custom renderer), so the
// same app code runs on both. The Svelte 4 internals are required lazily: Svelte 5's `svelte/internal` throws
// when it is evaluated, which never happens on a Svelte 5 build.
import * as svelte from 'svelte';

declare const require: any;

/** Svelte 5 exports `mount`, Svelte 4 does not. Computed access keeps bundlers from checking the export. */
export const isSvelte5 = typeof (svelte as any)['mount'] === 'function';

/** Runs pending component updates now. */
export function flush() {
    if (isSvelte5) {
        (svelte as any)['flushSync']();
    } else {
        require('svelte/internal').flush();
    }
}

/** Under Svelte 4: Svelte's own scheduled flush. */
export function svelte4Internal(): { flush(): void; get_current_component(): any } {
    return require('svelte/internal');
}

/** The key svelte-native 5 reads to hand a handler the original event, not a CustomEvent wrapping it. */
export const forwardedEvent = Symbol.for('svelte-native.forwarded-event');
