import type {
  ExploreEvidenceOptions,
  ExploreFilingOption,
} from "@/lib/evidence/explore-evidence-contract";
import type {
  EvidenceCount,
  StudentEvidenceOverview,
} from "@/lib/evidence/student-evidence-overview";

const counted = (counts: EvidenceCount[], prefix = ""): ExploreFilingOption[] =>
  counts.map(({ label, count }) => ({
    id: label,
    label: `${prefix}${label}`,
    description: String(count),
  }));

/** Filters for one student: only what they have, with how much of it. */
export function studentFilterOptions({
  student,
  followUpCount,
  photoCount,
  types,
  topics,
  tags,
}: StudentEvidenceOverview): ExploreEvidenceOptions {
  return {
    students: [
      {
        id: student.id,
        label: student.displayName,
        description: `@${student.mentionHandle}`,
      },
    ],
    classes: [],
    types: counted(types),
    topics: counted(topics),
    tags: counted(tags, "#"),
    counts: { withFollowUp: followUpCount, withPhoto: photoCount },
  };
}
