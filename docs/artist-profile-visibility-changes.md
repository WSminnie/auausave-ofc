# Overview, Personal profile and More About migration

Implemented specification sections 4.1, 4.2 and 5.1 on 5 December 2026. Frontend changes are local on `codex/artist-management-homepage`; the additive Supabase migration has been applied. No frontend deployment or Git push was performed.

## Behavior

- Overview is an inline editor with the existing text/date/textarea fields, square photo cropping, drag/drop, replacement/removal, publication switch, preview, counts and explicit Save/Discard. The color setting is removed from the form; the public profile background uses one shared CSS token. Stored artist colors remain available for existing identity tiles.
- Personal profile has five foldable groups: personal information, sizing, More About, favorites and motto. Group switches and field eyes retain values when hidden. Drafts survive tab changes, warn before leaving, and display a sticky save status. Failed saves restore shared state and retain the draft for retry.
- More About uses one shared parser for arbitrary `## ` headings, safe account links, block badges and live preview. Text before the first heading is an untitled block. Blocks use one, two, three or two wrapping columns; mobile uses one column.
- Public profiles omit disabled or empty fields/cards. Personal information and sizing use 1/3 + 2/3 when both are present; either alone expands. An empty Profile tab disappears and the next available tab opens. Existing and future artist routes use the same renderer.
- Existing Socials editing remains reachable from Overview. Blog/Diary and Page layout redesigns are outside this change.

## Database migration

Applied `supabase/migrations/20261205081757_artist_profile_visibility_more_about.sql` to Supabase project `dgpxhhiyvohvxxntchpo` (`aas-ofc`). Added non-null `artists.profile_visibility` JSONB with defaults showing all five groups and twelve field flags. Partial masks retain explicit false values and unknown keys.

The one-time More About conversion matches complete trimmed lines, case-insensitively: `Pets`, `Pet Instagram Accounts`, and the user-approved singular `Pet Instagram Account`. It prefixes `## ` while retaining original line content, line endings and unrelated JSON. Existing `##` headings are unchanged. Retries preserve the first backup and do not reprocess later editor changes.

| Artist | Audit result | Reason | Original value existed | Verified against audit |
| --- | --- | --- | --- | --- |
| AT01 — AUAUSAVE | no_change | missing | No | Yes |
| AT02 — AUAU | changed | legacy_heading | Yes | Yes |
| AT03 — SAVE | changed | legacy_heading | Yes | Yes |
| AT04 — MHIIPREAW | no_change | no_matching_heading | Yes | Yes |

All four records have the default personal-group visibility enabled. Verification compared current values with the recorded migration result inside the database and returned metadata only.

Original values and results are stored in `artist_profile_migration_private.more_about_v1` before changing source data. The schema/table revoke access from public, anon, authenticated and service_role; RLS is enabled with no client policies. Verified anon schema access, anon table read and authenticated table read all return false. Backups contain personal data and remain server-side; restoring a value is an owner-only operation that must account for any edits made after migration.

## Validation and limits

No Supabase development branch was available. Automatic approval review rejected exporting production personal-profile JSON into a local snapshot. That export was not performed. Isolated staging therefore used synthetic records in PGlite PostgreSQL, running the exact migration repeatedly and rolling the staging transaction back. This verifies SQL behavior and edge cases, but is not a production-data staging clone.

The SQL checks cover partial masks, retained false/unknown flags, all three legacy names, existing headings, missing/null/non-string values, Unicode whitespace, LF/CRLF/CR/mixed delimiters, immutable first backups, retries, unchanged unrelated data and rollback. The temporary PGlite 0.6.1 runtime is under ignored `tmp/profile-stage-runtime`; no application dependency was added. Result: `outputs/artist-profile/migration-local.json` (`data: synthetic only`; its internal `actual_artists` count refers to the four synthetic baseline records).

Browser checks use synthetic local fixtures and mocked saves, without writing production content. Passed at 390, 834 and 1440 px: Overview input types/preview/save/discard, navigation cancellation, cross-artist discard, legacy Socials access, square crop, group/field visibility, More About links, save failure/retry/reload, empty Profile fallback and future artist routes. Evidence: `outputs/artist-profile/browser-results.json` and the Overview/Personal/public screenshots in the same directory. Live end-to-end frontend writes were not performed.

The final regression run passed 242/242 tests, recorded in `outputs/artist-profile/node-tests-final.txt`. Its first sandboxed attempt could not launch three existing Edge browser suites; the complete rerun with browser access passed. Syntax checks and `git diff --check` also pass.

Supabase advisors reported existing unrelated issues: RLS disabled on `public.award_data_migrations` ([database linter guidance](https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public)) and leaked-password protection disabled ([Auth guidance](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)). These settings were not changed. The private backup's RLS-without-policy informational finding reflects its intentional denial of client access.

## Files in this phase

| Area | Files |
| --- | --- |
| Shared model, parser and renderer | `artist-profile.js` |
| Inline admin editor and responsive presentation | `admin/artist-profile.js`, `artist-profile.css` |
| Public rendering, tabs and routes | `app.js`, `save-profile-tabs.js`, `public-routes.js`, `404.html` |
| Database mapping and schema | `supabase-db.js`, `supabase-schema.sql`, `supabase/migrations/20261205081757_artist_profile_visibility_more_about.sql` |
| Asset loading | `index.html`, `admin/index.html`, `series/index.html` |
| New coverage | `tests/artist-profile.cjs`, `tests/artist-profile.browser.mjs`, `tests/prepare-artist-profile-browser.cjs`, `tests/artist-profile-migration.cjs`, `tests/artist-profile-migration-local.mjs` |
| Adapted existing coverage | `tests/solo-profile-polish.cjs`, `tests/entry-assets.cjs`, `tests/homepage-management.browser.mjs` |
| Implementation plan and report | `docs/superpowers/plans/2026-12-05-artist-profile-visibility.md`, this file |

Other working-tree changes from the preceding Artist/Homepage phase were retained.
