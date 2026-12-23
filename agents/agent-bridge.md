# In-app agent bridge (development builds only)

A small client inside the app that lets an agent read the screen as text, press, set values, read and write settings and
call the app's own functions, without tapping through the UI or taking screenshots. It speaks the app ↔ daemon
protocol v1 of [agent-bridge](https://github.com/avas-app/agent-bridge), so Deckhand or `npx @avasapp/agent-bridge daemon`
can be the other end. Code: `app/dev/agentBridge/`.

## Enable it in an app

1. `app.webpack.config.js`: `const { defineAgentBridge } = require('./tools/scripts/agentBridge');`, then add
   `__AGENT_BRIDGE__: defineAgentBridge(env)` to the defines (next to `DEV_LOG`).
2. Start it from `main.ts`, with a WebSocket (NativeScript has no global one) and the app's own tools:

    ```ts
    if (__AGENT_BRIDGE__) {
        import('@shared/dev/agentBridge').then(({ startAgentBridge }) => startAgentBridge({ name: 'my-app', WebSocket, tools: { 'my.openSettings': () => navigate(Settings) } }));
    }
    ```

3. `ns run ios|android --env.agentBridge`, with the daemon listening on port 8099. The app dials `127.0.0.1` (default):
   an iOS simulator shares the network of the Mac; an Android emulator or phone needs `adb reverse tcp:8099 tcp:8099`
   (Deckhand does it). `10.0.2.2` would need cleartext traffic allowed by the app's network security config.

## Tools

| | |
| --- | --- |
| `screen.snapshot({ all?, maxDepth? })` | one line per useful view: `@ref Class #id "text" [x,y,w,h] flags`; refs are valid until the next snapshot. The text is the accessibility label, the text, the formatted text, the html or the spans of a `CanvasLabel`; the glyphs of an icon font show as `[mdi-heart]` with `iconFonts`. Dialogs, popovers, bottom sheets and modals are listed after the page |
| `screen.findText(text)` | the snapshot lines whose text or id has it |
| `screen.press(target)` / `screen.longPress(target)` | `@ref`, id or text. Like a finger: refused (with the reason, and the covering view) for a view that is detached, hidden, disabled, without size or covered at its centre. On Android a real touch (down, hold, up) goes through the window of the view; on iOS the tap or long press reaches the observers of the nearest view that listens. Waits for the page transition before, and for the dialog or page it started after |
| `screen.setValue(target, value)` | Switch, CheckBox, Slider, SegmentedBar, text fields; undone by `bridge.restore` (not for a view that is gone: set the setting back) |
| `screen.scroll(target?, { direction, amount } \| { to } \| { index })` | ScrollView, and lists with `scrollToIndex` |
| `screen.waitFor(target, { timeoutMs?, gone? })` | until a view is there (or gone) |
| `settings.list(query?) / get / set(key, value, { restoreTo? }) / remove` | `ApplicationSettings`; the app hears of a change as of any change of its store. Changes are undone by `bridge.restore`; a key that did not exist is removed, or set to `restoreTo` when the app does not hear of a removal |
| `app.info`, `app.navigate` | `navigate` only with a `navigate` hook of the app |
| `app.setAnimations(enabled)` | **opt-in fast mode.** Page transitions animate as in production until it is called with `false` (they become a 1 ms fade for every frame); `bridge.restore` turns them back on. Not called by the bridge itself. The rest of the animations (window animation scale on Android) is for `adb shell settings put global window_animation_scale 0` |
| `bridge.restore`, `bridge.pending` | undo what the agent changed, last first, and close the dialogs, popovers, sheets and modals opened since |

Your own tools are any function, JSON in and out; one with the name of a built-in replaces it. A tool that changes
state should register its undo in `bridge.journal`.

`startAgentBridge` options for the screen: `iconFonts` (font family → glyph → name, built by the app: oss-weather defines
it from its icon maps with `--env.agentBridge`), `dismissOverlay(view)` (closes a popover or a sheet the way the app does),
`extraRoots()` for a view the bridge does not find by itself.

## Speed

The tools themselves take 1–15 ms; what a UI flow spends its time on is the app: page transitions (200–800 ms each,
iOS is the slow one), a dialog closing, and the app reacting to a setting. A press right after a page change is lost when
it comes less than 500 ms after the navigation that opened the page: the `navigate` helper of the apps is throttled
(`tools/app/utils/svelte/ui.ts`), whatever the animation. A press waits for that gap, so a UI-level flow costs at least
500 ms per page change; `app.navigate` and `app.back` are not throttled. `bridge.restore` waits for the overlays it
closes on their unload events, 300 ms at most in all (the rest of its time is the app reacting to the settings it puts
back).

Flows in `e2e/flows`: `weather-tour` presses through the screens, `state-only` never presses through the navigation UI
(`settings.set`, `app.navigate`, the `ui.*` tools, state read back with `app.state` and `settings.get`).
`BRIDGE_FLOW_ANIMATIONS=off` runs either with the opt-in fast mode. Measured on an Android emulator and an iOS simulator
(two runs each, seconds, animations as in production / animations off):

| | Android | iOS |
| --- | --- | --- |
| `weather-tour` (UI) | 7.8 / 7.8 | 10.5 / 9.4–9.8 |
| `state-only` | 2.9 / 2.3 | 5.4–5.5 / 3.5 |
| the UI tour with `agent-device`, as a script | 15.1–15.5 | 14.5 (the other run failed) |

A state-level flow is where a large factor is realistic (5–6.5x against `agent-device` on Android, 2.7x on iOS, 4x with
the animations off); a UI-level one is bounded by the throttle and the animations of the app (1.4–2x).

## Cost

What an agent reads and writes for the same ~18 steps, in characters of commands and outputs (approx tokens =
characters / 4). Measured by replaying the steps through the CLI and with the `agent-device` script;
no model was involved.

| Scenario | Android calls | Android chars (≈ tokens) | iOS calls | iOS chars (≈ tokens) |
| --- | --- | --- | --- | --- |
| `agent-bridge run <flow>`, UI tour | 1 | 1.9 k (0.5 k) | 1 | 2.0 k (0.5 k) |
| `agent-bridge run <flow>`, state-only | 1 | 2.1 k (0.5 k) | 1 | 2.1 k (0.5 k) |
| agent + bridge, snapshot after every action, UI tour | 34 | 35.3 k (8.8 k) | 36 | 47.2 k (11.8 k) |
| agent + bridge, snapshot after every action, state-level | 41 | 23.4 k (5.8 k) | 41 | 27.0 k (6.7 k) |
| agent + bridge, targeted checks only, UI tour | 20 | 4.0 k (1.0 k) | 21 | 4.7 k (1.2 k) |
| agent + bridge, targeted checks only, state-level | 33 | 4.8 k (1.2 k) | 33 | 4.8 k (1.2 k) |
| agent + `agent-device`, UI tour (snapshot before every action) | 42 | ≈ 20.0 k (5.0 k) | 42 | ≈ 57.4 k (14.3 k) |

Caveats: the `agent-device` figures are the script of the tour (commands counted at ~20 characters each); it cannot set
a setting or navigate by route, so it has no state-level scenario and checks only what is on screen. On iOS it needed a
screenshot for the popover rows and the theme dialog, which are not in its tree: a screenshot costs tokens that are not
counted here. Deckhand's `view_tree` + `tap_view` were not run (Deckhand was not started): the `agent-device` figures are
the proxy. "Targeted checks only" is an agent that knows the screen and reads back just what it asserts; the full
snapshot is bigger than an accessibility snapshot because it lists the canvas views of the lists.

Conclusion: with a model in the loop the bridge is not cheaper than `agent-device` if it snapshots after every action
(1.8x more characters on Android, 0.8x on iOS); it is 5–12x cheaper when it reads only what it asserts, because it
addresses views by id, text or icon name and reads settings and state directly. The large saving is the flow file:
about 2 k characters for a whole run, which needs no model at all: 10–25x less than the same tour in the loop with
snapshots, and 2x less than the lean loop.

## Never in production

- Everything is behind the build-time flag `__AGENT_BRIDGE__`, `false` unless `--env.agentBridge`. The only entry is the
  dynamic `import()` inside `if (__AGENT_BRIDGE__)`: with `false`, webpack drops the branch and never emits the chunk
  (checked on a real build: no chunk and no bridge string in development or production).
- `defineAgentBridge(env)` throws when `--env.agentBridge` comes with `--env.production`; pass
  `{ releaseFlags: ['production', 'adhoc'] }` for the other release flags of the app.
- CI: `node tools/scripts/assert-no-agent-bridge.mjs <bundle, folder, .apk, .aab or .ipa>` fails when the sentinel string
  of the bridge is in the build.
- Security model: the app dials out, nothing listens. The default hosts are loopback and the emulator's host alias, a
  `token` makes the daemon refuse other clients. The tools run with the app's own rights: it is a development tool.

## Limits

- Text drawn in an `onDraw` callback (charts, custom canvases, the daily rows of oss-weather) is not a view or a shape:
  it is not in the snapshot. Expose the data behind it with an app tool, or take a screenshot. `CanvasLabel` spans are read.
- A native confirm or alert made of text only (`confirm()`, `alert()` without a view) is not a NativeScript view either:
  the device tool answers it.
- iOS has no way to inject a touch from inside the app: `screen.press` and `longPress` call the handlers of the view.
  Android dispatches a real `MotionEvent`.
- `screen.setValue` sets the view, a row of a list can be reused for another one: prefer `settings.set` for a setting.
- `settings.get` without a type guesses it, which iOS does badly: give the type.
- A dialog being dismissed ignores a back press on iOS: a press in a dialog or a popover is followed by a pause.
