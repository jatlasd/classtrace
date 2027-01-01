"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { deleteEvidence } from "@/actions/evidence";
import { Button } from "@/components/ui/button";

/** Deletes one saved record, after saying that it cannot be undone. */
export function useEvidenceDeletion({
  evidenceId,
  hasPhoto,
  label,
  onDeleted,
}: {
  evidenceId: string;
  hasPhoto: boolean;
  /** Completes "Delete …" for someone who cannot see the record. */
  label: string;
  onDeleted?: (evidenceId: string) => void;
}): { deleteButton: ReactNode; deleteConfirmation: ReactNode } {
  const router = useRouter();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function confirmDelete(): void {
    setError("");
    startTransition(async () => {
      const result = await deleteEvidence({ evidenceId }).catch(() => ({
        success: false as const,
        error: "We could not reach ClassTrace. Nothing was deleted.",
      }));
      if (!result.success) {
        setError(result.error);
        setIsConfirming(false);
        return;
      }
      onDeleted?.(evidenceId);
      router.refresh();
    });
  }

  return {
    deleteButton: (
      <Button
        ref={buttonRef}
        type="button"
        variant="ghost"
        size="icon"
        className="text-fg-3 hover:text-danger [@media(hover:hover)]:opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100"
        disabled={isPending}
        onClick={() => {
          setIsConfirming(true);
          setError("");
        }}
        aria-label={`Delete ${label}`}
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </Button>
    ),
    deleteConfirmation: isConfirming ? (
      <div className="mt-4 space-y-3 rounded-lg bg-danger-soft px-4 py-3">
        <p className="text-sm font-medium leading-relaxed text-danger">
          Delete this observation{hasPhoto ? " and its photo" : ""} for good?
          This cannot be undone.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={confirmDelete}
            disabled={isPending}
            autoFocus
            aria-label={`Permanently delete ${label}`}
          >
            {isPending ? "Deleting…" : "Delete"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              buttonRef.current?.focus();
              setIsConfirming(false);
            }}
            disabled={isPending}
          >
            Keep it
          </Button>
        </div>
      </div>
    ) : error ? (
      <p className="mt-3 text-sm leading-relaxed text-danger" role="alert">
        {error}
      </p>
    ) : null,
  };
}
