"use client";

import { useMemo, useRef, useState } from "react";
import { loadRecentEvidence } from "@/actions/evidence";
import type { RecentEvidence } from "@/lib/evidence/evidence-feed-records";

/** The latest saved evidence, kept current as drafts are approved or evidence is deleted. */
export function useSavedEvidence(initialFeed: RecentEvidence) {
  const [recent, setRecent] = useState(initialFeed);
  const [error, setError] = useState<string | null>(null);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const latestRequestRef = useRef(0);
  const records = useMemo(
    () => recent.records.filter((record) => !hiddenIds.has(record.id)),
    [recent.records, hiddenIds]
  );

  async function refreshAfterMutation(): Promise<void> {
    const request = ++latestRequestRef.current;
    setError(null);
    const result = await loadRecentEvidence().catch(() => ({
      success: false as const,
      error: "We could not load saved evidence. Try again.",
    }));
    if (request !== latestRequestRef.current) return;
    if (!result.success) {
      setError(result.error);
      return;
    }
    setRecent(result.recent);
    setHiddenIds(new Set());
  }

  return {
    records,
    totalCount: recent.totalCount,
    error,
    refreshAfterMutation: () => void refreshAfterMutation(),
    hideDeleted: (evidenceId: string) => {
      setHiddenIds((current) => new Set(current).add(evidenceId));
      void refreshAfterMutation();
    },
  };
}

export type SavedEvidence = ReturnType<typeof useSavedEvidence>;
