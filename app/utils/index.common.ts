import { Application, CSSUtils, View, type ViewBase } from '@nativescript/core';

export function groupBy<T>(items: readonly T[], keyGetter: (item: T) => string) {
    const result = {};
    items.forEach((item) => {
        const key = keyGetter(item);
        result[key] = item;
    });
    return result;
}
export function groupByArray<T>(items: T[], keyGetter: (item: T) => string[]) {
    const result = {};
    items.forEach((item) => {
        const keys = keyGetter(item) || ['none'];
        keys.forEach((key) => {
            const collection = result[key];
            if (!collection) {
                result[key] = [item];
            } else {
                collection.push(item);
            }
        });
    });
    return result;
}

export function setCustomCssRootClass(className, oldClassName?) {
    let rootView: ViewBase = Application.getRootView();
    // the theme (css-theme) and system css classes live on the real root, the parent of the app root
    if (rootView?.parent) {
        rootView = rootView.parent;
    }
    if (!rootView) {
        return;
    }
    const rootModalViews = rootView instanceof View ? rootView._getRootModalViews() : undefined;

    function addCssClass(rootView, cssClass) {
        cssClass = `${CSSUtils.CLASS_PREFIX}${cssClass}`;
        CSSUtils.pushToSystemCssClasses(cssClass);
        rootView.cssClasses.add(cssClass);
        rootModalViews?.forEach((rootModalView) => {
            rootModalView.cssClasses.add(cssClass);
        });
    }
    function removeCssClass(rootView, cssClass) {
        cssClass = `${CSSUtils.CLASS_PREFIX}${cssClass}`;
        CSSUtils.removeSystemCssClass(cssClass);
        rootView.cssClasses.delete(cssClass);
        rootModalViews?.forEach((rootModalView) => {
            rootModalView.cssClasses.delete(cssClass);
        });
    }
    addCssClass(rootView, className);
    if (oldClassName) {
        removeCssClass(rootView, oldClassName);
    }
}

export function updateRootCss() {
    let rootView: ViewBase = Application.getRootView();
    if (rootView?.parent) {
        rootView = rootView.parent;
    }
    if (rootView) {
        rootView._onCssStateChange();
        const rootModalViews = rootView instanceof View ? rootView._getRootModalViews() : undefined;
        if (rootModalViews) {
            rootModalViews.forEach((rootModalView) => rootModalView._onCssStateChange());
        }
    }
}
