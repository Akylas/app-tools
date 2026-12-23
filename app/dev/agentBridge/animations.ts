// Page transitions of the frames: a flow waits for each of them (200-300 ms), and a tap during one is dropped.
// They are made instant with a 1 ms fade as the default transition of the frames. `animated: false` is not used: on Android it
// leaves the frame busy for good. The window animation scale of Android is not reachable from an app:
// `adb shell settings put global window_animation_scale 0` (and transition_animation_scale, animator_duration_scale) turns the rest off.
export interface AnimationsController {
    // sets the animations of the navigations of every frame and returns whether they were on
    set(enabled: boolean): Promise<boolean | undefined>;
}

const INSTANT_TRANSITION = { name: 'fade', duration: 1 };

let animationsOn = true;
let savedTransition: unknown;

export const navigationAnimations: AnimationsController = {
    async set(enabled) {
        const { Frame } = await import('@nativescript/core');
        if (!Frame) {
            return undefined;
        }
        const was = animationsOn;
        if (!enabled && animationsOn) {
            savedTransition = Frame.defaultTransition;
            Frame.defaultTransition = INSTANT_TRANSITION;
        } else if (enabled && !animationsOn) {
            Frame.defaultTransition = savedTransition;
        }
        animationsOn = enabled;
        return was;
    }
};
