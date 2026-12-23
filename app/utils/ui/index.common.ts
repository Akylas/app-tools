import { InAppBrowser } from '@akylas/nativescript-inappbrowser';
import { lc } from '@nativescript-community/l';
import { NativeViewElementNode, resolveComponentElement as svelteResolveComponentElement } from '@nativescript-community/svelte-native/dom';
import { AlertDialog, MDCAlertControlerOptions, alert } from '@nativescript-community/ui-dialogs';
import { SnackBar, SnackBarOptions } from '@nativescript-community/ui-snackbar';
import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
import { showPopover } from '@nativescript-community/ui-popover/svelte5';
import { type Color, type GridLayout, Utils, type View, type ViewBase } from '@nativescript/core';
import { AlertOptions } from '@nativescript/core/ui/dialogs/dialogs-common';
import { debounce } from '@nativescript/core/utils';
import impl from '../svelte/impl';

const flush = impl.flush;
import LoadingIndicator from '@shared/components/LoadingIndicator.svelte';
import type OptionSelect from '@shared/components/OptionSelect.svelte';
import { showError } from '@shared/utils/showError';
import type { Component, ComponentProps, SvelteComponent } from 'svelte';
import { get } from 'svelte/store';
import { colors, screenWidthDips } from '~/variables';
import { navigate } from '@shared/utils/svelte/ui';

