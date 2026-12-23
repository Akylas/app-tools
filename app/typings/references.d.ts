/// <reference path="../../../node_modules/@nativescript/types-ios/lib/ios/objc-x86_64/objc!Foundation.d.ts" />
/// <reference path="../../../node_modules/@nativescript/types-ios/lib/ios/objc-x86_64/objc!CoreLocation.d.ts" />
/// <reference path="../../../node_modules/@nativescript/types-ios/lib/ios/objc-x86_64/objc!CoreFoundation.d.ts" />
/// <reference path="../../../node_modules/@nativescript/types-ios/lib/ios/objc-x86_64/objc!ObjectiveC.d.ts" />
/// <reference path="../../../node_modules/@nativescript/types-ios/lib/ios/objc-x86_64/objc!UIKit.d.ts" />
/// <reference path="../../../node_modules/@nativescript/types-android/lib/android-34.d.ts" />
/// <reference path="../../../node_modules/@nativescript/core/global-types.d.ts" />
/// <reference path="../../../node_modules/@nativescript/types-ios/lib/ios/interop.d.ts" />

declare const __APP_ID__: string;
declare const __APP_VERSION__: string;
declare const __APP_BUILD_NUMBER__: number;

declare const __INAPP_PURCHASE_ID_PREFIX__: string;

declare const TNS_ENV: string;
declare const DEV_LOG: boolean;
/** development builds only: the in-app agent bridge (agents/agent-bridge.md). false in a release build, which then has no bridge code */
declare const __AGENT_BRIDGE__: boolean;
declare const NO_CONSOLE: boolean;
declare const PRODUCTION: boolean;
declare const SENTRY_ENABLED: boolean;
declare const SENTRY_DSN: string;
declare const SENTRY_PREFIX: string;
declare const PLAY_STORE_BUILD: boolean;
declare const GIT_URL: string;
declare const STORE_LINK: string;
declare const STORE_REVIEW_LINK: string;
declare const SPONSOR_URL: string;

declare const SUPPORTED_LOCALES: string[];
declare const SUPPORTED_COLOR_THEMES: string[];
/** optional: the color theme used until the user picks one */
declare const APP_DEFAULT_COLOR_THEME: import('@shared/helpers/theme').ColorThemes | undefined;
declare const FALLBACK_LOCALE: string;
declare const DEFAULT_THEME: import('@shared/helpers/theme').Themes;
