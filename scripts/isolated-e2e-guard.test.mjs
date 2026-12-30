import { createServer } from "node:net";
import { describe, expect, it } from "vitest";
import {
  assertOwnDatabase,
  assertPortIsFree,
  buildIsolatedEnvironment,
  findOwnWorkspace,
  readIsolatedRun,
} from "./isolated-e2e-guard.mjs";

const OWN_URL =
  "postgresql://classtrace:secret@127.0.0.1:41000/classtrace_isolated_e2e_test";
const SHARED_URL = "postgresql://user:secret@shared.example/classtrace_dev";
const CLERK = [
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_example",
  "CLERK_SECRET_KEY=sk_test_example",
  "E2E_CLERK_USER_EMAIL=teacher@example.test",
].join("\n");

function build({ files = [CLERK], shell = {} } = {}) {
  return buildIsolatedEnvironment({
    shell: { PATH: "/usr/bin", ...shell },
    envFiles: files,
    databaseUrl: OWN_URL,
  });
}

describe("the environment of an isolated run", () => {
  it("blanks every setting that is not shared on purpose, in any file", () => {
    const environment = build({
      files: [
        `${CLERK}\nDATABASE_URL=${SHARED_URL}\nSENTRY_DSN=https://sentry.example`,
        `RESEND_API_KEY=re_example\nA_SETTING_ADDED_LATER=${SHARED_URL}`,
      ],
    });
    expect(environment).toMatchObject({
      CLERK_SECRET_KEY: "sk_test_example",
      DATABASE_URL: OWN_URL,
      // Present but empty, or Next would read them from the file again.
      SENTRY_DSN: "",
      RESEND_API_KEY: "",
      A_SETTING_ADDED_LATER: "",
    });
    expect(JSON.stringify(environment)).not.toContain("shared.example");
  });

  it("takes nothing else from the shell that started it", () => {
    const environment = build({
      shell: { DATABASE_URL: SHARED_URL, DIRECT_URL: SHARED_URL, NODE_OPTIONS: "x" },
    });
    expect(environment.DATABASE_URL).toBe(OWN_URL);
    expect(environment).not.toHaveProperty("DIRECT_URL");
    expect(environment).not.toHaveProperty("NODE_OPTIONS");
    expect(environment.PATH).toBe("/usr/bin");
  });

  it.each([
    ["a live secret key", CLERK.replace("sk_test_", "sk_live_")],
    ["a live publishable key", CLERK.replace("pk_test_", "pk_live_")],
    ["no keys", "E2E_CLERK_USER_EMAIL=teacher@example.test"],
    ["no test user", CLERK.replace(/E2E.*/, "")],
  ])("refuses %s", (_, file) => {
    expect(() => build({ files: [file] })).toThrow();
  });
});

describe("the two-browser test", () => {
  const run = {
    E2E_ISOLATED_BASE_URL: "http://localhost:42000",
    DATABASE_URL: OWN_URL,
  };

  it("runs on what the runner made", () => {
    expect(readIsolatedRun(run)).toEqual({
      baseURL: "http://localhost:42000",
      databaseUrl: OWN_URL,
    });
  });

  it.each([
    ["outside the runner", {}],
    ["with only the usual settings", { DATABASE_URL: SHARED_URL }],
    ["on a shared database", { ...run, DATABASE_URL: SHARED_URL }],
    ["on another local database", { ...run, DATABASE_URL: OWN_URL.replace("isolated_e2e_test", "dev") }],
    ["on the usual development server", { ...run, E2E_ISOLATED_BASE_URL: "http://localhost:3000" }],
    ["on a deployed site", { ...run, E2E_ISOLATED_BASE_URL: "https://preview.example" }],
  ])("refuses to run %s", (_, environment) => {
    expect(() => readIsolatedRun(environment)).toThrow(/npm run test:e2e:drafts/);
  });
});

describe("proof that the run is isolated", () => {
  const databaseIn = (folder) => ({
    $queryRawUnsafe: async () => (folder ? [{ data_directory: folder }] : []),
  });
  const databaseWith = (workspaces) => ({
    workspace: { findMany: async () => workspaces },
  });
  const workspace = { id: "workspace_1", teacherProfileId: "teacher_1" };

  it("accepts only the database that lives in this run's folder", async () => {
    await assertOwnDatabase(databaseIn("/tmp/run/data"), "/tmp/run/data");
    for (const folder of ["/var/lib/postgresql/18/main", undefined]) {
      await expect(
        assertOwnDatabase(databaseIn(folder), "/tmp/run/data")
      ).rejects.toThrow(/not the one this run started/);
    }
  });

  it("needs the server to have written the only workspace there", async () => {
    expect(await findOwnWorkspace(databaseWith([workspace]))).toBe(workspace);
    for (const workspaces of [[], [workspace, workspace]]) {
      await expect(findOwnWorkspace(databaseWith(workspaces))).rejects.toThrow(
        /did not use the isolated database/
      );
    }
  });

  it.each(["127.0.0.1", "::1"])("refuses a port in use on %s", async (host) => {
    const server = createServer();
    await new Promise((resolve) => server.listen(0, host, resolve));
    const { port } = server.address();
    await expect(assertPortIsFree(port)).rejects.toThrow(`port ${port}`);
    await new Promise((resolve) => server.close(resolve));
    await assertPortIsFree(port);
  });
});
