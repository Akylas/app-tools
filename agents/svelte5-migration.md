# Migrating an app from Svelte 4 to Svelte 5 (runes)

Playbook from the oss-weather migration. The syntax rules live in [`rules/svelte.md`](rules/svelte.md); this file is the
order of work, the decisions that were taken and the traps that cost time. Read it before starting the next app.

## 1. Order of work

Everything below the app has to be on Svelte 5 first, otherwise the app cannot even compile its templates.

1. **svelte-native** (`@nativescript-community/svelte-native` 5.x): custom renderer, JSX typings, `Template`, the eslint plugin.
2. **Plugins that ship a svelte binding** (`ui-collectionview`, `ui-pager`, `ui-popover`, `ui-bottomsheet`...): each has a `svelte5/` entry. Check
   the published tarball before writing a PR, most of them are already released:
   `npm view @nativescript-community/<plugin> dist.tarball | xargs curl -s | tar tz | grep svelte5/`.
3. **`tools`** (this submodule): `__SVELTE5__` picks the Svelte 4 or 5 implementation at build time, so an app still on Svelte 4 keeps building.
4. **The app**.

While the lower layers are in review, link them with `portal:` in the app's `resolutions` and build them locally. Before the app's PR can pass CI,
swap every `portal:` for a released version. A `rc` release can lack things the branch has (a subpath export such as `svelte-native/eslint`,
typings): after bumping, run `svelte-check`, the ratchet and a test run before trusting it. Also run `npm ci` in a library before releasing it:
a dependency added to `package.json` without the lock file fails the release workflow.

## 2. How to run the migration in the app

1. **Bump svelte first, change nothing else.** Svelte 5 compiles Svelte 4 syntax (legacy mode), so the app keeps working. Use the latest 5.x: 5.59.0 has
   a bug that crashes the app with `Cannot read properties of null (reading 'schedule')` (untracked writes during a layout change), fixed in 5.61.1.
2. **Add the ratchet before migrating.** `yarn lint:ratchet` (`tools/eslint.ratchet.config.mjs` + `eslint-suppressions.json`) lists every legacy
   construct and every `!`, `as`, one letter name. It may only go down: after each group run `yarn lint:ratchet --prune-suppressions`. List all
   violations with an empty suppressions file (`echo '{}' > /tmp/empty.json`, `--suppressions-location /tmp/empty.json`). Cover every source folder
   (app, embedded web apps, widget plugins), an uncovered folder hides its debt.
3. **Migrate by group, one commit per group, check each on a device**: leaf components, then the big pages, then charts and cells, then pages, then
   `.ts` files for the TypeScript rules. A component either uses runes or does not, never half.
4. **Run both platforms after each group**, not at the end. Type checking and tests pass on code that crashes at startup (see section 4).

## 3. Decisions taken

- **Events are props.** `createEventDispatcher` and `on:tap` forwarding go away: a component takes `ontap`, `onselect`... as callback props and spreads the
  rest on its root native element (`{...rest}`). Guard a conditional listener with `ontap={enabled ? ontap : undefined}`.
- **Lists use a typed component, not `<Template>` by hand.** `<CollectionView>` / `<Pager>` take `children` (default template) and `template_<key>`
  snippets; `item` and `index` are inferred from `items`, no `{ item }: { item: Row }` annotations. The element attributes are typed from one
  `*Properties` interface of the plugin, so the app needs no typings of its own.
- **Values are `$derived`, effects are only for side effects.** A `$:` that computed a value becomes `const x = $derived(...)`; a `$:` that
  computed and acted is split: derive, then an `$effect` that reads the derived value. An effect that writes state it also reads loops forever
  (`effect_update_depth_exceeded`): make the value derived, or write inside `untrack` without reading it.
- **`bind:this` refs read inside an effect are `$state.raw`** (a native element is not meant to be proxied). Components expose their element with a
  `$bindable()` prop (`bind:element`) instead of `export let` accessors.
- **State shared by several instances, or native listeners, goes to a `.ts` file** (a module-level cache, a catalog loader). Per-instance state in each
  component multiplies listeners and requests. The radar catalog (`RadarCatalog.ts`) is an example.
- **Stores stay for app-wide state** (units, theme, insets), read with `$store`; narrow reads with `const { colorX } = $derived($colors)`.
- **Logic out of the template**: constants, paints, row sizing go to a `.ts` next to the component (`WindyChart.ts`, `HourlyItemStyle.ts`) so it can be
  tested and so there is no `<script module>`.
