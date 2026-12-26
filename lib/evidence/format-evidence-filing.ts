import { formatTagLabel } from "@/lib/format-tag";
import type { InterpretationFields } from "./capture-validation";

/** The one-line form of how evidence is filed, used wherever a draft is listed. */
export function formatEvidenceFiling(
  fields: Pick<
    InterpretationFields,
    "evidenceType" | "topic" | "performance" | "behavior" | "tags"
  >
): string {
  return [
    fields.evidenceType,
    fields.topic,
    fields.performance,
    ...(fields.behavior ?? []),
    ...fields.tags.map((tag) => formatTagLabel(tag).toLowerCase()),
  ]
    .filter(Boolean)
    .join(" · ");
}
