// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((href: string) => {
    throw new Error(`redirect:${href}`);
  }),
  getCurrentAppWorkspace: vi.fn(),
  getStudentTimelineRecordsForWorkspace: vi.fn(),
  getStudentCaptureSettings: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentAppWorkspace: mocks.getCurrentAppWorkspace,
}));
vi.mock("@/lib/evidence/student-timeline-records", () => ({
  getStudentTimelineRecordsForWorkspace:
    mocks.getStudentTimelineRecordsForWorkspace,
}));
vi.mock("@/lib/students/student-capture-settings", () => ({
  getStudentCaptureSettings: mocks.getStudentCaptureSettings,
}));
vi.mock("@/components/students/student-timeline-page", () => ({
  StudentTimelinePage: () => <h1>Mary&apos;s timeline</h1>,
}));

import StudentProfilePage from "./page";

const timeline = {
  student: {
    id: "student_mary",
    displayName: "Mary",
    mentionHandle: "mary",
  },
  summary: { totalEvidenceCount: 1 },
  results: {
    records: [],
    totalMatches: 1,
    page: 1,
    hasNewer: false,
    hasOlder: false,
  },
  options: { tags: ["reading"] },
};

const capture = { isReady: true, tagSuggestions: ["reading"] };

afterEach(cleanup);

describe("student profile route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAppWorkspace.mockResolvedValue({
      workspaceId: "workspace_1",
    });
    mocks.getStudentTimelineRecordsForWorkspace.mockResolvedValue(timeline);
    mocks.getStudentCaptureSettings.mockResolvedValue(capture);
  });

  it("ignores incoming filters and loads unfiltered page one with a scoped key", async () => {
    const routeProps = {
      params: Promise.resolve({ studentId: "student_mary" }),
      searchParams: Promise.resolve({ q: "sensitive", tag: "behavior", page: "9" }),
    };
    const page = await StudentProfilePage(routeProps);
    const { container } = render(page);

    expect(mocks.getStudentTimelineRecordsForWorkspace).toHaveBeenCalledExactlyOnceWith(
      "workspace_1", "student_mary", { page: 1, query: "", tags: [] }
    );
    expect(page.key).toBe("workspace_1:student_mary");
    expect(mocks.getStudentCaptureSettings).toHaveBeenCalledExactlyOnceWith("workspace_1");
    expect(page.props).toEqual({ workspaceId: "workspace_1", initialTimeline: timeline, capture });
    expect(screen.getByRole("heading", { name: "Mary's timeline" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/sensitive|behavior/);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("renders the scoped not-found state when the active student cannot resolve", async () => {
    mocks.getStudentTimelineRecordsForWorkspace.mockResolvedValue(null);
    render(
      await StudentProfilePage({
        params: Promise.resolve({ studentId: "student_archived" }),
      })
    );

    expect(
      screen.getByRole("heading", { name: "Student not found on your roster." })
    ).toBeTruthy();
  });
});
