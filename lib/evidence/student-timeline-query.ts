import { getSavedEvidenceClassificationByLabel } from "@/lib/evidence/evidence-classifications";
import { normalizeTag } from "@/lib/format-tag";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

export const STUDENT_TIMELINE_PAGE_SIZE = 20;
export const MAX_STUDENT_TIMELINE_PAGE = 10_000;
export const MAX_STUDENT_TIMELINE_TAGS = 10;
export const MAX_TIMEZONE_OFFSET_MINUTES = 14 * 60;

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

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

export function isValidStudentTimelineDate(value: string): boolean {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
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
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= -MAX_TIMEZONE_OFFSET_MINUTES &&
    value <= MAX_TIMEZONE_OFFSET_MINUTES
    ? value
    : undefined;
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
  const from = input.from && isValidStudentTimelineDate(input.from)
    ? input.from
    : undefined;
  const to = input.to && isValidStudentTimelineDate(input.to)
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
