// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentAppWorkspace: vi.fn(),
  getStudentEvidenceOverview: vi.fn(),
  queryExploreReportForWorkspace: vi.fn(),
}));

vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentAppWorkspace: mocks.getCurrentAppWorkspace,
}));
vi.mock("@/lib/evidence/student-evidence-overview", () => ({
  getStudentEvidenceOverview: mocks.getStudentEvidenceOverview,
}));
vi.mock("@/lib/evidence/explore-evidence", () => ({
  queryExploreReportForWorkspace: mocks.queryExploreReportForWorkspace,
}));
vi.mock("@/components/students/student-report-page", () => ({
  StudentReportPage: () => <h1>Mary&apos;s page</h1>,
}));

import { studentEvidenceQuery } from "@/lib/evidence/explore-evidence-contract";
import Route from "./page";

const overview = {
  student: { id: "student_mary", displayName: "Mary", mentionHandle: "mary" },
  evidenceCount: 1,
};
const found = { success: true, records: [], totalCount: 0 };

afterEach(cleanup);

describe("student report route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAppWorkspace.mockResolvedValue({ workspaceId: "workspace_1" });
    mocks.getStudentEvidenceOverview.mockResolvedValue(overview);
    mocks.queryExploreReportForWorkspace.mockResolvedValue(found);
  });

  it("ignores anything in the address and loads all of this student's evidence", async () => {
    const routeProps = {
      params: Promise.resolve({ studentId: "student_mary" }),
      searchParams: Promise.resolve({ q: "sensitive", tag: "behavior", page: "9" }),
    };
    const page = await Route(routeProps);
    const { container } = render(page);

    expect(mocks.getStudentEvidenceOverview).toHaveBeenCalledExactlyOnceWith(
      "workspace_1",
      "student_mary"
    );
    expect(mocks.queryExploreReportForWorkspace).toHaveBeenCalledExactlyOnceWith({
      workspaceId: "workspace_1",
      input: expect.objectContaining({ query: studentEvidenceQuery("student_mary") }),
    });
    expect(page.key).toBe("workspace_1:student_mary");
    expect(page.props).toEqual({
      workspaceId: "workspace_1",
      overview,
      initialReport: found,
    });
    expect(container.textContent).not.toMatch(/sensitive|behavior/);
  });

  it("shows the not-found state when the student is not active in this workspace", async () => {
    mocks.getStudentEvidenceOverview.mockResolvedValue(null);
    render(await Route({ params: Promise.resolve({ studentId: "student_archived" }) }));
    expect(
      screen.getByRole("heading", { name: "Student not found on your roster." })
    ).toBeTruthy();
  });
});
