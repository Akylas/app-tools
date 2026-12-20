/* eslint-disable @typescript-eslint/no-empty-object-type */
type Color = import('@nativescript/core').Color;
type EventData = import('@nativescript/core').EventData;
type CanvasView = import('@nativescript-community/ui-canvas').CanvasView;
type Canvas = import('@nativescript-community/ui-canvas').Canvas;
type Paint = import('@nativescript-community/ui-canvas').Paint;
type ShownModallyData = import('@nativescript/core').ShownModallyData;

declare module 'svelte/internal' {
    export function get_current_component();
    export function flush(): void;
}
declare namespace svelteNative.JSX {
    type Override<What, With> = Omit<What, keyof With> & With;

    interface ViewAttributes {
        defaultVisualState?: string;
        disableCss?: boolean;
        sharedTransitionTag?: string;
        verticalAlignment?: string;
        testID?: string;
        'on:closingModally'?: (args: ShownModallyData) => void;
        'on:closedBottomSheet'?: (args) => void;
        iosAccessibilityMaxFontScale?: number;
        iosAccessibilityMinFontScale?: number;
        // "on:shownModally"?: (args: ShownModallyData) => void;
    }

    interface SpanAttributes {
        fontWeight?: string | number;
    }

    interface TextBaseAttributes {
        iosAccessibilityAdjustsFontSize?: boolean;
        verticalTextAlignment?: string;
        fontWeight?: string | number;
        text?: string | number;
    }
    interface PageAttributes {
        'on:sharedElementTo'?: (args) => void;
        'on:sharedElementFrom'?: (args) => void;
        navigationBarColor?: string | Color;
        statusBarColor?: string | Color;
        screenOrientation?: string;
        keepScreenAwake?: boolean;
        screenBrightness?: number;
    }
}

/** Defined at build time from the major version of `svelte`, see utils/svelte/impl */
declare const __SVELTE5__: boolean;
