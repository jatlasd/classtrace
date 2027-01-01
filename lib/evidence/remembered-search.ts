import type { ExploreEvidenceQuery } from "@/lib/evidence/explore-evidence-contract";

/**
 * Searches a teacher may come back to. Only this page's memory has them: never
 * the URL, storage or a log. Call these only in the browser, because a server
 * module would share them between teachers.
 */
const searches = new Map<string, ExploreEvidenceQuery>();

const keyOf = (workspaceId: string, studentId = "") =>
  JSON.stringify([workspaceId, studentId]);

/** Every search covers the whole workspace, or one student's evidence. */
export function rememberSearch(
  query: ExploreEvidenceQuery,
  workspaceId: string,
  studentId?: string
): void {
  searches.set(keyOf(workspaceId, studentId), query);
}

export function recallSearch(
  workspaceId: string,
  studentId?: string
): ExploreEvidenceQuery | undefined {
  return searches.get(keyOf(workspaceId, studentId));
}

export function forgetSearch(workspaceId: string, studentId?: string): void {
  searches.delete(keyOf(workspaceId, studentId));
}

/** Nothing searched for stays behind when a teacher signs out. */
export function forgetEverySearch(): void {
  searches.clear();
}
