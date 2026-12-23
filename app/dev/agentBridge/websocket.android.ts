import { type NativeSocket, type NativeSocketHandlers, createWebSocketClass } from './webSocketCore';

const NORMAL_CLOSURE = 1000;
const PING_INTERVAL_SECONDS = 20;

@NativeClass
class Listener extends okhttp3.WebSocketListener {
    handlers: NativeSocketHandlers;

    onOpen() {
        this.handlers.opened();
    }

    // text frames come as a String, binary ones as a ByteString
    onMessage(_socket: okhttp3.WebSocket, payload: string | { utf8(): string }) {
        this.handlers.message(typeof payload === 'string' ? payload : payload.utf8());
    }

    onClosing(socket: okhttp3.WebSocket) {
        socket.close(NORMAL_CLOSURE, null);
    }

    onClosed() {
        this.handlers.closed();
    }

    onFailure(_socket: okhttp3.WebSocket, throwable: java.lang.Throwable) {
        this.handlers.failed(throwable ? String(throwable.getMessage()) : 'failure');
    }
}

export const NativeWebSocket = createWebSocketClass((url, handlers): NativeSocket => {
    const client = new okhttp3.OkHttpClient.Builder().pingInterval(PING_INTERVAL_SECONDS, java.util.concurrent.TimeUnit.SECONDS).build();
    const request = new okhttp3.Request.Builder().url(url).build();
    const listener = new Listener();
    listener.handlers = handlers;
    const socket = client.newWebSocket(request, listener);
    return {
        send(text) {
            socket.send(text);
        },
        close() {
            socket.close(NORMAL_CLOSURE, null);
        }
    };
});
