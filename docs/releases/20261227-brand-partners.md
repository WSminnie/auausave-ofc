# Brand Partners release preparation

Status: committed for owner review only. No push, merge, deployment, production migration, or production data changes are authorized by this preparation.

## Scope and provenance

- Branch: `release/brand-partners-20261227`, based on freshly fetched `origin/main` at `540d992`.
- Feature changes were extracted against `tmp/backup-brand-partners-20261227/`, then applied to clean main. Existing main asset versions and unrelated code were retained.
- No unpublished dependency from the original working tree is required.
- Public header and Home Presenters rendering are preserved. Grouping, dates and ordering use the existing application helpers.
- Relevant `dist/client` assets are synchronized from this clean release tree. The main branch already had older dist copies; their synchronization includes source code already committed on main, never unrelated pending work from the original checkout.
- A missing-category retry also handles the first save into an empty legacy table. It catches only the specific missing-column errors and preserves authorization failures.

## Validation

- Main baseline: 266 tests passed.
- Original working tree: 271 tests passed, including the three previously blocked browser test files (24 assertions/subtests in that separate run).
- Release worktree: 283 tests passed, no failures or skips, using the README PowerShell test command.
- New browser fixture checks 390, 768, 1440 and 1920 px: dynamic artist/year groups, admin order versus latest-by-date, 3/4-item carousel threshold, both arrow directions, category jumps, 4:5 posters, single-line section brand names, mock add/edit saves, disabled category before migration, and category-independent up/down moves.
- Home Presenters markup and card widths match main at every viewport.
- Fixture HTML omits the Supabase SDK/configuration/adapter. Browser routes block all external requests and assert zero Supabase requests. Saves use an in-memory adapter only.
- `git diff --check` passes. The repository-wide Prettier check still reports 64 pre-existing formatting/line-ending issues; the new public JS and CSS pass Prettier 3.9.10.
- Screenshots and raw logs are local-only under `tmp/brand-partners-qa/`, `tmp/tests-release-final.log`, and `tmp/tests-main-baseline.log`; they are excluded from commits.

Reproduce fixture: `node tests/prepare-brand-partners-browser.cjs`, then serve the repository and open `/tmp/brand-partners-browser.html#presenters`. The automated browser suite serves and isolates its own fixture.

## Owner-controlled release sequence

1. Review the prepared commits. Obtain explicit authorization before running the production migration.
2. Run `supabase/migrations/20261227131500_presenter_category.sql` on the intended production project only after authorization.
3. Verify that exactly three collaboration records exist and that their brands are Oriental Princess, SENKA and HONAH LEE. The migration only backfills when no collaboration exists; do not assume that running it proves this result. If verification differs, stop and ask before changing existing records.
4. Obtain explicit authorization to push/merge into main; GitHub Pages publishes immediately.
5. Check the live page and confirm the three collaboration records, grouping, carousel, navigation, and unchanged Home section.
6. The owner will change the saved page heading to BRAND PARTNERS in admin. Existing saved copy must not be overwritten during preparation.

No production SQL was executed or verified as part of these local checks.
