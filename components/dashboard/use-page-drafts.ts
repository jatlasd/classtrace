"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { DraftsSnapshot, DraftStore } from "@/lib/drafts/draft-store";
import {
  clearWhenAnotherTabSignsOut,
  getPageDraftStore,
} from "@/lib/drafts/page-draft-store";

/** Another device may have changed drafts while this page sat untouched. */
const STALE_AFTER_MS = 30_000;

const BEFORE_LOADING: DraftsSnapshot = {
  status: "loading",
  drafts: [],
  connection: "unknown",
  lockedDrafts: 0,
  keepsUnsyncedWork: true,
};

export function usePageDrafts(workspaceId: string): DraftsSnapshot {
  const subscribe = useCallback(
    (listener: () => void) => getPageDraftStore(workspaceId).subscribe(listener),
    [workspaceId]
  );
  return useSyncExternalStore(
    subscribe,
    () => getPageDraftStore(workspaceId).getSnapshot(),
    () => BEFORE_LOADING
  );
}

function warnBeforeLosingWork(store: DraftStore, event: BeforeUnloadEvent): void {
  const { drafts, keepsUnsyncedWork } = store.getSnapshot();
  const losesChanges = !keepsUnsyncedWork && store.atRisk.drafts > 0;
  if (losesChanges || drafts.some((draft) => draft.photoAtRisk)) {
    event.preventDefault();
  }
}

/** Mounted once in the app shell, so drafts sync on every page. */
export function useDraftSync(workspaceId: string): void {
  useEffect(() => {
    const store = getPageDraftStore(workspaceId);
    const listeners = new AbortController();
    const options = { signal: listeners.signal, passive: true };

    const refresh = () => void store.refresh();
    const refreshIfStale = () => store.refreshIfOlderThan(STALE_AFTER_MS);
    window.addEventListener("focus", refresh, options);
    window.addEventListener("online", refresh, options);
    window.addEventListener("pageshow", refresh, options);
    window.addEventListener("pagehide", () => store.saveBeforeHiding(), options);
    window.addEventListener("pointerdown", refreshIfStale, options);
    window.addEventListener("keydown", refreshIfStale, options);
    window.addEventListener(
      "beforeunload",
      (event) => warnBeforeLosingWork(store, event),
      { signal: listeners.signal }
    );
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.visibilityState === "visible") refresh();
        else store.saveBeforeHiding();
      },
      options
    );
    const stopWatchingEvents = store.onEvent((event) => {
      if (event.type === "other_account") window.location.reload();
    });
    const stopWatchingTabs = clearWhenAnotherTabSignsOut();
    void store.start();

    return () => {
      listeners.abort();
      stopWatchingEvents();
      stopWatchingTabs();
    };
  }, [workspaceId]);
}
