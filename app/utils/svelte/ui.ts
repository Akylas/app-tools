import { Application, EventData, Frame, Observable, Page, PageBase, View } from '@nativescript/core';
import { throttle } from '@nativescript/core/utils';
import { EventDispatcher, onDestroy, type SvelteComponent } from 'svelte';
import { closeModal as sCloseModal, goBack as sGoBack, navigate as sNavigate, showModal as sShowModal } from '@nativescript-community/svelte-native';
import { BackNavigationOptions, NavigationOptions, ShowModalOptions, resolveTarget } from '@nativescript-community/svelte-native/dom';
import * as transitions from '@nativescript-community/svelte-native/transitions';
import { forwardedEvent, isSvelte5, svelte4Internal } from './compat';
import * as svelte from 'svelte';

const { easings } = transitions;
// Svelte 4's svelte-native only: it has no attachments, its transitions are `transition:` functions
const asSvelteTransition = (transitions as any)['asSvelteTransition'];
// Svelte 5's svelte-native only: transitions are attachment factories, `{@attach fade({ duration })}`
const native = transitions as any;

export const globalObservable = new Observable();

const callbacks = {};
export function createGlobalEventListener<T = any, U extends EventData = EventData>(eventName: string) {
    return function (callback: (data: T, event: U) => any, once = false) {
        callbacks[eventName] = callbacks[eventName] || {};
        let cleaned = false;

        function clean() {
            if (!cleaned) {
                cleaned = true;
                delete callbacks[eventName][callback];
                globalObservable.off(eventName, eventCallack);
            }
        }
        const eventCallack = (event: U & { data: T; result?: any }) => {
            if (once) {
                clean();
            }
            if (Array.isArray(event.data)) {
                //@ts-ignore
                event.result = callback(...event.data, event);
            } else {
                event.result = callback(event.data, event);
            }
        };
        callbacks[eventName][callback] = eventCallack;
        globalObservable.on(eventName, eventCallack);

        onDestroy(() => {
            clean();
        });
        return clean;
    };
}
export function createUnregisterGlobalEventListener(eventName: string) {
    return function (callback: Function) {
        if (callbacks[eventName] && callbacks[eventName][callback]) {
            globalObservable.off(eventName, callbacks[eventName][callback]);
            delete callbacks[eventName][callback];
        }
    };
}

// These work as `transition:fade={{ duration: 300 }}` on both: Svelte 4 calls them with (node, params), and
// svelteNativePreprocess rewrites the directive for Svelte 5 to `{@attach fade({ duration: 300 })}`.
interface TransitionParams {
    delay?: number;
    duration?: number;
    easing?: any;
    translation?: number;
    intro?: boolean;
    outro?: boolean;
}
const isNode = (value: any) => !!value && typeof value === 'object' && 'nativeView' in value;

export function fade(nodeOrParams?, maybeParams?: TransitionParams): any {
    if (isNode(nodeOrParams)) {
        const { delay = 0, duration = 400, easing = easings.easeInOutQuart } = maybeParams || {};
        const opacity = nodeOrParams.nativeView.opacity;
        return asSvelteTransition(nodeOrParams, delay, duration, easing, (t) => ({ opacity: t * opacity }));
    }
    return native.fade({ easing: easings.easeInOutQuart, ...nodeOrParams });
}

export function slide(nodeOrParams?, maybeParams?: TransitionParams): any {
    if (isNode(nodeOrParams)) {
        const { delay = 0, duration = 400, easing = easings.easeInOutQuart, translation = 200 } = maybeParams || {};
        return asSvelteTransition(nodeOrParams, delay, duration, easing, (t) => ({ translate: { x: 0, y: (1 - t) * translation } }));
    }
    const { delay = 0, duration = 400, easing = easings.easeInOutQuart, translation = 200, ...options } = nodeOrParams || {};
    return native.transition(() => ({ delay, duration, curve: easing, props: (t) => ({ translate: { x: 0, y: (1 - t) * translation } }) }), options);
}

export function scale(nodeOrParams?, maybeParams?: TransitionParams): any {
    if (isNode(nodeOrParams)) {
        const { delay = 0, duration = 400, easing = easings.easeInOutQuart } = maybeParams || {};
        const scaleX = nodeOrParams.nativeView.scaleX;
        const scaleY = nodeOrParams.nativeView.scaleY;
        return asSvelteTransition(nodeOrParams, delay, duration, easing, (t) => ({ scale: { x: t * scaleX, y: t * scaleY } }));
    }
    const { delay = 0, duration = 400, easing = easings.easeInOutQuart, ...options } = nodeOrParams || {};
    return native.transition(
        (view) => {
            const { scaleX, scaleY } = view;
            return { delay, duration, curve: easing, props: (t) => ({ scale: { x: t * scaleX, y: t * scaleY } }) };
        },
        options
    );
}

export function conditionalEvent(node, { callback, condition, event }) {
    let toRemove;
    if (condition) {
        toRemove = callback;
        node.addEventListener(event, callback);
    }

    return {
        destroy() {
            if (toRemove) {
                node.removeEventListener(event, toRemove);
            }
        }
    };
}

export function createEventDispatcher<EventMap extends Record<string, any> = any>(): EventDispatcher<EventMap> {
    if (isSvelte5) {
        const dispatch = (svelte as any)['createEventDispatcher']();
        // handlers get the event itself, as with Svelte 4's dispatcher below
        return (type, event?, options?) => dispatch(type, { [forwardedEvent]: event }, options);
    }
    const component = svelte4Internal().get_current_component();
    return (type, event?, options?) => {
        const callbacks = component.$$.callbacks[type];
        if (callbacks) {
            callbacks.slice().forEach((fn) => {
                fn.call(component, event);
            });
        }
        return true;
    };
}
export function goBack(options: BackNavigationOptions = {}) {
    const frame = Frame.topmost();
    // this means the frame is animating
    // doing goBack would mean boing back up 2 levels because
    // the animating context is not yet in the backStack
    if (frame['_executingContext']) {
        return;
    }
    return sGoBack(options);
}
type NavigateFunc = <T>(options: NavigationOptions<T>) => SvelteComponent<T>;
const throttledSNavigate = throttle(sNavigate, 500) as NavigateFunc;
export function navigate<T>(options: NavigationOptions<T>) {
    return throttledSNavigate<T>(options);
}

function createNavigatedData(page: Page, eventName: string) {
    return {
        eventName,
        object: page,
        context: page.navigationContext
    };
}

let hiddenPageByModal: Page = null;
export function closeModal(result?: any, parent?: View) {
    if (hiddenPageByModal) {
        hiddenPageByModal.notify(createNavigatedData(hiddenPageByModal, PageBase.navigatedToEvent));
        hiddenPageByModal = null;
    }
    return sCloseModal(result, parent);
}

export function showModal<T, U>(modalOptions: ShowModalOptions<U>): Promise<T> {
    if (modalOptions.fullscreen) {
        const modalLauncher = resolveTarget(modalOptions.target) || Frame.topmost()?.currentPage || Application.getRootView();
        hiddenPageByModal = modalLauncher instanceof Page ? modalLauncher : modalLauncher.page;
        hiddenPageByModal?.notify(createNavigatedData(hiddenPageByModal, PageBase.navigatingFromEvent));
        setTimeout(() => {
            if (hiddenPageByModal?.['_modal']) {
                hiddenPageByModal.notify(createNavigatedData(hiddenPageByModal, PageBase.navigatedFromEvent));
            }
        }, 1000);
    }
    return sShowModal(modalOptions);
}
