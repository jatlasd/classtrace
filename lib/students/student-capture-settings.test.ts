import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ roster: vi.fn(), tags: vi.fn() }));

vi.mock("@/lib/students/roster-students", () => ({
  getActiveRosterForWorkspace: mocks.roster,
}));
vi.mock("@/lib/evidence/explore-evidence", () => ({
  listExistingEvidenceTagsForWorkspace: mocks.tags,
}));

import { getStudentCaptureSettings } from "@/lib/students/student-capture-settings";

describe("getStudentCaptureSettings", () => {
  it("reads only the given workspace, and never passes on its roster", async () => {
    mocks.roster.mockResolvedValue({
      readyForCapture: true,
      students: [{ id: "student_stacy" }],
    });
    mocks.tags.mockResolvedValue(["reading"]);

    expect(await getStudentCaptureSettings("workspace_1")).toEqual({
      isReady: true,
      tagSuggestions: ["reading"],
    });
    expect(mocks.roster).toHaveBeenCalledExactlyOnceWith("workspace_1");
    expect(mocks.tags).toHaveBeenCalledExactlyOnceWith("workspace_1");
  });
});
