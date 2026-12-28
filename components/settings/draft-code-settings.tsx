"use client";

import { useState } from "react";
import { usePageDrafts } from "@/components/dashboard/use-page-drafts";
import { ConnectBrowser } from "@/components/drafts/connect-browser";
import { Button } from "@/components/ui/button";
import { getPageDraftStore } from "@/lib/drafts/page-draft-store";
import { formatDraftCode } from "@/lib/drafts/draft-code";

/** Shows the code a teacher types once in each other browser they use. */
export function DraftCodeSettings({ workspaceId }: { workspaceId: string }) {
  const { connection, lockedDrafts, status } = usePageDrafts(workspaceId);
  const [isShown, setIsShown] = useState(false);

  if (connection === "needed") {
    return (
      <div className="mt-3">
        <ConnectBrowser workspaceId={workspaceId} lockedDrafts={lockedDrafts} />
      </div>
    );
  }

  const code = isShown ? getPageDraftStore(workspaceId).code : null;
  return (
    <>
      <p className="my-3 text-sm leading-relaxed text-fg-2">
        Drafts are encrypted on your device before they sync. To review them on
        another device, sign in there and enter this code once. Signing out
        or clearing browser data removes the code here. Keep a private copy
        if this is your only connected browser.
      </p>
      {connection === "connected" ? (
        <>
          {code ? (
            <>
              <p className="label text-fg-2">Your draft code</p>
              <output className="mt-1 block rounded-md bg-well px-3 py-2 font-mono text-lg font-semibold tracking-wider text-fg">
                {formatDraftCode(code)}
              </output>
              <p className="my-3 text-sm leading-relaxed text-fg-2">
                Type it yourself rather than sending it. ClassTrace never asks
                for this code by email or message, and can’t recover it.
              </p>
            </>
          ) : null}
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            aria-expanded={Boolean(code)}
            onClick={() => {
              setIsShown(!isShown);
              if (!isShown) getPageDraftStore(workspaceId).acknowledgeCode();
            }}
          >
            {code ? "Hide draft code" : "Show draft code"}
          </Button>
        </>
      ) : (
        <p role="status" className="text-sm font-medium text-fg">
          {connection === "unset"
            ? "ClassTrace makes your code when you capture your first draft."
            : status === "unavailable"
              ? "Your draft code can’t be checked right now."
              : "Checking for your draft code…"}
        </p>
      )}
    </>
  );
}
