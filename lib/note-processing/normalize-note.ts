const SHORTHAND_EXPANSIONS: [RegExp, string][] = [
  [/\bw\/o\b/g, " without "],
  [/\bw\/out\b/g, " without "],
  [/\bw\//g, " with "],
  [/\bb\/c\b/g, " because "],
  [/\bhw\b/g, " homework "],
  [/\bcw\b/g, " classwork "],
  [/\bsm\.? ?gr(?:ou)?p\b/g, " small group "],
  [/\bsmgrp\b/g, " small group "],
  [/\bgrp\b/g, " group "],
  [/\bmtg\b/g, " meeting "],
  [/\bconf\b/g, " conference "],
  [/\bptc\b/g, " parent teacher conference "],
  [/\bredirs\b/g, " redirections "],
  [/\bredir\b/g, " redirection "],
  [/\b1 ?: ?1\b/g, " one on one "],
  [/\b1 on 1\b/g, " one on one "],
  [/\bi-ready\b/g, " iready "],
  [/\bext\.? time\b/g, " extended time "],
  [/\baccoms\b/g, " accommodations "],
  [/\baccom\b/g, " accommodation "],
  [/\bprobs\b/g, " problems "],
  [/\bqs\b/g, " questions "],
  [/\bpts\b/g, " points "],
  [/\b(\d+) ?mins?\b/g, " $1 minutes "],
  [/\b(\d+) ?secs?\b/g, " $1 seconds "],
  [/\b(\d+) ?hrs?\b/g, " $1 hours "],
  [/&/g, " and "],
  [/->|→/g, " → "],
];

/**
 * Builds the text the matchers read. It never replaces the teacher's raw note
 * or the Evidence-note prefill; it only makes phone keyboards, contractions,
 * and common teacher shorthand comparable with the lexicons.
 */
export function normalizeNoteText(text: string): string {
  let normalized = text
    .normalize("NFKC")
    .replace(/[‘’‛`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/⁄/g, "/")
    .replace(/[—…]/g, " . ")
    .replace(/–/g, "-")
    .toLowerCase();

  for (const [pattern, replacement] of SHORTHAND_EXPANSIONS) {
    normalized = normalized.replace(pattern, replacement);
  }

  return normalized
    .replace(/\bwon't\b/g, "will not")
    .replace(/\bcan't\b/g, "can not")
    .replace(/\bcannot\b/g, "can not")
    .replace(/\b([a-z]+)n't\b/g, "$1 not")
    .replace(/\b([a-z]+)'s\b/g, "$1")
    .replace(/'/g, "")
    .replace(/(?<!\d)-|-(?!\d)/g, " ")
    .replace(/[^\S\n]+/g, " ")
    .trim();
}

/** Tags carry meaning in their parts: `#readingFluency`, `#exit_ticket`. */
export function normalizeTagText(tag: string): string {
  return normalizeNoteText(
    tag.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ")
  );
}
