import type { Journal } from '../journal';
import type { ToolEntry } from '../registry';

// what `ApplicationSettings` of @nativescript/core offers
export interface SettingsStore {
    getAllKeys(): string[];
    hasKey(key: string): boolean;
    getString(key: string, defaultValue?: string): string;
    getNumber(key: string, defaultValue?: number): number;
    getBoolean(key: string, defaultValue?: boolean): boolean;
    setString(key: string, value: string): void;
    setNumber(key: string, value: number): void;
    setBoolean(key: string, value: boolean): void;
    remove(key: string): void;
}

export type SettingValue = string | number | boolean;
export type SettingType = 'string' | 'number' | 'boolean';

export interface SettingsOptions {
    store?: SettingsStore | (() => Promise<SettingsStore>);
    journal?: Journal;
}

const MISSING = '\u0000missing';

async function applicationSettings(): Promise<SettingsStore> {
    const { ApplicationSettings } = await import('@nativescript/core');
    return ApplicationSettings;
}

function read(store: SettingsStore, key: string, type?: SettingType): SettingValue | undefined {
    if (!store.hasKey(key)) {
        return undefined;
    }
    if (type === 'string') {
        return store.getString(key);
    }
    if (type === 'number') {
        return store.getNumber(key);
    }
    if (type === 'boolean') {
        return store.getBoolean(key);
    }
    // the store does not tell the type of a key: Android throws on a wrong one, iOS gives the default
    const attempts: (() => SettingValue | undefined)[] = [
        () => {
            const value = store.getString(key, MISSING);
            return value === MISSING ? undefined : value;
        },
        () => {
            const value = store.getNumber(key, Number.NaN);
            return Number.isNaN(value) ? undefined : value;
        },
        () => store.getBoolean(key)
    ];
    for (const attempt of attempts) {
        try {
            const value = attempt();
            if (value !== undefined) {
                return value;
            }
        } catch {
            // the next type
        }
    }
    return undefined;
}

function write(store: SettingsStore, key: string, value: unknown) {
    if (typeof value === 'string') {
        store.setString(key, value);
    } else if (typeof value === 'number') {
        store.setNumber(key, value);
    } else if (typeof value === 'boolean') {
        store.setBoolean(key, value);
    } else {
        throw new Error(`a setting is a string, a number or a boolean, not ${typeof value}`);
    }
}

export function settingsTools({ store, journal }: SettingsOptions = {}): Record<string, ToolEntry> {
    let storePromise: Promise<SettingsStore> | undefined;
    function getStore() {
        if (!storePromise) {
            storePromise = Promise.resolve(typeof store === 'function' ? store() : (store ?? applicationSettings()));
        }
        return storePromise;
    }

    function undoOf(settings: SettingsStore, key: string, was: SettingValue | undefined) {
        return () => (was === undefined ? settings.remove(key) : write(settings, key, was));
    }

    return {
        'settings.list': {
            description: 'The keys of the app settings, sorted; (query?) keeps those that contain it.',
            handler: async (query?: string) => {
                const keys = (await getStore()).getAllKeys().sort();
                return query ? keys.filter((key) => key.toLowerCase().includes(query.toLowerCase())) : keys;
            }
        },
        'settings.get': {
            description: 'The value of a setting. Give the type (string, number, boolean) when the app knows it: the store cannot tell.',
            handler: async (key: string, type?: SettingType) => read(await getStore(), key, type) ?? null
        },
        'settings.set': {
            description:
                'Sets a setting, typed as the JSON value; the app hears of it like of any change of its store. (key, value, { restoreTo? }): bridge.restore sets it back, or removes a key that did not exist, which an app does not always hear of: restoreTo is what to set it to instead.',
            handler: async (key: string, value: SettingValue, options: { restoreTo?: SettingValue } = {}) => {
                const settings = await getStore();
                const was = read(settings, key);
                write(settings, key, value);
                journal?.record(`settings.set ${key}`, undoOf(settings, key, was ?? options.restoreTo));
                return { key, was: was ?? null, now: value };
            }
        },
        'settings.remove': {
            description: 'Removes a setting. Undone by bridge.restore.',
            handler: async (key: string) => {
                const settings = await getStore();
                const was = read(settings, key);
                settings.remove(key);
                journal?.record(`settings.remove ${key}`, undoOf(settings, key, was));
                return { key, was: was ?? null };
            }
        }
    };
}
