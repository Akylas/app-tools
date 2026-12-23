import { createRequire } from 'module';
import { resolve } from 'path';
import { type Plugin, defineConfig } from 'vitest/config';

// Run from the app root, which provides vitest: `npx vitest run --config tools/vitest.config.mts`
const appRoot = resolve(__dirname, '..');
const sharedRoot = resolve(__dirname, 'app');
const STUB_PREFIX = '\0stub:';

// Native packages and the platform-only `utils/ui` have no entry Node can load: give each one its own empty module, so a test can `vi.mock` it
function stubUnresolvable(): Plugin {
    const isStubbable = (id: string) => /^@(nativescript|nativescript-community|akylas)\//.test(id) || id.startsWith(resolve(sharedRoot, 'utils/ui'));
    return {
        name: 'stub-unresolvable',
        enforce: 'pre',
        async resolveId(id, importer, options) {
            if (!isStubbable(id)) {
                return null;
            }
            const resolved = await this.resolve(id, importer, { ...options, skipSelf: true }).catch(() => null);
            return resolved ?? STUB_PREFIX + id;
        },
        load(id) {
            return id.startsWith(STUB_PREFIX) ? 'export default {};' : null;
        }
    };
}

export default defineConfig({
    root: __dirname,
    plugins: [stubUnresolvable()],
    define: {
        // see app/utils/svelte/impl
        __SVELTE5__: parseInt(createRequire(resolve(appRoot, 'package.json'))('svelte/package.json').version, 10) >= 5
    },
    resolve: {
        alias: [
            { find: '~', replacement: resolve(appRoot, 'app') },
            { find: '@shared', replacement: sharedRoot }
        ]
    },
    test: {
        environment: 'node',
        include: ['app/**/*.test.ts']
    }
});
