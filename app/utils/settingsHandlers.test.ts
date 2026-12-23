import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored: Record<string, any> = {};
const mocks = vi.hoisted(() => ({
    prompt: vi.fn(),
    showSettings: vi.fn(),
    showSliderPopover: vi.fn(),
    showAlertOptionSelect: vi.fn(),
    createView: vi.fn(() => ({})),
    dismissSoftInput: vi.fn()
}));

vi.mock('@nativescript-community/l', () => ({ l: (key: string) => key }));
vi.mock('@nativescript-community/ui-dialogs', () => ({ prompt: mocks.prompt }));
vi.mock('@nativescript-community/ui-label', () => ({ Label: class {} }));
vi.mock('@nativescript/core', () => ({
    ApplicationSettings: {
        getString: (key: string, defaultValue: string) => stored[key] ?? defaultValue,
        setString: (key: string, value: string) => (stored[key] = value),
        setNumber: (key: string, value: number) => (stored[key] = value),
        remove: (key: string) => delete stored[key]
    },
    Color: class {},
    Utils: { dismissSoftInput: mocks.dismissSoftInput }
}));
vi.mock('@shared/constants', () => ({ ALERT_OPTION_MAX_HEIGHT: 300 }));
vi.mock('@shared/utils/ui', () => ({
    createView: mocks.createView,
    showAlertOptionSelect: mocks.showAlertOptionSelect,
    showSettings: mocks.showSettings,
    showSliderPopover: mocks.showSliderPopover
}));
vi.mock('~/variables', async () => {
    const { writable } = await import('svelte/store');
    return { colors: writable({ colorOnSurfaceVariant: '#888888' }) };
});

import { defaultSettingsHandlers, getItemOptions, handlePromptSetting, handleSelectSetting, handleSliderSetting, handleSubSettings, type SettingsContext } from './settingsHandlers';

const context: SettingsContext = {
    getTitle: (item) => item.title,
    getSubSettings: (id) => [{ id: `sub-${id}` }],
    sliderPopoverStyle: {},
    updateItem: vi.fn()
};

beforeEach(() => {
    vi.stubGlobal('__ANDROID__', false);
    vi.stubGlobal('DEV_LOG', false);
    Object.keys(stored).forEach((key) => delete stored[key]);
    vi.clearAllMocks();
});

describe('getItemOptions', () => {
    it('gives the options of the item, calling them when they are a function', () => {
        expect(getItemOptions({ options: [1] })).toEqual([1]);
        expect(getItemOptions({ options: () => [2] })).toEqual([2]);
    });
    it('asks the app for the sub settings of a subSettingsId', () => {
        expect(getItemOptions({ subSettingsId: 'a' }, context.getSubSettings)).toEqual([{ id: 'sub-a' }]);
        expect(getItemOptions({ subSettingsId: 'a' })).toBeNull();
        expect(getItemOptions({})).toBeNull();
    });
});

describe('handleSubSettings', () => {
    it('opens the sub settings and stops the chain', () => {
        const handled = handleSubSettings({ id: 'sub_settings', title: 'Sub', subSettingsId: 'a' }, null, context);
        expect(handled).toBe(true);
        expect(mocks.showSettings).toHaveBeenCalledWith({ title: 'Sub', id: 'settings[sub_settings]', options: [{ id: 'sub-a' }], actionBarButtons: [] });
    });
    it('stops the chain without a page when there is nothing to show', () => {
        expect(handleSubSettings({ id: 'sub_settings' }, null, context)).toBe(true);
        expect(mocks.showSettings).not.toHaveBeenCalled();
    });
    it('ignores the other items', () => {
        expect(handleSubSettings({ id: 'setting' }, null, context)).toBe(false);
    });
});

