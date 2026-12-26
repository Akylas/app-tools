---
paths:
    - "**/*.svelte"
---


Loaded when a `.svelte` file is read or edited. Conventions for the **stack**, not for any one app.
Nothing here encodes a directory layout — derive that per repo (see the `understand-project` skill).

## First: pin the versions, do not assume them

svelte-native pins the svelte major it supports. Writing for the wrong one produces code that will not
compile, and the failure mode is confusing. Check before writing:

```sh
node -p "require('svelte/package.json').version"
node -p "require('@nativescript-community/svelte-native/package.json').peerDependencies"
node -p "require('@nativescript/core/package.json').version" 2>/dev/null
```

**If svelte is 4.x, runes do not exist.** No `$state`, `$derived`, `$effect`, `$props`, `$bindable`,
no snippets/`{#snippet}`, no `onclick`-style event attributes. Use `export let`, `$:`, `on:` directives,
slots, and stores. Do not "modernize" toward svelte 5 syntax — svelte-native will not accept it until
its own peer dep moves.

Writing svelte 4 that is *cheap to migrate later* is still worth it, and costs nothing:

- Prefer **derived stores** over chains of `$:` statements that write to each other.
- Keep `$:` **pure**. A reactive block that performs side effects (creating native objects, firing
  network calls) and also writes back to its own dependency is the classic infinite-loop shape — it is
  the thing `svelte/infinite-reactive-loop` warns about, and suppressing that warning is a smell. Use an
  explicit store subscription with teardown instead.
- Avoid `$$restProps` in hot components; it invalidates every attribute when any prop changes.
- Avoid `<svelte:options accessors />` where a plain prop or an exported function would do.

## Svelte 5 (runes)

Starting a migration? Read [`../svelte5-migration.md`](../svelte5-migration.md) first.

Applies when svelte is 5.x. The app is migrated in legacy mode first and then component group by
component group, so both syntaxes coexist for a while. Two rules follow:

- **Touching a component migrates it.** Never add legacy syntax to new code, and never leave a file
  half-migrated: a component either uses runes or does not.
- **The ratchet only goes down.** `yarn lint:ratchet` runs [`eslint.ratchet.config.mjs`](../../eslint.ratchet.config.mjs)
  (syntax-only, cheap) against `eslint-suppressions.json`. A new violation fails, and so does a fixed one
  that is still listed: after migrating a file run `yarn lint:ratchet --prune-suppressions` and commit it.

| Legacy (flagged by `svelte-native/*`, the plugin of `@nativescript-community/svelte-native/eslint`) | Use |
| --- | --- |
| `$: value = ...` | `const value = $derived(...)` (`$derived.by` for a block) |
| `$: { side effect }` | `$effect(() => {...})`, only for a real side effect |
| `export let x` | `const { x }: Props = $props()` |
| `createEventDispatcher`, `on:select` on a component | callback prop `onselect` |
| `on:tap` on an element or a component | `ontap` attribute / prop |
| `<slot>`, `slot=`, `let:item` | `{#snippet}` + `{@render}` |
| `$$props`, `$$restProps` | `...rest` from `$props()` |
| `<script context="module">` | `<script module>`, or better a `.ts` file |
| `<svelte:component this={x}>` | `<X />` |
| `beforeUpdate`, `afterUpdate` | `$effect.pre`, `$effect` |

How to write each:

- **A value is `$derived`, never an `$effect` that assigns state.** `$derived` only notifies when the
  value really changed, so an `$effect` that reads it re-runs less than the old `$:` block did.
- **Split a `$:` block that computes a value and also acts.** Compute with `$derived`, then act in an
  `$effect` that reads the derived value (`void topHeight; collectionView?.nativeView?.refresh();`). An
  `$effect` must read what it depends on: with no read, it runs once.
- **`$effect` is for side effects only** (native calls, timers, listeners). Return the cleanup.
- **Narrow store subscription:** `const { colorX } = $derived($colors)` replaces
  `let { colorX } = $colors; $: ({ colorX } = $colors)`. Each field is its own derived, so a change to
  another field does not touch it.
- **Stores stay for app-wide state** (units, theme, window insets): plain `.ts`, services and workers
  read them with `get()`. Read them in components with `$store`. Use runes for state a component owns
  (`$state`), and a `*.svelte.ts` file for state shared by a few components. Do not use runes in a plain `.ts`.
- **Props and callbacks.** Type props with a `Props` interface or an inline type. Name a callback after
  the event, lowercase: `onselect`, `onradar`. `$bindable` only when the parent really owns the value. Destructure `$props()` with `const` (ESLint `prefer-const`); `let` only for a prop the component reassigns or binds.
- **Native events through a component are plain props.** A component whose root is a native element takes the
  rest of its props (`...rest`) and spreads them on it: `<IconButton ontap={...} onlongPress={...} />` then needs no
  dispatcher and no `on:tap` forward. A custom event is a callback prop named after it (`onradar`, `onopen`).
  Guard a conditional listener with `ontap={enabled ? ontap : undefined}`, not a spread.
- **Snippets, not slots.** Annotate the parameter of a `<Template>` snippet with its item type
  (`{#snippet children({ item }: TemplateItem<Row>)}`): `item` is `any` otherwise. `<Template let:item>`
  stays allowed until svelte-native's `Template` takes a `children` snippet.
