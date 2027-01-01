"use client";

import { useState } from "react";
import { usePageDrafts } from "@/components/dashboard/use-page-drafts";
import { ConnectBrowser } from "@/components/drafts/connect-browser";
import { Button } from "@/components/ui/button";
import { formatDraftCode } from "@/lib/drafts/draft-code";
import { getPageDraftStore } from "@/lib/drafts/page-draft-store";

const HIDDEN_CODE = "••••-••••-••••-••••";

/** Shows the code a teacher types once in each other browser they use. */
export function DraftCodeSettings({ workspaceId }: { workspaceId: string }) {
  const { connection, lockedDrafts, status } = usePageDrafts(workspaceId);
  const [isShown, setIsShown] = useState(false);

  if (connection === "needed") {
    return (
      <ConnectBrowser workspaceId={workspaceId} lockedDrafts={lockedDrafts} />
    );
  }

  if (connection === "unset") {
    return (
      <p role="status" className="text-[15px] leading-relaxed">
        You don’t have one yet. ClassTrace makes it when you keep your first
        draft, and it opens your drafts on any other computer or phone you use.
      </p>
    );
  }

  const isConnected = connection === "connected";
  const code = isConnected && isShown ? getPageDraftStore(workspaceId).code : null;
  return (
    <>
      <p className="text-[15px] leading-relaxed">
        To open your drafts on another computer or phone, sign in there and type
        this code once.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl bg-live-soft p-4 sm:px-6 sm:py-5">
        {isConnected ? (
          <>
            {code ? (
              <output
                aria-label="Your draft code"
                className="whitespace-nowrap font-mono text-[22px] font-semibold tracking-wider sm:text-[26px]"
              >
                {formatDraftCode(code)}
              </output>
            ) : (
              <span
                aria-hidden
                className="whitespace-nowrap font-mono text-[22px] font-semibold tracking-wider text-fg-2 sm:text-[26px]"
              >
                {HIDDEN_CODE}
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              className="rounded-full bg-plate max-sm:w-full"
              aria-expanded={Boolean(code)}
              onClick={() => {
                setIsShown(!isShown);
                if (!isShown) getPageDraftStore(workspaceId).markCodeShown();
              }}
            >
              {code ? "Hide draft code" : "Show draft code"}
            </Button>
          </>
        ) : (
          <p role="status" className="flex min-h-11 items-center text-[15px] font-medium">
            {status === "unavailable"
              ? "Your draft code can’t be checked right now."
              : "Checking for your draft code…"}
          </p>
        )}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-fg-2">
        ClassTrace can’t see or recover this code, and never asks for it.
        Signing out or clearing this browser’s data removes it from here, so
        write it down if this is the only device you use.
      </p>
    </>
  );
}
