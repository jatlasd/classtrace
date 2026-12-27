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

/** What only this device has, or empty when signing out loses nothing. */
function describeLoss(): string {
  const { drafts, photos } = getOpenDraftStore()?.atRisk ?? {
    drafts: 0,
    photos: 0,
  };
  const losses = [
    drafts > 0 && `${countOf(drafts, "draft")} with unsaved changes`,
    photos > 0 && countOf(photos, "draft photo"),
  ].filter(Boolean);
  if (losses.length === 0) return "";
  return `Only this device has ${losses.join(" and ")}. Signing out deletes ${
    drafts + photos === 1 ? "it" : "them"
  }. Drafts already saved to your account stay for you to finish.`;
}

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
  const [hasFailed, setHasFailed] = useState(false);
  const [loss, setLoss] = useState("");

  async function leave(): Promise<void> {
    setLoss("");
    setIsSigningOut(true);
    try {
      await clearLocalStudentWork();
      await signOut({ redirectUrl: routes.root });
    } catch {
      setHasFailed(true);
      setIsSigningOut(false);
      void getOpenDraftStore()?.start();
    }
  }

  async function requestSignOut(): Promise<void> {
    if (isSigningOut) return;
    setHasFailed(false);
    setIsSigningOut(true);
    await getOpenDraftStore()?.flush(FINAL_SAVE_TIMEOUT_MS);
    const found = describeLoss();
    if (!found) return leave();
    setLoss(found);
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
  } else if (hasFailed) {
    notice = (
      <p role="alert" className="text-sm text-danger">
        Couldn’t sign out. Check your connection and try again.
      </p>
    );
  }

  return {
    isSigningOut,
    requestSignOut: () => void requestSignOut(),
    notice,
  };
}
