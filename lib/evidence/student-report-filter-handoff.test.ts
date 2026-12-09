import { describe, expect, it, vi } from "vitest";
import {
  clearStudentReportFilterHandoff,
  consumeStudentReportFilterHandoff,
  saveStudentReportFilterHandoff,
  STUDENT_REPORT_FILTER_HANDOFF_KEY as key,
  STUDENT_REPORT_FILTER_HANDOFF_TTL_MS as ttl,
} from "./student-report-filter-handoff";
import { INPUT_LIMITS } from "@/lib/validation/input-limits";

const filters = { query: " reading ", tags: ["#Fluency"], to: "2026-03-09", toOffsetMinutes: 240 };
const normalized = { ...filters, query: "reading", tags: ["fluency"] };
const workspaceId = "workspace_1";
const studentId = "student_mary";

function storageFixture() {
  const entries = new Map<string, string>();
  return {
    getItem: (name: string) => entries.get(name) ?? null,
    setItem: (name: string, value: string) => entries.set(name, value),
    removeItem: (name: string) => entries.delete(name),
  };
}

describe("student report filter handoff", () => {
  it("stores normalized filters with a version and expiry and consumes them once", () => {
    const storage = storageFixture();
    expect(saveStudentReportFilterHandoff(storage, workspaceId, studentId, filters, 100)).toBe(true);
    expect(JSON.parse(storage.getItem(key) ?? "")).toEqual({
      version: 1, workspaceId, studentId, expiresAt: 100 + ttl, filters: normalized,
    });
    expect(consumeStudentReportFilterHandoff(storage, workspaceId, studentId, 100 + ttl - 1)).toEqual(normalized);
    expect(storage.getItem(key)).toBeNull();
    expect(consumeStudentReportFilterHandoff(storage, workspaceId, studentId, 101)).toBeNull();
  });

  it.each([
    ["workspace_2", studentId, 101],
    [workspaceId, "student_stacy", 101],
    [workspaceId, studentId, 100 + ttl],
  ])("deletes a mismatched or expired payload for %s / %s at %s", (workspace, student, now) => {
    const storage = storageFixture();
    saveStudentReportFilterHandoff(storage, workspaceId, studentId, filters, 100);
    expect(consumeStudentReportFilterHandoff(storage, workspace, student, now)).toBeNull();
    expect(storage.getItem(key)).toBeNull();
  });

  it.each([
    "{broken",
    '{"version":2}',
    JSON.stringify({ version: 1, workspaceId, studentId, expiresAt: 300, filters: { query: "", tags: [2] } }),
    JSON.stringify({ version: 1, workspaceId, studentId, expiresAt: 300, filters: { ...filters, toOffsetMinutes: null } }),
    JSON.stringify({ version: 1, workspaceId, studentId, expiresAt: 300, filters: { ...filters, topic: [] } }),
    JSON.stringify({ version: 1, workspaceId, studentId, expiresAt: 300, filters }).replace('"toOffsetMinutes":240', '"toOffsetMinutes":1e999'),
  ])("deletes malformed entries", (raw) => {
    const storage = storageFixture();
    storage.setItem(key, raw);
    expect(consumeStudentReportFilterHandoff(storage, workspaceId, studentId, 100)).toBeNull();
    expect(storage.getItem(key)).toBeNull();
  });

  it("clears previous handoffs when filters are empty or IDs are unbounded", () => {
    const storage = storageFixture();
    saveStudentReportFilterHandoff(storage, workspaceId, studentId, filters);
    expect(saveStudentReportFilterHandoff(storage, workspaceId, studentId, { query: " ", tags: [] })).toBe(false);
    expect(storage.getItem(key)).toBeNull();
    saveStudentReportFilterHandoff(storage, workspaceId, studentId, filters);
    expect(saveStudentReportFilterHandoff(storage, workspaceId, "x".repeat(INPUT_LIMITS.identifier + 1), filters)).toBe(false);
    expect(storage.getItem(key)).toBeNull();
    saveStudentReportFilterHandoff(storage, workspaceId, studentId, filters);
    clearStudentReportFilterHandoff(storage);
    expect(storage.getItem(key)).toBeNull();
  });

  it("falls back safely for unavailable storage and declines to use an entry it cannot delete", () => {
    const fail = vi.fn(() => { throw new Error("blocked"); });
    const blocked = { getItem: fail, setItem: fail, removeItem: fail };
    for (const storage of [null, blocked]) {
      expect(saveStudentReportFilterHandoff(storage, workspaceId, studentId, filters)).toBe(false);
      expect(consumeStudentReportFilterHandoff(storage, workspaceId, studentId)).toBeNull();
      expect(() => clearStudentReportFilterHandoff(storage)).not.toThrow();
    }
    const storage = storageFixture();
    saveStudentReportFilterHandoff(storage, workspaceId, studentId, filters);
    expect(consumeStudentReportFilterHandoff({ ...storage, removeItem: fail }, workspaceId, studentId)).toBeNull();
  });
});
