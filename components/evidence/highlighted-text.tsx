/** Marks where a search matched, so a teacher sees why a note was found. */
export function HighlightedText({
  text,
  words,
}: {
  text: string;
  words: readonly string[];
}) {
  const needles = words
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .filter(Boolean);
  if (needles.length === 0) return text;

  // Splitting on a captured group leaves every match at an odd position.
  return text
    .split(new RegExp(`(${needles.join("|")})`, "gi"))
    .map((part, index) =>
      index % 2 === 1 ? (
        <mark key={index} className="rounded-[3px] bg-well px-0.5 text-fg">
          {part}
        </mark>
      ) : (
        part
      )
    );
}
