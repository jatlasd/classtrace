"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { dateValidationError } from "@/components/explore/explore-query-summary";
import type { ExploreEvidenceQuery } from "@/lib/evidence/explore-evidence-contract";

/** Long enough that a word is usually finished before it is searched for. */
const TYPING_PAUSE_MS = 300;

const isSameSearch = (left: ExploreEvidenceQuery, right: ExploreEvidenceQuery) =>
  JSON.stringify(left) === JSON.stringify(right);

type Answer<Results> =
  | { success: true; results: Results }
  | { success: false; error: string };

/**
 * Searches saved evidence as the teacher types and filters. Results stay on the
 * page until newer ones arrive, and only the latest search may replace them.
 */
export function useEvidenceSearch<Results>({
  everything,
  initialResults,
  startWith = everything,
  run,
}: {
  /** The search with nothing narrowed, which the page already has. */
  everything: ExploreEvidenceQuery;
  initialResults: Results;
  /** A search to pick up where the teacher left it. */
  startWith?: ExploreEvidenceQuery;
  run: (query: ExploreEvidenceQuery, page: number) => Promise<Answer<Results>>;
}) {
  /** What the search box and filters show. */
  const [query, setQuery] = useState(startWith);
  /** What the results on the page answer. */
  const [found, setFound] = useState({
    query: everything,
    page: 1,
    results: initialResults,
  });
  const [isSearching, setIsSearching] = useState(
    !isSameSearch(startWith, everything)
  );
  const [failure, setFailure] = useState<{
    error: string;
    query: ExploreEvidenceQuery;
    page: number;
  } | null>(null);
  const latestSearchRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);

  // A save or delete answers with fresh data for the page. Showing it at once
  // keeps the list in step, even if the search that follows is lost.
  const [shownInitial, setShownInitial] = useState(initialResults);
  if (shownInitial !== initialResults) {
    setShownInitial(initialResults);
    if (found.page === 1 && isSameSearch(found.query, everything)) {
      setFound({ ...found, results: initialResults });
    }
  }

  async function search(next: ExploreEvidenceQuery, page = 1): Promise<void> {
    const request = ++latestSearchRef.current;
    setIsSearching(true);
    setFailure(null);
    const answer = await run(next, page).catch(() => ({
      success: false as const,
      error: "We could not reach ClassTrace. Check your connection.",
    }));
    // A newer search is on its way, so this answer is already out of date.
    if (request !== latestSearchRef.current) return;
    setIsSearching(false);
    if (!answer.success) {
      setFailure({ error: answer.error, query: next, page });
      return;
    }
    setFound({ query: next, page, results: answer.results });
  }

  function change(next: ExploreEvidenceQuery, delay = 0): void {
    setQuery(next);
    window.clearTimeout(timerRef.current);
    // Results stay as they were until both dates make sense.
    if (dateValidationError(next.date)) return;
    if (delay === 0) void search(next);
    else timerRef.current = window.setTimeout(() => void search(next), delay);
  }

  const resume = useEffectEvent(() => {
    if (!isSameSearch(query, everything)) void search(query);
  });
  useEffect(() => {
    timerRef.current = window.setTimeout(resume, 0);
    return () => {
      window.clearTimeout(timerRef.current);
      latestSearchRef.current += 1;
    };
  }, []);

  return {
    query,
    found,
    isSearching,
    /** The results answer what the filters show. */
    isUpToDate: isSameSearch(query, found.query) && !isSearching,
    failure,
    change,
    type: (text: string) => change({ ...query, text }, TYPING_PAUSE_MS),
    goToPage: (page: number) => search(found.query, page),
    /** Runs the same search again, for records that changed since. */
    refresh: () => search(found.query, found.page),
    retry: () => (failure ? search(failure.query, failure.page) : undefined),
  };
}
