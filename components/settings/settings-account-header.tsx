"use client";

import { LogOut } from "lucide-react";
import { useSignOut } from "@/components/auth/use-sign-out";
import { Button } from "@/components/ui/button";

/** The page title, who is signed in, and the way out. */
export function SettingsAccountHeader({
  name,
  email,
}: {
  name: string;
  email: string;
}) {
  const { isSigningOut, requestSignOut, notice } = useSignOut();

  return (
    <header>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h1 className="font-editorial text-[36px] leading-tight sm:text-[46px]">
          Settings
        </h1>
        <div className="flex min-w-0 items-center justify-between gap-5 max-sm:w-full">
          <p className="min-w-0 text-sm leading-snug [overflow-wrap:anywhere] sm:text-right">
            <span className="sr-only">Signed in as </span>
            {name ? (
              <span className="block text-[15px] font-semibold">{name}</span>
            ) : null}{" "}
            <span className="block text-fg-2">{email}</span>
          </p>
          <Button
            type="button"
            variant="outline"
            className="shrink-0 rounded-full"
            disabled={isSigningOut}
            onClick={requestSignOut}
          >
            <LogOut aria-hidden />
            {isSigningOut ? "Signing out…" : "Sign out"}
          </Button>
        </div>
      </div>
      {notice ? <div className="mt-4 sm:ml-auto sm:max-w-md">{notice}</div> : null}
    </header>
  );
}
