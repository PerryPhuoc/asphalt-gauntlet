# Asphalt Gauntlet Tool — Source of Truth (SoT)

**Version:** 1.0  
**Status:** Frozen product specification  
**Phase:** Product discovery complete; technical assessment is next.  
**Authority:** This document is the authoritative reference for agreed product behavior and business rules.

## 1. Product Purpose

Asphalt Gauntlet Tool is a reference and recommendation website for players of Asphalt's Gauntlet game mode.

It helps players choose cars and configurations for selected tracks using recorded race times.

It is a reference, not a guarantee. Actual results depend on car progression, configuration, driving execution, route, internet conditions, game physics, and other gameplay circumstances.

The website stores performance records and links to best runs. It is not intended to become a complete game encyclopedia.

### Users and permissions

- No public accounts or user profiles.
- Only the administrator modifies public data.
- Visitors select tracks, enter target times, and manage their own car availability.
- Visitor availability is client-side only.
- Admin authentication already uses TOTP. Do not rebuild it.

### Monetization

- Google AdSense is the primary monetization target.
- Donations are desirable but the payment provider remains a future evaluation.
- Ads must not disrupt track selection or lineup comparison.
- Do not place ads inside lineup content in a way that interferes with its use.
- Exact placements and launch requirements are deferred.

---

## 2. Game Domain

### Gauntlet rules

- Each player receives five distinct tracks for a two-week period.
- Different players may receive different combinations.
- Attacking the same player uses that player's same five tracks.
- A player uses five distinct cars across the five tracks.
- A car can only be used once in a lineup.
- Each race is decided by finish time; faster wins.
- Winning 3–5 races wins the encounter; winning 0–2 loses.

### Maps and tracks

Current game data has 22 maps and 44 tracks, currently two tracks per map.

Do not enforce exactly two tracks per map. The number may change.

Every track belongs to exactly one map.

### Track performance

Routes are not necessarily fixed. Route choices and gameplay mechanics can materially change performance.

Examples established during discovery:

- Mercedes C11 Evo can outperform cars with higher displayed statistics on Bridge by Bridge because of drifting performance.
- C11 Evo can perform poorly on twisty tracks because of low top speed and acceleration.
- Devel Sixteen's high top speed does not guarantee a faster result when ramps and air acceleration are involved.
- Jesko and Arash Imperium may benefit from wall-riding techniques.

**Car statistics alone cannot determine track suitability.**

Performance knowledge comes from experimentation, community knowledge, recorded times, and gameplay videos.

---

## 3. Car Domain

### Car fields

- Brand
- Name
- Image
- Class
- Maximum star count

### Fixed progression

The progression is:

