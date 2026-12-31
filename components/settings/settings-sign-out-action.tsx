"use client";

import { LogOut } from "lucide-react";
import { useSignOut } from "@/components/auth/use-sign-out";
import { Button } from "@/components/ui/button";

export function SettingsSignOutAction() {
  const { isSigningOut, requestSignOut, notice } = useSignOut();

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="rounded-full"
        aria-label="Sign out of ClassTrace"
        disabled={isSigningOut}
        onClick={requestSignOut}
      >
        <LogOut aria-hidden />
        {isSigningOut ? "Signing out…" : "Sign out"}
      </Button>
      {notice ? <div className="mt-3">{notice}</div> : null}
    </>
  );
}
