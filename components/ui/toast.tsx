import type { ReactNode } from "react";
import { CheckCircle2, X } from "lucide-react";

type ToastProps = {
  message: string;
  /** Marks something that was done, rather than something to know. */
  isConfirmation?: boolean;
  action?: ReactNode;
  onDismiss: () => void;
};

export function Toast({
  message,
  isConfirmation = true,
  action,
  onDismiss,
}: ToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 bottom-[calc(var(--app-tab-bar)+0.75rem)] z-[60] mx-auto flex max-w-md items-center gap-2 rounded-xl border border-line-2 bg-plate px-4 py-2 shadow-lift lg:right-8 lg:bottom-4 lg:left-auto print:hidden"
    >
      {isConfirmation ? (
        <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-fg-2" />
      ) : null}
      <p className="min-w-0 flex-1 text-sm font-medium text-fg [overflow-wrap:anywhere]">
        {message}
      </p>
      {action}
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={onDismiss}
        className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-fg-3 outline-none transition-colors hover:bg-well hover:text-fg focus-visible:ring-2 focus-visible:ring-fg lg:mr-0 lg:size-8"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
