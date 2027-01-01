import type {
  ExploreDateCondition,
  ExploreEvidenceOptions,
  ExploreEvidenceQuery,
} from "@/lib/evidence/explore-evidence-contract";

export type FilterKey =
  | "student"
  | "date"
  | "type"
  | "topic"
  | "tags"
  | "class";

export const DATE_RULE_LABELS: Record<ExploreDateCondition["rule"], string> = {
  all: "Any time",
  last7: "Last 7 days",
  last30: "Last 30 days",
  thisMonth: "This month",
  range: "Choose dates",
};

function joinAll(names: string[], joiner: string): string {
  if (names.length <= 2) return names.join(` ${joiner} `);
  return `${names.slice(0, -1).join(", ")}, ${joiner} ${names.at(-1)}`;
}

function shorten(names: string[]): string {
  return names.length > 2
    ? `${names.slice(0, 2).join(", ")} +${names.length - 2}`
    : names.join(", ");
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
  if (date.rule !== "range") return null;
  if (!dateFromKey(date.startDate) || !dateFromKey(date.endDate)) {
    return "Choose both dates.";
  }
  return date.startDate > date.endDate
    ? "The first date must be on or before the last."
    : null;
}

function describeDates(date: ExploreDateCondition): string {
  if (date.rule === "last7") return "the last 7 days";
  if (date.rule === "last30") return "the last 30 days";
  if (date.rule === "thisMonth") return "this month";
  if (date.rule === "all" || dateValidationError(date)) return "";
  const [start, end] = [date.startDate, date.endDate].map((key) =>
    formatEvidenceDate(`${key}T00:00:00`)
  );
  return start === end ? start : `${start} to ${end}`;
}

/** What each filter has chosen, and the whole search as a printed sentence. */
export function describeExploreQuery(
  query: ExploreEvidenceQuery,
  options: ExploreEvidenceOptions
): { labels: Partial<Record<FilterKey, string>>; question: string } {
  const names = (ids: string[], choices: { id: string; label: string }[]) =>
    ids.map((id) => choices.find((choice) => choice.id === id)?.label ?? id);
  const students = names(query.studentIds, options.students);
  const classes = names(query.classIds, options.classes);
  const tags = names(query.tags, options.tags);
  const { evidenceTypes, topics } = query;
  const dates = describeDates(query.date);

  const labels: Partial<Record<FilterKey, string>> = {};
  if (students.length) labels.student = shorten(students);
  if (query.date.rule === "range") labels.date = dates || "Choose dates";
  else if (query.date.rule !== "all") labels.date = DATE_RULE_LABELS[query.date.rule];
  if (evidenceTypes.length) labels.type = shorten(evidenceTypes);
  if (topics.length) labels.topic = shorten(topics);
  if (tags.length) labels.tags = shorten(tags);
  if (classes.length) labels.class = shorten(classes);

  const has = [
    query.withPhoto ? "a photo" : "",
    query.withFollowUp ? "a follow-up" : "",
  ].filter(Boolean);
  const narrowed = Object.keys(labels).length > 0 || has.length > 0 || query.text.trim();
  if (!narrowed) return { labels, question: "All saved evidence." };
  const question = [
    "Evidence for ",
    students.length ? joinAll(students, "or") : "any student",
    classes.length ? ` in ${joinAll(classes, "or")}` : "",
    evidenceTypes.length ? ` as ${joinAll(evidenceTypes, "or")}` : "",
    topics.length ? ` about ${joinAll(topics, "or")}` : "",
    tags.length
      ? ` tagged ${joinAll(tags, query.tagMatch === "all" ? "and" : "or")}`
      : "",
    dates ? ` from ${dates}` : "",
    has.length ? ` with ${has.join(" and ")}` : "",
    query.text.trim() ? ` matching “${query.text.trim()}”` : "",
    ".",
  ].join("");
  return { labels, question };
}
