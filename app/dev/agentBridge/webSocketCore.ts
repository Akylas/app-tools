import type { WebSocketConstructor, WebSocketLike } from './transport';

const CONNECTING = 0;
const OPEN = 1;
const CLOSING = 2;
const CLOSED = 3;

// what a native socket reports: the platform files translate their own listener into these calls
export interface NativeSocketHandlers {
    opened(): void;
    message(text: string): void;
    // the socket is over, by us, by the daemon or after a failure
    closed(): void;
    failed(reason: string): void;
}

export interface NativeSocket {
    send(text: string): void;
    close(): void;
}

export type NativeSocketFactory = (url: string, handlers: NativeSocketHandlers) => NativeSocket;

// the WebSocket subset the transport needs, on top of a platform socket
export function createWebSocketClass(factory: NativeSocketFactory): WebSocketConstructor {
    return class NativeWebSocket implements WebSocketLike {
        readyState = CONNECTING;
        onopen: (() => void) | null = null;
        onmessage: ((event: { data: unknown }) => void) | null = null;
        onclose: (() => void) | null = null;
        onerror: ((event?: unknown) => void) | null = null;
        private readonly socket: NativeSocket;

        constructor(url: string) {
            this.socket = factory(url, {
                opened: () => {
                    if (this.readyState === CONNECTING) {
                        this.readyState = OPEN;
                        this.onopen?.();
                    }
                },
                message: (text) => {
                    if (this.readyState === OPEN) {
                        this.onmessage?.({ data: text });
                    }
                },
                closed: () => this.finish(),
                failed: (reason) => {
                    if (this.readyState !== CLOSED) {
                        this.onerror?.(reason);
                    }
                    this.finish();
                }
            });
        }

        send(text: string) {
            if (this.readyState !== OPEN) {
                throw new Error('agent-bridge: the socket is not open');
            }
            this.socket.send(text);
        }

        close() {
            if (this.readyState === CLOSED || this.readyState === CLOSING) {
                return;
            }
            this.readyState = CLOSING;
            this.socket.close();
        }

        private finish() {
            if (this.readyState !== CLOSED) {
                this.readyState = CLOSED;
                this.onclose?.();
            }
        }
    };
}
