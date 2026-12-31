"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  NOTHING_WRITTEN,
  type DraftsSnapshot,
  type DraftStore,
  type UnfinishedCapture,
} from "@/lib/drafts/draft-store";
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

function usePageStore<Value>(
  workspaceId: string,
  read: (store: DraftStore) => Value,
  beforeLoading: Value
): Value {
  const subscribe = useCallback(
    (listener: () => void) => getPageDraftStore(workspaceId).subscribe(listener),
    [workspaceId]
  );
  return useSyncExternalStore(
    subscribe,
    () => read(getPageDraftStore(workspaceId)),
    () => beforeLoading
  );
}

export function usePageDrafts(workspaceId: string): DraftsSnapshot {
  return usePageStore(
    workspaceId,
    (store) => store.getSnapshot(),
    BEFORE_LOADING
  );
}

/** What is being written for one student, or for whoever the note will name. */
export function useUnfinishedCapture(
  workspaceId: string,
  studentId: string | null
): [UnfinishedCapture, (changes: Partial<UnfinishedCapture>) => void] {
  const capture = usePageStore(
    workspaceId,
    (store) => store.unfinishedCapture(studentId),
    NOTHING_WRITTEN
  );
  return [
    capture,
    (changes) =>
      getPageDraftStore(workspaceId).changeUnfinishedCapture(studentId, changes),
  ];
}

function warnBeforeLosingWork(store: DraftStore, event: BeforeUnloadEvent): void {
  const { drafts, keepsUnsyncedWork } = store.getSnapshot();
  const { atRisk } = store;
  if (
    atRisk.captures > 0 ||
    (!keepsUnsyncedWork && atRisk.drafts > 0) ||
    drafts.some((draft) => draft.photoAtRisk)
  ) {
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
