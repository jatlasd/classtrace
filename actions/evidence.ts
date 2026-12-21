"use server";

import { revalidatePath } from "next/cache";
import { getCurrentWorkspace } from "@/lib/auth/get-current-workspace";
import {
  deleteEvidenceForWorkspace,
  type DeleteEvidenceInput,
  type DeleteEvidenceResult,
} from "@/lib/evidence/delete-evidence";
import {
  getEvidenceFeedPageForWorkspace,
  normalizeEvidenceFeedQuery,
  type EvidenceFeedInput,
  type EvidenceFeedPage,
} from "@/lib/evidence/evidence-feed-records";
import {
  exportStudentEvidenceForWorkspace,
  type ExportStudentEvidenceInput,
  type ExportStudentEvidenceResult,
} from "@/lib/evidence/export-student-evidence";
import {
  saveValidatedEvidenceForWorkspace,
  type SaveValidatedEvidenceInput,
  type SaveValidatedEvidenceResult,
} from "@/lib/evidence/save-validated-evidence";
import {
  getStudentReportRecordsForWorkspace,
  type StudentReportRecordsResult,
} from "@/lib/evidence/student-report-records";
import {
  normalizeStudentTimelineFilters,
  normalizeStudentTimelineInput,
  type StudentTimelineFilters,
  type StudentTimelineInput,
} from "@/lib/evidence/student-timeline-query";
import {
  getStudentTimelinePageForWorkspace,
  type StudentTimelineResult,
} from "@/lib/evidence/student-timeline-records";
import { captureOperationalError } from "@/lib/monitoring/capture-operational-error";
import { routes } from "@/lib/routes";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

export type SaveValidatedEvidenceActionInput = SaveValidatedEvidenceInput;
export type SaveValidatedEvidenceActionResult = SaveValidatedEvidenceResult;
export type DeleteEvidenceActionInput = DeleteEvidenceInput;
export type DeleteEvidenceActionResult = DeleteEvidenceResult;
export type ExportStudentEvidenceActionInput = ExportStudentEvidenceInput;
export type ExportStudentEvidenceActionResult = ExportStudentEvidenceResult;
export type QueryEvidenceFeedActionInput = EvidenceFeedInput;
export type QueryEvidenceFeedActionResult =
  | { success: true; feed: EvidenceFeedPage }
  | { success: false; error: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function stringArray(value: unknown): string[] | undefined {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
    ? value
    : undefined;
}

function hasOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

function hasOptionalStringArray(value: unknown): boolean {
  return value === undefined || stringArray(value) !== undefined;
}

async function evidenceInputFromFormData(
  formData: FormData
): Promise<SaveValidatedEvidenceInput | null> {
  const serialized = formData.get("evidence");
  if (
    typeof serialized !== "string" ||
    serialized.length === 0 ||
    serialized.length > INPUT_LIMITS.evidenceFormJson
  ) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized) as unknown;
  } catch {
    return null;
  }

  if (!isObject(parsed)) {
    return null;
  }

  if (
    typeof parsed.rosterStudentId !== "string" ||
    typeof parsed.evidenceDate !== "string" ||
    !hasOptionalString(parsed.evidenceNote) ||
    !hasOptionalString(parsed.summary) ||
    !hasOptionalString(parsed.evidenceType) ||
    !hasOptionalString(parsed.topic) ||
    !hasOptionalString(parsed.performance) ||
    !hasOptionalStringArray(parsed.behavior) ||
    stringArray(parsed.tags) === undefined ||
    !hasOptionalStringArray(parsed.followUpNotes) ||
    typeof parsed.evidenceDateOffsetMinutes !== "number"
  ) {
    return null;
  }

  const tags = stringArray(parsed.tags);
  if (!tags) {
    return null;
  }

  const photoEntry = formData.get("photo");
  let photoBytes: Uint8Array | undefined;
  if (photoEntry instanceof Blob) {
    if (
      photoEntry.size === 0 ||
      photoEntry.size > INPUT_LIMITS.evidencePhotoStoredBytes
    ) {
      return null;
    }
    photoBytes = new Uint8Array(await photoEntry.arrayBuffer());
  } else if (photoEntry !== null) {
    return null;
  }

  return {
    rosterStudentId: parsed.rosterStudentId,
    evidenceDate: parsed.evidenceDate,
    evidenceDateOffsetMinutes: parsed.evidenceDateOffsetMinutes,
    evidenceNote: stringValue(parsed.evidenceNote),
    summary: stringValue(parsed.summary),
    evidenceType: stringValue(parsed.evidenceType),
    topic: stringValue(parsed.topic),
    performance: stringValue(parsed.performance),
    behavior: stringArray(parsed.behavior),
    tags,
    followUpNotes: stringArray(parsed.followUpNotes),
    photoBytes,
  };
}

export async function saveValidatedEvidence(
  formData: FormData
): Promise<SaveValidatedEvidenceActionResult> {
  try {
    const workspace = await getCurrentWorkspace();
    if (formData.get("expectedWorkspace") !== workspace.workspaceId) {
      return { success: false, error: "Your workspace changed. Reload before saving evidence." };
    }
    const input = await evidenceInputFromFormData(formData);
    if (!input) {
      return { success: false, error: "Review the evidence and try again." };
    }
    const result = await saveValidatedEvidenceForWorkspace({
      workspaceId: workspace.workspaceId,
      workspaceCreatedAt: workspace.workspaceCreatedAt,
      input,
    });

    if (result.success) {
      revalidatePath(routes.feed);
      revalidatePath(routes.explore);
      revalidatePath(routes.student(input.rosterStudentId));
      revalidatePath(routes.studentReport(input.rosterStudentId));
    }

    return result;
  } catch (error) {
    captureOperationalError("evidence.save", error);
    return { success: false, error: "Failed to save evidence." };
  }
}

