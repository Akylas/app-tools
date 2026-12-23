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
| `screen.snapshot({ all?, maxDepth? })` | one line per useful view: `@ref Class #id "text" [x,y,w,h] flags`; refs are valid until the next snapshot |
| `screen.findText(text)` | the snapshot lines whose text or id has it |
| `screen.press(target)` / `screen.longPress(target)` | `@ref`, id or text; sends the `tap` / `longPress` event to the nearest view that listens |
| `screen.setValue(target, value)` | Switch, CheckBox, Slider, SegmentedBar, text fields; undone by `bridge.restore` |
| `screen.scroll(target?, { direction, amount } \| { to } \| { index })` | ScrollView, and lists with `scrollToIndex` |
| `screen.waitFor(target, { timeoutMs?, gone? })` | until a view is there (or gone) |
| `settings.list(query?) / get / set / remove` | `ApplicationSettings`; changes are undone by `bridge.restore` |
| `app.info`, `app.navigate` | `navigate` only with a `navigate` hook of the app |
| `bridge.restore`, `bridge.pending` | undo what the agent changed, last first |

Your own tools are any function, JSON in and out; one with the name of a built-in replaces it. A tool that changes
state should register its undo in `bridge.journal`.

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

- A native alert or dialog is not under the page: an app lists its content with the `extraRoots` option (oss-weather: `app/dev/agentTools.ts`). Popovers are not listed yet.
- A row drawn with spans or an icon font gives its text or a glyph: icons are private-use characters.
- Text drawn on a canvas (`CanvasLabel`, charts) is not a view: it is not in the snapshot. Use a screenshot.
- `screen.press` sends the event, it does not touch the screen: a view covered by another one still gets it. A real touch
  is the device tool's.
- `settings.set` writes the store, an app that reacts to its own settings needs a tool that does what its settings
  screen does.
- `settings.get` without a type guesses it, which iOS does badly: give the type.
