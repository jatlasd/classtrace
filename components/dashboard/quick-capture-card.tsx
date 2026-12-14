"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { MentionsInput, Mention } from "react-mentions";
import type { MentionsInputStyle } from "react-mentions";
import { Button } from "@/components/ui/button";
import { LocalPhotoPreview } from "@/components/evidence/local-photo-preview";
import { buildNoteDraft } from "@/lib/note-processing";
import { buildCapturePlaceholder } from "@/lib/students/build-capture-placeholder";
import type { NoteDraft } from "@/lib/note-processing/types";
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
  LoaderCircle,
  X,
} from "lucide-react";
import {
  normalizeEvidencePhoto,
  type PhotoDraft,
} from "@/lib/evidence/photo-draft-storage";
import { normalizeTag } from "@/lib/format-tag";

const LINE_HEIGHT = 28;
const MIN_LINES = 3;

const captureTextLayerStyle = {
  boxSizing: "border-box" as const,
  width: "100%",
  margin: 0,
  padding: 0,
  border: 0,
  fontFamily: "var(--font-grotesk), ui-sans-serif, system-ui, sans-serif",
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
    marginTop: 8,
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

type QuickCaptureCardProps = {
  rosterStudents: CaptureRosterStudent[];
  focusRequestKey?: number;
  initialStudent?: CaptureRosterStudent;
  initialStudentError?: string;
  tagSuggestions?: string[];
  disabled?: boolean;
  onDraft: (
    draft: NoteDraft,
    identity: { id: string; capturedAt: number },
    photo?: PhotoDraft
  ) => Promise<void> | void;
};

function resolutionMessage(
  resolution: CaptureStudentResolution,
  hasText: boolean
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
      text: "Choose one student for this capture.",
    };
  }

  return {
    tone: "ready",
    text: `Ready to capture. You'll resolve @${resolution.unresolvedMentions[0]} before saving.`,
  };
}

