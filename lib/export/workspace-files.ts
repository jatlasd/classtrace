import "server-only";

import { buildCsvRow } from "./csv";
import type { WorkspaceExport } from "./workspace-export";

const README = `ClassTrace workspace export

Keep these files in a private location approved for student records. The ZIP is unencrypted.
Extract the whole ZIP before opening the files.

manifest.json lists the format version, export time and totals, including archived items.
workspace.json is the complete data file. Dates use ISO 8601 UTC. Null means no value.
The CSV files are spreadsheet views. Import identifiers as text to preserve leading zeros.
A leading apostrophe protects formula-like cells. Use JSON for exact text, tags and nulls.

Within this workspace, match rosterStudentId to rosterStudents.id, and classGroupId to
classGroups.id. A student's class is their current assignment. Evidence keeps its class
at validation, which may differ or be empty. archivedAt marks archived classes and students.
Match evidencePhotos.evidenceRecordId to evidenceRecords.id. Each path points to the
stored WebP file relative to this folder. Photos are included even for archived students.

Temporary drafts, original capture text, account credentials and operator logs are excluded.
`;

function csv(rows: string[][]) {
  return Buffer.from(rows.map(buildCsvRow).join("\r\n"));
}

export async function* workspaceFiles({ workspace, exportedAt, photoFiles }: WorkspaceExport) {
  const { classGroups, rosterStudents, evidenceRecords, evidencePhotos } = workspace;
  const manifest = {
    format: "classtrace-workspace",
    version: 1,
    exportedAt,
    workspaceId: workspace.id,
    counts: {
      classGroups: classGroups.length,
      rosterStudents: rosterStudents.length,
      evidenceRecords: evidenceRecords.length,
      evidencePhotos: evidencePhotos.length,
    },
  };

  yield { path: "README.txt", data: Buffer.from(README) };
  yield { path: "manifest.json", data: Buffer.from(JSON.stringify(manifest, null, 2)) };
  yield { path: "workspace.json", data: Buffer.from(JSON.stringify(workspace, null, 2)) };

  const classes = new Map(classGroups.map((group) => [group.id, group.name]));
  const students = new Map(rosterStudents.map((student) => [student.id, student.displayName]));
  const photos = new Map(evidencePhotos.map((photo) => [photo.evidenceRecordId, photo.path]));
  yield {
    path: "classes.csv",
    data: csv([
      ["Class ID", "Class", "Archived at"],
      ...classGroups.map((group) => [group.id, group.name, group.archivedAt?.toISOString() ?? ""]),
    ]),
  };
  yield {
    path: "students.csv",
    data: csv([
      ["Student ID", "Student", "Mention handle", "School/local ID", "Class ID", "Class", "Archived at"],
      ...rosterStudents.map((student) => [
        student.id, student.displayName, student.mentionHandle, student.schoolLocalId ?? "",
        student.classGroupId ?? "", classes.get(student.classGroupId ?? "") ?? "",
        student.archivedAt?.toISOString() ?? "",
      ]),
    ]),
  };
  yield {
    path: "evidence.csv",
    data: csv([
      [
        "Evidence ID", "Student ID", "Student", "Class ID", "Class at validation",
        "Evidence date", "Evidence note", "Evidence type", "Topic", "Support level",
        "Context", "Summary", "Performance", "Communication", "Behavior", "Tags",
        "Follow-up needed", "Follow-up notes", "Validated at", "Photo file",
      ],
      ...evidenceRecords.map((record) => [
        record.id, record.rosterStudentId, students.get(record.rosterStudentId) ?? "",
        record.classGroupId ?? "", classes.get(record.classGroupId ?? "") ?? "",
        record.evidenceDate.toISOString(), record.evidenceNote ?? "", record.evidenceType ?? "",
        record.topic ?? "", record.supportLevel ?? "", record.context ?? "", record.summary ?? "",
        record.performance ?? "", record.communication ?? "", record.behavior ?? "",
        record.tags.join("; "), record.followUpNeeded ? "Yes" : "No", record.followUpNotes ?? "",
        record.validatedAt.toISOString(), photos.get(record.id) ?? "",
      ]),
    ]),
  };
  yield* photoFiles();
}
