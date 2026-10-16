/**
 * Measures the parser against the fictional demo dataset, whose labels were
 * written independently of the parser's vocabulary. The floors are a ratchet:
 * a change may not lose a correct answer, and may not lower precision (the
 * share of shown labels that are correct). When a change improves a number,
 * tighten its floor in the same commit so the gain is kept.
 *
 * Per-note report of every disagreement:
 *   PARSER_EVAL_REPORT=1 npx vitest run lib/note-processing/demo-evaluation.test.ts
 */
import { describe, expect, it } from "vitest";
import { DEMO_DATASET } from "@/lib/demo/demo-data";
import { buildNoteDraft } from "./build-note-draft";
import { draftToDisplay } from "./draft-to-display";

const BASELINE_DATASET_VERSION = "2026-27-school-fall-v4";

const FLOORS = {
  evidenceTypeCorrect: 54,
  topicCorrect: 6,
  topicPrecision: 0.16,
  performanceCorrect: 12,
  performancePrecision: 0.75,
  behaviorCorrect: 5,
  behaviorPrecision: 0.38,
};

type Metrics = {
  records: number;
  evidenceTypeCorrect: number;
  topicExpected: number;
  topicShown: number;
  topicCorrect: number;
  performanceExpected: number;
  performanceShown: number;
  performanceCorrect: number;
  behaviorExpected: number;
  behaviorShown: number;
  behaviorCorrect: number;
};

function precision(correct: number, shown: number): number {
  return shown === 0 ? 1 : correct / shown;
}

function same(left?: string | null, right?: string | null): boolean {
  return (left ?? "").trim().toLowerCase() === (right ?? "").trim().toLowerCase();
}

function evaluateDemoNotes(): { metrics: Metrics; disagreements: string[] } {
  const classNames = new Map(
    DEMO_DATASET.classes.map((classGroup) => [classGroup.id, classGroup.name])
  );
  const roster = DEMO_DATASET.students.map((student) => ({
    id: student.id,
    displayName: student.displayName,
    mentionHandle: student.mentionHandle,
    classGroupName: classNames.get(student.classId) ?? null,
  }));
  const handles = new Map(
    DEMO_DATASET.students.map((student) => [student.id, student.mentionHandle])
  );
  const metrics: Metrics = {
    records: 0,
    evidenceTypeCorrect: 0,
    topicExpected: 0,
    topicShown: 0,
    topicCorrect: 0,
    performanceExpected: 0,
    performanceShown: 0,
    performanceCorrect: 0,
    behaviorExpected: 0,
    behaviorShown: 0,
    behaviorCorrect: 0,
  };
  const disagreements: string[] = [];

  for (const record of DEMO_DATASET.evidence) {
    const note = `@${handles.get(record.studentId)} ${record.evidenceNote}`;
    const display = draftToDisplay(buildNoteDraft(note), roster);
    const shownBehavior = display.behavior ?? [];
    const misses: string[] = [];

    metrics.records += 1;
    metrics.topicExpected += record.topic ? 1 : 0;
    metrics.topicShown += display.topic ? 1 : 0;
    metrics.performanceExpected += record.performance ? 1 : 0;
    metrics.performanceShown += display.performance ? 1 : 0;
    metrics.behaviorExpected += record.behavior.length;
    metrics.behaviorShown += shownBehavior.length;

    if (display.evidenceType === record.evidenceType) {
      metrics.evidenceTypeCorrect += 1;
    } else {
      misses.push(`type: ${record.evidenceType} ⇐ ${display.evidenceType}`);
    }

    if (record.topic && same(display.topic, record.topic)) {
      metrics.topicCorrect += 1;
    } else if (display.topic || record.topic) {
      misses.push(`topic: ${record.topic ?? "—"} ⇐ ${display.topic ?? "—"}`);
    }

    if (record.performance && same(display.performance, record.performance)) {
      metrics.performanceCorrect += 1;
    } else if (display.performance || record.performance) {
      misses.push(
        `performance: ${record.performance ?? "—"} ⇐ ${display.performance ?? "—"}`
      );
    }

    const correctBehavior = shownBehavior.filter((label) =>
      record.behavior.includes(label)
    );
    metrics.behaviorCorrect += correctBehavior.length;
    const behaviorMatches =
      correctBehavior.length === shownBehavior.length &&
      correctBehavior.length === record.behavior.length;
    if (!behaviorMatches) {
      misses.push(
        `behavior: ${record.behavior.join(", ") || "—"} ⇐ ${shownBehavior.join(", ") || "—"}`
      );
    }

    if (misses.length > 0) {
      disagreements.push(`${record.evidenceNote}\n    ${misses.join("\n    ")}`);
    }
  }

  return { metrics, disagreements };
}

function percent(part: number, whole: number): string {
  return `${part}/${whole} (${Math.round((100 * part) / Math.max(whole, 1))}%)`;
}

function formatReport({ metrics, disagreements }: ReturnType<typeof evaluateDemoNotes>) {
  const field = (name: string, correct: number, expected: number, shown: number) =>
    `  ${name.padEnd(13)} correct ${percent(correct, expected)}, precision ${percent(correct, shown)}`;
  return [
    `Parser vs. demo dataset (${metrics.records} notes)`,
    `  evidence type correct ${percent(metrics.evidenceTypeCorrect, metrics.records)}`,
    field("topic", metrics.topicCorrect, metrics.topicExpected, metrics.topicShown),
    field("performance", metrics.performanceCorrect, metrics.performanceExpected, metrics.performanceShown),
    field("behavior", metrics.behaviorCorrect, metrics.behaviorExpected, metrics.behaviorShown),
    "",
    ...disagreements,
  ].join("\n");
}

describe("parser against the demo dataset", () => {
  const result = evaluateDemoNotes();

  if (process.env.PARSER_EVAL_REPORT === "1") {
    console.info(formatReport(result));
  }

  it("is measured against the dataset version its floors were set for", () => {
    expect(
      DEMO_DATASET.version,
      "The demo dataset changed: rerun the report and reset FLOORS."
    ).toBe(BASELINE_DATASET_VERSION);
  });

  it.each([
    "evidenceTypeCorrect",
    "topicCorrect",
    "performanceCorrect",
    "behaviorCorrect",
  ] as const)("does not lose %s", (metric) => {
    expect(result.metrics[metric]).toBeGreaterThanOrEqual(FLOORS[metric]);
  });

  it.each([
    ["topicPrecision", "topicCorrect", "topicShown"],
    ["performancePrecision", "performanceCorrect", "performanceShown"],
    ["behaviorPrecision", "behaviorCorrect", "behaviorShown"],
  ] as const)("keeps %s", (floor, correct, shown) => {
    expect(
      precision(result.metrics[correct], result.metrics[shown])
    ).toBeGreaterThanOrEqual(FLOORS[floor]);
  });
});
