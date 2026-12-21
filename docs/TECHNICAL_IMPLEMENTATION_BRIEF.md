# Asphalt Gauntlet Tool — Technical Implementation Brief

**Version:** 1.1  
**Purpose:** Engineering handoff and implementation instructions  
**Authority:** Based on SoT v1.0 and the owner's subsequent confirmed decisions.

---

## 1. Engineering Objective

Bring the existing Asphalt Gauntlet Tool codebase and database into alignment with the agreed product requirements.

This is an implementation and correction task, not a product redesign.

The implementation agent is expected to:
- Inspect the existing repository before changing it.
- Preserve working components where they remain compatible.
- Replace obsolete domain models and workflows.
- Implement the approved database model.
- Implement business rules at the correct enforcement layer.
- Preserve existing TOTP authentication.
- Avoid unnecessary dependencies, abstractions, and files.
- Verify changes before considering a phase complete.

Do not ask the owner to review routine implementation details. Use engineering judgment within the requirements in this document.

If a genuine product-level contradiction is discovered, document it rather than silently changing product behavior.

## 2. Authoritative Decisions

The following decisions are settled.

### 2.1 Product and authentication
- No public user accounts or profiles.
- Only the administrator modifies public data.
- Visitor availability preferences are browser-local.
- Existing TOTP authentication must be preserved.
- Do not replace or redesign the existing authentication flow without a demonstrated technical necessity.

### 2.2 Deliberate changes from SoT v1.0

**EIP is removed entirely.**
- No EIP fields.
- No EIP calculations.
- No EIP-related UI.
- No EIP-related database models or migrations in the new design.

**Evo weight is manually selected per Configuration.**
- Allowed values: LIGHT, NEUTRAL, HEAVY, OVERLOAD.
- The admin selects the value.
- Do not calculate or infer weight from selected Evo parts.
- Store the selected weight on Configuration.

### 2.3 Domain rules
- Fixed progression: STOCK, STAR, MAX, GOLD.
- Non-fixed progression: NONE, EVO, OC.
- EVO and OC are mutually exclusive.
- EVO requires GOLD.
- OC does not require GOLD.
- A Configuration belongs to one Car and can be reused across Tracks.
- Multiple Configurations may share the same Car and fixed progression.
- No Configuration name.
- Record uniqueness: Car + Configuration + Track.
- Average time is required and must be greater than or equal to best time.
- Best time is the recommendation metric.
- All times are integer milliseconds.

## 3. Existing Technology Stack

Preserve the existing stack unless an actual incompatibility is found.

- Next.js 16
- React 19
- TypeScript
- PostgreSQL on Supabase
- Prisma 7
- Prisma PostgreSQL adapter
- Existing Server Actions and API routes
- Existing TOTP implementation using `otpauth`
- Existing JWT session implementation using `jose`
- Existing CSS Modules and global styles
- Node.js test runner with `tsx`

The provided `package.json` already contains the required core dependencies.

Do not add another ORM, backend framework, authentication library, or state-management framework without a concrete need.

### Prisma configuration

Existing configuration:

- Schema: `prisma/schema.prisma`
- Migration directory: `prisma/migrations`
- Prisma CLI datasource: `DIRECT_URL`
- Runtime Prisma adapter: `DATABASE_URL`
- Generated client output: `generated/prisma`

Preserve the separation between the direct migration connection and runtime connection unless verification reveals that the current deployment configuration requires a correction.

Do not expose database URLs or secrets in source code.

## 4. Target Database Model

Implement nine game-data tables.

### 4.1 `cars`

Fields:
- `id`: UUID primary key.
- `brand`: required string.
- `name`: required string.
- `image_url`: nullable string.
- `class`: D, C, B, A, S.
- `max_star_level`: positive integer.
- `is_active`: boolean, default true.
- `created_at`, `updated_at`.

Constraints:
- Unique `(brand, name)`.
- Maximum star level must be positive.
- A Car owns its Configurations and Evo parts.

Remove the old `supports_evo` flag unless a demonstrated application requirement needs it. EVO eligibility can be represented by the existence of an appropriate EVO Configuration and the admin workflow.

