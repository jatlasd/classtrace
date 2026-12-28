// @vitest-environment jsdom

import { useEffect, useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createDraftContent } from "@/lib/drafts/draft-content";
import { describeDraft, type DraftDescription } from "@/lib/drafts/draft-review";
import type { DraftPhotoState } from "@/lib/evidence/capture-validation";
import { SAVED_EVIDENCE_CLASSIFICATION_LABELS } from "@/lib/evidence/evidence-classifications";
import { InterpretationReviewPanel } from "./interpretation-review-panel";

const roster = [
  {
    id: "student_mary",
    displayName: "Mary",
    mentionHandle: "mary",
    classGroupName: "Reading",
  },
  {
    id: "student_jeremy",
    displayName: "Jeremy",
    mentionHandle: "jeremy",
    classGroupName: "Math",
  },
];

type PanelProps = React.ComponentProps<typeof InterpretationReviewPanel>;

function saved() {
  return vi.fn<PanelProps["onConfirm"]>().mockResolvedValue({
    success: true,
    evidenceId: "evidence_1",
    isFirstWorkspaceEvidence: false,
  });
}

type HarnessProps = Partial<PanelProps> & {
  capture: string;
  photoState?: DraftPhotoState;
};

const onReview = vi.fn<(review: DraftDescription) => void>();
const latestReview = () => onReview.mock.lastCall![0];

/** Holds the draft and its approval, as the draft store does. */
function PanelHarness({
  capture,
  photoState = "none",
  rosterStudents = roster,
  onConfirm = saved(),
  ...props
}: HarnessProps) {
  const [content, setContent] = useState(() =>
    createDraftContent({
      rawNote: capture,
      capturedAt: new Date(2026, 5, 16, 10).getTime(),
      rosterStudentId: null,
      photoId: photoState === "none" ? null : "photo_1",
    })
  );
  const [isChangingStudent, setIsChangingStudent] = useState(false);
  const [approval, setApproval] = useState({ isApproving: false, approvalError: "" });
  const review = describeDraft(content, {
    roster: rosterStudents,
    photo: photoState,
    earliestDate: "2026-06-01",
    studentChanging: isChangingStudent,
  });
  useEffect(() => onReview(review));

  return (
    <InterpretationReviewPanel
      content={content}
      review={review}
      timestamp="10:00 AM"
      earliestDate="2026-06-01"
      rosterStudents={rosterStudents}
      classGroups={[{ id: "class_reading", name: "Reading" }]}
      isChangingStudent={isChangingStudent}
      onChange={(changes) =>
        setContent((current) => ({ ...current, ...changes }))
      }
      onChangingStudentChange={setIsChangingStudent}
      onCreateStudent={vi.fn()}
      hasUnsavedChanges={false}
      onCancelChanges={vi.fn()}
      onSaveChanges={vi.fn()}
      {...approval}
      onConfirm={async (reviewed) => {
        setApproval({ isApproving: true, approvalError: "" });
        const result = await onConfirm(reviewed);
        setApproval({
          isApproving: false,
          approvalError: result.success ? "" : result.error,
        });
        return result;
      }}
      {...props}
    />
  );
}

function renderPanel(
  capture: string,
  props: Omit<HarnessProps, "capture"> = {}
): PanelProps["onConfirm"] {
  const onConfirm = props.onConfirm ?? saved();
  render(<PanelHarness capture={capture} {...props} onConfirm={onConfirm} />);
  return onConfirm;
}

function row(label: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(`^Change ${label}`, "i") });
}

function approve(): void {
  fireEvent.click(screen.getByRole("button", { name: "Approve and save" }));
}

function editNote(value: string): void {
  fireEvent.click(screen.getByRole("button", { name: /Edit note|Add a note/ }));
  fireEvent.change(screen.getByRole("textbox", { name: "Evidence note" }), {
    target: { value },
  });
}

afterEach(cleanup);

