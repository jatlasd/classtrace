// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudentQuickJumpProvider } from "@/components/students/student-quick-jump";
import { dateBoundaryOffset } from "@/components/students/student-evidence-filter-fields";
import { StudentTimelinePage } from "@/components/students/student-timeline-page";
import type { StudentTimelineResult } from "@/lib/evidence/student-timeline-records";
import { consumeStudentReportFilterHandoff } from "@/lib/evidence/student-report-filter-handoff";
import { normalizeStudentTimelineInput, type StudentTimelineInput } from "@/lib/evidence/student-timeline-query";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  queryStudentTimeline: vi.fn(),
  saveValidatedEvidence: vi.fn(),
}));

vi.mock("@/actions/evidence", () => ({
  queryStudentTimeline: mocks.queryStudentTimeline,
  saveValidatedEvidence: mocks.saveValidatedEvidence,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@/components/students/student-evidence-export-action", () => ({
  StudentEvidenceExportAction: ({ evidenceCount }: { evidenceCount: number }) => (
    <button type="button">Export {evidenceCount} records</button>
  ),
}));

const student = {
  id: "student_mary",
  displayName: "Mary",
  mentionHandle: "mary",
  classGroupName: "Reading",
  schoolLocalId: "R-104",
};

const quickJumpStudents = [
  { ...student, classGroupName: "Reading" },
  {
    id: "student_stacy",
    displayName: "Stacy",
    mentionHandle: "stacy",
    classGroupName: "Math",
    schoolLocalId: null,
  },
];

const record = {
  id: "evidence_1",
  evidenceDate: "2026-06-16T14:00:00.000Z",
  evidenceNote: "Used a reading strategy after one prompt.",
  evidenceType: "Academic check-in",
  hasPhoto: false,
  tags: ["reading"],
  followUpNeeded: false,
  validatedAt: "2026-06-16T14:05:00.000Z",
  createdAt: "2026-06-16T14:06:00.000Z",
};

const emptyFilters: StudentTimelineInput = {
  page: 1,
  query: "",
  tags: [],
};

function buildTimeline(
  overrides: Partial<StudentTimelineResult["results"]> = {},
  totalEvidenceCount = 32
): StudentTimelineResult {
  return {
    student,
    summary: {
      totalEvidenceCount,
      ...(totalEvidenceCount
        ? {
            firstEvidenceDate: "2026-01-05T15:00:00.000Z",
            lastEvidenceDate: "2026-06-16T14:00:00.000Z",
          }
        : {}),
      followUpCount: totalEvidenceCount ? 2 : 0,
      topTags: totalEvidenceCount ? [{ tag: "fluency", count: 5 }] : [],
    },
    results: {
      records: totalEvidenceCount ? [record] : [],
      totalMatches: totalEvidenceCount,
      page: 1,
      hasNewer: false,
      hasOlder: totalEvidenceCount > 20,
      ...overrides,
    },
    options: {
      tags: ["fluency", "reading", "support"],
      topics: ["Decimal addition", "Reading fluency"],
    },
  };
}

function page(timeline: StudentTimelineResult) {
  return (
    <StudentQuickJumpProvider students={quickJumpStudents}>
      <StudentTimelinePage
        workspaceId="workspace_1"
        initialTimeline={timeline}
        capture={{ isReady: true, tagSuggestions: ["reading"] }}
      />
    </StudentQuickJumpProvider>
  );
}

function renderPage(timeline = buildTimeline()) {
  return render(page(timeline));
}

