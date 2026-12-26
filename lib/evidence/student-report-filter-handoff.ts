import {
  hasStudentTimelineFilters,
  isStudentTimelineFilters,
  normalizeStudentTimelineFilters,
  type StudentTimelineFilters,
} from "@/lib/evidence/student-timeline-query";
import { isObject } from "@/lib/validation/is-object";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

export const STUDENT_REPORT_FILTER_HANDOFF_KEY =
  "classtrace:student-report-filter-handoff:v1";
export const STUDENT_REPORT_FILTER_HANDOFF_TTL_MS = 5 * 60 * 1000;

type HandoffStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function validId(id: string): boolean {
  return id.trim().length > 0 && id.length <= INPUT_LIMITS.identifier;
}

export function saveStudentReportFilterHandoff(
  storage: HandoffStorage | null,
  workspaceId: string,
  studentId: string,
  filters: StudentTimelineFilters,
  now = Date.now()
): boolean {
  if (!storage) return false;

  try {
    const normalized = normalizeStudentTimelineFilters(filters);
    if (!validId(workspaceId) || !validId(studentId) || !hasStudentTimelineFilters(normalized)) {
      clearStudentReportFilterHandoff(storage);
      return false;
    }

    storage.setItem(STUDENT_REPORT_FILTER_HANDOFF_KEY, JSON.stringify({
      version: 1,
      workspaceId,
      studentId,
      expiresAt: now + STUDENT_REPORT_FILTER_HANDOFF_TTL_MS,
      filters: normalized,
    }));
    return true;
  } catch {
    clearStudentReportFilterHandoff(storage);
    return false;
  }
}

export function consumeStudentReportFilterHandoff(
  storage: HandoffStorage | null,
  workspaceId: string,
  studentId: string,
  now = Date.now()
): StudentTimelineFilters | null {
  if (!storage) return null;

  try {
    const raw = storage.getItem(STUDENT_REPORT_FILTER_HANDOFF_KEY);
    if (raw === null) return null;

    storage.removeItem(STUDENT_REPORT_FILTER_HANDOFF_KEY);
    const payload: unknown = JSON.parse(raw);
    if (
      !validId(workspaceId) || !validId(studentId) ||
      !isObject(payload) ||
      payload.version !== 1 ||
      payload.workspaceId !== workspaceId ||
      payload.studentId !== studentId ||
      typeof payload.expiresAt !== "number" ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= now ||
      !isStudentTimelineFilters(payload.filters)
    ) {
      return null;
    }

    const filters = normalizeStudentTimelineFilters(payload.filters);
    return hasStudentTimelineFilters(filters) ? filters : null;
  } catch {
    return null;
  }
}

export function clearStudentReportFilterHandoff(storage: HandoffStorage | null): void {
  try {
    storage?.removeItem(STUDENT_REPORT_FILTER_HANDOFF_KEY);
  } catch {
    // Session storage may be unavailable.
  }
}
