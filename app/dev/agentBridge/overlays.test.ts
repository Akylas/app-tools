import { describe, expect, it, vi } from 'vitest';
import { createJournal } from './journal';
import { trackOverlays } from './overlays';
import type { ViewLike } from './tools/screen';

function makeViewClass() {
    const lifecycle = { calls: [] as string[] };
    class FakeView {
        parent: FakeView | null = null;
        eachChild() {}
        notify() {}
        callLoaded() {
            lifecycle.calls.push('loaded');
        }
        callUnloaded() {
            lifecycle.calls.push('unloaded');
        }
    }
    return { FakeView, lifecycle };
}

function asView(view: object): ViewLike {
    return Object.assign(view, { eachChild() {}, notify() {} });
}

describe('trackOverlays', () => {
    it('lists the views that load without a parent, until they unload, and keeps the original lifecycle', () => {
        const { FakeView, lifecycle } = makeViewClass();
        const tracker = trackOverlays({ journal: createJournal() }, FakeView);
        const dialog = new FakeView();
        const child = new FakeView();
        child.parent = dialog;
        dialog.callLoaded();
        child.callLoaded();
        expect(tracker.roots()).toEqual([dialog]);
        dialog.callUnloaded();
        expect(tracker.roots()).toEqual([]);
        expect(lifecycle.calls).toEqual(['loaded', 'loaded', 'unloaded']);
        tracker.stop();
    });

    it('leaves out the root view of the app and its content, and follows a dialog that has the root view as parent', () => {
        const { FakeView } = makeViewClass();
        const content = new FakeView();
        const root = Object.assign(new FakeView(), { content });
        content.parent = root;
        const tracker = trackOverlays({ journal: createJournal(), appRoot: () => asView(root) }, FakeView);
        root.callLoaded();
        content.callLoaded();
        expect(tracker.roots()).toEqual([]);
        const dialog = new FakeView();
        dialog.parent = root;
        dialog.callLoaded();
        expect(tracker.roots()).toEqual([dialog]);
        tracker.stop();
    });

    it('records one undo that closes the overlays, last opened first, on restore', async () => {
        const { FakeView } = makeViewClass();
        const journal = createJournal();
        const closed: unknown[] = [];
        const tracker = trackOverlays({ journal, dismiss: (view) => closed.push(view) && true }, FakeView);
        const first = new FakeView();
        const second = new FakeView();
        first.callLoaded();
        second.callLoaded();
        expect(journal.pending()).toHaveLength(1);
        const result = await journal.restore();
        expect(result.failed).toEqual([]);
        expect(closed).toEqual([second, first]);
        tracker.stop();
    });

    it('closes a dialog by its closeCallback, and a modal by closeModal, when the app does not handle it', async () => {
        const { FakeView } = makeViewClass();
        const journal = createJournal();
        const tracker = trackOverlays({ journal }, FakeView);
        const closeCallback = vi.fn();
        const closeModal = vi.fn();
        const dialog = Object.assign(new FakeView(), { bindingContext: { closeCallback } });
        const modal = Object.assign(new FakeView(), { closeModal });
        dialog.callLoaded();
        modal.callLoaded();
        await journal.restore();
        expect(closeCallback).toHaveBeenCalledTimes(1);
        expect(closeModal).toHaveBeenCalledTimes(1);
        tracker.stop();
    });

    it('records the undo again for the overlays opened after a restore', async () => {
        const { FakeView } = makeViewClass();
        const journal = createJournal();
        const tracker = trackOverlays({ journal, dismiss: () => true }, FakeView);
        new FakeView().callLoaded();
        await journal.restore();
        new FakeView().callLoaded();
        expect(journal.pending()).toHaveLength(1);
        tracker.stop();
    });

    it('does not list, nor wait for, a view that says it is not loaded anymore', async () => {
        const { FakeView } = makeViewClass();
        const journal = createJournal();
        const tracker = trackOverlays({ journal, dismiss: () => true }, FakeView);
        const gone = Object.assign(new FakeView(), { isLoaded: true });
        gone.callLoaded();
        gone.isLoaded = false;
        expect(tracker.roots()).toEqual([]);
        const started = Date.now();
        await journal.restore();
        expect(Date.now() - started).toBeLessThan(500);
        tracker.stop();
    });

    it('caps the whole restore, whatever the number of views that do not close', async () => {
        const { FakeView } = makeViewClass();
        const journal = createJournal();
        const tracker = trackOverlays({ journal, dismiss: () => true, closeTimeoutMs: 120 }, FakeView);
        for (let count = 0; count < 4; count++) {
            new FakeView().callLoaded();
        }
        const started = Date.now();
        await journal.restore();
        expect(Date.now() - started).toBeLessThan(400);
        tracker.stop();
    });

    it('resolves on the unload event of the view, without a polling delay', async () => {
        const { FakeView } = makeViewClass();
        const journal = createJournal();
        const dialog = new FakeView();
        const tracker = trackOverlays({ journal, dismiss: () => setTimeout(() => dialog.callUnloaded(), 5) }, FakeView);
        dialog.callLoaded();
        const started = Date.now();
        await journal.restore();
        expect(Date.now() - started).toBeLessThan(40);
        tracker.stop();
    });

    it('lets a press wait for an overlay to close, and not at all for one that is already closed', async () => {
        const { FakeView } = makeViewClass();
        const dialog = new FakeView();
        const tracker = trackOverlays({ journal: createJournal() }, FakeView);
        dialog.callLoaded();
        const closing = tracker.untilClosed(dialog, 1000);
        setTimeout(() => dialog.callUnloaded(), 5);
        const started = Date.now();
        await closing;
        expect(Date.now() - started).toBeLessThan(40);
        await tracker.untilClosed(dialog, 1000);
        expect(Date.now() - started).toBeLessThan(60);
        tracker.stop();
    });

    it('puts the lifecycle back on stop', () => {
        const { FakeView } = makeViewClass();
        const before = FakeView.prototype.callLoaded;
        const tracker = trackOverlays({ journal: createJournal() }, FakeView);
        expect(FakeView.prototype.callLoaded).not.toBe(before);
        tracker.stop();
        expect(FakeView.prototype.callLoaded).toBe(before);
    });
});