/** A save answers with this page's fresh data, which Next passes in again. */
async function approveAndRefresh(
  { rerender }: ReturnType<typeof renderPage>,
  refreshed: StudentTimelineResult
): Promise<void> {
  mocks.saveValidatedEvidence.mockResolvedValueOnce({ success: true });
  fireEvent.click(screen.getByRole("button", { name: "Capture for Mary" }));
  fireEvent.change(screen.getByLabelText("What happened with Mary?"), {
    target: { value: "read two pages" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Approve and save" }));
  await screen.findByText("Saved to Mary’s trace.");
  rerender(page(refreshed));
}

function search(query: string): void {
  fireEvent.change(screen.getByLabelText("Search this timeline"), { target: { value: query } });
  fireEvent.submit(screen.getByRole("search"));
}

function response(input: StudentTimelineInput, timeline = buildTimeline({
  page: input.page,
  hasNewer: input.page > 1,
  hasOlder: input.page < 3,
})) {
  return { success: true, timeline, appliedFilters: normalizeStudentTimelineInput(input) };
}

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe("StudentTimelinePage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    mocks.queryStudentTimeline.mockImplementation(async ({ input }) => response(input));
  });

  it("calculates each local boundary across spring-forward and fall-back", () => {
    const originalTimezone = process.env.TZ;
    process.env.TZ = "America/New_York";

    try {
      expect(dateBoundaryOffset("2026-03-08", false)).toBe(300);
      expect(dateBoundaryOffset("2026-03-08", true)).toBe(240);
      expect(dateBoundaryOffset("2026-11-01", false)).toBe(240);
      expect(dateBoundaryOffset("2026-11-01", true)).toBe(300);
    } finally {
      if (originalTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = originalTimezone;
    }
  });

  it("shows evidence approved from this page, and keeps the search in use", async () => {
    mocks.saveValidatedEvidence.mockResolvedValue({ success: true });
    renderPage(buildTimeline({}, 1));
    search("pages");
    await screen.findByText(/matching records?\. Page 1\./);
    mocks.queryStudentTimeline.mockClear();
    const saved = { ...record, id: "evidence_2", evidenceNote: "read two pages" };
    mocks.queryStudentTimeline.mockImplementation(async ({ input }) =>
      response(input, buildTimeline({ records: [saved], totalMatches: 1 }))
    );

    fireEvent.click(screen.getByRole("button", { name: "Capture for Mary" }));
    fireEvent.change(screen.getByLabelText("What happened with Mary?"), {
      target: { value: "read two pages" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Approve and save" }));
    // The teacher goes straight on to the next one.
    fireEvent.click(screen.getByRole("button", { name: "Capture for Mary" }));

    expect(await screen.findByText("read two pages")).toBeTruthy();
    expect(mocks.queryStudentTimeline).toHaveBeenCalledExactlyOnceWith({
      studentId: "student_mary",
      input: expect.objectContaining({ page: 1, query: "pages" }),
    });
    // New results must not take the focus from the note being written.
    expect(document.activeElement).toBe(screen.getByLabelText("What happened with Mary?"));
  });

  it("shows the first approved observation even when the request after it fails", async () => {
    mocks.queryStudentTimeline.mockRejectedValue(new Error("offline"));
    const view = renderPage(buildTimeline({ records: [], totalMatches: 0 }, 0));
    expect(screen.getByText("No saved evidence yet.")).toBeTruthy();

    const saved = { ...record, evidenceNote: "read two pages" };
    await approveAndRefresh(
      view,
      buildTimeline({ records: [saved], totalMatches: 1 }, 1)
    );
    expect(await screen.findByText("read two pages")).toBeTruthy();
    expect(screen.getByText(/^1 observation/)).toBeTruthy();
    expect(screen.queryByText("No saved evidence yet.")).toBeNull();
  });

  it("keeps an approved observation through filters that use the loaded records", async () => {
    const view = renderPage(buildTimeline({ records: [record], totalMatches: 1 }, 1));
    const saved = {
      ...record,
      id: "evidence_2",
      evidenceNote: "read two pages",
      tags: ["fluency"],
    };
    const both = buildTimeline({ records: [saved, record], totalMatches: 2 }, 2);
    mocks.queryStudentTimeline.mockImplementation(async ({ input }) =>
      response(input, both)
    );
    await approveAndRefresh(view, both);
    await waitFor(() => expect(mocks.queryStudentTimeline).toHaveBeenCalledOnce());

    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(await screen.findByRole("button", { name: /tagged fluency/ }));
    expect(await screen.findByText("1 of 2 observations")).toBeTruthy();
    expect(screen.getByText("read two pages")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("read two pages")).toBeTruthy();
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
    expect(mocks.queryStudentTimeline).toHaveBeenCalledOnce();
  });

  it("does not let fresh page data replace a search or take the focus", async () => {
    const view = renderPage();
    const others = { ...record, id: "other", evidenceNote: "Not in the search" };
    search("reading");
    await screen.findByText(/matching records?\. Page 1\./);
    view.rerender(page(buildTimeline({ records: [others] }, 33)));
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
    expect(screen.queryByText("Not in the search")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(screen.queryByText("Applied filters")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Capture for Mary" }));
    view.rerender(page(buildTimeline({ records: [others] }, 34)));
    expect(screen.getByText("Not in the search")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText("What happened with Mary?"));
  });

  it("does not say the filters match nothing before the first record loads", () => {
    const empty = { records: [], totalMatches: 0, hasOlder: false };
    renderPage(buildTimeline(empty, 1));
    expect(screen.queryByText("No evidence matches these filters.")).toBeNull();
  });

  it("keeps identity and capture visible and groups full-history actions", () => {
    renderPage();

    expect(screen.getByText(/32 observations · 2 follow-ups/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Print report" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reports & export" }));
    expect(screen.getByText("Full history · 32 observations")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export 32 records" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Print report" }).getAttribute("href"))
      .toBe("/app/students/student_mary/report");
    expect(screen.getByRole("button", { name: "Capture for Mary" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByRole("button", { name: "Show 5 observations tagged fluency" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Switch student" }));
    fireEvent.change(
      screen.getByRole("combobox", { name: "Switch to another student" }),
      { target: { value: "Stacy" } }
    );
    expect(screen.getByRole("option", { name: /Stacy/ })).toBeTruthy();
  });

  it("selects a Most noted tag and hands off only applied filters to the clean report route", async () => {
    renderPage();
    expect(screen.queryByRole("button", { name: "Print these results" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Show 5 observations tagged fluency" }));
    const print = await screen.findByRole("button", { name: "Print these results" });
    expect(mocks.queryStudentTimeline).toHaveBeenCalledExactlyOnceWith({
      studentId: student.id,
      input: { ...emptyFilters, tags: ["fluency"] },
    });
    expect(screen.queryByRole("form", { name: "Filter this timeline" })).toBeNull();
    expect(mocks.push).not.toHaveBeenCalled();
    fireEvent.click(print);
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/app/students/student_mary/report");
    expect(consumeStudentReportFilterHandoff(window.sessionStorage, "workspace_1", student.id))
      .toEqual({ query: "", tags: ["fluency"] });
    expect(window.location.search).toBe("");
  });

  it("opens the same clean report route when session storage is blocked", async () => {
    renderPage();
    search("reading");
    const print = await screen.findByRole("button", { name: "Print these results" });
    const storage = vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      fireEvent.click(print);
      expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/app/students/student_mary/report");
    } finally {
      storage.mockRestore();
    }
  });

  it("applies topic, type, tags and local dates and keeps unapplied drawer edits out of Search", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "Decimal addition" } });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "Progress monitoring" } });
    const tags = screen.getByRole("combobox", { name: "Tags" });
    fireEvent.change(tags, { target: { value: "read" } });
    fireEvent.keyDown(tags, { key: "Enter" });
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-03-08" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-03-09" } });
    expect(mocks.queryStudentTimeline).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    const applied = {
      ...emptyFilters,
      topic: "Decimal addition",
      evidenceType: "Progress monitoring",
      tags: ["reading"],
      from: "2026-03-08",
      to: "2026-03-09",
      fromOffsetMinutes: dateBoundaryOffset("2026-03-08", false),
      toOffsetMinutes: dateBoundaryOffset("2026-03-09", true),
    };
    expect(mocks.queryStudentTimeline).toHaveBeenLastCalledWith({ studentId: student.id, input: applied });
    fireEvent.click(await screen.findByRole("button", { name: "Filters, applied" }));
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "Academic check-in" } });
    search(" fluency ");
    expect(mocks.queryStudentTimeline).toHaveBeenLastCalledWith({
      studentId: student.id,
      input: { ...applied, query: " fluency " },
    });
    await waitFor(() => expect((screen.getByLabelText("Search this timeline") as HTMLInputElement).value).toBe("fluency"));
    expect((screen.getByLabelText("Type") as HTMLSelectElement).value).toBe("Academic check-in");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Print these results" })).toBeNull());
    expect(mocks.queryStudentTimeline).toHaveBeenLastCalledWith({ studentId: student.id, input: emptyFilters });
    expect(mocks.push).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
  });

  it("keeps the applied result context visible and undoes unfinished filters locally", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByRole("button", { name: "Show 5 observations tagged fluency" }));
    await screen.findByText("Applied filters");
    fireEvent.click(screen.getByRole("button", { name: "Reports & export" }));
    expect(screen.getByText("Full history · 32 observations")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Filters, applied" }));
    const topic = screen.getByLabelText("Topic") as HTMLSelectElement;
    fireEvent.change(topic, { target: { value: "Reading fluency" } });
    fireEvent.click(screen.getByRole("button", { name: "Undo changes" }));
    expect(topic.value).toBe("");
    expect(screen.queryByText("Undo changes")).toBeNull();
    expect(mocks.queryStudentTimeline).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Print these results" })).toBeTruthy();
  });

  it("applies and clears filters immediately on a complete timeline, keeping search server-side", async () => {
    const second = { ...record, id: "second", tags: ["fluency"], evidenceNote: "Read aloud." };
    renderPage(buildTimeline({ records: [record, second] }, 2));
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.click(screen.getByRole("button", { name: /tagged fluency/ }));
    expect(screen.getByText("1 of 2 observations")).toBeTruthy();
    expect(screen.queryByText(record.evidenceNote)).toBeNull();
    expect(screen.getByText(second.evidenceNote)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
    expect(mocks.queryStudentTimeline).not.toHaveBeenCalled();
    search("aloud");
    await screen.findByRole("button", { name: "Print these results" });
    expect(mocks.queryStudentTimeline).toHaveBeenCalledOnce();
  });

  it("uses the same inclusive local date, type, topic and tag criteria on loaded records", () => {
    const match = { ...record, topic: "reading FLUENCY" };
    const outside = { ...match, id: "earlier", evidenceDate: "2026-06-14T08:00:00Z" };
    const wrongType = { ...match, id: "other", evidenceType: "Progress monitoring" };
    renderPage(buildTimeline({ records: [match, outside, wrongType] }, 3));
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "Academic check-in" } });
    fireEvent.change(screen.getByLabelText("Topic"), { target: { value: "Reading fluency" } });
    const tags = screen.getByRole("combobox", { name: "Tags" });
    fireEvent.change(tags, { target: { value: "read" } });
    fireEvent.keyDown(tags, { key: "Enter" });
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-06-16" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-06-16" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(screen.getByText("1 of 3 observations")).toBeTruthy();
    expect(mocks.queryStudentTimeline).not.toHaveBeenCalled();
  });

  it("blocks a reversed draft date range before querying", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-03-10" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-03-09" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    expect(screen.getByText("From must be on or before To.")).toBeTruthy();
    expect(screen.getByLabelText("From").getAttribute("aria-invalid")).toBe("true");
    expect(mocks.queryStudentTimeline).not.toHaveBeenCalled();
  });

  it("distinguishes no history from no matches and can clear a zero-result query", async () => {
    renderPage(buildTimeline({}, 0));
    expect(screen.getByText("No saved evidence yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Write the first observation" }));
    expect(screen.getByRole("dialog", { name: "Capture for Mary" })).toBeTruthy();
    expect(screen.queryByText("Find in this timeline")).toBeNull();
    cleanup();

    renderPage();
    mocks.queryStudentTimeline.mockImplementationOnce(async ({ input }) =>
      response(input, buildTimeline({ records: [], totalMatches: 0, hasOlder: false })));
    search("missing");
    expect(await screen.findByText("No evidence matches these filters.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Print these results" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(await screen.findByText(record.evidenceNote)).toBeTruthy();
    expect(mocks.queryStudentTimeline).toHaveBeenLastCalledWith({ studentId: student.id, input: emptyFilters });
  });

  it("preserves applied filters through pagination, focuses Evidence, and announces results", async () => {
    renderPage();
    search("reading");
    await screen.findByRole("button", { name: "Print these results" });
    expect(screen.getAllByRole("navigation")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Older timeline evidence" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("32 matching records. Page 2."));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Evidence" }));
    expect(mocks.queryStudentTimeline).toHaveBeenLastCalledWith({
      studentId: student.id,
      input: { ...emptyFilters, query: "reading", page: 2 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Newer evidence" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Page 1."));
    expect(mocks.push).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
  });

  it("retains the last applied filters and results after an error", async () => {
    renderPage();
    search("reading");
    await screen.findByRole("button", { name: "Print these results" });
    mocks.queryStudentTimeline.mockResolvedValueOnce({ success: false, error: "Try again." });

    search("failed query");
    expect((await screen.findByRole("alert")).textContent).toBe("Try again.");
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Print these results" }));
    expect(consumeStudentReportFilterHandoff(window.sessionStorage, "workspace_1", student.id))
      .toEqual({ query: "reading", tags: [] });
  });

  it("ignores an earlier response that arrives after a later search", async () => {
    renderPage();
    const earlier = Promise.withResolvers<ReturnType<typeof response>>();
    mocks.queryStudentTimeline.mockReturnValueOnce(earlier.promise);
    search("older request");
    search("latest request");

    await screen.findByRole("button", { name: "Print these results" });
    await act(async () => earlier.resolve(response({ ...emptyFilters, query: "older request" })));
    expect((screen.getByLabelText("Search this timeline") as HTMLInputElement).value).toBe("latest request");
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
