"use client";

import { useClerk } from "@clerk/nextjs";
import { useState, type ReactNode } from "react";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import {
  clearLocalStudentWork,
  getOpenDraftStore,
} from "@/lib/drafts/page-draft-store";
import { routes } from "@/lib/routes";

const FINAL_SAVE_TIMEOUT_MS = 6_000;

function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/** Other tabs can own work this page cannot enumerate, even while offline. */
function describeLoss(): string {
  const store = getOpenDraftStore();
  const { drafts, photos, lockedOut } = store?.atRisk ?? {
    drafts: 0,
    photos: 0,
    lockedOut: 0,
  };
  // Only a connected browser has the code, so only it can lose or show it.
  const hasCode = store?.getSnapshot().connection === "connected";
  const onlyHere = [
    drafts > 0 && `${countOf(drafts, "draft")} with unsaved changes`,
    photos > 0 && countOf(photos, "draft photo"),
  ].filter(Boolean);
  const warnings = [
    `Signing out removes ${
      hasCode ? "the draft code and " : ""
    }unsynced work from every tab in this browser. Check other tabs first.`,
  ];
  if (onlyHere.length > 0) {
    warnings.push(
      `Only this device has ${onlyHere.join(" and ")}. Signing out deletes ${
        drafts + photos === 1 ? "it" : "them"
      }.`
    );
  }
  if (lockedOut > 0) {
    warnings.push(
      `Without another copy of your code, the ${countOf(lockedOut, "draft")} saved to your account can’t be opened again. Settings shows the code.`
    );
  } else if (hasCode) {
    warnings.push(
      "This browser will ask for your code next time. You can find it in Settings."
    );
  }
  return warnings.join(" ");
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
 * teacher decides about anything that cannot be. Show `notice` near the button.
 */
export function useSignOut(): {
  isSigningOut: boolean;
  requestSignOut: () => void;
  notice: ReactNode;
} {
  const { signOut } = useClerk();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [failure, setFailure] = useState<keyof typeof FAILURES | null>(null);
  const [loss, setLoss] = useState("");

  /** Clearing cannot be undone, so it waits until signing out can follow it. */
  async function canSignOut(): Promise<boolean> {
    const store = getOpenDraftStore();
    if (!store || (await store.isServerReachable())) return true;
    setFailure("unreachable");
    setIsSigningOut(false);
    return false;
  }

  async function leave(): Promise<void> {
    setLoss("");
    setIsSigningOut(true);
    if (!(await canSignOut())) return;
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

  async function requestSignOut(): Promise<void> {
    if (isSigningOut) return;
    setFailure(null);
    setIsSigningOut(true);
    if (!(await canSignOut())) return;
    await getOpenDraftStore()?.flush(FINAL_SAVE_TIMEOUT_MS);
    setLoss(describeLoss());
    setIsSigningOut(false);
  }

  let notice: ReactNode = null;
  if (loss) {
    notice = (
      <ConfirmationPanel
        ariaLabel="Confirm sign out"
        description={loss}
        confirmLabel="Sign out anyway"
        cancelLabel="Stay signed in"
        initialFocus="cancel"
        tone="destructive"
        className="text-left"
        onConfirm={() => void leave()}
        onCancel={() => setLoss("")}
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