### 4.2 `configurations`

Fields:
- `id`: UUID primary key.
- `car_id`: required FK to Cars.
- `fixed_progression`: STOCK, STAR, MAX, GOLD.
- `star_level`: nullable integer.
- `non_fixed_progression`: NONE, EVO, OC.
- `evo_weight`: nullable LIGHT, NEUTRAL, HEAVY, OVERLOAD.
- `is_active`: boolean, default true.
- `created_at`, `updated_at`.

Rules:
- STAR requires a valid star level.
- Non-STAR progression requires `star_level` to be null.
- STAR level cannot exceed the owning Car's maximum.
- EVO requires GOLD.
- EVO requires an explicitly selected weight.
- NONE and OC must have null Evo weight.
- OC and EVO cannot coexist.
- Multiple Configurations may have the same Car and fixed progression.
- Do not introduce a Configuration name or an artificial uniqueness constraint on progression.

### 4.3 `evo_parts`

Fields:
- `id`: UUID primary key.
- `car_id`: required FK to Cars.
- `category`: required enum.
- `name`: required string.
- `image_url`: nullable string.
- `is_active`: boolean, default true.
- `created_at`, `updated_at`.

Categories:
1. ENGINE
2. DRIVETRAIN
3. NITRO_SYSTEM
4. NITRO_GAIN_KIT
5. SPECIAL_PACK

Rules:
- Parts belong to an individual Car.
- Maximum 24 parts per Car.
- Do not store weight archetype on Evo parts.
- Do not hard-delete a referenced part.
- Deactivation is blocked while an active Configuration references the part.

### 4.4 `configuration_evo_parts`

Junction between Configurations and Evo parts.

Fields:
- `id`: UUID primary key.
- `configuration_id`: required FK.
- `evo_part_id`: required FK.
- `slot`: required Evo category.
- `is_key_part`: boolean, default false.

Constraints:
- Unique `(configuration_id, slot)`.
- Unique `(configuration_id, evo_part_id)`.
- Slot must match the referenced part's category.
- Configuration and part must belong to the same Car.
- Only EVO Configurations can have assignments.
- Assigned parts must be active.
- At least one part is required for an EVO Configuration.
- Five slots are individually optional.
- Multiple parts may be marked as key parts.

Do not rely exclusively on frontend validation for these rules.

### 4.5 `maps`

Fields:
- `id`: UUID primary key.
- `name`: required unique string.
- `image_url`: nullable string.
- `logo_url`: nullable string.
- `is_active`: boolean, default true.
- `created_at`, `updated_at`.

### 4.6 `tracks`

Fields:
- `id`: UUID primary key.
- `map_id`: required FK to Maps.
- `name`: required string.
- `image_url`: nullable string.
- `is_active`: boolean, default true.
- `created_at`, `updated_at`.

Rules:
- Every Track belongs to exactly one Map.
- Do not impose a fixed number of Tracks per Map.
- Hard deletion is blocked while Records exist.

Remove obsolete fields such as `variant_name` unless inspection establishes an actual current requirement.

### 4.7 `records`

Fields:
- `id`: UUID primary key.
- `track_id`: required FK to Tracks.
- `configuration_id`: required FK to Configurations.
- `best_time_ms`: required positive integer.
- `average_time_ms`: required integer, greater than or equal to best time.
- `youtube_url`: nullable string.
- `is_active`: boolean, default true.
- `created_at`, `updated_at`.

Constraints:
- Unique `(track_id, configuration_id)`.
- Car identity is derived through Configuration; do not duplicate `car_id`.
- Average time is required.
- One YouTube link per Record.
- Best time is used for recommendation ranking.
- Average time is informational only.

### 4.8 `tie_packages`

Fields:
- `id`: UUID primary key.
- `track_id`: required FK to Tracks.
- `best_time_ms`: required integer.
- `default_record_id`: nullable FK to Records.
- `needs_default`: boolean.
- `created_at`, `updated_at`.

