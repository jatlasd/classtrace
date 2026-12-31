// @vitest-environment jsdom

import { useState } from "react";
import {
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DraftReviewQueue,
  type DraftReviewQueueItem,
} from "./draft-review-queue";

function queueItem(
  id: string,
  changes: Partial<DraftReviewQueueItem> = {}
): DraftReviewQueueItem {
  const label = id[0].toUpperCase() + id.slice(1);
  return {
    id,
    studentLabel: label,
    note: `${label} note`,
    filing: "General observation",
    timestamp: "9:05 AM",
    attention: "",
    hasPhoto: false,
    isWaiting: false,
    hasUnsavedChanges: false,
    sync: "Synced",
    expiry: "Expires Sat, Jan 2",
    isExpiringSoon: false,
    remoteChanges: 0,
    ...changes,
  };
}

const items = [queueItem("first"), queueItem("middle"), queueItem("last")];

function rowButtons(dialog: HTMLElement): HTMLButtonElement[] {
  return Array.from(
    dialog.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")
  );
}

function QueueHarness({
  initialItems = items,
  initialActiveDraftId = null,
  onApprove,
}: {
  initialItems?: DraftReviewQueueItem[];
  initialActiveDraftId?: string | null;
  onApprove?: (id: string) => void;
}) {
  const [queueItems, setQueueItems] = useState(initialItems);
  const [open, setOpen] = useState(false);
  const [activeDraftId, setActiveDraftId] = useState(initialActiveDraftId);

  return (
    <>
      <button
        type="button"
        onClick={() =>
          setQueueItems((current) =>
            current.filter((item) => item.id !== "middle")
          )
        }
      >
        Remove middle externally
      </button>
      <button
        type="button"
        onClick={() =>
          setQueueItems((current) =>
            current.map((item) => ({ ...item, remoteChanges: 1 }))
          )
        }
      >
        Change externally
      </button>
      <DraftReviewQueue
        items={queueItems}
        status="ready"
        onRetryLoading={vi.fn()}
        open={open}
        onOpenChange={setOpen}
        activeDraftId={activeDraftId}
        onActiveDraftChange={setActiveDraftId}
        renderReview={(id) => (
          <div>
            <button
              type="button"
              onClick={() =>
                setQueueItems((current) =>
                  current.filter((item) => item.id !== id)
                )
              }
            >
              Remove active
            </button>
            {onApprove ? (
              <button
                type="button"
                data-approve-draft=""
                onClick={() => {
                  onApprove(id);
                  setQueueItems((current) =>
                    current.filter((item) => item.id !== id)
                  );
                }}
              >
                Approve {id}
              </button>
            ) : null}
            {id === "first" && !onApprove ? (
              <>
                <button type="button">Edit first note</button>
                <button type="button" disabled>
                  Approve and save
                </button>
              </>
            ) : null}
          </div>
        )}
      />
    </>
  );
}

