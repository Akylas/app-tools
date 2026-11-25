import { Application, EventData, Frame, Observable, Page, PageBase, View } from '@nativescript/core';
import { throttle } from '@nativescript/core/utils';
import { EventDispatcher, onDestroy, type SvelteComponent } from 'svelte';
import { closeModal as sCloseModal, goBack as sGoBack, navigate as sNavigate, showModal as sShowModal } from '@nativescript-community/svelte-native';
import { BackNavigationOptions, NavigationOptions, ShowModalOptions, resolveTarget } from '@nativescript-community/svelte-native/dom';
import impl from './impl';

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

// These work as `transition:fade={{ duration: 300 }}` on Svelte 4 and Svelte 5, see ./impl/types.ts
export const { fade, slide, scale } = impl;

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
    return impl.createEventDispatcher() as EventDispatcher<EventMap>;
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
