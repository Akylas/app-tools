import type { WebSocketConstructor } from './transport';

// a WebSocket over the platform's own: NSURLSessionWebSocketTask on iOS, OkHttp on Android
export const NativeWebSocket: WebSocketConstructor;