- **Generated code is fixed at the generator.** The widget views are generated from JSON layouts: change `nativescript-svelte-generator.ts`, its test
  and regenerate (`yarn generate:ns` in the plugin), never edit the output.
- **TypeScript rules, without escape hatches.** Replace `as` by `instanceof`, a type guard, a typed variable (`const event: SomeEventData = {...}`), a
  typed request list, `Reflect.get` for a member that depends on the version. Keep an `as any` and suppress it only when the types really disagree
  (two packages declaring the same `Pointer`, a layer type the library does not declare). Do not remove one in native glue code, see section 4.
- **Embedded web apps are apps too.** The map (`map/`) is a separate Svelte app with its own build; it needs `mount(App, { target })`, and its output
  folder is git-ignored, so rebuild it in every checkout.
- **A library that dispatches events with `createEventDispatcher`** (`svelte-range-slider-pips`, all versions) keeps `on:change`; suppress that
  one ratchet entry, there is no callback prop to switch to.

## 4. Traps (symptom, cause, fix)

| Symptom | Cause | Fix |
| --- | --- | --- |
| Startup crash on Android, `Class "...OnBackPressedCallback" not found` | The Android build creates the Java class from the literal `Class.extend('name', {...})` call it finds in the source. Wrapping the call in a helper (to drop an `as any`) hides it | Keep the literal call. After the fix, rebuild native: `ns run android --clean`, a JS sync does not regenerate the class |
| iOS crash `NSInternalInconsistencyException: data source returned nil when asked to provide a cell` | A JS exception inside `cellForItemAtIndexPath` makes the runtime return `nil`; the real error is hidden. Here: `state_unsafe_mutation`, because a layout request (radar toggle) rebound a cell while Svelte was running a block effect | To see it, wrap `collectionViewCellForItemAtIndexPath` in a `try/catch` that logs. Fixed in svelte-native (`TemplateProps.update` runs `untrack`) |
| `effect_update_depth_exceeded` when opening a page | An `$effect` writes state and reads it back | Derive the value; see section 3 |
| A chart drawn empty on iOS, fine on Android | No explicit axis range | Set `axisMinimum` / `axisMaximum` explicitly |
| `component_api_invalid_new` | `new App({ target })` in a web app entry | `mount(App, { target })` |
| Compile error on `{@const}` | It must be an immediate child of `{#if}`, `{#each}` or a snippet, not of an element | Move it up one level |
| `svelte-check` reports hundreds of "No overload matches" | The installed svelte-native lacks the JSX typings (lowercase and `ios:` attributes) | Use a release that has them |
| iOS build `no such module 'DTCoreText'` | `platforms/ios/Podfile` lost its plugin pods after an interrupted build | `ns prepare ios`, then run again |
| `ns run` exits when the app crashes | It follows the process | Read the log, fix, restart it |
| `yarn install` fails at the link step with a `ui-core` conflict | A `portal:` plugin wants a newer dependency than the app pins | Align the pin; for a single bump, keep only that package's hunks in `yarn.lock` |

## 5. Verification

- `yarn svelte-check` (0 errors, 0 warnings), `yarn lint:ratchet`, `yarn test`.
- Run **iOS and Android**. Walk: main page, a day page, the chart page, every settings page, each bottom sheet and popover, the widget config and its
  colour picker, the map, and toggle anything that changes a cell's height (radar widget) several times quickly.
- Check the dev log for `Fatal`, `state_unsafe_mutation`, `effect_update_depth_exceeded` and Android's `logcat` for `FATAL`.
- Pages behind a flag (a debug-only widgets gallery, an opt-in provider page) are easy to forget: enable them and open them.
- Driving the simulator: use `agent-device`; on Android screenshots are 1080x2400 and the coordinates in the displayed image need a factor 1.2.

## 6. Checklist for the next app

- [ ] Plugins and svelte-native released on Svelte 5, no `portal:` left, `npm ci` green in each
- [ ] svelte >= 5.61.1, legacy mode still compiles, app runs
- [ ] Ratchet in place and covering every source folder
- [ ] Groups migrated in order, one commit and one device check each
- [ ] Lists on `<CollectionView>` / `<Pager>`, events as props
- [ ] Generators, embedded web apps and widget code migrated too
- [ ] `.ts` files: no `!`, `as` or one letter names, except documented native glue
- [ ] Both platforms walked, logs clean
