// @vitest-environment jsdom

import { useState } from "react";
import {
  cleanup,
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

const items: DraftReviewQueueItem[] = [
  {
    id: "first",
    studentLabel: "First",
    note: "First note",
    filing: "General observation",
    timestamp: "Just now",
    needsCorrection: false,
    hasPhoto: false,
  },
  {
    id: "middle",
    studentLabel: "Middle",
    note: "Middle note",
    filing: "General observation",
    timestamp: "Just now",
    needsCorrection: false,
    hasPhoto: false,
  },
  {
    id: "last",
    studentLabel: "Last",
    note: "Last note",
    filing: "General observation",
    timestamp: "Just now",
    needsCorrection: false,
    hasPhoto: false,
  },
];

function rowButtons(dialog: HTMLElement): HTMLButtonElement[] {
  return Array.from(
    dialog.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")
  );
}

function QueueHarness({
  initialItems = items,
  initialActiveDraftId = null,
}: {
  initialItems?: DraftReviewQueueItem[];
  initialActiveDraftId?: string | null;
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
      <DraftReviewQueue
        items={queueItems}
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
            {id === "first" ? (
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
});
