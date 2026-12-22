// What `utils/svelte/impl/svelte5.ts` imports from `svelte` and svelte-native 5, declared so the file also type-checks in an
// app on Svelte 4 / svelte-native 1.x. With Svelte 5 these merge into the real declarations.
import 'svelte';
import '@nativescript-community/svelte-native/transitions';

declare module 'svelte' {
    export function flushSync(fn?: () => void): void;
}

declare module '@nativescript-community/svelte-native/transitions' {
    export function fade(params?: any): any;
    export function transition(factory: (view: any) => any, options?: any): any;
}
