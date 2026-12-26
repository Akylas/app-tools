import { beforeEach, describe, expect, it } from 'vitest';
import { createJournal } from '../journal';
import { type SettingValue, type SettingsStore, settingsTools } from './settings';

// like Android: a key read with the wrong type throws
function fakeStore(initial: Record<string, SettingValue>): SettingsStore {
    const values = new Map(Object.entries(initial));
    const read = (key: string, type: string, fallback: unknown) => {
        if (!values.has(key)) {
            return fallback;
        }
        const value = values.get(key);
        if (typeof value !== type) {
            throw new Error('ClassCastException');
        }
        return value;
    };
    return {
        getAllKeys: () => [...values.keys()],
        hasKey: (key) => values.has(key),
        getString: (key, fallback) => String(read(key, 'string', fallback)),
        getNumber: (key, fallback) => Number(read(key, 'number', fallback)),
        getBoolean: (key, fallback) => Boolean(read(key, 'boolean', fallback)),
        setString: (key, value) => values.set(key, value),
        setNumber: (key, value) => values.set(key, value),
        setBoolean: (key, value) => values.set(key, value),
        remove: (key) => values.delete(key)
    };
}

let store: SettingsStore;
let tools: ReturnType<typeof settingsTools>;
let journal = createJournal();

async function call(name: string, ...args: unknown[]) {
    const entry = tools[name];
    return (typeof entry === 'function' ? entry : entry.handler)(...args);
}

beforeEach(() => {
    store = fakeStore({ design_style: 'modern', font_scale: 1.2, show_alerts: true, units_temp: 'celsius' });
    journal = createJournal();
    tools = settingsTools({ store, journal });
});

describe('settings tools', () => {
    it('lists the sorted keys, filtered by a part of the key', async () => {
        expect(await call('settings.list')).toEqual(['design_style', 'font_scale', 'show_alerts', 'units_temp']);
        expect(await call('settings.list', 'UNITS')).toEqual(['units_temp']);
    });

    it('reads a setting whatever its type, or null when missing', async () => {
        expect(await call('settings.get', 'design_style')).toBe('modern');
        expect(await call('settings.get', 'font_scale')).toBe(1.2);
        expect(await call('settings.get', 'show_alerts')).toBe(true);
        expect(await call('settings.get', 'nothing')).toBeNull();
    });

    it('reads with the type it is given', async () => {
        expect(await call('settings.get', 'font_scale', 'number')).toBe(1.2);
    });

    it('sets a setting with the type of its value and says what it was', async () => {
        expect(await call('settings.set', 'font_scale', 1.5)).toEqual({ key: 'font_scale', was: 1.2, now: 1.5 });
        expect(store.getNumber('font_scale')).toBe(1.5);
        expect(await call('settings.set', 'brand_new', 'x')).toEqual({ key: 'brand_new', was: null, now: 'x' });
    });

    it('refuses a value that is not a string, a number or a boolean', async () => {
        await expect(call('settings.set', 'key', { a: 1 })).rejects.toThrow(/string, a number or a boolean/);
    });

    it('undoes a set, a set of a new key and a removal, last first', async () => {
        await call('settings.set', 'design_style', 'classic');
        await call('settings.set', 'brand_new', true);
        await call('settings.remove', 'font_scale');
        expect(store.hasKey('font_scale')).toBe(false);
        await journal.restore();
        expect(store.getString('design_style')).toBe('modern');
        expect(store.hasKey('brand_new')).toBe(false);
        expect(store.getNumber('font_scale')).toBe(1.2);
    });

    it('sets a key that did not exist back to restoreTo instead of removing it, so the app hears of it', async () => {
        const result = await call('settings.set', 'theme', 'auto', { restoreTo: 'auto' });
        expect(result).toEqual({ key: 'theme', was: null, now: 'auto' });
        store.setString('theme', 'dark');
        await journal.restore();
        expect(store.getString('theme')).toBe('auto');
    });

    it('ignores restoreTo for a key that existed: it goes back to what it was', async () => {
        await call('settings.set', 'design_style', 'classic', { restoreTo: 'auto' });
        await journal.restore();
        expect(store.getString('design_style')).toBe('modern');
    });
});
