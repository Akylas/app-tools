# Running a NativeScript app (agents)

Shared across apps. An agent shell does not load your env for you: do these steps explicitly.

## Before the first build

- Load the env files the app ships (`.env.ci`, then `.env`): `set -a; . ./.env.ci; . ./.env; set +a`. Never print, cat or grep `.env*` files other than `.env.ci*`: they hold secrets.
- `APP_ID` must be set before the **first** build. With it missing, `nativescript.config.js` gives `id: undefined`, the iOS build still succeeds, but the app has no bundle ID and `xcrun simctl install` fails with `Missing bundle ID`. The CLI then does not rebuild the native project when only the env changes, so a wrong first build sticks.
- iOS: `export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`, or CocoaPods crashes with `Unicode Normalization not appropriate for ASCII-8BIT`.

## Run

From the app root, in the background (the process keeps watching):

```bash
ns run ios --no-hmr --env.watchNodeModules --env.devlog --device <udid>      # or --emulator
ns run android --no-hmr --env.watchNodeModules --env.devlog --emulator
```

- `--env.devlog` turns on `DEV_LOG` output in the run log: read `console.log` results there.
- `--env.watchNodeModules` re-syncs the running app when a `node_modules` file changes, so a patched dependency (a plugin under test) is picked up without a rebuild. Restore the original file when done.
- Check `grep -c <new symbol> platforms/ios/build/**/<app>.app/app/vendor.js` to be sure a patched plugin is really bundled.

## Drive the simulator / emulator

- Use the T3 device tools: `device_list`, `device_open`, then the returned `agent-device` command. Do not use `simctl` for UI actions.
- `DEVICE_IN_USE` means another session owns that device. Do not close or reuse its session: open another simulator, or ask the user.
- Settings written from outside the app (`simctl spawn <udid> defaults write ...`) do not reach a running app's `NSUserDefaults` notifications. Change the setting through the app's UI, or write it from inside the app process for a test.

## Repos building several apps

When one repo builds several apps, the env is split per app: `.env.ci.<app>` (committed: `APP_ID`, `APP_BUILD_PATH`, `APP_RESOURCES`…) and `.env.<app>` (secrets). Load the shared file, then the files of **one** app (`.env.<app>` may source its `.env.ci.<app>` itself), in the same shell. Never mix files of two apps: the ids and paths would disagree. If the task does not say which app, ask. The app's `CLAUDE.md` lists the exact files.
