import { describe, expect, it, vi } from 'vitest';
import { type NativeSocketHandlers, createWebSocketClass } from './webSocketCore';

function setup() {
    const native = { send: vi.fn(), close: vi.fn() };
    let handlers: NativeSocketHandlers;
    const WebSocketClass = createWebSocketClass((_url, given) => {
        handlers = given;
        return native;
    });
    const socket = new WebSocketClass('ws://host:8099');
    return { socket, native, handlers: () => handlers };
}

describe('createWebSocketClass', () => {
    it('starts connecting and opens once the platform socket opened', () => {
        const { socket, handlers } = setup();
        const onopen = vi.fn();
        socket.onopen = onopen;
        expect(socket.readyState).toBe(0);
        handlers().opened();
        handlers().opened();
        expect(socket.readyState).toBe(1);
        expect(onopen).toHaveBeenCalledTimes(1);
    });

    it('gives the text of a message only while open', () => {
        const { socket, handlers } = setup();
        const onmessage = vi.fn();
        socket.onmessage = onmessage;
        handlers().message('early');
        handlers().opened();
        handlers().message('{"type":"welcome"}');
        expect(onmessage).toHaveBeenCalledTimes(1);
        expect(onmessage).toHaveBeenCalledWith({ data: '{"type":"welcome"}' });
    });

    it('sends through the platform socket and refuses to send when not open', () => {
        const { socket, native, handlers } = setup();
        expect(() => socket.send('x')).toThrow('not open');
        handlers().opened();
        socket.send('{"type":"hello"}');
        expect(native.send).toHaveBeenCalledWith('{"type":"hello"}');
    });

    it('reports an error then a single close on a failure', () => {
        const { socket, handlers } = setup();
        const onerror = vi.fn();
        const onclose = vi.fn();
        socket.onerror = onerror;
        socket.onclose = onclose;
        handlers().failed('refused');
        handlers().closed();
        expect(onerror).toHaveBeenCalledWith('refused');
        expect(onclose).toHaveBeenCalledTimes(1);
        expect(socket.readyState).toBe(3);
    });

    it('closes the platform socket once and ends closed', () => {
        const { socket, native, handlers } = setup();
        const onclose = vi.fn();
        socket.onclose = onclose;
        handlers().opened();
        socket.close();
        socket.close();
        expect(socket.readyState).toBe(2);
        expect(native.close).toHaveBeenCalledTimes(1);
        handlers().closed();
        expect(socket.readyState).toBe(3);
        expect(onclose).toHaveBeenCalledTimes(1);
    });
});
