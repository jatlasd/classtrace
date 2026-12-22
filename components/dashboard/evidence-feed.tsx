"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { saveValidatedEvidence } from "@/actions/evidence";
import { createRosterStudent } from "@/actions/roster";
import {
  DraftReviewQueue,
  type DraftReviewQueueItem,
} from "@/components/dashboard/draft-review-queue";
import {
  EvidenceCaptureCard,
  type CaptureEditResult,
} from "@/components/dashboard/evidence-capture-card";
import { useCaptureDrafts, type DraftFeedItem } from "./use-capture-drafts";
import type {
  CreateStudentFromReviewInput,
  CreateStudentFromReviewResult,
  StudentResolutionClassOption,
} from "@/components/dashboard/student-resolution-field";
import { EvidenceFeedHeader } from "@/components/dashboard/evidence-feed-header";
import { QuickCaptureCard } from "@/components/dashboard/quick-capture-card";
import { SavedEvidenceSection } from "@/components/dashboard/saved-evidence-section";
import { useSavedEvidence } from "@/components/dashboard/use-saved-evidence";
import { Button } from "@/components/ui/button";
import {
  displayToInterpretationFields,
  reviewDraft,
  validateSingleStudentForInterpretation,
} from "@/lib/evidence/capture-validation";
import type { EvidenceFeedPage } from "@/lib/evidence/evidence-feed-records";
import type { PhotoDraft } from "@/lib/evidence/photo-draft-storage";
import type {
  SaveValidatedEvidenceInput,
  SaveValidatedEvidenceResult,
  SaveValidatedEvidenceSuccess,
} from "@/lib/evidence/save-validated-evidence";
import { buildNoteDraft } from "@/lib/note-processing/build-note-draft";
import { draftToDisplay } from "@/lib/note-processing/draft-to-display";
import type { NoteDraft } from "@/lib/note-processing/types";
import { routes } from "@/lib/routes";
import {
  resolveCaptureStudents,
  type CaptureRosterStudent,
  type CaptureStudentResolution,
} from "@/lib/students/resolve-capture-students";

type EvidenceFeedProps = {
  workspaceId: string;
  workspaceCreatedAt: string;
  rosterStudents: CaptureRosterStudent[];
  classGroups: StudentResolutionClassOption[];
  initialFeed: EvidenceFeedPage;
  tagSuggestions: string[];
  initialCaptureStudent?: CaptureRosterStudent;
  initialCaptureStudentError?: string;
};

type FeedToast =
  | { kind: "draft"; draftId: string; message: string }
  | { kind: "saved"; studentId: string; message: string };

type BlockedCaptureStudentResolution = Extract<
  CaptureStudentResolution,
  { status: "no_student_mentioned" | "multiple_students" }
>;

function studentResolutionErrorMessage(
  resolution: BlockedCaptureStudentResolution
): string {
  if (resolution.status === "no_student_mentioned") {
    return "Mention one student before saving this edit.";
  }

  return "Choose one student for this capture before saving this edit.";
}

