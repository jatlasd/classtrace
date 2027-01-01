"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CheckCircle2, X } from "lucide-react";
import { createRosterStudent } from "@/actions/roster";
import {
  approveCapture,
  submitEvidence,
  type ApprovedCapture,
} from "@/components/dashboard/approve-evidence";
import {
  DraftReviewQueue,
  type DraftReviewQueueItem,
} from "@/components/dashboard/draft-review-queue";
import { EvidenceCaptureCard } from "@/components/dashboard/evidence-capture-card";
import type {
  CreateStudentFromReviewInput,
  CreateStudentFromReviewResult,
  StudentResolutionClassOption,
} from "@/components/dashboard/student-resolution-field";
import { EvidenceFeedHeader } from "@/components/dashboard/evidence-feed-header";
import {
  QuickCaptureCard,
  type Capture,
} from "@/components/dashboard/quick-capture-card";
import { SavedEvidenceSection } from "@/components/dashboard/saved-evidence-section";
import { usePageDrafts } from "@/components/dashboard/use-page-drafts";
import { ConnectBrowser } from "@/components/drafts/connect-browser";
import { useSavedEvidence } from "@/components/dashboard/use-saved-evidence";
import { FirstNotes } from "@/components/onboarding/first-notes";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { localDateKey } from "@/lib/drafts/draft-content";
import { describeDraft } from "@/lib/drafts/draft-review";
import type { DraftEvent, OpenDraft } from "@/lib/drafts/draft-store";
import {
  formatCaptureTime,
  formatExpiry,
  isExpiringSoon,
} from "@/lib/drafts/format-draft-time";
import { getPageDraftStore } from "@/lib/drafts/page-draft-store";
import type { EvidenceFeedPage } from "@/lib/evidence/evidence-feed-records";
import type {
  ReviewedEvidenceInput,
  SaveValidatedEvidenceResult,
  SaveValidatedEvidenceSuccess,
} from "@/lib/evidence/save-validated-evidence";
import { routes } from "@/lib/routes";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";

type EvidenceFeedProps = {
  workspaceId: string;
  workspaceCreatedAt: string;
  rosterStudents: CaptureRosterStudent[];
  classGroups: StudentResolutionClassOption[];
  initialFeed: EvidenceFeedPage;
  tagSuggestions: string[];
  /** A draft captured on another page that the teacher asked to review. */
  requestedDraftId?: string;
};

type FeedToast =
  | { kind: "draft"; draftId: string; message: string }
  /** Approved without a draft, but it was not saved and is a draft now. */
  | { kind: "unsaved"; draftId: string; message: string }
  /** Stays until there is a result. */
  | { kind: "saving"; message: string }
  | { kind: "saved"; studentId: string; message: string }
  | { kind: "notice"; message: string };

const ENDED_ELSEWHERE = {
  approved: "That draft was approved on another device.",
  discarded: "That draft was deleted on another device.",
  expired: "That draft reached seven days and was deleted.",
} as const;

const subscribeToNothing = () => () => undefined;

/** False on the server and until the browser has taken over the page. */
function useIsInteractive(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
}

