import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const projectRoot = process.cwd();
const schemaPath = join(projectRoot, "prisma", "schema.prisma");
const dbHelperPath = join(projectRoot, "lib", "db", "prisma.ts");
const envExamplePath = join(projectRoot, ".env.example");
const packageJsonPath = join(projectRoot, "package.json");
const evidenceNoteMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20260704000000_add_evidence_note_to_evidence_record",
  "migration.sql"
);
const workspaceIntegrityMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20260712000000_enforce_workspace_relation_integrity",
  "migration.sql"
);
const operatorAuditMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20260714000000_add_operator_action_audit",
  "migration.sql"
);
const operatorAuditEnumMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20260721000000_convert_operator_audit_columns_to_enums",
  "migration.sql"
);
const betaAgreementMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20260727000000_add_beta_agreement_acceptance",
  "migration.sql"
);
const evidencePhotoMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20260821000000_add_evidence_photos",
  "migration.sql"
);
const exploreEvidenceMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20260902000000_add_explore_evidence_indexes",
  "migration.sql"
);

const evidenceSourceDraftMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20261226000000_add_evidence_source_draft_id",
  "migration.sql"
);

const evidenceDraftMigrationPath = join(
  projectRoot,
  "prisma",
  "migrations",
  "20261226010000_add_evidence_drafts",
  "migration.sql"
);

const schema = readFileSync(schemaPath, "utf8");
const envExample = readFileSync(envExamplePath, "utf8");
const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as {
  scripts?: Record<string, string>;
};

function getPrismaModelFields(modelName: string): string[] {
  const model = schema.match(
    new RegExp(`model ${modelName} \\{([\\s\\S]*?)\\n\\}`)
  )?.[1];
  if (!model) return [];

  return model
    .replace(/\/\/\/.*/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("@@"))
    .map((line) => line.split(/\s+/).slice(0, 2).join(" "));
}

function getMigrationColumns(migration: string): string[] {
  const table = migration.match(
    /CREATE TABLE "OperatorActionAudit" \(([\s\S]*?)\n\);/
  )?.[1];
  if (!table) return [];

  return table
    .split("\n")
    .map((line) => line.trim().replace(/,$/, ""))
    .filter((line) => line.startsWith('"'));
}

