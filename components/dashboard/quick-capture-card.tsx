"use client";

import { type ChangeEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { MentionsInput, Mention } from "react-mentions";
import type { MentionsInputStyle } from "react-mentions";
import { Button } from "@/components/ui/button";
import { useUnfinishedCapture } from "@/components/dashboard/use-page-drafts";
import { LocalPhotoPreview } from "@/components/evidence/local-photo-preview";
import { NOTHING_WRITTEN } from "@/lib/drafts/draft-store";
import { buildCapturePlaceholder } from "@/lib/students/build-capture-placeholder";
import { parseRawNote } from "@/lib/note-processing/parse-raw-note";
import {
  resolveCaptureStudents,
  type CaptureRosterStudent,
  type CaptureStudentResolution,
} from "@/lib/students/resolve-capture-students";
import {
  ArrowRight,
  AtSign,
  ChevronDown,
  Check,
  Camera,
  ImagePlus,
  X,
} from "lucide-react";
import {
  normalizeEvidencePhoto,
  type PhotoDraft,
} from "@/lib/evidence/normalize-evidence-photo";
import { normalizeTag } from "@/lib/format-tag";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const LINE_HEIGHT = 28;
const MIN_LINES = 3;

const captureTextLayerStyle = {
  boxSizing: "border-box" as const,
  width: "100%",
  margin: 0,
  padding: 0,
  border: 0,
  fontFamily: "var(--ui-font)",
  fontSize: 18,
  fontWeight: 500,
  lineHeight: `${LINE_HEIGHT}px`,
  letterSpacing: "-0.01em",
  textAlign: "start" as const,
  whiteSpace: "pre-wrap" as const,
  overflowWrap: "anywhere" as const,
  wordBreak: "break-word" as const,
};

const quickCaptureMentionsStyle: MentionsInputStyle = {
  control: {
    ...captureTextLayerStyle,
  },
  "&multiLine": {
    control: {
      minHeight: LINE_HEIGHT * MIN_LINES,
    },
    highlighter: {
      ...captureTextLayerStyle,
      minHeight: LINE_HEIGHT * MIN_LINES,
      maxHeight: "min(28dvh, 15rem)",
      overflow: "hidden",
    },
    input: {
      ...captureTextLayerStyle,
      outline: 0,
      minHeight: LINE_HEIGHT * MIN_LINES,
      overflow: "auto",
      resize: "none",
      color: "var(--fg)",
    },
  },
  suggestions: {
    zIndex: 50,
    backgroundColor: "var(--well)",
    border: "1px solid var(--line-2)",
    borderRadius: 10,
    boxShadow: "var(--shadow-lift)",
    minWidth: 200,
    maxWidth: "100%",
    maxHeight: "min(16rem, 40dvh)",
    overflowY: "auto",
    // Measured from the top of the line being typed, which must stay readable.
    marginTop: LINE_HEIGHT + 4,
    list: {
      margin: 0,
      padding: 4,
      listStyleType: "none",
    },
    item: {
      padding: "9px 12px",
      borderRadius: 6,
      fontSize: 15,
      color: "var(--fg)",
      cursor: "pointer",
      "&focused": {
        backgroundColor: "var(--live-soft)",
        color: "var(--fg)",
      },
    },
  },
};

const mentionHighlightStyle = {
  color: "var(--live)",
  backgroundColor: "var(--live-soft)",
  borderRadius: 4,
};

export type Capture = {
  rawNote: string;
  students: CaptureStudentResolution;
  photo?: PhotoDraft;
};

type QuickCaptureCardProps = {
  workspaceId: string;
  rosterStudents: CaptureRosterStudent[];
  /** The only student this capture can be about, so nobody has to be named. */
  student?: CaptureRosterStudent;
  focusRequestKey?: number;
  tagSuggestions?: string[];
  disabled?: boolean;
  onCapture: (capture: Capture) => void;
};

function resolutionMessage(
  resolution: CaptureStudentResolution,
  hasText: boolean,
  fixedStudent?: CaptureRosterStudent
): { tone: "ready" | "error"; text: string } | null {
  if (!hasText) {
    return null;
  }

  if (resolution.status === "resolved_one_student") {
    return {
      tone: "ready",
      text: `Ready to capture for ${resolution.student.displayName}.`,
    };
  }

  if (resolution.status === "no_student_mentioned") {
    return {
      tone: "ready",
      text: "Choose a student or type @.",
    };
  }

  if (resolution.status === "multiple_students") {
    return {
      tone: "error",
      text: fixedStudent
        ? `This capture is only for ${fixedStudent.displayName}. Remove the other @ name.`
        : "Choose one student for this capture.",
    };
  }

  return {
    tone: "ready",
    text: `Ready to capture. You'll resolve @${resolution.unresolvedMentions[0]} before saving.`,
  };
}

export function QuickCaptureCard({
  workspaceId,
  rosterStudents,
  student,
  focusRequestKey = 0,
  tagSuggestions = [],
  disabled = false,
  onCapture,
}: QuickCaptureCardProps) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const choosePhotoRef = useRef<HTMLInputElement | null>(null);
  const takePhotoRef = useRef<HTMLInputElement | null>(null);
  const guidanceId = useId();
  const [{ text: plainText, markup: markupValue, photo }, changeCapture] =
    useUnfinishedCapture(workspaceId, student?.id ?? null);
  const [photoError, setPhotoError] = useState("");
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const photoErrorId = useId();
  const isMountedRef = useRef(false);

  const studentSuggestions = useMemo(
    () =>
      student
        ? []
        : rosterStudents.map(({ mentionHandle, displayName }) => ({
            id: mentionHandle,
            display: displayName,
          })),
    [rosterStudents, student]
  );
  const placeholder = useMemo(
    () =>
      student
        ? "Read a full page without a prompt #reading"
        : buildCapturePlaceholder(rosterStudents),
    [rosterStudents, student]
  );

  const tagSuggestionProvider = useMemo(() => {
    const normalizedTags = [
      ...new Set(
        tagSuggestions
          .map((tag) => normalizeTag(tag).toLowerCase())
          .filter(Boolean)
      ),
    ];

    return (query: string) => {
      const normalizedQuery = normalizeTag(query).toLowerCase();
      return normalizedTags
        .filter((tag) => tag.includes(normalizedQuery))
        .sort((left, right) => {
          const leftIsPrefix = left.startsWith(normalizedQuery);
          const rightIsPrefix = right.startsWith(normalizedQuery);
          if (leftIsPrefix !== rightIsPrefix) return leftIsPrefix ? -1 : 1;
          return left.localeCompare(right);
        })
        .map((tag) => ({ id: tag, display: tag }));
    };
  }, [tagSuggestions]);
  const trimmedPlainText = plainText.trim();
  const parsedNote = useMemo(
    () => parseRawNote(trimmedPlainText),
    [trimmedPlainText]
  );
  const studentResolution = useMemo(
    () =>
      resolveCaptureStudents(
        student
          ? [student.mentionHandle, ...parsedNote.mentions]
          : parsedNote.mentions,
        rosterStudents
      ),
    [parsedNote.mentions, rosterStudents, student]
  );
  const guidance = resolutionMessage(
    studentResolution,
    trimmedPlainText.length > 0 &&
      !(photo && studentResolution.status === "no_student_mentioned"),
    student
  );
  const hasCaptureContent = trimmedPlainText.length > 0 || photo !== null;
  const isTooLong = trimmedPlainText.length > INPUT_LIMITS.draftNote;
  const canCapture =
    !disabled &&
    hasCaptureContent &&
    !isTooLong &&
    !isProcessingPhoto &&
    (studentResolution.status === "resolved_one_student" ||
      studentResolution.status === "unresolved_student" ||
      (photo !== null && studentResolution.status === "no_student_mentioned"));

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (focusRequestKey > 0) {
      inputRef.current?.focus();
      inputRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [focusRequestKey]);

  function insertStudent(studentId: string) {
    const student = rosterStudents.find(({ id }) => id === studentId);
    if (!student || parsedNote.mentions.length) return;

    const handle = student.mentionHandle;
    changeCapture({
      markup: `@[${handle}](${handle}) ${markupValue}`,
      text: `@${handle} ${plainText}`,
    });
    inputRef.current?.focus();
  }

  function handleChange(
    _event: { target: { value: string } },
    newMarkupValue: string,
    newPlainTextValue: string
  ) {
    changeCapture({ markup: newMarkupValue, text: newPlainTextValue });
  }

  async function handlePhotoFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setPhotoError("");
    setIsProcessingPhoto(true);
    const result = await normalizeEvidencePhoto(file);
    // Whatever is being written by now may not be what this was chosen for.
    if (!isMountedRef.current) return;
    setIsProcessingPhoto(false);
    if (!result.success) {
      setPhotoError(result.error);
      return;
    }
    changeCapture({ photo: result.photo });
  }

  function handleCapture() {
    if (!canCapture) return;
    onCapture({
      rawNote: trimmedPlainText,
      students: studentResolution,
      photo: photo ?? undefined,
    });
    changeCapture(NOTHING_WRITTEN);
    setPhotoError("");
    inputRef.current?.focus();
  }

  function handleShortcut(event: React.KeyboardEvent<HTMLDivElement>) {
    if (
      event.key !== "Enter" ||
      !(event.metaKey || event.ctrlKey) ||
      event.nativeEvent.isComposing
    )
      return;

    // A suggestions list handles Enter itself. Capture the written text as-is.
    event.preventDefault();
    event.stopPropagation();
    if (!canCapture || event.repeat) return;
    inputRef.current?.blur();
    handleCapture();
  }

  const photoInputProps = {
    type: "file",
    accept: "image/jpeg,image/png,image/webp,image/avif",
    className: "sr-only",
    tabIndex: -1,
    "aria-invalid": Boolean(photoError),
    "aria-describedby": photoError ? photoErrorId : undefined,
    disabled,
    onChange(event: ChangeEvent<HTMLInputElement>) {
      void handlePhotoFile(event.target.files?.[0]);
      event.target.value = "";
    },
  };

  return (
    <section className="relative min-w-0 rounded-3xl bg-fg p-4 sm:p-6">
      <label
        htmlFor="quick-capture"
        className={`mb-4 block font-display font-semibold leading-tight text-base [overflow-wrap:anywhere] sm:text-[2rem] ${student ? "pr-10 text-[1.375rem]" : "text-[1.75rem]"}`}
      >
        {student ? `What happened with ${student.displayName}?` : "What happened?"}
      </label>

      <div className="rounded-xl bg-plate px-3 pt-4 focus-within:ring-2 focus-within:ring-well sm:px-4">
        <div
          className="quick-capture-mentions"
          onKeyDownCapture={handleShortcut}
        >
          <MentionsInput
            inputRef={(
              element: HTMLInputElement | HTMLTextAreaElement | null
            ) => {
              inputRef.current = element;
            }}
            id="quick-capture"
            name="quick-capture"
            aria-describedby={guidanceId}
            autoComplete="off"
            disabled={disabled}
            value={markupValue}
            onChange={handleChange}
            placeholder={placeholder}
            style={quickCaptureMentionsStyle}
            a11ySuggestionsListLabel="Suggested students and tags"
          >
            <Mention
              trigger="@"
              data={studentSuggestions}
              markup="@[__display__](__id__)"
              displayTransform={(id) => `@${id}`}
              appendSpaceOnAdd
              style={mentionHighlightStyle}
            />
            <Mention
              trigger="#"
              data={tagSuggestionProvider}
              markup="#[__display__](__id__)"
              displayTransform={(id) => `#${id}`}
              appendSpaceOnAdd
              style={{ color: "var(--fg-2)" }}
            />
          </MentionsInput>
        </div>

        <div className="mt-2 flex min-h-14 items-center justify-between gap-1 border-t border-line">
          {studentResolution.status === "no_student_mentioned" ? (
            <label className="relative -ml-2 flex h-11 min-w-0 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-fg-2 hover:bg-well focus-within:ring-2 focus-within:ring-live">
              <AtSign aria-hidden="true" className="size-4" />
              Student
              <ChevronDown aria-hidden="true" className="size-3.5" />
              <select
                aria-label="Choose a student"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                disabled={disabled}
                value=""
                onChange={(event) => insertStudent(event.target.value)}
              >
                <option value="" disabled>
                  Choose a student
                </option>
                {rosterStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.displayName} · @{student.mentionHandle} ·{" "}
                    {student.classGroupName}
                  </option>
                ))}
              </select>
            </label>
          ) : studentResolution.status === "resolved_one_student" ? (
            <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-fg">
              <Check aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate">
                {studentResolution.student.displayName} ·{" "}
                {studentResolution.student.classGroupName}
              </span>
            </span>
          ) : null}

          {!photo ? (
            <div className="ml-auto -mr-2 flex items-center">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="hover:bg-well"
                title="Take photo"
                aria-label="Take photo with camera"
                disabled={disabled || isProcessingPhoto}
                onClick={() => takePhotoRef.current?.click()}
              >
                <Camera aria-hidden="true" className="size-5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="hover:bg-well"
                title="Choose photo from library"
                aria-label="Choose photo from library"
                disabled={disabled || isProcessingPhoto}
                onClick={() => choosePhotoRef.current?.click()}
              >
                <ImagePlus aria-hidden="true" className="size-5" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <input
        {...photoInputProps}
        ref={takePhotoRef}
        capture="environment"
        aria-label="Take photo"
      />
      <input {...photoInputProps} ref={choosePhotoRef} aria-label="Choose photo" />

      {photo ? (
        <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg border border-line bg-well p-3">
          <LocalPhotoPreview
            className="size-20! sm:size-24!"
            blob={photo.blob}
            alt="Selected photo evidence preview"
            width={photo.width}
            height={photo.height}
          />
          <div className="space-y-2">
            <p className="label text-live">Photo ready</p>
            <p className="text-[13px] leading-relaxed text-fg-2">
              Use only made-up student work during the beta, and check for
              identifying details. The photo is encrypted on this device before
              it syncs.
            </p>
          </div>
          <div className="col-span-2 flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || isProcessingPhoto}
              onClick={() => choosePhotoRef.current?.click()}
            >
              <ImagePlus aria-hidden="true" className="size-4" />
              Replace photo
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled || isProcessingPhoto}
              onClick={() => changeCapture({ photo: null })}
            >
              <X aria-hidden="true" className="size-4" />
              Remove photo
            </Button>
          </div>
        </div>
      ) : null}
      {photoError ? (
        <p
          id={photoErrorId}
          role="alert"
          className="mt-3 rounded-md bg-danger-soft p-2 text-sm text-danger"
        >
          {photoError}
        </p>
      ) : null}

      <div className="mt-4 flex items-center justify-between gap-3">
        <p
          id={guidanceId}
          aria-live="polite"
          className={`min-w-0 flex-1 text-[13px] leading-snug [overflow-wrap:anywhere] ${
            isTooLong || guidance?.tone === "error"
              ? "rounded-md bg-danger-soft px-2 py-1.5 text-danger"
              : "text-night-fg"
          }`}
        >
          {disabled
            ? "Opening capture…"
            : isProcessingPhoto
              ? "Processing photo…"
              : isTooLong
                ? `Shorten this to ${INPUT_LIMITS.draftNote.toLocaleString()} characters to capture it.`
                : (guidance?.text ??
                  (photo && !student
                    ? "Choose a student now or during review."
                    : "Capture creates a draft."))}
        </p>
        <Button
          type="button"
          onClick={handleCapture}
          disabled={!canCapture}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          title="Capture a draft (Ctrl or ⌘ + Enter)"
          className="ml-auto h-11 rounded-full px-5 text-[15px] disabled:bg-live-soft disabled:text-live-fg/70 disabled:opacity-100 lg:h-11 lg:px-5"
        >
          Capture
          <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.5} />
        </Button>
      </div>
    </section>
  );
}
