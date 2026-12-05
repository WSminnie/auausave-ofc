# Artist Management and Homepage, sections 1–3

**Goal:** Retire the public artist directory, move independent card/schedule ordering to Homepage, and match the supplied Artist Management desktop/mobile references.

**Scope:** User's attached specification sections 0–3, with relevant mobile/accessibility rules. Detail screens, profile presentation, Blog and migrations in sections 4–5 are deferred.

**Architecture:** Keep the buildless global application and existing Supabase settings/save queue. Add a focused management module and scoped CSS; remove superseded schedule-management wrappers and the normalization that overwrites saved order. Store publication flags in existing settings JSON, defaulting existing artists to published. No database schema changes.

- [x] Routes: resolve `/artists`, `/artists/`, legacy entry and hashes to Home; replace internal links and static redirect entry. Add an actual HTTP 301 handler for hosting, plus a static fallback.
- [x] Ordering: test non-mutating moves, invalid input, independent A/B settings, save failure rollback/retry and in-flight protection. Reuse `homeArtistOrder` and `homeScheduleOrder` without resets; preserve event order within artist groups.
- [x] Homepage: two columns with wireframe, live previews, drag/arrow alternatives, focus retention, status and retry; mobile stack.
- [x] Directory: heading, text search and select sort without mutating underlying artist order; image/status/role/count cards; Overview action via existing data panel; profile links in new tabs; publication and confirmed deletion; Add card and Homepage link.
- [x] Verify: existing Node suite, integration fixture at 390/834/1440, saving/error/retry/reload, navigation and profile regression. Summarize changed files and hosting limits.

**Review focus:** stale aliases in saved IDs; settings normalization on reload; concurrent A/B saves; offline saves reporting success; long artist names and empty search; direct individual profiles remain reachable.

**Rulings:** Implement in the requested new branch in this checkout. Detailed supplied design and direct execution request settle the design; no extra design approval round. Native JS and existing API remain. Existing hosting metadata is present, but actual HTTP redirect support must be verified before claiming a deployed 301.
