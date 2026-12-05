# Artist Management / Homepage — sections 1–3

Branch: `codex/artist-management-homepage`.

Implemented the requested first phase only. Individual public profile routes, data and presentation remain in place. The existing artist detail data tab is labelled Overview so Manage profile lands on the requested destination; its redesign is deferred.

## Behavior

- `/artists`, `/artists/`, `/artists/index.html`, legacy `__page=artists` and `#artists` resolve to Home. Legacy hashes scroll to the artist section, respecting the existing fixed header offset.
- Internal directory links now point to `/`. Individual profile links remain individual links, open in new tabs, and support future artists through `/artist/{id}`. The project has no sitemap file to update.
- Homepage contains independent A/B order panels with wireframes, live previews, drag/drop, keyboard arrow buttons, save status, rollback and retry. Existing `homeArtistOrder` and `homeScheduleOrder` settings are retained. Removed the normalization that silently reset schedule order.
- Home renders artist cards in A order and artist groups within Today / Up Next in B order. Date selection and the existing chronological event order inside each group are retained.
- Artist Management contains search, non-mutating Latest/name sorting, responsive cards, section counts, Published/Draft, Manage profile, View profile, publication and confirmed deletion actions, Add artist, and the Homepage link. The old public directory copy editor and schedule ordering UI are removed from this screen.
- Publication flags use `siteSettings.artistPublication` in the existing settings JSON; missing flags default to Published. Unpublishing removes a discovery card from Home; direct profiles and schedule records remain available. No columns or artist records are removed by hiding UI/publication. Delete continues to use the existing confirmed deletion lifecycle.
- No migration or new database table is required. Existing Supabase API and save queue are reused. Concurrent publication and ordering mutations are blocked to prevent queued stale snapshots.

## Redirect deployment

`_redirects` declares HTTP 301 rules for the three retired directory paths. `artists/index.html` also provides a JavaScript/meta fallback with Home canonical metadata.

This change has **not been deployed**. HTTP 301 requires a host that processes `_redirects` (or equivalent edge/server rules). GitHub Pages does not apply this file; on GitHub Pages the static/client fallback works, but a true production 301 still needs an edge/proxy rule. Do not describe the static fallback as an HTTP 301. No hosting provider or domain configuration was changed.

## Verification

- Full existing Node regression suite: 232 tests passed, zero failures.
- Browser integration at 390 / 834 / 1440px: responsive grids, no page overflow, search/empty results, non-mutating sort, Overview, individual links, save/error/rollback/retry/reload, public A/B ordering, preserved event order, publication, cancellation of deletion, future artists and legacy hash scroll passed. Desktop drag/drop and keyboard alternatives were exercised.
- Added regression cases were observed failing before their fixes: schedule-order reset, retired routes, async save rollback, scroll ownership, Latest creation order and publication/order overlap.
- Review findings about scroll ownership, Latest and overlapping saves were corrected and re-reviewed. Syntax checks and `git diff --check` passed.
- All browser writes used an isolated local fixture. No production database writes were made. Live Supabase persistence and production HTTP response status were not exercised.

Evidence: `outputs/homepage-management/node-suite.txt`, `browser-results.json`, and viewport screenshots in the same directory. These local QA artifacts are not deployment assets.

## Files changed

| File | Change |
| --- | --- |
| `app.js` | Retire old schedule-management placement, preserve saved order, group Home schedule, fix legacy scroll and use individual card routes / Overview label |
| `public-routes.js` | Retired directory aliases resolve/canonicalize to Home and preserve legacy section scroll intent |
| `artists/index.html` | Home redirect fallback and canonical metadata |
| `_redirects` | Host HTTP 301 rules |
| `admin/artist-management.js` | Scoped directory and Homepage order behavior with shared mutation guard |
| `admin/artist-management.css` | Desktop/tablet/mobile management styles matching the supplied tokens |
| `index.html` | Load management module/CSS, requested fonts and asset versions |
| `admin/index.html` | Same application assets for direct admin entry |
| `series/index.html` | Keep full shared entry synchronized |
| `tests/homepage-management.cjs` | Order, rollback/retry, route and scroll regression cases |
| `tests/homepage-management.browser.mjs` | Responsive and persistence browser integration |
| `tests/prepare-homepage-management-browser.cjs` | Isolated local fixture without production DB connection |
| `tests/public-routes.cjs` | Update retired-directory route expectations |
| `tests/public-route-entries.cjs` | Update static directory entry expectations |
| `tests/entry-assets.cjs` | Include scoped management stylesheet in cascade contract |
| `docs/superpowers/plans/2026-12-05-artist-management-homepage.md` | Scope and execution record |
| `docs/artist-management-homepage-changes.md` | This change summary, file list and hosting limits |

## Deferred

Specification sections 4–5: artist detail redesign, profile visibility, More About parsing/migration, Blog/Diary, social editor and public profile layout changes. No work on these was included.
