"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { DraftReviewProjection } from "./interpretation-review-panel";
import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import type { NoteDraft } from "@/lib/note-processing/types";
import {
  isCurrentLocalDay,
  loadSessionDrafts,
  nextLocalMidnight,
  removeSessionDraft,
  saveSessionDrafts,
  upsertSessionDraft,
  type SessionDraftStorage,
  type SessionDraftRecord,
} from "@/lib/evidence/session-draft-storage";
import {
  loadPhotoDraft,
  pruneExpiredPhotoDrafts,
  removePhotoDraft,
  savePhotoDraft,
  type PhotoDraft,
} from "@/lib/evidence/photo-draft-storage";

export type DraftFeedItem = {
  id: string;
  draft: NoteDraft;
  timestamp: string;
  timestampMs: number;
  photo?: PhotoDraft;
  photoMissing?: boolean;
  photoRecoveryWarning?: string;
};

const EMPTY_FEED_ITEMS: DraftFeedItem[] = [];

function sessionRecord(item: DraftFeedItem): SessionDraftRecord {
  return {
    id: item.id,
    rawNote: item.draft.parsed.rawNote,
    capturedAt: item.timestampMs,
    hasPhoto: Boolean(item.photo || item.photoMissing),
  };
}

function formatSessionDraftTimestamp(timestampMs: number): string {
  return new Date(timestampMs).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function getBrowserSessionStorage(): SessionDraftStorage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const PHOTO_RECOVERY_WARNING =
  "This photo is available now but cannot be recovered after a refresh.";

export function useCaptureDrafts(
  workspaceId: string,
  onExpire: (activeIds: Set<string>) => void
) {
  const [draftItems, setDraftItems] = useState<DraftFeedItem[]>([]);
  const [hydratedWorkspaceId, setHydratedWorkspaceId] = useState<string | null>(
    null
  );
  const sessionStorageRef = useRef<SessionDraftStorage | null>(null);
  // Teacher corrections live only in the editor and queue, never in the manifest.
  const [reviewProjections, setReviewProjections] = useState<
    Map<string, DraftReviewProjection>
  >(() => new Map());
  const sessionDraftsReady = hydratedWorkspaceId === workspaceId;

  useEffect(() => {
    const storage = getBrowserSessionStorage();
    sessionStorageRef.current = storage;
    let cancelled = false;
    const hydrationTimer = window.setTimeout(async () => {
      const restored = loadSessionDrafts(storage, workspaceId);
      const restoredItems = await Promise.all(
        restored.drafts.map(async (sessionDraft) => {
          const photo = sessionDraft.hasPhoto
            ? await loadPhotoDraft(workspaceId, sessionDraft.id)
            : null;
          return {
            id: sessionDraft.id,
            draft: buildNoteDraft(sessionDraft.rawNote),
            timestamp: formatSessionDraftTimestamp(sessionDraft.capturedAt),
            timestampMs: sessionDraft.capturedAt,
            photo: photo ?? undefined,
            photoMissing: sessionDraft.hasPhoto && !photo,
            photoRecoveryWarning:
              sessionDraft.hasPhoto && !photo
                ? "The draft photo could not be restored. Choose it again before saving."
                : undefined,
          } satisfies DraftFeedItem;
        })
      );
      const usableItems = restoredItems
        .filter(
          (item) =>
            item.draft.parsed.rawNote.trim() || item.photo || item.photoMissing
        )
        .sort((a, b) => b.timestampMs - a.timestampMs);
      await pruneExpiredPhotoDrafts();
      if (cancelled) return;
      setReviewProjections(new Map());
      setDraftItems(usableItems);
      setHydratedWorkspaceId(workspaceId);
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(hydrationTimer);
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!sessionDraftsReady) {
      return;
    }

    saveSessionDrafts(
      sessionStorageRef.current,
      workspaceId,
      draftItems.map(sessionRecord)
    );
  }, [draftItems, sessionDraftsReady, workspaceId]);

  const purge = useEffectEvent(() => {
    const now = Date.now();
    loadSessionDrafts(sessionStorageRef.current, workspaceId, now);
    void pruneExpiredPhotoDrafts(now);
    const active = draftItems.filter((item) =>
      isCurrentLocalDay(item.timestampMs, now)
    );
    if (active.length === draftItems.length) return;

    const activeIds = new Set(active.map((item) => item.id));
    setDraftItems(active);
    setReviewProjections(
      (current) => new Map([...current].filter(([id]) => activeIds.has(id)))
    );
    onExpire(activeIds);
  });

  useEffect(() => {
    if (!sessionDraftsReady) return;
    let midnightTimer: number | undefined;

    function purgeExpiredDrafts() {
      purge();
    }

    function scheduleMidnightPurge(): void {
      const now = Date.now();
      const delay = Math.max(0, nextLocalMidnight(now) - now + 50);
      midnightTimer = window.setTimeout(() => {
        purgeExpiredDrafts();
        scheduleMidnightPurge();
      }, delay);
    }

    function handleVisibilityChange(): void {
      if (document.visibilityState === "visible") {
        purgeExpiredDrafts();
      }
    }

    window.addEventListener("focus", purgeExpiredDrafts);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    scheduleMidnightPurge();

    return () => {
      if (midnightTimer !== undefined) {
        window.clearTimeout(midnightTimer);
      }
      window.removeEventListener("focus", purgeExpiredDrafts);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [sessionDraftsReady, workspaceId]);

  function setReview(id: string, review: DraftReviewProjection | null) {
    setReviewProjections((current) => {
      const next = new Map(current);
      if (review) next.set(id, review);
      else next.delete(id);
      return next;
    });
  }

  function updateDraft(id: string, changes: Partial<DraftFeedItem>) {
    setDraftItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...changes } : item))
    );
  }

  async function storePhoto(id: string, capturedAt: number, photo: PhotoDraft) {
    const stored = await savePhotoDraft({
      workspaceId,
      draftId: id,
      expiresAt: nextLocalMidnight(capturedAt),
      photo,
    });
    return stored ? undefined : PHOTO_RECOVERY_WARNING;
  }

  async function addDraft(
    draft: NoteDraft,
    { id, capturedAt }: { id: string; capturedAt: number },
    photo?: PhotoDraft
  ) {
    const photoRecoveryWarning = photo
      ? await storePhoto(id, capturedAt, photo)
      : undefined;
    const item: DraftFeedItem = {
      id,
      draft,
      timestamp: formatSessionDraftTimestamp(capturedAt),
      timestampMs: capturedAt,
      photo,
      photoRecoveryWarning,
    };
    upsertSessionDraft(
      sessionStorageRef.current,
      workspaceId,
      sessionRecord(item)
    );
    setDraftItems((current) => [item, ...current]);
  }

  function editDraft(item: DraftFeedItem, draft: NoteDraft) {
    if (item.draft.parsed.rawNote === draft.parsed.rawNote) return;
    upsertSessionDraft(
      sessionStorageRef.current,
      workspaceId,
      sessionRecord({ ...item, draft })
    );
    setReview(item.id, null);
    updateDraft(item.id, { draft });
  }

  async function changePhoto(item: DraftFeedItem, photo?: PhotoDraft) {
    if (!photo) void removePhotoDraft(workspaceId, item.id);
    const photoRecoveryWarning = photo
      ? await storePhoto(item.id, item.timestampMs, photo)
      : undefined;
    updateDraft(item.id, { photo, photoMissing: false, photoRecoveryWarning });
  }

  async function removeDraft(id: string) {
    removeSessionDraft(sessionStorageRef.current, workspaceId, id);
    setReview(id, null);
    setDraftItems((current) => current.filter((item) => item.id !== id));
    await removePhotoDraft(workspaceId, id);
  }

  return {
    ready: sessionDraftsReady,
    items: sessionDraftsReady ? draftItems : EMPTY_FEED_ITEMS,
    reviewProjections,
    setReview,
    addDraft,
    editDraft,
    removeDraft,
    changePhoto,
  };
}
