import { lightStem, type NoteSegment, type NoteToken } from "./tokenize-note";
import type { DataPoint } from "./types";

function stems(words: string[]): Set<string> {
  return new Set(words.map(lightStem));
}

const SCORE_CONTEXT = stems([
  "accuracy",
  "assessment",
  "check",
  "correct",
  "error",
  "exit",
  "fact",
  "get",
  "got",
  "incorrect",
  "item",
  "missed",
  "mistake",
  "point",
  "probe",
  "problem",
  "question",
  "quiz",
  "right",
  "score",
  "scored",
  "spelling",
  "test",
  "ticket",
  "trial",
  "word",
  "wrong",
]);
const RATIO_UNITS = stems([
  "attempt",
  "fact",
  "item",
  "opportunity",
  "problem",
  "question",
  "step",
  "time",
  "trial",
  "word",
]);
const TRIAL_UNITS = stems(["attempt", "opportunity", "trial"]);
const INVERTING_WORDS = stems([
  "error",
  "incorrect",
  "missed",
  "mistake",
  "wrong",
]);
const DATE_PREFIXES = new Set([
  "after",
  "before",
  "by",
  "due",
  "on",
  "since",
  "until",
]);
const COUNT_UNITS = new Map(
  [
    ["break", "break"],
    ["cue", "prompt"],
    ["error", "error"],
    ["mistake", "error"],
    ["prompt", "prompt"],
    ["redirect", "redirect"],
    ["redirection", "redirect"],
    ["reminder", "reminder"],
    ["time", "time"],
    ["warning", "warning"],
  ].map(([word, unit]) => [lightStem(word), unit])
);
const VAGUE_COUNTS = new Set(["several", "multiple", "many", "numerous"]);
const DURATION_UNITS = stems(["minute", "second", "hour"]);
const WORD_STEM = lightStem("words");
const MAX_COUNT = 50;

type Measure = { value: number; end: number };

function stemAt(tokens: NoteToken[], index: number): string | undefined {
  return tokens[index]?.stem;
}

function isNumber(token: NoteToken | undefined): token is NoteToken & {
  value: number;
} {
  return token?.value !== undefined;
}

function hasNearby(
  tokens: NoteToken[],
  start: number,
  end: number,
  words: Set<string>,
  distance: number
): boolean {
  const from = Math.max(0, start - distance);
  const to = Math.min(tokens.length - 1, end + distance);
  for (let index = from; index <= to; index += 1) {
    if (index >= start && index <= end) continue;
    if (words.has(tokens[index].stem)) return true;
  }
  return false;
}

/** Reads "8", "80%", or "8/10" as one comparable value for trends. */
function readMeasure(tokens: NoteToken[], index: number): Measure | undefined {
  const first = tokens[index];
  if (!isNumber(first)) return undefined;

  const next = tokens[index + 1];
  const denominator = tokens[index + 2];
  if (next?.text === "/" && isNumber(denominator) && denominator.value > 0) {
    return { value: (first.value / denominator.value) * 100, end: index + 2 };
  }
  if (next?.text === "%" || next?.text === "percent") {
    return { value: first.value, end: index + 1 };
  }
  return { value: first.value, end: index };
}

function readTrend(
  tokens: NoteToken[],
  index: number
): { point: DataPoint; end: number } | undefined {
  const startsWithFrom = tokens[index].text === "from";
  const fromMeasure = readMeasure(tokens, startsWithFrom ? index + 1 : index);
  if (!fromMeasure) return undefined;

  let cursor = fromMeasure.end + 1;
  while (
    cursor < tokens.length &&
    !isNumber(tokens[cursor]) &&
    tokens[cursor].text !== "to" &&
    tokens[cursor].text !== "→" &&
    cursor - fromMeasure.end <= 2
  ) {
    cursor += 1;
  }

  const connector = tokens[cursor]?.text;
  const isTrendConnector =
    connector === "→" || (startsWithFrom && connector === "to");
  if (!isTrendConnector) return undefined;

  const toMeasure = readMeasure(tokens, cursor + 1);
  if (!toMeasure) return undefined;

  return {
    point: { kind: "trend", from: fromMeasure.value, to: toMeasure.value },
    end: toMeasure.end,
  };
}

function ratioPoint(
  tokens: NoteToken[],
  start: number,
  end: number,
  numerator: number,
  total: number,
  trialsHint: boolean
): DataPoint {
  const inverted = hasNearby(tokens, start, end, INVERTING_WORDS, 2);
  return {
    kind: "ratio",
    correct: inverted ? total - numerator : numerator,
    total,
    trials: trialsHint || hasNearby(tokens, start, end, TRIAL_UNITS, 3),
  };
}

