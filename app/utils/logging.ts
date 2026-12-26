import { Sentry } from './sentry';

const originalConsole = {
    log: console.log,
    info: console.info,
    error: console.error,
    warn: console.warn,
    debug: console.debug,
    dir: console.dir
};

function convertArg(arg) {
    const type = typeof arg;
    if (type === 'undefined') {
        return 'undefined';
    } else if (arg === null) {
        return 'null';
    }
    if (Array.isArray(arg)) {
        // one issue with JSON.stringify is that undefined will become null
        return JSON.stringify(arg);
    } else if (type === 'object') {
        const str = arg.toString();
        if (str === '[object Object]') {
            return JSON.stringify(arg);
        } else {
            return str;
        }
    }
    return arg;
}
let inActualLog = false;
function actualLog(level: 'info' | 'log' | 'error' | 'warn' | 'debug', ...args) {
    if (!inActualLog) {
        inActualLog = true;
        if (SENTRY_ENABLED && Sentry) {
            Sentry.addBreadcrumb({
                category: 'console',
                message: args.map(convertArg).join(' '),
                level: level === 'warn' ? 'warning' : level
            });
        }
    }
    // we do it this way allow terser to "drop" it
    if (NO_CONSOLE !== true) {
        originalConsole[level](...args);
    }
    inActualLog = false;
}
let installed = false;
export function install() {
    if (installed || console['augmented'] === true) {
        return;
    }
    installed = true;
    if (SENTRY_ENABLED) {
        console['augmented'] = true;
        console.log = (...args) => actualLog('log', ...args);
        console.info = (...args) => actualLog('info', ...args);
        console.error = (...args) => actualLog('error', ...args);
        console.warn = (...args) => actualLog('warn', ...args);
        console.debug = (...args) => actualLog('debug', ...args);
    }
}
