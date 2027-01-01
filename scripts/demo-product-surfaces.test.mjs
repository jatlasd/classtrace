import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

import { resolveCaptureStudents } from "../lib/students/resolve-capture-students.ts";
import { queryExploreEvidenceForWorkspace, queryExploreReportForWorkspace } from "../lib/evidence/explore-evidence.ts";
import { DEFAULT_EXPLORE_QUERY, studentEvidenceQuery } from "../lib/evidence/explore-evidence-contract.ts";
import { getStudentEvidenceOverview } from "../lib/evidence/student-evidence-overview.ts";
import { exportStudentEvidenceForWorkspace } from "../lib/evidence/export-student-evidence.ts";
import { DEMO_DATASET } from "../lib/demo/demo-data.ts";

const workspaceId = "workspace_demo_fixture";
const students = DEMO_DATASET.students.map((student) => ({
  ...student,
  classGroup: { name: DEMO_DATASET.classes.find((group) => group.id === student.classId).name },
}));
const records = DEMO_DATASET.evidence.map((record) => ({
  ...record,
  rosterStudentId: record.studentId,
  rosterStudent: students.find((student) => student.id === record.studentId),
  classGroup: { name: DEMO_DATASET.classes.find((group) => group.id === record.classId).name },
  evidenceDate: new Date(record.evidenceDate),
  validatedAt: new Date(record.validatedAt),
  createdAt: new Date(record.createdAt),
  behavior: record.behavior.join(", ") || null,
  followUpNotes: record.followUpNotes.join("\n") || null,
  supportLevel: null,
  context: null,
  communication: null,
  photo: DEMO_DATASET.photos.find((photo) => photo.evidenceId === record.id) ?? null,
}));

const dateContext = { currentOffsetMinutes: 240, startOffsetMinutes: 240, endOffsetMinutes: 240 };

/** The parts of a Prisma filter that evidence searches use. */
function matchesWhere(value, where) {
  return Object.entries(where).every(([field, filter]) => {
    if (filter === undefined || field === "workspaceId") return true;
    if (field === "OR") return filter.some((clause) => matchesWhere(value, clause));
    if (field === "AND") return filter.every((clause) => matchesWhere(value, clause));
    const actual = value[field] ?? null;
    if (filter === null) return actual === null;
    if (typeof filter !== "object") return actual === filter;
    if ("isNot" in filter) return actual !== filter.isNot;
    if ("contains" in filter) return actual?.toLowerCase().includes(filter.contains.toLowerCase()) ?? false;
    if ("equals" in filter) return actual?.toLowerCase() === filter.equals.toLowerCase();
    if ("in" in filter) return filter.in.includes(actual);
    if ("has" in filter) return actual.includes(filter.has);
    if ("hasEvery" in filter) return filter.hasEvery.every((item) => actual.includes(item));
    if ("gte" in filter) return actual >= filter.gte && actual < filter.lt;
    return matchesWhere(actual, filter);
  });
}

function matchingRecords(where) {
  return records.filter((record) => matchesWhere(record, where));
}

// Exercise the real read models with the values inserted by the reset, without a live database.
const database = {
  rosterStudent: {
    async findFirst({ where }) {
      expect(where.workspaceId).toBe(workspaceId);
      expect(where.archivedAt).toBeNull();
      return students.find((student) => student.id === where.id) ?? null;
    },
  },
  evidenceRecord: {
    async findMany({ where, orderBy, skip = 0, take }) {
      expect(where.workspaceId).toBe(workspaceId);
      const matching = matchingRecords(where);
      matching.sort((left, right) =>
        (left.evidenceDate - right.evidenceDate || left.createdAt - right.createdAt) *
        ([orderBy].flat()[0].evidenceDate === "desc" ? -1 : 1)
      );
      return matching.slice(skip, take === undefined ? undefined : skip + take);
    },
    async count({ where }) {
      return matchingRecords(where).length;
    },
  },
  async countEvidence(where) {
    return matchingRecords(where).length;
  },
  async countStudentGroups(_workspaceId, where) {
    return new Set(matchingRecords(where).map((record) => record.rosterStudentId)).size;
  },
  async listEvidence(where, skip, take) {
    return matchingRecords(where)
      .toSorted((left, right) =>
        right.evidenceDate - left.evidenceDate ||
        right.createdAt - left.createdAt ||
        right.id.localeCompare(left.id)
      )
      .slice(skip, skip + take);
  },
  async listReportEvidence(where, take) {
    return matchingRecords(where)
      .toSorted((left, right) =>
        left.evidenceDate - right.evidenceDate || left.createdAt - right.createdAt
      )
      .slice(0, take);
  },
};

async function explore(query, page = 1) {
  const response = await queryExploreEvidenceForWorkspace(
    { workspaceId, input: { query: { ...DEFAULT_EXPLORE_QUERY, ...query }, page, dateContext } },
    database
  );
  expect(response.success).toBe(true);
  return response.results;
}

