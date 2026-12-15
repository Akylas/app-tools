// Syntax-only rules for the svelte 5 migration. No type information, so it is cheap enough for CI.
// Existing violations are recorded in `eslint-suppressions.json` (ESLint bulk suppressions): a count can only go down.
//   lint:    eslint -c eslint.ratchet.config.mjs --suppressions-location eslint-suppressions.json app map
//   shrink:  add --prune-suppressions after fixing violations
//   accept:  add --suppress-all (only when adding a rule, never to hide a new violation)
import { globalIgnores } from 'eslint/config';
import eslintPluginSvelte from 'eslint-plugin-svelte';
import svelteParser from 'svelte-eslint-parser';
import tseslint from 'typescript-eslint';
import legacySvelte from './eslint.legacy-svelte.mjs';

const legacyRules = Object.fromEntries(Object.keys(legacySvelte.rules).map((name) => [`legacy-svelte/${name}`, 'error']));

export default [
    { linterOptions: { reportUnusedDisableDirectives: 'off' } },
    globalIgnores(['**/node_modules/**', '**/platforms/**', '**/dist/**', '**/build/**', '**/docs/**', '**/vendor/**', '**/hooks/**', '**/App_Resources/**', 'app/assets/**']),
    {
        files: ['**/*.ts', '**/*.svelte'],
        plugins: { '@typescript-eslint': tseslint.plugin },
        languageOptions: { parser: tseslint.parser, sourceType: 'module' },
        rules: {
            '@typescript-eslint/no-non-null-assertion': 'error',
            '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
            'id-length': ['error', { min: 2, properties: 'never', exceptions: ['_'] }]
        }
    },
    {
        files: ['**/*.svelte'],
        plugins: { svelte: eslintPluginSvelte, 'legacy-svelte': legacySvelte },
        languageOptions: { parser: svelteParser, parserOptions: { parser: tseslint.parser }, sourceType: 'module' },
        rules: {
            ...legacyRules,
            'svelte/require-each-key': 'error',
            'svelte/no-unused-svelte-ignore': 'error'
        }
    }
];
