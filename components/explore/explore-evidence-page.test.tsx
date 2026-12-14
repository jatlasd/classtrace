// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  runExploreEvidenceQuery: vi.fn(),
  runExploreReportQuery: vi.fn(),
  runExploreSupportingEvidenceQuery: vi.fn(),
}));

vi.mock("@/actions/explore-evidence", () => ({
  runExploreEvidenceQuery: mocks.runExploreEvidenceQuery,
  runExploreReportQuery: mocks.runExploreReportQuery,
  runExploreSupportingEvidenceQuery: mocks.runExploreSupportingEvidenceQuery,
}));
vi.mock("@/components/evidence/evidence-photo", () => ({
  EvidencePhoto: ({ evidenceId }: { evidenceId: string }) => <div>Photo for {evidenceId}</div>,
}));

import { ExploreEvidencePage } from "@/components/explore/explore-evidence-page";
import {
  DEFAULT_EXPLORE_QUERY,
  type ExploreQueryResults,
} from "@/lib/evidence/explore-evidence-contract";

const record = {
  id: "evidence_1",
  rosterStudentId: "student_mary",
  studentDisplayName: "Mary",
  studentMentionHandle: "mary",
  classGroupName: "Reading Support",
  evidenceDate: "2026-06-16T16:00:00.000Z",
  evidenceNote: "used a reading strategy independently",
  summary: "Mary · reading · independent",
  evidenceType: "Academic check-in",
  hasPhoto: false,
  topic: "reading",
  performance: "independent",
  tags: ["reading", "independent"],
  followUpNeeded: false,
  validatedAt: "2026-06-16T16:05:00.000Z",
  createdAt: "2026-06-16T16:06:00.000Z",
};

const evidenceResults: ExploreQueryResults = {
  view: "evidence",
  counts: { evidence: 1, students: 1 },
  records: [record],
  page: 1,
  hasNewer: false,
  hasOlder: false,
};

const studentResults: ExploreQueryResults = {
  view: "students",
  counts: { evidence: 3, students: 1 },
  students: [
    {
      id: "student_mary",
      displayName: "Mary",
      mentionHandle: "mary",
      classGroupName: "Reading Support",
      matchingEvidenceCount: 3,
    },
  ],
  page: 1,
  hasNewer: false,
  hasOlder: false,
};

const options = {
  students: [
    {
      id: "student_mary",
      label: "Mary",
      description: "@mary · Reading Support",
    },
    {
      id: "student_jeremy",
      label: "Jeremy",
      description: "@jeremy · Math Support",
    },
  ],
  classes: [
    { id: "class_reading", label: "Reading Support" },
    {
      id: "class_prior",
      label: "Prior Reading Group",
      description: "Archived class",
    },
  ],
  tags: [
    { id: "reading", label: "#reading" },
    { id: "independent", label: "#independent" },
    { id: "fractions", label: "#fractions" },
  ],
  topics: [
    { id: "Decimal addition", label: "Decimal addition" },
    { id: "reading", label: "reading" },
  ],
};

function renderPage(initialResults: ExploreQueryResults = evidenceResults) {
  const rendered = render(
    <ExploreEvidencePage
      initialQuery={{ ...DEFAULT_EXPLORE_QUERY, resultView: initialResults.view }}
      initialResults={initialResults}
      options={options}
    />
  );
  return rendered;
}

function openFilter(label: string) {
  const button = screen.getByRole("button", { name: new RegExp("^Filter by " + label, "i") });
  if (button.getAttribute("aria-expanded") !== "true") fireEvent.click(button);
}

function selectChoice(label: string, search: string) {
  if (!screen.queryByLabelText(label)) openFilter(label);
  const input = screen.getByLabelText(label);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: search } });
  fireEvent.keyDown(input, { key: "Enter" });
}

afterEach(cleanup);