describe("Prisma database foundation", () => {
  it("defines V1 ownership models and relations", () => {
    expect(schema).toContain("model TeacherProfile");
    expect(schema).toContain("clerkUserId");
    expect(schema).toContain("model Workspace");
    expect(schema).toContain("model ClassGroup");
    expect(schema).toContain("model RosterStudent");
    expect(schema).toContain("model EvidenceRecord");
    expect(schema).toContain("workspaceId");
    expect(schema).toContain("rosterStudentId");
  });

  it("defines immutable versioned beta acceptance without a fabricated backfill", () => {
    expect(existsSync(betaAgreementMigrationPath)).toBe(true);

    const migration = readFileSync(betaAgreementMigrationPath, "utf8");

    expect(getPrismaModelFields("BetaAgreementAcceptance")).toEqual([
      "teacherProfileId String",
      "agreementVersion String",
      "termsVersion String",
      "privacyVersion String",
      "acceptedAt DateTime",
      "appRelease String",
      "teacherProfile TeacherProfile",
    ]);
    expect(schema).toContain(
      "@@id([teacherProfileId, agreementVersion])"
    );
    expect(schema).toContain(
      "@relation(fields: [teacherProfileId], references: [id], onDelete: Cascade)"
    );
    expect(migration).toContain(
      'PRIMARY KEY ("teacherProfileId", "agreementVersion")'
    );
    expect(migration).toContain(
      'FOREIGN KEY ("teacherProfileId")'
    );
    expect(migration).toContain('REFERENCES "TeacherProfile"("id")');
    expect(migration).toContain("ON DELETE CASCADE");
    expect(migration).not.toMatch(/INSERT|UPDATE\s+"TeacherProfile"/i);
  });

  it("keeps permanent evidence structured and teacher validated", () => {
    expect(schema).toContain("summary");
    expect(schema).toContain("evidenceNote    String?");
    expect(schema).toContain("evidenceType");
    expect(schema).toContain("validatedAt");
    expect(schema).not.toMatch(/\b(rawNote|draftNote|originalText|prompt|aiSummary)\b/i);
  });

  it("defines one workspace-scoped photo with bytea storage and cascade deletion", () => {
    expect(existsSync(evidencePhotoMigrationPath)).toBe(true);
    const migration = readFileSync(evidencePhotoMigrationPath, "utf8");

    expect(getPrismaModelFields("EvidencePhoto")).toEqual([
      "id String",
      "workspaceId String",
      "evidenceRecordId String",
      "imageData Bytes",
      "contentType String",
      "byteSize Int",
      "width Int",
      "height Int",
      "createdAt DateTime",
      "workspace Workspace",
      "evidenceRecord EvidenceRecord",
    ]);
    expect(schema).toContain("summary         String?");
    expect(schema).toContain("evidenceType    String?");
    expect(schema).toContain("@@unique([workspaceId, evidenceRecordId])");
    expect(migration).toContain('"imageData" BYTEA NOT NULL');
    expect(migration).toContain(
      'FOREIGN KEY ("workspaceId", "evidenceRecordId")'
    );
    expect(migration).toContain(
      'REFERENCES "EvidenceRecord"("workspaceId", "id")'
    );
    expect(migration).toContain("ON DELETE CASCADE");
    expect(migration).not.toMatch(/filename|EXIF|location|camera/i);
  });

  it("adds only the indexes used by bounded Explore Evidence filters and sorting", () => {
    expect(existsSync(exploreEvidenceMigrationPath)).toBe(true);
    const migration = readFileSync(exploreEvidenceMigrationPath, "utf8");

    expect(migration).toContain(
      '"EvidenceRecord_workspace_evidence_sort_idx"'
    );
    expect(migration).toContain(
      '("workspaceId", "evidenceDate" DESC, "createdAt" DESC)'
    );
    expect(migration).toContain(
      '"EvidenceRecord_workspace_student_sort_idx"'
    );
    expect(migration).toContain(
      '"EvidenceRecord_workspace_class_sort_idx"'
    );
    expect(migration).toContain(
      '"EvidenceRecord_tags_gin_idx"'
    );
    expect(migration).toContain('USING GIN (tags)');
    expect(schema).toContain('@@index([tags], type: Gin');
  });

  it("adds nullable evidence notes without fabricating legacy note text", () => {
    expect(existsSync(evidenceNoteMigrationPath)).toBe(true);

    const migration = readFileSync(evidenceNoteMigrationPath, "utf8");

    expect(migration).toContain('ADD COLUMN "evidenceNote" TEXT');
    expect(migration).not.toMatch(/NOT NULL|UPDATE\s+"EvidenceRecord"|summary/i);
    expect(schema).not.toMatch(/\b(rawNote|draftText|originalCapture|sourceText|aiSummary)\b/i);
  });

  it("adds the draft retry key without touching existing evidence", () => {
    const migration = readFileSync(evidenceSourceDraftMigrationPath, "utf8");

    expect(schema).toContain("@@unique([workspaceId, sourceDraftId])");
    expect(migration).toContain('ADD COLUMN "sourceDraftId" TEXT;');
    expect(migration).toContain(
      'ON "EvidenceRecord"("workspaceId", "sourceDraftId")'
    );
    expect(migration).not.toMatch(/NOT NULL|UPDATE|DELETE|DROP/);
  });

  it("gives the server nothing readable about an unapproved draft", () => {
    // ClassTrace promises teachers it cannot read a draft. A new column here is
    // something new it learns, so it needs the decision AGENTS.md describes.
    expect(getPrismaModelFields("EvidenceDraft")).toEqual([
      "id String",
      "workspaceId String",
      "keyId String?",
      "sealedDraft String?",
      "photoId String?",
      "sealedPhoto Bytes?",
      "revision Int",
      "writeId String",
      "capturedAt DateTime",
      "expiresAt DateTime",
      "endedAs EvidenceDraftOutcome?",
      "workspace Workspace",
      "draftKey Workspace?",
    ]);
    // No other table may start keeping drafts.
    const tables = [...schema.matchAll(/^model (\w+)/gm)].map(([, name]) => name);
    expect(tables.filter((name) => /draft/i.test(name))).toEqual(["EvidenceDraft"]);
  });

  it("keeps drafts sealed, for seven days and one workspace", () => {
    const migration = readFileSync(evidenceDraftMigrationPath, "utf8");

    expect(schema).toContain("@@id([workspaceId, id])");
    expect(migration).toContain(
      `CHECK ("expiresAt" = "capturedAt" + INTERVAL '7 days')`
    );
    expect(migration).toContain('CONSTRAINT "EvidenceDraft_ended_is_empty"');
    expect(migration).toContain('CONSTRAINT "EvidenceDraft_only_sealed"');
    expect(migration).toContain('REFERENCES "Workspace"("id", "draftKeyId")');
    // Existing workspaces only gain an empty column.
    expect(migration.match(/ALTER TABLE "(?!EvidenceDraft)[^;]*;/g)).toEqual([
      'ALTER TABLE "Workspace" ADD COLUMN "draftKeyId" TEXT;',
    ]);
    expect(migration).not.toMatch(/DROP|UPDATE "/);
  });

  it("enforces same-workspace database relations without rewriting drifted data", () => {
    expect(existsSync(workspaceIntegrityMigrationPath)).toBe(true);

    const migration = readFileSync(workspaceIntegrityMigrationPath, "utf8");

    expect(schema).toContain("@@unique([workspaceId, id])");
    expect(schema).toContain(
      "@relation(fields: [workspaceId, rosterStudentId], references: [workspaceId, id], onDelete: Cascade)"
    );
    expect(schema).toContain(
      "@relation(fields: [workspaceId, classGroupId], references: [workspaceId, id], onDelete: SetNull)"
    );
    expect(migration).toContain(
      'FOREIGN KEY ("workspaceId", "rosterStudentId")'
    );
    expect(migration).toContain(
      'FOREIGN KEY ("workspaceId", "classGroupId")'
    );
    expect(migration).toContain('ON DELETE SET NULL ("classGroupId")');
    expect(migration).toContain("RAISE EXCEPTION");
    expect(migration).not.toMatch(/UPDATE\s+"(RosterStudent|EvidenceRecord)"/i);
  });
  it("does not add out-of-scope V1 models", () => {
    expect(schema).not.toMatch(/\b(model|enum)\s+(Organization|District|Admin|Membership|File|Attachment|Ai|AI|Embedding|Billing|Subscription|Sis|SIS)\b/);
  });

  it("defines the approved standalone operator audit without student data", () => {
    expect(existsSync(operatorAuditMigrationPath)).toBe(true);
    expect(existsSync(operatorAuditEnumMigrationPath)).toBe(true);

    const migration = readFileSync(operatorAuditMigrationPath, "utf8").replaceAll(
      "\r\n",
      "\n",
    );
    const enumMigration = readFileSync(
      operatorAuditEnumMigrationPath,
      "utf8"
    ).replaceAll("\r\n", "\n");

    expect(getPrismaModelFields("OperatorActionAudit")).toEqual([
      "id String",
      "operatorClerkUserId String",
      "targetClerkUserId String",
      "action OperatorAuditAction",
      "outcome OperatorAuditOutcome",
      "classGroupCount Int",
      "rosterStudentCount Int",
      "evidenceRecordCount Int",
      "createdAt DateTime",
      "completedAt DateTime?",
    ]);
    expect(schema.match(/enum OperatorAuditAction \{([\s\S]*?)\n\}/)?.[1])
      .toMatch(/WORKSPACE_DATA_DELETE\s+CLERK_USER_DELETE/);
    expect(schema.match(/enum OperatorAuditOutcome \{([\s\S]*?)\n\}/)?.[1])
      .toMatch(/STARTED\s+SUCCEEDED\s+FAILED/);
    expect(migration).toContain('CREATE TABLE "OperatorActionAudit"');
    expect(getMigrationColumns(migration)).toEqual([
      '"id" TEXT NOT NULL',
      '"operatorClerkUserId" TEXT NOT NULL',
      '"targetClerkUserId" TEXT NOT NULL',
      '"action" TEXT NOT NULL',
      '"outcome" TEXT NOT NULL',
      '"classGroupCount" INTEGER NOT NULL DEFAULT 0',
      '"rosterStudentCount" INTEGER NOT NULL DEFAULT 0',
      '"evidenceRecordCount" INTEGER NOT NULL DEFAULT 0',
      '"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP',
      '"completedAt" TIMESTAMP(3)',
    ]);
    expect(enumMigration).toContain(
      'CREATE TYPE "OperatorAuditAction" AS ENUM (\n' +
        "    'WORKSPACE_DATA_DELETE',\n" +
        "    'CLERK_USER_DELETE'\n" +
        ");"
    );
    expect(enumMigration).toContain(
      'CREATE TYPE "OperatorAuditOutcome" AS ENUM (\n' +
        "    'STARTED',\n" +
        "    'SUCCEEDED',\n" +
        "    'FAILED'\n" +
        ");"
    );
    expect(enumMigration).toContain(
      'ALTER COLUMN "action" TYPE "OperatorAuditAction"'
    );
    expect(enumMigration).toContain(
      'USING ("action"::"OperatorAuditAction")'
    );
    expect(enumMigration).toContain(
      'ALTER COLUMN "outcome" TYPE "OperatorAuditOutcome"'
    );
    expect(enumMigration).toContain(
      'USING ("outcome"::"OperatorAuditOutcome")'
    );
    expect(migration).not.toMatch(/FOREIGN KEY|REFERENCES/i);
    expect(enumMigration).not.toMatch(/FOREIGN KEY|REFERENCES/i);
  });

  it("documents database environment variables and scripts", () => {
    expect(envExample).toContain("DATABASE_URL=");
    expect(envExample).not.toMatch(/^DIRECT_URL=/m);
    expect(packageJson.scripts?.postinstall).toBe("prisma generate");
    expect(packageJson.scripts?.prebuild).toBe("prisma generate");
    expect(packageJson.scripts?.pretest).toBe("prisma generate");
    expect(packageJson.scripts?.["db:generate"]).toBe("prisma generate");
    expect(packageJson.scripts?.["db:migrate"]).toBe("prisma migrate dev");
    expect(packageJson.scripts?.["db:migrate:deploy"]).toBe(
      "prisma migrate deploy"
    );
    expect(packageJson.scripts?.["db:studio"]).toBe("prisma studio");
  });

  it("has a server-only Prisma client helper", () => {
    expect(existsSync(dbHelperPath)).toBe(true);

    const dbHelper = readFileSync(dbHelperPath, "utf8");

    expect(dbHelper).toContain("server-only");
    expect(dbHelper).toContain("PrismaClient");
    expect(dbHelper).toContain("export const prisma");
  });
});
