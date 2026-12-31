import { connect } from "node:net";
import { parse } from "dotenv";

/**
 * The two-browser draft test needs an account without drafts, and makes a draft
 * code that would lock an account's other browsers out. These checks keep it on
 * a database and a server that `run-isolated-drafts-e2e.mjs` made for one run.
 * Each refuses when it cannot tell.
 */

export class IsolationError extends Error {}

export const ISOLATED_DATABASE_NAME = "classtrace_isolated_e2e_test";

/** Every file `next dev` reads by itself, the strongest first. */
export const NEXT_ENV_FILES = [
  ".env.development.local",
  ".env.local",
  ".env.development",
  ".env",
];

/** Signing in needs the Clerk development instance. Nothing else is shared. */
const SHARED_SETTINGS = [
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "NEXT_PUBLIC_CLERK_SIGN_IN_URL",
  "NEXT_PUBLIC_CLERK_SIGN_UP_URL",
  "NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL",
  "NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL",
  "E2E_CLERK_USER_EMAIL",
];

const SHELL_SETTINGS = [
  "PATH",
  "HOME",
  "TMPDIR",
  "LANG",
  "TERM",
  "PLAYWRIGHT_BROWSERS_PATH",
];

/**
 * The whole environment of the isolated programs. Next reads the `.env` files
 * again but never replaces a setting that exists, so each one that is not
 * shared is set to nothing. A setting added later is therefore left out too.
 */
export function buildIsolatedEnvironment({ shell, envFiles, databaseUrl }) {
  const environment = {};
  for (const name of [...SHELL_SETTINGS, ...SHARED_SETTINGS]) {
    if (shell[name]) environment[name] = shell[name];
  }
  for (const [name, value] of envFiles.flatMap((text) =>
    Object.entries(parse(text))
  )) {
    environment[name] ??= SHARED_SETTINGS.includes(name) ? value : "";
  }

  if (
    !environment.CLERK_SECRET_KEY?.startsWith("sk_test_") ||
    !environment.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_")
  ) {
    throw new IsolationError(
      "The isolated test needs the keys of a Clerk development instance."
    );
  }
  if (!environment.E2E_CLERK_USER_EMAIL) {
    throw new IsolationError("E2E_CLERK_USER_EMAIL must be set in .env.local.");
  }

  return {
    ...environment,
    DATABASE_URL: databaseUrl,
    NEXT_TELEMETRY_DISABLED: "1",
    PRISMA_HIDE_UPDATE_MESSAGE: "1",
  };
}

/** What the runner made. Throws anywhere else, so the test cannot run alone. */
export function readIsolatedRun(environment) {
  const { E2E_ISOLATED_BASE_URL: baseURL, DATABASE_URL: databaseUrl } =
    environment;
  let server;
  let database;
  try {
    server = new URL(baseURL);
    database = new URL(databaseUrl);
  } catch {
    // Reported below, like any other address that is not the runner's.
  }
  if (
    server?.hostname !== "localhost" ||
    !server.port ||
    server.port === "3000" ||
    database?.hostname !== "127.0.0.1" ||
    database.pathname !== `/${ISOLATED_DATABASE_NAME}`
  ) {
    throw new IsolationError(
      "This test changes an account's drafts, so it runs only through `npm run test:e2e:drafts`."
    );
  }
  return { baseURL, databaseUrl };
}

/** An address can lead anywhere. Only this run's server has this folder. */
export async function assertOwnDatabase(database, dataDirectory) {
  const [row] = await database.$queryRawUnsafe("SHOW data_directory");
  if (row?.data_directory !== dataDirectory) {
    throw new IsolationError(
      "The database that answered is not the one this run started."
    );
  }
}

/** The server under test must have written the only workspace to this database. */
export async function findOwnWorkspace(database) {
  const workspaces = await database.workspace.findMany({
    select: { id: true, teacherProfileId: true },
  });
  if (workspaces.length !== 1) {
    throw new IsolationError(
      "The server under test did not use the isolated database, so the test was not run."
    );
  }
  return workspaces[0];
}

function answers(host, port) {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const finish = (isAnswered) => {
      socket.destroy();
      resolve(isAnswered);
    };
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

/** `localhost` can mean either address, so both must be free. */
export async function assertPortIsFree(port) {
  const isTaken = await Promise.all([
    answers("127.0.0.1", port),
    answers("::1", port),
  ]);
  if (isTaken.includes(true)) {
    throw new IsolationError(`Something else is already using port ${port}.`);
  }
}
