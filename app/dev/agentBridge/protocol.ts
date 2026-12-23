export const PROTOCOL_VERSION = 1;
export const MAX_FRAME_BYTES = 16 * 1024 * 1024;
export const MAX_HELLO_BYTES = 64 * 1024;

export interface ToolInfo {
    name: string;
    description?: string;
}

export interface DeviceInfo {
    deviceId: string;
    installId?: string;
    name: string;
    platform: string;
    protocol: number;
    // the native runtimes of agent-bridge: its daemon refuses any other value
    runtime?: 'rn' | 'nitroui' | 'ios' | 'android' | 'web';
    // extra fields: the daemon ignores them
    framework?: string;
    udid?: string;
    tools: ToolInfo[];
}

export interface LogEntry {
    level: 'error' | 'warn';
    message: string;
    at: number;
    stack?: string;
}

export type AppFrame =
    | { type: 'hello'; protocolVersion: number; token?: string; device: DeviceInfo }
    | { type: 'result'; id: string | number; from: string; ok: boolean; value?: unknown; error?: string; ms: number; logs?: LogEntry[] }
    | { type: 'toolsChanged'; tools: ToolInfo[] }
    | { type: 'event'; name: string; data?: unknown };

export type DaemonFrame =
    | { type: 'welcome'; protocolVersion: number }
    | { type: 'error'; code: string; message: string }
    | { type: 'call'; id: string | number; tool: string; args: unknown[] }
    | { type: 'listTools' };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function utf8Length(text: string) {
    let bytes = 0;
    for (let index = 0; index < text.length; index++) {
        const code = text.charCodeAt(index);
        if (code < 0x80) {
            bytes += 1;
        } else if (code < 0x800) {
            bytes += 2;
        } else if (code >= 0xd800 && code <= 0xdbff) {
            // a surrogate pair is 4 bytes
            bytes += 4;
            index++;
        } else {
            bytes += 3;
        }
    }
    return bytes;
}

function fitsIn(text: string, limit: number) {
    // 3 bytes at most per UTF-16 unit: no need to count a short text
    return text.length * 3 <= limit || utf8Length(text) <= limit;
}

export function encodeFrame(frame: AppFrame): string {
    let text = JSON.stringify(frame);
    if (frame.type === 'hello' && !fitsIn(text, MAX_HELLO_BYTES)) {
        const tools = frame.device.tools.map(({ name }) => ({ name }));
        text = JSON.stringify({ ...frame, device: { ...frame.device, tools } });
    }
    if (!fitsIn(text, frame.type === 'hello' ? MAX_HELLO_BYTES : MAX_FRAME_BYTES)) {
        throw new Error(`frame '${frame.type}' too large`);
    }
    return text;
}

export function decodeDaemonFrame(input: unknown): DaemonFrame | null {
    if (typeof input !== 'string') {
        return null;
    }
    let data: unknown;
    try {
        data = JSON.parse(input);
    } catch {
        return null;
    }
    if (!isRecord(data)) {
        return null;
    }
    switch (data.type) {
        case 'welcome':
            return { type: 'welcome', protocolVersion: typeof data.protocolVersion === 'number' ? data.protocolVersion : PROTOCOL_VERSION };
        case 'error':
            return { type: 'error', code: String(data.code ?? ''), message: String(data.message ?? '') };
        case 'listTools':
            return { type: 'listTools' };
        case 'call': {
            const { id, tool, args } = data;
            if ((typeof id !== 'string' && typeof id !== 'number') || typeof tool !== 'string' || (args !== undefined && !Array.isArray(args))) {
                return null;
            }
            return { type: 'call', id, tool, args: Array.isArray(args) ? args : [] };
        }
        default:
            return null;
    }
}
