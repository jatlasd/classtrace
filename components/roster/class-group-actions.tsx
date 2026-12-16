"use client";

import { useRouter } from "next/navigation";
import { Archive, Pencil } from "lucide-react";
import { type FormEvent, useRef, useState, useTransition } from "react";
import { archiveClassGroup, renameClassGroup } from "@/actions/classes";
import { ROSTER_INPUT_CLASS_NAME } from "@/components/roster/form-styles";
import { RosterFormMessage } from "@/components/roster/roster-form-message";
import { ConfirmationPanel } from "@/components/ui/confirmation-panel";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

type ClassGroupActionsProps = {
  classGroupId: string;
  className: string;
};

export function ClassGroupActions({
  classGroupId,
  className,
}: ClassGroupActionsProps) {
  const archiveRef = useRef<HTMLButtonElement>(null);
  const renameRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirmingArchive, setIsConfirmingArchive] = useState(false);
  const [name, setName] = useState(className);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleRename(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError("");

    startTransition(async () => {
      const result = await renameClassGroup({ classGroupId, name });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setIsEditing(false);
      router.refresh();
    });
  }

  function handleArchive(): void {
    setError("");

    startTransition(async () => {
      const result = await archiveClassGroup({ classGroupId });

      if (!result.success) {
        setError(result.error);
        setIsConfirmingArchive(false);
        return;
      }

      router.push(routes.roster);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="rounded-full"
          disabled={isPending}
          ref={renameRef}
          aria-expanded={isEditing}
          onClick={() => {
            setName(className);
            setIsEditing((current) => !current);
            setIsConfirmingArchive(false);
            setError("");
          }}
        >
          <Pencil className="size-3.5" />
          Rename class
        </Button>
        <Button
          type="button"
          variant="outline"
          className="rounded-full"
          disabled={isPending}
          ref={archiveRef}
          aria-expanded={isConfirmingArchive}
          onClick={() => {
            setIsConfirmingArchive((current) => !current);
            setIsEditing(false);
            setError("");
          }}
        >
          <Archive className="size-3.5" />
          Archive class
        </Button>
      </div>

      {isEditing ? (
        <form className="space-y-2 border-t border-line pt-3" onSubmit={handleRename}>
          <label htmlFor="rename-class" className="label block text-fg-2">
            Class name
          </label>
          <input
            autoFocus
            id="rename-class"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setError("");
            }}
            className={ROSTER_INPUT_CLASS_NAME}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `class-action-error-${classGroupId}` : undefined}
            disabled={isPending}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" variant="outline" disabled={isPending}>
              {isPending ? "Saving…" : "Save name"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                renameRef.current?.focus();
                setName(className);
                setIsEditing(false);
                setError("");
              }}
              disabled={isPending}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {isConfirmingArchive ? (
        <ConfirmationPanel
          ariaLabel="Archive class?"
          description={`Archive ${className}? Move any active students to another class first. You can restore an empty class from the archive.`}
          confirmLabel="Archive class"
          confirmAriaLabel="Confirm archive class"
          pendingLabel="Archiving…"
          className="[overflow-wrap:anywhere]"
          disabled={isPending}
          onConfirm={handleArchive}
          onCancel={() => {
            setIsConfirmingArchive(false);
            archiveRef.current?.focus();
          }}
        />
      ) : null}

      <RosterFormMessage
        id={`class-action-error-${classGroupId}`}
        message={error}
        className="min-h-4 text-xs leading-relaxed"
      />
    </div>
  );
}
