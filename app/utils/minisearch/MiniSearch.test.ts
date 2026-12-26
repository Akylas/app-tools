import { describe, expect, it } from 'vitest';
import MiniSearch from './MiniSearch';

const documents = [
    { id: 1, title: 'Moby Dick', text: 'Call me Ishmael. Some years ago' },
    { id: 2, title: 'Zen and the Art of Motorcycle Maintenance', text: 'I can see by my watch' },
    { id: 3, title: 'Neuromancer', text: 'The sky above the port was the color of television' },
    { id: 4, title: 'Zen and the Art of Archery', text: 'At first sight it seems strange' }
];

function createIndex(options = {}) {
    const miniSearch = new MiniSearch({ fields: ['title', 'text'], storeFields: ['title'], ...options });
    miniSearch.addAll(documents);
    return miniSearch;
}

describe('MiniSearch', () => {
    it('finds documents by term, and ranks the best match first', () => {
        const results = createIndex().search('zen art');
        expect(results.map((result) => result.id).sort()).toEqual([2, 4]);
        expect(results[0].title).toContain('Zen');
    });

    it('supports prefix and fuzzy search', () => {
        const miniSearch = createIndex();
        expect(miniSearch.search('neuro', { prefix: true }).map((result) => result.id)).toEqual([3]);
        expect(miniSearch.search('ismael', { fuzzy: 0.2 }).map((result) => result.id)).toEqual([1]);
        expect(miniSearch.search('ismael').length).toBe(0);
    });

    it('supports AND combination and field boost', () => {
        const miniSearch = createIndex();
        expect(miniSearch.search('zen motorcycle', { combineWith: 'AND' }).map((result) => result.id)).toEqual([2]);
        expect(miniSearch.search('sky', { boost: { text: 2 } }).map((result) => result.id)).toEqual([3]);
    });

    it('removes documents and counts them', () => {
        const miniSearch = createIndex();
        expect(miniSearch.documentCount).toBe(4);
        miniSearch.remove(documents[0]);
        expect(miniSearch.documentCount).toBe(3);
        expect(miniSearch.search('moby').length).toBe(0);
    });

    it('suggests, serializes and reloads', () => {
        const miniSearch = createIndex();
        expect(miniSearch.autoSuggest('zen ar').map((suggestion) => suggestion.suggestion)).toContain('zen art');
        const reloaded = MiniSearch.loadJSON(JSON.stringify(miniSearch), { fields: ['title', 'text'], storeFields: ['title'] });
        expect(reloaded.search('neuromancer').map((result) => result.id)).toEqual([3]);
    });

    it('iterates the radix tree by prefix with the fuzzy index', () => {
        const miniSearch = createIndex();
        const terms = [...miniSearch.autoSuggest('ar', { prefix: true }).map((suggestion) => suggestion.suggestion)];
        expect(terms.length).toBeGreaterThan(0);
    });
});
