import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A rounded filter button, filled while it narrows what is on the page. */
export function FilterPill({
  on,
  className,
  ...props
}: ComponentProps<"button"> & { on: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "focus-ring flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-line-2 bg-plate px-3.5 text-sm font-semibold text-fg transition-colors hover:bg-well lg:h-10",
        on && "border-fg bg-fg text-night-fg hover:bg-fg-2",
        className
      )}
      {...props}
    />
  );
}

/** One row of pills that scrolls sideways on a phone and wraps elsewhere. */
export const FILTER_ROW_CLASS_NAME =
  "-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0";