export function EvidenceFeed({
  workspaceId,
  workspaceCreatedAt,
  rosterStudents,
  classGroups,
  initialFeed,
  tagSuggestions,
  initialCaptureStudent,
  initialCaptureStudentError,
}: EvidenceFeedProps) {
  const router = useRouter();
  const resultsSectionRef = useRef<HTMLElement>(null);
  const savedEvidence = useSavedEvidence(initialFeed, resultsSectionRef);
  const [locallyCreatedRosterStudents, setLocallyCreatedRosterStudents] =
    useState<CaptureRosterStudent[]>([]);
  const [composerFocusRequestKey, setComposerFocusRequestKey] = useState(0);
  const [isDraftQueueOpen, setIsDraftQueueOpen] = useState(false);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [suppressQueueFocusRecovery, setSuppressQueueFocusRecovery] =
    useState(false);
  const previousDraftCountRef = useRef(0);
  const draftRemovalShouldRecoverFocusRef = useRef(false);
  const [toast, setToast] = useState<FeedToast | null>(null);
  const drafts = useCaptureDrafts(workspaceId, (activeIds) => {
    const focusInsideQueue = Boolean(
      document.activeElement?.closest("[data-draft-review-queue]")
    );
    markDraftRemovalIntent(focusInsideQueue);
    setToast((current) =>
      current?.kind === "draft" && !activeIds.has(current.draftId) ? null : current
    );
  });
  const {
    ready: sessionDraftsReady,
    items: activeDraftItems,
    reviewProjections,
  } = drafts;
  const evidenceTimeZone = sessionDraftsReady
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : "UTC";
  const activeRosterStudents = useMemo(() => {
    const studentsById = new Map(
      [...rosterStudents, ...locallyCreatedRosterStudents].map((student) => [
        student.id,
        student,
      ])
    );

    return [...studentsById.values()].sort((left, right) =>
      left.displayName.localeCompare(right.displayName)
    );
  }, [locallyCreatedRosterStudents, rosterStudents]);

  function markDraftRemovalIntent(recoverFocus: boolean) {
    draftRemovalShouldRecoverFocusRef.current = recoverFocus;
    setSuppressQueueFocusRecovery(!recoverFocus);
  }

  useEffect(() => {
    if (!sessionDraftsReady) {
      previousDraftCountRef.current = 0;
      return;
    }

    const currentCount = activeDraftItems.length;
    if (previousDraftCountRef.current > 0 && currentCount === 0) {
      setIsDraftQueueOpen(false);
      setActiveDraftId(null);
      if (draftRemovalShouldRecoverFocusRef.current) {
        setComposerFocusRequestKey((current) => current + 1);
      }
    }

    previousDraftCountRef.current = currentCount;
    draftRemovalShouldRecoverFocusRef.current = false;
  }, [activeDraftItems.length, sessionDraftsReady]);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const queueItems = useMemo<DraftReviewQueueItem[]>(
    () =>
      activeDraftItems.map((item) => {
        const display = draftToDisplay(item.draft, activeRosterStudents);
        const validation = validateSingleStudentForInterpretation(display);
        const projection = reviewProjections.get(item.id);
        const student =
          projection?.resolvedStudent ??
          (validation.status === "valid_one_student"
            ? validation.student
            : undefined);
        const studentLabel =
          student?.displayName ??
          (validation.status === "unresolved_student" &&
          validation.studentNames.length === 1
            ? `@${validation.studentNames[0]}`
            : "Student needed");
        const photoOnly = item.photo && !display.cleanText.trim();
        const preview = projection ?? reviewDraft({
          studentResolved: Boolean(student),
          photoMissing: Boolean(item.photoMissing),
          hasPhoto: Boolean(item.photo),
          evidenceNote: display.cleanText,
          fields: photoOnly ? null : displayToInterpretationFields(display),
        }).preview;

        return {
          id: item.id,
          studentLabel,
          studentContext: student
            ? [`@${student.mentionHandle}`, student.classGroupName]
                .filter(Boolean)
                .join(" · ")
            : undefined,
          note: preview.note,
          filing: preview.filing,
          timestamp: item.timestamp,
          needsCorrection: preview.needsCorrection,
          hasPhoto: Boolean(item.photo) || Boolean(item.photoMissing),
        };
      }),
    [activeDraftItems, activeRosterStudents, reviewProjections]
  );

  async function handleDraft(
    draft: NoteDraft,
    identity: { id: string; capturedAt: number },
    photo?: PhotoDraft
  ): Promise<void> {
    const resolution = resolveCaptureStudents(
      draft.parsed.mentions,
      activeRosterStudents
    );

    if (
      resolution.status !== "resolved_one_student" &&
      resolution.status !== "unresolved_student" &&
      !(photo && resolution.status === "no_student_mentioned")
    ) {
      return;
    }

    await drafts.addDraft(draft, identity, photo);
    setIsDraftQueueOpen(false);
    setActiveDraftId(null);
    setToast({
      kind: "draft",
      draftId: identity.id,
      message:
        resolution.status === "resolved_one_student"
          ? `Draft added for ${resolution.student.displayName}.`
          : resolution.status === "unresolved_student"
            ? `Draft added for @${resolution.unresolvedMentions[0]}.`
            : "Photo draft added.",
    });
  }

  async function handleCreateStudent(
    input: CreateStudentFromReviewInput
  ): Promise<CreateStudentFromReviewResult> {
    const result = await createRosterStudent(input);
    if (!result.success) {
      return result;
    }

    const student: CaptureRosterStudent = {
      id: result.student.id,
      displayName: result.student.displayName,
      mentionHandle: result.student.mentionHandle,
      classGroupName: result.student.classGroupName,
    };

    setLocallyCreatedRosterStudents((current) =>
      current.some((candidate) => candidate.id === student.id)
        ? current
        : [...current, student]
    );

    return { success: true, student };
  }

  async function handleValidate(
    saveInput: SaveValidatedEvidenceInput,
    reviewedPhoto?: PhotoDraft
  ): Promise<SaveValidatedEvidenceResult> {
    const formData = new FormData();
    formData.set("evidence", JSON.stringify(saveInput));
    if (reviewedPhoto) formData.set("photo", reviewedPhoto.blob);
    return saveValidatedEvidence(formData);
  }

  async function handleSaveCompleted(
    id: string,
    result: SaveValidatedEvidenceSuccess,
    { id: studentId, displayName: studentName }: CaptureRosterStudent
  ): Promise<void> {
    markDraftRemovalIntent(true);
    await drafts.removeDraft(id);
    setToast({
      kind: "saved",
      studentId,
      message: result.isFirstWorkspaceEvidence
        ? `First observation saved to ${studentName}'s trace.`
        : `Saved to ${studentName}'s trace.`,
    });
    router.refresh();
    savedEvidence.refreshAfterMutation();
  }

  function handleEditCapture(
    item: DraftFeedItem,
    rawNote: string
  ): CaptureEditResult {
    const trimmed = rawNote.trim();
    if (!trimmed) {
      return {
        success: false,
        error: "Enter an original capture before saving this edit.",
      };
    }

    const nextDraft = buildNoteDraft(trimmed);
    const resolution = resolveCaptureStudents(
      nextDraft.parsed.mentions,
      activeRosterStudents
    );

    if (
      resolution.status !== "resolved_one_student" &&
      resolution.status !== "unresolved_student"
    ) {
      return {
        success: false,
        error: studentResolutionErrorMessage(resolution),
      };
    }

    drafts.editDraft(item, nextDraft);
    return { success: true };
  }

  function handleDeleteCapture(id: string) {
    markDraftRemovalIntent(true);
    void drafts.removeDraft(id);
    setToast((current) =>
      current?.kind === "draft" && current.draftId === id ? null : current
    );
  }

  function renderCaptureCard(
    item: DraftFeedItem,
    reviewIdentity: DraftReviewQueueItem
  ) {
    return (
      <EvidenceCaptureCard
        draft={item.draft}
        capturedAt={item.timestampMs}
        workspaceCreatedAt={workspaceCreatedAt}
        rosterStudents={activeRosterStudents}
        classGroups={classGroups}
        onValidate={handleValidate}
        onSaved={(result, student) => handleSaveCompleted(item.id, result, student)}
        onCreateStudent={handleCreateStudent}
        photo={item.photo}
        photoMissing={item.photoMissing}
        photoRecoveryWarning={item.photoRecoveryWarning}
        onPhotoChange={(photo) => drafts.changePhoto(item, photo)}
        onPhotoRemove={() => drafts.changePhoto(item)}
        onEdit={(rawNote) => handleEditCapture(item, rawNote)}
        onReviewProjectionChange={(projection) =>
          drafts.setReview(item.id, projection)
        }
        onDelete={() => handleDeleteCapture(item.id)}
        reviewIdentity={reviewIdentity}
      />
    );
  }

  const notification = toast ? (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-2 px-4 py-2 ${
        isDraftQueueOpen && activeDraftItems.length
          ? "border-b border-line bg-well"
          : "fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md rounded-xl border border-line-2 bg-plate shadow-lift"
      }`}
    >
      <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-fg-2" />
      <p className="min-w-0 flex-1 text-sm font-medium text-fg [overflow-wrap:anywhere]">
        {toast.message}
      </p>
      {toast.kind === "draft" ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setActiveDraftId(toast.draftId);
            setIsDraftQueueOpen(true);
            setToast(null);
          }}
        >
          Review
        </Button>
      ) : (
        <Button asChild size="sm" variant="ghost">
          <Link
            href={routes.student(toast.studentId)}
            onClick={() => setToast(null)}
          >
            Open trace
          </Link>
        </Button>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => setToast(null)}
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-fg-3 outline-none transition-colors hover:bg-well hover:text-fg focus-visible:ring-2 focus-visible:ring-fg"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  ) : null;

  return (
    <div className="evidence-journal mx-auto grid w-full max-w-[44rem] items-start gap-9 px-4 py-5 sm:px-6 sm:py-8 lg:max-w-[1240px] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-12 lg:px-8 lg:py-10 xl:gap-16">
      <EvidenceFeedHeader />

      <section aria-label="Capture desk" className="min-w-0 lg:sticky lg:top-[calc(4rem+1px+1.5rem)]">
        <QuickCaptureCard
          rosterStudents={activeRosterStudents}
          focusRequestKey={composerFocusRequestKey}
          initialStudent={initialCaptureStudent}
          initialStudentError={initialCaptureStudentError}
          tagSuggestions={tagSuggestions}
          disabled={!sessionDraftsReady}
          onDraft={handleDraft}
        />

        <DraftReviewQueue
          items={queueItems}
          open={isDraftQueueOpen}
          onOpenChange={setIsDraftQueueOpen}
          notification={
            isDraftQueueOpen && toast?.kind === "saved" ? notification : null
          }
          activeDraftId={activeDraftId}
          onActiveDraftChange={setActiveDraftId}
          suppressFocusRecovery={suppressQueueFocusRecovery}
          renderReview={(id, identity) => {
            // Keep visited editors mounted so corrections survive switching drafts.
            if (id !== activeDraftId && !reviewProjections.has(id))
              return null;
            const item = activeDraftItems.find((draft) => draft.id === id);
            return item ? renderCaptureCard(item, identity) : null;
          }}
        />
      </section>

      <SavedEvidenceSection
        sectionRef={resultsSectionRef}
        evidence={savedEvidence}
        evidenceTimeZone={evidenceTimeZone}
        useRelativeDays={sessionDraftsReady}
        onBackToCapture={() =>
          setComposerFocusRequestKey((current) => current + 1)
        }
      />

      {(!isDraftQueueOpen || !activeDraftItems.length) && notification}
    </div>
  );
}
