export type Undo = () => unknown;

export interface RestoreResult {
    restored: string[];
    failed: { label: string; error: string }[];
}

export interface Journal {
    record(label: string, undo: Undo): void;
    pending(): string[];
    restore(): Promise<RestoreResult>;
}

interface Entry {
    label: string;
    undo: Undo;
}

export function createJournal(): Journal {
    let entries: Entry[] = [];
    return {
        record(label, undo) {
            entries.push({ label, undo });
        },
        pending: () => entries.map(({ label }) => label),
        async restore() {
            const result: RestoreResult = { restored: [], failed: [] };
            const toUndo = entries.reverse();
            entries = [];
            for (const { label, undo } of toUndo) {
                try {
                    await undo();
                    result.restored.push(label);
                } catch (error) {
                    result.failed.push({ label, error: error instanceof Error ? error.message : String(error) });
                }
            }
            return result;
        }
    };
}