describe("ExploreEvidencePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    mocks.runExploreEvidenceQuery.mockResolvedValue({
      success: true,
      results: evidenceResults,
    });
    mocks.runExploreSupportingEvidenceQuery.mockResolvedValue({
      success: true,
      studentId: "student_mary",
      records: [record],
      page: 1,
      hasNewer: false,
      hasOlder: false,
    });
  });

  it("adds evidence type and topic to the question and the applied query", async () => {
    renderPage();
    selectChoice("Evidence type", "Behavior");
    selectChoice("Topic", "Decimal");

    expect(screen.getByRole("region", { name: "Filter evidence" }).textContent).toContain(
      "as Behavior observation about Decimal addition"
    );
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query).toMatchObject({
      evidenceTypes: ["Behavior observation"],
      topics: ["Decimal addition"],
    });
    const applied = await screen.findByRole("list", { name: "Applied filters" });
    expect(applied.textContent).toContain("Type: Behavior observation");
    expect(applied.textContent).toContain("Topic: Decimal addition");
  });

  it("prints only the applied question and returns to the same results", async () => {
    const jeremyRecord = {
      ...record,
      id: "evidence_2",
      rosterStudentId: "student_jeremy",
      studentDisplayName: "Jeremy",
      studentMentionHandle: "jeremy",
      evidenceNote: "lined up place values after a prompt",
    };
    mocks.runExploreReportQuery.mockResolvedValue({
      success: true,
      records: [jeremyRecord, record],
      totalCount: 340,
    });
    render(
      <ExploreEvidencePage
        initialQuery={{
          ...DEFAULT_EXPLORE_QUERY,
          classIds: ["class_reading"],
          tags: { includeAny: [], includeAll: ["reading", "independent"], exclude: [] },
        }}
        initialResults={evidenceResults}
        options={options}
      />
    );

    openFilter("Student");
    selectChoice("Student", "Mary");
    expect(
      (screen.getByRole("button", { name: "Print report" }) as HTMLButtonElement).disabled
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Remove Mary" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByRole("button", { name: "Print report" }));
    await screen.findByRole("heading", { level: 1, name: "Evidence report" });
    expect(mocks.runExploreReportQuery.mock.calls[0][0].query).toMatchObject({
      classIds: ["class_reading"],
      studentIds: [],
    });
    expect(
      screen.getByText(
        "Evidence for any student in Reading Support tagged #reading and #independent from all time."
      )
    ).toBeTruthy();
    expect(screen.getByText(/Showing the first 2 of 340 matching entries/)).toBeTruthy();
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)
    ).toEqual(expect.arrayContaining(["Jeremy", "Mary"]));
    expect((screen.getByRole("radio", { name: "Student" }) as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Back to results" }));
    expect(screen.getByRole("heading", { name: "Matching evidence" })).toBeTruthy();
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
  });

  it("names the student in a report even when only one student matches", async () => {
    mocks.runExploreReportQuery.mockResolvedValue({
      success: true,
      records: [record],
      totalCount: 1,
    });
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Print report" }));
    await screen.findByRole("heading", { level: 1, name: "Evidence report" });

    expect((screen.getByRole("radio", { name: "Student" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("heading", { level: 3, name: "Mary" })).toBeTruthy();
    const summary = screen.getByRole("region", { name: "Summary" });
    expect(within(summary).getByText("Students").nextSibling?.textContent).toBe("1");

    fireEvent.click(screen.getByRole("radio", { name: "Date" }));
    expect(
      screen.getByRole("checkbox", { name: "Include Mary entry from June 16, 2026" })
    ).toBeTruthy();
    expect(screen.getByText("Mary", { selector: "p" })).toBeTruthy();
  });

  it("shows a safe error when the report cannot be prepared", async () => {
    mocks.runExploreReportQuery.mockResolvedValue({
      success: false,
      error: "We could not prepare this report. Try again.",
    });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Print report" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "We could not prepare this report. Try again."
    );
    expect(screen.queryByRole("heading", { name: "Evidence report" })).toBeNull();
  });

  it("starts with evidence and keeps filtering optional", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Explore" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Filter by student/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Filter by tags/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Filter by date/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "All evidence" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Evidence" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(screen.queryByRole("region", { name: "Filter evidence" })).toBeNull();
    expect(screen.getByText(/record/, { selector: "p[aria-live]" }).textContent).toContain(
      "1 record"
    );
    expect(screen.getByText("used a reading strategy independently")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mary" }).getAttribute("href")).toBe(
      "/app/students/student_mary"
    );
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
  });

  it("shows one category at a time and keeps the other selections in the preview", () => {
    renderPage();
    openFilter("Class");
    expect(screen.getByText("Archived class")).toBeTruthy();
    selectChoice("Class at capture", "Prior");
    openFilter("Date");
    expect(screen.queryByLabelText("Class at capture")).toBeNull();
    expect(screen.getByRole("radio", { name: "All time" })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Last 7 days" }));
    openFilter("Photo");
    expect(screen.getByRole("region", { name: "Filter evidence" }).textContent).toContain(
      "in Prior Reading Group from the last 7 days"
    );
    expect(screen.getByText(/Evidence must match every filter/)).toBeTruthy();
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
  });

  it("lets keyboard users search, select, and remove a student without querying until requested", async () => {
    renderPage();

    openFilter("Student");
    const studentInput = screen.getByLabelText("Student");
    studentInput.focus();
    fireEvent.change(studentInput, { target: { value: "Mar" } });
    expect(screen.getByRole("option", { name: /Mary/ })).toBeTruthy();
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();

    fireEvent.keyDown(studentInput, { key: "Enter" });
    expect(screen.getByRole("button", { name: "Remove Mary" })).toBeTruthy();
    expect(screen.getByRole("listbox", { name: "Student choices" })).toBeTruthy();
    expect(document.activeElement).toBe(studentInput);
    expect(screen.getByRole("button", { name: "Update results" })).toBeTruthy();
    expect(screen.getByText("Unapplied changes")).toBeTruthy();
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();

    fireEvent.click(studentInput);
    expect(screen.getByRole("listbox", { name: "Student choices" })).toBeTruthy();
    fireEvent.keyDown(studentInput, { key: "Escape" });

    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query.studentIds).toEqual([
      "student_mary",
    ]);

    openFilter("Student");
    fireEvent.click(screen.getByRole("button", { name: "Remove Mary" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Student"));
  });

  it.each([
    [/^Filter by student/, "Student"],
    [/^Filter by tags/, "Tags"],
    [/^Filter by date/, "All time"],
  ])("opens %s at the relevant field without applying filters", async (shortcut, label) => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: shortcut }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(label)));
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
  });

  it("opens and closes choices from the dropdown arrow and preserves selections", () => {
    renderPage();
    openFilter("Student");
    expect(screen.getByRole("listbox", { name: "Student choices" })).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: /Mary/ }));
    expect(screen.getByRole("button", { name: "Remove Mary" })).toBeTruthy();
    expect(screen.getByLabelText("Student").getAttribute("placeholder")).toBe("Add another…");
    fireEvent.click(screen.getByRole("button", { name: "Hide student choices" }));
    fireEvent.click(screen.getByRole("button", { name: "Show student choices" }));
    expect(screen.getByRole("option", { name: /Jeremy/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide student choices" }));
    expect(screen.queryByRole("listbox", { name: "Student choices" })).toBeNull();
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
  });

  it("treats an unchanged Photo field as unconstrained", async () => {
    renderPage();
    openFilter("Photo");
    fireEvent.click(screen.getByRole("radio", { name: "With a photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query.photo).toBe("with");

    await screen.findByRole("list", { name: "Applied filters" });
    openFilter("Photo");
    fireEvent.click(screen.getByRole("radio", { name: "Any evidence" }));
    expect(screen.getByRole("button", { name: "Update results" })).toBeTruthy();
    expect(screen.queryByLabelText("Photo is")).toBeNull();
  });

  it("does not ask how tags match until two tags are selected", () => {
    renderPage();
    selectChoice("Tags", "read");
    expect(screen.queryByRole("radio", { name: "All of these tags" })).toBeNull();
    expect(screen.getByRole("button", { name: "Also any of these tags…" })).toBeTruthy();
  });

  it("defaults two tags to all-of matching and does not query until requested", async () => {
    renderPage();
    selectChoice("Tags", "read");
    selectChoice("Tags", "ind");

    const allRadio = screen.getByRole("radio", { name: "All of these tags" }) as HTMLInputElement;
    expect(allRadio.checked).toBe(true);
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query.tags).toEqual({
      includeAny: [],
      includeAll: ["reading", "independent"],
      exclude: [],
    });
  });

  it("sends include-any when the teacher chooses any-of matching", async () => {
    renderPage();
    selectChoice("Tags", "read");
    selectChoice("Tags", "ind");
    fireEvent.click(screen.getByRole("radio", { name: "Any of these tags" }));
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query.tags).toEqual({
      includeAny: ["reading", "independent"],
      includeAll: [],
      exclude: [],
    });
  });

  it("keeps exclude off-stage until Without is opened", async () => {
    renderPage();
    expect(screen.queryByLabelText("Without tags")).toBeNull();
    openFilter("Tags");
    fireEvent.click(screen.getByRole("button", { name: "Exclude tags…" }));

    selectChoice("Without tags", "read");
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query.tags.exclude).toEqual(["reading"]);
  });

  it("collapses Without and returns focus to Tags", () => {
    renderPage();
    openFilter("Tags");
    fireEvent.click(screen.getByRole("button", { name: "Exclude tags…" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove without tags" }));
    expect(screen.queryByLabelText("Without tags")).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText("Tags"));
  });

  it("adds a complementary tag group without changing match mode", async () => {
    renderPage();
    selectChoice("Tags", "read");
    fireEvent.click(screen.getByRole("button", { name: "Also any of these tags…" }));
    selectChoice("Also any of these tags", "ind");

    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query.tags).toEqual({
      includeAny: ["independent"],
      includeAll: ["reading"],
      exclude: [],
    });
  });

  it("locks all/any matching while the extra tag group has values", () => {
    renderPage();
    selectChoice("Tags", "read");
    selectChoice("Tags", "ind");
    fireEvent.blur(screen.getByLabelText("Tags"));
    fireEvent.click(screen.getByRole("button", { name: "Also any of these tags…" }));
    const extraInput = screen.getByLabelText("Also any of these tags");
    fireEvent.focus(extraInput);
    fireEvent.change(extraInput, { target: { value: "frac" } });
    fireEvent.click(screen.getByRole("option", { name: "#fractions" }));

    expect(screen.getByRole("button", { name: "Remove #fractions" })).toBeTruthy();
    expect(
      (screen.getByRole("radio", { name: "All of these tags" }) as HTMLInputElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole("radio", { name: "Any of these tags" }) as HTMLInputElement).disabled
    ).toBe(true);
  });

  it("identifies incomplete date questions and prevents submission", () => {
    renderPage();
    openFilter("Date");
    fireEvent.click(screen.getByRole("radio", { name: "Custom date range" }));

    expect(screen.getByText("Choose both dates before showing results.")).toBeTruthy();
    expect(screen.getByLabelText("Start date").getAttribute("aria-invalid")).toBe("true");
    expect(
      (screen.getByRole("button", { name: "Update results" }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
  });

  it("preserves the last successful results when a query fails and retries the current question", async () => {
    mocks.runExploreEvidenceQuery
      .mockResolvedValueOnce({ success: false, error: "Unable to update results." })
      .mockResolvedValueOnce({ success: true, results: evidenceResults });
    renderPage();
    selectChoice("Student", "Mary");
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Unable to update results.");
    expect(screen.getByText("used a reading strategy independently")).toBeTruthy();
    const retryButton = screen.getByRole("button", {
      name: "Retry",
    }) as HTMLButtonElement;
    await waitFor(() => expect(retryButton.disabled).toBe(false));
    fireEvent.click(retryButton);
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(2));
    expect(mocks.runExploreEvidenceQuery.mock.calls[1][0].query.studentIds).toEqual([
      "student_mary",
    ]);
  });

  it("expands only server-returned supporting evidence for a student", async () => {
    renderPage(studentResults);
    fireEvent.click(screen.getByRole("button", { name: /Show evidence for Mary/ }));

    await waitFor(() =>
      expect(mocks.runExploreSupportingEvidenceQuery).toHaveBeenCalledWith(
        expect.objectContaining({
          query: { ...DEFAULT_EXPLORE_QUERY, resultView: "students" },
          studentId: "student_mary",
          page: 1,
        })
      )
    );
    expect(screen.getByText("used a reading strategy independently")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Hide evidence for Mary/ }).getAttribute("aria-expanded")
    ).toBe("true");
  });

  it("shows the class at capture for a transfer and retries the requested supporting page", async () => {
    mocks.runExploreSupportingEvidenceQuery
      .mockResolvedValueOnce({
        success: true,
        studentId: "student_mary",
        records: [{ ...record, classGroupName: "Prior Reading Group", hasPhoto: true }],
        page: 1,
        hasNewer: false,
        hasOlder: true,
      })
      .mockResolvedValueOnce({ success: false, error: "Unable to load this page." });
    renderPage(studentResults);
    fireEvent.click(screen.getByRole("button", { name: /Show evidence for Mary/ }));
    expect(await screen.findByText("Class at capture: Prior Reading Group")).toBeTruthy();
    expect(screen.getAllByText("Photo for evidence_1")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Older" }));
    const retry = await screen.findByRole("button", { name: "Retry" }) as HTMLButtonElement;
    await waitFor(() => expect(retry.disabled).toBe(false));
    fireEvent.click(retry);
    await waitFor(() => expect(mocks.runExploreSupportingEvidenceQuery).toHaveBeenCalledTimes(3));
    expect(mocks.runExploreSupportingEvidenceQuery.mock.calls[2][0]).toMatchObject({
      studentId: "student_mary",
      page: 2,
    });
  });

  it("prevents duplicate submission while a question is pending", async () => {
    let resolveQuery:
      ((value: { success: true; results: ExploreQueryResults }) => void) | undefined;
    mocks.runExploreEvidenceQuery.mockReturnValue(
      new Promise((resolve) => {
        resolveQuery = resolve;
      })
    );
    renderPage();
    selectChoice("Student", "Mary");

    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    expect(
      (
        screen.getByRole("button", {
          name: "Updating results…",
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Updating results…" }));
    expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveQuery?.({ success: true, results: evidenceResults });
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Filter evidence" })).toBeNull()
    );
  });

  it("uses distinct empty states for no saved evidence and no matches", () => {
    const emptyResults: ExploreQueryResults = {
      view: "evidence",
      counts: { evidence: 0, students: 0 },
      records: [],
      page: 1,
      hasNewer: false,
      hasOlder: false,
    };
    const { rerender } = render(
      <ExploreEvidencePage
        initialQuery={DEFAULT_EXPLORE_QUERY}
        initialResults={emptyResults}
        options={options}
      />
    );
    expect(screen.getByRole("heading", { name: "No saved evidence yet." })).toBeTruthy();

    rerender(
      <ExploreEvidencePage
        key="filtered-empty"
        initialQuery={{
          ...DEFAULT_EXPLORE_QUERY,
          tags: { ...DEFAULT_EXPLORE_QUERY.tags, includeAll: ["reading"] },
        }}
        initialResults={emptyResults}
        options={options}
      />
    );
    expect(
      screen.getByRole("heading", { name: "No evidence matches these filters." })
    ).toBeTruthy();
  });

  it("keeps draft filters separate when changing the result view", async () => {
    mocks.runExploreEvidenceQuery.mockResolvedValue({ success: true, results: studentResults });
    renderPage();
    selectChoice("Student", "Mary");
    fireEvent.click(screen.getByRole("button", { name: "By student" }));
    await screen.findByRole("heading", { name: "Students with evidence" });
    await screen.findByRole("button", { name: "Update results" });
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query).toEqual({
      ...DEFAULT_EXPLORE_QUERY,
      resultView: "students",
    });
    expect(screen.getByRole("button", { name: "Remove Mary" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Filters changed");
    expect(screen.queryByRole("list", { name: "Applied filters" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(2));
    expect(mocks.runExploreEvidenceQuery.mock.calls[1][0].query).toEqual({
      ...DEFAULT_EXPLORE_QUERY,
      resultView: "students",
      studentIds: ["student_mary"],
    });
    expect((await screen.findByRole("list", { name: "Applied filters" })).textContent).toContain(
      "Student: Mary"
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Students with evidence" })
      )
    );
  });

  it("can close and reopen unfinished filters without losing edits", () => {
    renderPage();
    selectChoice("Tags", "read");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "Filter evidence" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Filter by tags/ }));
    expect(screen.getByRole("button", { name: "Update results" })).toBeTruthy();
    openFilter("Tags");
    expect(screen.getByRole("button", { name: "Remove #reading" })).toBeTruthy();
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
  });

  it("clears every filter while retaining student view and waits for explicit application", async () => {
    mocks.runExploreEvidenceQuery.mockResolvedValue({ success: true, results: studentResults });
    render(
      <ExploreEvidencePage
        initialQuery={{
          ...DEFAULT_EXPLORE_QUERY,
          resultView: "students",
          studentIds: ["student_mary"],
          classIds: ["class_reading"],
          date: { rule: "last7" },
          photo: "with",
          tags: { includeAll: ["reading"], includeAny: ["independent"], exclude: ["fractions"] },
        }}
        initialResults={studentResults}
        options={options}
      />
    );
    openFilter("Student");
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.queryByRole("button", { name: "Remove Mary" })).toBeNull();
    expect(screen.queryByLabelText("Without tags")).toBeNull();
    expect(screen.getByText(/Evidence for any student from all time/)).toBeTruthy();
    expect(screen.getByRole("list", { name: "Applied filters" }).textContent).toContain(
      "Student: Mary"
    );
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query).toEqual({
      ...DEFAULT_EXPLORE_QUERY,
      resultView: "students",
    });
    await waitFor(() => expect(screen.queryByRole("list", { name: "Applied filters" })).toBeNull());
  });

  it("paginates the applied evidence without applying unfinished filters", async () => {
    renderPage({ ...evidenceResults, hasOlder: true });
    selectChoice("Student", "Mary");
    fireEvent.click(screen.getByRole("button", { name: "Older" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0]).toEqual(
      expect.objectContaining({ query: DEFAULT_EXPLORE_QUERY, page: 2 })
    );
    expect(screen.getByRole("button", { name: "Remove Mary" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Update results" })).toBeTruthy();
  });

  it("can discard changes after closing the editor without querying or losing applied results", async () => {
    renderPage();
    selectChoice("Student", "Mary");
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    const applied = await screen.findByRole("list", { name: "Applied filters" });
    const student = within(applied).getByRole("button", {
      name: "Student: Mary",
    }) as HTMLButtonElement;
    await waitFor(() => expect(student.disabled).toBe(false));
    fireEvent.click(student);
    fireEvent.click(screen.getByRole("button", { name: "Remove Mary" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Undo changes" }));
    expect(screen.queryByRole("button", { name: "Update results" })).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Print report" }) as HTMLButtonElement).disabled
    ).toBe(false);
    openFilter("Student");
    expect(screen.getByRole("button", { name: "Remove Mary" })).toBeTruthy();
    expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1);
  });

  it("keeps incomplete dates recoverable across categories and after closing", () => {
    renderPage();
    openFilter("Date");
    fireEvent.click(screen.getByRole("radio", { name: "Exact date" }));
    openFilter("Tags");
    expect(
      (screen.getByRole("button", { name: "Update results" }) as HTMLButtonElement).disabled
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Finish date" }));
    expect(screen.getByLabelText("Choose date").getAttribute("aria-invalid")).toBe("true");
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
  });

  it("uses alphabetical pagination for student groups", async () => {
    mocks.runExploreEvidenceQuery.mockResolvedValue({ success: true, results: studentResults });
    renderPage({ ...studentResults, hasOlder: true });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        query: { ...DEFAULT_EXPLORE_QUERY, resultView: "students" },
        page: 2,
      })
    );
  });

  it("does not submit the filter form when a search has no selectable option", () => {
    renderPage();
    openFilter("Student");
    const input = screen.getByRole("combobox", { name: "Student" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "no matching student" } });
    expect(screen.getByText("No available students match.")).toBeTruthy();
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    expect(mocks.runExploreEvidenceQuery).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("associates invalid date ranges with the inputs and submits valid dates unchanged", async () => {
    renderPage();
    openFilter("Date");
    fireEvent.click(screen.getByRole("radio", { name: "Custom date range" }));
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-09-02" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-09-01" } });
    const errorId = screen.getByLabelText("End date").getAttribute("aria-describedby");
    expect(document.getElementById(errorId!)?.textContent).toContain(
      "start date must be on or before"
    );
    expect(
      (screen.getByRole("button", { name: "Update results" }) as HTMLButtonElement).disabled
    ).toBe(true);
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-09-02" } });
    fireEvent.click(screen.getByRole("button", { name: "Update results" }));
    await waitFor(() => expect(mocks.runExploreEvidenceQuery).toHaveBeenCalledTimes(1));
    expect(mocks.runExploreEvidenceQuery.mock.calls[0][0].query.date).toEqual({
      rule: "range",
      startDate: "2026-09-02",
      endDate: "2026-09-02",
    });
  });
});