Constraints:
- Unique `(track_id, best_time_ms)`.
- A package represents one exact Track + BestTime identity.
- A package exists only when at least two active Records share that identity.
- A default must be an active package member.
- `needs_default = true` means `default_record_id` must be null.
- When a default is available, `needs_default = false` and a default must be selected.

### 4.9 `tie_package_members`

Fields:
- `id`: UUID primary key.
- `tie_package_id`: required FK.
- `record_id`: required unique FK.
- `created_at`.

Constraints:
- A Record can belong to at most one Tie Package.
- Package members must match the package's Track and exact BestTime.
- Members must be active.
- The default Record must be a member.
- Package lifecycle is managed transactionally.

## 5. Database Enforcement Strategy

Use the strongest practical enforcement layer for each invariant.

### Prefer PostgreSQL constraints for:
- Primary keys.
- Foreign keys.
- Unique constraints.
- Required fields.
- Positive time and star values.
- Average time greater than or equal to best time.
- Configuration progression/nullability consistency.
- EVO weight/nullability consistency.
- Unique Configuration slot assignments.
- Unique Record per Track and Configuration.
- Unique Tie Package identity.
- Unique Record membership.

### Use transactional application logic or PostgreSQL triggers where necessary for:
- Configuration and Evo part belonging to the same Car.
- Slot matching part category.
- EVO-only part assignments.
- At least one part on a valid EVO Configuration.
- Maximum 24 Evo parts per Car.
- Star level not exceeding the owning Car's maximum.
- Tie Package membership matching Track and BestTime.
- Tie Package requiring at least two active members.
- Default Record belonging to its package.
- Deactivation cascades and Tie Package lifecycle.

Do not claim that a normal SQL CHECK constraint can enforce cross-table or aggregate rules.

For operations that modify several related rows, use one database transaction.

## 6. Relationship and Delete Semantics

Use restrictive foreign-key deletion behavior. Do not use cascading hard deletes.

Required relationships:

- Car 1:N Configurations.
- Car 1:N Evo parts.
- Configuration M:N Evo parts through `configuration_evo_parts`.
- Map 1:N Tracks.
- Track 1:N Records.
- Configuration 1:N Records.
- Track 1:N Tie Packages.
- Tie Package 1:N Tie Package members.
- Record 0:1 Tie Package membership.

### Soft deletion

Soft deletion means setting `is_active = false`.

Car deactivation:
- Deactivate the Car.
- Deactivate its Configurations.
- Deactivate its Evo parts.
- Deactivate all Records belonging to those Configurations.

Map deactivation:
- Deactivate the Map.
- Deactivate its Tracks.
- Deactivate Records on those Tracks.

Track deactivation:
- Deactivate the Track.
- Deactivate its Records.
- Leave the parent Map active.

Configuration deactivation:
- Deactivate the Configuration and its Records.

Evo part deactivation:
- Block if any active Configuration references it.
- Require the admin to update or deactivate the referencing Configuration first.

Record deactivation:
- Deactivate the Record.
- Reconcile its Tie Package membership and default.

All related changes must be transactional.

### Hard deletion

Hard deletion is allowed only after soft deletion.

- Car: blocked while Configurations or Evo parts remain, and while Records remain.
- Configuration: blocked while Records or Evo assignments remain.
- Evo part: blocked while any assignment remains, including assignments on inactive Configurations.
- Track: blocked while Records remain.
- Map: blocked while Tracks remain.
- Record: resolve Tie Package membership before deletion.

Delete dependencies first. Never silently cascade-delete dependent entities.

## 7. Tie Package Lifecycle

Tie Packages are automatically maintained domain entities, not manually created CRUD resources.

When an active Record is created or updated:

1. Identify its Track and exact BestTime.
2. Find other active Records with the same identity.
3. If at least two exist, create or update the corresponding package.
4. Synchronize membership.
5. Preserve an existing valid default when membership changes.
6. If no default exists, set `needs_default = true`.
7. Notify or prompt the admin to select a default.

When a Record is deactivated, deleted, or changes time/Track:

1. Remove it from its previous package.
2. Reconcile the old package.
3. Delete the package if fewer than two active members remain.
4. Reconcile the new package if the Record still qualifies for another identity.
5. If the default becomes unavailable, clear it and require a new selection.
6. Never silently choose a replacement default.

Visitor selection of an alternative member is local to that lineup and must not modify the database.

## 8. Recommendation Engine

Implement the agreed algorithm in this exact order.

1. Parse the five selected Track targets.
2. Treat zero as inactive.
3. For each active target, filter Records using strict comparison:

   `record.bestTimeMs < targetTimeMs`

4. Apply visitor availability filtering.
5. Generate lineups using only qualifying Records.
6. A lineup contains 3–5 distinct Cars.
7. Never add a non-qualifying Record to fill a lineup.
8. Untargeted Tracks do not participate.
9. A Track with no qualifying Records does not invalidate other Tracks.
10. Calculate internal total time using best times on targeted Tracks only.
11. Rank by:
    - Number of distinct Cars, descending.
    - Total best time, ascending.
12. Use dense ranking for equal results.
13. Do not display total lineup time.

Notification priority must remain:

1. No available Car/Configuration.
2. No qualifying result.
3. No Record.
4. Easter egg.

Exact Easter egg:

"You are cooked. Why you facing this Alien 💀"

Do not retain old optimizer behavior or tests when they contradict these requirements. Rewrite tests to reflect the agreed algorithm.

## 9. Visitor Availability

Availability is client-side only and stored in localStorage.

Hierarchy:

Class → Max Star → Car → Configuration / Progression

Support:
- Whole-Car disable.
- Fixed-progression disable.
- Fixed progression and non-fixed progression filters.

Whole-Car disable affects every Configuration, including Stock, OC, and Evo.

Disabling a fixed progression level disables that level and higher fixed progression, while preserving lower progression and OC.

Example: disabling Gold disables Gold and Evo, but not lower progression or OC.

Availability changes trigger full recommendation recalculation.

Changing a Tie Package member does not trigger recalculation.

## 10. Admin Workflows

Keep the three agreed admin areas:

1. Cars.
2. Maps & Tracks.
3. Records.

### Cars
- Create and edit Cars.
- Manage each Car's Evo parts.
- Display and manage existing Configurations.
- Do not create Configurations from the Cars tab.
- Create Configurations through the Records workflow.

### Maps & Tracks
- Create Maps.
- Create Tracks under a selected Map.
- Manage images and logos.
- Do not impose a two-Track-per-Map rule.

### Records
1. Select Map.
2. Select Track.
3. Select Car.
4. Select an existing Configuration or create one.
5. Enter Best Time.
6. Enter Average Time.
7. Enter YouTube link.
8. Resolve Tie Package default selection if a package forms.

If a Record already exists for the same Track and Configuration, direct the admin to edit it.

Configuration editing in place affects all referencing Records. Show the number of affected Records and require confirmation before saving. Duplication must leave existing Records attached to the original Configuration.

## 11. Time Parsing

Use integer milliseconds internally.

Display format:

`M:SS.mmm`

Input rules:
- Minutes: one digit; omitted means zero.
- Seconds: one or two digits; `3` means `03`.
- Milliseconds: one, two, or three digits.
- `3` milliseconds means `300`.
- `12` milliseconds means `120`.
- `123` milliseconds means `123`.
- Focus advances after one minute digit and two seconds digits.
- Backspace on an empty segment moves to the previous segment.
- Paste support is not required.

The same parsing semantics apply to admin time entry and visitor targets.

## 12. Implementation Sequence

Work in phases. Do not attempt a risky all-at-once replacement.

### Phase A — Baseline and architecture
- Inspect the current repository.
- Trace the public page, admin page, Server Actions, API routes, Prisma client, and optimizer.
- Identify every use of old Setup, TrackPerformance, and Evo archetype models.
- Identify all existing authentication dependencies.
- Record current database constraints and migration history.
- Do not run seed scripts against the hosted database.

Deliverable: implementation inventory and dependency map.