export function timeout(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
export interface ComponentInstanceInfo<T extends ViewBase = View, U = SvelteComponent> {
    element: NativeViewElementNode<T>;
    viewInstance: U;
}
// svelte-native mounts the component the Svelte 4 or the Svelte 5 way; the instance has `$destroy` on both
export function resolveComponentElement<T>(viewSpec: Component<any> | typeof SvelteComponent<T>, props?: T): ComponentInstanceInfo<any, any> {
    return svelteResolveComponentElement(viewSpec, props);
}

/** The properties of a view: a `Color` one also takes the string it is parsed from. */
type ViewProps<T> = { [Key in keyof T]?: T[Key] extends Color ? T[Key] | string : T[Key] };

export function createView<T extends View>(claz: new () => T, props: ViewProps<T> = {}, events?) {
    const view: T = new claz();
    Object.assign(view, props);
    if (events) {
        Object.keys(events).forEach((eventName) => view.on(eventName, events[eventName]));
    }
    return view;
}

// the material snackbar spans the screen and hides what is under it: it is as wide as its text, centred
function wrapSnackWidth(snack: SnackBar) {
    const snackbar = Reflect.get(snack, '_snackbar');
    const view = snackbar?.getView();
    const params = view?.getLayoutParams();
    if (params) {
        params.width = android.view.ViewGroup.LayoutParams.WRAP_CONTENT;
        params.gravity = android.view.Gravity.BOTTOM | android.view.Gravity.CENTER_HORIZONTAL;
        view.setLayoutParams(params);
    }
}

export async function showSnack(options: SnackBarOptions) {
    try {
        // options.view = options.view || Application.getRootView();
        const snack = new SnackBar();
        const result = snack.showSnack({ ...options, iosIgnorePresentedViewController: (controller) => controller['isPopOverController'] === true });
        if (__ANDROID__) {
            wrapSnackWidth(snack);
        }
        return result;
    } catch (error) {}
}

export async function openLink(url) {
    const { colorPrimary } = get(colors);
    const available = await InAppBrowser.isAvailable();
    if (available) {
        const result = await InAppBrowser.open(url, {
            // iOS Properties
            dismissButtonStyle: 'close',
            preferredBarTintColor: colorPrimary,
            preferredControlTintColor: 'white',
            readerMode: false,
            animated: true,
            enableBarCollapsing: false,
            // Android Properties
            showTitle: true,
            toolbarColor: colorPrimary,
            secondaryToolbarColor: 'white',
            enableUrlBarHiding: true,
            enableDefaultShare: true,
            forceCloseOnRedirection: false
        });
        return result;
    } else {
        Utils.openUrl(url);
    }
}

export interface ShowLoadingOptions {
    title?: string;
    text: string;
    progress?: number;
    onButtonTap?: () => void;
}

let loadingIndicator: AlertDialog & { instance?: ReturnType<typeof LoadingIndicator> };
let showLoadingStartTime: number = null;
function getLoadingIndicator() {
    if (!loadingIndicator) {
        const componentInstanceInfo = resolveComponentElement(LoadingIndicator, {});
        const view: View = componentInstanceInfo.element.nativeView;
        // const stack = new StackLayout()
        loadingIndicator = new AlertDialog({
            view,
            cancelable: false
        });
        loadingIndicator.instance = componentInstanceInfo.viewInstance;
    }
    return loadingIndicator;
}
export function updateLoadingProgress(msg: Partial<ShowLoadingOptions>) {
    if (showingLoading()) {
        const loadingIndicator = getLoadingIndicator();
        loadingIndicator.instance.update(msg);
    }
}
export async function showLoading(msg?: string | ShowLoadingOptions) {
    try {
        const loadingOptions = typeof msg === 'string' ? undefined : msg;
        const text = loadingOptions?.text || (typeof msg === 'string' && msg) || lc('loading');
        // DEV_LOG && console.log('showLoading', text);
        const indicator = getLoadingIndicator();
        const props = {
            showButton: !!loadingOptions?.onButtonTap,
            text,
            title: loadingOptions?.title,
            progress: loadingOptions?.hasOwnProperty('progress') ? loadingOptions.progress : null,
            onButtonTap: loadingOptions?.onButtonTap
        };
        indicator.instance.update(props);
        // the update is applied asynchronously: flush it, the dialog is shown with the right content
        flush();
        if (showLoadingStartTime === null) {
            showLoadingStartTime = Date.now();
            indicator.show();
        }
    } catch (error) {
        showError(error, { silent: true });
    }
}
export function showingLoading() {
    return showLoadingStartTime !== null;
}
export async function hideLoading() {
    if (!loadingIndicator) {
        return;
    }
    // DEV_LOG && console.log('hideLoading', new Error().stack);
    const delta = showLoadingStartTime ? Date.now() - showLoadingStartTime : -1;
    if (__IOS__ && delta >= 0 && delta < 1000) {
        await timeout(1000 - delta);
        // setTimeout(() => hideLoading(), 1000 - delta);
        // return;
    }
    showLoadingStartTime = null;
    if (loadingIndicator) {
        return loadingIndicator.hide();
    }
}
export async function tryCatch<T = any>(callback: (...args) => Promise<T>, onErrorCb?, finallyCb?) {
    try {
        const result = await callback();
        return result;
    } catch (error) {
        showError(error);
        onErrorCb?.();
    } finally {
        finallyCb?.();
    }
}
export function tryCatchFunction<T = any>(callback: (...args) => Promise<T>, onErrorCb?, finallyCb?) {
    return async (...args) => {
        try {
            const result = await callback(...args);
            return result;
        } catch (error) {
            showError(error);
            onErrorCb?.();
        } finally {
            finallyCb?.();
        }
    };
}
export async function showAlertOptionSelect(props?: ComponentProps<typeof OptionSelect>, options?: Partial<AlertOptions & MDCAlertControlerOptions>) {
    const component = (await import('@shared/components/OptionSelect.svelte')).default;
    let componentInstanceInfo: ComponentInstanceInfo<GridLayout>;
    try {
        componentInstanceInfo = resolveComponentElement(component, {
            onClose: (result) => {
                view.bindingContext.closeCallback(result);
            },
            onCheckBox(item) {
                view.bindingContext.closeCallback(item);
            },
            trackingScrollView: 'collectionView',
            ...props
        });
        const view: View = componentInstanceInfo.element.nativeView;
        const result = await alert({
            view,
            okButtonText: lc('cancel'),
            ...(options ? options : {})
        });
        return result;
    } catch (err) {
        throw err;
    } finally {
        componentInstanceInfo.element.nativeElement._tearDownUI();
        componentInstanceInfo.viewInstance.$destroy();
        componentInstanceInfo = null;
    }
}

export async function showAlertDialog<T>(viewSpec: typeof SvelteComponent<T>, props?: T, options?: Partial<AlertOptions & MDCAlertControlerOptions>) {
    let componentInstanceInfo: ComponentInstanceInfo<GridLayout, SvelteComponent<T>>;
    // try {
    componentInstanceInfo = resolveComponentElement(viewSpec, {
        onClose: (result) => {
            view.bindingContext.closeCallback(result);
        },
        onCheckBox(item) {
            view.bindingContext.closeCallback(item);
        },
        ...props
    });
    const view: View = componentInstanceInfo.element.nativeView;
    const dialog = new AlertDialog({
        view,
        ...(options ? options : {})
    });
    dialog.show(() => {
        DEV_LOG && console.log('on reslove');
        componentInstanceInfo.element.nativeElement._tearDownUI();
        componentInstanceInfo.viewInstance.$destroy();
        componentInstanceInfo = null;
    });
    // return result;
    // } catch (err) {
    // throw err;
    // } finally {
    //     componentInstanceInfo.element.nativeElement._tearDownUI();
    //     componentInstanceInfo.viewInstance.$destroy();
    //     componentInstanceInfo = null;
    // }
}

export async function showSliderPopover({
    anchor,
    backgroundColor = get(colors).colorSurfaceContainer,
    debounceDuration = 100,
    defaultValue,
    formatter,
    horizPos = HorizontalPosition.ALIGN_LEFT,
    icon,
    max = 100,
    min = 0,
    onChange,
    props = {},
    step = 1,
    title,
    value,
    valueFormatter,
    vertPos = VerticalPosition.CENTER,
    width = 0.8 * screenWidthDips
}: {
    title?;
    /** The popover's own background, behind the view. */
    backgroundColor?;
    /** Extra props for the view's container, to restyle it. */
    props?;
    debounceDuration?;
    icon?;
    min?;
    max?;
    step?;
    formatter?;
    valueFormatter?;
    horizPos?;
    anchor;
    vertPos?;
    width?;
    value?;
    defaultValue?;
    onChange?;
}) {
    const component = (await import('@shared/components/SliderPopover.svelte')).default;

    return showPopover({
        backgroundColor,
        view: component,
        anchor,
        horizPos,
        vertPos,
        props: {
            elevation: __ANDROID__ ? 3 : 0,
            title,
            icon,
            min,
            max,
            step,
            width,
            formatter,
            valueFormatter,
            value,
            defaultValue,
            onChange: debounceDuration ? debounce(onChange, debounceDuration) : onChange,
            ...props
        }

        // trackingScrollView: 'collectionView'
    });
}
export async function showSlidersPopover({
    anchor,
    backgroundColor = get(colors).colorSurfaceContainer,
    debounceDuration = 100,
    horizPos = HorizontalPosition.ALIGN_LEFT,
    items,
    props = {},
    vertPos = VerticalPosition.CENTER,
    width = 0.8 * screenWidthDips
}: {
    /** The popover's own background, behind the view. */
    backgroundColor?;
    /** Extra props for the view's container, to restyle it. */
    props?;
    debounceDuration?;
    horizPos?;
    anchor;
    vertPos?;
    width?;
    items;
}) {
    const component = (await import('@shared/components/SlidersPopover.svelte')).default;

    return showPopover({
        backgroundColor,
        view: component,
        anchor,
        horizPos,
        vertPos,
        props: {
            elevation: __ANDROID__ ? 3 : 0,
            width,
            items,
            ...props
        }

        // trackingScrollView: 'collectionView'
    });
}

export async function showSettings(props?) {
    try {
        const Settings = (await import('~/components/settings/Settings.svelte')).default;
        navigate({
            page: Settings,
            props
        });
    } catch (error) {
        showError(error);
    }
}