function openQueue(): HTMLElement {
  fireEvent.click(screen.getByRole("button", { name: "Drafts to review, 3" }));
  return screen.getByRole("dialog", { name: "Drafts to review" });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("DraftReviewQueue", () => {
  it("opens a draft directly, moves between records and returns to the original trigger", () => {
    render(<QueueHarness />);
    const opener = screen.getByRole("button", { name: /Middle note/ });
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Drafts to review" });
    expect(
      within(dialog).getByRole("region", { name: "Review Middle" })
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Next draft" }));
    expect(
      within(dialog).getByRole("region", { name: "Review Last" })
    ).toBeTruthy();
    expect(
      within(dialog).getByRole("button", { name: "Next draft" })
    ).toHaveProperty("disabled", true);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Previous draft" })
    );
    expect(within(dialog).getByText("2 of 3")).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(document.activeElement).toBe(opener);
  });

  it("keeps every draft in one scrollable list and expands only one at a time", () => {
    render(<QueueHarness />);
    const dialog = openQueue();
    const draftList = within(dialog).getByRole("list", {
      name: "Drafts awaiting review",
    });
    const rows = rowButtons(dialog);

    expect(within(draftList).getAllByRole("listitem")).toHaveLength(3);

    fireEvent.click(rows[0]);
    expect(rows[0].getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(rows[1]);
    expect(rows[0].getAttribute("aria-expanded")).toBe("false");
    expect(rows[1].getAttribute("aria-expanded")).toBe("true");
  });

  it("wraps through enabled controls in the selected review only", () => {
    render(<QueueHarness />);
    const dialog = openQueue();
    const first = within(dialog).getByRole("button", { name: "Next draft" });
    const last = within(dialog).getByRole("button", {
      name: "Edit first note",
    });
    expect(
      within(dialog).getByRole("button", { name: "Approve and save" })
    ).toHaveProperty("disabled", true);
    first.focus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.click(first);
    expect(
      within(dialog).queryByRole("button", { name: "Edit first note" })
    ).toBeNull();
    const previous = within(dialog).getByRole("button", {
      name: "Previous draft",
    });
    previous.focus();
    fireEvent.keyDown(previous, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(
      within(dialog).getByRole("button", { name: "Remove active" })
    );
  });

  it("recovers to the matching dialog boundary when focus starts outside", () => {
    render(<QueueHarness />);
    const dialog = openQueue();
    const outside = screen.getByRole("button", {
      name: "Remove middle externally",
    });
    outside.focus();
    fireEvent.keyDown(outside, { key: "Tab" });
    expect(document.activeElement).toBe(
      within(dialog).getByRole("button", { name: "Next draft" })
    );
    outside.focus();
    fireEvent.keyDown(outside, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(
      within(dialog).getByRole("button", { name: "Edit first note" })
    );
  });

  it.each([
    ["first", "Middle"],
    ["middle", "Last"],
    ["last", "Middle"],
  ] as const)(
    "opens and focuses the next record after removing the active %s draft",
    async (removedId, expectedStudent) => {
      render(<QueueHarness />);
      const dialog = openQueue();
      const rows = rowButtons(dialog);
      const removedIndex = items.findIndex((item) => item.id === removedId);
      fireEvent.click(rows[removedIndex]);
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Remove active" })
      );

      await waitFor(() => {
        expect(document.activeElement).toBe(
          within(dialog).getByRole("region", {
            name: `Review ${expectedStudent}`,
          })
        );
      });
      expect(
        rowButtons(dialog).filter(
          (row) => row.getAttribute("aria-expanded") === "true"
        )
      ).toHaveLength(1);
    }
  );

  it("does not steal focus when an unrelated collapsed row disappears", () => {
    render(<QueueHarness />);
    const dialog = openQueue();
    fireEvent.click(rowButtons(dialog)[0]);
    const removeMiddle = screen.getByRole("button", {
      name: "Remove middle externally",
    });
    removeMiddle.focus();
    fireEvent.click(removeMiddle);

    expect(document.activeElement).toBe(removeMiddle);
    expect(within(dialog).getByText("First note")).toBeTruthy();
  });

  it("ignores a late second tap until the next record has been on screen", async () => {
    const onApprove = vi.fn();
    render(<QueueHarness onApprove={onApprove} />);
    const dialog = openQueue();

    fireEvent.click(within(dialog).getByRole("button", { name: "Approve first" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve middle" }));
    fireEvent.keyDown(dialog, { key: "Enter", ctrlKey: true });
    expect(onApprove.mock.calls).toEqual([["first"]]);

    await new Promise((resolve) => window.setTimeout(resolve, 800));
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve middle" }));
    expect(onApprove.mock.calls).toEqual([["first"], ["middle"]]);
  });

  it("approves only the visible record with Ctrl or Command and Enter", () => {
    const onApprove = vi.fn();
    render(<QueueHarness onApprove={onApprove} />);
    const dialog = openQueue();
    fireEvent.click(within(dialog).getByRole("button", { name: "Next draft" }));

    fireEvent.keyDown(dialog, { key: "Enter" });
    fireEvent.keyDown(dialog, { key: "Enter", metaKey: true, repeat: true });
    expect(onApprove).not.toHaveBeenCalled();

    fireEvent.keyDown(dialog, { key: "Enter", metaKey: true });
    expect(onApprove.mock.calls).toEqual([["middle"]]);
  });

  it("shows how each draft is filed and what it still needs before opening it", () => {
    render(
      <QueueHarness
        initialItems={[
          { ...items[0], attention: "Needs a student" },
          items[1],
          items[2],
        ]}
      />
    );
    const row = screen.getByRole("button", { name: /First note/ });
    expect(row.textContent).toContain("General observation");
    expect(row.textContent).toContain("Needs a student");
    expect(
      screen.getByRole("button", { name: /Middle note/ }).textContent
    ).not.toContain("Needs");
  });

  it("ignores approval of a record another device has just changed", () => {
    const onApprove = vi.fn();
    render(<QueueHarness onApprove={onApprove} />);
    const dialog = openQueue();
    const approve = within(dialog).getByRole("button", { name: "Approve first" });
    // Browsers time events on the page clock, which jsdom does not.
    function approveAfter(ms: number) {
      const click = createEvent.click(approve);
      Object.defineProperty(click, "timeStamp", {
        value: performance.now() + ms,
      });
      fireEvent(approve, click);
    }

    fireEvent.click(screen.getByRole("button", { name: "Change externally" }));
    approveAfter(300);
    expect(onApprove).not.toHaveBeenCalled();
    approveAfter(800);
    expect(onApprove.mock.calls).toEqual([["first"]]);
  });

  it("says where drafts are, and points out one about to expire", () => {
    render(
      <QueueHarness
        initialItems={[
          queueItem("first", {
            isWaiting: true,
            sync: "Only on this device for now",
          }),
          queueItem("middle", {
            isExpiringSoon: true,
            expiry: "Expires tomorrow",
          }),
          queueItem("last"),
        ]}
      />
    );
    expect(
      screen.getByText("Some drafts are only on this device for now")
    ).toBeTruthy();
    expect(screen.getAllByLabelText("Only on this device")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: /Middle note/ }).textContent
    ).toContain("Expires tomorrow");
    expect(
      screen.getByRole("button", { name: /Last note/ }).textContent
    ).not.toContain("Expires");

    const dialog = openQueue();
    expect(
      within(dialog).getByText("Only on this device for now · Expires Sat, Jan 2")
    ).toBeTruthy();
  });

  it("keeps a failed load apart from having no drafts", () => {
    const onRetryLoading = vi.fn();
    const queue = (status: "loading" | "ready" | "unavailable") => (
      <DraftReviewQueue
        items={[]}
        status={status}
        onRetryLoading={onRetryLoading}
        open={false}
        onOpenChange={vi.fn()}
        activeDraftId={null}
        onActiveDraftChange={vi.fn()}
        renderReview={() => null}
      />
    );
    const { rerender } = render(queue("loading"));
    expect(screen.getByText("Loading drafts…")).toBeTruthy();
    rerender(queue("ready"));
    expect(screen.getByText("No drafts to review")).toBeTruthy();
    rerender(queue("unavailable"));
    expect(screen.queryByText("No drafts to review")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetryLoading).toHaveBeenCalledOnce();
  });
});