function readRatio(
  tokens: NoteToken[],
  index: number
): { point: DataPoint; end: number } | undefined {
  const numerator = tokens[index];
  if (!isNumber(numerator)) return undefined;

  // N/M is a score only with nearby score wording; otherwise it may be a date.
  if (tokens[index + 1]?.text === "/") {
    const denominator = tokens[index + 2];
    if (!isNumber(denominator)) return undefined;
    const isTriple =
      tokens[index + 3]?.text === "/" || tokens[index - 1]?.text === "/";
    const isDate = DATE_PREFIXES.has(tokens[index - 1]?.text ?? "");
    const isPlausible =
      numerator.value <= denominator.value &&
      denominator.value > 0 &&
      denominator.value <= 100;
    if (
      isTriple ||
      isDate ||
      !isPlausible ||
      !hasNearby(tokens, index, index + 2, SCORE_CONTEXT, 3)
    ) {
      return undefined;
    }
    return {
      point: ratioPoint(
        tokens,
        index,
        index + 2,
        numerator.value,
        denominator.value,
        false
      ),
      end: index + 2,
    };
  }

  const isOutOf =
    tokens[index + 1]?.text === "out" && tokens[index + 2]?.text === "of";
  const totalIndex = isOutOf ? index + 3 : index + 2;
  const total = tokens[totalIndex];
  if (
    (!isOutOf && tokens[index + 1]?.text !== "of") ||
    !isNumber(total) ||
    total.value === 0 ||
    numerator.value > total.value
  ) {
    return undefined;
  }

  const unit = stemAt(tokens, totalIndex + 1);
  const hasUnit = unit !== undefined && RATIO_UNITS.has(unit);
  if (!isOutOf && !hasUnit) return undefined;

  return {
    point: ratioPoint(
      tokens,
      index,
      totalIndex,
      numerator.value,
      total.value,
      unit !== undefined && TRIAL_UNITS.has(unit)
    ),
    end: hasUnit ? totalIndex + 1 : totalIndex,
  };
}

function readSingleValue(
  tokens: NoteToken[],
  index: number
): { point: DataPoint; end: number } | undefined {
  const token = tokens[index];
  const next = tokens[index + 1];
  const afterNext = tokens[index + 2];

  if (VAGUE_COUNTS.has(token.text)) {
    const unit = next && COUNT_UNITS.get(next.stem);
    return unit ? { point: { kind: "count", unit }, end: index + 1 } : undefined;
  }
  if (!isNumber(token) || !next) return undefined;

  if (next.text === "%" || next.text === "percent") {
    return { point: { kind: "percent", value: token.value }, end: index + 1 };
  }
  if (next.text === "wpm" || next.text === "cwpm") {
    return { point: { kind: "rate", value: token.value }, end: index + 1 };
  }
  if (next.stem === WORD_STEM) {
    const perIndex = tokens.findIndex(
      (candidate, position) =>
        position > index + 1 && position <= index + 3 && candidate.text === "per"
    );
    if (perIndex !== -1 && tokens[perIndex + 1]?.stem === lightStem("minute")) {
      return { point: { kind: "rate", value: token.value }, end: perIndex + 1 };
    }
  }
  if (DURATION_UNITS.has(next.stem)) {
    return { point: { kind: "duration", value: token.value }, end: index + 1 };
  }

  const directUnit = COUNT_UNITS.get(next.stem);
  const describedUnit = afterNext && COUNT_UNITS.get(afterNext.stem);
  const unit = directUnit ?? describedUnit;
  const unitEnd = directUnit ? index + 1 : index + 2;
  // "2 times 3" is multiplication, not a count of occurrences.
  const isMultiplication = unit === "time" && isNumber(tokens[unitEnd + 1]);
  if (unit && token.value <= MAX_COUNT && !isMultiplication) {
    return {
      point: { kind: "count", value: token.value, unit },
      end: unitEnd,
    };
  }
  return undefined;
}

/**
 * Finds scores, rates, counts, durations, and trends in typed notes. Each
 * reader is conservative: an unclear number is ignored rather than guessed.
 */
export function extractDataPoints(segments: NoteSegment[]): DataPoint[] {
  const points: DataPoint[] = [];

  for (const segment of segments) {
    if (segment.fromTag) continue;
    const { tokens } = segment;

    for (let index = 0; index < tokens.length; index += 1) {
      const match =
        readTrend(tokens, index) ??
        readRatio(tokens, index) ??
        readSingleValue(tokens, index);
      if (match) {
        points.push(match.point);
        index = match.end;
      }
    }
  }

  return points;
}

/** Percent-correct values from scores, for performance and note-type hints. */
export function scorePercentages(points: DataPoint[]): number[] {
  return points.flatMap((point) => {
    if (point.kind === "ratio") return [(point.correct / point.total) * 100];
    if (point.kind === "percent") return [point.value];
    return [];
  });
}

export function isBehaviorCount(point: DataPoint, minimum: number): boolean {
  return (
    point.kind === "count" &&
    ["redirect", "reminder", "warning"].includes(point.unit) &&
    (point.value === undefined || point.value >= minimum)
  );
}
