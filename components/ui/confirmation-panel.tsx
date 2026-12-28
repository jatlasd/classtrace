"use client";

import { useId, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ConfirmationPanelProps = {
  ariaLabel: string;
  description: ReactNode;
  confirmLabel: string;
  confirmAriaLabel?: string;
  cancelLabel?: string;
  cancelVariant?: "outline" | "ghost";
  initialFocus?: "confirm" | "cancel";
  disabled?: boolean;
  pendingLabel?: string;
  tone?: "default" | "destructive";
  className?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmationPanel({
  ariaLabel,
  description,
  confirmLabel,
  confirmAriaLabel,
  cancelLabel = "Cancel",
  cancelVariant = "ghost",
  initialFocus = "confirm",
  disabled = false,
  pendingLabel,
  tone = "default",
  className,
  onConfirm,
  onCancel,
}: ConfirmationPanelProps) {
  const descriptionId = useId();
  const isDestructive = tone === "destructive";

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Escape" || disabled) {
      return;
    }

    event.preventDefault();
    onCancel();
  }

  return (
    <div
      role="alertdialog"
      aria-label={ariaLabel}
      aria-describedby={descriptionId}
      aria-modal="false"
      className={cn(
        "space-y-3 rounded-md border-l-2 px-4 py-3",
        isDestructive ? "border-danger bg-danger-soft" : "border-line-2 bg-well",
        className
      )}
      onKeyDown={handleKeyDown}
    >
      <p
        id={descriptionId}
        className={cn(
          "text-sm font-medium leading-relaxed",
          isDestructive ? "text-danger" : "text-fg"
        )}
      >
        {description}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant={isDestructive ? "destructive" : "outline"}
          size="sm"
          onClick={onConfirm}
          disabled={disabled}
          autoFocus={initialFocus === "confirm"}
          aria-label={confirmAriaLabel}
        >
          {disabled && pendingLabel ? pendingLabel : confirmLabel}
        </Button>
        <Button
          type="button"
          variant={cancelVariant}
          size="sm"
          autoFocus={initialFocus === "cancel"}
          onClick={onCancel}
          disabled={disabled}
        >
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}
