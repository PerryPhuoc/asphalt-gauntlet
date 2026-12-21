import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const testFile = resolve(
  root,
  "src/lib/admin/evo-part-service.integration.test.ts",
);

function fail(message) {
  console.error(`[Evo Part integration] ${message}`);
  return 1;
}

function getTestDatabaseConfig() {
  const connectionString = process.env.EVO_PART_TEST_DATABASE_URL;
  const expectedHostname = process.env.EVO_PART_TEST_DATABASE_HOST;
  const expectedDatabaseName = process.env.EVO_PART_TEST_DATABASE_NAME;

  if (!connectionString || !expectedHostname || !expectedDatabaseName) {
    throw new Error(
      "Set EVO_PART_TEST_DATABASE_URL, EVO_PART_TEST_DATABASE_HOST, and EVO_PART_TEST_DATABASE_NAME explicitly.",
    );
  }

  let url;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("The Evo Part test database URL is invalid.");
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("The Evo Part test database must use PostgreSQL.");
  }

  if (!url.hostname || url.hostname.toLowerCase().includes("supabase")) {
    throw new Error("Supabase and hostless database URLs are not permitted.");
  }

  const urlHostname = url.hostname.toLowerCase().replace(/\.$/, "");
  const configuredHostname = expectedHostname
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");

  if (!configuredHostname || urlHostname !== configuredHostname) {
    throw new Error(
      "The URL hostname does not match EVO_PART_TEST_DATABASE_HOST.",
    );
  }

  if (!/(?:^|[._-])test(?:$|[._-])/i.test(expectedDatabaseName)) {
    throw new Error("The expected database name must identify a test database.");
  }

  let urlDatabaseName;
  try {
    urlDatabaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  } catch {
    throw new Error("The database name in the test URL is invalid.");
  }

  if (urlDatabaseName !== expectedDatabaseName) {
    throw new Error(
      "The URL database name does not match EVO_PART_TEST_DATABASE_NAME.",
    );
  }

  return { connectionString, expectedDatabaseName };
}

function redactOutput(output, connectionString) {
  return output
    .replaceAll(connectionString, "[redacted test database URL]")
    .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "[redacted database URL]");
}

function runNode(args, env) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env,
    encoding: "utf8",
    windowsHide: true,
  });

  if (result.stdout) {
    process.stdout.write(
      redactOutput(result.stdout, env.EVO_PART_TEST_DATABASE_URL),
    );
  }
  if (result.stderr) {
    process.stderr.write(
      redactOutput(result.stderr, env.EVO_PART_TEST_DATABASE_URL),
    );
  }

  if (result.error || result.status === null) {
    return fail("A required test process could not be started.");
  }

  return result.status;
}

async function verifyDatabaseIdentity(connectionString, expectedDatabaseName) {
  let client;
  try {
    const [{ PrismaPg }, { PrismaClient }] = await Promise.all([
      import("@prisma/adapter-pg"),
      import("../generated/prisma/client"),
    ]);

    client = new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
    const rows = await client.$queryRaw`
      SELECT current_database() AS database_name
    `;

    return (
      Array.isArray(rows) && rows[0]?.database_name === expectedDatabaseName
    );
  } finally {
    if (client) {
      await client.$disconnect();
    }
  }
}

async function main() {
  if (!existsSync(testFile)) {
    return fail(
      "The integration suite is not present yet; refusing to connect.",
    );
  }

  const npmExecPath = process.env.npm_execpath;
  if (!npmExecPath) {
    return fail("Run this command through npm so Prisma generation is available.");
  }

  let testDatabase;
  try {
    testDatabase = getTestDatabaseConfig();
  } catch (error) {
    return fail(error.message);
  }

  const env = {
    ...process.env,
    DATABASE_URL: testDatabase.connectionString,
    DIRECT_URL: testDatabase.connectionString,
  };

  const generateResult = runNode(
    [npmExecPath, "run", "prisma:generate"],
    env,
  );
  if (generateResult !== 0) {
    return fail("Prisma Client generation failed; integration tests were not run.");
  }

  let databaseIdentityMatches;
  try {
    databaseIdentityMatches = await verifyDatabaseIdentity(
      testDatabase.connectionString,
      testDatabase.expectedDatabaseName,
    );
  } catch {
    return fail(
      "Could not verify the test database identity; integration tests were not run.",
    );
  }

  if (!databaseIdentityMatches) {
    return fail(
      "The connected database identity does not match the expected test database.",
    );
  }

  return runNode(
    [
      "--import",
      "tsx",
      "--test",
      "src/lib/admin/evo-part-service.integration.test.ts",
    ],
    env,
  );
}

main()
  .then((status) => {
    process.exitCode = status;
  })
  .catch(() => {
    process.exitCode = fail("The guarded integration runner failed.");
  });
