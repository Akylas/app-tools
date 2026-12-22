import { l } from '@nativescript-community/l';
import { prompt } from '@nativescript-community/ui-dialogs';
import { Label } from '@nativescript-community/ui-label';
import { ApplicationSettings, Color, Utils } from '@nativescript/core';
import { ALERT_OPTION_MAX_HEIGHT } from '@shared/constants';
import { createView, showAlertOptionSelect, showSettings, showSliderPopover } from '@shared/utils/ui';
import { get } from 'svelte/store';
import { colors } from '~/variables';

export type SettingItem = Record<string, any>;

/** What a handler can reach from the page that raised the tap. */
export interface SettingsContext {
    getTitle: (item: SettingItem) => string;
    getSubSettings?: (id: string) => any[];
    /** `backgroundColor` and `props` of the slider popovers. */
    sliderPopoverStyle: { backgroundColor?: string; props?: any };
    /** Tells the list that `item` changed (calls its `onUpdate`, then redraws its row). */
    updateItem: (item: SettingItem, key?: string) => void;
}

/**
 * Reacts to the tap on an item. Return `true` to stop the chain: the next handlers and the `onItemTap` of the page
 * are not called. A handler that only persists a value returns `false`, so the app can still react to the tap.
 */
export type SettingsHandler = (item: SettingItem, event: any, context: SettingsContext) => boolean | Promise<boolean>;

const storeSettings = {};
/** A json object kept in `ApplicationSettings` under `key`, parsed once. */
export function getStoreSetting(key: string, defaultValue) {
    if (!storeSettings[key]) {
        storeSettings[key] = JSON.parse(ApplicationSettings.getString(key, defaultValue));
    }
    return storeSettings[key];
}

/** The items shown by a sub settings item: its own `options` (or a function giving them), else the app's sub settings of `subSettingsId`. */
export function getItemOptions(item, getSubSettings?: (id: string) => any[]) {
    if (item?.options) {
        return typeof item.options === 'function' ? item.options() : item.options;
    }
    if (item?.subSettingsId && getSubSettings) {
        return getSubSettings(item.subSettingsId);
    }
    return null;
}

/**
 * Where a setting lives: a svelte store when the item carries one (the app then owns persistence and
 * every subscriber sees the change), `ApplicationSettings` otherwise.
 */
function writeItemValue(item, value) {
    if (item.store) {
        item.store.set(value);
    } else if (item.valueType === 'string') {
        ApplicationSettings.setString(item.key, value + '');
    } else {
        ApplicationSettings.setNumber(item.key, value);
    }
}
function clearItemValue(item) {
    if (item.store) {
        // a plain writable has no reset: the app decides what "no value" means for it
        item.store.reset?.();
    } else {
        ApplicationSettings.remove(item.key);
    }
}

function isSetting(item: SettingItem) {
    return item?.id === 'setting' || item?.id === 'store_setting';
}

/** Opens the sub settings of an `id: 'sub_settings'` item. */
export function handleSubSettings(item: SettingItem, _event, context: SettingsContext): boolean {
    if (item?.id !== 'sub_settings') {
        return false;
    }
    const subOptions = getItemOptions(item, context.getSubSettings);
    if (subOptions) {
        showSettings({
            title: item.title,
            id: `settings[${item.id}]`,
            options: subOptions,
            actionBarButtons: item.actionBarButtons?.() || []
        });
    }
    return true;
}