- **Module logic goes to `.ts`.** A `.svelte` file cannot be imported by tests; a `<script module>` is only for
  a tiny type or constant used by that component alone.
- **Keyed `{#each}`.** `svelte/require-each-key` is on: key by a stable id, not the index.

The ratchet also counts three TypeScript rules from [`principles.md`](../principles.md): no `!`, no `as`
casts (`as const` is fine), no single-letter names.

## Reactivity and rendering cost

NativeScript renders **real native views** — there is no virtual DOM to absorb sloppy invalidation, so
a wasted update is a real layout/draw pass.

- **Rebuilding an array of config objects in a `$:` block re-renders whatever consumes it**, because the
  array identity changes even when nothing meaningful did. If a consumer reacts to identity by
  invalidating a canvas or relayouting a list, every unrelated dependency tick pays for a full redraw.
  Build such lists from `derived` stores keyed on what actually matters.
- The narrow-subscription idiom `let { colorX } = $store; $: ({ colorX } = $store);` exists to avoid
  re-running everything when one field of a big store object changes. Keep it where you find it on
  svelte 4; on svelte 5 write `const { colorX } = $derived($store)`.
- Prefer `visibility="collapse"` over conditional blocks for things that toggle frequently — remounting
  a native view is far more expensive than hiding it. Conversely, use `{#if}` for genuinely rare or
  heavy subtrees so they are never constructed.
- Lazy-load heavy screens with `await import(...)` and `<svelte:component>`; a static import puts the
  whole subtree on the startup path.

## Layouts

Layouts are declarative:

- Sizes are constants, `%`, `auto` or star rows/columns. Never compute a size in JS from a measured view (e.g. the height of another block), from image dimensions or ratios: that needs a second render pass and makes the screen jump. The only measure allowed is the height of the page itself.
- One layout per case (with/without code, with/without photos...). The content fits its slot: an image sizes itself (`aspectFit`, centered, `aspectRatio` from the data) and keeps its own rounded corners.
- Simplify: one `label` with `span`s (and a `\n`) instead of a stack of labels.
- No `{#if __IOS__}` / `{#if __ANDROID__}` around markup in templates. Share the markup and style the platform difference with CSS (`app.ios.scss` / `app.android.scss`), `ios:` / `android:` prefixed attributes, or a variant name both platforms map (`ui-button`: `contained`, `flat`, `text`, `outline`). A platform ternary is fine in a script.

## Build-time flags

Apps in this family inject compile-time constants via webpack `DefinePlugin` (`PRODUCTION`, `DEV_LOG`,
`__ANDROID__`, `__IOS__`, feature flags, …). They are **literals at build time**, so `if (__ANDROID__)`
is dead-code-eliminated rather than branched.

- Read the real list from the webpack config and the ambient declarations (`typings/*.d.ts`) — do not
  guess a flag name.
- **Always gate logging behind the debug flag** (`DEV_LOG && console.log(...)`). Ungated logs ship, cost
  string formatting on every call, and leak internals.
- Never put a flag check behind a runtime indirection that defeats elimination.

## Platform splits

Platform-specific code goes in `.android.ts` / `.ios.ts` next to a shared `.common.ts`, resolved by the
bundler, with a `.d.ts` declaring the shared surface. Prefer this over `if (__ANDROID__)` when the whole
implementation differs; prefer the inline flag for a couple of lines.

When touching one platform, check whether the sibling needs the same change — a split file is exactly
where the two silently drift.

## Native objects have lifetimes

Views, layers, datasources, decoders, bitmaps and listeners are backed by native objects.

- Anything registered in `onMount` (application events, service listeners, native callbacks) must be
  unregistered in `onDestroy`. A missed `off()` keeps the whole component graph alive.
- Watch for **symmetry bugs**: `on(...)` in mount paired with `on(...)` again in destroy instead of
  `off(...)` is a common and near-invisible typo. Read both halves together.
- Replacing a native object usually means disposing the old one explicitly; garbage collection on the JS
  side does not free the native peer promptly.
- Objects captured by a closure that outlives the view (a translation function driven by a gesture, a
  native listener) keep operating after the view is gone — reset or detach them on teardown.

## Types

- These apps typically depend on **forks** of the NativeScript packages (scoped differently from
  upstream). Prefer the typings in `node_modules/` over published docs, which describe upstream.
- Hand-assembled context/singleton objects are frequently built with `as any`, which switches off all
  checking of whether the object matches its declared interface. Treat such an interface as
  **documentation, not a guarantee**: verify against the implementation, and when you correct one of
  these types expect the newly honest type to surface real errors elsewhere.
- Prefer narrowing (`instanceof`, type guards) over `as` casts when reaching for a subclass member.

## Review checklist

- [ ] No runes / svelte-5-only syntax when the project is on svelte 4; no new legacy syntax when it is on svelte 5 (`yarn lint:ratchet`)
- [ ] No side-effecting `$:` block that writes back to its own dependency
- [ ] Every `console.log` gated behind the debug flag
- [ ] Every `on(...)`/listener registration has a matching removal on destroy
- [ ] Platform siblings (`.android` / `.ios`) kept in step
- [ ] No size computed in JS from a measured view or image; no `{#if __IOS__}` around markup
- [ ] No new `as any` on a shared interface; narrow instead
- [ ] Frequently toggled views use `visibility`, heavy rare ones use `{#if}` + lazy import
