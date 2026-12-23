import { describe, expect, it } from 'vitest';
import { type AppFrame, MAX_FRAME_BYTES, MAX_HELLO_BYTES, decodeDaemonFrame, encodeFrame } from './protocol';

const device = { deviceId: 'dev-1', name: 'demo', platform: 'ios', protocol: 1, tools: [{ name: 'app.info', description: 'About the app' }] };

describe('encodeFrame', () => {
    it('writes a frame as one line of JSON', () => {
        const frame: AppFrame = { type: 'toolsChanged', tools: [{ name: 'a' }] };
        expect(JSON.parse(encodeFrame(frame))).toEqual(frame);
    });

    it('refuses a frame over 16 MiB', () => {
        const frame: AppFrame = { type: 'event', name: 'big', data: 'x'.repeat(MAX_FRAME_BYTES) };
        expect(() => encodeFrame(frame)).toThrow(/too large/);
    });

    it('keeps a hello under 64 KiB by dropping the tool descriptions', () => {
        const tools = Array.from({ length: 600 }, (_unused, index) => ({ name: `tool.${index}`, description: 'd'.repeat(150) }));
        const text = encodeFrame({ type: 'hello', protocolVersion: 1, device: { ...device, tools } });
        expect(text.length).toBeLessThan(MAX_HELLO_BYTES);
        expect(JSON.parse(text).device.tools[0]).toEqual({ name: 'tool.0' });
    });

    it('keeps the descriptions of a small hello', () => {
        const text = encodeFrame({ type: 'hello', protocolVersion: 1, device });
        expect(JSON.parse(text).device.tools[0].description).toBe('About the app');
    });
});

describe('decodeDaemonFrame', () => {
    it('reads a welcome', () => {
        expect(decodeDaemonFrame('{"type":"welcome","protocolVersion":1}')).toEqual({ type: 'welcome', protocolVersion: 1 });
    });

    it('reads an error', () => {
        expect(decodeDaemonFrame('{"type":"error","code":"unauthorized","message":"no"}')).toEqual({ type: 'error', code: 'unauthorized', message: 'no' });
    });

    it('reads a call with its arguments, string or number id', () => {
        expect(decodeDaemonFrame('{"type":"call","id":"7","tool":"screen.press","args":["@3"]}')).toEqual({ type: 'call', id: '7', tool: 'screen.press', args: ['@3'] });
        expect(decodeDaemonFrame('{"type":"call","id":7,"tool":"app.info"}')).toEqual({ type: 'call', id: 7, tool: 'app.info', args: [] });
    });

    it('ignores the extra fields of a call', () => {
        expect(decodeDaemonFrame('{"type":"call","id":"1","tool":"t","args":[],"journalAck":"x","more":true}')).toEqual({ type: 'call', id: '1', tool: 't', args: [] });
    });

    it('reads listTools', () => {
        expect(decodeDaemonFrame('{"type":"listTools"}')).toEqual({ type: 'listTools' });
    });

    it('ignores a type it does not know', () => {
        expect(decodeDaemonFrame('{"type":"somethingNew","a":1}')).toBeNull();
    });

    it.each([
        ['not json', 'nope'],
        ['a json array', '[1]'],
        ['no type', '{"id":1}'],
        ['a call without tool', '{"type":"call","id":"1"}'],
        ['a call without id', '{"type":"call","tool":"t"}'],
        ['a call with args that are not an array', '{"type":"call","id":"1","tool":"t","args":{}}'],
        ['binary data', new ArrayBuffer(4)]
    ])('ignores %s', (_label, input) => {
        expect(decodeDaemonFrame(input)).toBeNull();
    });
});
