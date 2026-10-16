import { describe, expect, it } from "vitest";
import { SAVED_EVIDENCE_CLASSIFICATIONS } from "@/lib/evidence/evidence-classifications";
import { BEHAVIOR_LEXICON } from "./match-behavior";
import { COMMUNICATION_LEXICON } from "./match-communication";
import { CONTEXT_LEXICON } from "./match-context";
import { DOMAIN_LEXICON } from "./match-domain";
import { EVIDENCE_QUALITY_LEXICON } from "./match-evidence-quality";
import { NOTE_TYPE_LEXICON } from "./match-note-type";
import { PERFORMANCE_LEXICON } from "./match-performance";
import { SEVERITY_LEXICON } from "./match-severity";
import { SKILLS_BY_DOMAIN } from "./match-skill";
import { SUPPORTS_LEXICON } from "./match-supports";
import { compileLexicon, type CompiledLexicon } from "./matcher-utils";
import { tokenizeSegments } from "./tokenize-note";

const SKILL_LEXICONS = Object.fromEntries(
  Object.entries(SKILLS_BY_DOMAIN).map(([domain, lexicon]) => [
    `skill:${domain}`,
    compileLexicon(lexicon),
  ])
);

const LEXICONS: Record<string, CompiledLexicon> = {
  behavior: BEHAVIOR_LEXICON,
  communication: COMMUNICATION_LEXICON,
  context: CONTEXT_LEXICON,
  domain: DOMAIN_LEXICON,
  evidenceQuality: EVIDENCE_QUALITY_LEXICON,
  noteType: NOTE_TYPE_LEXICON,
  performance: PERFORMANCE_LEXICON,
  severity: SEVERITY_LEXICON,
  supports: SUPPORTS_LEXICON,
  ...SKILL_LEXICONS,
};

/** Saved records and timeline filters already use these values. */
const LEGACY_KEYS: Record<string, string[]> = {
  noteType: [
    "academic_check_in",
    "behavior_observation",
    "communication_log",
    "accommodation_log",
    "assessment_observation",
    "progress_monitoring",
    "general_observation",
  ],
  domain: [
    "math",
    "reading",
    "writing",
    "behavior_social_emotional",
    "executive_functioning",
    "communication",
  ],
  "skill:math": [
    "multiplying_fractions",
    "dividing_fractions",
    "adding_fractions",
    "subtracting_fractions",
    "simplifying_fractions",
    "order_of_operations",
    "combining_like_terms",
    "coordinate_plane",
    "integer_operations",
    "equations",
    "word_problems",
  ],
  performance: [
    "struggling",
    "improving",
    "independent",
    "needed_support",
    "incorrect",
    "correct",
    "incomplete",
    "refused_or_avoided",
  ],
  behavior: [
    "off_task",
    "refusal",
    "shutdown",
    "peer_conflict",
    "disruption",
    "redirection",
    "work_initiation",
    "attention",
    "participation",
    "avoidance",
  ],
};

const FUNCTION_WORDS = [
  "all", "also", "am", "an", "and", "any", "are", "as", "at", "be", "been",
  "both", "but", "by", "can", "could", "did", "do", "does", "each", "for",
  "from", "had", "has", "have", "he", "her", "here", "him", "his", "how", "i",
  "if", "in", "into", "is", "it", "its", "just", "me", "more", "most", "my",
  "of", "on", "one", "or", "our", "out", "over", "she", "so", "some", "than",
  "that", "the", "their", "them", "then", "there", "these", "they", "this",
  "those", "to", "too", "up", "us", "very", "was", "we", "were", "what",
  "when", "where", "which", "while", "who", "why", "will", "with", "would",
  "you", "your",
];

describe("lexicon integrity", () => {
  it("keeps note types in sync with saved evidence classifications", () => {
    expect([...NOTE_TYPE_LEXICON.keys].sort()).toEqual(
      SAVED_EVIDENCE_CLASSIFICATIONS.map(({ parserKey }) => parserKey).sort()
    );
  });

  it("keeps every key that saved evidence may already use", () => {
    for (const [name, keys] of Object.entries(LEGACY_KEYS)) {
      expect(LEXICONS[name].keys, name).toEqual(expect.arrayContaining(keys));
    }
  });

  it.each(Object.entries(LEXICONS))(
    "%s gives each full-strength phrase to only one key",
    (_name, lexicon) => {
      const keysByPhrase = new Map<string, Set<string>>();
      for (const entry of lexicon.entries) {
        if (entry.weight < 1) continue;
        const identity = `${entry.exact}:${entry.match.join(" ")}`;
        keysByPhrase.set(
          identity,
          (keysByPhrase.get(identity) ?? new Set()).add(entry.key)
        );
      }

      const shared = [...keysByPhrase].filter(([, keys]) => keys.size > 1);
      expect(shared.map(([phrase, keys]) => `${phrase} → ${[...keys]}`)).toEqual(
        []
      );
    }
  );

  it.each(Object.entries(LEXICONS))(
    "%s has no unguarded twin of a guarded phrase",
    (_name, lexicon) => {
      const isGuarded = (entry: (typeof lexicon.entries)[number]) =>
        entry.notBefore.length +
          entry.notAfter.length +
          entry.near.length +
          entry.notNear.length >
        0;
      const guarded = new Set(
        lexicon.entries
          .filter(isGuarded)
          .map((entry) => `${entry.exact}:${entry.match.join(" ")}`)
      );
      const twins = lexicon.entries
        .filter((entry) => !isGuarded(entry))
        .filter((entry) => guarded.has(`${entry.exact}:${entry.match.join(" ")}`))
        .map((entry) => `${entry.key}: ${entry.phrase}`);

      expect(twins).toEqual([]);
    }
  );

  it.each(Object.entries(LEXICONS))(
    "%s has no one-word phrase that a common function word stems into",
    (_name, lexicon) => {
      // "them" once stemmed like "theme", turning "lined them up" into a topic.
      const functionWordStems = new Map(
        FUNCTION_WORDS.flatMap((word) =>
          tokenizeSegments(word).flatMap(({ tokens }) =>
            tokens.map((token) => [token.stem, word] as const)
          )
        )
      );
      const collisions = lexicon.entries
        .filter((entry) => !entry.exact && entry.match.length === 1)
        .filter((entry) => functionWordStems.has(entry.match[0]))
        .filter(
          (entry) => functionWordStems.get(entry.match[0]) !== entry.phrase.toLowerCase()
        )
        .map(
          (entry) =>
            `${entry.key}: "${entry.phrase}" matches "${functionWordStems.get(entry.match[0])}"`
        );

      expect(collisions).toEqual([]);
    }
  );

  it("gives every skill one subject and a label distinct from subjects", () => {
    const skillKeys = Object.values(SKILLS_BY_DOMAIN).flatMap(Object.keys);

    expect(new Set(skillKeys).size).toBe(skillKeys.length);
    for (const domain of DOMAIN_LEXICON.keys) {
      expect(skillKeys).not.toContain(domain);
    }
  });
});
