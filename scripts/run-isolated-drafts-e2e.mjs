import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { CURRENT_BETA_AGREEMENT } from "../lib/beta-agreement/beta-agreement-versions.ts";
import { PrismaClient } from "../lib/generated/prisma/client.ts";
import {
  assertOwnDatabase,
  assertPortIsFree,
  buildIsolatedEnvironment,
  findOwnWorkspace,
  ISOLATED_DATABASE_NAME,
  IsolationError,
  NEXT_ENV_FILES,
} from "./isolated-e2e-guard.mjs";

/**
 * Runs the two-browser draft test on a PostgreSQL and a Next.js server that
 * exist only for this run. See `isolated-e2e-guard.mjs` for why.
 */

const ROOT = path.join(import.meta.dirname, "..");
const DATABASE_USER = "classtrace";
const START_TIMEOUT_MS = 60_000;

const children = [];
const stopped = new Promise((_, reject) => {
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => reject(new Error("Stopped.")));
  }
});
// Whatever is waiting reports it. This covers the moments when nothing is.
stopped.catch(() => undefined);

function findPostgres() {
  const installed = "/usr/lib/postgresql";
  const folders = process.env.E2E_POSTGRES_BIN
    ? [process.env.E2E_POSTGRES_BIN]
    : [
        ...(process.env.PATH ?? "").split(path.delimiter),
        ...(existsSync(installed) ? readdirSync(installed) : [])
          .sort((left, right) => Number(right) - Number(left))
          .map((version) => path.join(installed, version, "bin")),
      ];
  const folder = folders.find((candidate) =>
    ["initdb", "postgres"].every((name) => existsSync(path.join(candidate, name)))
  );
  if (!folder) {
    throw new IsolationError(
      "PostgreSQL's initdb and postgres programs were not found. The README explains how to install them, and E2E_POSTGRES_BIN names their folder."
    );
  }
  return folder;
}

/** Starts a program that is stopped with the run. `ended` never rejects. */
function start(name, command, args, { env, stdio }) {
  const child = spawn(command, args, { cwd: ROOT, env, stdio });
  const ended = new Promise((resolve) => {
    child.once("error", (error) => resolve(error.message));
    child.once("close", (code, signal) => resolve(code ?? signal));
  });
  const running = { name, child, ended };
  children.push(running);
  return running;
}

async function run(name, command, args, options) {
  const { ended } = start(name, command, args, options);
  const result = await Promise.race([ended, stopped]);
  if (result !== 0) throw new Error(`${name} failed (${result}).`);
}

/** Waits for `work`, and gives up if a program it needs ends first. */
function whileRunning(programs, work) {
  return Promise.race([
    work,
    stopped,
    ...programs.map(async ({ name, ended }) => {
      const result = await ended;
      throw new IsolationError(`${name} stopped (${result}).`);
    }),
  ]);
}

async function pickPort() {
  const port = await new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port: free } = server.address();
      server.close(() => resolve(free));
    });
  });
  await assertPortIsFree(port);
  return port;
}

function connectTo(databaseUrl) {
  return new PrismaClient({ adapter: new PrismaPg(databaseUrl) });
}

