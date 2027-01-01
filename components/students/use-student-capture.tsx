"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  approveCapture,
  type ApprovedCapture,
} from "@/components/dashboard/approve-evidence";
import {
  QuickCaptureCard,
  type Capture,
} from "@/components/dashboard/quick-capture-card";
import { usePageDrafts } from "@/components/dashboard/use-page-drafts";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";
import { getPageDraftStore } from "@/lib/drafts/page-draft-store";
import { routes } from "@/lib/routes";
import type { CaptureRosterStudent } from "@/lib/students/resolve-capture-students";
import type { StudentCaptureSettings } from "@/lib/students/student-capture-settings";

const TOAST_MS = 6_000;

type CaptureToast = {
  kind: "draft" | "unsaved" | "saving" | "saved";
  message: string;
  /** Offers to review this draft. */
  draftId?: string;
};

const TAB_STOPS =
  "button:not([disabled]), textarea:not([disabled]), input:not([disabled])";

/**
 * Captures one student's observation without leaving their page. The dialog
 * stays mounted while closed, so opening it can focus the note in the same tap,
 * which a phone needs to show its keyboard. Render `captureDialog` once.
 */
export function useStudentCapture({
  workspaceId,
  student,
  isReady,
  tagSuggestions,
  isPageBusy,
  onSaved,
}: StudentCaptureSettings & {
  workspaceId: string;
  student: CaptureRosterStudent;
  /** The page is loading or has filters to apply, so it cannot reload yet. */
  isPageBusy: boolean;
  /** Evidence was saved from here, so what the page shows is out of date. */
  onSaved: () => void;
}): {
  openCapture: (event: MouseEvent<HTMLButtonElement>) => void;
  captureDialog: ReactNode;
} {
  const router = useRouter();
  const { closed } = usePageDrafts(workspaceId);
  const [isOpen, setIsOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const [toast, setToast] = useState<CaptureToast | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const reportedCountRef = useRef(0);
  const openerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    if (!toast || toast.kind === "saving") return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const reportSaved = useEffectEvent(onSaved);
  useEffect(() => {
    if (isPageBusy || reportedCountRef.current === savedCount) return;
    reportedCountRef.current = savedCount;
    reportSaved();
  }, [isPageBusy, savedCount]);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent): void {
      // A suggestion list or an expanded photo answers Escape and Tab first.
      if (event.defaultPrevented) return;
      const dialog = dialogRef.current;
      const active = document.activeElement;
      const modal = active?.closest('[role="dialog"]');
      if (!dialog || (modal && modal !== dialog)) return;

      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab") return;

      const stops = [...dialog.querySelectorAll<HTMLElement>(TAB_STOPS)].filter(
        (element) => element.tabIndex >= 0
      );
      const first = stops[0];
      const last = stops[stops.length - 1];
      const leavesDialog =
        !dialog.contains(active) || active === (event.shiftKey ? first : last);
      if (!leavesDialog) return;
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      openerRef.current?.focus();
    };
  }, [close, isOpen]);

  function openCapture(event: MouseEvent<HTMLButtonElement>): void {
    if (!isReady) {
      // Students explains which students still need a class.
      router.push(routes.roster);
      return;
    }
    openerRef.current = event.currentTarget;
    setToast((current) => (current?.kind === "saving" ? current : null));
    setIsOpen(true);
    setOpenCount((count) => count + 1);
  }

  function handleCapture([{ rawNote, photo }]: Capture[]): void {
    const draftId = getPageDraftStore(workspaceId).capture({
      rawNote,
      rosterStudentId: student.id,
      photo,
    });
    setToast({
      kind: "draft",
      draftId,
      message: `Draft saved for ${student.displayName}.`,
    });
    close();
  }

  async function handleApprove(capture: ApprovedCapture): Promise<void> {
    const { id, result } = approveCapture(workspaceId, capture);
    setToast({
      kind: "saving",
      message: `Saving to ${student.displayName}’s trace…`,
    });
    close();
    const saved = await result;
    if (saved.success) {
      setToast({
        kind: "saved",
        message: `Saved to ${student.displayName}’s trace.`,
      });
      setSavedCount((count) => count + 1);
      return;
    }
    setToast({
      kind: "unsaved",
      draftId: id,
      message: `${student.displayName}’s observation wasn’t saved. Open its draft to see why.`,
    });
  }

  const draftToReview = toast?.draftId;
  const captureDialog = isReady ? (
    <>
      {/* It opens at the top, so a phone keyboard never covers Capture. */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Capture for ${student.displayName}`}
        hidden={!isOpen}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-night/50 px-2 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-4 sm:px-6 sm:pt-[12vh] print:hidden"
      >
        <div className="relative mx-auto max-w-[40rem]">
          <QuickCaptureCard
            workspaceId={workspaceId}
            student={student}
            rosterStudents={[student]}
            tagSuggestions={tagSuggestions}
            focusRequestKey={openCount}
            disabled={closed}
            onCapture={handleCapture}
            onApprove={(capture) => void handleApprove(capture)}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close capture"
            onClick={close}
            className="absolute top-2 right-2 rounded-full text-night-fg hover:bg-white/15 hover:text-night-fg focus-visible:ring-night-fg focus-visible:ring-offset-fg sm:top-4 sm:right-4"
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </div>
      {toast ? (
        <Toast
          message={toast.message}
          isConfirmation={toast.kind === "draft" || toast.kind === "saved"}
          onDismiss={() => setToast(null)}
          action={
            draftToReview ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => router.push(routes.reviewDraft(draftToReview))}
              >
                Review
              </Button>
            ) : null
          }
        />
      ) : null}
    </>
  ) : null;

  return { openCapture, captureDialog };
}
