/**
 * Measures the parser against the fictional demo dataset, whose labels were
 * written independently of the parser's vocabulary. The floors are a ratchet:
 * a change may raise a correct count or lower a wrong count, never the
 * reverse. When a change improves a count, tighten its floor in the same
 * commit so the gain is kept.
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
  evidenceTypeCorrect: 50,
  topicCorrect: 6,
  topicShownWrong: 47,
  performanceCorrect: 7,
  performanceShownWrong: 4,
  behaviorCorrect: 5,
  behaviorShownWrong: 9,
};

type Metrics = typeof FLOORS & {
  records: number;
  topicExpected: number;
  performanceExpected: number;
  behaviorExpected: number;
};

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
    topicExpected: 0,
    performanceExpected: 0,
    behaviorExpected: 0,
    evidenceTypeCorrect: 0,
    topicCorrect: 0,
    topicShownWrong: 0,
    performanceCorrect: 0,
    performanceShownWrong: 0,
    behaviorCorrect: 0,
    behaviorShownWrong: 0,
  };
  const disagreements: string[] = [];

  for (const record of DEMO_DATASET.evidence) {
    const note = `@${handles.get(record.studentId)} ${record.evidenceNote}`;
    const display = draftToDisplay(buildNoteDraft(note), roster);
    const shownBehavior = display.behavior ?? [];
    const misses: string[] = [];

    metrics.records += 1;
    metrics.topicExpected += record.topic ? 1 : 0;
    metrics.performanceExpected += record.performance ? 1 : 0;
    metrics.behaviorExpected += record.behavior.length;

    if (display.evidenceType === record.evidenceType) {
      metrics.evidenceTypeCorrect += 1;
    } else {
      misses.push(`type: ${record.evidenceType} ⇐ ${display.evidenceType}`);
    }

    if (record.topic && same(display.topic, record.topic)) {
      metrics.topicCorrect += 1;
    } else if (display.topic || record.topic) {
      if (display.topic) metrics.topicShownWrong += 1;
      misses.push(`topic: ${record.topic ?? "—"} ⇐ ${display.topic ?? "—"}`);
    }

    if (record.performance && same(display.performance, record.performance)) {
      metrics.performanceCorrect += 1;
    } else if (display.performance || record.performance) {
      if (display.performance) metrics.performanceShownWrong += 1;
      misses.push(
        `performance: ${record.performance ?? "—"} ⇐ ${display.performance ?? "—"}`
      );
    }

    const correctBehavior = shownBehavior.filter((label) =>
      record.behavior.includes(label)
    );
    metrics.behaviorCorrect += correctBehavior.length;
    metrics.behaviorShownWrong += shownBehavior.length - correctBehavior.length;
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
  return [
    `Parser vs. demo dataset (${metrics.records} notes)`,
    `  evidence type correct  ${percent(metrics.evidenceTypeCorrect, metrics.records)}`,
    `  topic correct          ${percent(metrics.topicCorrect, metrics.topicExpected)}, wrong topics shown ${metrics.topicShownWrong}`,
    `  performance correct    ${percent(metrics.performanceCorrect, metrics.performanceExpected)}, wrong shown ${metrics.performanceShownWrong}`,
    `  behavior correct       ${percent(metrics.behaviorCorrect, metrics.behaviorExpected)}, wrong shown ${metrics.behaviorShownWrong}`,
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
    "topicShownWrong",
    "performanceShownWrong",
    "behaviorShownWrong",
  ] as const)("does not add %s", (metric) => {
    expect(result.metrics[metric]).toBeLessThanOrEqual(FLOORS[metric]);
  });
});
