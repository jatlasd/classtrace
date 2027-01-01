// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EvidenceFeedPage } from "@/lib/evidence/evidence-feed-records";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((href: string) => {
    throw new Error(`redirect:${href}`);
  }),
  getCurrentAppWorkspace: vi.fn(),
  listActiveClassGroupsForWorkspace: vi.fn(),
  listArchivedClassGroupsForWorkspace: vi.fn(),
  listArchivedRosterStudentsForWorkspace: vi.fn(),
  getActiveRosterForWorkspace: vi.fn(),
  getEvidenceFeedPageForWorkspace: vi.fn(),
  listExistingEvidenceTagsForWorkspace: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentAppWorkspace: mocks.getCurrentAppWorkspace,
}));
vi.mock("@/lib/classes/class-groups", () => ({
  listActiveClassGroupsForWorkspace: mocks.listActiveClassGroupsForWorkspace,
  listArchivedClassGroupsForWorkspace: mocks.listArchivedClassGroupsForWorkspace,
}));
vi.mock("@/lib/students/archived-roster-students", () => ({
  listArchivedRosterStudentsForWorkspace:
    mocks.listArchivedRosterStudentsForWorkspace,
}));
vi.mock("@/components/onboarding/class-setup", () => ({
  ClassSetup: (props: { emptyClass?: { id: string }; hasArchive: boolean }) => (
    <div
      data-testid="class-setup"
      data-empty-class-id={props.emptyClass?.id}
      data-has-archive={props.hasArchive}
    />
  ),
}));
vi.mock("@/lib/students/roster-students", () => ({
  getActiveRosterForWorkspace: mocks.getActiveRosterForWorkspace,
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
    requestedDraftId?: string;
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
      data-requested-draft-id={props.requestedDraftId}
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
    mocks.getActiveRosterForWorkspace.mockResolvedValue({
      readyForCapture: true,
      students: [
        {
          id: "student_1",
          displayName: "Mary",
          mentionHandle: "mary",
          classGroupName: "Reading",
          hasActiveClass: true,
        },
      ],
    });
    mocks.listActiveClassGroupsForWorkspace.mockResolvedValue([
      { id: "class_1", name: "Reading" },
    ]);
    mocks.listArchivedClassGroupsForWorkspace.mockResolvedValue([]);
    mocks.listArchivedRosterStudentsForWorkspace.mockResolvedValue([]);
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

  it("always opens on capture", async () => {
    await expect(AppEntryPage()).rejects.toThrow("redirect:/app/feed");
    expect(mocks.getCurrentAppWorkspace).toHaveBeenCalledOnce();
  });

  it("sets up a first class in place of capture when there is nobody to write about", async () => {
    mocks.getActiveRosterForWorkspace.mockResolvedValue({
      students: [],
      readyForCapture: false,
    });
    mocks.listActiveClassGroupsForWorkspace.mockResolvedValue([]);

    render(await FeedPage({}));
    const setup = screen.getByTestId("class-setup");
    expect(setup.getAttribute("data-empty-class-id")).toBeNull();
    expect(setup.getAttribute("data-has-archive")).toBe("false");
    expect(screen.queryByTestId("evidence-feed")).toBeNull();
  });

  it("asks who is in a class that has nobody in it, and points to an archive", async () => {
    mocks.getActiveRosterForWorkspace.mockResolvedValue({
      students: [],
      readyForCapture: false,
    });
    mocks.listArchivedRosterStudentsForWorkspace.mockResolvedValue([{ id: "student_2" }]);

    render(await FeedPage({}));
    const setup = screen.getByTestId("class-setup");
    expect(setup.getAttribute("data-empty-class-id")).toBe("class_1");
    expect(setup.getAttribute("data-has-archive")).toBe("true");
    expect(mocks.listArchivedRosterStudentsForWorkspace).toHaveBeenCalledWith("workspace_1");
  });

  it("sends a teacher to Students when someone has no active class", async () => {
    const { students } = await mocks.getActiveRosterForWorkspace();
    mocks.getActiveRosterForWorkspace.mockResolvedValue({
      students,
      readyForCapture: false,
    });

    await expect(FeedPage({})).rejects.toThrow("redirect:/app/roster");
  });

  it.each(["?q=sensitive", "?q=sensitive&page=4"])(
    "opens an unfiltered first page with roster data for legacy Feed URL %s",
    async (search) => {
      const searchParams = {
        draft: undefined,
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

  it("passes on a requested draft and ignores every other query value", async () => {
    const searchParams = { draft: "draft_1", student: "sensitive", q: "sensitive" };
    const page = await FeedPage({ searchParams: Promise.resolve(searchParams) });
    render(page);

    const feed = screen.getByTestId("evidence-feed");
    expect(feed.getAttribute("data-requested-draft-id")).toBe("draft_1");
    expect(mocks.getEvidenceFeedPageForWorkspace).toHaveBeenCalledWith(
      "workspace_1",
      { page: 1, query: "" }
    );
    expect(JSON.stringify(page.props)).not.toContain("sensitive");
  });

  it.each(["", "not a draft", "x".repeat(200), ["draft_1", "draft_2"]].map((draft) => [draft]))(
    "ignores a malformed draft request: %j",
    async (draft) => {
      render(await FeedPage({ searchParams: Promise.resolve({ draft }) }));
      expect(
        screen.getByTestId("evidence-feed").getAttribute("data-requested-draft-id")
      ).toBeNull();
    }
  );

  it("keys the Feed's client state to the authenticated workspace", async () => {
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
