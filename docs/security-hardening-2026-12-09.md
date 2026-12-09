# Security hardening — 9 December 2026

## Scope and compatibility

The database now authorizes content changes by approved Auth user UUID, rather than treating every signed-in account as an administrator. The three accounts explicitly approved by the owner were checked for confirmed email, non-anonymous status and absence of a current ban before the migration. Their addresses are not included in this repository.

The standalone `security-fix-2026-12-09.sql` was applied to the existing project in one transaction. It covers ten main content tables, eight Series tables, two Diary tables, the `media` and `artist-diary` buckets, and private migration bookkeeping. Existing public read/publication rules and Diary filename restrictions remain. It does not change website content, donation/payment details, project schema, RPC payloads or the analytics reader allowlist.

First installation requires a session setting containing the owner-approved email list. An invalid/missing usable administrator aborts the transaction. Do not run the full baseline schema against production as a security deployment: its historical seed statements have separate effects. The baseline was updated so that a later intentional rerun retains the new authorization, including existing Series/Diary tables.

The frontend checks `is_admin()` before enabling admin state on all three existing sign-in paths, clears state and signs out on denial/errors, and ignores stale authorization responses. The wrapper exports the RPC. Queue keys from Google Sheets are escaped attribute data bound to DOM listeners, preserving literal quotes, Unicode and percent characters. Three retained event renderers and login error text now escape text before HTML insertion.

All three active HTML entries and both legacy deployment entries pin the currently served Supabase SDK to 2.120.0 with SHA-384 integrity. They version the app/wrapper together and add compatible referrer/base/object/form protections. These meta policies are limited browser hardening; they are not a full restrictive script CSP or HTTP response headers.

The production frontend release is based on `de8d6e0` and contains security changes only. The pending Projects redesign and its two approved behavior exceptions remain in the development checkout and are not silently included in this release.

## Verification

- Full production-release Node suite: 270 tests passed. Development checkout with the pending Projects work: 275 tests passed.
- Local PGlite PostgreSQL integration: 58 grouped checks passed with synthetic users/data. These cover denied INSERT/UPDATE/DELETE across all 20 content tables, anon public reads, approved admins, anonymous-claim denial, private metadata, Series/homepage RPCs, media operations, Diary upload/public image read/path validation/delete, repeat migration/baseline installation, and invalid-bootstrap rollback.
- Queue browser regression passed with ordinary, quote-bearing, percent-bearing and Unicode keys. No production browser or database was used for attack payload tests.
- Independent read-only review covered authorization, policy predicates, bootstrap, retained event sinks, queue handling and the legacy copies. Its confirmed issues were corrected and retested.
- Live checks after the migration: all three approved UUIDs return true; a synthetic other UUID and anonymous claim return false. Existing public content remains readable. Public access to `admin_users` and `award_data_migrations` is denied.
- Row counts and deterministic content digests of all 21 existing public tables match before/after. No production content write was used to test permissions.
- Public signup is disabled; leaked-password protection is enabled. Existing users can still sign in. Public website `/`, `/series/`, `/admin/` and public data endpoints responded successfully after the database change.

Local tests prove behavior under the tested conditions; they are not a guarantee of zero future failures. Actual password sign-in for each account was not performed by the agent, and local Storage policy tests do not reproduce the complete hosted Storage service.

## Advisor results and remaining account/hosting work

The previous public-table and leaked-password warnings are gone. Six informational RLS-without-policy entries are intentional private tables with application grants revoked. `is_admin()` produces one SECURITY DEFINER warning: authenticated execution is intentional because RLS and the login screen need its boolean result. Its search path is empty, it accepts no arguments, reads only UUID membership, and exposes no administrator list. Changing it to INVOKER would break access to the private allowlist.

MFA is not forced: each owner must enroll their own factor, and the application needs a tested challenge flow before requiring `aal2`. Requiring it now would block existing login. No account password, MFA seed or recovery code was collected or changed.

GitHub Pages does not apply a generic `_headers` file. HSTS, frame restrictions, nosniff and Permissions-Policy require supported hosting/edge configuration; moving DNS/hosting was not part of this change. Hidden settings keep their current display-only meaning rather than becoming a new confidential-data contract. No evidence here establishes whether past unauthorized edits occurred; payment/account data should be reconciled against the owner's trusted records if incident investigation is required.

## Rollout and recovery

1. Apply the verified authorization migration before publishing the RPC-dependent frontend. This database step is complete.
2. Publish the matching app, wrapper and HTML entries together from the security-only release, then confirm served bytes and public/admin page loading.
3. Keep database-owner SQL Editor access. To restore an approved user's access, verify that user's Auth UUID and insert it into `public.admin_users` as owner. Never restore unrestricted authenticated writes as a login workaround.
4. A frontend regression can be recovered by reverting only this frontend release. Keep the database authorization and private-table protections active. The previous frontend still uses the same supported APIs, and approved accounts retain their RLS permissions.
5. Pre-change policy/grant metadata and before/after content digests are stored locally under the isolated checkout's ignored `tmp/`, not in the public repository. They contain metadata, not a full content backup.
