import { listExistingEvidenceTagsForWorkspace } from "@/lib/evidence/explore-evidence";
import { getActiveRosterForWorkspace } from "@/lib/students/roster-students";

export type StudentCaptureSettings = {
  /** False until every active student has a class, which capture requires. */
  isReady: boolean;
  tagSuggestions: string[];
};

/** What a student's own pages need to open capture in place. */
export async function getStudentCaptureSettings(
  workspaceId: string
): Promise<StudentCaptureSettings> {
  const [{ readyForCapture }, tagSuggestions] = await Promise.all([
    getActiveRosterForWorkspace(workspaceId),
    listExistingEvidenceTagsForWorkspace(workspaceId),
  ]);
  return { isReady: readyForCapture, tagSuggestions };
}
