"use client";

import { useClerk } from "@clerk/nextjs";
import { useState, type ReactNode } from "react";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import type { DraftStore } from "@/lib/drafts/draft-store";
import {
  clearLocalStudentWork,
  getOpenDraftStore,
} from "@/lib/drafts/page-draft-store";
import { routes } from "@/lib/routes";

const FINAL_SAVE_TIMEOUT_MS = 6_000;

function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

type Loss = {
  /** Something only this browser has would go, or that could not be ruled out. */
  isSerious: boolean;
  message: string;
};

/** Always finds something to say: other tabs can own work this page cannot see. */
function describeLoss(store: DraftStore | null): Loss {
  const { captures, drafts, photos, lockedOut } = store?.atRisk ?? {
    captures: 0,
    drafts: 0,
    photos: 0,
    lockedOut: 0,
  };
  const { connection, status, recoveryIncomplete, isCodeUnseen } =
    store?.getSnapshot() ?? {};
  const isUnchecked = status !== "ready" || Boolean(recoveryIncomplete);
  // Nobody has seen this code, so no other device can have it.
  const isOnlyCode = lockedOut > 0 && Boolean(isCodeUnseen);
  const savedDrafts =
    lockedOut === 1 ? "your saved draft" : `your ${lockedOut} saved drafts`;

  const warnings: string[] = [];
  const onlyHereCount = captures + drafts + photos;
  if (onlyHereCount > 0) {
    const onlyHere = [
      captures > 0 && countOf(captures, "unfinished capture"),
      drafts > 0 && `${countOf(drafts, "draft")} with unsaved changes`,
      photos > 0 && countOf(photos, "draft photo"),
    ].filter((part) => part !== false);
    const list = new Intl.ListFormat("en").format(onlyHere);
    warnings.push(
      `Only this device has ${list}. Signing out deletes ${
        onlyHereCount === 1 ? "it" : "them"
      }.`
    );
  }
  if (isUnchecked) {
    warnings.push(
      "ClassTrace couldn’t check all your drafts, so signing out may delete work that isn’t saved anywhere else."
    );
  }
  if (isOnlyCode) {
    warnings.push(
      `Keep a copy of your draft code first. Without it, ${savedDrafts} can’t be opened again. You can find it in Settings.`
    );
  } else if (lockedOut > 0) {
    warnings.push(
      `You’ll need your draft code to open ${savedDrafts} again. You can find it in Settings.`
    );
  } else if (connection === "connected") {
    // Only a connected browser has the code, so only it can forget or show it.
    warnings.push(
      "This browser will ask for your draft code next time. You can find it in Settings."
    );
  }
  warnings.push(
    "Signing out clears unsaved work from every ClassTrace tab in this browser."
  );
  return {
    isSerious: onlyHereCount > 0 || isUnchecked || isOnlyCode,
    message: warnings.join(" "),
  };
}

const FAILURES = {
  unreachable:
    "ClassTrace can’t be reached, so you are still signed in and nothing was removed. Check your connection and try again.",
  uncleared:
    "Couldn’t finish signing out, and this browser’s drafts may be only partly removed. Close other tabs, check your connection and try again.",
  cleared:
    "You are still signed in. This browser’s draft code and unsynced work were already removed. Check your connection and sign out again.",
} as const;

/**
 * Signing out clears this device, so waiting work is saved first and the
 * teacher always confirms. The warning is only as strong as what would be lost.
 * Show `notice` near the button.
 */
export function useSignOut(): {
  isSigningOut: boolean;
  requestSignOut: () => void;
  notice: ReactNode;
} {
  const { signOut } = useClerk();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [failure, setFailure] = useState<keyof typeof FAILURES | null>(null);
  const [loss, setLoss] = useState<Loss | null>(null);

  /** Saves what it can first. Null when signing out could not be finished. */
  async function findLoss(): Promise<Loss | null> {
    const store = getOpenDraftStore();
    // Clearing cannot be undone, so it waits until signing out can follow it.
    if (store && !(await store.isServerReachable())) {
      setFailure("unreachable");
      return null;
    }
    await store?.flush(FINAL_SAVE_TIMEOUT_MS);
    return describeLoss(store);
  }

  async function requestSignOut(): Promise<void> {
    if (isSigningOut) return;
    setFailure(null);
    setIsSigningOut(true);
    setLoss(await findLoss());
    setIsSigningOut(false);
  }

  async function leave(accepted: Loss): Promise<void> {
    setLoss(null);
    setIsSigningOut(true);
    const current = await findLoss();
    // The page stays usable during the question, so there can be more to lose.
    const isNews = current?.isSerious && current.message !== accepted.message;
    if (!current || isNews) {
      setLoss(current);
      setIsSigningOut(false);
      return;
    }
    let hasCleared = false;
    try {
      await clearLocalStudentWork();
      hasCleared = true;
      await signOut({ redirectUrl: routes.root });
    } catch {
      setFailure(hasCleared ? "cleared" : "uncleared");
      setIsSigningOut(false);
      void getOpenDraftStore()?.start();
    }
  }

  let notice: ReactNode = null;
  if (loss) {
    notice = (
      <ConfirmationPanel
        ariaLabel="Confirm sign out"
        description={loss.message}
        confirmLabel={loss.isSerious ? "Sign out anyway" : "Sign out now"}
        cancelLabel="Stay signed in"
        // It opens after a check, when the teacher may be typing again.
        initialFocus="cancel"
        tone={loss.isSerious ? "destructive" : "default"}
        className="text-left"
        onConfirm={() => void leave(loss)}
        onCancel={() => setLoss(null)}
      />
    );
  } else if (failure) {
    notice = (
      <p role="alert" className="text-sm text-danger">
        {FAILURES[failure]}
      </p>
    );
  }

  return {
    isSigningOut,
    requestSignOut: () => void requestSignOut(),
    notice,
  };
}
