import type { CaptureRosterStudent } from "./resolve-capture-students";

const MAX_SUGGESTIONS = 3;

function comparable(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

/** Counts typos: a swap of two neighboring letters is one mistake, not two. */
function editDistance(left: string, right: string): number {
  const rows = Array.from({ length: left.length + 1 }, (_row, i) =>
    Array.from({ length: right.length + 1 }, (_column, j) =>
      i === 0 ? j : j === 0 ? i : 0
    )
  );

  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      const substitution = left[i - 1] === right[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + substitution
      );
      if (
        i > 1 &&
        j > 1 &&
        left[i - 1] === right[j - 2] &&
        left[i - 2] === right[j - 1]
      ) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }

  return rows[left.length][right.length];
}

function typoDistance(mention: string, name: string): number | null {
  const [shorter, longer] =
    mention.length <= name.length ? [mention, name] : [name, mention];
  if (shorter.length >= 3 && longer.startsWith(shorter)) return 1;

  const allowed = shorter.length <= 4 ? 1 : 2;
  const distance = editDistance(mention, name);
  return distance <= allowed ? distance : null;
}

/**
 * Roster students a mistyped mention probably meant, closest first. These are
 * only offered: the teacher still chooses who the evidence belongs to.
 */
export function suggestRosterMatches(
  mention: string,
  roster: CaptureRosterStudent[]
): CaptureRosterStudent[] {
  const typed = comparable(mention);
  if (typed.length < 2) return [];

  return roster
    .flatMap((student) => {
      const names = [
        student.mentionHandle,
        student.displayName,
        ...student.displayName.split(/\s+/),
      ].map(comparable);
      const distances = names
        .filter(Boolean)
        .map((name) => typoDistance(typed, name))
        .filter((distance) => distance !== null);
      return distances.length > 0
        ? [{ student, distance: Math.min(...distances) }]
        : [];
    })
    .sort((left, right) => left.distance - right.distance)
    .slice(0, MAX_SUGGESTIONS)
    .map(({ student }) => student);
}