export async function deleteEvidence(
  input: DeleteEvidenceActionInput
): Promise<DeleteEvidenceActionResult> {
  try {
    const workspace = await getCurrentWorkspace();
    const result = await deleteEvidenceForWorkspace({
      workspaceId: workspace.workspaceId,
      input,
    });

    if (result.success) {
      revalidatePath(routes.feed);
      revalidatePath(routes.explore);
      revalidatePath(routes.student(result.rosterStudentId));
      revalidatePath(routes.studentReport(result.rosterStudentId));
    }

    return result;
  } catch (error) {
    captureOperationalError("evidence.delete", error);
    return { success: false, error: "Failed to delete evidence." };
  }
}

export async function exportStudentEvidence(
  input: ExportStudentEvidenceActionInput
): Promise<ExportStudentEvidenceActionResult> {
  try {
    const workspace = await getCurrentWorkspace();

    return await exportStudentEvidenceForWorkspace({
      workspaceId: workspace.workspaceId,
      input,
    });
  } catch (error) {
    captureOperationalError("evidence.export", error);
    return { success: false, error: "Failed to export evidence." };
  }
}

export async function queryEvidenceFeed(
  input: QueryEvidenceFeedActionInput
): Promise<QueryEvidenceFeedActionResult> {
  const failure = {
    success: false,
    error: "We could not load saved evidence. Try again.",
  } as const;

  try {
    const workspace = await getCurrentWorkspace();
    if (
      !isObject(input) ||
      typeof input.query !== "string" ||
      typeof input.page !== "number" ||
      !Number.isFinite(input.page)
    ) {
      return failure;
    }

    const feed = await getEvidenceFeedPageForWorkspace(workspace.workspaceId, {
      page: input.page,
      query: normalizeEvidenceFeedQuery(input.query),
    });
    return { success: true, feed };
  } catch (error) {
    captureOperationalError("evidence.feed", error);
    return failure;
  }
}

type QueryStudentTimelineActionResult =
  | { success: true; timeline: Pick<StudentTimelineResult, "results">; appliedFilters: StudentTimelineInput }
  | { success: false; error: string };

type QueryStudentReportActionResult =
  | { success: true; report: StudentReportRecordsResult; appliedFilters: StudentTimelineFilters }
  | { success: false; error: string };

const studentNotFound = {
  success: false,
  error: "This student could not be found on your roster.",
} as const;

function hasOptionalFiniteNumber(value: unknown): boolean {
  return value === undefined || (typeof value === "number" && Number.isFinite(value));
}

function validStudentId(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= INPUT_LIMITS.identifier &&
    value.trim().length > 0;
}

function validStudentFilters(value: unknown): value is StudentTimelineFilters {
  return isObject(value) &&
    typeof value.query === "string" &&
    stringArray(value.tags) !== undefined &&
    hasOptionalString(value.evidenceType) &&
    hasOptionalString(value.topic) &&
    hasOptionalString(value.from) &&
    hasOptionalString(value.to) &&
    hasOptionalFiniteNumber(value.fromOffsetMinutes) &&
    hasOptionalFiniteNumber(value.toOffsetMinutes);
}

export async function queryStudentTimeline(
  request: { studentId: string; input: StudentTimelineInput }
): Promise<QueryStudentTimelineActionResult> {
  const failure = {
    success: false,
    error: "We could not load this student's evidence. Try again.",
  } as const;

  try {
    if (
      !isObject(request) ||
      !validStudentId(request.studentId) ||
      !validStudentFilters(request.input) ||
      typeof request.input.page !== "number" ||
      !Number.isFinite(request.input.page)
    ) {
      return failure;
    }

    const workspace = await getCurrentWorkspace();
    const filters = normalizeStudentTimelineInput(request.input);
    const timeline = await getStudentTimelinePageForWorkspace(
      workspace.workspaceId,
      request.studentId,
      filters
    );
    if (!timeline) return studentNotFound;

    return {
      success: true,
      timeline,
      appliedFilters: { ...filters, page: timeline.results.page },
    };
  } catch (error) {
    captureOperationalError("evidence.student-timeline", error);
    return failure;
  }
}

export async function queryStudentReport(
  request: { studentId: string; filters: StudentTimelineFilters }
): Promise<QueryStudentReportActionResult> {
  const failure = {
    success: false,
    error: "We could not load this student's report. Try again.",
  } as const;

  try {
    if (
      !isObject(request) ||
      !validStudentId(request.studentId) ||
      !validStudentFilters(request.filters)
    ) {
      return failure;
    }

    const workspace = await getCurrentWorkspace();
    const appliedFilters = normalizeStudentTimelineFilters(request.filters);
    const report = await getStudentReportRecordsForWorkspace(
      workspace.workspaceId,
      request.studentId,
      appliedFilters
    );
    return report ? { success: true, report, appliedFilters } : studentNotFound;
  } catch (error) {
    captureOperationalError("evidence.student-report", error);
    return failure;
  }
}
