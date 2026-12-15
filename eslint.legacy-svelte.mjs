// Svelte 4 syntax we are migrating away from. One rule per syntax, so a ratchet counts each one separately.
const legacy = {
    'no-reactive-statement': ['SvelteReactiveStatement', 'Legacy `$:`. Use `$derived` for a value, `$effect` only for a real side effect.'],
    'no-export-let': ['ExportNamedDeclaration > VariableDeclaration[kind="let"]', 'Legacy `export let`. Declare props with `$props()`.'],
    'no-create-event-dispatcher': ['ImportSpecifier[imported.name="createEventDispatcher"]', 'Legacy `createEventDispatcher`. Take a callback prop (`onselect`) instead.'],
    'no-event-directive': ['SvelteDirective[kind="EventHandler"]', 'Legacy `on:` directive. Use an `onevent` attribute on elements and a callback prop on components.'],
    'no-slot': ['SvelteElement[name.name="slot"], SvelteAttribute[key.name="slot"]', 'Legacy slot. Use a `{#snippet}` and `{@render}`.'],
    'no-let-directive': [
        'SvelteDirective[kind="Let"]:not(SvelteElement[name.name="Template"] > SvelteStartTag > SvelteDirective)',
        'Legacy `let:`. Use a snippet parameter. `<Template let:item>` stays until svelte-native takes a `children` snippet.'
    ],
    'no-props-globals': ['Identifier[name=/^\\$\\$(props|restProps)$/]', 'Legacy `$$props` / `$$restProps`. Use `...rest` from `$props()`.'],
    'no-module-context': ['SvelteScriptElement > SvelteStartTag > SvelteAttribute[key.name="context"]', 'Legacy `context="module"`. Use `<script module>`, or move the logic to a `.ts` file.'],
    'no-svelte-component': ['SvelteElement[name.name="svelte:component"]', 'Legacy `<svelte:component>`. A component held in a variable is rendered directly: `<Component />`.'],
    'no-update-hooks': ['ImportSpecifier[imported.name=/^(beforeUpdate|afterUpdate)$/]', 'Legacy `beforeUpdate` / `afterUpdate`. Use `$effect.pre` / `$effect`.']
};

export default {
    meta: { name: 'legacy-svelte' },
    rules: Object.fromEntries(
        Object.entries(legacy).map(([name, [selector, message]]) => [
            name,
            {
                meta: { type: 'suggestion', schema: [], messages: { legacy: message } },
                create(context) {
                    return { [selector]: (node) => context.report({ node, messageId: 'legacy' }) };
                }
            }
        ])
    )
};
