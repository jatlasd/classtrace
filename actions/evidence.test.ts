import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  getCurrentWorkspace: vi.fn(),
  saveValidatedEvidenceForWorkspace: vi.fn(),
  deleteEvidenceForWorkspace: vi.fn(),
  getEvidenceFeedPageForWorkspace: vi.fn(),
  getStudentTimelinePageForWorkspace: vi.fn(),
  getStudentReportRecordsForWorkspace: vi.fn(),
  exportStudentEvidenceForWorkspace: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));
vi.mock("@/lib/auth/get-current-workspace", () => ({
  getCurrentWorkspace: mocks.getCurrentWorkspace,
}));
vi.mock("@/lib/evidence/save-validated-evidence", () => ({
  saveValidatedEvidenceForWorkspace: mocks.saveValidatedEvidenceForWorkspace,
}));
vi.mock("@/lib/evidence/delete-evidence", () => ({
  deleteEvidenceForWorkspace: mocks.deleteEvidenceForWorkspace,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/evidence/evidence-feed-records", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/evidence/evidence-feed-records")>()),
  getEvidenceFeedPageForWorkspace: mocks.getEvidenceFeedPageForWorkspace,
}));
vi.mock("@/lib/evidence/student-timeline-records", () => ({
  getStudentTimelinePageForWorkspace: mocks.getStudentTimelinePageForWorkspace,
}));
vi.mock("@/lib/evidence/student-report-records", () => ({
  getStudentReportRecordsForWorkspace: mocks.getStudentReportRecordsForWorkspace,
}));
vi.mock("@/lib/monitoring/capture-operational-error", { spy: true });
vi.mock("@/lib/evidence/export-student-evidence", () => ({
  exportStudentEvidenceForWorkspace: mocks.exportStudentEvidenceForWorkspace,
}));

import {
  deleteEvidence,
  exportStudentEvidence,
  queryEvidenceFeed,
  queryStudentReport,
  queryStudentTimeline,
  saveValidatedEvidence,
  type QueryEvidenceFeedActionInput,
} from "./evidence";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const workspace = {
  clerkUserId: "user_1",
  teacherProfileId: "teacher_1",
  workspaceId: "workspace_1",
  workspaceCreatedAt: new Date("2026-06-01T12:00:00.000Z"),
};

const saveInput = {
  rosterStudentId: "student_mary",
  evidenceDate: "2026-06-16",
  evidenceDateOffsetMinutes: 240,
  evidenceNote: "used a reading strategy independently",
  summary: "Mary used a reading strategy independently.",
  evidenceType: "Academic check-in",
  tags: ["reading"],
};

function saveFormData(): FormData {
  const formData = new FormData();
  formData.set("expectedWorkspace", "workspace_1");
  formData.set("evidence", JSON.stringify(saveInput));
  return formData;
}

