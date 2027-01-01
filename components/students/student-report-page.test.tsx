// @vitest-environment jsdom

import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StudentReportPage } from "@/components/students/student-report-page";
import {
  saveStudentReportFilterHandoff,
  STUDENT_REPORT_FILTER_HANDOFF_KEY,
} from "@/lib/evidence/student-report-filter-handoff";
import type { StudentReportRecordsResult } from "@/lib/evidence/student-report-records";
import { normalizeStudentTimelineFilters, type StudentTimelineFilters } from "@/lib/evidence/student-timeline-query";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  queryStudentReport: vi.fn(),
  saveValidatedEvidence: vi.fn(),
}));

vi.mock("@/actions/evidence", () => ({
  queryStudentReport: mocks.queryStudentReport,
  saveValidatedEvidence: mocks.saveValidatedEvidence,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  window.sessionStorage.clear();
});

const student = {
  id: "student_mary",
  displayName: "Mary",
  mentionHandle: "mary",
  classGroupName: "Reading",
};

const workspaceId = "workspace_1";
const noFilters = { query: "", tags: [] };
const options = { tags: ["math", "reading"], topics: ["reading"] };
const record = {
  id: "evidence_1",
  evidenceDate: "2026-06-16T14:00:00.000Z",
  evidenceNote: "Read the passage with one prompt.",
  hasPhoto: false,
  tags: ["reading"],
  followUpNeeded: false,
  validatedAt: "2026-06-16T14:05:00.000Z",
  createdAt: "2026-06-16T14:06:00.000Z",
};

const initialReport: StudentReportRecordsResult = {
  student, options, totalEvidenceCount: 1, evidenceRecords: [record],
};

function page(report: Partial<StudentReportRecordsResult> = {}) {
  return (
    <StudentReportPage
      workspaceId={workspaceId}
      initialReport={{ ...initialReport, ...report }}
      capture={{ isReady: true, tagSuggestions: [] }}
    />
  );
}

function response(filters: StudentTimelineFilters, report = initialReport) {
  return { success: true, report, appliedFilters: normalizeStudentTimelineFilters(filters) };
}

function openFilters(): void {
  fireEvent.click(screen.getByRole("button", { name: "Filters", expanded: false }));
}

function printButton(): HTMLButtonElement {
  return screen.getByRole<HTMLButtonElement>("button", { name: "Print / Save as PDF" });
}

async function renderReport(report: Partial<StudentReportRecordsResult> = {}) {
  render(page(report));
  await waitFor(() => expect(printButton().disabled).toBe(false));
}

describe("StudentReportPage", () => {
  it("renders teacher-approved evidence without repeating structured context", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const longEvidence = `Used ${"strategy".repeat(40)} after one prompt.`;

    await renderReport({
      evidenceRecords: [{
        ...record,
        evidenceNote: longEvidence,
        summary: "Mary - reading - Academic check-in",
        evidenceType: "Academic check-in",
        topic: "reading",
        followUpNeeded: true,
        followUpNotes: "Review comprehension tomorrow",
        classGroupName: "Reading",
      }],
    });

    const evidence = screen.getByText(longEvidence);
    expect(evidence.className).toContain("overflow-wrap:anywhere");
    expect(screen.queryByText("Structured details:")).toBeNull();
    const evidenceSection = screen.getByRole("region", { name: "Evidence" });
    expect(within(evidenceSection).getByText("Academic check-in")).toBeTruthy();
    expect(
      within(evidenceSection).getByText("Review comprehension tomorrow")
    ).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: "Summary" })).getByText(
        "Review comprehension tomorrow"
      )
    ).toBeTruthy();
    expect(screen.getByText("All dates")).toBeTruthy();
    expect(screen.getByText("Covers 1 entry")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Capture something" }));
    expect(screen.getByRole("dialog", { name: "Capture for Mary" })).toBeTruthy();
  });

  it("includes evidence approved from the report once its filters are settled", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    mocks.saveValidatedEvidence.mockResolvedValue({ success: true });
    const saved = { ...record, id: "evidence_2", evidenceNote: "read two pages" };
    mocks.queryStudentReport.mockImplementation(async ({ filters }) =>
      response(filters, {
        ...initialReport,
        totalEvidenceCount: 2,
        evidenceRecords: [record, saved],
      })
    );
    await renderReport();
    openFilters();
    const searchText = screen.getByLabelText("Search text");
    fireEvent.change(searchText, { target: { value: "pages" } });

    fireEvent.click(screen.getByRole("button", { name: "Capture something" }));
    fireEvent.change(screen.getByLabelText("What happened with Mary?"), {
      target: { value: "read two pages" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Approve and save" }));
    expect(await screen.findByText("Saved to Mary’s trace.")).toBeTruthy();
    // Loading now would throw away the filter being typed.
    expect(mocks.queryStudentReport).not.toHaveBeenCalled();
    expect(printButton().disabled).toBe(true);

    fireEvent.change(searchText, { target: { value: "" } });
    await waitFor(() => expect(screen.getByText("Covers all 2 entries")).toBeTruthy());
    expect(screen.getByText("read two pages")).toBeTruthy();
    expect(mocks.queryStudentReport).toHaveBeenCalledExactlyOnceWith({
      studentId: student.id,
      filters: noFilters,
    });
  });

  it("applies the handoff once in StrictMode, deletes it immediately, and blocks printing until the response", async () => {
    const filters = {
      query: "warmup",
      evidenceType: "Behavior observation",
      topic: "decimal addition",
      tags: ["math", "focus"],
      from: "2026-09-01",
      to: "2026-09-30",
      fromOffsetMinutes: 240,
      toOffsetMinutes: 240,
    };
    const deferred = Promise.withResolvers<ReturnType<typeof response>>();
    mocks.queryStudentReport.mockReturnValueOnce(deferred.promise);
    saveStudentReportFilterHandoff(window.sessionStorage, workspaceId, student.id, filters);

    const view = render(<StrictMode>{page()}</StrictMode>);
    expect(window.sessionStorage.getItem(STUDENT_REPORT_FILTER_HANDOFF_KEY)).toBeNull();
    expect(printButton().disabled).toBe(true);
    expect(screen.getByText("This report was not printed.")).toBeTruthy();
    expect(document.querySelector("style")?.textContent ?? "").not.toContain("Mary");
    expect(await screen.findByText("Applying report filters…")).toBeTruthy();
    expect(mocks.queryStudentReport).toHaveBeenCalledExactlyOnceWith({ studentId: student.id, filters });
    expect((screen.getByLabelText("Search text") as HTMLInputElement).value).toBe("warmup");

    await act(async () => deferred.resolve(response(filters, { ...initialReport, totalEvidenceCount: 40, evidenceRecords: [] })));
    expect(printButton().disabled).toBe(false);
    expect(screen.queryByText("This report was not printed.")).toBeNull();
    expect(screen.getByText("Sep 1 to Sep 30, 2026")).toBeTruthy();
    expect(screen.getByText("Behavior observation · Topic: decimal addition · #math or #focus · Matching “warmup”")).toBeTruthy();
    expect(screen.getByText(/0 of 40 entries match/)).toBeTruthy();
    expect(screen.getByText("No evidence matches these filters.")).toBeTruthy();
    expect(window.location.search).toBe("");
    expect(mocks.push).not.toHaveBeenCalled();

    view.unmount();
    await renderReport();
    expect(mocks.queryStudentReport).toHaveBeenCalledTimes(1);
    expect(screen.getByText(record.evidenceNote)).toBeTruthy();
  });

  it("states the applied period and match count for date-only reports", async () => {
    const filters = { ...noFilters, from: "2026-06-01", fromOffsetMinutes: 240 };
    saveStudentReportFilterHandoff(window.sessionStorage, workspaceId, student.id, filters);
    mocks.queryStudentReport.mockResolvedValueOnce(
      response(filters, { ...initialReport, totalEvidenceCount: 8 })
    );

    await renderReport();
    expect(screen.getByText("From Jun 1, 2026")).toBeTruthy();
    expect(screen.getByText(/1 of 8 entries match/)).toBeTruthy();
    expect(screen.getByText("1 validated entry")).toBeTruthy();
    expect(screen.queryByText("All dates")).toBeNull();
  });

  it("includes the print guard before the mount can check for a handoff", () => {
    const markup = renderToString(page());
    expect(markup).toContain("evidence-report-unapplied-print");
    expect(markup).toContain("This report was not printed.");
  });

  it("keeps a rejected handoff in the draft and blocks printing until an exact retry succeeds", async () => {
    const filters = { query: "fluency", tags: ["reading"], from: "2026-03-08", fromOffsetMinutes: 300 };
    saveStudentReportFilterHandoff(window.sessionStorage, workspaceId, student.id, filters);
    mocks.queryStudentReport
      .mockResolvedValueOnce({ success: false, error: "Try again." })
      .mockResolvedValueOnce(response(filters));

    render(page());
    expect((await screen.findByRole("alert")).textContent).toBe("Try again.");
    expect(window.sessionStorage.getItem(STUDENT_REPORT_FILTER_HANDOFF_KEY)).toBeNull();
    expect(printButton().disabled).toBe(true);
    expect(screen.getByText("This report was not printed.")).toBeTruthy();
    expect((screen.getByLabelText("Search text") as HTMLInputElement).value).toBe("fluency");
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));

    await waitFor(() => expect(printButton().disabled).toBe(false));
    expect(mocks.queryStudentReport).toHaveBeenNthCalledWith(2, { studentId: student.id, filters });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("unblocks printing after clearing a failed handoff", async () => {
    saveStudentReportFilterHandoff(window.sessionStorage, workspaceId, student.id, { query: "fluency", tags: [] });
    mocks.queryStudentReport
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce(response(noFilters));
    render(page());
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(printButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(printButton().disabled).toBe(false));
    expect(mocks.queryStudentReport).toHaveBeenLastCalledWith({ studentId: student.id, filters: noFilters });
    expect((screen.getByLabelText("Search text") as HTMLInputElement).value).toBe("");
  });

  it("opens the unfiltered report when session storage is unavailable", async () => {
    const storage = vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      await renderReport();
      expect(screen.getByText(record.evidenceNote)).toBeTruthy();
      expect(mocks.queryStudentReport).not.toHaveBeenCalled();
    } finally {
      storage.mockRestore();
    }
  });

  it("blocks printing for unapplied edits and resets selection when applied filters change", async () => {
    mocks.queryStudentReport.mockImplementation(async ({ filters }) => response(filters));
    await renderReport();
    expect(screen.queryByRole("form", { name: "Filter this report" })).toBeNull();
    openFilters();
    expect(screen.getByRole("button", { name: "Filters", expanded: true })).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /^Include entry from/ }));
    expect(screen.getByText("0 of 1 entries included")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search text"), { target: { value: "decimal" } });
    expect(printButton().disabled).toBe(true);
    expect(screen.getByText("This report was not printed.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Filters", expanded: true }));
    expect(printButton().disabled).toBe(true);
    openFilters();

    fireEvent.change(screen.getByLabelText("Search text"), { target: { value: " " } });
    expect(printButton().disabled).toBe(false);

    fireEvent.change(screen.getByRole("combobox", { name: "Topic" }), { target: { value: "reading" } });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "Academic check-in" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    expect(printButton().disabled).toBe(true);
    expect(await screen.findByText("1 of 1 entries included")).toBeTruthy();
    expect(printButton().disabled).toBe(false);
    expect(mocks.queryStudentReport).toHaveBeenLastCalledWith({
      studentId: student.id,
      filters: expect.objectContaining({ query: "", tags: [], topic: "reading", evidenceType: "Academic check-in" }),
    });

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect((screen.getByRole("combobox", { name: "Topic" }) as HTMLSelectElement).value).toBe(""));
    expect(mocks.queryStudentReport).toHaveBeenLastCalledWith({ studentId: student.id, filters: noFilters });
    expect(printButton().disabled).toBe(false);
    expect(window.location.search).toBe("");
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it("repeats an escaped student identity and page number on printed pages", async () => {
    await renderReport({ student: { ...student, displayName: 'Mary "M" </style>' }, evidenceRecords: [] });

    const css = document.querySelector("style")?.textContent ?? "";
    expect(css).toContain(
      'content: "Mary \\22 M\\22  \\3c \\2f style\\3e  \\b7  Evidence report";'
    );
    expect(css).toContain('content: "Page " counter(page) " of " counter(pages);');
    expect(css).not.toContain("</style>");
  });

  it("renders a useful empty state instead of an empty report", async () => {
    await renderReport({ evidenceRecords: [] });

    expect(screen.getByText("No validated evidence yet.")).toBeTruthy();
  });

  it("renders photo-only evidence eagerly within the printable entry", async () => {
    await renderReport({
      evidenceRecords: [{
        ...record,
        evidenceNote: undefined,
        id: "evidence_photo",
        tags: [],
        hasPhoto: true,
        classGroupName: "Reading",
      }],
    });

    const photo = screen.getByRole("img", {
      name: "Photo evidence from June 16, 2026",
    });
    expect(photo.getAttribute("src")).toBe("/app/evidence/evidence_photo/photo");
    expect(photo.getAttribute("loading")).toBe("eager");
    expect(photo.className).toContain("print:max-h-[6.5in]");
  });
});
