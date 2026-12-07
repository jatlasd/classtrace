// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EvidenceFeedPage } from "@/lib/evidence/evidence-feed-records";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((href: string) => {
    throw new Error(`redirect:${href}`);
  }),
  getCurrentAppWorkspace: vi.fn(),
  getClassRosterReadinessForWorkspace: vi.fn(),
  listActiveClassGroupsForWorkspace: vi.fn(),
  listActiveRosterStudentsForWorkspace: vi.fn(),
  getEvidenceFeedPageForWorkspace: vi.fn(),
  listExistingEvidenceTagsForWorkspace: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentAppWorkspace: mocks.getCurrentAppWorkspace,
}));
vi.mock("@/lib/classes/class-groups", () => ({
  getClassRosterReadinessForWorkspace:
    mocks.getClassRosterReadinessForWorkspace,
  listActiveClassGroupsForWorkspace: mocks.listActiveClassGroupsForWorkspace,
}));
vi.mock("@/lib/students/roster-students", () => ({
  listActiveRosterStudentsForWorkspace:
    mocks.listActiveRosterStudentsForWorkspace,
}));
vi.mock("@/lib/evidence/evidence-feed-records", () => ({
  getEvidenceFeedPageForWorkspace: mocks.getEvidenceFeedPageForWorkspace,
}));
vi.mock("@/lib/evidence/explore-evidence", () => ({
  listExistingEvidenceTagsForWorkspace:
    mocks.listExistingEvidenceTagsForWorkspace,
}));
vi.mock("@/components/dashboard/evidence-feed", () => ({
  EvidenceFeed: (props: {
    workspaceId: string;
    rosterStudents: unknown[];
    classGroups: unknown[];
    initialFeed: EvidenceFeedPage;
    initialCaptureStudent?: { id: string };
    initialCaptureStudentError?: string;
    tagSuggestions: string[];
  }) => (
    <div
      data-testid="evidence-feed"
      data-workspace-id={props.workspaceId}
      data-roster-count={props.rosterStudents.length}
      data-class-count={props.classGroups.length}
      data-evidence-count={props.initialFeed.records.length}
      data-page={props.initialFeed.page}
      data-total-matches={props.initialFeed.totalMatches}
      data-capture-student-id={props.initialCaptureStudent?.id}
      data-capture-student-error={props.initialCaptureStudentError}
      data-tag-suggestions={props.tagSuggestions.join(",")}
    />
  ),
}));

import AppEntryPage from "@/app/app/page";
import FeedPage from "@/app/app/feed/page";

afterEach(cleanup);

