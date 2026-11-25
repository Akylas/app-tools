import type { EventDispatcher } from 'svelte';

/** What differs between Svelte 4 (svelte-native 1.x) and Svelte 5 (svelte-native 5, custom renderer). */
export interface SvelteImpl {
    /** Runs pending component updates now. */
    flush(): void;
    /** Svelte 4 only: Svelte's own scheduled flush, which the flush guard wraps. */
    schedulerFlush?: () => void;
    /** Handlers get the event itself, not a CustomEvent wrapping it. */
    createEventDispatcher<EventMap extends Record<string, any> = any>(): EventDispatcher<EventMap>;
    /**
     * `transition:fade={{ duration: 300 }}`: Svelte 4 calls `fade(node, params)`, svelteNativePreprocess rewrites
     * the directive for Svelte 5 to `{@attach fade(params)}`.
     */
    fade: (...args: any[]) => any;
    slide: (...args: any[]) => any;
    scale: (...args: any[]) => any;
}