describe("evidence Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentWorkspace.mockResolvedValue(workspace);
  });

  it("rejects a draft submitted from a tab opened before reassignment", async () => {
    const form = saveFormData();
    form.set("expectedWorkspace", "old_workspace");
    expect(await saveValidatedEvidence(form)).toMatchObject({ success: false, error: expect.stringMatching(/Reload/) });
    expect(mocks.saveValidatedEvidenceForWorkspace).not.toHaveBeenCalled();
  });

  it("derives workspace ownership server-side and revalidates successful saves", async () => {
    mocks.saveValidatedEvidenceForWorkspace.mockResolvedValue({
      success: true,
      evidenceId: "evidence_1",
      isFirstWorkspaceEvidence: true,
    });

    await expect(saveValidatedEvidence(saveFormData())).resolves.toEqual({
      success: true,
      evidenceId: "evidence_1",
      isFirstWorkspaceEvidence: true,
    });
    expect(mocks.saveValidatedEvidenceForWorkspace).toHaveBeenCalledWith({
      workspaceId: "workspace_1",
      workspaceCreatedAt: workspace.workspaceCreatedAt,
      input: saveInput,
    });
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/app/feed");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(
      2,
      "/app/explore"
    );
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(
      3,
      "/app/students/student_mary"
    );
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(
      4,
      "/app/students/student_mary/report"
    );
  });

  it("does not revalidate a rejected save", async () => {
    mocks.saveValidatedEvidenceForWorkspace.mockResolvedValue({
      success: false,
      error: "This student could not be found in your roster.",
    });

    await expect(saveValidatedEvidence(saveFormData())).resolves.toEqual({
      success: false,
      error: "This student could not be found in your roster.",
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("accepts the normalized photo only through final FormData", async () => {
    mocks.saveValidatedEvidenceForWorkspace.mockResolvedValue({
      success: true,
      evidenceId: "evidence_photo",
      isFirstWorkspaceEvidence: false,
    });
    const formData = saveFormData();
    formData.set("photo", new Blob([new Uint8Array([1, 2, 3])], { type: "image/webp" }));

    await expect(saveValidatedEvidence(formData)).resolves.toMatchObject({
      success: true,
    });
    const call = mocks.saveValidatedEvidenceForWorkspace.mock.calls[0][0];
    expect(call.workspaceId).toBe("workspace_1");
    expect(call.input.photoBytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(call.input).not.toHaveProperty("filename");
  });

  it.each(["tags", "behavior", "followUpNotes"])(
    "rejects a malformed %s collection instead of silently coercing it",
    async (field) => {
      const formData = new FormData();
      formData.set("expectedWorkspace", "workspace_1");
      formData.set(
        "evidence",
        JSON.stringify({ ...saveInput, [field]: ["valid", 7] })
      );

      await expect(saveValidatedEvidence(formData)).resolves.toEqual({
        success: false,
        error: "Review the evidence and try again.",
      });
      expect(mocks.saveValidatedEvidenceForWorkspace).not.toHaveBeenCalled();
    }
  );

  it("rejects evidence without a reviewed date and timezone offset", async () => {
    const formData = new FormData();
    formData.set("expectedWorkspace", "workspace_1");
    const input: Record<string, unknown> = { ...saveInput };
    delete input.evidenceDate;
    delete input.evidenceDateOffsetMinutes;
    formData.set("evidence", JSON.stringify(input));

    await expect(saveValidatedEvidence(formData)).resolves.toEqual({
      success: false,
      error: "Review the evidence and try again.",
    });
    expect(mocks.saveValidatedEvidenceForWorkspace).not.toHaveBeenCalled();
  });

  it("scopes delete actions and refreshes the affected student", async () => {
    mocks.deleteEvidenceForWorkspace.mockResolvedValue({
      success: true,
      evidenceId: "evidence_2",
      rosterStudentId: "student_mary",
    });

    await expect(deleteEvidence({ evidenceId: "evidence_2" })).resolves.toMatchObject({
      success: true,
    });

    expect(mocks.deleteEvidenceForWorkspace).toHaveBeenCalledWith({
      workspaceId: "workspace_1",
      input: { evidenceId: "evidence_2" },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/feed");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/explore");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/app/students/student_mary"
    );
  });

  it("exports only through the current workspace without route revalidation", async () => {
    mocks.exportStudentEvidenceForWorkspace.mockResolvedValue({
      success: true,
      filename: "mary-evidence.csv",
      mimeType: "text/csv;charset=utf-8",
      content: "Evidence Note\r\nUsed a strategy",
      recordCount: 1,
    });

    await expect(
      exportStudentEvidence({ studentId: "student_mary" })
    ).resolves.toMatchObject({ success: true, recordCount: 1 });
    expect(mocks.exportStudentEvidenceForWorkspace).toHaveBeenCalledWith({
      workspaceId: "workspace_1",
      input: { studentId: "student_mary" },
    });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("returns a safe generic error when workspace resolution throws", async () => {
    const failure = new Error("auth unavailable");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getCurrentWorkspace.mockRejectedValue(failure);

    try {
      await expect(saveValidatedEvidence(saveFormData())).resolves.toEqual({
        success: false,
        error: "Failed to save evidence.",
      });
      expect(consoleError).toHaveBeenCalledWith(
        "[monitoring/capture-operational-error] unexpected",
        {
          operation: "evidence.save",
          errorName: "Error",
          operationStage: "operation.execute",
          errorSource: "javascript",
          errorType: "Error",
          failureKind: "application.unexpected",
        }
      );
    } finally {
      consoleError.mockRestore();
    }
  });

  describe("queryEvidenceFeed", () => {
    const safeFailure = {
      success: false,
      error: "We could not load saved evidence. Try again.",
    };

    it("uses the authenticated workspace and bounds the query without revalidating", async () => {
      const feed = {
        records: [],
        page: 1,
        totalMatches: 0,
        hasNewer: false,
        hasOlder: false,
      };
      const boundedQuery = "r".repeat(INPUT_LIMITS.evidenceSearch);
      const input = {
        page: 2,
        query: `  ${boundedQuery}extra  `,
        workspaceId: "workspace_outside",
      };
      mocks.getEvidenceFeedPageForWorkspace.mockResolvedValueOnce(feed);

      await expect(queryEvidenceFeed(input)).resolves.toEqual({ success: true, feed });
      expect(mocks.getCurrentWorkspace).toHaveBeenCalledWith();
      expect(mocks.getEvidenceFeedPageForWorkspace).toHaveBeenCalledWith(
        workspace.workspaceId,
        { page: 2, query: boundedQuery }
      );
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    });

    it.each([
      null,
      "fractions",
      { query: 1, page: 1 },
      { query: "fractions", page: "1" },
      { query: "fractions", page: NaN },
      { query: "fractions", page: Infinity },
    ])("rejects malformed input %j before reading evidence", async (input) => {
      await expect(
        queryEvidenceFeed(input as QueryEvidenceFeedActionInput)
      ).resolves.toEqual(safeFailure);
      expect(mocks.getEvidenceFeedPageForWorkspace).not.toHaveBeenCalled();
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    });

    it.each(["AUTH_REQUIRED", "BETA_AGREEMENT_REQUIRED"])(
      "fails closed for %s",
      async (code) => {
        const failure = Object.assign(new Error("workspace unavailable"), { code });
        mocks.getCurrentWorkspace.mockRejectedValueOnce(failure);
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
        try {
          await expect(queryEvidenceFeed({ page: 1, query: "fractions" }))
            .resolves.toEqual(safeFailure);
          expect(mocks.getEvidenceFeedPageForWorkspace).not.toHaveBeenCalled();
        } finally {
          consoleError.mockRestore();
        }
      }
    );

    it("reports the feed operation and omits search text from logs and the response", async () => {
      const query = "sentinel search query";
      const failure = new Error(`Read failed for ${query}`);
      mocks.getEvidenceFeedPageForWorkspace.mockRejectedValueOnce(failure);
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        await expect(queryEvidenceFeed({ page: 1, query })).resolves.toEqual(safeFailure);
        expect(captureOperationalError).toHaveBeenCalledExactlyOnceWith(
          "evidence.feed",
          failure
        );
        expect(consoleError).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({ operation: "evidence.feed" })
        );
        expect(JSON.stringify(consoleError.mock.calls)).not.toContain(query);
      } finally {
        consoleError.mockRestore();
      }
    });
  });
});

describe.each([
  {
    operation: "evidence.student-timeline",
    read: mocks.getStudentTimelinePageForWorkspace,
    run: queryStudentTimeline,
    field: "input",
    dataKey: "timeline",
    page: { page: 2 },
    result: { results: { page: 1 } },
    safeError: "We could not load this student's evidence. Try again.",
  },
  {
    operation: "evidence.student-report",
    read: mocks.getStudentReportRecordsForWorkspace,
    run: queryStudentReport,
    field: "filters",
    dataKey: "report",
    page: {},
    result: { evidenceRecords: [] },
    safeError: "We could not load this student's report. Try again.",
  },
])("$operation Server Action", ({ operation, read, run, field, dataKey, page, result, safeError }) => {
  const studentId = "student_mary";
  const filters = { query: "reading", tags: [] };
  const validRequest = { studentId, [field]: { ...filters, ...page } };
  const safeFailure = { success: false, error: safeError };

  function request(input: unknown) {
    // Exercise the wire boundary with payloads that bypass TypeScript.
    return run(input as Parameters<typeof queryStudentTimeline>[0] & Parameters<typeof queryStudentReport>[0]);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentWorkspace.mockResolvedValue(workspace);
  });

  it("uses authenticated ownership, bounds text and drops reversed dates without revalidating", async () => {
    const query = "r".repeat(INPUT_LIMITS.evidenceSearch);
    const normalized = { query, tags: ["fluency"], ...page };
    read.mockResolvedValueOnce(result);

    await expect(request({
      studentId,
      workspaceId: "workspace_elsewhere",
      [field]: {
        ...page,
        query: `  ${query}extra `,
        tags: ["#Fluency", "fluency"],
        from: "2026-03-10",
        to: "2026-03-09",
        fromOffsetMinutes: 240,
        toOffsetMinutes: 240,
      },
    })).resolves.toEqual({
      success: true,
      [dataKey]: result,
      appliedFilters: { ...normalized, ...("page" in page ? { page: 1 } : {}) },
    });
    expect(read).toHaveBeenCalledExactlyOnceWith(workspace.workspaceId, studentId, normalized);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps a valid one-sided date and drops invalid dates and dates missing an offset", async () => {
    read.mockResolvedValue(result);
    await request({
      studentId,
      [field]: { ...filters, ...page, from: "2026-02-30", fromOffsetMinutes: 240, to: "2026-03-09" },
    });
    expect(read).toHaveBeenLastCalledWith(workspace.workspaceId, studentId, { ...filters, ...page });
    await request({
      studentId,
      [field]: { ...filters, ...page, from: "2026-03-08", fromOffsetMinutes: 0, to: "2026-03-09" },
    });
    expect(read).toHaveBeenLastCalledWith(workspace.workspaceId, studentId, {
      ...filters, ...page, from: "2026-03-08", fromOffsetMinutes: 0,
    });
  });

  it.each([
    null,
    { ...validRequest, studentId: "x".repeat(INPUT_LIMITS.identifier + 1) },
    { ...validRequest, studentId: 7 },
    { studentId, [field]: { ...filters, ...page, query: 7 } },
    { studentId, [field]: { ...filters, ...page, tags: [7] } },
    { studentId, [field]: { ...filters, ...page, topic: null } },
    { studentId, [field]: { ...filters, ...page, fromOffsetMinutes: Infinity } },
    { studentId, [field]: { ...filters, ...page, toOffsetMinutes: "240" } },
    ...(field === "input" ? [{ studentId, input: { ...filters, page: "2" } }] : []),
  ])("rejects malformed request %j before any workspace or evidence read", async (input) => {
    await expect(request(input)).resolves.toEqual(safeFailure);
    expect(mocks.getCurrentWorkspace).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each(["AUTH_REQUIRED", "BETA_AGREEMENT_REQUIRED"])("fails closed for %s", async (code) => {
    mocks.getCurrentWorkspace.mockRejectedValueOnce(Object.assign(new Error("workspace unavailable"), { code }));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(request(validRequest)).resolves.toEqual(safeFailure);
      expect(read).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it.each(["student_missing", "student_archived", "student_elsewhere"])(
    "uses uniform copy when %s is outside the active roster",
    async (id) => {
      read.mockResolvedValueOnce(null);
      await expect(request({ ...validRequest, studentId: id })).resolves.toEqual({
        success: false, error: "This student could not be found on your roster.",
      });
      expect(read).toHaveBeenCalledExactlyOnceWith(workspace.workspaceId, id, { ...filters, ...page });
    }
  );

  it("reports the allowlisted operation and keeps filter terms out of logs and response", async () => {
    const query = "sentinel filter term";
    const failure = new Error(query);
    read.mockRejectedValueOnce(failure);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(request({ studentId, [field]: { ...filters, ...page, query } })).resolves.toEqual(safeFailure);
      expect(captureOperationalError).toHaveBeenCalledExactlyOnceWith(operation, failure);
      expect(consoleError).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ operation }));
      expect(JSON.stringify(consoleError.mock.calls)).not.toContain(query);
      expect(mocks.revalidatePath).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });
});
