"use client";

import { useClerk } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { clearTemporaryEvidenceDrafts } from "@/lib/evidence/temporary-draft-cleanup";

export function SettingsSignOutAction() {
  const { signOut } = useClerk();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const [failed, setFailed] = useState(false);

  async function handleSignOut(): Promise<void> {
    if (isSigningOut) return;

    setFailed(false);
    setIsSigningOut(true);
    try {
      await clearTemporaryEvidenceDrafts();
      await signOut({ redirectUrl: routes.root });
    } catch {
      setFailed(true);
      setIsSigningOut(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="rounded-full"
        aria-label="Sign out of ClassTrace"
        disabled={isSigningOut}
        onClick={() => void handleSignOut()}
      >
        <LogOut aria-hidden />
        {isSigningOut ? "Signing out…" : "Sign out"}
      </Button>
      {failed ? (
        <p role="alert" className="mt-2 text-sm text-danger">Couldn’t sign out. Check your connection and try again.</p>
      ) : null}
    </>
  );
}
