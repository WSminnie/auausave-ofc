# Overview, Personal profile and public visibility

**Goal:** Implement the user's specification sections 4.1, 4.2 (including More About migration) and 5.1 using the attached desktop/mobile references.

**Architecture:** A shared, testable `artist-profile.js` module owns parsing, visibility and public markup. A scoped admin module owns Overview/Personal drafts, explicit save/discard and existing crop integration. Existing profile values stay in `siteSettings.personalProfiles`; masks map to the new `artists.profile_visibility` JSONB column via the existing database adapter. Preserve all existing field types and hidden data. Reuse existing social icons, storage, save queue and public routes.

- [x] Tests first for `parseMoreAbout`, safe links/HTML, blank content, favorites, default/partial masks, legacy sizing and public group/tab visibility.
- [x] Shared parser/renderer with uniform `##` headings, responsive blocks and no empty cards.
- [x] Inline Overview: photo/crop/drop, original text/date/textarea fields, Published, preview/stat links, Save/Discard; globalize the incumbent public background before hiding its field.
- [x] Inline Personal: five foldable groups, group/field toggles, preserved values, dirty count, sticky summary/date, More About live preview/rules/block badges; save failure retains the draft and rolls back shared state.
- [x] Tab URL/state and dirty-navigation handling; public Profile tab disappears when no enabled nonempty data, choosing the next enabled tab.
- [x] Additive DB migration with restricted original-value backups, per-artist audit, exact/idempotent heading conversion; validate repeated runs in isolated PostgreSQL with synthetic records before production, then verify production audit and backup permissions.
- [x] Browser tests at 390/834/1440 plus existing regression suite, migration report and file summary.

**Constraints:** No Blog/Diary, Socials redesign or Page layout redesign. No column deletion or field type changes. No automatic data migration in public client code. No production publication of frontend requested. The working branch retains prior phase changes.

**Execution evidence:** The user approved converting singular `Pet Instagram Account` alongside `Pet Instagram Accounts` and `Pets`. No Supabase development branch exists. Automatic approval review rejected exporting production personal profiles, so staging used synthetic records in isolated PGlite PostgreSQL, with repeated runs and a verified rollback. Production migration subsequently succeeded; metadata-only checks verified all four audit outcomes and denied public backup access. See `docs/artist-profile-visibility-changes.md` for results and limits.
