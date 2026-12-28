"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Check, Pencil } from "lucide-react";
import {
  StudentResolutionField,
  type CreateStudentFromReviewInput,
  type CreateStudentFromReviewResult,
  type StudentResolutionClassOption,
} from "@/components/dashboard/student-resolution-field";
import { ReviewFiling } from "@/components/dashboard/review-filing";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  localDateKey,
  type DraftContent,
  type DraftReviewChanges,
  type FilingKey,
} from "@/lib/drafts/draft-content";
import {
  correctFiling,
  offerReread,
  toReviewedEvidence,
  type DraftDescription,
} from "@/lib/drafts/draft-review";
import type { ApprovalBlocker } from "@/lib/evidence/capture-validation";
import type {
  ReviewedEvidenceInput,
  SaveValidatedEvidenceResult,
  SaveValidatedEvidenceSuccess,
} from "@/lib/evidence/save-validated-evidence";
import { buildEvidenceNotePrefill } from "@/lib/note-processing/build-evidence-note-prefill";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type InterpretationReviewPanelProps = {
  content: DraftContent;
  review: DraftDescription;
  timestamp: string;
  earliestDate: string;
  rosterStudents: CaptureRosterStudent[];
  classGroups: StudentResolutionClassOption[];
  isChangingStudent: boolean;
  photoChangePending?: boolean;
  pendingEdits?: boolean;
  onCancelEdits?: () => void;
  onSaveEdits?: (changes?: DraftReviewChanges) => void;
  /** Controls that act on the whole draft, shown beside the student. */
  actions?: React.ReactNode;
  /** A decision about the whole draft that pauses its review. */
  interruption?: React.ReactNode;
  /** Something the teacher should know before approving. */
  notice?: string;
  photo?: React.ReactNode;
  onChange: (changes: DraftReviewChanges) => void;
  onChangingStudentChange: (isChanging: boolean) => void;
  onConfirm: (
    reviewed: ReviewedEvidenceInput
  ) => Promise<SaveValidatedEvidenceResult>;
  onSaved?: (
    result: SaveValidatedEvidenceSuccess,
    student: CaptureRosterStudent
  ) => void;
  onCreateStudent: (
    input: CreateStudentFromReviewInput
  ) => Promise<CreateStudentFromReviewResult>;
  onSavePendingChange?: (isPending: boolean) => void;
};

/** What approval says, and the step its button offers, while it is blocked. */
const BLOCKED_APPROVAL: Record<
  ApprovalBlocker,
  { message: string; action: string }
> = {
  student: {
    message: "Evidence belongs to one student.",
    action: "Choose a student",
  },
  student_change: {
    message: "Choose the new student, or keep the current one.",
    action: "Choose a student",
  },
  photo_loading: {
    message: "Loading the photo.",
    action: "Go to the photo",
  },
  photo: {
    message: "Choose the photo again or continue without it.",
    action: "Go to the photo",
  },
  content: {
    message: "Add an Evidence note or photo first.",
    action: "Add a note",
  },
  evidence_type: {
    message: "Choose an evidence type first.",
    action: "Choose a type",
  },
  date: {
    message:
      "Choose a date from when your workspace began through today.",
    action: "Fix the date",
  },
};

const LONG_NOTE_LENGTH = 280;

function focusOnArrival(element: HTMLElement | null): void {
  element?.focus();
}