### Phase B — Data model
- Replace the old Prisma domain schema with the nine-table model.
- Use UUID primary keys for new domain entities.
- Use explicit restrictive relations.
- Add database constraints Prisma cannot express through a reviewed SQL migration.
- Preserve the existing Prisma 7 generator and configuration where compatible.
- Generate the Prisma client and validate the schema.

Deliverable: validated Prisma schema and SQL constraint plan.

### Phase C — Data migration strategy
- Treat existing database records as disposable mock/test data, but do not assume that destructive operations are automatically safe.
- Inspect the actual hosted schema and migration state immediately before migration.
- Prepare a migration that explicitly handles obsolete tables, enums, and constraints.
- Do not use `TRUNCATE ... CASCADE`.
- Do not run an unreviewed reset or seed against Supabase.
- Verify the migration against a disposable database or isolated test environment first.
- Keep the existing TOTP system independent of game-data replacement.

Deliverable: migration plan, rollback/recovery considerations, and verification results.

### Phase D — Domain services
Implement:
- Car and Configuration management.
- Evo part and assignment validation.
- Map and Track management.
- Record management.
- Tie Package lifecycle.
- Transactional soft deletion and hard-delete restrictions.

Keep domain rules out of presentation components.

### Phase E — Recommendation and availability
- Implement the exact recommendation sequence.
- Correct target-time parsing.
- Implement localStorage availability hierarchy.
- Implement Tie Package visitor alternatives.
- Rewrite obsolete tests.

### Phase F — Admin and public UI
- Update existing UI components where reusable.
- Implement the agreed admin workflows.
- Implement the public track picker, result rows, and car cards.
- Preserve the required layout and interaction behavior.
- Avoid unnecessary new files and visual redesign outside agreed requirements.

### Phase G — Verification
Run:
- Prisma schema validation.
- Prisma client generation.
- TypeScript checks where available.
- ESLint.
- Unit tests.
- Production build.
- Migration verification against a disposable database.

Test critical business rules, especially:
- Configuration progression validity.
- Evo slot and Car ownership consistency.
- Record uniqueness.
- Average time validation.
- Tie Package formation and dissolution.
- Default invalidation.
- Soft-delete cascades.
- Hard-delete restrictions.
- Strict target comparison.
- 3–5 distinct-Car lineup generation.
- Notification priority.
- Availability filtering.

Do not report a check as passed unless it was actually executed.

## 13. Existing Components to Preserve

Preserve and verify:
- TOTP setup and verification.
- JWT session creation and validation.
- Admin session cookie behavior.
- Existing login/logout routes.
- Existing Prisma adapter architecture.
- Existing Next.js application structure.
- Existing components and styles that remain compatible.

Do not replace working authentication simply because the game-data model is changing.

## 14. Explicitly Prohibited Shortcuts

- No EIP fields or logic.
- No automatic Evo weight calculation.
- No Evo archetype stored on Evo parts.
- No Configuration name.
- No uniqueness constraint on Car + fixed progression alone.
- No exactly-two-Tracks-per-Map rule.
- No duplicate Car identity in a lineup.
- No non-qualifying filler Records.
- No average-time recommendation ranking.
- No displayed lineup total time.
- No automatic Tie Package default fallback.
- No backend storage for visitor availability.
- No cascading hard deletes.
- No destructive Supabase migration without verification.
- No replacement of TOTP authentication.
- No unnecessary dependencies or architectural rewrites.

## 15. Completion Criteria

The implementation is complete when:

1. The database model matches the nine-table design.
2. Required cross-table and lifecycle invariants are enforced.
3. Existing TOTP authentication still works.
4. Admin workflows follow the agreed domain rules.
5. Public availability works locally.
6. Recommendation results follow the exact filtering and ranking rules.
7. Tie Packages maintain correct membership and default state.
8. Soft deletion and hard deletion are safe.
9. Tests and production build pass.
10. No unverified destructive database operation has been performed.

**Final instruction:** Use engineering judgment for implementation details. Preserve the owner's settled product decisions. Prefer the smallest reliable solution over a larger or more abstract one. Report material risks and actual verification results, not routine implementation questions.