import { SAVED_EVIDENCE_CLASSIFICATION_LABELS } from "@/lib/evidence/evidence-classifications";
import type {
  ExploreEvidenceOptions,
  ExploreEvidenceQuery,
} from "@/lib/evidence/explore-evidence-contract";
import { DATE_RULE_LABELS } from "./explore-query-summary";

export type FilterSuggestion = {
  label: string;
  kind: "Student" | "Topic" | "Tag" | "Type" | "Class" | "Date";
  query: ExploreEvidenceQuery;
};

const MAX_SUGGESTIONS = 4;

/**
 * Filters that mean what the teacher is typing. Choosing one replaces the
 * words, so "nina" becomes the student and not every note that mentions them.
 */
export function suggestFilters(
  query: ExploreEvidenceQuery,
  options: ExploreEvidenceOptions
): FilterSuggestion[] {
  const typed = query.text.trim().toLowerCase();
  const needle = typed.replace(/^[@#]/, "");
  if (needle.length < 2) return [];

  const rest = { ...query, text: "" };
  const add = (ids: string[], id: string) => [...ids, id];
  const everything: (FilterSuggestion & { chosen: boolean; also?: string })[] = [
    ...options.students.map(({ id, label, description }) => ({
      label,
      kind: "Student" as const,
      also: description.match(/^@(\S+)/)?.[1],
      chosen: query.studentIds.includes(id),
      query: { ...rest, studentIds: add(query.studentIds, id) },
    })),
    ...options.topics.map(({ id, label }) => ({
      label,
      kind: "Topic" as const,
      chosen: query.topics.includes(id),
      query: { ...rest, topics: add(query.topics, id) },
    })),
    ...options.tags.map(({ id, label }) => ({
      label,
      kind: "Tag" as const,
      also: id,
      chosen: query.tags.includes(id),
      query: { ...rest, tags: add(query.tags, id) },
    })),
    ...SAVED_EVIDENCE_CLASSIFICATION_LABELS.map((label) => ({
      label,
      kind: "Type" as const,
      chosen: query.evidenceTypes.includes(label),
      query: { ...rest, evidenceTypes: add(query.evidenceTypes, label) },
    })),
    ...options.classes.map(({ id, label }) => ({
      label,
      kind: "Class" as const,
      chosen: query.classIds.includes(id),
      query: { ...rest, classIds: add(query.classIds, id) },
    })),
    ...(["last7", "last30", "thisMonth"] as const).map((rule) => ({
      label: DATE_RULE_LABELS[rule],
      kind: "Date" as const,
      chosen: query.date.rule === rule,
      query: { ...rest, date: { rule } },
    })),
  ];

  const startsWord = new RegExp(
    `(^|[^a-z0-9])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`
  );
  return everything
    .filter(
      ({ chosen, kind, label, also }) =>
        !chosen &&
        (!typed.startsWith("@") || kind === "Student") &&
        (!typed.startsWith("#") || kind === "Tag") &&
        (startsWord.test(label.toLowerCase()) ||
          Boolean(also && startsWord.test(also.toLowerCase())))
    )
    .slice(0, MAX_SUGGESTIONS)
    .map(({ label, kind, query: next }) => ({ label, kind, query: next }));
}