export function InterpretationReviewPanel({
  content,
  review,
  timestamp,
  earliestDate,
  rosterStudents,
  classGroups,
  isChangingStudent,
  photoChangePending = false,
  pendingEdits,
  onCancelEdits,
  onSaveEdits,
  actions,
  interruption,
  notice,
  photo,
  onChange,
  onChangingStudentChange,
  onConfirm,
  onSaved,
  onCreateStudent,
  onSavePendingChange,
}: InterpretationReviewPanelProps) {
  const idPrefix = useId();
  const noteInputId = `${idPrefix}-note`;
  const studentErrorId = `${idPrefix}-student-error`;
  const studentHeadingRef = useRef<HTMLHeadingElement>(null);
  const studentResolverRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const noteInputRef = useRef<HTMLTextAreaElement>(null);
  const editNoteRef = useRef<HTMLButtonElement>(null);
  const changeStudentRef = useRef<HTMLButtonElement>(null);
  const filingHeadingRef = useRef<HTMLHeadingElement>(null);
  const typeRef = useRef<HTMLSelectElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const noteWhenOpenedRef = useRef("");

  const [isEditingNote, setIsEditingNote] = useState(false);
  const [isResolvingStudent, setIsResolvingStudent] = useState(false);
  const [studentError, setStudentError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedEvidenceId, setSavedEvidenceId] = useState("");
  const [filingAnnouncement, setFilingAnnouncement] = useState("");

  const { blocker, draftStudent, student, evidenceNote, photoOnly } = review;
  const unmatchedMention =
    draftStudent.status === "unmatched" ? draftStudent.mention : "";
  const originalNote = useMemo(
    () => buildEvidenceNotePrefill(content.rawNote),
    [content.rawNote]
  );
  const reread = useMemo(() => offerReread(content), [content]);
  const isLocked = isSaving || isResolvingStudent || Boolean(savedEvidenceId);

  function change(changes: DraftReviewChanges): void {
    setSaveError("");
    onChange(changes);
  }

  function focusSoon(target: React.RefObject<HTMLElement | null>): void {
    window.requestAnimationFrame(() => target.current?.focus());
  }

  function handleCorrection(key: FilingKey, value: string): void {
    change(correctFiling(content, key, value));
  }

  function handleReread(reading: DraftContent["reading"]): void {
    change({ reading });
    setFilingAnnouncement("Filing updated from your note.");
    focusSoon(filingHeadingRef);
  }

  function openNoteEditor(): void {
    noteWhenOpenedRef.current = content.evidenceNote;
    setIsEditingNote(true);
    window.requestAnimationFrame(() => {
      const input = noteInputRef.current;
      input?.focus();
      input?.setSelectionRange(input.value.length, input.value.length);
    });
  }

  function closeNoteEditor(): void {
    setIsEditingNote(false);
    focusSoon(editNoteRef);
  }

  function showStudentError(message: string): void {
    setStudentError(message);
    if (message) focusSoon(studentResolverRef);
  }

  function handleStudentResolved(next: CaptureRosterStudent): void {
    change({ rosterStudentId: next.id });
    onChangingStudentChange(false);
    setStudentError("");
    focusSoon(studentHeadingRef);
  }

  function openStudentChange(): void {
    setStudentError("");
    onChangingStudentChange(true);
    window.requestAnimationFrame(() =>
      studentResolverRef.current?.querySelector<HTMLElement>("input")?.focus()
    );
  }

  function keepStudent(): void {
    setStudentError("");
    onChangingStudentChange(false);
    focusSoon(changeStudentRef);
  }

  function goToBlocker(target: ApprovalBlocker): void {
    switch (target) {
      case "student":
      case "student_change":
        studentResolverRef.current
          ?.querySelector<HTMLElement>("button, input")
          ?.focus();
        return;
      case "photo_loading":
      case "photo":
        photoRef.current?.focus();
        return;
      case "content":
        openNoteEditor();
        return;
      case "evidence_type":
        typeRef.current?.focus();
        return;
      case "date":
        dateRef.current?.focus();
    }
  }

  async function handleApprove(): Promise<void> {
    if (isLocked || photoChangePending) return;
    const reviewed = toReviewedEvidence(
      content,
      review,
      new Date().getTimezoneOffset()
    );
    if (blocker || !student || !reviewed) {
      goToBlocker(blocker ?? "student");
      return;
    }

    setSaveError("");
    setIsSaving(true);
    onSavePendingChange?.(true);

    let result: SaveValidatedEvidenceResult;
    try {
      result = await onConfirm(reviewed);
    } catch {
      // The request may have reached the server. Retrying reuses the draft ID.
      result = {
        success: false,
        error:
          "We couldn’t confirm this was saved. Check your connection, then approve it again. It won’t be saved twice.",
      };
    } finally {
      setIsSaving(false);
      onSavePendingChange?.(false);
    }

    if (result.success) {
      setSavedEvidenceId(result.evidenceId);
      onSaved?.(result, student);
      return;
    }

    setSaveError(result.error);
  }

  const showResolver = !student || isChangingStudent;

  return (
    <div
      aria-busy={isSaving || isResolvingStudent || photoChangePending}
      className="flex flex-1 flex-col"
    >
      <div className="px-4 pt-4 [overflow-wrap:anywhere] sm:px-6 sm:pt-5">
        <div className="flex items-start justify-between gap-3">
          <h3
            ref={studentHeadingRef}
            tabIndex={-1}
            className="min-w-0 pt-1 font-display text-[1.75rem] font-semibold leading-tight outline-none"
          >
            {student
              ? student.displayName
              : unmatchedMention
                ? `Who is @${unmatchedMention}?`
                : draftStudent.status === "unavailable"
                  ? "Choose the student again"
                  : "Who is this about?"}
          </h3>
          <div className="-mr-2 flex shrink-0 items-center">
            {student && !interruption ? (
              <Button
                ref={changeStudentRef}
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={isChangingStudent}
                className="h-11 px-2 hover:bg-transparent aria-expanded:bg-transparent lg:h-10"
                disabled={isLocked}
                onClick={isChangingStudent ? keepStudent : openStudentChange}
              >
                {isChangingStudent ? "Keep student" : "Change student"}
              </Button>
            ) : null}
            {actions}
          </div>
        </div>
        <p className="text-sm text-fg-2">
          {student
            ? [`@${student.mentionHandle}`, student.classGroupName]
                .filter(Boolean)
                .join(" · ")
            : unmatchedMention
              ? "No one on your roster has that handle."
              : draftStudent.status === "unavailable"
                ? "The student you chose is not on your active roster."
                : "Choose one student from your roster."}
        </p>
      </div>

      {interruption ? (
        <div className="px-4 py-5 sm:px-6">{interruption}</div>
      ) : null}

      <div hidden={Boolean(interruption)} className="flex flex-1 flex-col">
        <div className="space-y-5 px-4 pb-6 pt-3 sm:px-6">
          {notice ? (
            <p className="rounded-lg bg-live-soft p-3 text-sm text-fg">{notice}</p>
          ) : null}
          {showResolver ? (
            <div
              ref={studentResolverRef}
              tabIndex={-1}
              className="space-y-3 rounded-lg bg-live-soft p-3 outline-none focus-visible:ring-2 focus-visible:ring-fg sm:p-4"
              onKeyDown={(event) => {
                if (event.key !== "Escape" || !isChangingStudent) return;
                event.preventDefault();
                keepStudent();
              }}
            >
              <StudentResolutionField
                key={isChangingStudent ? "change" : "match"}
                mention={isChangingStudent ? "" : unmatchedMention}
                rosterStudents={rosterStudents}
                classGroups={classGroups}
                disabled={isLocked}
                errorId={studentError ? studentErrorId : undefined}
                onResolve={handleStudentResolved}
                onCreateStudent={onCreateStudent}
                onPendingChange={(isPending) => {
                  setIsResolvingStudent(isPending);
                  onSavePendingChange?.(isPending);
                }}
                onError={showStudentError}
                allowCreate={!isChangingStudent && Boolean(unmatchedMention)}
              />
              {studentError ? (
                <p
                  id={studentErrorId}
                  role="alert"
                  className="text-sm text-danger"
                >
                  {studentError}
                </p>
              ) : null}
            </div>
          ) : null}

          {photo ? (
            <div
              ref={photoRef}
              tabIndex={-1}
              className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-fg"
            >
              {photo}
            </div>
          ) : null}

          <section aria-labelledby={`${idPrefix}-note-heading`}>
            <div className="flex min-h-11 items-center justify-between gap-3 lg:min-h-9">
              <h4
                id={`${idPrefix}-note-heading`}
                className="label text-fg-2"
              >
                Evidence note
              </h4>
              {!isEditingNote ? (
                <Button
                  ref={editNoteRef}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="-mr-3 h-11 hover:bg-transparent lg:h-9"
                  disabled={isLocked}
                  onClick={openNoteEditor}
                >
                  <Pencil aria-hidden="true" />
                  {evidenceNote ? "Edit note" : "Add a note"}
                </Button>
              ) : null}
            </div>
            {isEditingNote ? (
              <div>
                <Textarea
                  ref={noteInputRef}
                  id={noteInputId}
                  aria-labelledby={`${idPrefix}-note-heading`}
                  aria-describedby={`${idPrefix}-note-hint`}
                  value={content.evidenceNote}
                  rows={3}
                  maxLength={INPUT_LIMITS.draftNote}
                  disabled={isLocked}
                  className="min-h-24! resize-none py-2.5! text-[17px]"
                  onChange={(event) => change({ evidenceNote: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape") return;
                    event.preventDefault();
                    change({ evidenceNote: noteWhenOpenedRef.current });
                    closeNoteEditor();
                  }}
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p
                    id={`${idPrefix}-note-hint`}
                    className="text-[13px] text-fg-2"
                  >
                    Save changes to keep this wording in the draft.
                  </p>
                  <div className="ml-auto flex gap-1">
                    {content.evidenceNote !== originalNote ? (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={isLocked}
                        onClick={() => {
                          change({ evidenceNote: originalNote });
                          noteInputRef.current?.focus();
                        }}
                      >
                        Restore original
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isLocked}
                      onClick={() => {
                        closeNoteEditor();
                        onSaveEdits?.({});
                      }}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <p
                className={`max-w-3xl whitespace-pre-wrap [overflow-wrap:anywhere] ${
                  !evidenceNote
                    ? "text-[15px] text-fg-2"
                    : evidenceNote.length > LONG_NOTE_LENGTH
                      ? "text-[17px] leading-relaxed text-fg"
                      : "text-xl leading-normal text-fg"
                }`}
              >
                {evidenceNote ||
                  (photoOnly
                    ? "This photo has no note. You can approve it as it is."
                    : "Nothing written yet.")}
              </p>
            )}
          </section>

          <section aria-labelledby={`${idPrefix}-filing-heading`}>
            <h4
              ref={filingHeadingRef}
              id={`${idPrefix}-filing-heading`}
              tabIndex={-1}
              className="label border-b border-line-2 pb-2 text-fg-2 outline-none"
            >
              Filed as
            </h4>
            {reread ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg bg-live-soft px-3 py-2">
                <p className="min-w-0 flex-1 basis-52 text-sm text-fg [overflow-wrap:anywhere]">
                  Your new wording reads as{" "}
                  <span className="font-semibold">{reread.changes}</span>.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isLocked}
                  onClick={() => handleReread(reread.source)}
                >
                  Use new reading
                </Button>
              </div>
            ) : null}
            <ReviewFiling
              values={review.values}
              readValues={review.readValues}
              reasons={review.reasons}
              photoOnly={photoOnly}
              disabled={isLocked}
              date={{
                value: content.evidenceDate,
                initialValue: content.capturedOn,
                min: earliestDate,
                max: localDateKey(),
                capturedAt: timestamp,
              }}
              typeRef={typeRef}
              dateRef={dateRef}
              onSave={onSaveEdits ? (key, value) => onSaveEdits(correctFiling(content, key, value)) : undefined}
              onChange={handleCorrection}
              onDateChange={(evidenceDate) => change({ evidenceDate })}
            />
            {review.suggestedFollowUps.length > 0 ? (
              <p className="mt-2 text-[13px] leading-relaxed text-fg-2">
                <span className="font-semibold">Suggestion, not saved:</span>{" "}
                {review.suggestedFollowUps.join(" · ")}
              </p>
            ) : null}
            <p role="status" className="sr-only">
              {filingAnnouncement}
            </p>
          </section>
        </div>

        <div className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t border-line bg-plate px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
          {pendingEdits ? (
            <>
              <p role="status" className="text-sm text-fg-2">Unsaved draft changes</p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" disabled={isLocked || photoChangePending} onClick={onCancelEdits}>
                  Cancel
                </Button>
                <Button type="button" variant="solid" disabled={isLocked || photoChangePending || isChangingStudent} onClick={() => onSaveEdits?.()}>
                  Save changes
                </Button>
              </div>
            </>
          ) : (
            <>
              <div
                aria-live="polite"
                className={`min-w-0 text-sm text-fg-2 ${
                  saveError || photoChangePending || blocker ? "" : "max-sm:hidden"
                }`}
              >
                {saveError ? (
                  <p
                    ref={focusOnArrival}
                    role="alert"
                    tabIndex={-1}
                    className="text-danger outline-none focus-visible:ring-2 focus-visible:ring-fg"
                  >
                    {saveError}
                  </p>
                ) : photoChangePending ? (
                  <p>Finishing photo processing…</p>
                ) : blocker ? (
                  <p>{BLOCKED_APPROVAL[blocker].message}</p>
                ) : student ? (
                  <p>Saves to {student.displayName}’s trace.</p>
                ) : null}
              </div>
              <Button
                type="button"
                variant={blocker ? "outline" : "solid"}
                data-approve-draft=""
                className="h-12 w-full rounded-full px-6 text-[15px] sm:w-auto lg:h-11"
                disabled={isLocked || photoChangePending}
                onClick={handleApprove}
              >
                {blocker ? (
                  BLOCKED_APPROVAL[blocker].action
                ) : (
                  <>
                    <Check aria-hidden="true" />
                    {savedEvidenceId
                      ? "Evidence saved"
                      : isSaving
                        ? "Saving evidence…"
                        : "Approve and save"}
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
