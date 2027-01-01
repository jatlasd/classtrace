"use client";

import { useRouter } from "next/navigation";
import { Archive, Pencil } from "lucide-react";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { archiveClassGroup, renameClassGroup } from "@/actions/classes";
import { RosterFormMessage } from "@/components/roster/roster-form-message";
import { Button } from "@/components/ui/button";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import { routes } from "@/lib/routes";

/** The class name, which can be changed where it stands. */
export function ClassHeading({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const archiveRef = useRef<HTMLButtonElement>(null);
  const renameRef = useRef<HTMLButtonElement>(null);
  const [action, setAction] = useState<"rename" | "archive" | null>(null);
  const [newName, setNewName] = useState(name);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const errorId = `class-heading-error-${id}`;

  function open(next: "rename" | "archive"): void {
    setNewName(name);
    setError("");
    setAction(next);
  }

  function close(): void {
    const trigger = action === "rename" ? renameRef : archiveRef;
    setAction(null);
    setError("");
    window.setTimeout(() => trigger.current?.focus(), 0);
  }

  function handleRename(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError("");
    startTransition(async () => {
      const result = await renameClassGroup({ classGroupId: id, name: newName });
      if (!result.success) {
        setError(result.error);
        return;
      }
      close();
      router.refresh();
    });
  }

  function handleArchive(): void {
    setError("");
    startTransition(async () => {
      const result = await archiveClassGroup({ classGroupId: id });
      if (!result.success) {
        setAction(null);
        setError(result.error);
        return;
      }
      router.push(routes.roster);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      {action === "rename" ? (
        <form
          onSubmit={handleRename}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <label className="label min-w-0 flex-1 basis-64 text-fg-2 sm:max-w-md">
            Class name
            <input
              autoFocus
              value={newName}
              onChange={(event) => {
                setNewName(event.target.value);
                setError("");
              }}
              autoComplete="off"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
              disabled={isPending}
              className="field mt-1"
            />
          </label>
          <Button
            type="submit"
            variant="solid"
            className="rounded-full"
            disabled={isPending}
          >
            {isPending ? "Saving…" : "Save name"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="rounded-full"
            onClick={close}
            disabled={isPending}
          >
            Cancel
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h1 className="min-w-0 font-editorial text-[36px] leading-tight [overflow-wrap:anywhere] sm:text-[46px]">
            {name}
          </h1>
          <div className="-ml-3 flex gap-1 sm:ml-0">
            <Button
              ref={renameRef}
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 rounded-full lg:min-h-9"
              disabled={isPending}
              onClick={() => open("rename")}
            >
              <Pencil aria-hidden />
              Rename
            </Button>
            <Button
              ref={archiveRef}
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 rounded-full lg:min-h-9"
              disabled={isPending}
              aria-expanded={action === "archive"}
              onClick={() => open("archive")}
            >
              <Archive aria-hidden />
              Archive class
            </Button>
          </div>
        </div>
      )}

      {action === "archive" ? (
        <ConfirmationPanel
          ariaLabel="Archive class?"
          description={`Archive ${name}? Move any active students to another class first. You can restore an empty class from the archive.`}
          confirmLabel="Archive class"
          confirmAriaLabel="Confirm archive class"
          pendingLabel="Archiving…"
          className="[overflow-wrap:anywhere]"
          disabled={isPending}
          onConfirm={handleArchive}
          onCancel={close}
        />
      ) : null}
      <RosterFormMessage id={errorId} message={error} />
    </div>
  );
}
