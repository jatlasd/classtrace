import type { StudentTimelineResult } from "@/lib/evidence/student-timeline-records";
import {
  isDateKey,
  isTimezoneOffset,
  shiftDateKey,
  startOfDateKey,
} from "@/lib/evidence/date-key";
import { getSavedEvidenceClassificationByLabel } from "@/lib/evidence/evidence-classifications";
import { normalizeTag } from "@/lib/format-tag";
import { isObject } from "@/lib/validation/is-object";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

export const STUDENT_TIMELINE_PAGE_SIZE = 20;
const MAX_STUDENT_TIMELINE_PAGE = 10_000;
export const MAX_STUDENT_TIMELINE_TAGS = 10;

export type StudentTimelineFilters = {
  query: string;
  evidenceType?: string;
  topic?: string;
  tags: string[];
  from?: string;
  to?: string;
  fromOffsetMinutes?: number;
  toOffsetMinutes?: number;
};

export type StudentTimelineInput = StudentTimelineFilters & {
  page: number;
};

export function isStudentTimelineFilters(filters: unknown): filters is StudentTimelineFilters {
  if (!isObject(filters)) return false;

  return (
    typeof filters.query === "string" &&
    Array.isArray(filters.tags) &&
    filters.tags.every((tag) => typeof tag === "string") &&
    [filters.evidenceType, filters.topic, filters.from, filters.to].every(
      (field) => field === undefined || typeof field === "string"
    ) &&
    [filters.fromOffsetMinutes, filters.toOffsetMinutes].every(
      (offset) => offset === undefined ||
        (typeof offset === "number" && Number.isFinite(offset))
    )
  );
}

function normalizePage(value: unknown): number {
  return typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= MAX_STUDENT_TIMELINE_PAGE
    ? value
    : 1;
}

function normalizeOffset(value: unknown): number | undefined {
  return isTimezoneOffset(value) ? value : undefined;
}

function normalizeTags(values: string[]): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();

  for (const value of values) {
    const tag = normalizeTag(value)
      .slice(0, INPUT_LIMITS.tag)
      .toLowerCase();
    if (!tag || seen.has(tag)) continue;
    tags.push(tag);
    seen.add(tag);
    if (tags.length === MAX_STUDENT_TIMELINE_TAGS) break;
  }

  return tags;
}

export function normalizeStudentTimelineFilters(
  input: StudentTimelineFilters
): StudentTimelineFilters {
  const query = input.query.trim().slice(0, INPUT_LIMITS.evidenceSearch);
  const evidenceType = input.evidenceType?.trim();
  const savedClassification = evidenceType
    ? getSavedEvidenceClassificationByLabel(evidenceType)
    : undefined;
  const topic = input.topic?.trim().slice(0, INPUT_LIMITS.evidenceField);
  const tags = normalizeTags(input.tags);
  const from = input.from && isDateKey(input.from)
    ? input.from
    : undefined;
  const to = input.to && isDateKey(input.to)
    ? input.to
    : undefined;
  const fromOffsetMinutes = normalizeOffset(input.fromOffsetMinutes);
  const toOffsetMinutes = normalizeOffset(input.toOffsetMinutes);
  const validRange = !from || !to || from <= to;
  const fromUsable = Boolean(
    from && fromOffsetMinutes !== undefined && validRange
  );
  const toUsable = Boolean(to && toOffsetMinutes !== undefined && validRange);

  return {
    query,
    tags,
    ...(savedClassification
      ? { evidenceType: savedClassification.label }
      : {}),
    ...(topic ? { topic } : {}),
    ...(fromUsable && from ? { from, fromOffsetMinutes } : {}),
    ...(toUsable && to ? { to, toOffsetMinutes } : {}),
  };
}

export function normalizeStudentTimelineInput(
  input: StudentTimelineInput
): StudentTimelineInput {
  return { ...normalizeStudentTimelineFilters(input), page: normalizePage(input.page) };
}

export function studentTimelineFiltersKey(filters: StudentTimelineFilters): string {
  const normalized = normalizeStudentTimelineFilters(filters);
  return JSON.stringify({ ...normalized, tags: [...normalized.tags].sort() });
}

export function hasStudentTimelineFilters(
  filters: StudentTimelineFilters
): boolean {
  return Boolean(
    filters.query ||
      filters.evidenceType ||
      filters.topic ||
      filters.tags.length > 0 ||
      filters.from ||
      filters.to
  );
}

export function studentTimelineDateRange(filters: StudentTimelineFilters) {
  return {
    ...(filters.from && filters.fromOffsetMinutes !== undefined
      ? { gte: startOfDateKey(filters.from, filters.fromOffsetMinutes) }
      : {}),
    ...(filters.to && filters.toOffsetMinutes !== undefined
      ? { lt: startOfDateKey(shiftDateKey(filters.to, 1), filters.toOffsetMinutes) }
      : {}),
  };
}

// Only a complete, unfiltered first page can answer structured filters locally.
// Text search relies on the database's substring and tag matching rules.
export function filterLoadedTimeline(
  initial: StudentTimelineResult,
  input: StudentTimelineInput
) {
  const { records, totalMatches, page, hasOlder, hasNewer } = initial.results;
  const filters = normalizeStudentTimelineInput(input);
  if (
    filters.query || filters.page !== 1 || page !== 1 || hasOlder || hasNewer ||
    records.length !== totalMatches || totalMatches !== initial.summary.totalEvidenceCount
  ) return null;

  const { gte, lt } = studentTimelineDateRange(filters);
  const matches = records.filter((record) => {
    if (filters.evidenceType && record.evidenceType !== filters.evidenceType) return false;
    if (filters.topic && record.topic?.toLowerCase() !== filters.topic.toLowerCase()) return false;
    if (filters.tags.length && !filters.tags.some((tag) => record.tags.includes(tag))) return false;
    const time = Date.parse(record.evidenceDate);
    return (!gte || time >= gte.getTime()) && (!lt || time < lt.getTime());
  });

  return {
    success: true as const,
    timeline: {
      results: { ...initial.results, records: matches, totalMatches: matches.length },
    },
    appliedFilters: filters,
  };
}
