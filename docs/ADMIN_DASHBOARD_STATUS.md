# Admin Dashboard Implementation Status

The Admin Dashboard now exposes the Cars, Maps & Tracks, and Records workflows
defined in `SOURCE_OF_TRUTH.md`. Product behavior and domain rules remain
governed by that document; this file records implementation and verification
status only.

## Implemented workflows

- **Cars:** list, create, edit, deactivate/reactivate, and permitted hard delete.
  Configuration summaries appear in each Car's management panel. Existing
  Configurations can be edited, duplicated, and deleted only when inactive and
  free of Record and Evo Part dependencies. Editing a Configuration first
  retrieves its current Record count and requires explicit confirmation when
  Records are affected. Configuration creation remains in Records.
- **Evo Parts:** per-Car management, including the 24-part limit and existing
  assignment, category, deactivation, and hard-delete restrictions.
- **Maps & Tracks:** create and edit Maps with image/logo URLs; activate,
  deactivate, and conditionally hard-delete Maps and Tracks. Tracks remain
  manageable under an inactive Map, but cannot be created or moved there.
  Lifecycle changes continue through the transactional domain services.
- **Records:** list active and inactive Records; create and edit with
  Map/Track/Car/Configuration selection; create and immediately select a
  Configuration without leaving the Record workflow; deactivate/reactivate;
  and hard-delete only inactive Records. Duplicate Track + Configuration
  selections direct the admin to the existing Record. Best and Average times
  use three numeric segments and are stored as integer milliseconds; Average
  must be at least Best.
- **Tie Packages:** reconciliation remains automatic in the Record domain
  service. Unresolved defaults are surfaced for explicit admin selection; the
  UI never chooses a default automatically.

Every privileged Server Action verifies the Admin session independently.
Business and dependency rules remain enforced in domain services rather than
only in the UI.

## Runtime resilience

After Admin session verification, Cars, Maps & Tracks, and Records data load
independently. A failed initial query leaves the dashboard navigation and other
successfully loaded sections available, while the affected section shows a
specific unavailable state that distinguishes schema incompatibility from
database unavailability without displaying raw Prisma errors. Records remain
visible when their own query succeeds, but Record creation and editing are
disabled when Cars or Maps & Tracks could not be loaded; the UI explains that
dependency limitation. Admin mutations return a safe schema-incompatibility
message for Prisma missing-table or missing-column errors.

The public home page is not covered by this fallback: it awaits
`getPublicGauntletData()` and then an additional Record details query. A
database/schema failure in either query can still fail the public page.

## Database and verification boundary

No database was connected to or accessed for this implementation. No
migrations, schema pushes, seeds, DDL, or integration tests were run. The
hosted Supabase database is known to have a legacy schema incompatible with
the current Prisma schema, so its runtime CRUD behavior is not a valid test
target.

The current ordinary unit suite remains database-free. It passed 49 tests;
TypeScript validation, targeted ESLint, and `git diff --check` also passed.
These checks do not establish that the Admin CRUD operations work against a
real database. The existing opt-in PostgreSQL integration suite covers Evo
Parts only and was not executed.

## Remaining verification

Real CRUD verification is blocked until an owner provisions a dedicated,
disposable, non-Supabase PostgreSQL database whose schema matches the current
Prisma models, and separately reviews and approves any schema-provisioning
operation. After that prerequisite, add or extend guarded integration coverage
for Configuration, Car, Map, Track, Record, and Tie Package lifecycle rules,
then verify the workflows against that isolated database. Do not use the
legacy migration history or hosted Supabase database to initialize or test the
current schema.
