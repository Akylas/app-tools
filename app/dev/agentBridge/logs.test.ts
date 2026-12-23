import { describe, expect, it, vi } from 'vitest';
import { collectLogs } from './logs';

function fakeConsole() {
    return { error: vi.fn(), warn: vi.fn() };
}

describe('collectLogs', () => {
    it('collects errors and warnings and still logs them', () => {
        const target = fakeConsole();
        const original = target.error;
        const collector = collectLogs(target, () => 42);
        target.error('failed', { code: 3 });
        target.warn('careful');
        expect(original).toHaveBeenCalledWith('failed', { code: 3 });
        expect(collector.drain()).toEqual([
            { level: 'error', message: 'failed {"code":3}', at: 42 },
            { level: 'warn', message: 'careful', at: 42 }
        ]);
    });

    it('keeps the stack of an Error and empties on drain', () => {
        const target = fakeConsole();
        const collector = collectLogs(target, () => 1);
        const error = new Error('boom');
        target.error(error);
        const [entry] = collector.drain();
        expect(entry).toMatchObject({ level: 'error', message: 'boom', stack: error.stack });
        expect(collector.drain()).toEqual([]);
    });

    it('keeps only the latest entries', () => {
        const target = fakeConsole();
        const collector = collectLogs(target, () => 1, 2);
        ['a', 'b', 'c'].forEach((message) => target.warn(message));
        expect(collector.drain().map(({ message }) => message)).toEqual(['b', 'c']);
    });

    it('puts the console back on stop', () => {
        const target = fakeConsole();
        const { error, warn } = target;
        collectLogs(target).stop();
        expect(target.error).toBe(error);
        expect(target.warn).toBe(warn);
    });
});
