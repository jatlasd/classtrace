// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  deleteEvidence: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/actions/evidence", () => ({
  deleteEvidence: mocks.deleteEvidence,
}));

import { SavedEvidenceRow } from "@/components/dashboard/saved-evidence-row";

afterEach(cleanup);

const record = {
  id: "evidence_1",
  rosterStudentId: "student_mary",
  studentDisplayName: "Mary",
  studentMentionHandle: "mary",
  classGroupName: "Reading",
  evidenceDate: "2026-06-16T14:00:00.000Z",
  evidenceNote: "Used a reading strategy after one prompt.",
  summary: "Mary - reading - Academic check-in",
  evidenceType: "Academic check-in",
  hasPhoto: false,
  tags: ["reading"],
  followUpNeeded: false,
  validatedAt: "2026-06-16T14:05:00.000Z",
  createdAt: "2026-06-16T14:06:00.000Z",
};

describe("SavedEvidenceRow management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.deleteEvidence.mockResolvedValue({ success: true });
  });

  it("keeps saved-row metadata implicit and avoids repeating structured chips", () => {
    render(
      <SavedEvidenceRow
        record={record}
        evidenceTimeZone="America/New_York"
      />
    );

    expect(screen.queryByText("Validated")).toBeNull();
    expect(screen.queryByText(/Structured details:/)).toBeNull();
    expect(screen.getByLabelText(/Saved evidence for Mary on/)).toBeTruthy();
    expect(screen.getByText("Academic check-in")).toBeTruthy();
  });

  it("leads with the evidence type before the note and states it once", () => {
    const { container } = render(
      <SavedEvidenceRow
        record={{ ...record, evidenceType: "Behavior observation" }}
        evidenceTimeZone="America/New_York"
      />
    );

    const type = screen.getByText("Behavior observation");
    const note = screen.getByText(record.evidenceNote);
    expect(
      type.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      container.querySelectorAll('[data-evidence-type-mark="behavior"]')
    ).toHaveLength(1);
  });

  it("uses the teacher-local calendar date in its accessible name", () => {
    render(
      <SavedEvidenceRow
        record={{
          ...record,
          evidenceDate: "2026-12-08T23:00:00.000Z",
        }}
        evidenceTimeZone="Pacific/Fakaofo"
      />
    );

    expect(
      screen.getByLabelText("Saved evidence for Mary on December 9, 2026")
    ).toBeTruthy();
  });

  it("states permanence before deleting and reports the successful removal", async () => {
    const onDeleted = vi.fn();
    render(
      <SavedEvidenceRow
        record={record}
        evidenceTimeZone="America/New_York"
        onDeleted={onDeleted}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Delete evidence for/ }));

    expect(
      screen.getByText(/Permanently delete this evidence record/)
    ).toBeTruthy();
    expect(mocks.deleteEvidence).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /Permanently delete evidence/ })
    );

    await waitFor(() =>
      expect(mocks.deleteEvidence).toHaveBeenCalledWith({
        evidenceId: "evidence_1",
      })
    );
    expect(onDeleted).toHaveBeenCalledWith("evidence_1");
  });
});
