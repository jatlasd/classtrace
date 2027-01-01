// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  deleteEvidence: vi.fn(),
  runExploreEvidenceQuery: vi.fn(),
  saveValidatedEvidence: vi.fn(),
}));

vi.mock("@/actions/evidence", () => ({
  deleteEvidence: mocks.deleteEvidence,
  saveValidatedEvidence: mocks.saveValidatedEvidence,
}));
vi.mock("@/actions/explore-evidence", () => ({
  runExploreEvidenceQuery: mocks.runExploreEvidenceQuery,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}));

import { StudentQuickJumpProvider } from "@/components/students/student-quick-jump";
import { StudentTimelinePage } from "@/components/students/student-timeline-page";
import {
  studentEvidenceQuery,
  type ExploreEvidenceResults,
} from "@/lib/evidence/explore-evidence-contract";
import { recallSearch, rememberSearch } from "@/lib/evidence/remembered-search";
import type { StudentEvidenceOverview } from "@/lib/evidence/student-evidence-overview";

const student = {
  id: "student_mary",
  displayName: "Mary",
  mentionHandle: "mary",
  classGroupName: "Reading",
  schoolLocalId: "R-104",
};

const record = {
  id: "evidence_1",
  rosterStudentId: student.id,
  studentDisplayName: "Mary",
  studentMentionHandle: "mary",
  evidenceDate: "2026-06-16T14:00:00.000Z",
  evidenceNote: "Used a reading strategy after one prompt.",
  evidenceType: "Academic check-in",
  hasPhoto: false,
  tags: ["reading"],
  followUpNeeded: false,
  validatedAt: "2026-06-16T14:05:00.000Z",
  createdAt: "2026-06-16T14:06:00.000Z",
};

const everything = studentEvidenceQuery(student.id);

function buildOverview(
  overrides: Partial<StudentEvidenceOverview> = {}
): StudentEvidenceOverview {
  return {
    student,
    evidenceCount: 32,
    firstEvidenceDate: "2026-01-05T15:00:00.000Z",
    lastEvidenceDate: "2026-06-16T14:00:00.000Z",
    followUpCount: 2,
    photoCount: 0,
    types: [{ label: "Academic check-in", count: 20 }],
    topics: [{ label: "Reading fluency", count: 9 }],
    tags: [
      { label: "reading", count: 12 },
      { label: "fluency", count: 5 },
    ],
    ...overrides,
  };
}

function buildResults(
  overrides: Partial<ExploreEvidenceResults> & { count?: number } = {}
): ExploreEvidenceResults {
  const { count = 32, ...rest } = overrides;
  return {
    view: "evidence",
    counts: { evidence: count, students: count ? 1 : 0 },
    records: count ? [record] : [],
    page: 1,
    hasNewer: false,
    hasOlder: count > 25,
    ...rest,
  };
}

function page(overview = buildOverview(), results = buildResults()) {
  return (
    <StudentQuickJumpProvider
      students={[
        { ...student, classGroupName: "Reading" },
        {
          id: "student_stacy",
          displayName: "Stacy",
          mentionHandle: "stacy",
          classGroupName: "Math",
          schoolLocalId: null,
        },
      ]}
    >
      <StudentTimelinePage
        workspaceId="workspace_1"
        overview={overview}
        initialResults={results}
        capture={{ isReady: true, tagSuggestions: ["reading"] }}
      />
    </StudentQuickJumpProvider>
  );
}

const searchBox = () =>
  screen.getByRole("textbox", { name: "Search evidence for Mary" });

const searches = () =>
  mocks.runExploreEvidenceQuery.mock.calls.map(([input]) => input);

/** Lets a typing pause and the search after it finish. */
async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
}

async function press(name: string | RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
}

