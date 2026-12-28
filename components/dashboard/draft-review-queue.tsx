"use client";

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  History,
  Image as ImageIcon,
  Inbox,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled]):not([tabindex='-1'])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function getVisibleTabStops(dialog: HTMLElement | null): HTMLElement[] {
  if (!dialog) {
    return [];
  }

  const list = dialog.querySelector("ul");
  const hiddenList =
    list && getComputedStyle(list).display === "none" ? list : null;
  return Array.from(
    dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  ).filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches("[aria-disabled='true']") &&
      !element.closest("[hidden], [aria-hidden='true']") &&
      !hiddenList?.contains(element)
  );
}

export type DraftReviewQueueItem = {
  id: string;
  studentLabel: string;
  note: string;
  filing: string;
  timestamp: string;
  /** What still has to be settled, or empty when it can be approved. */
  attention: string;
  hasPhoto: boolean;
  /** The latest work is on this device only. */
  isWaiting: boolean;
  /** The teacher changed it here and has not saved or cancelled. */
  hasUnsavedChanges: boolean;
  /** Where the latest work is, or empty when a decision comes first. */
  sync: string;
  expiry: string;
  isExpiringSoon: boolean;
  /** Counts how often another device changed this draft while it was open. */
  remoteChanges: number;
};

/**
 * Approval stays in one place, so a late second tap could land on a record the
 * teacher has not seen. A record ignores approval until it has been on screen
 * for this long.
 */
const ARRIVAL_GUARD_MS = 700;

function DraftAttention({ children }: { children: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-fg">
      <span aria-hidden="true" className="size-2 rounded-full bg-live-bright" />
      {children}
    </span>
  );
}

/** What a list shows beside the time, for a photo or work not yet synced. */
function DraftIcons({ item }: { item: DraftReviewQueueItem }) {
  return (
    <>
      {item.hasPhoto && (
        <ImageIcon
          aria-label="Photo included"
          className="size-4 shrink-0 text-fg-2"
        />
      )}
      {item.isWaiting && (
        <CloudOff
          aria-label="Only on this device"
          className="size-4 shrink-0 text-fg-2"
        />
      )}
    </>
  );
}

type DraftReviewQueueProps = {
  items: DraftReviewQueueItem[];
  /** Whether drafts from the teacher's account have been loaded. */
  status: "loading" | "ready" | "unavailable";
  onRetryLoading: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeDraftId: string | null;
  onActiveDraftChange: (id: string | null) => void;
  suppressFocusRecovery?: boolean;
  notification?: ReactNode;
  renderReview: (id: string, item: DraftReviewQueueItem) => ReactNode;
};

