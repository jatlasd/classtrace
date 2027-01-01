import { saveValidatedEvidence } from "@/actions/evidence";
import type { ApprovedVersion } from "@/lib/drafts/draft-store";
import { describeCapture, toReviewedEvidence } from "@/lib/drafts/draft-review";
import { getPageDraftStore } from "@/lib/drafts/page-draft-store";
import type { PhotoDraft } from "@/lib/evidence/normalize-evidence-photo";
import type {
  ReviewedEvidenceInput,
  SaveValidatedEvidenceInput,
  SaveValidatedEvidenceResult,
} from "@/lib/evidence/save-validated-evidence";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";

/** A capture the teacher approved as written, for the one student it names. */
export type ApprovedCapture = {
  rawNote: string;
  student: CaptureRosterStudent;
  photo?: PhotoDraft;
};

/** Sends what the teacher approved. Nothing else sends a readable observation. */
export function submitEvidence(
  reviewed: ReviewedEvidenceInput,
  { photo, ...version }: ApprovedVersion
): Promise<SaveValidatedEvidenceResult> {
  const input: SaveValidatedEvidenceInput = { ...reviewed, ...version };
  const formData = new FormData();
  formData.set("evidence", JSON.stringify(input));
  if (photo) formData.set("photo", photo.blob);
  return saveValidatedEvidence(formData);
}

/** Saves a capture as evidence now. If that fails it is a draft with this ID. */
export function approveCapture(
  workspaceId: string,
  { rawNote, student, photo }: ApprovedCapture
): { id: string; result: Promise<SaveValidatedEvidenceResult> } {
  return getPageDraftStore(
    workspaceId
  ).approveCapture<SaveValidatedEvidenceResult>(
    { rawNote, rosterStudentId: student.id, photo },
    async (content, version) => {
      const reviewed = toReviewedEvidence(
        content,
        describeCapture(content, student),
        new Date().getTimezoneOffset()
      );
      return reviewed
        ? submitEvidence(reviewed, version)
        : { success: false, error: "Choose one student before saving evidence." };
    }
  );
}
