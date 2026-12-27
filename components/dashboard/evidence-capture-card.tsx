"use client";

import { useId, useRef, useState } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import {
  DraftConflictDecision,
  EndedDraftDecision,
} from "@/components/dashboard/draft-decisions";
import { InterpretationReviewPanel } from "@/components/dashboard/interpretation-review-panel";
import type {
  CreateStudentFromReviewInput,
  CreateStudentFromReviewResult,
  StudentResolutionClassOption,
} from "@/components/dashboard/student-resolution-field";
import { LocalPhotoPreview } from "@/components/evidence/local-photo-preview";
import { Button } from "@/components/ui/button";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import type { DraftReviewChanges } from "@/lib/drafts/draft-content";
import {
  describeConflicts,
  type DraftDescription,
} from "@/lib/drafts/draft-review";
import type { OpenDraft } from "@/lib/drafts/draft-store";
import {
  normalizeEvidencePhoto,
  type PhotoDraft,
} from "@/lib/evidence/normalize-evidence-photo";
import type {
  ReviewedEvidenceInput,
  SaveValidatedEvidenceResult,
  SaveValidatedEvidenceSuccess,
} from "@/lib/evidence/save-validated-evidence";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";

type EvidenceCaptureCardProps = {
  draft: OpenDraft;
  review: DraftDescription;
  timestamp: string;
  earliestDate: string;
  rosterStudents: CaptureRosterStudent[];
  classGroups: StudentResolutionClassOption[];
  isChangingStudent: boolean;
  onChange: (changes: DraftReviewChanges) => void;
  onChangingStudentChange: (isChanging: boolean) => void;
  onApprove: (
    reviewed: ReviewedEvidenceInput
  ) => Promise<SaveValidatedEvidenceResult>;
  onSaved: (
    result: SaveValidatedEvidenceSuccess,
    student: CaptureRosterStudent
  ) => void;
  onCreateStudent: (
    input: CreateStudentFromReviewInput
  ) => Promise<CreateStudentFromReviewResult>;
  onPhotoAttach: (photo: PhotoDraft) => void;
  onPhotoRemove: () => void;
  onSettleConflict: (keep: "mine" | "theirs") => void;
  onKeepAsNew: () => void;
  onDelete: () => void;
};

