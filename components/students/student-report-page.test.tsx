// @vitest-environment jsdom

import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  exportStudentEvidence: vi.fn(),
  runExploreReportQuery: vi.fn(),
}));

vi.mock("@/actions/evidence", () => ({
  exportStudentEvidence: mocks.exportStudentEvidence,
}));
vi.mock("@/actions/explore-evidence", () => ({
  runExploreReportQuery: mocks.runExploreReportQuery,
}));

import { StudentReportPage } from "@/components/students/student-report-page";
import { studentEvidenceQuery } from "@/lib/evidence/explore-evidence-contract";
import {
  forgetEverySearch,
  recallSearch,
  rememberSearch,
} from "@/lib/evidence/remembered-search";
import type { StudentEvidenceOverview } from "@/lib/evidence/student-evidence-overview";

const record = {
  id: "evidence_1",
  rosterStudentId: "student_mary",
  studentDisplayName: "Mary",
  studentMentionHandle: "mary",
  evidenceDate: "2026-06-16T14:00:00.000Z",
  evidenceNote: "Read the passage with one prompt.",
  hasPhoto: false,
  tags: ["reading"],
  followUpNeeded: false,
  validatedAt: "2026-06-16T14:05:00.000Z",
  createdAt: "2026-06-16T14:06:00.000Z",
};

const overview: StudentEvidenceOverview = {
  student: {
    id: "student_mary",
    displayName: "Mary",
    mentionHandle: "mary",
    classGroupName: "Reading",
  },
  evidenceCount: 8,
  followUpCount: 0,
  photoCount: 0,
  types: [],
  topics: [],
  tags: [
    { label: "reading", count: 8 },
    { label: "fluency", count: 3 },
  ],
};

const everything = studentEvidenceQuery("student_mary");
const filtered = { ...everything, tags: ["fluency"] };

function page(
  records: (typeof record)[] = [record],
  facts: Partial<StudentEvidenceOverview> = {},
  totalCount = records.length
) {
  return (
    <StudentReportPage
      workspaceId="workspace_1"
      overview={{ ...overview, ...facts }}
      initialReport={{ records, totalCount }}
    />
  );
}

const printButton = () =>
  screen.getByRole<HTMLButtonElement>("button", { name: "Print or save as PDF" });

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("StudentReportPage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.resetAllMocks();
    forgetEverySearch();
    mocks.runExploreReportQuery.mockResolvedValue({
      success: true,
      records: [record],
      totalCount: 3,
    });
  });

  it("is ready to print as soon as it opens, without claiming anything changed", () => {
    const markup = renderToString(page());
    expect(markup).not.toContain("This report was not printed.");
    expect(markup).toContain("Read the passage with one prompt.");

    render(page());
    expect(printButton().disabled).toBe(false);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Mary");
    expect(screen.getByRole("link", { name: "Mary" }).getAttribute("href")).toBe(
      "/app/students/student_mary"
    );
    expect(mocks.runExploreReportQuery).not.toHaveBeenCalled();
  });

  it("prints nothing while a filter is still loading, then says what it holds", async () => {
    const answer = Promise.withResolvers<unknown>();
    mocks.runExploreReportQuery.mockReturnValueOnce(answer.promise);
    render(page());
    fireEvent.click(screen.getByRole("button", { name: /^#fluency/ }));
    expect(printButton().disabled).toBe(true);
    expect(screen.getByText("This report was not printed.")).toBeTruthy();
    expect(document.querySelector("style")?.textContent ?? "").not.toContain("Mary");

    await act(async () =>
      answer.resolve({ success: true, records: [record], totalCount: 3 })
    );
    expect(mocks.runExploreReportQuery).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ query: filtered })
    );
    expect(printButton().disabled).toBe(false);
    expect(screen.queryByText("This report was not printed.")).toBeNull();
    expect(
      screen.getByText("Evidence for Mary tagged #fluency. 3 of 8 entries.")
    ).toBeTruthy();
    expect(window.location.search).toBe("");
  });

  it("opens with the search from the student’s page, and leaves it for the way back", async () => {
    rememberSearch(filtered, "workspace_1", "student_mary");
    render(page());
    expect(printButton().disabled).toBe(true);
    await settle();
    expect(mocks.runExploreReportQuery).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ query: filtered })
    );
    expect(printButton().disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await settle();
    expect(recallSearch("workspace_1", "student_mary")).toEqual(everything);
  });

  it("does not print the old evidence after a search fails", async () => {
    mocks.runExploreReportQuery.mockResolvedValueOnce({
      success: false,
      error: "Not now.",
    });
    render(page());
    fireEvent.click(screen.getByRole("button", { name: /^#fluency/ }));
    await settle();
    expect(screen.getByRole("alert").textContent).toContain("Not now.");
    expect(printButton().disabled).toBe(true);
    expect(screen.getByText("This report was not printed.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(printButton().disabled).toBe(false);
  });

  it("says when a report is too long to hold everything", () => {
    render(page([record], { evidenceCount: 412 }, 412));
    expect(screen.getByText(/first 1 of 412 entries/)).toBeTruthy();
  });

  it("explains an empty report instead of printing a blank one", async () => {
    render(page([], { evidenceCount: 0 }));
    expect(screen.getByText("Nothing to print yet")).toBeTruthy();
    expect(printButton().disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /^Export/ })).toBeNull();
    cleanup();

    mocks.runExploreReportQuery.mockResolvedValueOnce({
      success: true,
      records: [],
      totalCount: 0,
    });
    render(page());
    fireEvent.click(screen.getByRole("button", { name: /^#fluency/ }));
    await settle();
    expect(screen.getByText("Nothing matches")).toBeTruthy();
    // The export is always everything, whatever the report shows.
    expect(screen.getByRole("button", { name: "Export all 8 as CSV" })).toBeTruthy();
  });

  it("repeats an escaped student identity and page number on printed pages", () => {
    render(
      page([record], {
        student: { ...overview.student, displayName: 'Mary "M" </style>' },
      })
    );
    const css = document.querySelector("style")?.textContent ?? "";
    expect(css).toContain(
      'content: "Mary \\22 M\\22  \\3c \\2f style\\3e , evidence report";'
    );
    expect(css).toContain('content: "Page " counter(page) " of " counter(pages);');
    expect(css).not.toContain("</style>");
  });
});
