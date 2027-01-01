// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentAppWorkspace: vi.fn(),
  getStudentEvidenceOverview: vi.fn(),
  queryExploreEvidenceForWorkspace: vi.fn(),
  getStudentCaptureSettings: vi.fn(),
}));

vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentAppWorkspace: mocks.getCurrentAppWorkspace,
}));
vi.mock("@/lib/evidence/student-evidence-overview", () => ({
  getStudentEvidenceOverview: mocks.getStudentEvidenceOverview,
}));
vi.mock("@/lib/evidence/explore-evidence", () => ({
  queryExploreEvidenceForWorkspace: mocks.queryExploreEvidenceForWorkspace,
}));
vi.mock("@/lib/students/student-capture-settings", () => ({
  getStudentCaptureSettings: mocks.getStudentCaptureSettings,
}));
vi.mock("@/components/students/student-timeline-page", () => ({
  StudentTimelinePage: () => <h1>Mary&apos;s page</h1>,
}));

import { studentEvidenceQuery } from "@/lib/evidence/explore-evidence-contract";
import Route from "./page";

const overview = {
  student: { id: "student_mary", displayName: "Mary", mentionHandle: "mary" },
  evidenceCount: 1,
};
const found = { success: true, results: { view: "evidence", records: [] } };
const capture = { isReady: true, tagSuggestions: ["reading"] };

afterEach(cleanup);

describe("student profile route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAppWorkspace.mockResolvedValue({ workspaceId: "workspace_1" });
    mocks.getStudentEvidenceOverview.mockResolvedValue(overview);
    mocks.queryExploreEvidenceForWorkspace.mockResolvedValue(found);
    mocks.getStudentCaptureSettings.mockResolvedValue(capture);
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
    expect(mocks.queryExploreEvidenceForWorkspace).toHaveBeenCalledExactlyOnceWith({
      workspaceId: "workspace_1",
      input: expect.objectContaining({ query: studentEvidenceQuery("student_mary") }),
    });
    expect(page.key).toBe("workspace_1:student_mary");
    expect(page.props).toEqual({
      workspaceId: "workspace_1",
      overview,
      initialResults: found.results,
      capture,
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
