import { describe, expect, it, vi } from 'vitest';
import { createIconNamer } from './icons';

const heart = String.fromCodePoint(0xf02d1);
const sun = String.fromCodePoint(0xf185);

describe('createIconNamer', () => {
    it('names the private use glyphs of the font of the view and leaves the text alone', () => {
        const name = createIconNamer({ 'ossweather-ui': { [heart]: 'mdi-heart' }, wi: { [sun]: 'wi-day-sunny' } });
        expect(name(heart, 'ossweather-ui')).toBe('[mdi-heart]');
        expect(name(`Favorites ${heart}`, 'ossweather-ui')).toBe('Favorites [mdi-heart]');
        expect(name('Plain text')).toBe('Plain text');
    });

    it('looks in the other fonts when the family is unknown, and gives the code point of an unknown glyph', () => {
        const name = createIconNamer({ wi: { [sun]: 'wi-day-sunny' } });
        expect(name(sun)).toBe('[wi-day-sunny]');
        expect(name(sun, 'other')).toBe('[wi-day-sunny]');
        expect(name(String.fromCodePoint(0xe123))).toBe('[U+E123]');
    });

    it('builds the maps only for the first text that has a glyph', () => {
        const build = vi.fn(() => ({ wi: { [sun]: 'wi-day-sunny' } }));
        const name = createIconNamer(build);
        name('no icon');
        expect(build).not.toHaveBeenCalled();
        name(sun);
        name(sun);
        expect(build).toHaveBeenCalledTimes(1);
    });
});
