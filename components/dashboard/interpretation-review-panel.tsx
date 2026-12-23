"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import {
  StudentResolutionField,
  type CreateStudentFromReviewInput,
  type CreateStudentFromReviewResult,
  type StudentResolutionClassOption,
} from "@/components/dashboard/student-resolution-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatTagLabel } from "@/lib/format-tag";
import {
  buildValidatedEvidenceSummary,
  displayToInterpretationFields,
  reviewDraft,
  type ApprovalBlocker,
  joinFollowUpNotes,
  joinOptionalList,
  parseCommaSeparated,
  parseFollowUpNotes,
  parseTags,
  validateSingleStudentForInterpretation,
  type InterpretationFields,
} from "@/lib/evidence/capture-validation";
import {
  getSavedEvidenceClassificationByLabel,
  SAVED_EVIDENCE_CLASSIFICATION_LABELS,
} from "@/lib/evidence/evidence-classifications";
import type {
  SaveValidatedEvidenceInput,
  SaveValidatedEvidenceResult,
  SaveValidatedEvidenceSuccess,
} from "@/lib/evidence/save-validated-evidence";
import type { DraftDisplay } from "@/lib/note-processing/draft-to-display";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";
import { CalendarDays, Check, CheckCircle2, Pencil } from "lucide-react";
import { EvidenceClassification } from "@/components/evidence/evidence-classification";

type InterpretationReviewPanelProps = {
  display: DraftDisplay;
  onConfirm: (
    saveInput: SaveValidatedEvidenceInput
  ) => Promise<SaveValidatedEvidenceResult>;
  detailsOpen: boolean;
  onDetailsOpenChange: (open: boolean) => void;
  onSaved?: (
    result: SaveValidatedEvidenceSuccess,
    student: CaptureRosterStudent
  ) => void;
  rosterStudents: CaptureRosterStudent[];
  classGroups: StudentResolutionClassOption[];
  onCreateStudent: (
    input: CreateStudentFromReviewInput
  ) => Promise<CreateStudentFromReviewResult>;
  onSavePendingChange?: (isPending: boolean) => void;
  onReviewProjectionChange?: (projection: DraftReviewProjection) => void;
  hasPhoto?: boolean;
  photoChangePending?: boolean;
  photoResolutionRequired?: boolean;
  capturedAt?: number;
  workspaceCreatedAt: string;
};

export type DraftReviewProjection = {
  note: string;
  filing: string;
  needsCorrection: boolean;
  resolvedStudent?: CaptureRosterStudent;
};

type FormState = {
  evidenceDate: string;
  evidenceNote: string;
  evidenceType: string;
  topic: string;
  performance: string;
  behavior: string;
  tags: string;
  followUpNotes: string;
};

function localDateInputValue(timestamp = Date.now()): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function displayToFormState(
  display: DraftDisplay,
  photoOnly: boolean,
  capturedAt?: number
): FormState {
  const fields = displayToInterpretationFields(display);
  return {
    evidenceDate: localDateInputValue(capturedAt),
    evidenceNote: display.cleanText,
    evidenceType: photoOnly ? "" : fields.evidenceType,
    topic: photoOnly ? "" : (fields.topic ?? ""),
    performance: photoOnly ? "" : (fields.performance ?? ""),
    behavior: photoOnly ? "" : joinOptionalList(fields.behavior),
    tags: photoOnly ? "" : fields.tags.map(formatTagLabel).join(", "),
    followUpNotes: photoOnly ? "" : joinFollowUpNotes(fields.followUpNotes),
  };
}

function approvalBlockerMessage(blocker: ApprovalBlocker): string {
  switch (blocker) {
    case "student":
      return "Resolve one student before this record can be approved.";
    case "evidence_type":
      return "Choose a meaningful evidence type before approving this record.";
    case "content":
      return "Add an Evidence note or photo before approving this record.";
    case "date":
      return "Choose a valid evidence date before approving this record.";
    case "photo":
      return "Choose the photo again or continue without it before approving this record.";
  }
}

function formatPreparedDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formStateToFields(
  form: FormState,
  studentName: string
): InterpretationFields {
  const behavior = parseCommaSeparated(form.behavior);

  return {
    students: [studentName],
    evidenceType: form.evidenceType,
    topic: form.topic.trim() || undefined,
    performance: form.performance.trim() || undefined,
    behavior: behavior.length > 0 ? behavior : undefined,
    tags: parseTags(form.tags),
    followUpNotes: parseFollowUpNotes(form.followUpNotes),
  };
}

