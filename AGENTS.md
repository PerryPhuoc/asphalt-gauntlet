# Asphalt Gauntlet Tool — Codex Instructions

## Required reading

Before inspecting or modifying the codebase, read:

1. `docs/SOURCE_OF_TRUTH.md`
2. `docs/TECHNICAL_IMPLEMENTATION_BRIEF.md`

## Authority and conflict resolution

- `SOURCE_OF_TRUTH.md` is the authoritative source for product behavior and requirements.
- `TECHNICAL_IMPLEMENTATION_BRIEF.md` is the engineering implementation guide.
- The Technical Implementation Brief incorporates the owner's later confirmed decisions. Where it explicitly records a later decision that supersedes an earlier SoT requirement, follow that later decision.
- Do not invent product requirements or silently change agreed behavior.
- If a genuine product-level contradiction remains unresolved, report it before implementing the affected behavior.

## Engineering rules

- Inspect the existing implementation before changing it.
- Preserve working code where it remains compatible with the agreed requirements.
- Preserve the existing TOTP authentication and session flow.
- Prefer the smallest reliable implementation. Avoid unnecessary dependencies, abstractions, and files.
- Keep domain rules in the appropriate domain/data layer, not scattered through UI components.
- Implement and verify changes in small batches of no more than three files at a time.
- After each batch, run the relevant tests and checks, and report their actual results.
- Do not claim that a check passed unless it was actually executed.

## Database safety

- Never expose environment variables, credentials, or database URLs.
- Do not run database migrations, resets, destructive SQL, seed scripts against the hosted database, or other database-writing operations without an explicit owner instruction.
- Do not use `TRUNCATE ... CASCADE`.
- Inspect and validate migration plans before any database changes.
- Treat existing mock data as disposable only after a safe migration plan has been reviewed and explicitly approved.

## Working approach

- Do not modify files during an inspection-only task.
- Do not ask the owner to approve routine implementation details.
- Use engineering judgment within the documented requirements.
- Report material risks, unresolved product decisions, changed files, and verification results clearly.