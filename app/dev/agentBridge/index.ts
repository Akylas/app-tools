import { DEFAULT_PORT, currentPlatform, defaultHost, randomId, simulatorUdid } from './environment';
import { type Journal, createJournal } from './journal';
import { collectLogs } from './logs';
import { type OverlayOptions, type OverlayTracker, trackOverlays } from './overlays';
import { PROTOCOL_VERSION } from './protocol';
import { type Registry, type ToolEntry, createRegistry } from './registry';
import { AGENT_BRIDGE_SENTINEL } from './sentinel';
import { type AppToolsOptions, appTools } from './tools/app';
import { type ScreenOptions, type ViewLike, screenTools } from './tools/screen';
import { type SettingsOptions, settingsTools } from './tools/settings';
import { type WebSocketConstructor, createTransport } from './transport';
import { NativeWebSocket } from './websocket';

const IOS_DISMISS_GRACE_MS = 250;

export interface AgentBridgeOptions {
    // the name of the app: with the platform it is how the daemon finds the same app again after a reload
    name: string;
    // your own tools: JSON in, JSON out. They replace a built-in tool of the same name
    tools?: Record<string, ToolEntry>;
    // 127.0.0.1: an iOS simulator shares the network of the Mac, an Android device needs `adb reverse tcp:8099 tcp:8099`
    host?: string;
    port?: number;
    token?: string;
    installId?: string;
    // NativeScript has no global WebSocket: by default the platform one of ./websocket
    WebSocket?: WebSocketConstructor;
    navigate?: AppToolsOptions['navigate'];
    info?: AppToolsOptions['info'];
    settingsStore?: SettingsOptions['store'];
    screenHost?: ScreenOptions['host'];
    // views outside the page the bridge cannot find itself. Dialogs, popovers, sheets and modals are found as they load
    extraRoots?: ScreenOptions['extraRoots'];
    // closes an overlay on bridge.restore when the default (closeModal, closeCallback) does not: returns true when it did
    dismissOverlay?: OverlayOptions['dismiss'];
    // font family -> glyph -> name of the icon fonts of the app: icon glyphs show as [name] in the snapshot
    iconFonts?: ScreenOptions['iconFonts'];
}

export interface AgentBridge {
    registry: Registry;
    journal: Journal;
    sendEvent(name: string, data?: unknown): void;
    stop(): void;
}

export function startAgentBridge(options: AgentBridgeOptions): AgentBridge {
    const platform = currentPlatform();
    const host = options.host ?? defaultHost();
    const url = `ws://${host}:${options.port ?? DEFAULT_PORT}`;
    const journal = createJournal();
    const registry = createRegistry();
    let overlays: OverlayTracker | undefined;
    let stopped = false;
    import('@nativescript/core')
        .then(({ Application, View }) => {
            if (!stopped && View?.prototype) {
                overlays = trackOverlays({ journal, dismiss: options.dismissOverlay, appRoot: () => Application.getRootView() }, View);
            }
        })
        .catch((error) => console.error('agent-bridge: cannot follow the dialogs', error));
    // UIKit drops a pop that comes while a dialog is still sliding away: the unload event is not the end of it
    const dismissGraceMs = platform === 'ios' ? IOS_DISMISS_GRACE_MS : 0;
    async function overlayClosed(overlay: ViewLike, timeoutMs: number) {
        if (!overlays) {
            await new Promise((resolve) => setTimeout(resolve, timeoutMs));
            return;
        }
        const wasOpen = overlays.roots().includes(overlay);
        await overlays.untilClosed(overlay, timeoutMs);
        if (wasOpen && dismissGraceMs) {
            await new Promise((resolve) => setTimeout(resolve, dismissGraceMs));
        }
    }
    registry.addAll({
        ...screenTools({ host: options.screenHost, extraRoots: () => [...(overlays?.roots() ?? []), ...(options.extraRoots?.() ?? [])], iconFonts: options.iconFonts, overlayClosed, journal }),
        ...settingsTools({ store: options.settingsStore, journal }),
        ...appTools({ info: { name: options.name, ...options.info }, navigate: options.navigate, journal }),
        'bridge.restore': { description: 'Undoes what the agent changed, last change first.', handler: () => journal.restore() },
        'bridge.pending': { description: 'What bridge.restore would undo.', handler: () => journal.pending() },
        ...options.tools
    });
    const logs = collectLogs(console);
    const transport = createTransport({
        url,
        WebSocket: options.WebSocket ?? NativeWebSocket,
        registry,
        token: options.token,
        drainLogs: logs.drain,
        device: {
            deviceId: randomId(),
            installId: options.installId ?? randomId(),
            name: options.name,
            platform,
            protocol: PROTOCOL_VERSION,
            runtime: platform,
            framework: 'nativescript',
            udid: platform === 'ios' ? simulatorUdid() : undefined
        },
        onStatus: (status, detail) => console.log(`[agent-bridge ${AGENT_BRIDGE_SENTINEL}] ${status} ${url}${detail ? ` (${detail})` : ''}`)
    });
    transport.start();
    return {
        registry,
        journal,
        sendEvent: transport.sendEvent,
        stop() {
            stopped = true;
            overlays?.stop();
            transport.stop();
            logs.stop();
        }
    };
}
