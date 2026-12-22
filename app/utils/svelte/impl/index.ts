import type { SvelteImpl } from './types';

declare const require: any;

/**
 * Defined at build time (webpack DefinePlugin, and `define` for vitest) from the major version of the app's `svelte`.
 * The branch not taken is dropped with its `require`, so a build only contains the code of its own Svelte.
 */
const impl: SvelteImpl = __SVELTE5__ ? require('./svelte5').default : require('./svelte4').default;
export default impl;
