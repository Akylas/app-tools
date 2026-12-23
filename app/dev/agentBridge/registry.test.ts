import { describe, expect, it, vi } from 'vitest';
import { createRegistry } from './registry';

describe('registry', () => {
    it('lists tools with their descriptions, sorted by name', () => {
        const registry = createRegistry();
        registry.add('b.tool', { description: 'the b one', handler: () => 1 });
        registry.add('a.tool', () => 2);
        expect(registry.list()).toEqual([{ name: 'a.tool' }, { name: 'b.tool', description: 'the b one' }]);
    });

    it('calls the handler of a tool given as a function or as an object', () => {
        const registry = createRegistry();
        registry.addAll({ plain: (value: number) => value + 1, described: { handler: () => 'ok' } });
        expect(registry.get('plain')?.(1)).toBe(2);
        expect(registry.get('described')?.()).toBe('ok');
        expect(registry.get('missing')).toBeUndefined();
    });

    it('tells a listener when the list changes, and stops when it unsubscribes', () => {
        const registry = createRegistry();
        const listener = vi.fn();
        const unsubscribe = registry.onChange(listener);
        registry.add('t', () => 1);
        registry.remove('t');
        expect(listener).toHaveBeenCalledTimes(2);
        unsubscribe();
        registry.add('u', () => 1);
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it('does not tell a listener about the removal of a tool it does not have', () => {
        const registry = createRegistry();
        const listener = vi.fn();
        registry.onChange(listener);
        registry.remove('nothing');
        expect(listener).not.toHaveBeenCalled();
    });

    it('tells a listener once for addAll', () => {
        const registry = createRegistry();
        const listener = vi.fn();
        registry.onChange(listener);
        registry.addAll({ a: () => 1, b: () => 2 });
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
