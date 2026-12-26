"use client";

import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Check, Pencil } from "lucide-react";
import {
  StudentResolutionField,
  type CreateStudentFromReviewInput,
  type CreateStudentFromReviewResult,
  type StudentResolutionClassOption,
} from "@/components/dashboard/student-resolution-field";
import {
  ReviewFiling,
  type FilingKey,
  type FilingValues,
} from "@/components/dashboard/review-filing";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatTagLabel } from "@/lib/format-tag";
import {
  buildValidatedEvidenceSummary,
  displayToInterpretationFields,
  joinFollowUpNotes,
  joinOptionalList,
  parseCommaSeparated,
  parseFollowUpNotes,
  parseTags,
  reviewDraft,
  validateSingleStudentForInterpretation,
  type ApprovalBlocker,
  type InterpretationFields,
} from "@/lib/evidence/capture-validation";
import { dateKeyAtOffset } from "@/lib/evidence/date-key";
import type {
  ReviewedEvidenceInput,
  SaveValidatedEvidenceResult,
  SaveValidatedEvidenceSuccess,
} from "@/lib/evidence/save-validated-evidence";
import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import {
  draftToDisplay,
  type DraftDisplay,
  type FilingReasons,
} from "@/lib/note-processing/draft-to-display";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";

type InterpretationReviewPanelProps = {
  display: DraftDisplay;
  capturedAt?: number;
  timestamp?: string;
  workspaceCreatedAt: string;
  rosterStudents: CaptureRosterStudent[];
  classGroups: StudentResolutionClassOption[];
  hasPhoto?: boolean;
  photoChangePending?: boolean;
  photoResolutionRequired?: boolean;
  /** Controls that act on the whole draft, shown beside the student. */
  actions?: React.ReactNode;
  /** A decision about the whole draft that pauses its review. */
  interruption?: React.ReactNode;
  photo?: React.ReactNode;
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
  onReviewProjectionChange?: (projection: DraftReviewProjection) => void;
};

