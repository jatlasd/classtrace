import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

import {
  listStudentEvidenceActivityForWorkspace,
  type StudentEvidenceActivityDatabase,
} from "@/lib/students/student-evidence-activity";

const now = new Date("2026-09-20T12:00:00.000Z").getTime();

const row = {
  rosterStudentId: "student_mary",
  evidenceCount: 4,
  evidenceDate: new Date("2026-09-15T14:00:00.000Z"),
  notePreview: " read a full page ",
  evidenceType: "Academic check-in",
  hasPhoto: true,
};

async function listActivity(
  rows: Awaited<
    ReturnType<StudentEvidenceActivityDatabase["listLatestEvidence"]>
  >
) {
  const listLatestEvidence = vi.fn(async () => rows);
  const activity = await listStudentEvidenceActivityForWorkspace(
    "workspace_1",
    { listLatestEvidence },
    now
  );
  return { activity, listLatestEvidence };
}

describe("listStudentEvidenceActivityForWorkspace", () => {
  it("reads one workspace and only the start of each latest note", async () => {
    const { activity, listLatestEvidence } = await listActivity([row]);

    expect(listLatestEvidence).toHaveBeenCalledExactlyOnceWith("workspace_1", 160);
    expect(activity.get("student_mary")).toEqual({
      evidenceCount: 4,
      lastEvidenceDate: "2026-09-15T14:00:00.000Z",
      lastEvidence: "read a full page",
      isQuiet: false,
    });
    expect(activity.has("student_elsewhere")).toBe(false);
  });

  it("says what the latest record is when it has no note", async () => {
    const { activity } = await listActivity([
      { ...row, notePreview: null },
      { ...row, rosterStudentId: "student_jeff", notePreview: " ", hasPhoto: false },
      {
        ...row,
        rosterStudentId: "student_nina",
        notePreview: null,
        hasPhoto: false,
        evidenceType: null,
      },
    ]);

    expect([...activity.values()].map(({ lastEvidence }) => lastEvidence)).toEqual([
      "Photo",
      "Academic check-in",
      "Evidence saved",
    ]);
  });

  it("calls a student quiet once two weeks have passed", async () => {
    const { activity } = await listActivity([
      { ...row, evidenceDate: new Date("2026-09-06T12:00:00.000Z") },
      {
        ...row,
        rosterStudentId: "student_jeff",
        evidenceDate: new Date("2026-09-06T11:59:59.000Z"),
      },
    ]);

    expect(activity.get("student_mary")?.isQuiet).toBe(false);
    expect(activity.get("student_jeff")?.isQuiet).toBe(true);
  });
});