export function EvidenceCaptureCard({
  draft,
  review,
  timestamp,
  earliestDate,
  rosterStudents,
  classGroups,
  isChangingStudent,
  onChange,
  onChangingStudentChange,
  onApprove,
  onSaved,
  onCreateStudent,
  onPhotoAttach,
  onPhotoRemove,
  onSettleConflict,
  onKeepAsNew,
  onDelete,
}: EvidenceCaptureCardProps) {
  const { content, conflict, endedAs, photo, photoState } = draft;
  const photoErrorId = useId();
  const [isReviewSavePending, setIsReviewSavePending] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState("");
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const hasNote = Boolean(review.evidenceNote || content.rawNote.trim());
  const isPhotoLocked = isProcessingPhoto || isReviewSavePending;

  async function handlePhotoFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setPhotoError("");
    setIsProcessingPhoto(true);
    try {
      const result = await normalizeEvidencePhoto(file);
      if (!result.success) {
        setPhotoError(result.error);
        return;
      }
      onPhotoAttach(result.photo);
    } catch {
      setPhotoError("This photo could not be attached. Choose it again.");
    } finally {
      setIsProcessingPhoto(false);
    }
  }

  function handleCancelDelete(): void {
    setIsConfirmingDelete(false);
    window.requestAnimationFrame(() => deleteButtonRef.current?.focus());
  }

  const photoInput = (
    <input
      ref={photoInputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/avif"
      className="sr-only"
      aria-label={
        photo ? "Replace photo evidence" : "Choose photo evidence again"
      }
      aria-invalid={Boolean(photoError)}
      aria-describedby={photoError ? photoErrorId : undefined}
      tabIndex={-1}
      disabled={isPhotoLocked}
      onChange={(event) => {
        void handlePhotoFile(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );
  const photoMessages = (
    <>
      {photoError ? (
        <p id={photoErrorId} role="alert" className="text-[13px] text-danger">
          {photoError}
        </p>
      ) : null}
      {isProcessingPhoto ? (
        <p role="status" className="text-[13px] text-fg-2">
          Processing photo…
        </p>
      ) : null}
    </>
  );

  function renderPhoto(): React.ReactNode {
    if (photo) {
      return (
        <div className="flex items-start gap-4">
          {photoInput}
          <LocalPhotoPreview
            blob={photo.blob}
            alt="Temporary photo evidence preview"
            width={photo.width}
            height={photo.height}
          />
          <div className="min-w-0 space-y-2">
            <p className="text-[13px] leading-relaxed text-fg-2">
              This photo stays on this device until you approve and save it.
            </p>
            {draft.photoAtRisk ? (
              <p role="alert" className="text-[13px] text-danger">
                This browser could not store the photo. Approve it before you
                close or reload this page.
              </p>
            ) : null}
            {photoMessages}
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPhotoLocked}
                onClick={() => photoInputRef.current?.click()}
              >
                <ImagePlus aria-hidden="true" />
                {isProcessingPhoto ? "Processing…" : "Replace photo"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isPhotoLocked}
                onClick={
                  hasNote ? onPhotoRemove : () => setIsConfirmingDelete(true)
                }
              >
                <X aria-hidden="true" />
                Remove photo
              </Button>
            </div>
          </div>
        </div>
      );
    }

    if (photoState === "none") return null;
    if (photoState === "loading") {
      return (
        <p role="status" className="text-sm text-fg-2">
          Loading photo…
        </p>
      );
    }
    return (
      <div className="space-y-3 rounded-lg bg-live-soft p-3 sm:p-4">
        {photoInput}
        <div className="space-y-1 text-sm leading-relaxed">
          <p className="font-semibold text-fg">
            This draft’s photo is not on this device.
          </p>
          <p className="text-fg-2">
            Photos stay on the device that added them. Approve the draft there,
            or choose the photo again here.
            {hasNote
              ? " Continuing without it removes the photo from this draft everywhere."
              : ""}
          </p>
        </div>
        {photoMessages}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isPhotoLocked}
            onClick={() => photoInputRef.current?.click()}
          >
            <ImagePlus aria-hidden="true" />
            {isProcessingPhoto ? "Processing…" : "Choose photo again"}
          </Button>
          {hasNote ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isPhotoLocked}
              onClick={onPhotoRemove}
            >
              Continue without photo
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  let interruption: React.ReactNode = null;
  if (endedAs) {
    interruption = (
      <EndedDraftDecision
        endedAs={endedAs}
        note={review.preview.note}
        onKeepAsNew={onKeepAsNew}
        onDelete={onDelete}
      />
    );
  } else if (isConfirmingDelete) {
    interruption = (
      <ConfirmationPanel
        ariaLabel="Confirm draft deletion"
        description="Delete this draft from all your devices? This cannot be undone."
        confirmLabel="Delete this draft"
        tone="destructive"
        onConfirm={() => {
          setIsConfirmingDelete(false);
          onDelete();
        }}
        onCancel={handleCancelDelete}
      />
    );
  } else if (conflict) {
    interruption = (
      <DraftConflictDecision
        choices={describeConflicts(
          content,
          conflict.theirs,
          conflict.fields,
          rosterStudents
        )}
        onSettle={onSettleConflict}
      />
    );
  }

  return (
    <InterpretationReviewPanel
      content={content}
      review={review}
      timestamp={timestamp}
      earliestDate={earliestDate}
      rosterStudents={rosterStudents}
      classGroups={classGroups}
      isChangingStudent={isChangingStudent}
      photoChangePending={isProcessingPhoto}
      photo={renderPhoto()}
      actions={
        isConfirmingDelete || endedAs ? null : (
          <Button
            ref={deleteButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            title="Delete draft"
            className="hover:text-danger"
            disabled={isPhotoLocked}
            onClick={() => setIsConfirmingDelete(true)}
          >
            <Trash2 aria-hidden="true" />
            <span className="sr-only">Delete draft</span>
          </Button>
        )
      }
      interruption={interruption}
      onChange={onChange}
      onChangingStudentChange={onChangingStudentChange}
      onConfirm={onApprove}
      onSaved={onSaved}
      onCreateStudent={onCreateStudent}
      onSavePendingChange={setIsReviewSavePending}
    />
  );
}
