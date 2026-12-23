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
| `bridge.restore`, `bridge.pending` | undo what the agent changed, last first, and close the dialogs, popovers, sheets and modals opened since |

Your own tools are any function, JSON in and out; one with the name of a built-in replaces it. A tool that changes
state should register its undo in `bridge.journal`.

`startAgentBridge` options for the screen: `iconFonts` (font family → glyph → name, built by the app: oss-weather defines
it from its icon maps with `--env.agentBridge`), `dismissOverlay(view)` (closes a popover or a sheet the way the app does),
`extraRoots()` for a view the bridge does not find by itself.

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