export function QuickCaptureCard({
  rosterStudents,
  focusRequestKey = 0,
  initialStudent,
  initialStudentError,
  tagSuggestions = [],
  disabled = false,
  onDraft,
}: QuickCaptureCardProps) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const choosePhotoRef = useRef<HTMLInputElement | null>(null);
  const takePhotoRef = useRef<HTMLInputElement | null>(null);
  const guidanceId = useId();
  const initialStudentFocusHandledRef = useRef(false);
  const [markupValue, setMarkupValue] = useState(() =>
    initialStudent
      ? `@[${initialStudent.mentionHandle}](${initialStudent.mentionHandle}) `
      : ""
  );
  const [plainText, setPlainText] = useState(() =>
    initialStudent ? `@${initialStudent.mentionHandle} ` : ""
  );
  const [posting, setPosting] = useState(false);
  const [photo, setPhoto] = useState<PhotoDraft | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const photoErrorId = useId();

  const studentSuggestions = useMemo(
    () =>
      rosterStudents.map((student) => ({
        id: student.mentionHandle,
        display: student.displayName,
      })),
    [rosterStudents]
  );
  const placeholder = useMemo(
    () => buildCapturePlaceholder(rosterStudents),
    [rosterStudents]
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
    () => resolveCaptureStudents(parsedNote.mentions, rosterStudents),
    [parsedNote.mentions, rosterStudents]
  );
  const guidance = resolutionMessage(
    studentResolution,
    trimmedPlainText.length > 0 &&
      !(photo && studentResolution.status === "no_student_mentioned")
  );
  const hasCaptureContent = trimmedPlainText.length > 0 || photo !== null;
  const visibleInitialStudentError =
    trimmedPlainText.length === 0 ? initialStudentError : undefined;
  const canCapture =
    !disabled &&
    !posting &&
    hasCaptureContent &&
    !isProcessingPhoto &&
    (studentResolution.status === "resolved_one_student" ||
      studentResolution.status === "unresolved_student" ||
      (photo !== null && studentResolution.status === "no_student_mentioned"));

  useEffect(() => {
    if (focusRequestKey > 0) {
      inputRef.current?.focus();
      inputRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [focusRequestKey]);

  useEffect(() => {
    if (disabled || !initialStudent || initialStudentFocusHandledRef.current) {
      return;
    }

    initialStudentFocusHandledRef.current = true;
    inputRef.current?.focus();
  }, [disabled, initialStudent]);

  function insertStudent(studentId: string) {
    const student = rosterStudents.find(({ id }) => id === studentId);
    if (!student || parsedNote.mentions.length) return;

    const handle = student.mentionHandle;
    setMarkupValue(`@[${handle}](${handle}) ${markupValue}`);
    setPlainText(`@${handle} ${plainText}`);
    inputRef.current?.focus();
  }

  function handleChange(
    _event: { target: { value: string } },
    newMarkupValue: string,
    newPlainTextValue: string
  ) {
    setMarkupValue(newMarkupValue);
    setPlainText(newPlainTextValue);
  }

  async function handlePhotoFile(file: File | undefined): Promise<void> {
    if (!file) return;
    setPhotoError("");
    setIsProcessingPhoto(true);
    const result = await normalizeEvidencePhoto(file);
    setIsProcessingPhoto(false);
    if (!result.success) {
      setPhotoError(result.error);
      return;
    }
    setPhoto(result.photo);
  }

  async function handlePost() {
    if (!canCapture) return;
    setPosting(true);
    try {
      await onDraft(
        buildNoteDraft(trimmedPlainText),
        { id: crypto.randomUUID(), capturedAt: Date.now() },
        photo ?? undefined
      );
      setMarkupValue("");
      setPlainText("");
      setPhoto(null);
      setPhotoError("");
      inputRef.current?.focus();
    } finally {
      setPosting(false);
    }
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
    void handlePost();
  }

  return (
    <section className="relative min-w-0 rounded-3xl bg-fg p-4 sm:p-6">
      <label
        htmlFor="quick-capture"
        className="mb-4 block font-display text-[1.75rem] font-semibold leading-tight text-base sm:text-[2rem]"
      >
        What happened?
      </label>

      <div className="rounded-xl bg-plate px-3 pt-4 focus-within:ring-2 focus-within:ring-live-bright sm:px-4">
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
            readOnly={posting}
            autoComplete="off"
            disabled={disabled}
            value={markupValue}
            onChange={handleChange}
            placeholder={placeholder}
            style={quickCaptureMentionsStyle}
            allowSuggestionsAboveCursor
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
                disabled={disabled || posting}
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
                disabled={disabled || posting || isProcessingPhoto}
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
                disabled={disabled || posting || isProcessingPhoto}
                onClick={() => choosePhotoRef.current?.click()}
              >
                <ImagePlus aria-hidden="true" className="size-5" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <input
        ref={takePhotoRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-label="Take photo"
        aria-invalid={Boolean(photoError)}
        aria-describedby={photoError ? photoErrorId : undefined}
        disabled={disabled}
        onChange={(event) => {
          void handlePhotoFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <input
        ref={choosePhotoRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose photo"
        aria-invalid={Boolean(photoError)}
        aria-describedby={photoError ? photoErrorId : undefined}
        disabled={disabled}
        onChange={(event) => {
          void handlePhotoFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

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
              Check for other students or identifying details. The photo stays
              on this device until approval.
            </p>
          </div>
          <div className="col-span-2 flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || posting || isProcessingPhoto}
              onClick={() => choosePhotoRef.current?.click()}
            >
              <ImagePlus aria-hidden="true" className="size-4" />
              Replace photo
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled || posting || isProcessingPhoto}
              onClick={() => setPhoto(null)}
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
            guidance?.tone === "error" || visibleInitialStudentError
              ? "rounded-md bg-danger-soft px-2 py-1.5 text-danger"
              : "text-night-fg"
          }`}
        >
          {disabled
            ? "Restoring drafts before capture opens…"
            : isProcessingPhoto
              ? "Processing photo…"
              : (guidance?.text ??
                visibleInitialStudentError ??
                (photo
                  ? "Choose a student now or during review."
                  : "Capture creates a draft."))}
        </p>
        <Button
          type="button"
          onClick={() => void handlePost()}
          disabled={!canCapture}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          title="Capture a draft (Ctrl or ⌘ + Enter)"
          className="ml-auto h-11 rounded-full px-5 text-[15px] disabled:bg-live-soft disabled:text-live-fg/70 disabled:opacity-100 lg:h-11 lg:px-5"
        >
          {posting ? (
            <>
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
              Capturing…
            </>
          ) : (
            <>
              Capture
              <ArrowRight
                aria-hidden="true"
                className="size-4"
                strokeWidth={2.5}
              />
            </>
          )}
        </Button>
      </div>
    </section>
  );
}