describe("InterpretationReviewPanel", () => {
  it("shows the note, each filed value, and the words behind it", () => {
    renderPanel("@Mary struggled with multiplying fractions #math");

    expect(screen.getByRole("heading", { name: "Mary" })).toBeTruthy();
    expect(
      screen.getByText("struggled with multiplying fractions #math")
    ).toBeTruthy();
    expect(screen.getByLabelText("Evidence type")).toHaveProperty(
      "value",
      "Academic check-in"
    );
    expect(row("topic").textContent).toContain(
      "multiplying fractionsFrom “multiplying fractions”"
    );
    expect(row("performance").textContent).toContain(
      "strugglingFrom “struggled”"
    );
    expect(row("tags").textContent).toContain("#math");
    expect(screen.getByText("Captured 10:00 AM")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Approve and save" })).toBeTruthy();
  });

  it("admits when it guessed or recognized nothing specific", () => {
    renderPanel("@Mary compared fractions using fraction bars");
    expect(row("performance").textContent).toContain(
      "Best guess from “fraction bars”"
    );
    cleanup();

    renderPanel("@Mary seemed tired");
    expect(screen.getByText("No specific type recognized")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Change performance/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Add performance" })).toBeTruthy();
  });

  it("approves exactly what is shown, without the raw capture", async () => {
    const onConfirm = renderPanel(
      "@Mary used a reading strategy independently #Reading"
    );
    approve();

    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    const [saveInput] = vi.mocked(onConfirm).mock.calls[0];
    expect(saveInput).toEqual({
      rosterStudentId: "student_mary",
      evidenceDate: "2026-06-16",
      evidenceDateOffsetMinutes: expect.any(Number),
      evidenceNote: "used a reading strategy independently #Reading",
      summary: expect.stringContaining("Mary"),
      evidenceType: "Academic check-in",
      topic: expect.any(String),
      performance: "independent",
      behavior: undefined,
      tags: ["reading"],
      followUpNotes: [],
    });
    expect(JSON.stringify(saveInput)).not.toContain("@Mary");
  });

  it("corrects one value in place and can undo it", async () => {
    const onConfirm = renderPanel("@Mary struggled with fractions");

    fireEvent.click(row("performance"));
    expect(screen.queryByRole("textbox", { name: "Topic" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "independent" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(row("performance").textContent).toContain("independent");
    expect(row("performance").textContent).toContain(
      "You changed this from struggling"
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(row("performance"))
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Undo change to performance" })
    );
    expect(row("performance").textContent).toContain("From “struggled”");

    fireEvent.click(row("performance"));
    fireEvent.click(screen.getByRole("button", { name: "improving" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0].performance).toBe("improving");
  });

  it("cancels a correction with Escape without closing the review", () => {
    renderPanel("@Mary struggled with fractions");
    fireEvent.click(row("topic"));
    const input = screen.getByRole("textbox", { name: "Topic" });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "decimals" } });

    const escapeWasHandled = !fireEvent.keyDown(input, { key: "Escape" });

    expect(escapeWasHandled).toBe(true);
    expect(row("topic").textContent).toContain("fractions");
    expect(screen.queryByText(/You changed this/)).toBeNull();
  });

  it("keeps a half-written note when Escape closes its field", () => {
    renderPanel("@Mary struggled with fractions");
    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const input = screen.getByRole("textbox", { name: "Evidence note" });
    fireEvent.change(input, { target: { value: "Half a sentence" } });

    const escapeWasHandled = !fireEvent.keyDown(input, { key: "Escape" });

    expect(escapeWasHandled).toBe(true);
    expect(screen.queryByRole("textbox", { name: "Evidence note" })).toBeNull();
    expect(screen.getByText("Half a sentence")).toBeTruthy();
  });

  it("removes a value the teacher rejects", async () => {
    const onConfirm = renderPanel("@Mary struggled with fractions");
    fireEvent.click(row("performance"));
    fireEvent.click(screen.getByRole("button", { name: "struggling" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(row("performance").textContent).toContain("Removed");
    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0].performance).toBeUndefined();
  });

  it("combines several behaviors and tags the way they will be saved", async () => {
    const onConfirm = renderPanel("@Mary refused to work #behavior");

    fireEvent.click(row("behavior"));
    fireEvent.click(screen.getByRole("button", { name: "disruption" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.click(row("tags"));
    const tags = screen.getByRole("textbox", { name: "Tags" });
    fireEvent.change(tags, { target: { value: "#Behavior #Homework, math, math" } });
    fireEvent.keyDown(tags, { key: "Enter" });

    expect(row("behavior").textContent).toContain("refusal, disruption");
    expect(row("tags").textContent).toContain("#behavior, #homework, #math");
    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0]).toMatchObject({
      behavior: ["refusal", "disruption"],
      tags: ["behavior", "homework", "math"],
    });
  });

  it("offers only durable saved classifications in the evidence type picker", () => {
    renderPanel("@Mary struggled with fractions");
    const options = within(screen.getByLabelText("Evidence type"))
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual(SAVED_EVIDENCE_CLASSIFICATION_LABELS);
  });

  it("never refiles an edited note until the teacher asks", async () => {
    const onConfirm = renderPanel("@Mary solved it independently #fractions");
    fireEvent.click(row("tags"));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    editNote("needed help to solve it");
    expect(row("performance").textContent).toContain("independent");
    expect(screen.getByText(/Your new wording reads as/).textContent).toContain(
      "needed support"
    );

    fireEvent.click(screen.getByRole("button", { name: "Use new reading" }));
    expect(row("performance").textContent).toContain(
      "needed supportFrom “needed help”"
    );
    expect(row("tags").textContent).toContain("#fractions");
    expect(screen.queryByText(/Your new wording reads as/)).toBeNull();

    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0]).toMatchObject({
      evidenceNote: "needed help to solve it",
      performance: "needed support",
      tags: ["fractions"],
    });
  });

  it("keeps the teacher's corrections when the note is read again", () => {
    renderPanel("@Mary solved the fractions problem independently");
    fireEvent.click(row("performance"));
    fireEvent.click(screen.getByRole("button", { name: "improving" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));

    editNote("needed help on the decimals problem");
    expect(
      screen.getByText(/Your new wording reads as/).textContent
    ).not.toContain("needed support");
    fireEvent.click(screen.getByRole("button", { name: "Use new reading" }));

    expect(row("topic").textContent).toContain("decimals");
    expect(row("performance").textContent).toContain("improving");
  });

  it("stays quiet when an edited note reads the same, and restores the original", () => {
    renderPanel("@Mary struggled with fractions");
    editNote("struggled with fractions today");
    expect(screen.queryByText(/Your new wording reads as/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Restore original" }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByText("struggled with fractions")).toBeTruthy();
  });

  it("shows follow-up suggestions as hints and never saves them", async () => {
    const onConfirm = renderPanel("@Mary struggled with multiplying fractions");
    expect(screen.getByText(/Suggestion, not saved/).parentElement?.textContent)
      .toContain("Consider reteach or small-group support");
    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0].followUpNotes).toEqual([]);
  });

  it("saves the follow-up exactly as the teacher wrote it", async () => {
    const onConfirm = renderPanel("@Mary struggled with multiplying fractions");
    fireEvent.click(screen.getByRole("button", { name: "Add follow-up" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Follow-up" }), {
      target: { value: "Check in Monday, then regroup" },
    });
    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0].followUpNotes).toEqual([
      "Check in Monday, then regroup",
    ]);
  });

  it("replaces approval with the next step for an unmatched student", async () => {
    const onConfirm = renderPanel("@jermey finished one paragraph");
    expect(screen.getByRole("heading", { name: "Who is @jermey?" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();
    expect(screen.getByText("finished one paragraph")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Choose a student" }));
    const match = screen.getByRole("button", { name: "Jeremy · Math" });
    expect(document.activeElement).toBe(match);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(match);
    expect(screen.getByRole("heading", { name: "Jeremy" })).toBeTruthy();
    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0].rosterStudentId).toBe(
      "student_jeremy"
    );
  });

  it("offers search and adding a student when no one is a likely match", () => {
    renderPanel("@Stacy finished one paragraph");
    expect(screen.queryByText("Did you mean")).toBeNull();
    expect(screen.getByRole("combobox", { name: "Find on your roster" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Add @stacy as a new student/i })
    ).toBeTruthy();
  });

  it("lets the teacher move a matched draft to a different student", async () => {
    const onConfirm = renderPanel("@Mary finished one paragraph");
    fireEvent.click(screen.getByRole("button", { name: "Change student" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep student" }));
    expect(
      screen.queryByRole("combobox", { name: "Choose roster student" })
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Change student" }));
    const search = screen.getByRole("combobox", { name: "Choose roster student" });
    fireEvent.change(search, { target: { value: "jer" } });
    fireEvent.keyDown(search, { key: "Enter" });

    expect(screen.getByRole("heading", { name: "Jeremy" })).toBeTruthy();
    expect(latestReview()).toMatchObject({ student: roster[1], blocker: null });
    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0]).toMatchObject({
      rosterStudentId: "student_jeremy",
      summary: expect.stringMatching(/^Jeremy/),
    });
  });

  it("cannot approve for the original student while a change is unfinished", async () => {
    const onConfirm = renderPanel("@Mary finished one paragraph");
    fireEvent.click(screen.getByRole("button", { name: "Change student" }));

    const search = screen.getByRole("combobox", { name: "Choose roster student" });
    fireEvent.change(search, { target: { value: "someone not listed" } });
    fireEvent.keyDown(search, { key: "Enter" });

    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();
    expect(screen.queryByText(/Saves to Mary/)).toBeNull();
    expect(latestReview().preview.attention).toBe("Changing student");
    const next = screen.getByRole("button", { name: "Choose a student" });
    next.focus();
    fireEvent.click(next);
    expect(document.activeElement).toBe(search);
    expect(onConfirm).not.toHaveBeenCalled();

    // Escape keeps the student, and is handled so it does not also close review.
    expect(fireEvent.keyDown(search, { key: "Escape" })).toBe(false);
    approve();
    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0].rosterStudentId).toBe(
      "student_mary"
    );
  });

  it("asks again, and never falls back, when the chosen student leaves the roster", () => {
    const panel = (rosterStudents: typeof roster) => (
      <PanelHarness
        capture="@Mary finished one paragraph"
        rosterStudents={rosterStudents}
      />
    );
    const { rerender } = render(panel(roster));
    fireEvent.click(screen.getByRole("button", { name: "Change student" }));
    const search = screen.getByRole("combobox", { name: "Choose roster student" });
    fireEvent.change(search, { target: { value: "jer" } });
    fireEvent.keyDown(search, { key: "Enter" });
    expect(screen.getByRole("button", { name: "Approve and save" })).toBeTruthy();

    rerender(panel([roster[0]]));
    expect(
      screen.getByRole("heading", { name: "Choose the student again" })
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();
  });

  it("reports what a queued draft still needs", () => {
    renderPanel("@Mary struggled with fractions #math");
    expect(latestReview()).toMatchObject({
      student: roster[0],
      preview: {
        note: "struggled with fractions #math",
        filing: "Academic check-in · fractions · struggling · #math",
        attention: "",
      },
    });

    fireEvent.change(screen.getByLabelText("Evidence date"), {
      target: { value: "2026-05-31" },
    });
    expect(latestReview().preview.attention).toBe("Needs a date");
    fireEvent.click(screen.getByRole("button", { name: "Fix the date" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Evidence date"));
    fireEvent.click(screen.getByRole("button", { name: "Undo change to date" }));

    editNote("  ");
    expect(latestReview().preview).toMatchObject({
      note: "Evidence note needed.",
      attention: "Needs a note",
    });
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();
  });

  it("saves photo-only evidence after the teacher chooses one student", async () => {
    const onConfirm = renderPanel("", { photoState: "ready" });
    expect(screen.getByRole("heading", { name: "Who is this about?" })).toBeTruthy();
    const search = screen.getByRole("combobox", { name: "Choose roster student" });
    fireEvent.change(search, { target: { value: "mary" } });
    fireEvent.keyDown(search, { key: "Enter" });
    approve();

    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    expect(vi.mocked(onConfirm).mock.calls[0][0]).toMatchObject({
      rosterStudentId: "student_mary",
      evidenceNote: undefined,
      summary: undefined,
      evidenceType: undefined,
      tags: [],
    });
  });

  it("reads a note added to a photo only when asked", () => {
    renderPanel("@Mary", { photoState: "ready" });
    editNote("solved two step equations with one prompt");
    expect(screen.getByRole("button", { name: "Choose a type" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Use new reading" }));
    expect(screen.getByLabelText("Evidence type")).toHaveProperty(
      "value",
      "Academic check-in"
    );
    expect(screen.getByRole("button", { name: "Approve and save" })).toBeTruthy();
  });

  it("withholds approval while the photo is on another device", () => {
    renderPanel("@Mary struggled with fractions", {
      photoState: "elsewhere",
      photo: <p>Photo needs attention</p>,
    });
    expect(screen.queryByRole("button", { name: "Approve and save" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Go to the photo" }));
    expect(document.activeElement?.textContent).toBe("Photo needs attention");
  });

  it("keeps every correction when saving fails, then reports the approved record", async () => {
    const onSaved = vi.fn();
    const onConfirm = vi
      .fn<PanelProps["onConfirm"]>()
      .mockResolvedValueOnce({ success: false, error: "Could not save." })
      .mockResolvedValueOnce({
        success: true,
        evidenceId: "evidence_1",
        isFirstWorkspaceEvidence: true,
      });
    renderPanel("@Mary struggled with fractions", { onConfirm, onSaved });
    fireEvent.change(screen.getByLabelText("Evidence type"), {
      target: { value: "Progress monitoring" },
    });

    approve();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Could not save.");
    await waitFor(() => expect(document.activeElement).toBe(alert));
    expect(screen.getByLabelText("Evidence type")).toHaveProperty(
      "value",
      "Progress monitoring"
    );

    approve();
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ isFirstWorkspaceEvidence: true }),
      roster[0]
    );
    expect(onConfirm.mock.calls[1][0].evidenceType).toBe("Progress monitoring");
  });
});