const fieldInputClass = "field";

function FieldRow({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="label text-fg-2">
        {label}
      </label>
      {children}
    </div>
  );
}

export function InterpretationReviewPanel({
  display,
  onConfirm,
  detailsOpen,
  onDetailsOpenChange,
  onSaved,
  rosterStudents,
  classGroups,
  onCreateStudent,
  onSavePendingChange,
  onReviewProjectionChange,
  hasPhoto = false,
  photoChangePending = false,
  photoResolutionRequired = false,
  capturedAt,
  workspaceCreatedAt,
}: InterpretationReviewPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const fieldIdPrefix = useId();
  const evidenceNoteId = `${fieldIdPrefix}-evidence-note`;
  const evidenceDateId = `${fieldIdPrefix}-evidence-date`;
  const evidenceTypeId = `${fieldIdPrefix}-evidence-type`;
  const topicId = `${fieldIdPrefix}-topic`;
  const performanceId = `${fieldIdPrefix}-performance`;
  const behaviorId = `${fieldIdPrefix}-behavior`;
  const tagsId = `${fieldIdPrefix}-tags`;
  const followUpsId = `${fieldIdPrefix}-follow-ups`;
  const studentResolutionErrorId = `${fieldIdPrefix}-student-resolution-error`;
  const initialPhotoOnly = hasPhoto && !display.cleanText.trim();
  const [form, setForm] = useState<FormState>(() =>
    displayToFormState(display, initialPhotoOnly, capturedAt)
  );
  const [validationError, setValidationError] = useState("");
  const validationErrorRef = useRef<HTMLParagraphElement | null>(null);
  const studentResolutionRef = useRef<HTMLDivElement | null>(null);
  const [studentResolutionError, setStudentResolutionError] = useState("");
  const [resolvedStudentOverride, setResolvedStudentOverride] =
    useState<CaptureRosterStudent | null>(null);
  const [isResolvingStudent, setIsResolvingStudent] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedEvidenceId, setSavedEvidenceId] = useState("");
  const parsedStudentValidation =
    validateSingleStudentForInterpretation(display);
  const student = resolvedStudentOverride ??
    (parsedStudentValidation.status === "valid_one_student"
      ? parsedStudentValidation.student
      : null);
  const unresolvedMention =
    parsedStudentValidation.status === "unresolved_student" &&
    parsedStudentValidation.studentNames.length === 1
      ? parsedStudentValidation.studentNames[0]
      : "";
  const needsStudentResolution =
    parsedStudentValidation.status === "unresolved_student" ||
    parsedStudentValidation.status === "no_student";
  const isBusy = isSaving || isResolvingStudent;
  const minimumEvidenceDate = localDateInputValue(
    new Date(workspaceCreatedAt).getTime()
  );
  const maximumEvidenceDate = localDateInputValue();
  const evidenceNote = form.evidenceNote.trim();
  const fields = formStateToFields(form, student?.displayName ?? "");
  const { blocker: approvalBlocker, filing, preview } = reviewDraft({
    studentResolved: Boolean(student),
    photoMissing: photoResolutionRequired,
    hasPhoto,
    evidenceNote,
    fields,
    dateValid:
      form.evidenceDate >= minimumEvidenceDate &&
      form.evidenceDate <= maximumEvidenceDate,
  });
  const matchingStudent =
    approvalBlocker === "student" && needsStudentResolution;
  const showDetails = detailsOpen || approvalBlocker !== null;
  const { note, filing: previewFiling, needsCorrection } = preview;
  const publishReview = useEffectEvent((projection: DraftReviewProjection) => {
    onReviewProjectionChange?.(projection);
  });

  useEffect(() => {
    publishReview({
      note,
      filing: previewFiling,
      needsCorrection,
      resolvedStudent: resolvedStudentOverride ?? undefined,
    });
  }, [note, previewFiling, needsCorrection, resolvedStudentOverride]);

  useEffect(() => {
    if (approvalBlocker && !detailsOpen) {
      onDetailsOpenChange(true);
    }
  }, [approvalBlocker, detailsOpen, onDetailsOpenChange]);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function showValidationError(message: string): void {
    setValidationError(message);
    window.requestAnimationFrame(() => validationErrorRef.current?.focus());
  }

  function showStudentResolutionError(message: string): void {
    setStudentResolutionError(message);
    if (message) {
      window.requestAnimationFrame(() => studentResolutionRef.current?.focus());
    }
  }

  function handleStudentResolved(student: CaptureRosterStudent): void {
    setResolvedStudentOverride(student);
    onDetailsOpenChange(false);
    panelRef.current?.focus();
    setStudentResolutionError("");
    setValidationError("");
  }

  function handleStudentResolutionReset(): void {
    setResolvedStudentOverride(null);
  }

  function handleStudentResolutionPendingChange(isPending: boolean): void {
    setIsResolvingStudent(isPending);
    onSavePendingChange?.(isPending);
  }

  async function handleConfirm() {
    if (
      isBusy ||
      photoChangePending ||
      approvalBlocker ||
      savedEvidenceId ||
      !student
    ) {
      return;
    }

    const hasStructuredFields = Boolean(
      fields.evidenceType.trim() ||
      fields.topic ||
      fields.performance ||
      fields.behavior?.length ||
      fields.tags.length ||
      fields.followUpNotes.length
    );
    const summary = hasStructuredFields
      ? buildValidatedEvidenceSummary(fields)
      : undefined;

    setValidationError("");
    setStudentResolutionError("");
    setIsSaving(true);
    onSavePendingChange?.(true);

    let result: SaveValidatedEvidenceResult;
    const saveInput: SaveValidatedEvidenceInput = {
      rosterStudentId: student.id,
      evidenceDate: form.evidenceDate,
      evidenceDateOffsetMinutes: new Date().getTimezoneOffset(),
      evidenceNote: evidenceNote || undefined,
      summary,
      evidenceType: fields.evidenceType || undefined,
      topic: fields.topic,
      performance: fields.performance,
      behavior: fields.behavior,
      tags: fields.tags,
      followUpNotes: fields.followUpNotes,
    };

    try {
      result = await onConfirm(saveInput);
    } catch {
      result = { success: false, error: "Failed to save evidence." };
    } finally {
      setIsSaving(false);
      onSavePendingChange?.(false);
    }

    if (result.success) {
      setSavedEvidenceId(result.evidenceId);
      onSaved?.(result, student);
      return;
    }

    showValidationError(result.error);
  }

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      aria-busy={isBusy || photoChangePending}
      className="pt-1 outline-none focus-visible:ring-2 focus-visible:ring-live"
    >
      {showDetails ? (
        <div className={matchingStudent ? "sr-only" : "mb-4"}>
          <h4
            className={`label ${approvalBlocker ? "text-danger" : "text-live"}`}
          >
            {approvalBlocker ? "Needs correction" : "Edit note or details"}
          </h4>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-2">
            {approvalBlocker
              ? approvalBlockerMessage(approvalBlocker)
              : "Adjust what ClassTrace prepared. Only the record you approve becomes permanent."}
          </p>
        </div>
      ) : (
        <h4 className="sr-only">Prepared for approval</h4>
      )}

      {!showDetails ? (
        <section aria-label="Prepared evidence record">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <span className="label text-fg-2">Evidence note</span>
            <span className="flex items-center gap-1.5 text-sm tabular-nums text-fg-2">
              <CalendarDays aria-hidden="true" className="size-4" />
              <span className="sr-only">Evidence date: </span>
              <time dateTime={form.evidenceDate}>
                {formatPreparedDate(form.evidenceDate)}
              </time>
            </span>
          </div>
          {evidenceNote ? (
            <p className="max-w-3xl whitespace-pre-wrap break-words text-xl leading-normal text-fg [overflow-wrap:anywhere]">
              {evidenceNote}
            </p>
          ) : (
            <p className="text-sm italic text-fg-2">
              Photo only. No Evidence note.
            </p>
          )}

          {filing && (
            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-base px-4 py-3">
              <span className="label w-full text-fg-2">Filed as</span>
              {fields.evidenceType ? (
                <EvidenceClassification label={fields.evidenceType} />
              ) : null}
              {[
                fields.topic,
                fields.performance,
                ...(fields.behavior ?? []),
                ...fields.tags.map(formatTagLabel),
              ]
                .filter(Boolean)
                .map((detail, index) => (
                  <span
                    key={index}
                    className="break-words font-mono text-[0.8125rem] text-fg-2 [overflow-wrap:anywhere]"
                  >
                    {detail}
                  </span>
                ))}
            </div>
          )}

          {fields.followUpNotes.length > 0 ? (
            <p className="mt-3 border-l-2 border-live-bright pl-3 text-sm leading-relaxed text-fg-2">
              <span className="label mr-2 text-live">Follow up</span>
              {fields.followUpNotes.join(" · ")}
            </p>
          ) : null}
        </section>
      ) : null}

      {showDetails ? (
        <div
          id={`${fieldIdPrefix}-details`}
          className="grid gap-3 sm:grid-cols-2"
        >
          {needsStudentResolution ? (
            <div
              ref={studentResolutionRef}
              tabIndex={-1}
              className="space-y-3 rounded-md border-l-2 border-live-bright bg-live-soft px-3 py-3 outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-plate sm:col-span-2 sm:px-4"
            >
              {resolvedStudentOverride ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CheckCircle2
                      aria-hidden="true"
                      className="size-4 shrink-0 text-fg"
                    />
                    <p className="min-w-0 text-sm text-fg">
                      <span className="font-medium">Student:</span>{" "}
                      {resolvedStudentOverride.displayName}
                    </p>
                  </div>
                  {!savedEvidenceId ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={handleStudentResolutionReset}
                    >
                      Change student
                    </Button>
                  ) : null}
                </div>
              ) : (
                <>
                  {unresolvedMention && (
                    <p className="text-sm font-medium text-fg [overflow-wrap:anywhere]">
                      Resolve @{unresolvedMention}
                    </p>
                  )}
                  <StudentResolutionField
                    mention={unresolvedMention}
                    rosterStudents={rosterStudents}
                    classGroups={classGroups}
                    disabled={isBusy || Boolean(savedEvidenceId)}
                    errorId={
                      studentResolutionError
                        ? studentResolutionErrorId
                        : undefined
                    }
                    onResolve={handleStudentResolved}
                    onCreateStudent={onCreateStudent}
                    onPendingChange={handleStudentResolutionPendingChange}
                    onError={showStudentResolutionError}
                    allowCreate={Boolean(unresolvedMention)}
                  />
                  {studentResolutionError ? (
                    <p
                      id={studentResolutionErrorId}
                      role="alert"
                      className="text-sm text-danger"
                    >
                      {studentResolutionError}
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {matchingStudent ? (
            evidenceNote && (
              <p className="whitespace-pre-wrap text-fg [overflow-wrap:anywhere] sm:col-span-2">
                {evidenceNote}
              </p>
            )
          ) : (
            <>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor={evidenceNoteId} className="label text-fg-2">
                  Evidence note
                </label>
                <Textarea
                  ref={noteRef}
                  id={evidenceNoteId}
                  value={form.evidenceNote}
                  onChange={(e) => updateField("evidenceNote", e.target.value)}
                  rows={3}
                  disabled={isBusy || Boolean(savedEvidenceId)}
                  className="min-h-24! resize-none py-2.5! text-[17px]"
                />
                <p className="text-xs leading-relaxed text-fg-3">
                  {hasPhoto
                    ? "Optional for photo evidence. Any note is saved exactly as shown."
                    : "This note will be saved exactly as shown."}
                </p>
              </div>

              <FieldRow label="Evidence date" htmlFor={evidenceDateId}>
                <input
                  id={evidenceDateId}
                  type="date"
                  min={minimumEvidenceDate}
                  max={maximumEvidenceDate}
                  value={form.evidenceDate}
                  onChange={(event) =>
                    updateField("evidenceDate", event.target.value)
                  }
                  disabled={isBusy || Boolean(savedEvidenceId)}
                  required
                  className={fieldInputClass}
                />
              </FieldRow>

              <div className="flex items-center gap-3 pt-2 sm:col-span-2">
                <p className="label shrink-0 text-fg-3">Structured details</p>
                <span aria-hidden="true" className="h-px flex-1 bg-line" />
              </div>

              <FieldRow label="Evidence type" htmlFor={evidenceTypeId}>
                <select
                  id={evidenceTypeId}
                  value={form.evidenceType}
                  onChange={(e) => updateField("evidenceType", e.target.value)}
                  disabled={isBusy || Boolean(savedEvidenceId)}
                  className={fieldInputClass}
                >
                  <option value="">Optional for photo-only evidence</option>
                  {!getSavedEvidenceClassificationByLabel(
                    form.evidenceType
                  ) && (
                    <option value={form.evidenceType}>
                      {form.evidenceType}
                    </option>
                  )}
                  {SAVED_EVIDENCE_CLASSIFICATION_LABELS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </FieldRow>

              <FieldRow label="Topic / skill" htmlFor={topicId}>
                <input
                  id={topicId}
                  type="text"
                  value={form.topic}
                  onChange={(e) => updateField("topic", e.target.value)}
                  disabled={isBusy || Boolean(savedEvidenceId)}
                  className={fieldInputClass}
                />
              </FieldRow>

              <FieldRow label="Performance" htmlFor={performanceId}>
                <input
                  id={performanceId}
                  type="text"
                  value={form.performance}
                  onChange={(e) => updateField("performance", e.target.value)}
                  disabled={isBusy || Boolean(savedEvidenceId)}
                  className={fieldInputClass}
                />
              </FieldRow>

              <FieldRow label="Behavior / work habit" htmlFor={behaviorId}>
                <input
                  id={behaviorId}
                  type="text"
                  value={form.behavior}
                  onChange={(e) => updateField("behavior", e.target.value)}
                  disabled={isBusy || Boolean(savedEvidenceId)}
                  className={fieldInputClass}
                />
              </FieldRow>

              <FieldRow label="Tags" htmlFor={tagsId}>
                <input
                  id={tagsId}
                  type="text"
                  value={form.tags}
                  onChange={(e) => updateField("tags", e.target.value)}
                  disabled={isBusy || Boolean(savedEvidenceId)}
                  className={fieldInputClass}
                />
              </FieldRow>

              <div className="space-y-1 sm:col-span-2">
                <label htmlFor={followUpsId} className="label text-fg-2">
                  Follow-up notes
                </label>
                <Textarea
                  id={followUpsId}
                  value={form.followUpNotes}
                  onChange={(e) => updateField("followUpNotes", e.target.value)}
                  rows={2}
                  disabled={isBusy || Boolean(savedEvidenceId)}
                  className="min-h-16! resize-none py-2.5! text-[16px]"
                />
              </div>
            </>
          )}
        </div>
      ) : null}

      <div aria-live="polite" className="mt-3 empty:mt-0">
        {validationError ? (
          <p
            ref={validationErrorRef}
            role="alert"
            tabIndex={-1}
            className="text-sm text-danger outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-plate"
          >
            {validationError}
          </p>
        ) : isSaving ? (
          <p className="text-sm text-fg-2">Saving evidence…</p>
        ) : photoChangePending ? (
          <p className="text-sm text-fg-2">Finishing photo processing…</p>
        ) : null}
      </div>

      <div
        className={`mt-6 flex flex-col gap-2 empty:mt-0 sm:flex-row-reverse sm:flex-wrap sm:items-center sm:justify-between ${
          showDetails && !approvalBlocker
            ? "sticky bottom-0 border-t border-line bg-plate py-3"
            : ""
        }`}
      >
        {!approvalBlocker ? (
          <Button
            variant="solid"
            className="w-full rounded-full sm:w-auto lg:h-11 lg:px-5"
            disabled={isBusy || photoChangePending || Boolean(savedEvidenceId)}
            onClick={handleConfirm}
          >
            <Check aria-hidden="true" />
            {savedEvidenceId
              ? "Evidence saved"
              : isSaving
                ? "Saving evidence…"
                : "Approve and save"}
          </Button>
        ) : null}
        {!showDetails ? (
          <Button
            variant="ghost"
            disabled={isBusy}
            aria-expanded={false}
            aria-controls={`${fieldIdPrefix}-details`}
            onClick={() => {
              onDetailsOpenChange(true);
              window.requestAnimationFrame(() => noteRef.current?.focus());
            }}
          >
            <Pencil aria-hidden="true" />
            Edit note or details
          </Button>
        ) : !approvalBlocker ? (
          <Button
            variant="ghost"
            disabled={isBusy}
            aria-expanded={true}
            aria-controls={`${fieldIdPrefix}-details`}
            onClick={() => {
              onDetailsOpenChange(false);
              panelRef.current?.focus();
            }}
          >
            Show prepared record
          </Button>
        ) : null}
      </div>
    </div>
  );
}