async function approve(note: string) {
  fireEvent.click(screen.getByRole("button", { name: "Capture for Mary" }));
  fireEvent.change(screen.getByLabelText("What happened with Mary?"), {
    target: { value: note },
  });
  fireEvent.click(screen.getByRole("button", { name: "Approve and save" }));
  await screen.findByText("Saved to Mary’s trace.");
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("StudentTimelinePage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.resetAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    mocks.runExploreEvidenceQuery.mockResolvedValue({
      success: true,
      results: buildResults({ count: 5 }),
    });
    mocks.saveValidatedEvidence.mockResolvedValue({ success: true });
    mocks.deleteEvidence.mockResolvedValue({ success: true });
  });

  it("shows who the student is, how much is saved, and what comes up most", async () => {
    render(page());
    await settle();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Mary");
    expect(screen.getByText("Local ID R-104")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "32 observations" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^#reading\s*12$/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Has a follow-up" }).textContent).toContain("2");
    // There is no photo to filter to, and only one student and class to choose.
    expect(screen.queryByRole("button", { name: "Has a photo" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Student|Class)/ })).toBeNull();
    expect(searches()).toEqual([]);
  });

  it("narrows to a tag in one tap, always inside this student", async () => {
    render(page());
    await press(/^#fluency/);

    expect(searches()).toHaveLength(1);
    expect(searches()[0]).toMatchObject({
      page: 1,
      query: { ...everything, tags: ["fluency"] },
    });
    expect(
      screen.getByRole("button", { name: /^#fluency/ }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.getByRole("heading", { name: "5 of 32 observations" })).toBeTruthy();

    await press("Clear all");
    expect(searches().at(-1).query).toEqual(everything);
    expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2 }));
    expect(window.location.search).toBe("");
  });

  it("searches once typing pauses, and marks the words it found", async () => {
    render(page());
    fireEvent.change(searchBox(), { target: { value: "rea" } });
    fireEvent.change(searchBox(), { target: { value: "strategy" } });
    expect(searches()).toEqual([]);
    await settle();

    expect(searches()).toHaveLength(1);
    expect(searches()[0].query).toEqual({ ...everything, text: "strategy" });
    expect(screen.getByText("strategy").tagName).toBe("MARK");
  });

  it("offers only what this student has, with how much of it", async () => {
    render(page());
    fireEvent.click(screen.getByRole("button", { name: "Type" }));

    const choices = within(screen.getByRole("dialog", { name: "Filter by type" }));
    expect(choices.getAllByRole("checkbox")).toHaveLength(1);
    fireEvent.click(choices.getByLabelText(/Academic check-in\s*20/));
    await settle();
    expect(searches()[0].query).toEqual({
      ...everything,
      evidenceTypes: ["Academic check-in"],
    });
  });

  it("says when nothing matches, and how to get back", async () => {
    mocks.runExploreEvidenceQuery.mockResolvedValueOnce({
      success: true,
      results: buildResults({ count: 0 }),
    });
    render(page());
    fireEvent.change(searchBox(), { target: { value: "missing" } });
    await settle();
    expect(screen.getByText("Nothing matches")).toBeTruthy();

    await press("Show everything");
    expect((searchBox() as HTMLInputElement).value).toBe("");
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
  });

  it("keeps what is on the page when a search fails, and can try it again", async () => {
    mocks.runExploreEvidenceQuery.mockResolvedValueOnce({
      success: false,
      error: "Not now.",
    });
    render(page());
    await press(/^#fluency/);
    expect(screen.getByRole("alert").textContent).toContain("Not now.");
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();

    await press("Try again");
    expect(searches().at(-1).query.tags).toEqual(["fluency"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("ignores an answer that arrives after a later search", async () => {
    const earlier = Promise.withResolvers<unknown>();
    mocks.runExploreEvidenceQuery.mockReturnValueOnce(earlier.promise);
    render(page());
    await press(/^#fluency/);
    await press(/^#reading/);
    await act(async () =>
      earlier.resolve({ success: true, results: buildResults({ count: 1 }) })
    );
    expect(screen.getByRole("heading", { name: "5 of 32 observations" })).toBeTruthy();
  });

  it("moves through pages of the same search and puts the focus at the top", async () => {
    render(page());
    mocks.runExploreEvidenceQuery.mockResolvedValue({
      success: true,
      results: buildResults({ page: 2, hasNewer: true, hasOlder: false }),
    });
    await press("Older");
    expect(searches()[0]).toMatchObject({ page: 2, query: everything });
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2 }));
  });

  it("leaves out the search when there is little to look through", async () => {
    render(page(buildOverview({ evidenceCount: 1 }), buildResults({ count: 1 })));
    expect(screen.getByRole("heading", { name: "1 observation" })).toBeTruthy();
    expect(screen.queryByRole("search")).toBeNull();
  });

  it("gives a student with nothing saved one thing to do", () => {
    render(page(buildOverview({ evidenceCount: 0 }), buildResults({ count: 0 })));
    expect(screen.getByText("No saved evidence yet.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Print/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Capture for Mary" }));
    expect(screen.getByRole("dialog", { name: "Capture for Mary" })).toBeTruthy();
  });

  it("shows the first approved observation even when the search after it is lost", async () => {
    mocks.runExploreEvidenceQuery.mockRejectedValue(new Error("offline"));
    const view = render(
      page(buildOverview({ evidenceCount: 0 }), buildResults({ count: 0 }))
    );
    await approve("read two pages");

    // A save answers with this page's fresh data, which Next passes in again.
    const saved = { ...record, evidenceNote: "read two pages" };
    view.rerender(
      page(
        buildOverview({ evidenceCount: 1 }),
        buildResults({ count: 1, records: [saved] })
      )
    );
    expect(await screen.findByText("read two pages", { selector: "p" })).toBeTruthy();
    expect(screen.queryByText("No saved evidence yet.")).toBeNull();
  });

  it("keeps a search in use when a save brings fresh data", async () => {
    const view = render(page());
    await press(/^#fluency/);
    await approve("read two pages #fluency");
    await settle();
    expect(searches().at(-1).query.tags).toEqual(["fluency"]);

    const unrelated = { ...record, id: "other", evidenceNote: "Not in the search" };
    view.rerender(
      page(
        buildOverview({ evidenceCount: 33 }),
        buildResults({ count: 33, records: [unrelated] })
      )
    );
    expect(screen.queryByText("Not in the search")).toBeNull();
    expect(screen.getByRole("heading", { name: "5 of 33 observations" })).toBeTruthy();
  });

  it("deletes an older observation after saying it is for good", async () => {
    render(page());
    fireEvent.click(
      screen.getByRole("button", { name: "Delete evidence for Mary from Jun 16" })
    );
    expect(screen.getByText(/for good\?/)).toBeTruthy();
    expect(mocks.deleteEvidence).not.toHaveBeenCalled();

    await press("Permanently delete evidence for Mary from Jun 16");
    expect(mocks.deleteEvidence).toHaveBeenCalledExactlyOnceWith({
      evidenceId: "evidence_1",
    });
    expect(searches()).toHaveLength(1);
  });

  it("takes the search to the report, and picks it up on the way back", async () => {
    const view = render(page());
    await press(/^#fluency/);
    const print = screen.getByRole("link", { name: "Print or export" });
    expect(print.getAttribute("href")).toBe("/app/students/student_mary/report");
    print.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(print);
    const filtered = { ...everything, tags: ["fluency"] };
    expect(recallSearch("workspace_1", student.id)).toEqual(filtered);

    view.unmount();
    mocks.runExploreEvidenceQuery.mockClear();
    render(page());
    await settle();
    expect(searches()[0].query).toEqual(filtered);
    expect(recallSearch("workspace_1", student.id)).toBeUndefined();
  });

  it("does not pick up a search left for another student", async () => {
    rememberSearch({ ...everything, text: "private" }, "workspace_1", "student_stacy");
    render(page());
    await settle();
    expect((searchBox() as HTMLInputElement).value).toBe("");
    expect(searches()).toEqual([]);
  });

  it("switches to another student from the page", async () => {
    render(page());
    fireEvent.click(screen.getByRole("button", { name: "Switch student" }));
    fireEvent.change(
      screen.getByRole("combobox", { name: "Switch to another student" }),
      { target: { value: "Stacy" } }
    );
    fireEvent.click(screen.getByRole("option", { name: /Stacy/ }));
    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith("/app/students/student_stacy")
    );
  });
});