async function report(studentId, query = {}) {
  const response = await queryExploreReportForWorkspace(
    { workspaceId, input: { query: { ...studentEvidenceQuery(studentId), ...query }, dateContext } },
    database
  );
  expect(response.success).toBe(true);
  return response.records;
}

describe("canonical demo data in product read models", () => {
  it("resolves every Capture handle to exactly one student and class", () => {
    const roster = students.map((student) => ({
      id: student.id,
      displayName: student.displayName,
      mentionHandle: student.mentionHandle,
      classGroupName: student.classGroup.name,
    }));
    for (const student of roster) {
      expect(resolveCaptureStudents([`@${student.mentionHandle}`], roster)).toEqual({
        status: "resolved_one_student", student,
      });
    }
  });

  it("fills Explore with interleaved classes and useful search results", async () => {
    const pages = await Promise.all([1, 2, 3, 4].map((page) => explore({}, page)));
    expect(pages.map((page) => page.records.length)).toEqual([25, 25, 25, 6]);
    expect(pages[0]).toMatchObject({ hasNewer: false, hasOlder: true });
    expect(pages[3]).toMatchObject({ hasNewer: true, hasOlder: false });
    const combined = pages.flatMap((page) => page.records);
    expect(new Set(combined.map((record) => record.id)).size).toBe(81);
    expect(combined.filter((record) => record.hasPhoto)).toHaveLength(12);

    for (const page of pages.slice(0, 3)) {
      expect(new Set(page.records.map((record) => record.classGroupName)).size).toBe(3);
      expect(new Set(page.records.map((record) => record.studentMentionHandle)).size).toBeGreaterThan(4);
    }

    for (const text of ["@jeremy", "@rowan", "#organization", "#support", "place-value", "regrouping"]) {
      expect((await explore({ text })).counts.evidence).toBeGreaterThan(0);
    }
    expect((await explore({ text: "@owen" })).counts.evidence).toBe(1);
    expect((await explore({ text: "8th Grade Study Skills" })).counts.evidence).toBe(13);
    const support = await explore({ text: "#support" });
    expect(new Set(support.records.map((record) => record.classGroupName)).size).toBe(3);
  });

  it.each(students)("preserves $displayName's own notes in timeline, report, and export", async (student) => {
    const expected = DEMO_DATASET.evidence.filter((record) => record.studentId === student.id);
    const overview = await getStudentEvidenceOverview(workspaceId, student.id, database);
    const timeline = await explore(studentEvidenceQuery(student.id));
    const printed = await report(student.id, {
      date: { rule: "range", startDate: "2026-08-31", endDate: "2026-09-15" },
    });
    const exported = await exportStudentEvidenceForWorkspace({
      workspaceId, input: { studentId: student.id },
    }, database);

    expect(overview.student.displayName).toBe(student.displayName);
    expect(overview.evidenceCount).toBe(expected.length);
    expect(timeline.records.map((record) => record.id)).toEqual(
      expected.map((record) => record.id).reverse()
    );
    expect(printed.map((record) => record.id)).toEqual(
      expected.map((record) => record.id)
    );
    expect(exported).toMatchObject({ success: true, recordCount: expected.length });
    const csvRows = exported.content.split("\r\n").slice(1);
    expect(csvRows).toHaveLength(expected.length);
    expect(csvRows.map((row) => row.split(",")[4])).toEqual(
      expected.map((record) => record.evidenceDate)
    );
    expect(csvRows.every((row) => row.startsWith(`${student.displayName},'@${student.mentionHandle},`))).toBe(true);
    for (const record of expected) {
      expect(exported.content).toContain(record.evidenceNote.replaceAll('"', '""'));
    }
  });

  it("gives Jeremy a shorter September report, including September 15", async () => {
    const records = await report("demo_student_jeremy_2026", {
      date: { rule: "range", startDate: "2026-09-01", endDate: "2026-09-15" },
    });
    expect(records).toHaveLength(16);
    expect(records[0].id).toBe("demo_evidence_jeremy_02");
    expect(records.at(-1).id).toBe("demo_evidence_jeremy_17");
  });

  it("narrows Jeremy's report to one tag or topic without leaving his records", async () => {
    const his = DEMO_DATASET.evidence.filter(
      (record) => record.studentId === "demo_student_jeremy_2026"
    );
    const focused = his.filter((record) => record.tags.includes("focus"));
    expect(focused.length).toBeGreaterThan(0);
    const tagged = await report("demo_student_jeremy_2026", { tags: ["focus"] });
    expect(tagged.map((record) => record.id)).toEqual(focused.map((record) => record.id));

    const { topic } = his.find((record) => record.topic);
    const byTopic = await report("demo_student_jeremy_2026", { topics: [topic.toUpperCase()] });
    expect(byTopic.map((record) => record.id)).toEqual(
      his.filter((record) => record.topic?.toLowerCase() === topic.toLowerCase()).map((record) => record.id)
    );
  });
});