describe("authenticated app routing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAppWorkspace.mockResolvedValue({
      workspaceId: "workspace_1",
      workspaceCreatedAt: new Date("2026-06-01T12:00:00.000Z"),
    });
    mocks.listActiveRosterStudentsForWorkspace.mockResolvedValue([
      {
        id: "student_1",
        displayName: "Mary",
        mentionHandle: "mary",
        classGroupName: "Reading",
        hasActiveClass: true,
      },
    ]);
    mocks.listActiveClassGroupsForWorkspace.mockResolvedValue([
      { id: "class_1", name: "Reading" },
    ]);
    mocks.getEvidenceFeedPageForWorkspace.mockResolvedValue({
      records: [{ id: "evidence_1" }],
      page: 1,
      totalMatches: 1,
      hasNewer: false,
      hasOlder: false,
    });
    mocks.listExistingEvidenceTagsForWorkspace.mockResolvedValue([
      "reading",
      "independent",
    ]);
  });

  it("routes app entry to roster until class-first setup is ready", async () => {
    mocks.getClassRosterReadinessForWorkspace.mockResolvedValue({
      readyForClassFirstRoster: false,
    });

    await expect(AppEntryPage()).rejects.toThrow("redirect:/app/roster");
    expect(mocks.redirect).toHaveBeenCalledWith("/app/roster");
  });

  it("routes app entry to the capture feed when the roster is ready", async () => {
    mocks.getClassRosterReadinessForWorkspace.mockResolvedValue({
      readyForClassFirstRoster: true,
    });

    await expect(AppEntryPage()).rejects.toThrow("redirect:/app/feed");
    expect(mocks.redirect).toHaveBeenCalledWith("/app/feed");
  });

  it("blocks direct feed access when class-first setup is incomplete", async () => {
    mocks.getClassRosterReadinessForWorkspace.mockResolvedValue({
      readyForClassFirstRoster: false,
    });

    await expect(FeedPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(
      "redirect:/app/roster"
    );
  });

  it.each(["?q=sensitive", "?q=sensitive&page=4"])(
    "opens an unfiltered first page with roster data for legacy Feed URL %s",
    async (search) => {
      mocks.getClassRosterReadinessForWorkspace.mockResolvedValue({
        readyForClassFirstRoster: true,
      });
      const searchParams = {
        student: undefined,
        ...Object.fromEntries(new URLSearchParams(search)),
      };
      const page = await FeedPage({ searchParams: Promise.resolve(searchParams) });
      render(page);

      const feed = screen.getByTestId("evidence-feed");
      expect(feed.getAttribute("data-workspace-id")).toBe("workspace_1");
      expect(feed.getAttribute("data-roster-count")).toBe("1");
      expect(feed.getAttribute("data-class-count")).toBe("1");
      expect(feed.getAttribute("data-evidence-count")).toBe("1");
      expect(feed.getAttribute("data-page")).toBe("1");
      expect(feed.getAttribute("data-total-matches")).toBe("1");
      expect(JSON.stringify(page.props)).not.toContain("sensitive");
      expect(feed.outerHTML).not.toContain("sensitive");
      expect(feed.getAttribute("data-tag-suggestions")).toBe(
        "reading,independent"
      );
      expect(mocks.getEvidenceFeedPageForWorkspace).toHaveBeenCalledWith(
        "workspace_1",
        { page: 1, query: "" }
      );
      expect(mocks.listExistingEvidenceTagsForWorkspace).toHaveBeenCalledWith(
        "workspace_1"
      );
      expect(mocks.redirect).not.toHaveBeenCalled();
    }
  );

  it("validates student-scoped capture against the active roster alongside ignored feed filters", async () => {
    mocks.getClassRosterReadinessForWorkspace.mockResolvedValue({
      readyForClassFirstRoster: true,
    });

    const searchParams = { student: "student_1", q: "sensitive", page: "4" };
    const page = await FeedPage({ searchParams: Promise.resolve(searchParams) });
    render(page);

    const feed = screen.getByTestId("evidence-feed");
    expect(feed.getAttribute("data-capture-student-id")).toBe("student_1");
    expect(feed.getAttribute("data-capture-student-error")).toBeNull();
    expect(mocks.listActiveRosterStudentsForWorkspace).toHaveBeenCalledWith(
      "workspace_1"
    );
    expect(mocks.getEvidenceFeedPageForWorkspace).toHaveBeenCalledWith(
      "workspace_1",
      { page: 1, query: "" }
    );
    expect(JSON.stringify(page.props)).not.toContain("sensitive");
    expect(feed.outerHTML).not.toContain("sensitive");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("discards an unavailable student-scoped capture with a safe message", async () => {
    mocks.getClassRosterReadinessForWorkspace.mockResolvedValue({
      readyForClassFirstRoster: true,
    });

    render(
      await FeedPage({
        searchParams: Promise.resolve({ student: "student_outside_workspace" }),
      })
    );

    const feed = screen.getByTestId("evidence-feed");
    expect(feed.getAttribute("data-capture-student-id")).toBeNull();
    expect(feed.getAttribute("data-capture-student-error")).toBe(
      "That student is not available for capture. Mention an active student instead."
    );
  });

  it("keys the Feed's client state to the authenticated workspace", async () => {
    mocks.getClassRosterReadinessForWorkspace.mockResolvedValue({
      readyForClassFirstRoster: true,
    });
    const firstWorkspace = await FeedPage({});

    mocks.getCurrentAppWorkspace.mockResolvedValueOnce({
      workspaceId: "workspace_2",
      workspaceCreatedAt: new Date("2026-06-02T12:00:00.000Z"),
    });
    const secondWorkspace = await FeedPage({});

    expect(firstWorkspace.key).toBe("workspace_1");
    expect(secondWorkspace.key).toBe("workspace_2");
  });
});
