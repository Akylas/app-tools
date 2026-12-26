import type { ToolInfo } from './protocol';

export type ToolHandler = (...args: any[]) => unknown;
export type ToolEntry = ToolHandler | { description?: string; handler: ToolHandler };

export interface Registry {
    add(name: string, entry: ToolEntry): void;
    addAll(entries: Record<string, ToolEntry>): void;
    remove(name: string): void;
    get(name: string): ToolHandler | undefined;
    list(): ToolInfo[];
    onChange(listener: () => void): () => void;
}

interface Registered {
    description?: string;
    handler: ToolHandler;
}

function normalize(entry: ToolEntry): Registered {
    return typeof entry === 'function' ? { handler: entry } : entry;
}

export function createRegistry(): Registry {
    const tools = new Map<string, Registered>();
    const listeners = new Set<() => void>();
    const notify = () => listeners.forEach((listener) => listener());
    return {
        add(name, entry) {
            tools.set(name, normalize(entry));
            notify();
        },
        addAll(entries) {
            Object.entries(entries).forEach(([name, entry]) => tools.set(name, normalize(entry)));
            notify();
        },
        remove(name) {
            if (tools.delete(name)) {
                notify();
            }
        },
        get: (name) => tools.get(name)?.handler,
        list: () =>
            [...tools.entries()]
                .sort(([first], [second]) => first.localeCompare(second))
                .map(([name, { description }]) => (description ? { name, description } : { name })),
        onChange(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        }
    };
}