export function EvidenceFeed({
  workspaceId,
  workspaceCreatedAt,
  rosterStudents,
  classGroups,
  initialFeed,
  tagSuggestions,
  requestedDraftId,
}: EvidenceFeedProps) {
  const router = useRouter();
  const resultsSectionRef = useRef<HTMLElement>(null);
  const savedEvidence = useSavedEvidence(initialFeed, resultsSectionRef);
  const [locallyCreatedRosterStudents, setLocallyCreatedRosterStudents] =
    useState<CaptureRosterStudent[]>([]);
  const [composerFocusRequestKey, setComposerFocusRequestKey] = useState(0);
  const [isDraftQueueOpen, setIsDraftQueueOpen] = useState(
    Boolean(requestedDraftId)
  );
  const [activeDraftId, setActiveDraftId] = useState<string | null>(
    requestedDraftId ?? null
  );
  const [suppressQueueFocusRecovery, setSuppressQueueFocusRecovery] =
    useState(false);
  const previousDraftCountRef = useRef(0);
  const draftRemovalShouldRecoverFocusRef = useRef(false);
  /** Approvals started here, whose results `handleSaveCompleted` reports. */
  const approvingDraftIdsRef = useRef(new Set<string>());
  /** Captures approved here without a draft, which `handleApproveCapture` reports. */
  const savingCaptureIdsRef = useRef(new Set<string>());
  const requestedStudentIdsRef = useRef(new Set<string>());
  const [toast, setToast] = useState<FeedToast | null>(null);
  const [visitedDraftIds, setVisitedDraftIds] = useState<Set<string>>(
    () => new Set()
  );
  const [changingStudentIds, setChangingStudentIds] = useState<Set<string>>(
    () => new Set()
  );
  const {
    status, closed, showCodeReminder, recoveryIncomplete, connection,
    lockedDrafts, drafts, keepsUnsyncedWork,
  } = usePageDrafts(workspaceId);
  const isInteractive = useIsInteractive();
  // Deleting the only evidence later does not make a teacher new again.
  const [isFirstVisit] = useState(initialFeed.totalMatches === 0);
  // Set on arrival, so the names stay where a teacher last tapped them.
  const [recentStudentIds] = useState(() => [
    ...new Set(initialFeed.records.map(({ rosterStudentId }) => rosterStudentId)),
  ]);
  const earliestDate = localDateKey(new Date(workspaceCreatedAt).getTime());
  const evidenceTimeZone = isInteractive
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

  const handleDraftEvent = useEffectEvent((event: DraftEvent) => {
    if (event.type === "other_account") return;
    if (savingCaptureIdsRef.current.has(event.id)) return;
    if (event.type === "restored") {
      setToast({
        kind: "notice",
        message:
          "That draft has newer changes from another device, so it was kept.",
      });
      return;
    }

    const wasOpen = isDraftQueueOpen && activeDraftId === event.id;
    if (event.type === "split") {
      // The copy holds what the teacher was typing here, so review stays on it.
      if (wasOpen) openDraft(event.copyId);
      setToast({
        kind: "notice",
        message: "A draft changed on two devices. Both versions were kept.",
      });
      return;
    }
    if (event.type === "updated") {
      if (wasOpen) {
        setToast({ kind: "notice", message: "Updated from another device." });
      }
      return;
    }

    if (event.type === "left_behind") {
      if (event.reason === "approved") savedEvidence.refreshAfterMutation();
      return;
    }

    if (event.type === "approval_failed") {
      if (wasOpen) return;
      const student = reviews.get(event.id)?.student;
      setToast({
        kind: "notice",
        message: `${
          student ? `${student.displayName}’s observation` : "An observation"
        } wasn’t saved. Open its draft to see why.`,
      });
      return;
    }

    const { id, reason, here } = event;
    const isApprovedHere = approvingDraftIdsRef.current.has(id);
    if (isApprovedHere) {
      markDraftRemovalIntent(true);
    } else if (!here || reason === "approved") {
      markDraftRemovalIntent(
        Boolean(document.activeElement?.closest("[data-draft-review-queue]"))
      );
    }
    setToast((current) => {
      if (wasOpen && !here) {
        return { kind: "notice", message: ENDED_ELSEWHERE[reason] };
      }
      return current && "draftId" in current && current.draftId === id
        ? null
        : current;
    });

    if (reason !== "approved" || isApprovedHere) return;
    // Approved elsewhere, or here with an answer that arrived late.
    savedEvidence.refreshAfterMutation();
    if (here) setToast({ kind: "notice", message: "Evidence saved." });
  });

  useEffect(
    () => getPageDraftStore(workspaceId).onEvent(handleDraftEvent),
    [workspaceId]
  );

  useEffect(() => {
    const currentCount = drafts.length;
    if (previousDraftCountRef.current > 0 && currentCount === 0) {
      setIsDraftQueueOpen(false);
      setActiveDraftId(null);
      if (draftRemovalShouldRecoverFocusRef.current) {
        setComposerFocusRequestKey((current) => current + 1);
      }
    }

    previousDraftCountRef.current = currentCount;
    draftRemovalShouldRecoverFocusRef.current = false;
  }, [drafts.length]);

  // The request is spent, so a reload does not open the review again.
  useEffect(() => {
    if (requestedDraftId) window.history.replaceState(null, "", routes.feed);
  }, [requestedDraftId]);

  useEffect(() => {
    if (!toast || toast.kind === "saving") return;

    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const reviews = useMemo(
    () =>
      new Map(
        drafts.map((draft) => [
          draft.id,
          describeDraft(draft.content, {
            roster: activeRosterStudents,
            photo: draft.photoState,
            earliestDate,
            studentChanging: changingStudentIds.has(draft.id),
          }),
        ])
      ),
    [activeRosterStudents, changingStudentIds, drafts, earliestDate]
  );

  // A student added on another device is not in the roster this page loaded.
  useEffect(() => {
    const missing = drafts.flatMap(({ id, content }) =>
      reviews.get(id)?.draftStudent.status === "unavailable" &&
      content.rosterStudentId &&
      !requestedStudentIdsRef.current.has(content.rosterStudentId)
        ? [content.rosterStudentId]
        : []
    );
    if (missing.length === 0) return;
    for (const id of missing) requestedStudentIdsRef.current.add(id);
    router.refresh();
  }, [drafts, reviews, router]);

  function describeQueueItem(draft: OpenDraft): DraftReviewQueueItem {
    const { draftStudent, student, preview } = reviews.get(draft.id)!;
    const isWaiting = draft.sync === "waiting";
    const onlyHere = draft.isPhotoWaiting
      ? "Photo only on this device"
      : "Only on this device";
    let sync =
      draft.photoState === "elsewhere"
        ? "Photo still on another device"
        : "Synced";
    if (draft.endedAs) sync = "";
    else if (draft.edit) {
      sync = keepsUnsyncedWork
        ? "Unsaved changes, only on this device"
        : "Unsaved changes. Keep this page open";
    } else if (draft.sync === "saving") sync = "Saving…";
    else if (draft.syncError) sync = `${onlyHere}. ${draft.syncError}`;
    else if (isWaiting) {
      sync = keepsUnsyncedWork
        ? connection === "needed"
          ? `${onlyHere} until you connect it`
          : `${onlyHere} for now`
        : "Not saved yet. Keep this page open";
    }

    return {
      id: draft.id,
      studentLabel:
        student?.displayName ??
        (draftStudent.status === "unmatched"
          ? `@${draftStudent.mention}`
          : "Student needed"),
      note: preview.note,
      filing: preview.filing,
      timestamp: formatCaptureTime(draft.capturedAt),
      attention: draft.endedAs
        ? "Ended elsewhere"
        : draft.approvalError
          ? "Not saved"
          : draft.edit
            ? "Unsaved changes"
            : preview.attention,
      hasPhoto: draft.photoState !== "none",
      isWaiting,
      hasUnsavedChanges: draft.edit !== null,
      sync,
      expiry: formatExpiry(draft.expiresAt),
      isExpiringSoon: isExpiringSoon(draft.expiresAt),
      remoteChanges: draft.remoteChanges,
    };
  }

  function openDraft(id: string | null): void {
    setActiveDraftId(id);
    if (id) setVisitedDraftIds((current) => new Set(current).add(id));
  }

  function handleCapture(captures: Capture[]): void {
    const [draftId] = getPageDraftStore(workspaceId).captureAll(
      captures.map(({ rawNote, students, photo }) => ({
        rawNote,
        rosterStudentId:
          students.status === "resolved_one_student" ? students.student.id : null,
        photo,
      }))
    );
    const [{ students }] = captures;
    setIsDraftQueueOpen(false);
    openDraft(null);
    setToast({
      kind: "draft",
      draftId,
      message:
        captures.length > 1
          ? `${captures.length} drafts saved.`
          : students.status === "resolved_one_student"
            ? `Draft saved for ${students.student.displayName}.`
            : students.status === "unresolved_student"
              ? `Draft saved for @${students.unresolvedMentions[0]}.`
              : "Photo draft saved.",
    });
  }

  async function handleApproveCapture(capture: ApprovedCapture): Promise<void> {
    const { student } = capture;
    const { id, result } = approveCapture(workspaceId, capture);
    savingCaptureIdsRef.current.add(id);
    setToast({
      kind: "saving",
      message: `Saving to ${student.displayName}’s trace…`,
    });
    const saved = await result;
    savingCaptureIdsRef.current.delete(id);
    if (saved.success) {
      handleSaveCompleted(saved, student);
      return;
    }
    setToast({
      kind: "unsaved",
      draftId: id,
      message: `${student.displayName}’s observation wasn’t saved. Open its draft to see why.`,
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

  async function handleApprove(
    draft: OpenDraft,
    reviewed: ReviewedEvidenceInput
  ): Promise<SaveValidatedEvidenceResult> {
    approvingDraftIdsRef.current.add(draft.id);
    try {
      return await getPageDraftStore(
        workspaceId
      ).approve<SaveValidatedEvidenceResult>(
        draft.id,
        draft.content,
        (version) => submitEvidence(reviewed, version)
      );
    } finally {
      approvingDraftIdsRef.current.delete(draft.id);
    }
  }

  function handleSaveCompleted(
    result: SaveValidatedEvidenceSuccess,
    { id: studentId, displayName: studentName }: CaptureRosterStudent
  ): void {
    setToast({
      kind: "saved",
      studentId,
      message: result.isFirstWorkspaceEvidence
        ? `First observation saved to ${studentName}’s trace.`
        : `Saved to ${studentName}’s trace.`,
    });
    router.refresh();
    savedEvidence.refreshAfterMutation();
  }

  function setChangingStudent(id: string, isChanging: boolean): void {
    setChangingStudentIds((current) => {
      const next = new Set(current);
      if (isChanging) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function renderCaptureCard(draft: OpenDraft) {
    const { id } = draft;
    const store = getPageDraftStore(workspaceId);
    return (
      <EvidenceCaptureCard
        key={id}
        draft={draft}
        review={reviews.get(id)!}
        timestamp={formatCaptureTime(draft.capturedAt)}
        earliestDate={earliestDate}
        rosterStudents={activeRosterStudents}
        classGroups={classGroups}
        isChangingStudent={changingStudentIds.has(id)}
        isOneOfTwoVersions={
          draft.content.versionOf !== null ||
          drafts.some(({ content }) => content.versionOf === id)
        }
        onChange={(changes) => store.edit(id, changes)}
        onPhotoChange={(photo) => store.editPhoto(id, photo)}
        onCancelChanges={() => store.cancelEdit(id)}
        onSaveChanges={() => store.saveEdit(id)}
        onChangingStudentChange={(isChanging) =>
          setChangingStudent(id, isChanging)
        }
        onApprove={(reviewed) => handleApprove(draft, reviewed)}
        onSaved={handleSaveCompleted}
        onCreateStudent={handleCreateStudent}
        onKeepAsNew={() => {
          markDraftRemovalIntent(false);
          openDraft(store.keepAsNew(id));
        }}
        onDelete={() => {
          markDraftRemovalIntent(true);
          store.discard(id);
        }}
      />
    );
  }

  const isReviewing = isDraftQueueOpen && drafts.length > 0;
  const queueNotice =
    toast?.kind === "saved" ? (
      <p className="flex min-w-0 items-center gap-1.5 font-medium text-fg">
        <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
        <span className="truncate">{toast.message}</span>
        <Link
          href={routes.student(toast.studentId)}
          onClick={() => setToast(null)}
          className="focus-ring shrink-0 rounded-sm underline decoration-line-2 underline-offset-4 hover:decoration-fg"
        >
          Open trace
        </Link>
      </p>
    ) : toast?.kind === "notice" || toast?.kind === "unsaved" ? (
      <p className="font-medium text-fg">{toast.message}</p>
    ) : null;
  const notification = toast ? (
    <Toast
      message={toast.message}
      isConfirmation={toast.kind === "draft" || toast.kind === "saved"}
      onDismiss={() => setToast(null)}
      action={
        "draftId" in toast ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              openDraft(toast.draftId);
              setIsDraftQueueOpen(true);
              setToast(null);
            }}
          >
            Review
          </Button>
        ) : toast.kind === "saved" ? (
          <Button asChild size="sm" variant="ghost">
            <Link
              href={routes.student(toast.studentId)}
              onClick={() => setToast(null)}
            >
              Open trace
            </Link>
          </Button>
        ) : null
      }
    />
  ) : null;

  return (
    <div className="evidence-journal mx-auto grid w-full max-w-[44rem] items-start gap-9 px-4 py-5 sm:px-6 sm:py-8 lg:max-w-[1240px] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-12 lg:px-8 lg:py-10 xl:gap-16">
      <EvidenceFeedHeader />

      <section aria-label="Capture desk" className="min-w-0 lg:sticky lg:top-[calc(4rem+1px+1.5rem)]">
        <QuickCaptureCard
          workspaceId={workspaceId}
          rosterStudents={activeRosterStudents}
          recentStudentIds={recentStudentIds}
          focusRequestKey={composerFocusRequestKey}
          tagSuggestions={tagSuggestions}
          disabled={!isInteractive || closed}
          onCapture={handleCapture}
          onApprove={(capture) => void handleApproveCapture(capture)}
        />

        {recoveryIncomplete ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            Some local work may be missing. Keep this browser’s data and try
            opening your drafts again before signing out.
          </p>
        ) : null}

        {connection === "connected" && lockedDrafts > 0 ? (
          <p role="status" className="mt-4 rounded-lg bg-live-soft p-4 text-sm">
            This page can’t open {lockedDrafts === 1 ? "one" : lockedDrafts} of
            your drafts. Reload it to get the latest version of ClassTrace.
            Nothing was deleted.
          </p>
        ) : null}

        {connection === "needed" ? (
          <div className="mt-6">
            <ConnectBrowser
              workspaceId={workspaceId}
              lockedDrafts={lockedDrafts}
            />
          </div>
        ) : null}

        {connection === "needed" && drafts.length === 0 ? null : (
          <DraftReviewQueue
            items={drafts.map(describeQueueItem)}
            status={status}
            onRetryLoading={() => void getPageDraftStore(workspaceId).refresh()}
            open={isDraftQueueOpen}
            onOpenChange={setIsDraftQueueOpen}
            notification={queueNotice}
            activeDraftId={activeDraftId}
            onActiveDraftChange={openDraft}
            suppressFocusRecovery={suppressQueueFocusRecovery}
            renderReview={(id) => {
              // Visited editors stay mounted, so a field left open is still
              // open when the teacher comes back to it.
              if (id !== activeDraftId && !visitedDraftIds.has(id)) return null;
              const draft = drafts.find((candidate) => candidate.id === id);
              return draft ? renderCaptureCard(draft) : null;
            }}
          />
        )}

        {showCodeReminder && drafts.length > 0 ? (
          <aside
            aria-label="Protect your drafts"
            className="mt-3 flex items-start gap-1 px-1 text-[13px] leading-relaxed text-fg-2"
          >
            <p role="status" className="py-1">
              Only this browser can open these drafts. To open them anywhere
              else, or after signing out, you’ll need{" "}
              <Link
                href={routes.settings}
                className="focus-ring rounded-sm font-semibold text-fg underline decoration-line-2 underline-offset-4 hover:decoration-fg"
              >
                your draft code
              </Link>
              .
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Dismiss draft code reminder"
              onClick={() => getPageDraftStore(workspaceId).dismissCodeReminder()}
            >
              <X aria-hidden="true" />
            </Button>
          </aside>
        ) : null}
      </section>

      {isFirstVisit && savedEvidence.totalMatches === 0 ? (
        <FirstNotes
          workspaceId={workspaceId}
          rosterStudents={activeRosterStudents}
          draftCount={drafts.length}
        />
      ) : (
        <SavedEvidenceSection
          sectionRef={resultsSectionRef}
          evidence={savedEvidence}
          evidenceTimeZone={evidenceTimeZone}
          useRelativeDays={isInteractive}
        />
      )}

      {!isReviewing && notification}
    </div>
  );
}
