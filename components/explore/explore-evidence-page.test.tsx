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

const emptyResults: ExploreQueryResults = {
  ...evidenceResults,
  counts: { evidence: 0, students: 0 },
  records: [],
};

/** Each test is a different teacher, because the page remembers a search. */
let workspaceId = "";
let teachers = 0;

function renderPage(initialResults: ExploreQueryResults = evidenceResults) {
  return render(
    <ExploreEvidencePage
      workspaceId={workspaceId}
      initialResults={initialResults}
      options={options}
    />
  );
}

const searchBox = () =>
  screen.getByRole("textbox", { name: "Search saved evidence" });

const type = (text: string) =>
  fireEvent.change(searchBox(), { target: { value: text } });

function choose(filter: string, choice: string) {
  const name = `Filter by ${filter.toLowerCase()}`;
  if (!screen.queryByRole("dialog", { name })) {
    fireEvent.click(
      within(screen.getByRole("group", { name: "Filters" })).getByRole("button", {
        name: new RegExp(`^${filter}`),
      })
    );
  }
  fireEvent.click(
    within(screen.getByRole("dialog", { name })).getByLabelText(
      new RegExp(`^${choice}`)
    )
  );
}

/** Lets a typing pause and the search after it finish. */
async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
}

const searches = () =>
  mocks.runExploreEvidenceQuery.mock.calls.map(([input]) => input);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ExploreEvidencePage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.clearAllMocks();
    workspaceId = `workspace_${(teachers += 1)}`;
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

  it("opens on all evidence without asking the server again", async () => {
    renderPage();
    await settle();

    expect(screen.getByRole("heading", { name: "All evidence" })).toBeTruthy();
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
    expect(searches()).toEqual([]);
  });

  it("searches once typing pauses, and marks the words it found", async () => {
    renderPage();
    type("read");
    type("reading strategy");
    expect(searches()).toEqual([]);

    await settle();

    expect(searches()).toHaveLength(1);
    expect(searches()[0]).toMatchObject({
      query: { ...DEFAULT_EXPLORE_QUERY, text: "reading strategy" },
      page: 1,
    });
    expect(
      [...document.querySelectorAll("mark")].map((mark) => mark.textContent)
    ).toEqual(["reading", "strategy"]);
    expect(screen.getByRole("heading", { name: "Matching evidence" })).toBeTruthy();
  });

  it("searches at once on Enter instead of waiting for the pause", async () => {
    renderPage();
    type("reading");
    fireEvent.keyDown(searchBox(), { key: "Enter" });
    expect(searches()).toHaveLength(1);

    await settle();
    expect(searches()).toHaveLength(1);
  });

  it("offers a filter for what is typed and swaps the words for it", async () => {
    renderPage();
    type("mar");
    fireEvent.click(screen.getByRole("button", { name: /^Mary\s*student$/ }));
    await settle();

    expect(searches()).toHaveLength(1);
    expect(searches()[0].query).toEqual({
      ...DEFAULT_EXPLORE_QUERY,
      studentIds: ["student_mary"],
    });
    expect(searchBox()).toHaveProperty("value", "");
    expect(screen.getByRole("button", { name: /^Student:\s*Mary$/ })).toBeTruthy();
  });

  it("applies each filter as it is chosen and shows it on its button", async () => {
    renderPage();
    choose("Student", "Mary");
    choose("Type", "Academic check-in");
    choose("Topic", "reading");
    choose("Class", "Prior Reading Group");
    fireEvent.click(screen.getByRole("button", { name: "Has a photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Has a follow-up" }));
    await settle();

    expect(searches()).toHaveLength(6);
    expect(searches().at(-1).query).toEqual({
      ...DEFAULT_EXPLORE_QUERY,
      studentIds: ["student_mary"],
      evidenceTypes: ["Academic check-in"],
      topics: ["reading"],
      classIds: ["class_prior"],
      withPhoto: true,
      withFollowUp: true,
    });
    for (const name of [
      /^Student:\s*Mary$/,
      /^Type:\s*Academic check-in$/,
      /^Topic:\s*reading$/,
      /^Class:\s*Prior Reading Group$/,
    ]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    expect(
      screen.getByRole("button", { name: "Has a photo" }).getAttribute("aria-pressed")
    ).toBe("true");
  });

  it("asks whether all or any tags have to match only once there are two", async () => {
    renderPage();
    choose("Tags", "#reading");
    expect(screen.queryByRole("radio", { name: /any/i })).toBeNull();
    choose("Tags", "#independent");
    await settle();
    expect(searches().at(-1).query).toMatchObject({
      tags: ["reading", "independent"],
      tagMatch: "all",
    });

    fireEvent.click(screen.getByRole("radio", { name: /any/i }));
    await settle();
    expect(searches().at(-1).query).toMatchObject({ tagMatch: "any" });
  });

  it("clears one filter from its own list", async () => {
    renderPage();
    choose("Student", "Mary");
    fireEvent.click(screen.getByRole("button", { name: "Has a photo" }));
    choose("Student", "Jeremy");
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Clear" })
    );
    await settle();

    expect(searches().at(-1).query).toEqual({
      ...DEFAULT_EXPLORE_QUERY,
      withPhoto: true,
    });
  });

  it("closes a filter with Escape, Done, or a press elsewhere, and returns focus", () => {
    renderPage();
    const trigger = screen.getByRole("button", { name: "Student" });

    fireEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByLabelText(/^Mary/));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("starts a date range from dates that work, and waits while they do not", async () => {
    vi.setSystemTime(new Date("2026-06-16T16:00:00.000Z"));
    renderPage();
    choose("Date", "Choose dates");
    await settle();
    expect(searches().at(-1).query.date).toEqual({
      rule: "range",
      startDate: "2026-05-18",
      endDate: "2026-06-16",
    });

    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "2026-06-20" },
    });
    await settle();
    expect(searches()).toHaveLength(1);
    expect(screen.getByLabelText("From").getAttribute("aria-invalid")).toBe("true");
    expect(
      screen.getByText("The first date must be on or before the last.")
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Print report" })).toHaveProperty(
      "disabled",
      true
    );

    fireEvent.change(screen.getByLabelText("To"), {
      target: { value: "2026-06-30" },
    });
    await settle();
    expect(searches().at(-1).query.date).toEqual({
      rule: "range",
      startDate: "2026-06-20",
      endDate: "2026-06-30",
    });
  });

  it("clears everything at once but keeps the view", async () => {
    mocks.runExploreEvidenceQuery.mockResolvedValue({
      success: true,
      results: studentResults,
    });
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "By student" }));
    type("reading");
    fireEvent.click(screen.getByRole("button", { name: "Has a photo" }));
    await settle();

    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await settle();

    expect(searches().at(-1).query).toEqual({
      ...DEFAULT_EXPLORE_QUERY,
      resultView: "students",
    });
    expect(searchBox()).toHaveProperty("value", "");
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Students with evidence" })
    );
  });

  it("only shows the answer to the latest search", async () => {
    const first = Promise.withResolvers<unknown>();
    mocks.runExploreEvidenceQuery.mockReturnValueOnce(first.promise);
    renderPage();
    choose("Student", "Mary");
    choose("Student", "Jeremy");
    await settle();
    await act(async () =>
      first.resolve({
        success: true,
        results: {
          ...evidenceResults,
          records: [{ ...record, evidenceNote: "an answer that came late" }],
        },
      })
    );

    expect(screen.queryByText("an answer that came late")).toBeNull();
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
  });

  it.each(["failure result", "lost connection"])(
    "keeps the last results after a %s and tries the same search again",
    async (failure) => {
      if (failure === "failure result") {
        mocks.runExploreEvidenceQuery.mockResolvedValueOnce({
          success: false,
          error: "We could not update these results.",
        });
      } else {
        mocks.runExploreEvidenceQuery.mockRejectedValueOnce(new TypeError("offline"));
      }
      renderPage();
      choose("Topic", "reading");
      await settle();

      const alert = screen.getByRole("alert");
      expect(alert.textContent).toMatch(/^We could not/);
      expect(screen.getByText(record.evidenceNote)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Print report" })).toHaveProperty(
        "disabled",
        true
      );

      fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
      await settle();
      expect(searches()[1]).toMatchObject({ query: { topics: ["reading"] }, page: 1 });
      expect(screen.queryByRole("alert")).toBeNull();
    }
  );

  it("explains a search that finds nothing and can undo it", async () => {
    mocks.runExploreEvidenceQuery.mockResolvedValueOnce({
      success: true,
      results: emptyResults,
    });
    renderPage();
    type("zebra");
    await settle();

    expect(screen.getByRole("heading", { name: "Nothing matches" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show everything" }));
    await settle();
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
  });

  it("points a teacher with no evidence to Capture, without filters to puzzle over", () => {
    renderPage(emptyResults);

    expect(
      screen.getByRole("link", { name: "Write a note" }).getAttribute("href")
    ).toBe("/app/feed");
    expect(screen.queryByRole("group", { name: "Filters" })).toBeNull();
  });

  it("pages through the current search and moves focus to the new results", async () => {
    mocks.runExploreEvidenceQuery
      .mockResolvedValueOnce({
        success: true,
        results: { ...evidenceResults, hasOlder: true },
      })
      .mockResolvedValueOnce({
        success: true,
        results: { ...evidenceResults, page: 2, hasNewer: true },
      });
    renderPage();
    choose("Student", "Mary");
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Older" }));
    await settle();

    expect(searches()[1]).toMatchObject({
      query: { studentIds: ["student_mary"] },
      page: 2,
    });
    expect(screen.getByText("Page 2")).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Matching evidence" })
    );
  });

  it("names student pages by order, because they are alphabetical", () => {
    renderPage({ ...studentResults, hasOlder: true });
    expect(screen.getByRole("button", { name: "Next" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Older" })).toBeNull();
  });

  it("brings a search back after a student page, but only for the same teacher", async () => {
    const first = renderPage();
    type("reading");
    choose("Student", "Mary");
    await settle();
    first.unmount();

    const second = renderPage();
    expect(searchBox()).toHaveProperty("value", "reading");
    await settle();
    expect(searches().at(-1).query).toMatchObject({
      text: "reading",
      studentIds: ["student_mary"],
    });
    expect(window.location.search).toBe("");
    second.unmount();

    workspaceId = "workspace_someone_else";
    renderPage();
    expect(searchBox()).toHaveProperty("value", "");
  });

  it("opens a student's matching evidence once and keeps it when closed", async () => {
    renderPage(studentResults);
    const name = /evidence for Mary, 3 records$/;
    fireEvent.click(screen.getByRole("button", { name }));
    await settle();

    expect(mocks.runExploreSupportingEvidenceQuery).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        query: DEFAULT_EXPLORE_QUERY,
        studentId: "student_mary",
        page: 1,
      })
    );
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name }));
    expect(screen.queryByText(record.evidenceNote)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name }));
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
    expect(mocks.runExploreSupportingEvidenceQuery).toHaveBeenCalledOnce();
  });

  it("shows the class at capture for a transfer and retries the page that failed", async () => {
    mocks.runExploreSupportingEvidenceQuery
      .mockResolvedValueOnce({
        success: true,
        studentId: "student_mary",
        records: [
          { ...record, classGroupName: "Prior Reading Group", hasPhoto: true },
        ],
        page: 1,
        hasNewer: false,
        hasOlder: true,
      })
      .mockResolvedValueOnce({ success: false, error: "Unable to load this page." });
    renderPage(studentResults);
    fireEvent.click(screen.getByRole("button", { name: /Show evidence for Mary/ }));
    expect(
      await screen.findByText("Class at capture: Prior Reading Group")
    ).toBeTruthy();
    expect(screen.getAllByText("Photo for evidence_1")).toHaveLength(1);

    const older = screen.getByRole<HTMLButtonElement>("button", { name: "Older" });
    await waitFor(() => expect(older.disabled).toBe(false));
    fireEvent.click(older);
    expect((await screen.findByRole("alert")).textContent).toContain("Unable to load this page.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(
      mocks.runExploreSupportingEvidenceQuery.mock.calls.map(([{ page }]) => page)
    ).toEqual([1, 2, 2]);
  });

  it("prints the search on screen and returns to the same results", async () => {
    mocks.runExploreReportQuery.mockResolvedValue({
      success: true,
      records: [
        {
          ...record,
          id: "evidence_2",
          rosterStudentId: "student_jeremy",
          studentDisplayName: "Jeremy",
          studentMentionHandle: "jeremy",
          evidenceNote: "lined up place values after a prompt",
        },
        record,
      ],
      totalCount: 340,
    });
    renderPage();
    choose("Class", "Reading Support");
    choose("Tags", "#reading");
    choose("Tags", "#independent");
    expect(screen.getByRole("button", { name: "Print report" })).toHaveProperty(
      "disabled",
      true
    );
    await settle();

    fireEvent.click(screen.getByRole("button", { name: "Print report" }));
    await screen.findByRole("heading", { level: 1, name: "Evidence report" });
    expect(mocks.runExploreReportQuery.mock.calls[0][0].query).toMatchObject({
      classIds: ["class_reading"],
      tags: ["reading", "independent"],
    });
    expect(
      screen.getByText(
        "Evidence for any student in Reading Support tagged #reading and #independent."
      )
    ).toBeTruthy();
    expect(
      screen.getByText(/holds the first 2 of 340 entries/)
    ).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Student" })).toHaveProperty(
      "checked",
      true
    );

    const searchesBefore = searches().length;
    fireEvent.click(screen.getByRole("button", { name: "Back to results" }));
    expect(screen.getByRole("heading", { name: "Matching evidence" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Class:\s*Reading Support$/ })).toBeTruthy();
    expect(searches()).toHaveLength(searchesBefore);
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
    expect(screen.getByRole("heading", { level: 2, name: "Mary" })).toBeTruthy();
    const summary = screen.getByRole("region", { name: "Summary" });
    expect(summary.textContent).toContain("1 student");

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
});