async function waitForOwnDatabase(databaseUrl, dataDirectory) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  for (;;) {
    const database = connectTo(databaseUrl);
    try {
      return await assertOwnDatabase(database, dataDirectory);
    } catch (error) {
      if (error instanceof IsolationError || Date.now() > deadline) throw error;
    } finally {
      await database.$disconnect();
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/**
 * Its own output says where it listens, so another server cannot be taken for
 * it. Next says so before it finds that another one already uses this folder
 * and exits, so this also waits for a page.
 */
async function waitForOwnServer(server, baseURL) {
  let output = "";
  const address = new Promise((resolve) => {
    for (const stream of [server.child.stdout, server.child.stderr]) {
      stream.on("data", (data) => {
        output += data;
        const [, local] = output.match(/Local:\s+(\S+)/) ?? [];
        if (local && output.includes("Ready in")) resolve(local);
      });
    }
  });
  const firstPage = address.then(async (local) => {
    if (local !== baseURL) throw new IsolationError(`It started at ${local}.`);
    // Without an answer it is about to stop, which says more than this would.
    await fetch(`${baseURL}/sign-in`).catch(() => new Promise(() => undefined));
  });
  const tooLate = new Promise((_, reject) => {
    setTimeout(
      () => reject(new IsolationError("It took too long to answer.")),
      START_TIMEOUT_MS
    ).unref();
  });
  try {
    await whileRunning([server], Promise.race([firstPage, tooLate]));
  } catch (error) {
    throw new IsolationError(
      `The test server did not start. ${error.message}\n${output}`
    );
  }
}

/** What the test user needs to capture: the agreement, a class and students. */
async function prepareWorkspace(database) {
  const workspace = await findOwnWorkspace(database);
  await database.betaAgreementAcceptance.create({
    data: {
      teacherProfileId: workspace.teacherProfileId,
      ...CURRENT_BETA_AGREEMENT,
      appRelease: "isolated-e2e",
    },
  });
  const { id: classGroupId } = await database.classGroup.create({
    data: { workspaceId: workspace.id, name: "Reading", nameKey: "reading" },
  });
  await database.rosterStudent.createMany({
    data: ["Mary", "Jeff", "Nina"].map((displayName) => ({
      workspaceId: workspace.id,
      classGroupId,
      displayName,
      mentionHandle: displayName.toLowerCase(),
    })),
  });
}

async function runIsolated(directory) {
  const postgres = findPostgres();
  const dataDirectory = path.join(directory, "data");
  const passwordFile = path.join(directory, "password");
  const password = randomBytes(24).toString("hex");
  writeFileSync(passwordFile, password, { mode: 0o600 });

  const databasePort = await pickPort();
  const urlOf = (name) =>
    `postgresql://${DATABASE_USER}:${password}@127.0.0.1:${databasePort}/${name}`;
  const databaseUrl = urlOf(ISOLATED_DATABASE_NAME);
  const env = buildIsolatedEnvironment({
    shell: process.env,
    envFiles: NEXT_ENV_FILES.map((name) => path.join(ROOT, name))
      .filter(existsSync)
      .map((file) => readFileSync(file, "utf8")),
    databaseUrl,
  });

  console.log("Starting an empty database for this run…");
  const quiet = ["ignore", "ignore", "inherit"];
  await run(
    "initdb",
    path.join(postgres, "initdb"),
    [
      ...["-D", dataDirectory, "-U", DATABASE_USER, `--pwfile=${passwordFile}`],
      ...["-A", "scram-sha-256", "-E", "UTF8", "--locale=C", "--no-sync"],
    ],
    { env, stdio: quiet }
  );
  const settings = {
    port: databasePort,
    listen_addresses: "127.0.0.1",
    unix_socket_directories: "",
    fsync: "off",
    log_min_messages: "panic",
  };
  const cluster = start(
    "The isolated database",
    path.join(postgres, "postgres"),
    [
      ...["-D", dataDirectory],
      ...Object.entries(settings).flatMap(([name, value]) => ["-c", `${name}=${value}`]),
    ],
    { env, stdio: quiet }
  );
  await whileRunning([cluster], waitForOwnDatabase(urlOf("postgres"), dataDirectory));

  const node = (script, ...args) => [process.execPath, [script, ...args]];
  await run(
    "Applying migrations",
    ...node("node_modules/prisma/build/index.js", "migrate", "deploy"),
    { env, stdio: quiet }
  );

  const database = connectTo(databaseUrl);
  try {
    await assertOwnDatabase(database, dataDirectory);

    console.log("Starting a server for this run…");
    const port = await pickPort();
    const baseURL = `http://localhost:${port}`;
    const server = start(
      "The test server",
      ...node("node_modules/next/dist/bin/next", "dev", "--port", port, "--hostname", "localhost"),
      { env, stdio: ["ignore", "pipe", "pipe"] }
    );
    await whileRunning([cluster], waitForOwnServer(server, baseURL));

    const playwright = (project) =>
      whileRunning(
        [cluster, server],
        run(
          "The two-browser test",
          ...node(
            "node_modules/@playwright/test/cli.js",
            "test",
            "--config=playwright.isolated.config.ts",
            `--project=${project}`
          ),
          { env: { ...env, E2E_ISOLATED_BASE_URL: baseURL }, stdio: "inherit" }
        )
      );
    await playwright("first-visit");
    await prepareWorkspace(database);
    await playwright("two-browsers");
  } finally {
    await database.$disconnect();
  }
}

/** Newest first, so the server lets go of the database before it stops. */
async function stopEverything() {
  for (const { child, ended } of children.reverse()) {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      child.kill("SIGINT");
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        child.stdout?.destroy();
        child.stderr?.destroy();
      }, 10_000);
      await ended;
      clearTimeout(timer);
    }
  }
}

// PostgreSQL reports the real path of its folder, not a link to it.
const directory = realpathSync(
  mkdtempSync(path.join(tmpdir(), "classtrace-isolated-e2e-"))
);
try {
  await runIsolated(directory);
  console.log("Passed on an isolated database and server, now deleted.");
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await stopEverything();
  rmSync(directory, { recursive: true, force: true });
}
