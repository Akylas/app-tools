import { type NativeSocket, type NativeSocketHandlers, createWebSocketClass } from './webSocketCore';

const NORMAL_CLOSURE = 1000;

// the delegate is a native object: a JS property set on it is gone by the time the native side calls back.
// The handlers of a socket are found from the description of its task instead
const socketHandlers = new Map<string, NativeSocketHandlers>();
let lastSocketId = 0;

function handlersOf(task: NSURLSessionTask) {
    return socketHandlers.get(task.taskDescription);
}

@NativeClass
class SocketDelegate extends NSObject implements NSURLSessionWebSocketDelegate {
    public static ObjCProtocols = [NSURLSessionWebSocketDelegate];

    URLSessionWebSocketTaskDidOpenWithProtocol(_session: NSURLSession, task: NSURLSessionWebSocketTask) {
        handlersOf(task)?.opened();
    }

    URLSessionWebSocketTaskDidCloseWithCodeReason(_session: NSURLSession, task: NSURLSessionWebSocketTask) {
        handlersOf(task)?.closed();
    }

    URLSessionTaskDidCompleteWithError(_session: NSURLSession, task: NSURLSessionTask, error: NSError) {
        const handlers = handlersOf(task);
        if (error) {
            handlers?.failed(error.localizedDescription);
        } else {
            handlers?.closed();
        }
    }
}

// the runtime wraps the task as a plain NSURLSessionTask, which has none of these methods: call them from the class
const webSocketTask = NSURLSessionWebSocketTask.prototype;

function receive(task: NSURLSessionWebSocketTask, handlers: NativeSocketHandlers) {
    webSocketTask.receiveMessageWithCompletionHandler.call(task, (message: NSURLSessionWebSocketMessage, error: NSError) => {
        if (error || !message) {
            // the delegate reports the failure
            return;
        }
        const text = message.string ?? (message.data ? NSString.alloc().initWithDataEncoding(message.data, NSUTF8StringEncoding).toString() : null);
        if (text !== null) {
            handlers.message(text);
        }
        receive(task, handlers);
    });
}

export const NativeWebSocket = createWebSocketClass((url, handlers): NativeSocket => {
    const socketId = `agent-bridge-${++lastSocketId}`;
    socketHandlers.set(socketId, handlers);
    const session = NSURLSession.sessionWithConfigurationDelegateDelegateQueue(NSURLSessionConfiguration.defaultSessionConfiguration, new SocketDelegate(), NSOperationQueue.mainQueue);
    const task = session.webSocketTaskWithURL(NSURL.URLWithString(url));
    task.taskDescription = socketId;
    task.resume();
    receive(task, handlers);
    return {
        send(text) {
            webSocketTask.sendMessageCompletionHandler.call(task, NSURLSessionWebSocketMessage.alloc().initWithString(text), (error: NSError) => {
                if (error) {
                    handlers.failed(error.localizedDescription);
                }
            });
        },
        close() {
            webSocketTask.cancelWithCloseCodeReason.call(task, NORMAL_CLOSURE, null);
            session.finishTasksAndInvalidate();
            socketHandlers.delete(socketId);
        }
    };
});