describe('handlePromptSetting', () => {
    const item = { id: 'setting', type: 'prompt', key: 'delay', title: 'Delay', rightValue: () => 5 };
    it('starts from the current value and stores the typed number', async () => {
        mocks.prompt.mockResolvedValue({ result: true, text: '12.5' });
        expect(await handlePromptSetting(item, null, context)).toBe(false);
        expect(mocks.prompt.mock.calls[0][0].defaultText).toBe('5');
        expect(stored.delay).toBe(12.5);
        expect(context.updateItem).toHaveBeenCalledWith(item);
    });
    it('removes the value when the text is empty', async () => {
        stored.delay = 3;
        mocks.prompt.mockResolvedValue({ result: true, text: '' });
        await handlePromptSetting(item, null, context);
        expect('delay' in stored).toBe(false);
    });
    it('keeps the string of a string setting', async () => {
        mocks.prompt.mockResolvedValue({ result: true, text: 'abc' });
        await handlePromptSetting({ ...item, valueType: 'string' }, null, context);
        expect(stored.delay).toBe('abc');
    });
    it('writes a store_setting in its json object, as an integer', async () => {
        stored.options = '{"other":1}';
        mocks.prompt.mockResolvedValue({ result: true, text: '7.9' });
        await handlePromptSetting({ ...item, id: 'store_setting', storeKey: 'options', storeDefault: '{}' }, null, context);
        expect(JSON.parse(stored.options)).toEqual({ other: 1, delay: 7 });
    });
    it('does nothing when the dialog is cancelled', async () => {
        mocks.prompt.mockResolvedValue({ result: false, text: '3' });
        await handlePromptSetting(item, null, context);
        expect('delay' in stored).toBe(false);
        expect(context.updateItem).not.toHaveBeenCalled();
    });
    it('ignores an item that is not a prompt setting', async () => {
        expect(await handlePromptSetting({ ...item, type: 'slider' }, null, context)).toBe(false);
        expect(await handlePromptSetting({ ...item, id: 'other' }, null, context)).toBe(false);
        expect(mocks.prompt).not.toHaveBeenCalled();
    });
});

describe('handleSliderSetting', () => {
    const item = { id: 'setting', type: 'slider', key: 'size', step: 5, rightValue: () => 10 };
    it('rounds the value to the step and stores it', async () => {
        mocks.showSliderPopover.mockImplementation(async (options) => options.onChange(13));
        expect(await handleSliderSetting(item, { object: 'row' }, context)).toBe(false);
        expect(mocks.showSliderPopover.mock.calls[0][0]).toMatchObject({ anchor: 'row', value: 10 });
        expect(stored.size).toBe(15);
        expect(context.updateItem).toHaveBeenCalledWith(item);
    });
    it('lets the item transform the value', async () => {
        mocks.showSliderPopover.mockImplementation(async (options) => options.onChange(2));
        await handleSliderSetting({ ...item, transformValue: (value) => value * 10 }, { object: 'row' }, context);
        expect(stored.size).toBe(20);
    });
    it('ignores an item that is not a slider setting', async () => {
        expect(await handleSliderSetting({ ...item, type: 'prompt' }, null, context)).toBe(false);
        expect(mocks.showSliderPopover).not.toHaveBeenCalled();
    });
});

describe('handleSelectSetting', () => {
    const item = { id: 'setting', key: 'mode', title: 'Mode', values: [{ value: 1, title: 'One' }, { value: 2, title: 'Two' }], currentValue: () => 2 };
    it('selects the current value and stores the picked one', async () => {
        mocks.showAlertOptionSelect.mockResolvedValue({ data: '1' });
        expect(await handleSelectSetting(item, null, context)).toBe(false);
        const [options, alert] = mocks.showAlertOptionSelect.mock.calls[0];
        expect(options.selectedIndex).toBe(1);
        expect(options.options.map((option) => option.name)).toEqual(['One', 'Two']);
        expect(alert.title).toBe('Mode');
        expect(stored.mode).toBe(1);
        expect(context.updateItem).toHaveBeenCalledWith(item);
    });
    it('gives the result to onResult instead of storing it', async () => {
        const onResult = vi.fn();
        mocks.showAlertOptionSelect.mockResolvedValue({ data: 1 });
        await handleSelectSetting({ ...item, onResult }, null, context);
        expect(onResult).toHaveBeenCalledWith(1);
        expect('mode' in stored).toBe(false);
    });
    it('stores nothing when the dialog is dismissed', async () => {
        mocks.showAlertOptionSelect.mockResolvedValue(undefined);
        await handleSelectSetting(item, null, context);
        expect('mode' in stored).toBe(false);
    });
    it('ignores prompts, sliders and items that are not settings', async () => {
        expect(await handleSelectSetting({ ...item, type: 'prompt' }, null, context)).toBe(false);
        expect(await handleSelectSetting({ ...item, type: 'slider' }, null, context)).toBe(false);
        expect(await handleSelectSetting({ ...item, id: 'other' }, null, context)).toBe(false);
        expect(mocks.showAlertOptionSelect).not.toHaveBeenCalled();
    });
});

describe('defaultSettingsHandlers', () => {
    it('are tried in the order of the former page: sub settings, prompt, slider, select', () => {
        expect(defaultSettingsHandlers).toEqual([handleSubSettings, handlePromptSetting, handleSliderSetting, handleSelectSetting]);
    });
});
