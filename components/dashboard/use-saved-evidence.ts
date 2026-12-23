"use client";

import { useMemo, useRef, useState, type RefObject } from "react";
import {
  queryEvidenceFeed,
  type QueryEvidenceFeedActionResult,
} from "@/actions/evidence";
import type { EvidenceFeedPage } from "@/lib/evidence/evidence-feed-records";

type FeedAction = "search" | "clear" | "page" | "refresh";

type FeedRequest = {
  page: number;
  query: string;
  intent: FeedAction;
};

export function feedResultCountLabel(count: number, hasQuery: boolean): string {
  const noun = hasQuery
    ? count === 1
      ? "matching observation"
      : "matching observations"
    : count === 1
      ? "saved observation"
      : "saved observations";
  return `${count} ${noun}`;
}

/** Search, paging, and refresh state for saved evidence. Only the latest request applies. */
export function useSavedEvidence(
  initialFeed: EvidenceFeedPage,
  resultsSectionRef: RefObject<HTMLElement | null>
) {
  const [feedPage, setFeedPage] = useState(initialFeed);
  const [appliedQuery, setAppliedQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pendingAction, setPendingAction] = useState<FeedAction | null>(null);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const activeQueryRef = useRef({ page: initialFeed.page, query: "" });
  const requestIdRef = useRef(0);
  const pendingRequestRef = useRef<FeedRequest | null>(null);

  const records = useMemo(
    () => feedPage.records.filter((record) => !hiddenIds.has(record.id)),
    [feedPage.records, hiddenIds]
  );

  async function loadPage(
    request: FeedRequest,
    focusResults = request.intent !== "refresh"
  ): Promise<void> {
    const { page, query, intent } = request;
    const requestId = ++requestIdRef.current;
    pendingRequestRef.current = request;
    setPendingAction(intent);
    setError(null);
    if (intent !== "refresh") {
      setAnnouncement("");
    }

    try {
      let result: QueryEvidenceFeedActionResult;
      try {
        result = await queryEvidenceFeed({ page, query });
      } catch {
        result = {
          success: false,
          error: "We could not load saved evidence. Try again.",
        };
      }

      if (requestId !== requestIdRef.current) return;
      if (!result.success) {
        setError(result.error);
        return;
      }

      activeQueryRef.current = { page: result.feed.page, query };
      setFeedPage(result.feed);
      setAppliedQuery(query);
      setHiddenIds(new Set());
      if (intent !== "refresh") {
        if (focusResults) {
          resultsSectionRef.current
            ?.querySelector<HTMLElement>("#evidence-inbox-heading")
            ?.focus();
        }
        setAnnouncement(
          `${feedResultCountLabel(result.feed.totalMatches, Boolean(query))}. Page ${result.feed.page}.`
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        pendingRequestRef.current = null;
        setPendingAction(null);
      }
    }
  }

  function refreshAfterMutation(): void {
    // Repeat an in-flight user request so its result includes the committed change.
    const request: FeedRequest = pendingRequestRef.current ?? {
      ...activeQueryRef.current,
      intent: "refresh",
    };
    void loadPage(request, false);
  }

  return {
    records,
    page: feedPage.page,
    totalMatches: feedPage.totalMatches,
    hasNewer: feedPage.hasNewer,
    hasOlder: feedPage.hasOlder,
    appliedQuery,
    error,
    announcement,
    isSearching: pendingAction === "search",
    isUserRequestPending: pendingAction !== null && pendingAction !== "refresh",
    search: (query: string) =>
      void loadPage({ page: 1, query, intent: "search" }),
    clearSearch: () => void loadPage({ page: 1, query: "", intent: "clear" }),
    goToPage: (page: number) =>
      void loadPage({
        page,
        query: activeQueryRef.current.query,
        intent: "page",
      }),
    refreshAfterMutation,
    hideDeleted: (evidenceId: string) => {
      setHiddenIds((current) => new Set(current).add(evidenceId));
      refreshAfterMutation();
    },
  };
}

export type SavedEvidence = ReturnType<typeof useSavedEvidence>;
