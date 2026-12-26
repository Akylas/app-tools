import { describe, expect, it } from 'vitest';
import { createJournal } from './journal';

describe('journal', () => {
    it('undoes the changes in reverse order and empties itself', async () => {
        const journal = createJournal();
        const order: string[] = [];
        journal.record('first', () => order.push('first'));
        journal.record('second', () => order.push('second'));
        expect(journal.pending()).toEqual(['first', 'second']);
        const result = await journal.restore();
        expect(order).toEqual(['second', 'first']);
        expect(result).toEqual({ restored: ['second', 'first'], failed: [] });
        expect(journal.pending()).toEqual([]);
    });

    it('waits for an async undo and goes on after one that fails', async () => {
        const journal = createJournal();
        const order: string[] = [];
        journal.record('slow', async () => {
            await Promise.resolve();
            order.push('slow');
        });
        journal.record('broken', () => {
            throw new Error('boom');
        });
        const result = await journal.restore();
        expect(order).toEqual(['slow']);
        expect(result.failed).toEqual([{ label: 'broken', error: 'boom' }]);
        expect(result.restored).toEqual(['slow']);
    });
});
