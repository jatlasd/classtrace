import type { Prisma } from "@/lib/generated/prisma/client";
import { normalizeTag } from "@/lib/format-tag";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

type EvidenceWhere = Prisma.EvidenceRecordWhereInput;

const MAX_WORDS = 8;

/** The words of a search, each of which has to be found. */
export function searchWords(text: string): string[] {
  return [
    ...new Set(
      text
        .slice(0, INPUT_LIMITS.evidenceSearch)
        .split(/\s+/)
        .map((word) => word.replace(/^["'“‘(]+|["'”’),.;:!?]+$/g, ""))
        .filter((word) => word.replace(/^[@#]+/, ""))
    ),
  ].slice(0, MAX_WORDS);
}

const containing = (value: string) => ({
  contains: value,
  mode: "insensitive" as const,
});

/**
 * Finds one word in anything a teacher can see on a saved record. An @ looks
 * only at handles, and a # only at tags, including one still being typed.
 */
export function evidenceWordWhere(
  workspaceId: string,
  word: string
): EvidenceWhere {
  if (word.startsWith("@")) {
    return {
      rosterStudent: {
        workspaceId,
        archivedAt: null,
        mentionHandle: containing(word.slice(1)),
      },
    };
  }

  const tag = { tags: { has: normalizeTag(word).toLowerCase() } };
  if (word.startsWith("#")) {
    return { OR: [tag, { evidenceNote: containing(word) }] };
  }

  return {
    OR: [
      { evidenceNote: containing(word) },
      { summary: containing(word) },
      {
        rosterStudent: {
          workspaceId,
          archivedAt: null,
          OR: [
            { displayName: containing(word) },
            { mentionHandle: containing(word) },
          ],
        },
      },
      { classGroup: { name: containing(word) } },
      { evidenceType: containing(word) },
      { topic: containing(word) },
      { performance: containing(word) },
      { behavior: containing(word) },
      { followUpNotes: containing(word) },
      tag,
    ],
  };
}