export function DraftReviewQueue({
  items,
  status,
  onRetryLoading,
  open,
  onOpenChange,
  activeDraftId,
  onActiveDraftChange,
  suppressFocusRecovery = false,
  notification,
  renderReview,
}: DraftReviewQueueProps) {
  const panelId = useId();
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const recordRef = useRef<HTMLDivElement>(null);
  const previousIndexRef = useRef(0);
  const arrivedAtRef = useRef(-Infinity);
  const visibleOpen = open && items.length > 0;
  const selectedIndex = items.findIndex((item) => item.id === activeDraftId);
  const activeIndex = selectedIndex < 0 ? 0 : selectedIndex;

  useLayoutEffect(() => {
    if (!visibleOpen) return;
    if (selectedIndex === -1) {
      // Counted from when the record is painted, which a slow device delays.
      arrivedAtRef.current = Infinity;
      window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => {
          arrivedAtRef.current = performance.now();
        })
      );
      onActiveDraftChange(
        items[Math.min(previousIndexRef.current, items.length - 1)].id
      );
      if (!suppressFocusRecovery) recordRef.current?.focus();
      return;
    }
    previousIndexRef.current = selectedIndex;
  }, [
    items,
    onActiveDraftChange,
    selectedIndex,
    suppressFocusRecovery,
    visibleOpen,
  ]);

  useLayoutEffect(() => {
    if (!visibleOpen) return;
    if (recordRef.current) recordRef.current.scrollTop = 0;
    dialogRef.current
      ?.querySelector<HTMLElement>('[aria-expanded="true"]')
      ?.scrollIntoView?.({ block: "nearest" });
  }, [activeDraftId, visibleOpen]);

  const activeRemoteChanges = items[activeIndex]?.remoteChanges ?? 0;
  const seenRef = useRef({ id: "", remoteChanges: 0 });
  useLayoutEffect(() => {
    const id = items[activeIndex]?.id ?? "";
    const seen = seenRef.current;
    seenRef.current = { id, remoteChanges: activeRemoteChanges };
    // Another device's changes make this a record the teacher has not seen.
    if (seen.id === id && seen.remoteChanges !== activeRemoteChanges) {
      arrivedAtRef.current = performance.now();
    }
  }, [activeIndex, activeRemoteChanges, items]);

  function stepTo(index: number) {
    onActiveDraftChange(items[index].id);
    recordRef.current?.focus();
  }

  function handleRecordClick(event: React.MouseEvent<HTMLDivElement>): void {
    const isApproval = (event.target as Element).closest("[data-approve-draft]");
    if (
      isApproval &&
      event.timeStamp - arrivedAtRef.current < ARRIVAL_GUARD_MS
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function openDraft(id: string, opener: HTMLButtonElement) {
    openerRef.current = opener;
    onActiveDraftChange(id);
    onOpenChange(true);
  }

  const closeQueue = useCallback(() => {
    onOpenChange(false);
    const opener = openerRef.current;
    (opener?.isConnected ? opener : triggerRef.current)?.focus();
    openerRef.current = null;
  }, [onOpenChange]);

  useEffect(() => {
    if (!visibleOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.defaultPrevented) return;
      const modal = document.activeElement?.closest('[role="dialog"]');
      if (modal && modal !== dialogRef.current) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeQueue();
        return;
      }

      if (
        event.key === "Enter" &&
        (event.ctrlKey || event.metaKey) &&
        !event.repeat &&
        !event.isComposing
      ) {
        event.preventDefault();
        [
          ...(recordRef.current?.querySelectorAll<HTMLButtonElement>(
            "[data-approve-draft]"
          ) ?? []),
        ]
          .find((button) => !button.closest("[hidden]"))
          ?.click();
        return;
      }

      if (event.key !== "Tab") return;

      const focusableElements = getVisibleTabStops(dialogRef.current);
      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (
        !activeElement ||
        !dialogRef.current?.contains(activeElement) ||
        !focusableElements.includes(activeElement as HTMLElement)
      ) {
        event.preventDefault();
        (event.shiftKey ? lastElement : firstElement).focus();
        return;
      }

      if (event.shiftKey && activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeQueue, visibleOpen]);

  const loadingFailed = (
    <p role="status" className="flex flex-wrap items-center gap-x-2">
      Couldn’t load drafts from your account.
      <button
        type="button"
        onClick={onRetryLoading}
        className="focus-ring min-h-11 rounded-sm font-semibold text-fg underline decoration-line-2 underline-offset-4 hover:decoration-fg lg:min-h-0"
      >
        Try again
      </button>
    </p>
  );

  if (items.length === 0) {
    return (
      <div className="mt-6 flex items-center gap-3 px-2 text-fg-2">
        <Inbox aria-hidden="true" className="size-6 shrink-0" />
        <div>
          <h2 className="font-semibold text-fg">
            {status === "loading"
              ? "Loading drafts…"
              : status === "ready"
                ? "No drafts to review"
                : "Drafts to review"}
          </h2>
          <div className="text-sm">
            {status === "unavailable" ? (
              loadingFailed
            ) : (
              <p>Drafts sync to your other devices and last seven days.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const active = items[activeIndex];
  const showList = items.length > 1;
  return (
    <div className="mt-5 min-w-0 sm:mt-7">
      <h2>
        <button
          ref={triggerRef}
          type="button"
          aria-label={`Drafts to review, ${items.length}`}
          aria-haspopup="dialog"
          aria-expanded={visibleOpen}
          aria-controls={panelId}
          onClick={(event) => openDraft(active.id, event.currentTarget)}
          className="focus-ring flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left hover:text-fg-2"
        >
          <span className="font-display text-[1.4rem] font-semibold">
            Drafts to review
          </span>
          <span className="rounded-full bg-well px-2 text-sm font-semibold tabular-nums text-fg">
            {items.length}
          </span>
          <ArrowRight aria-hidden="true" className="ml-auto size-5" />
        </button>
      </h2>
      <div className="mb-3 px-1 text-[13px] text-fg-2">
        {status === "unavailable" ? (
          loadingFailed
        ) : (
          <p className="flex items-center gap-1.5">
            <History aria-hidden="true" className="size-3.5" />
            {items.some((item) => item.hasUnsavedChanges)
              ? "Some drafts have unsaved changes on this device"
              : items.some((item) => item.isWaiting)
                ? "Some drafts are only on this device for now"
                : "Synced · Kept for seven days"}
          </p>
        )}
      </div>
      <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-plate lg:max-h-[clamp(10rem,100dvh-34rem,22rem)]">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={(event) => openDraft(item.id, event.currentTarget)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-well/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-live"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 truncate font-semibold">
                    {item.studentLabel}
                  </span>
                  <DraftIcons item={item} />
                  <span className="ml-auto shrink-0 text-[13px] tabular-nums text-fg-2">
                    {item.timestamp}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[15px] text-fg">
                  {item.note}
                </span>
                <span className="mt-0.5 flex min-w-0 items-center gap-2 text-[13px] text-fg-2">
                  {item.attention && (
                    <DraftAttention>{item.attention}</DraftAttention>
                  )}
                  {item.isExpiringSoon && (
                    <span className="shrink-0 font-semibold text-fg">
                      {item.expiry}
                    </span>
                  )}
                  <span className="min-w-0 truncate">{item.filing}</span>
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="size-4 shrink-0 text-fg-3"
              />
            </button>
          </li>
        ))}
      </ul>

      {createPortal(
        <div hidden={!visibleOpen}>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Dismiss drafts to review"
            onClick={closeQueue}
            className="fixed inset-0 z-[60] bg-night/50"
          />
          <section
            ref={dialogRef}
            data-draft-review-queue
            id={panelId}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={`fixed inset-x-0 bottom-0 z-[70] mx-auto flex max-h-[95dvh] flex-col overflow-hidden rounded-t-3xl bg-plate pb-[env(safe-area-inset-bottom)] shadow-lift sm:inset-y-0 sm:my-auto sm:max-h-[88dvh] sm:w-[94vw] sm:rounded-3xl sm:pb-0 ${showList ? "h-[95dvh] max-w-[64rem] sm:h-[44rem]" : "max-w-[44rem] sm:h-fit"}`}
          >
            <header className="flex shrink-0 flex-wrap items-center gap-x-1 border-b border-line bg-base px-4 pb-2 pt-1.5 sm:gap-x-2 sm:px-6">
              <h2
                id={titleId}
                className="mr-auto min-w-0 truncate font-display text-[17px] font-semibold text-fg sm:text-xl"
              >
                Drafts to review
              </h2>
              {showList && (
                <div className="flex items-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Previous draft"
                    disabled={activeIndex === 0}
                    onClick={() => stepTo(activeIndex - 1)}
                  >
                    <ChevronLeft aria-hidden="true" className="size-5" />
                  </Button>
                  <span
                    aria-live="polite"
                    className="whitespace-nowrap px-1 text-sm font-medium tabular-nums"
                  >
                    {activeIndex + 1} of {items.length}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Next draft"
                    disabled={activeIndex === items.length - 1}
                    onClick={() => stepTo(activeIndex + 1)}
                  >
                    <ChevronRight aria-hidden="true" className="size-5" />
                  </Button>
                </div>
              )}
              <Button
                ref={closeButtonRef}
                type="button"
                variant="ghost"
                size="icon"
                className="-mr-2"
                aria-label="Close drafts to review"
                onClick={closeQueue}
              >
                <X aria-hidden="true" className="size-5" />
              </Button>
              {/* One line that swaps text, so a save never moves the next record. */}
              <div className="-mt-1.5 flex h-6 w-full items-center text-[13px] text-fg-2">
                <div role="status" className="min-w-0">
                  {notification}
                </div>
                {notification ? null : (
                  <p className="truncate">
                    {[active.sync, active.expiry].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
            </header>
            <div className="flex min-h-0 flex-1">
              <ul
                aria-label="Drafts awaiting review"
                className={`hidden w-[17rem] shrink-0 divide-y divide-line overflow-y-auto overscroll-contain border-r border-line bg-base ${showList ? "md:block" : ""}`}
              >
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-expanded={active.id === item.id}
                      aria-controls={`${panelId}-${item.id}`}
                      onClick={() => onActiveDraftChange(item.id)}
                      className="block w-full border-l-[3px] border-transparent px-4 py-3 text-left outline-none hover:bg-well/30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-live aria-expanded:border-live-bright aria-expanded:bg-live-soft"
                    >
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 truncate font-semibold">
                          {item.studentLabel}
                        </span>
                        <DraftIcons item={item} />
                        <span className="ml-auto shrink-0 text-[13px] tabular-nums text-fg-2">
                          {item.timestamp}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-fg-2">
                        {item.note}
                      </span>
                      {item.attention && (
                        <span className="mt-1 flex">
                          <DraftAttention>{item.attention}</DraftAttention>
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
              <div
                ref={recordRef}
                role="region"
                aria-label={`Review ${active.studentLabel}`}
                tabIndex={-1}
                onClickCapture={handleRecordClick}
                className="min-w-0 flex-1 scroll-pb-32 overflow-y-auto overscroll-contain outline-none sm:scroll-pb-24 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-live"
              >
                {items.map((item) => (
                  <div
                    key={item.id}
                    id={`${panelId}-${item.id}`}
                    hidden={active.id !== item.id}
                    className="flex min-h-full flex-col"
                  >
                    {renderReview(item.id, item)}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>,
        document.body
      )}
    </div>
  );
}
