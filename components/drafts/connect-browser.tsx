"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { ChevronDown, ChevronUp, MonitorSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import { formatDraftCodeEntry } from "@/lib/drafts/draft-code";
import { getPageDraftStore } from "@/lib/drafts/page-draft-store";

const UNREACHABLE = "ClassTrace could not be reached. Check your connection and try again.";

const NO_ROOM =
  "This browser can’t keep a draft code. Start over on another device.";
const DRAFTS_WAITING =
  "Another device has just synced, so nothing was changed. Enter the code from that device.";

const ERRORS = {
  incomplete: "A draft code has 16 letters and numbers. Check it and try again.",
  wrong: "That code doesn’t open your drafts. Check it against your other device.",
} as const;

function revealReset(panel: HTMLDivElement | null) {
  panel?.scrollIntoView?.({ block: "nearest" });
}

function countDrafts(count: number): string {
  return `${count} draft${count === 1 ? "" : "s"}`;
}

/**
 * Asks once for the code that opens the teacher's drafts in this browser. The
 * code is used here and never sent. The field has no name and is not a
 * password field, so no form post or password manager can pass it on.
 */
export function ConnectBrowser({
  workspaceId,
  lockedDrafts,
}: {
  workspaceId: string;
  lockedDrafts: number;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);

  function collapse() {
    setIsStartingOver(false);
    trigger.current?.focus();
  }
  const codeInput = useRef<HTMLInputElement>(null);
  const [entry, setEntry] = useState({ value: "", caret: 0 });
  const code = entry.value;
  // Adding a dash moves the caret to the end, so it goes back where it was.
  useLayoutEffect(() => {
    if (document.activeElement === codeInput.current) {
      codeInput.current?.setSelectionRange(entry.caret, entry.caret);
    }
  }, [entry]);
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [isStartingOver, setIsStartingOver] = useState(false);
  const errorId = `${id}-error`;
  const waiting =
    lockedDrafts === 0
      ? "Drafts from your other devices"
      : `${countDrafts(lockedDrafts)} from your other devices`;

  async function run(action: () => Promise<string>): Promise<void> {
    setError("");
    setIsBusy(true);
    try {
      setError(await action());
    } catch {
      setError(UNREACHABLE);
    } finally {
      setIsBusy(false);
    }
  }

  function handleCodeChange({ target }: ChangeEvent<HTMLInputElement>): void {
    const { value, selectionStart } = target;
    setEntry(
      formatDraftCodeEntry(
        value,
        selectionStart ?? value.length,
        value.length < code.length
      )
    );
  }

  function handleConnect(event: FormEvent): void {
    event.preventDefault();
    void run(async () => {
      const result = await getPageDraftStore(workspaceId).connect(code);
      return result === "connected" ? "" : ERRORS[result];
    });
  }

  function handleStartOver(deleteDrafts: boolean): void {
    void run(async () => {
      const result = await getPageDraftStore(workspaceId).startOver({
        deleteDrafts,
      });
      setIsStartingOver(false);
      if (result === "started") return "";
      return result === "no_room" ? NO_ROOM : DRAFTS_WAITING;
    });
  }

  return (
    <section
      aria-labelledby={`${id}-heading`}
      className="space-y-4 rounded-xl bg-live-soft p-4 sm:p-5"
    >
      <div>
        <h2
          id={`${id}-heading`}
          className="flex items-center gap-2 font-display text-xl font-semibold"
        >
          <MonitorSmartphone aria-hidden="true" className="size-5 shrink-0" />
          Connect this browser to your drafts
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-fg-2">
          {waiting} will open here after you enter your draft code. On a device
          you already use, open Settings and choose Show draft code. You only do
          this once in each browser.
        </p>
      </div>

      <form onSubmit={handleConnect} className="space-y-1.5">
        <label htmlFor={`${id}-code`} className="label block text-fg-2">
          Draft code
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            ref={codeInput}
            id={`${id}-code`}
            type="text"
            value={code}
            maxLength={40}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            data-1p-ignore
            data-bwignore
            data-lpignore="true"
            disabled={isBusy}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            onChange={handleCodeChange}
            className="field min-w-0 flex-1 basis-56 font-mono uppercase tracking-wider"
          />
          <Button type="submit" className="h-11" disabled={isBusy || !code.trim()}>
            {isBusy && !isStartingOver ? "Connecting…" : "Connect"}
          </Button>
        </div>
        {error ? (
          <p id={errorId} role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        ) : null}
      </form>

      {lockedDrafts === 0 ? (
        <div className="space-y-2">
          <p className="text-sm leading-relaxed text-fg-2">
            No code to enter? No drafts are waiting on your account, so making a
            new code deletes nothing. Any other browser you connected will then
            ask for the new one.
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 bg-plate"
            disabled={isBusy}
            onClick={() => handleStartOver(false)}
          >
            Make a new code
          </Button>
        </div>
      ) : (
        <>
          <Button
            ref={trigger}
            type="button"
            variant="outline"
            className="min-h-11 bg-plate"
            aria-expanded={isStartingOver}
            aria-controls={isStartingOver ? `${id}-reset` : undefined}
            disabled={isBusy}
            onClick={() => setIsStartingOver(!isStartingOver)}
          >
            No device has the code
            {isStartingOver ? (
              <ChevronUp aria-hidden />
            ) : (
              <ChevronDown aria-hidden />
            )}
          </Button>
          {isStartingOver ? (
            <div
              id={`${id}-reset`}
              className="scroll-mb-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
              ref={revealReset}
            >
              <ConfirmationPanel
                ariaLabel="Start over with a new draft code?"
                description={`Only a device you have connected can show your code. ClassTrace can’t recover it or open your drafts. Starting over permanently deletes the ${countDrafts(
                  lockedDrafts
                )} waiting on your account. Saved evidence is not affected.`}
                confirmLabel="Delete drafts and start over"
                pendingLabel="Starting over…"
                cancelLabel="Cancel and close"
                cancelVariant="outline"
                initialFocus="cancel"
                tone="destructive"
                disabled={isBusy}
                onConfirm={() => handleStartOver(true)}
                onCancel={collapse}
              />
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
