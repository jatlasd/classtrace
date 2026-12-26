import type {
  ExploreDateCondition,
  ExploreEvidenceOptions,
  ExploreEvidenceQuery,
} from "@/lib/evidence/explore-evidence-contract";
import { DATE_RULE_LABELS, type FilterSummary } from "./explore-filters";

function joinAll(names: string[], joiner: string): string {
  if (names.length <= 2) return names.join(` ${joiner} `);
  return `${names.slice(0, -1).join(", ")}, ${joiner} ${names.at(-1)}`;
}

function describeDateSlot(date: ExploreDateCondition): string {
  if (date.rule === "exact")
    return dateFromKey(date.date)
      ? formatEvidenceDate(`${date.date}T00:00:00`)
      : "a date";
  if (date.rule === "range") {
    return dateFromKey(date.startDate) && dateFromKey(date.endDate)
      ? `${formatEvidenceDate(`${date.startDate}T00:00:00`)} to ${formatEvidenceDate(`${date.endDate}T00:00:00`)}`
      : "a date range";
  }
  if (date.rule === "last7") return "the last 7 days";
  if (date.rule === "last30") return "the last 30 days";
  if (date.rule === "thisMonth") return "this month";
  return "all time";
}

function dateFromKey(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatEvidenceDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function dateValidationError(date: ExploreDateCondition): string | null {
  if (date.rule === "exact" && !dateFromKey(date.date)) {
    return "Choose the exact date before showing results.";
  }
  if (date.rule === "range") {
    if (!dateFromKey(date.startDate) || !dateFromKey(date.endDate)) {
      return "Choose both dates before showing results.";
    }
    if (date.startDate > date.endDate) {
      return "The start date must be on or before the end date.";
    }
  }
  return null;
}

export function describeExploreQuery(
  query: ExploreEvidenceQuery,
  options: ExploreEvidenceOptions
) {
  const names = (ids: string[], choices: { id: string; label: string }[]) =>
    ids.map((id) => choices.find((choice) => choice.id === id)?.label ?? id);
  const students = names(query.studentIds, options.students);
  const classes = names(query.classIds, options.classes);
  const allTags = names(query.tags.includeAll, options.tags);
  const anyTags = names(query.tags.includeAny, options.tags);
  const excluded = names(query.tags.exclude, options.tags);
  const date = describeDateSlot(query.date);
  const { evidenceTypes, topics, photo } = query;

  const labels: FilterSummary = {};
  if (students.length) labels.student = "Student: " + students.join(", ");
  if (query.date.rule !== "all") {
    labels.date =
      query.date.rule === "exact" || query.date.rule === "range"
        ? date
        : DATE_RULE_LABELS[query.date.rule];
  }
  if (classes.length) labels.class = "Class at capture: " + classes.join(", ");
  if (evidenceTypes.length) labels.type = "Type: " + evidenceTypes.join(", ");
  if (topics.length) labels.topic = "Topic: " + topics.join(", ");
  const tags = [];
  if (allTags.length) {
    const prefix = allTags.length > 1 ? "Tags (all): " : "Tags: ";
    tags.push(prefix + allTags.join(", "));
  }
  if (anyTags.length) tags.push("Tags (any): " + anyTags.join(", "));
  if (excluded.length) tags.push("Without tags: " + excluded.join(", "));
  if (tags.length) labels.tags = tags.join(" · ");
  if (photo !== "either") {
    labels.photo = photo === "with" ? "With a photo" : "Without a photo";
  }

  const tagParts = [joinAll(allTags, "and"), joinAll(anyTags, "or")].filter(
    Boolean
  );
  const question = [
    "Evidence for ",
    students.length ? joinAll(students, "or") : "any student",
    classes.length ? ` in ${joinAll(classes, "or")}` : "",
    evidenceTypes.length ? ` as ${joinAll(evidenceTypes, "or")}` : "",
    topics.length ? ` about ${joinAll(topics, "or")}` : "",
    tagParts.length ? ` tagged ${tagParts.join(" plus ")}` : "",
    excluded.length ? ` but not ${joinAll(excluded, "or")}` : "",
    ` from ${date}`,
    labels.photo ? ` ${labels.photo.toLowerCase()}` : "",
    ".",
  ].join("");
  return { labels, question };
}
