# Evo Part Service Integration Testing

## What the suite covers

`src/lib/admin/evo-part-service.integration.test.ts` exercises the real Evo Part admin service through Prisma 7 and the PostgreSQL adapter. It covers:

- Per-Car listing of active and inactive parts, including assignments on inactive Configurations.
- Create/update validation for names, approved categories, and HTTP/HTTPS image URLs.
- The 24-part Car limit, with inactive parts included in the count.
- Immutable Car ownership and category-change restrictions while assigned.
- Deactivation blocked by an active Configuration assignment.
- Hard deletion blocked for active or assigned parts, including assignments on inactive Configurations; inactive, unassigned parts can be deleted.

The ordinary `npm test` command runs the existing database-free Node `node:test` unit tests only. The integration suite uses actual PostgreSQL rows and is opt-in; it does not use Prisma mocks.

## Required environment

Set all three variables explicitly in the shell or secret store used to run the test:

- `EVO_PART_TEST_DATABASE_URL`: connection URL for the dedicated disposable PostgreSQL database.
- `EVO_PART_TEST_DATABASE_HOST`: the expected URL hostname.
- `EVO_PART_TEST_DATABASE_NAME`: the expected database name, which must identify a test database.

Never copy a production or hosted Supabase URL into these variables. Do not commit credentials or connection strings.

## Guarded runner

Run the suite only with:

```powershell
npm run test:evo-part-integration
```

The runner refuses to proceed unless the suite file exists and the three variables are present. It requires a PostgreSQL URL, rejects Supabase hosts, checks the URL hostname against `EVO_PART_TEST_DATABASE_HOST`, requires a test identifier in the expected name, and checks that the URL path matches `EVO_PART_TEST_DATABASE_NAME`. It generates the Prisma Client with the explicit test URL in `DIRECT_URL` and `DATABASE_URL`, then verifies `current_database()` before starting tests. Output redacts database URLs. The test file independently validates the explicit test endpoint and database identity before loading the service or creating fixtures.

The runner never creates, migrates, or modifies a schema. Prisma Client generation is not schema provisioning.

## Database prerequisites and schema setup

The owner must first provision a dedicated, disposable, empty PostgreSQL database and credentials on a non-Supabase host. Use a PostgreSQL version compatible with the installed Prisma 7 client and `pg` adapter. The test role must be allowed to create the reviewed schema and to read/write test rows. The database must not contain application or other user data. The current checked-in migration history is legacy and does not represent the current Prisma schema; do not use `prisma migrate deploy`, `prisma migrate reset`, `prisma db push`, or any historical migration to initialize this database.

Schema provisioning is a separate, owner-reviewed DDL operation and has not been performed for this test suite. After the database is provisioned, the owner can generate a schema-only SQL baseline from the current `prisma/schema.prisma` without connecting to a database. With the test URL held in a protected environment variable, the Prisma 7 commands are:

```powershell
$env:DIRECT_URL = $env:EVO_PART_TEST_DATABASE_URL
npm run prisma:generate
npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script --output .\evo-part-test-schema.sql
```

Review the generated SQL against the current schema and confirm the target is the newly provisioned empty test database. Do not place the SQL under `prisma/migrations` or create a competing migration history. Applying this SQL is DDL: obtain separate explicit owner approval first. Only after that approval, apply it to the isolated database, for example:

```powershell
psql "$env:EVO_PART_TEST_DATABASE_URL" --set ON_ERROR_STOP=1 --file .\evo-part-test-schema.sql
```

Before running tests, verify the database identity and inspect that the expected current-schema tables, enums, foreign keys, and unique constraints are present. Do not run these provisioning/apply commands against Supabase or any existing application database.

The current Prisma schema expresses primary/foreign keys, required fields, enums, indexes, and unique constraints. The checked-in schema and migration SQL contain no custom SQL `CHECK` constraints or triggers. Rules such as the 24-part cap, immutable Car ownership, active-Configuration deactivation restrictions, and other cross-table business rules are enforced by application services, not by those database constraints. The composite EvoPart `(id, category)` relation does enforce assignment slot/category equality. Tests call the service and do not claim that direct SQL writes enforce application rules.

## Fixture isolation and cleanup

Every test creates its own uniquely identified Car and tracks the IDs of all rows it creates. Cleanup deletes only those recorded assignment, Configuration, EvoPart, and Car IDs, in foreign-key-safe order, within a transaction. It does not use `TRUNCATE`, `DROP`, broad cleanup queries, resets, or seed data. Failed service operations are checked for unchanged persisted state where applicable.

## Verification state and remaining blocker

The suite and this guide are implemented. The following database-free checks passed:

- `npm test` — 48 unit tests passed.
- `npx tsc --noEmit` — passed.
- `npx eslint src/lib/admin/evo-part-service.integration.test.ts` — passed.
- `git diff --check` — passed.
- `npx prisma migrate diff --help` — passed; used only to confirm Prisma 7 CLI syntax, without generating or applying SQL.

The integration suite was not run. Real integration execution remains blocked until the owner provisions the isolated database, reviews and separately approves applying the schema-only SQL, and verifies the resulting schema. Do not invoke the integration command before those prerequisites are complete.

No database connection, query, write, DDL, migration, seed, schema push, or integration-test execution occurred during this implementation.
