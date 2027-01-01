// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  saveValidatedEvidence: vi.fn(),
}));
const page = vi.hoisted(() => ({ store: null as DraftStore | null }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/actions/evidence", () => ({
  saveValidatedEvidence: mocks.saveValidatedEvidence,
}));
vi.mock("@/lib/drafts/page-draft-store", () => ({
  getPageDraftStore: () => page.store,
}));

import { DraftStore } from "@/lib/drafts/draft-store";
import {
  createBrowserStorage,
  createDraftServer,
} from "@/lib/drafts/draft-sync-test-helper";
import { useStudentCapture } from "./use-student-capture";

const student = {
  id: "student_mary",
  displayName: "Mary",
  mentionHandle: "mary",
  classGroupName: "Reading",
};

const onSaved = vi.fn();

function StudentPage({
  isReady = true,
  isPageBusy = false,
}: {
  isReady?: boolean;
  isPageBusy?: boolean;
}) {
  const { openCapture, captureDialog } = useStudentCapture({
    workspaceId: "workspace_1",
    student,
    isReady,
    tagSuggestions: ["reading"],
    isPageBusy,
    onSaved,
  });
  return (
    <>
      <button type="button" onClick={openCapture}>
        Capture for Mary
      </button>
      {captureDialog}
    </>
  );
}

const opener = () => screen.getByRole("button", { name: "Capture for Mary" });
const dialog = () => screen.queryByRole("dialog", { name: "Capture for Mary" });
const note = () => screen.getByLabelText("What happened with Mary?");

function write(text: string): void {
  fireEvent.click(opener());
  fireEvent.change(note(), { target: { value: text } });
}

const drafts = () => page.store!.getSnapshot().drafts;

beforeEach(() => {
  vi.clearAllMocks();
  page.store = new DraftStore(
    createDraftServer().connect().openVault,
    createBrowserStorage().openPage
  );
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  await page.store!.close();
});

describe("useStudentCapture", () => {
  it("captures for the student and leaves the teacher where they were", () => {
    render(<StudentPage />);
    expect(dialog()).toBeNull();
    fireEvent.click(opener());
    // Focus has to move with the tap, or a phone does not show its keyboard.
    expect(document.activeElement).toBe(note());
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.change(note(), { target: { value: "read two pages #reading" } });
    fireEvent.click(within(dialog()!).getByRole("button", { name: "Save draft" }));

    expect(drafts()).toMatchObject([
      {
        photo: undefined,
        content: {
          rawNote: "read two pages #reading",
          rosterStudentId: "student_mary",
        },
      },
    ]);
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener());
    expect(document.body.style.overflow).toBe("");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByText("Draft saved for Mary.")).toBeTruthy();
  });

  it("saves as written without a draft, then has the page show it", async () => {
    mocks.saveValidatedEvidence.mockResolvedValue({ success: true });
    const { rerender } = render(<StudentPage isPageBusy />);
    write("read two pages");
    fireEvent.click(within(dialog()!).getByRole("button", { name: "Approve and save" }));

    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener());
    expect(screen.getByText("Saving to Mary’s trace…")).toBeTruthy();
    expect(await screen.findByText("Saved to Mary’s trace.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Review" })).toBeNull();
    expect(drafts()).toEqual([]);

    // A page that is still loading would put the old records back.
    expect(onSaved).not.toHaveBeenCalled();
    rerender(<StudentPage />);
    expect(onSaved).toHaveBeenCalledOnce();
    rerender(<StudentPage isPageBusy />);
    rerender(<StudentPage />);
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it("offers the draft when it could not be saved", async () => {
    mocks.saveValidatedEvidence.mockRejectedValue(new Error("offline"));
    render(<StudentPage />);
    write("read two pages");
    fireEvent.click(within(dialog()!).getByRole("button", { name: "Approve and save" }));

    expect(await screen.findByText(/Mary’s observation wasn’t saved/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith(
      `/app/feed?draft=${drafts()[0].id}`
    );
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("offers to review the new draft, and stops offering after a while", () => {
    vi.useFakeTimers();
    render(<StudentPage />);
    write("read two pages");
    fireEvent.click(within(dialog()!).getByRole("button", { name: "Save draft" }));
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith(
      `/app/feed?draft=${drafts()[0].id}`
    );

    act(() => vi.advanceTimersByTime(6_000));
    expect(screen.queryByText("Draft saved for Mary.")).toBeNull();
  });

  it.each([
    ["Escape", () => fireEvent.keyDown(document, { key: "Escape" })],
    ["the close button", () => fireEvent.click(screen.getByRole("button", { name: "Close capture" }))],
    ["the backdrop", () => fireEvent.mouseDown(dialog()!)],
  ])("closes with %s and keeps what was typed", (_, close) => {
    render(<StudentPage />);
    write("read two pa");
    close();

    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener());
    expect(drafts()).toEqual([]);
    fireEvent.click(opener());
    expect(note()).toHaveProperty("value", "read two pa");
  });

  it("keeps what was typed while the teacher visits another page", () => {
    const { unmount } = render(<StudentPage />);
    write("read two pa");
    unmount();

    render(<StudentPage />);
    fireEvent.click(opener());
    expect(note()).toHaveProperty("value", "read two pa");
    fireEvent.click(within(dialog()!).getByRole("button", { name: "Save draft" }));
    expect(drafts()).toHaveLength(1);
    fireEvent.click(opener());
    expect(note()).toHaveProperty("value", "");
  });

  it("keeps Tab inside the dialog", () => {
    render(<StudentPage />);
    write("read two pages");
    const last = screen.getByRole("button", { name: "Close capture" });
    last.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(note());
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("sends the teacher to Students while someone still needs a class", () => {
    render(<StudentPage isReady={false} />);
    fireEvent.click(opener());
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/app/roster");
    expect(dialog()).toBeNull();
  });

  it("cannot capture after another tab signs out, which clears what was typed", async () => {
    render(<StudentPage />);
    write("read two pa");
    await act(() => page.store!.close());
    expect(note()).toHaveProperty("disabled", true);
    expect(note()).toHaveProperty("value", "");
  });
});