1. Stock
2. Stars (1 through the car's maximum star count)
3. Max
4. Gold

Gold is the final fixed progression.

A car's maximum star count determines the available star levels.

### EIP requirements

| Class | Star configuration | EIP |
|---|---:|---:|
| D | 3 stars | 0 |
| D | 4 stars | 4 |
| D | 5 stars | 8 |
| C | 3 stars | 4 |
| C | 4 stars | 4 |
| C | 5 stars | 8 |
| B | 3 stars | 4 |
| B | 4 stars | 8 |
| B | 5 stars | 12 |
| A | 4 stars | 8 |
| A | 5 stars | 12 |
| A | 6 stars | 16 |
| S | 5 stars | 12 |
| S | 6 stars | 16 |

### Statistics

Upgradeable:
- Top Speed
- Acceleration
- Handling
- Nitro

Fixed:
- Drifting
- Floatiness

Statistics do not fully determine track performance.

### Non-fixed progression

A car may have one of:

- None
- Evo
- Overclock (OC)

Evo and OC are mutually exclusive.

**Evo**
- Only designated cars have Evo.
- Evo requires Gold.
- Each car owns its own Evo parts collection; parts are not shared through a global catalogue.
- A car may have up to 24 parts, but some have fewer.
- An Evo configuration selects five parts.
- Part slots, in exact order: Engine, Drivetrain, Nitro System, Nitro Gain Kit, Special Pack.
- Each part has a name, image, and type.
- Each slot accepts only its matching part type.
- A part cannot be used in multiple slots in one configuration.
- At least one part must be assigned; empty slots are optional.
- Multiple assigned parts may be marked as key parts.
- A key-part checkbox is available only when that slot contains a part.
- Weight archetypes: Light, Neutral, Heavy, Overload.
- Rebuilding a configuration requires manually selecting its five parts again.
- Parts and patches can affect performance; patches may occasionally change parts.

**Overclock**
- OC availability is seasonal.
- OC may be available at Stock and does not require Gold.
- OC is an admin-selected marker.
- OC has no editable stat panel or parts editor.

### Eligibility, ownership, performance

Keep these concepts distinct:

1. Eligibility: the game permits the car/configuration.
2. Ownership: the visitor owns it.
3. Performance: its recorded result on a track.

The website does not know a visitor's actual inventory. Visitors manage availability manually.

Stock can be competitive. Higher progression is not automatically better.

---

## 4. Maps and Tracks

**Map fields:** name, image, logo.

**Track fields:** name, image, parent map.

Every track belongs to exactly one map.

Disable behavior:
- Disabling a map makes its tracks and their records unavailable.
- Disabling a track makes only that track and its records unavailable. Its map remains active.

Do not enforce a two-track maximum per map.

---

## 5. Configuration Domain

### Ownership and reuse

A configuration belongs to a car, not to a track or record.

The same configuration can be reused across records on different tracks.

A configuration consists of:
- Required fixed progression.
- Optional non-fixed progression.

Examples:
- Gold + None
- Gold + Evo Light
- Gold + Evo Heavy
- Gold + OC
- Max + None
- Stock + OC

Different Evo part selections create different configurations. OC and non-OC are separate configurations even with the same fixed progression.

There is no configuration name field.

Do not enforce uniqueness using only Car + Fixed Progression. A car can have multiple configurations at the same fixed progression.

### Editing and duplication

Admin can:
- Edit a configuration in place. All referencing records then use the updated configuration.
- Duplicate a configuration and edit the copy. Existing records remain attached to the original.

Before an in-place edit, show the number of referencing records and require confirmation.

### Management workflow

- Configurations are created through the Records workflow when needed.
- The Cars tab displays and manages existing configurations using the car-card UI.
- The Cars tab supports read, update, and delete for configurations; it does not create them.
- When a configuration is created in the Records workflow, the admin remains in that workflow and the new configuration is immediately selected.

Configurations and progression are not independently disabled through the admin dashboard; they belong to the car.

---

## 6. Records

### Record fields

- Track
- Car
- Configuration
- Best time
- Average time
- YouTube reference link

There is one YouTube link per record, pointing to the best run and showing its route or technique. No separate tutorial system or multiple video references.

### Uniqueness

One record exists per:

**Car + Configuration + Track**

If the combination already exists, direct the admin to edit the existing record rather than creating a duplicate.

Updating the YouTube link replaces the existing link. Updates preserve record identity.

### Time values

- Best and average times are entered manually.
- The website does not calculate average time.
- Average time represents average performance across player types, calculated externally by the admin.
- Best time drives recommendations.
- Average time is informational only.
- Average time must be greater than or equal to best time. Equality is allowed; a lower average is rejected.

### Time precision and format

- Precision: exactly one millisecond.
- Storage: integer milliseconds.
- Display everywhere: `M:SS.mmm`.
- Examples: `0:25.123`, `1:25.123`.

### Admin time input

Three digit-only segments:

`M : SS . MMM`

Rules:
- Minutes: one digit; omitted means zero.
- Seconds: one or two digits; `3` means `03`.
- Milliseconds: one, two, or three digits; `3` means `300`, `12` means `120`, `123` means `123`.
- Focus moves to seconds after one minute digit.
- Focus moves to milliseconds after two seconds digits.
- After three millisecond digits, input is complete.
- Backspace on an empty segment focuses the previous segment.
- Paste handling is not required.

---

## 7. Visitor Target-Time Input

Each of the five selected tracks has an optional target time.

The public input uses the same three segments: minutes, seconds, milliseconds.

Confirmed behavior:

1. Initial placeholders do not count as entered values.
2. Tapping or focusing a segment does not activate the target.
3. Typing a digit activates that segment immediately.
4. Missing segments are interpreted using the time rules above.
5. If the entire resulting time is `0:00.000`, treat it as no target.
6. Any nonzero time, including `0:00.001`, is an intentional target.

Consequences:
- Focus alone does not trigger recommendation recalculation.
- Typing triggers automatic recalculation.
- A typed value that parses to zero remains an inactive target.
- No Search, Submit, or Calculate button.
- Results update automatically as relevant input changes.

---

## 8. Recommendation Engine

This processing order is mandatory.

### Inputs

The visitor selects five distinct tracks. Each track may have an optional target, giving zero through five active targets.

### Step 1 — Filter records

For every selected track with an active, nonzero target:

`record.bestTime < targetTime`

Only strictly faster records qualify. Equal or slower records are excluded.

### Step 2 — Candidate selection

Only records that pass the target filter are eligible.

Tracks without active targets do not participate in lineup generation or total-time calculation.

### Step 3 — Generate lineups

- A lineup contains 3–5 distinct cars.
- A car can appear only once in a lineup.
- The same car/configuration may appear in different lineups.
- Never add a non-qualifying car to fill a lineup.
- A track with zero qualifying records contributes no candidates; it does not invalidate other tracks.
- There is no minimum number of targeted tracks. One or two targeted tracks may still produce valid lineups if they provide at least three distinct qualifying cars.

### Step 4 — Calculate total time

Sum the selected records' best times on targeted tracks only.

- Untargeted tracks contribute nothing.
- Average time is never used.
- Total time is an internal ranking metric and is **not displayed to visitors**.

### Step 5 — Rank lineups

Ranking priority:
1. Number of distinct cars, descending: 5, then 4, then 3.
2. Within the same car count, lower total best time ranks higher.

Equal car count and equal total time receive the same rank and appear in separate rows. Their display order does not matter.

Use dense ranking labels. Example:

- `# TOP 1st`
- `# TOP 1st`
- `# TOP 2nd`
- `# TOP 3rd`
- `# TOP 3rd`

### Notification priority

Evaluate these four levels in exact order. Display the first applicable notification:

1. **No available car/configuration:** A track has no available car/configuration after visitor availability filtering.
2. **No qualifying result:** Records exist, but none beat the target time.
3. **No record:** No record exists for a track.
4. **Easter egg:** None of priorities 1–3 applies, and no valid lineup containing at least three distinct cars can be generated.

The Easter egg is the final fallback. It must not override any of the first three notifications.

Exact Easter egg text:

**"You are cooked. Why you facing this Alien 💀"**

"Alien" is community slang for an exceptionally skilled player.

The system does not separately generate individual recommendations for tracks without targets.

---

## 9. Tie Packages

A Tie Package is a **first-class domain entity with an automatically managed lifecycle**. It is not a manually created or deleted CRUD resource.

### Identity and membership

- Identity: Track + exact BestTimeMs.
- Members: active records on that track with that exact best time.
- Average-time equality is irrelevant.
- A package exists only while at least two active records share the identity.

Examples:
- `0:25.100` and `0:25.100`: tied.
- `0:25.100` and `0:25.101`: not tied.

### Automatic lifecycle

- Automatically create a package when the second qualifying active record joins.
- Automatically add new matching members.
- Preserve the existing default when a member joins.
- Automatically remove a member when its record changes time or becomes unavailable.
- Automatically delete the package when fewer than two active members remain.
- Package membership must contain only active records.

### Default member

- A package requires one default record/member.
- When a package first forms, prompt or notify the admin to select the default.
- When a record update creates a tie, create the package and request default selection.
- The default is initially shown to visitors and marked `DEFAULT`.
- Admin may change the default.
- If the default becomes unavailable, do not silently select another member. Mark the package as needing a new default and require admin selection.

### Visitor interaction

- Display the package as overlapping cards, not a conventional popup.
- Clicking the deck animates/fly-outs the cards so visitors can inspect and choose an alternative.
- Visitors may choose another tied car if they do not own the default.
- The selection is local to that lineup only.
- It does not change the database default or other lineups.
- All members share the exact same best time. Switching members does not change lineup total time or ranking.

If a car already appears elsewhere in the same lineup, hide that car from alternatives in that lineup only. Other lineups may still use it.

Evo part name interactions must continue working inside the tie-package display.

---

## 10. Visitor Availability

### Purpose and persistence

Visitors manage which cars/configurations they own or want to use.

- No user accounts.
- No backend storage.
- Client-side preferences only.
- Local browser persistence is acceptable; preferences may disappear when browser/device data is cleared.
- Use localStorage as the intended persistence mechanism.

### Availability organization

Follow the game's hierarchy:

**Class → Max Star → Car → Configuration / Progression**

The Availability UI must show cards.

It has two progression filters:
- Fixed progression.
- Non-fixed progression.

The star filter in the fixed-progression filter refers to the star level of the configuration itself, **not** the car's maximum star capacity.

Car cards use the same UI as lineup cards, but omit time and YouTube link.

### Disable behavior

Visitors can disable:
- An entire car.
- A fixed progression level.

A whole-car disable makes all its configurations and progression states unavailable, including Stock, OC, and Evo.

Disabling a fixed progression level makes that level and progression above it unavailable, but leaves lower progression and OC unaffected.

Example: disabling Gold makes Gold and Evo unavailable; lower fixed progression and OC remain available.

Visitors can disable a car from a recommendation card and re-enable it through the Availability tab.

### Recalculation

Availability changes trigger the full recommendation process again:
- Filter candidates.
- Generate lineups.
- Calculate internal total times.
- Rank lineups.

Changing a selected member inside a Tie Package does not trigger recalculation.

---

## 11. Admin Dashboard and Data Management

### Existing authentication

TOTP authentication is already implemented. Do not rebuild it.

### Tabs

1. Cars
2. Maps & Tracks
3. Records

All public data is administered through these areas.

### Soft delete and hard delete

- Soft delete means deactivate.
- Hard delete means permanently remove.
- Hard deletion is allowed only after soft deletion.
- No orphan data.
- Hard deletion proceeds from dependent entities toward parent entities.
- No cascading hard delete.
- The backend must enforce restrictions even if the frontend is bypassed.

### Soft-delete behavior

There are two independent dependency branches that meet at Records.

**Car branch:**

Car → Configurations → Evo parts (if any) → Records

Soft-deleting a car deactivates the car and cascades deactivation downward through its configurations, its Evo parts if present, and its records.

This must not affect the map/track branch.

**Map branch:**

Map → Tracks → Records

Soft-deleting a map deactivates the map, its tracks, and their records.

This must not affect the car/configuration branch.

Soft-deleting a track affects its records only; its parent map stays active.

Unavailable records remain visible and editable in the admin interface. No audit-history feature is required.

### Hard-delete restrictions

| Entity | Hard deletion blocked while |
|---|---|
| Car | Configurations or records exist |
| Configuration | Records reference it |
| Evo part | A configuration references it |
| Track | Records exist |
| Map | Tracks exist |

Records are at the intersection of the car and map branches. They must be removed before either parent branch can be hard-deleted.

Delete order:
- Car branch: records → Evo parts/configurations as applicable → car.
- Map branch: records → tracks → map.

No orphan records or dependencies are permitted.

---

## 12. Admin — Cars Tab

Car creation fields:
- Brand
- Name
- Image
- Class
- Maximum star count

Car creation and configuration creation are separate.

The Cars tab:
- Displays configurations within the car's card UI.
- Supports reading, updating, and deleting existing configurations.
- Does not create configurations.
- Manages each car's own Evo parts collection.

Evo part fields:
- Name
- Image
- Type

A part cannot be hard-deleted while referenced by a configuration.

Configuration creation occurs in the Records workflow.

---

## 13. Admin — Maps & Tracks Tab

- Create a map before adding tracks to it.
- Map fields: name, image, logo.
- Track fields: name, image, parent map.
- Every track belongs to exactly one map.
- Do not enforce exactly two tracks per map.

---

## 14. Admin — Records Tab

Workflow:

1. Select map.
2. Select track.
3. Select car.
4. Select an existing configuration or create a new one.
5. Enter best time.
6. Enter average time.
7. Enter YouTube reference link.
8. Handle Tie Package default selection if a package forms.

Reuse an existing configuration where appropriate. If one must be created, remain in the record workflow and immediately select the new configuration.

If a record already exists for the same Car + Configuration + Track, direct the admin to edit it.

---

## 15. Public Track Picker

The track picker is a popup modeled after the in-game selection flow.

### Layout

- Search bar at top; searches map and track names.
- Three columns with one shared vertical scroll:
  - Column 1: map image/logo.
  - Columns 2 and 3: tracks belonging to that map.
- Tracks remain grouped under their parent map.
- A map's tracks must not overflow into another map's section.
- Layout accommodates variable track counts per map.

### Search

- Searching a track preserves its parent map context, shows the matching track, and hides nonmatching tracks.
- Searching a map shows the map and its tracks.

### Selection

- A track already selected in another slot remains visible but disabled.
- Clicking a track immediately assigns it to the current slot and closes the popup.
- No confirmation button.
- Reopen the picker to change the selection.

---

## 16. Public Recommendation Page

### Five track cards

- Five cards appear horizontally in one row.
- Equal widths and spacing.
- No horizontal scrolling, wrapping, or stacking.
- The intended mobile usage is landscape orientation.

Each card contains:
- Map logo.
- Parent map name as a small line above track name.
- Track name.
- Track image.
- Target-time input.

All track images use the same fixed aspect ratio and `object-fit: cover`.

### Track-card grid

Each track card uses a 3-column × 5-row grid:

- Top row: map logo in the first cell; track-name area spans the next two cells and includes the parent map name.
- Middle 3 × 3 area: track image.
- Last row: minutes, seconds, and milliseconds input segments.

### Scrolling

- One page, not two pages.
- Main page scrolls normally.
- Results panel scrolls independently as a nested scroll area.
- Results panel begins below the five track cards.
- It has a fixed height showing at least one and at most three result rows.
- Additional rows scroll inside the results panel.
- Determine height from actual result-row height and spacing, not an arbitrary value.

---

## 17. Public Results and Car Cards

### Results

- Each result row shows its complete lineup directly.
- No expansion is required.
- Only qualifying cars appear.
- Do not add placeholder cars to make every lineup contain five cars.
- Use the dense-ranking labels defined in Section 8.
- **Do not display the total lineup time.** It is internal to ranking.

### Car card grid

Every car component is called a card.

The public car card uses an 8-row × 8-column grid, inspired by the in-game style without copying it exactly.

**Row 1**
- Column 1: class.
- Columns 2–7: star cells.
- Column 8: first Evo/OC cell.
- Potential star-cell count is based on the car's maximum star count, not the record's current progression.
- A five-star car at two-star progression shows five potential cells: first two gold, remaining three black.
- A three-star car shows three potential cells.
- Gold progression gives the entire card a gold background and all star cells black.

**Rows 2–5**
- Columns 1–7: car image, four rows high.
- Column 8: five vertically aligned cells for Evo or OC.

Evo part order:
1. Engine
2. Drivetrain
3. Nitro System
4. Nitro Gain Kit
5. Special Pack

Show part images. A marker above an image indicates a key part. Hovering or clicking reveals the part name. This must also work inside a Tie Package.

OC:
- One vertical indicator spans the five cells.
- Shows OC chip logo and the full word `OVERCLOCK`, rotated 90 degrees.
- Do not show only `OC`.

None:
- All five cells remain completely empty.
- No placeholders, labels, or icons.

**Row 6**
- Columns 1–4: brand and car name, left-aligned; brand is the smaller line.
- Columns 5–8: status, right-aligned.

Status rules:

| Fixed progression | Non-fixed progression | Status | Background |
|---|---|---|---|
| Stock | None | STOCK | Normal |
| Max | None | MAX | Normal |
| Gold | None | MAX | Gold |
| Gold | Evo | EVO | Gold |
| Stock | OC | STOCK | Normal |
| Max | OC | MAX | Normal |
| Gold | OC | MAX | Gold |

For Evo, show the weight archetype beneath `EVO`: Light, Neutral, Heavy, or Overload.

Gold is indicated by the gold background, not a separate GOLD status.

**Rows 7–8**
- Columns 1–6: best time on row 7; average time on row 8.
- Columns 7–8: YouTube button spanning both rows.
- Time format: `M:SS.mmm`.

---

## 18. Recalculation Rules

Changes that trigger the complete recommendation process:
- Changing a selected track.
- Changing a target time.
- Changing visitor availability.
- Enabling or disabling a car or fixed progression level.

Changes that do not trigger recalculation:
- Selecting a different member inside a Tie Package.

Reason: all members share the same best time, so the lineup's internal total and rank do not change.

---

## 19. Confirmed Decisions and Boundaries

The following are settled product requirements:

- Five distinct selected tracks.
- Optional target for each track.
- Strictly faster-than-target comparison.
- Filter records before generating lineups.
- Untargeted tracks do not participate in lineup generation or total time.
- No minimum number of targeted tracks.
- A track with no qualifying records does not invalidate other tracks.
- Lineups contain 3–5 distinct cars.
- Never add non-qualifying cars to fill a lineup.
- Rank by distinct-car count first, then internal total best time.
- Dense ranking for ties.
- Total lineup time is not displayed.
- Average time is informational only.
- Millisecond precision and integer-millisecond storage.
- Exact Tie Package lifecycle and default behavior in Section 9.
- Availability changes recalculate; tie-member selection does not.
- No public user accounts.
- Availability is client-side.
- Existing TOTP authentication remains.
- All public data is admin-managed.
- Soft-delete and hard-delete behavior follows Section 11.
- Tracks belong to exactly one map.
- Cars own their configurations and Evo parts.
- Configurations can be reused across tracks.
- Record uniqueness is Car + Configuration + Track.
- No configuration name field.
- Evo and OC are mutually exclusive.
- Evo requires Gold; OC does not.
- Five public track cards remain horizontally arranged in one row.
- Main page and results panel scroll independently.
- Complete lineups are shown directly.
- Car cards use the specified 8 × 8 layout.
- Tie Packages use overlapping cards.
- Monetization is part of the product plan.

---

## 20. Deferred Decisions

These are intentionally deferred and must not block technical assessment:

- Exact AdSense placement and eligibility details.
- Donation provider and payment implementation.
- Detailed visual styling, animation timings, and responsive polish beyond the explicit layout constraints.
- Technical implementation choices not specified by product behavior.
- Any additional feature not explicitly included in this SoT.

Do not turn deferred ideas into requirements without discussing them with the owner.

---

## 21. Development Handoff

The project already has:
- An existing codebase.
- An online database.
- TOTP authentication.
- Previous database designs, including multiple revisions.

The existing code and database are not automatically authoritative. They must be inspected and compared with this SoT.

The next phase is technical assessment:
1. Inspect the repository and understand its structure and execution flow.
2. Inspect the current database schema and dependencies.
3. Identify what already matches the SoT.
4. Identify gaps, conflicts, risks, and reusable components.
5. Recommend an implementation sequence.
6. Do not modify the database or code before the baseline is understood and the proposed changes are explained.

Do not redesign everything by default. Preserve working components where they fit the SoT. Avoid unnecessary abstractions and over-engineering.

**This SoT governs product behavior. Technical implementation must conform to it unless the owner explicitly approves a change.**

**End of SoT v1.0.**