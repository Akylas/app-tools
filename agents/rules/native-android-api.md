---
paths:
    - "**/*.android.ts"
    - "**/*.android.svelte"
    - "App_Resources/**/Android/**"
---

# Native Android APIs must be declared

When app code touches a native Android API, **ALWAYS** check it is declared, and add it to the `whitelist` of `App_Resources/Android/native-api-usage.json` (`App_Resources/<app>/Android/` when the repo has several apps) when it is not — in the same commit as the code using it. The metadata generator only keeps declared APIs, so a missing entry is not a build error: it is an `undefined` at runtime, on device only.

- **Check first, add only what is missing.** `@akylas/nativescript` already declares most of the common surface (`android.view:View`, `ViewParent`, `android.graphics:Rect`, `android.os:Build.VERSION`, `java.util:ArrayList`, …) in `node_modules/@akylas/nativescript/platforms/android/native-api-usage.json`; plugins ship their own lists and `whitelist-plugins-usages: true` pulls them in. Grep those before adding anything — a redundant entry is noise.
- One entry per class, `package:Class`, nested classes spelled out separately (`android.view:WindowInsets.Type` is not covered by `android.view:WindowInsets`).
- Native Android calls can also sit in shared `.ts` files behind `if (__ANDROID__)`; the path scope above does not catch those, so apply this rule there too.
