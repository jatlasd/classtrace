// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentAppWorkspace: vi.fn(),
  getStudentReportRecordsForWorkspace: vi.fn(),
  getStudentCaptureSettings: vi.fn(),
}));

vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentAppWorkspace: mocks.getCurrentAppWorkspace,
}));
vi.mock("@/lib/evidence/student-report-records", () => ({
  getStudentReportRecordsForWorkspace: mocks.getStudentReportRecordsForWorkspace,
}));
vi.mock("@/lib/students/student-capture-settings", () => ({
  getStudentCaptureSettings: mocks.getStudentCaptureSettings,
}));
vi.mock("@/components/students/student-report-page", () => ({
  StudentReportPage: () => <h1>Mary&apos;s report</h1>,
}));

import StudentReportRoute from "./page";

const report = {
  student: { id: "student_mary", displayName: "Mary", mentionHandle: "mary" },
  evidenceRecords: [],
  totalEvidenceCount: 0,
  options: { tags: [], topics: [] },
};
const routeProps = {
  params: Promise.resolve({ studentId: "student_mary" }),
  searchParams: Promise.resolve({ tag: "behavior", q: "sensitive" }),
};

const capture = { isReady: true, tagSuggestions: ["reading"] };

afterEach(cleanup);

describe("student report route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAppWorkspace.mockResolvedValue({ workspaceId: "workspace_1" });
    mocks.getStudentReportRecordsForWorkspace.mockResolvedValue(report);
    mocks.getStudentCaptureSettings.mockResolvedValue(capture);
  });

  it("ignores incoming terms and loads the unfiltered report with a scoped key", async () => {
    const page = await StudentReportRoute(routeProps);
    const { container } = render(page);

    expect(mocks.getStudentReportRecordsForWorkspace).toHaveBeenCalledExactlyOnceWith(
      "workspace_1", "student_mary", { query: "", tags: [] }
    );
    expect(page.key).toBe("workspace_1:student_mary");
    expect(mocks.getStudentCaptureSettings).toHaveBeenCalledExactlyOnceWith("workspace_1");
    expect(page.props).toEqual({ workspaceId: "workspace_1", initialReport: report, capture });
    expect(screen.getByRole("heading", { name: "Mary's report" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/sensitive|behavior/);
  });

  it("renders the owned roster fallback when the student cannot be found", async () => {
    mocks.getStudentReportRecordsForWorkspace.mockResolvedValue(null);
    render(await StudentReportRoute(routeProps));
    expect(screen.getByRole("heading", { name: "Student not found on your roster." })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to roster" }).getAttribute("href")).toBe("/app/roster");
  });
});