/** `type: 'prompt'` setting: asks for a value in a dialog and stores it. */
export async function handlePromptSetting(item: SettingItem, _event, context: SettingsContext): Promise<boolean> {
    if (!isSetting(item) || item.type !== 'prompt') {
        return false;
    }
    const { colorOnSurfaceVariant } = get(colors);
    // `currentValue` first: `rightValue` can be a formatted string, which is not what a prompt should start from
    const defaultValue =
        typeof item.currentValue === 'function' ? item.currentValue() : typeof item.rightValue === 'function' ? item.rightValue() : typeof item.default === 'function' ? item.default() : item.default;
    const result = await prompt({
        title: context.getTitle(item),
        messageView: createView(Label, {
            padding: '0 20 0 20',
            // on iOS the label grows to fill the dialog
            ...(__ANDROID__ ? { autoFontSize: true } : { fontSize: 14 }),
            textWrap: true,
            lineBreak: 'end',
            maxLines: 3,
            color: new Color(colorOnSurfaceVariant),
            text: item.useHTML ? item.description : item.full_description || item.description
        }),
        okButtonText: l('save'),
        cancelButtonText: l('cancel'),
        autoFocus: true,
        textFieldProperties: item.textFieldProperties,
        defaultText: (defaultValue ?? '') + '',
        view: item.useHTML
            ? createView(
                  Label,
                  {
                      padding: '10 20 0 20',
                      textWrap: true,
                      color: new Color(colorOnSurfaceVariant),
                      html: item.full_description || item.description
                  },
                  item.onLinkTap
                      ? {
                            linkTap: item.onLinkTap
                        }
                      : undefined
              )
            : undefined
    });
    Utils.dismissSoftInput();
    DEV_LOG && console.log('result', result);
    if (result && !!result.result) {
        if (item.id === 'store_setting') {
            const store = getStoreSetting(item.storeKey, item.storeDefault);
            if (result.text.length > 0) {
                if (item.valueType === 'string') {
                    store[item.key] = result.text;
                } else {
                    store[item.key] = parseInt(result.text, 10);
                }
            } else {
                delete store[item.key];
            }
            DEV_LOG && console.log('store_setting', store);
            ApplicationSettings.setString(item.storeKey, JSON.stringify(store));
        } else if (result.text.length > 0) {
            writeItemValue(item, item.valueType === 'string' ? result.text : parseFloat(result.text));
        } else {
            clearItemValue(item);
        }
        context.updateItem(item);
    }
    return false;
}

/** `type: 'slider'` setting: edits the value in a slider popover anchored on the row. */
export async function handleSliderSetting(item: SettingItem, event, context: SettingsContext): Promise<boolean> {
    if (!isSetting(item) || item.type !== 'slider') {
        return false;
    }
    await showSliderPopover({
        ...context.sliderPopoverStyle,
        anchor: event.object,
        ...item,
        value: (item.currentValue || item.rightValue)?.(),
        defaultValue: item.defaultValue ?? item.default,
        onChange(value) {
            if (item.transformValue) {
                value = item.transformValue(value, item);
            } else if (item.step > 0) {
                value = Math.round(value / item.step) * item.step;
            }
            if (item.id === 'store_setting') {
                const store = getStoreSetting(item.storeKey, item.storeDefault);
                if (item.valueType === 'string') {
                    store[item.key] = value + '';
                } else {
                    store[item.key] = value;
                }
                ApplicationSettings.setString(item.storeKey, JSON.stringify(store));
            } else {
                writeItemValue(item, value);
            }
            context.updateItem(item);
        }
    });
    return false;
}

/** Any other setting: picks one of `item.values` in a dialog and stores it (or gives it to `item.onResult`). */
export async function handleSelectSetting(item: SettingItem, _event, context: SettingsContext): Promise<boolean> {
    if (!isSetting(item) || item.type === 'prompt' || item.type === 'slider') {
        return false;
    }
    let selectedIndex = -1;
    const currentValue = (item.currentValue || item.rightValue)?.() ?? item.currentValue;
    const options = item.values.map((option, index) => {
        const selected = currentValue === option.value;
        if (selected) {
            selectedIndex = index;
        }
        return {
            name: option.title || option.name,
            data: option.value,
            boxType: 'circle',
            type: 'checkbox',
            value: selected
        };
    });
    const { full_description, title, ...others } = item;
    const result = await showAlertOptionSelect(
        {
            height: Math.min(item.values.length * 56, ALERT_OPTION_MAX_HEIGHT),
            rowHeight: item.autoSizeListItem ? undefined : 56,
            ...others,
            selectedIndex,
            options
        },
        {
            title,
            message: full_description
        }
    );
    if (result?.data !== undefined) {
        if (item.onResult) {
            item.onResult(result.data);
        } else {
            if (item.id === 'store_setting') {
                const store = getStoreSetting(item.storeKey, item.storeDefault);
                if (item.valueType === 'string') {
                    store[item.key] = result.data;
                } else {
                    store[item.key] = parseFloat(result.data);
                }
                ApplicationSettings.setString(item.storeKey, JSON.stringify(store));
            } else {
                writeItemValue(item, item.valueType === 'string' ? result.data : parseFloat(result.data));
            }
            context.updateItem(item);
        }
    }
    return false;
}

/** What a page tries, in this order, when none is given. */
export const defaultSettingsHandlers: SettingsHandler[] = [handleSubSettings, handlePromptSetting, handleSliderSetting, handleSelectSetting];
