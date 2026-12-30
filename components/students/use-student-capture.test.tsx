// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  capture: vi.fn(),
  closed: false,
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/drafts/page-draft-store", () => ({
  getPageDraftStore: () => ({ capture: mocks.capture }),
}));
vi.mock("@/components/dashboard/use-page-drafts", () => ({
  usePageDrafts: () => ({ closed: mocks.closed }),
}));

import { useStudentCapture } from "./use-student-capture";

const student = {
  id: "student_mary",
  displayName: "Mary",
  mentionHandle: "mary",
  classGroupName: "Reading",
};

function StudentPage({ isReady = true }: { isReady?: boolean }) {
  const { openCapture, captureDialog } = useStudentCapture({
    workspaceId: "workspace_1",
    student,
    isReady,
    tagSuggestions: ["reading"],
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

beforeEach(() => {
  vi.clearAllMocks();
  mocks.closed = false;
  mocks.capture.mockReturnValue("draft_1");
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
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
    fireEvent.click(within(dialog()!).getByRole("button", { name: "Capture" }));

    expect(mocks.capture).toHaveBeenCalledExactlyOnceWith({
      rawNote: "read two pages #reading",
      rosterStudentId: "student_mary",
      photo: undefined,
    });
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener());
    expect(document.body.style.overflow).toBe("");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByText("Draft added for Mary.")).toBeTruthy();
  });

  it("offers to review the new draft, and stops offering after a while", () => {
    vi.useFakeTimers();
    render(<StudentPage />);
    write("read two pages");
    fireEvent.click(within(dialog()!).getByRole("button", { name: "Capture" }));
    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/app/feed?draft=draft_1");

    act(() => vi.advanceTimersByTime(6_000));
    expect(screen.queryByText("Draft added for Mary.")).toBeNull();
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
    expect(mocks.capture).not.toHaveBeenCalled();
    fireEvent.click(opener());
    expect(note()).toHaveProperty("value", "read two pa");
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

  it("cannot capture after another tab signs out", () => {
    mocks.closed = true;
    render(<StudentPage />);
    fireEvent.click(opener());
    expect(note()).toHaveProperty("disabled", true);
  });
});
