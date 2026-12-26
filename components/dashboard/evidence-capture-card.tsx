"use client";

import { useId, useRef, useState } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import {
  InterpretationReviewPanel,
  type DraftReviewProjection,
  type ValidatedEvidenceSaveInput,
  type ValidatedEvidenceSaveResult,
  type ValidatedEvidenceSaveSuccess,
} from "@/components/dashboard/interpretation-review-panel";
import type {
  CreateStudentFromReviewInput,
  CreateStudentFromReviewResult,
  StudentResolutionClassOption,
} from "@/components/dashboard/student-resolution-field";
import { LocalPhotoPreview } from "@/components/evidence/local-photo-preview";
import { Button } from "@/components/ui/button";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import {
  resolveCaptureDisplay,
  type InterpretationFields,
} from "@/lib/evidence/capture-validation";
import {
  normalizeEvidencePhoto,
  type PhotoDraft,
} from "@/lib/evidence/photo-draft-storage";
import type { NoteDraft } from "@/lib/note-processing/types";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";

type EvidenceCaptureCardProps = {
  draft: NoteDraft;
  timestamp?: string;
  capturedAt?: number;
  workspaceCreatedAt: string;
  rosterStudents: CaptureRosterStudent[];
  classGroups: StudentResolutionClassOption[];
  onValidate: (
    saveInput: ValidatedEvidenceSaveInput,
    reviewedPhoto?: PhotoDraft
  ) => Promise<ValidatedEvidenceSaveResult>;
  onDelete: () => void;
  onSaved: (
    result: ValidatedEvidenceSaveSuccess,
    fields: InterpretationFields,
    saveInput: ValidatedEvidenceSaveInput
  ) => void;
  onResolvedStudentChange?: (student: CaptureRosterStudent) => void;
  onReviewProjectionChange?: (projection: DraftReviewProjection) => void;
  onCreateStudent: (
    input: CreateStudentFromReviewInput
  ) => Promise<CreateStudentFromReviewResult>;
  photo?: PhotoDraft;
  photoMissing?: boolean;
  photoRecoveryWarning?: string;
  onPhotoChange?: (photo: PhotoDraft) => Promise<void> | void;
  onPhotoRemove?: () => void;
};

export function EvidenceCaptureCard({
  draft,
  timestamp,
  capturedAt,
  workspaceCreatedAt,
  rosterStudents,
  classGroups,
  onValidate,
  onDelete,
  onSaved,
  onResolvedStudentChange,
  onReviewProjectionChange,
  onCreateStudent,
  photo,
  photoMissing = false,
  photoRecoveryWarning,
  onPhotoChange,
  onPhotoRemove,
}: EvidenceCaptureCardProps) {
  const photoErrorId = useId();
  const [isReviewSavePending, setIsReviewSavePending] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [photoError, setPhotoError] = useState("");
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const hasNote = Boolean(draft.parsed.rawNote.trim());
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
      await onPhotoChange?.(result.photo);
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
            {photoRecoveryWarning ? (
              <p role="alert" className="text-[13px] text-danger">
                {photoRecoveryWarning}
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

    if (!photoMissing) return null;
    return (
      <div className="space-y-3 rounded-lg border-l-2 border-danger bg-danger-soft p-3">
        {photoInput}
        <p role="alert" className="text-sm leading-relaxed text-danger">
          {photoRecoveryWarning}
        </p>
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

  return (
    <InterpretationReviewPanel
      display={resolveCaptureDisplay(draft, undefined, rosterStudents)}
      capturedAt={capturedAt}
      timestamp={timestamp}
      workspaceCreatedAt={workspaceCreatedAt}
      rosterStudents={rosterStudents}
      classGroups={classGroups}
      hasPhoto={Boolean(photo)}
      photoChangePending={isProcessingPhoto}
      photoResolutionRequired={photoMissing && !photo}
      photo={renderPhoto()}
      actions={
        isConfirmingDelete ? null : (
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
      interruption={
        isConfirmingDelete ? (
          <ConfirmationPanel
            ariaLabel="Confirm draft deletion"
            description="Delete this draft? It will be removed from this browser. This cannot be undone."
            confirmLabel="Delete this draft"
            tone="destructive"
            onConfirm={() => {
              setIsConfirmingDelete(false);
              onDelete();
            }}
            onCancel={handleCancelDelete}
          />
        ) : null
      }
      onConfirm={(saveInput) => onValidate(saveInput, photo)}
      onSaved={onSaved}
      onCreateStudent={onCreateStudent}
      onSavePendingChange={setIsReviewSavePending}
      onResolvedStudentChange={onResolvedStudentChange}
      onReviewProjectionChange={onReviewProjectionChange}
    />
  );
}