export type DraftReviewProjection = {
  note: string;
  filing: string;
  /** What the teacher still has to settle, or empty when it can be approved. */
  attention: string;
  /** Who approval would save to, or nobody while that is unsettled. */
  student?: CaptureRosterStudent;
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

/** One reading of a note: the values ClassTrace filled in, and why. */
type NoteReading = {
  note: string;
  values: FilingValues;
  reasons: FilingReasons;
  suggestedFollowUps: string[];
};

const FILING_NOUNS: Record<FilingKey, string> = {
  evidenceType: "type",
  topic: "topic",
  performance: "performance",
  behavior: "behavior",
  tags: "tags",
  followUpNotes: "follow-up",
};
const FILING_KEYS = Object.keys(FILING_NOUNS) as FilingKey[];

const LONG_NOTE_LENGTH = 280;

function localDateKey(timestamp = Date.now()): string {
  const date = new Date(timestamp);
  return dateKeyAtOffset(date, date.getTimezoneOffset());
}

function focusOnArrival(element: HTMLElement | null): void {
  element?.focus();
}

function formatTags(tags: string[]): string {
  return tags.map(formatTagLabel).join(", ");
}

function readDisplay(display: DraftDisplay): NoteReading {
  const fields = displayToInterpretationFields(display);
  return {
    note: display.cleanText.trim(),
    values: {
      evidenceType: fields.evidenceType,
      topic: fields.topic ?? "",
      performance: fields.performance ?? "",
      behavior: joinOptionalList(fields.behavior),
      tags: formatTags(parseTags(joinOptionalList(fields.tags))),
      followUpNotes: joinFollowUpNotes(fields.followUpNotes),
    },
    reasons: display.reasons,
    suggestedFollowUps: display.suggestedFollowUps,
  };
}

/** A draft without a note gives ClassTrace nothing to read. */
const NOTHING_READ: NoteReading = {
  note: "",
  values: {
    evidenceType: "",
    topic: "",
    performance: "",
    behavior: "",
    tags: "",
    followUpNotes: "",
  },
  reasons: {},
  suggestedFollowUps: [],
};

const HASHTAG_SAFE_TAG = /^[a-z0-9_-]+$/;

/**
 * Reads an edited note with the same rules as a capture. Tags already on the
 * record are the teacher's own filing, so they stay and still inform the
 * reading even when the new wording no longer includes them.
 */
function rereadNote(note: string, tagText: string): NoteReading {
  const tags = parseTags(tagText);
  const hashtags = tags.filter((tag) => HASHTAG_SAFE_TAG.test(tag));
  const next = readDisplay(
    draftToDisplay(
      buildNoteDraft([note, ...hashtags.map(formatTagLabel)].join(" ")),
      []
    )
  );
  return {
    ...next,
    note,
    values: {
      ...next.values,
      tags: formatTags(parseTags(`${tagText},${next.values.tags}`)),
    },
  };
}

function toInterpretationFields(
  values: FilingValues,
  studentName: string
): InterpretationFields {
  const behavior = parseCommaSeparated(values.behavior);
  return {
    students: [studentName],
    evidenceType: values.evidenceType,
    topic: values.topic.trim() || undefined,
    performance: values.performance.trim() || undefined,
    behavior: behavior.length > 0 ? behavior : undefined,
    tags: parseTags(values.tags),
    followUpNotes: parseFollowUpNotes(values.followUpNotes),
  };
}

export function InterpretationReviewPanel({
  display,
  capturedAt,
  timestamp,
  workspaceCreatedAt,
  rosterStudents,
  classGroups,
  hasPhoto = false,
  photoChangePending = false,
  photoResolutionRequired = false,
  actions,
  interruption,
  photo,
  onConfirm,
  onSaved,
  onCreateStudent,
  onSavePendingChange,
  onReviewProjectionChange,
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

  const [note, setNote] = useState(display.cleanText);
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [reading, setReading] = useState<NoteReading>(() =>
    display.cleanText.trim() ? readDisplay(display) : NOTHING_READ
  );
  const [corrections, setCorrections] = useState<Partial<FilingValues>>({});
  const [capturedDate] = useState(() => localDateKey(capturedAt));
  const [evidenceDate, setEvidenceDate] = useState(capturedDate);
  const [chosenStudentId, setChosenStudentId] = useState("");
  const [isChangingStudent, setIsChangingStudent] = useState(false);
  const [isResolvingStudent, setIsResolvingStudent] = useState(false);
  const [studentError, setStudentError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedEvidenceId, setSavedEvidenceId] = useState("");
  const [filingAnnouncement, setFilingAnnouncement] = useState("");

  const mentioned = validateSingleStudentForInterpretation(display);
  const unmatchedMention =
    mentioned.status === "unresolved_student" &&
    mentioned.studentNames.length === 1
      ? mentioned.studentNames[0]
      : "";
  const chosenStudent = rosterStudents.find(({ id }) => id === chosenStudentId);
  const mentionedStudent =
    mentioned.status === "valid_one_student" ? mentioned.student : undefined;
  // A choice that has left the roster must be made again. It never falls back
  // to the student the teacher moved this record away from.
  const student = chosenStudentId ? chosenStudent : mentionedStudent;

  const evidenceNote = note.trim();
  const photoOnly = hasPhoto && !evidenceNote;
  const values: FilingValues = { ...reading.values, ...corrections };
  const fields = toInterpretationFields(values, student?.displayName ?? "");
  const minimumDate = localDateKey(
    new Date(workspaceCreatedAt).getTime()
  );
  const maximumDate = localDateKey();
  const isLocked = isSaving || isResolvingStudent || Boolean(savedEvidenceId);

  // Editing the note never changes its filing on its own. When the new wording
  // would be read differently, the teacher decides whether to use that reading.
  const reread = useMemo(() => {
    if (!evidenceNote || evidenceNote === reading.note) return null;
    const next = rereadNote(
      evidenceNote,
      corrections.tags ?? reading.values.tags
    );
    const changes = FILING_KEYS.filter(
      (key) => !(key in corrections) && next.values[key] !== reading.values[key]
    ).map((key) => next.values[key] || `no ${FILING_NOUNS[key]}`);
    return changes.length > 0 ? { next, changes: changes.join(", ") } : null;
  }, [corrections, evidenceNote, reading]);

  const { blocker, filing, preview } = reviewDraft({
    studentResolved: Boolean(student),
    studentChanging: isChangingStudent,
    photoMissing: photoResolutionRequired,
    hasPhoto,
    evidenceNote,
    fields,
    dateValid: evidenceDate >= minimumDate && evidenceDate <= maximumDate,
  });

  // Suggestions respond to the capture as ClassTrace read it, so they go away
  // once the teacher changes the note or performance they were based on.
  const suggestedFollowUps =
    evidenceNote !== reading.note || "performance" in corrections
      ? []
      : reading.suggestedFollowUps;

  const { note: previewNote, filing: previewFiling, attention } = preview;
  const publishReview = useEffectEvent((projection: DraftReviewProjection) => {
    onReviewProjectionChange?.(projection);
  });

  useEffect(() => {
    publishReview({
      note: previewNote,
      filing: previewFiling,
      attention,
      student,
    });
  }, [attention, previewFiling, previewNote, student]);

  function focusSoon(target: React.RefObject<HTMLElement | null>): void {
    window.requestAnimationFrame(() => target.current?.focus());
  }

  function handleCorrection(key: FilingKey, value: string): void {
    setCorrections((current) => {
      const next = { ...current };
      if (value === reading.values[key]) delete next[key];
      else next[key] = value;
      return next;
    });
  }

  function handleReread(next: NoteReading): void {
    setReading(next);
    setFilingAnnouncement("Filing updated from your note.");
    focusSoon(filingHeadingRef);
  }

  function openNoteEditor(): void {
    noteWhenOpenedRef.current = note;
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
    setChosenStudentId(next.id);
    setIsChangingStudent(false);
    setStudentError("");
    setSaveError("");
    focusSoon(studentHeadingRef);
  }

  function openStudentChange(): void {
    setStudentError("");
    setIsChangingStudent(true);
    window.requestAnimationFrame(() =>
      studentResolverRef.current?.querySelector<HTMLElement>("input")?.focus()
    );
  }

  function keepStudent(): void {
    setStudentError("");
    setIsChangingStudent(false);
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
    if (blocker || !student) {
      goToBlocker(blocker ?? "student");
      return;
    }

    const hasFiling = Boolean(filing) || fields.followUpNotes.length > 0;
    const reviewed: ReviewedEvidenceInput = {
      rosterStudentId: student.id,
      evidenceDate,
      evidenceDateOffsetMinutes: new Date().getTimezoneOffset(),
      evidenceNote: evidenceNote || undefined,
      summary: hasFiling ? buildValidatedEvidenceSummary(fields) : undefined,
      evidenceType: fields.evidenceType || undefined,
      topic: fields.topic,
      performance: fields.performance,
      behavior: fields.behavior,
      tags: fields.tags,
      followUpNotes: fields.followUpNotes,
    };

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
              : "Choose one student from your roster."}
        </p>
      </div>

      {interruption ? (
        <div className="px-4 py-5 sm:px-6">{interruption}</div>
      ) : null}

      <div hidden={Boolean(interruption)} className="flex flex-1 flex-col">
        <div className="space-y-5 px-4 pb-6 pt-3 sm:px-6">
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
                  value={note}
                  rows={3}
                  disabled={isLocked}
                  className="min-h-24! resize-none py-2.5! text-[17px]"
                  onChange={(event) => setNote(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Escape") return;
                    event.preventDefault();
                    setNote(noteWhenOpenedRef.current);
                    closeNoteEditor();
                  }}
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <p
                    id={`${idPrefix}-note-hint`}
                    className="text-[13px] text-fg-2"
                  >
                    Saved exactly as written here.
                  </p>
                  <div className="ml-auto flex gap-1">
                    {note !== display.cleanText ? (
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={isLocked}
                        onClick={() => {
                          setNote(display.cleanText);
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
                      onClick={closeNoteEditor}
                    >
                      Done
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
                  (hasPhoto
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
                  onClick={() => handleReread(reread.next)}
                >
                  Use new reading
                </Button>
              </div>
            ) : null}
            <ReviewFiling
              values={values}
              readValues={reading.values}
              reasons={reading.reasons}
              photoOnly={photoOnly}
              disabled={isLocked}
              date={{
                value: evidenceDate,
                initialValue: capturedDate,
                min: minimumDate,
                max: maximumDate,
                capturedAt: timestamp,
              }}
              typeRef={typeRef}
              dateRef={dateRef}
              onChange={handleCorrection}
              onDateChange={setEvidenceDate}
            />
            {suggestedFollowUps.length > 0 ? (
              <p className="mt-2 text-[13px] leading-relaxed text-fg-2">
                <span className="font-semibold">Suggestion, not saved:</span>{" "}
                {suggestedFollowUps.join(" · ")}
              </p>
            ) : null}
            <p role="status" className="sr-only">
              {filingAnnouncement}
            </p>
          </section>
        </div>

        <div className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t border-line bg-plate px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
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
        </div>
      </div>
    </div>
  );
}
