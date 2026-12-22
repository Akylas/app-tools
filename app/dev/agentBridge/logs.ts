import type { LogEntry } from './protocol';

export interface LogCollector {
    drain(): LogEntry[];
    stop(): void;
}

export function collectLogs(target: Pick<Console, 'error' | 'warn'>, now: () => number = Date.now, limit = 50): LogCollector {
    let entries: LogEntry[] = [];
    const originals = { error: target.error, warn: target.warn };

    function describe(arg: unknown) {
        if (arg instanceof Error) {
            return arg.message;
        }
        return typeof arg === 'string' ? arg : JSON.stringify(arg) ?? String(arg);
    }

    function hook(level: 'error' | 'warn') {
        target[level] = (...args: unknown[]) => {
            const error = args.find((arg): arg is Error => arg instanceof Error);
            let message: string;
            try {
                message = args.map(describe).join(' ');
            } catch {
                message = String(args[0]);
            }
            entries.push({ level, message, at: now(), ...(error?.stack ? { stack: error.stack } : {}) });
            entries = entries.slice(-limit);
            originals[level].apply(target, args);
        };
    }

    hook('error');
    hook('warn');
    return {
        drain() {
            const drained = entries;
            entries = [];
            return drained;
        },
        stop() {
            target.error = originals.error;
            target.warn = originals.warn;
        }
    };
}
