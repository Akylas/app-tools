# Agent docs for our NativeScript apps

Shared by every app that uses this submodule, so a fix here fixes all of them. App-specific facts
(default branch, test commands, layout) stay in the app's `.claude/CLAUDE.md` under `## Repo facts`.

| What | Where | Loaded |
| --- | --- | --- |
| Working principles, security, verification, code style | `agents/principles.md` | always — `@import` it from the app's `CLAUDE.md` |
| How to build, run and drive the app on a simulator | `agents/running-the-app.md` | always — `@import` it |
| Stack rules tied to files (svelte, native Android API) | `agents/rules/*.md` | only when a matching file is read or edited (`paths:` front matter) |
| Migrating an app to Svelte 5: order, decisions, traps, checklist | `agents/svelte5-migration.md` | on demand, read it when starting a migration |
| Letting an agent drive the running app from inside it (dev builds only): enabling, tools, release guard | `agents/agent-bridge.md` | on demand, read it when testing the app with an agent |
| Workflows (commit, open-pr, feat, fix, ...) | `.claude/skills/<name>/` | on demand, by the skill's description — see [`.claude/skills/README.md`](../.claude/skills/README.md) |

## Use it in an app

1. In the app's `.claude/CLAUDE.md`, import the always-on docs (paths are relative to that file):

    ```md
    @../tools/agents/principles.md
    @../tools/agents/running-the-app.md
    ```

2. Link the skills and rules into the app's `.claude/` (also done by `yarn sync`):

    ```sh
    node ./tools/scripts/link-agents.mjs          # symlinks every shared skill and rule
    node ./tools/scripts/link-agents.mjs --list   # what exists, with its description or paths
    ```

    A real (non-symlink) skill or rule with the same name in the app is kept: that is how an app
    overrides a shared one. Commit the symlinks.

## Adding a doc

- Applies to every task of every app → `principles.md` (keep it short, it is read every session).
- Applies only when working on some files → a rule in `agents/rules/` with `paths:` globs; it costs nothing until such a file is touched. Add a new stack (say, a Vue app) the same way.
- A multi-step workflow → a skill in `.claude/skills/` (method only, see its README).
- A fact about one app → that app's `CLAUDE.md`.
