// @vitest-environment jsdom

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  useDraftSync,
  usePageDrafts,
} from "@/components/dashboard/use-page-drafts";
import type { DraftEvent, DraftsSnapshot, OpenDraft } from "@/lib/drafts/draft-store";

const mocks = vi.hoisted(() => ({
  store: {} as Record<string, unknown>,
  stopWatchingTabs: vi.fn(),
}));

vi.mock("@/lib/drafts/page-draft-store", () => ({
  getPageDraftStore: () => mocks.store,
  clearWhenAnotherTabSignsOut: () => mocks.stopWatchingTabs,
}));

let store: ReturnType<typeof createStore>;

function createStore() {
  const listeners = new Set<() => void>();
  const events = new Set<(event: DraftEvent) => void>();
  let snapshot: DraftsSnapshot = {
    status: "ready",
    drafts: [],
    connection: "connected",
    lockedDrafts: 0,
    keepsUnsyncedWork: true,
  };
  return {
    atRisk: { captures: 0, drafts: 0, photos: 0 },
    start: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue(undefined),
    refreshIfOlderThan: vi.fn(),
    saveBeforeHiding: vi.fn(),
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onEvent: (listener: (event: DraftEvent) => void) => {
      events.add(listener);
      return () => events.delete(listener);
    },
    update(changes: Partial<DraftsSnapshot>) {
      snapshot = { ...snapshot, ...changes };
      for (const listener of listeners) listener();
    },
    watchers: () => events.size,
  };
}

function Page() {
  useDraftSync("workspace_1");
  const { keepsUnsyncedWork } = usePageDrafts("workspace_1");
  return <p>{keepsUnsyncedWork ? "Kept" : "Not kept"}</p>;
}

function setVisibility(state: DocumentVisibilityState): void {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
}

function leavePage(): Event {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  store = createStore();
  mocks.store = store;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("page drafts", () => {
  it("starts syncing and shows each change", () => {
    render(<Page />);
    expect(store.start).toHaveBeenCalledOnce();
    expect(screen.getByText("Kept")).toBeTruthy();

    act(() => store.update({ keepsUnsyncedWork: false }));
    expect(screen.getByText("Not kept")).toBeTruthy();
  });

  it.each(["focus", "online", "pageshow"])(
    "looks for other devices' work on %s",
    (type) => {
      render(<Page />);
      window.dispatchEvent(new Event(type));
      expect(store.refresh).toHaveBeenCalledOnce();
    }
  );

  it("looks again when a page that stayed open is used", () => {
    render(<Page />);
    window.dispatchEvent(new Event("pointerdown"));
    window.dispatchEvent(new Event("keydown"));
    expect(store.refreshIfOlderThan.mock.calls).toEqual([[30_000], [30_000]]);
  });

  it("saves waiting work before the page is hidden or closed", () => {
    render(<Page />);
    setVisibility("hidden");
    expect(store.saveBeforeHiding).toHaveBeenCalledTimes(1);
    expect(store.refresh).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("pagehide"));
    expect(store.saveBeforeHiding).toHaveBeenCalledTimes(2);

    setVisibility("visible");
    expect(store.refresh).toHaveBeenCalledOnce();
  });

  it("warns about leaving only when unsynced work would be lost", () => {
    render(<Page />);
    expect(leavePage().defaultPrevented).toBe(false);

    store.atRisk = { captures: 0, drafts: 1, photos: 0 };
    expect(leavePage().defaultPrevented).toBe(false);

    act(() => store.update({ keepsUnsyncedWork: false }));
    expect(leavePage().defaultPrevented).toBe(true);
  });

  it("warns about leaving while a note is not captured yet", () => {
    render(<Page />);
    store.atRisk = { captures: 1, drafts: 0, photos: 0 };
    expect(leavePage().defaultPrevented).toBe(true);
  });

  it("warns about leaving when a photo is only in this page's memory", () => {
    render(<Page />);
    const draft = { photoAtRisk: false } as OpenDraft;
    act(() => store.update({ drafts: [draft] }));
    expect(leavePage().defaultPrevented).toBe(false);

    act(() => store.update({ drafts: [{ ...draft, photoAtRisk: true }] }));
    expect(leavePage().defaultPrevented).toBe(true);
  });

  it("stops watching the page when the app shell goes away", () => {
    const { unmount } = render(<Page />);
    expect(store.watchers()).toBe(1);

    unmount();
    window.dispatchEvent(new Event("focus"));
    expect(store.refresh).not.toHaveBeenCalled();
    expect(store.watchers()).toBe(0);
    expect(mocks.stopWatchingTabs).toHaveBeenCalledOnce();
  });
});
