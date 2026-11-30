# Roadmap: Beansprout as a hosted product

Running list of the major work to turn Beansprout from a self-hosted two-person tracker into a
hosted product with accounts and native apps. Major items are the `##` sections.
Smaller todos get added under each one as we dig into it.

Status: `[ ]` todo · `[~]` in progress · `[x]` done

---

## Principles

These are product commitments, not nice-to-haves. Design decisions get checked
against them.

- **No walled garden.** Exports are easy, instant and complete. Leaving Beansprout (to
  self-host, to another app, or to nothing) is always a first-class path.
- **User data is never sold, rented or shared for profit, in any form.** No ads, no
  third-party trackers. The privacy policy and ToS say this in terms that can't be
  quietly loosened (see §7).
- **Open source and easy to self-host.** The hosted version is a convenience, not a
  lock-in.
- **Sustainable hosting.** Green hosting via Leafcloud.
- **Inclusive language.** Accounts are *caregivers*, not "parents" or "users".
- **Everything unit tested.** New and changed code ships with tests.
- **Still minimal.** Going hosted doesn't change the "log something, see what's been
  logged" scope of the app itself.

## Decided

- **Name: Beansprout** (formerly Bean). Docs are renamed; the code isn't yet, see §10.
- **Pricing: free for everyone for now.** Revisit later. Billing research is kept in
  §2 for when that happens.
- **One Expo (React Native) codebase for iOS, Android and web.** The current Vite UI
  gets replaced, not maintained alongside. See §4.
- **Shared API types** between backend, web and native apps to avoid integration
  errors. See §4.
- **Caregiver model:** every caregiver with access to a child is a full admin of that
  child (invite, remove, edit, delete). See §3.
- **Stays open source and self-hostable, MIT license.**
- **Hosting: Leafcloud VPS**, so the stack is ours to choose.
- **Languages: English at launch, built for more.** No hardcoded UI strings; all
  labels live in per-language JSON files. See §4.
- **Invites are per child.** The invite screen lists all your children as checkboxes,
  all checked by default. See §3.
- **Entry times are local time**, no time zones. We're tracking when diapers
  happened, not coordinating across continents. Document this choice. See §3.
- **Business entity exists**, so app store accounts, ToS and privacy policy can be in
  its name.

- **Database: Postgres**, replacing SQLite. See §9.
- **No backward compatibility.** The only existing install holds test data, and the
  user's own household keeps running the current no-accounts version separately.
  The new product starts clean: no data migrations, no compatibility shims, rename
  and restructure freely.

## Open decisions

- [ ] **Shared API contract library**: the user would rather "just have types" than
      zod. io-ts (suggested) does the same job as zod (runtime codecs, types derived
      from them) but has had no release since Dec 2024. Options: zod, valibot,
      Effect Schema (io-ts's spiritual successor), or plain shared TS types with
      hand-written validation in the backend (types only, nothing checks requests
      at runtime against them).

## 1. Accounts and authentication

- [ ] Caregiver accounts: email magic-link login (no passwords)
- [ ] Passkeys as an optional second way to sign in
- [ ] Transactional email provider, EU-based and privacy-respecting (deliverability
      matters: magic links are the only way in)
- [ ] Self-hosters need a way to send magic links too (SMTP config, or a simpler
      fallback for single-household installs)
- [ ] Sessions across web + native apps (token handling, sign-out everywhere)
- [ ] Rate limiting / abuse protection on magic-link requests
- [ ] Account deletion (required by Apple for apps with account creation)

## 2. Billing (deferred: free for now)

Not building this now. Research notes kept for when pricing comes back up.

- Apple 3.1.1: paid features in an app must use in-app purchase by default.
  "Login only, no IAP" relies on an exception, and Beansprout isn't clearly covered by one:
  3.1.3(a) is for reader apps (not us), 3.1.3(b) requires the subscription to also be
  sold as IAP, and 3.1.3(f) is for a free stand-alone companion to a paid web tool,
  but reviewers reportedly read its examples (VoIP, email, cloud storage, hosting) as
  a closed list. Ask App Review before building (they offer guidance calls).
- Links/buttons to web checkout: US storefront allowed, currently commission-free
  while Apple's proposed fee of up to 15% is in court (as of Nov 2026). EU: allowed
  via the External Purchase entitlement, with Apple fees. Elsewhere: no CTAs.
- Pricing the in-app purchase higher than web (to cover Apple's 15%) is normal and
  fine. A deliberately absurd in-app price to push people to the web is not: Apple
  rejects "irrationally high prices" / "rip-offs" and can treat it as gaming review,
  which risks the developer account, not just one app version.
- One-time "lifetime" purchase: same Apple rule. If it unlocks anything in the iOS
  app, Apple expects IAP. Clean variants: (a) also sell it as a non-consumable IAP,
  or (b) perks that only exist on the web.
- Google Play: web-only is explicitly allowed ("consumption-only" apps), as long as
  nothing can be bought in the app and it doesn't point to outside payment. In-app
  links to web checkout need an opt-in program with Google fees (reportedly ~10% for
  subscriptions, unverified).
- Mollie isn't a merchant of record: EU VAT (OSS registration, per-country rates,
  invoices) would be on us. Alternative: a merchant-of-record provider.

## 3. Caregivers, children and access

The current app is "one baby, two people, one global settings row". This becomes
multi-tenant: caregivers ↔ children, many-to-many.

- [x] Children: `children` table, entries belong to a child, API under
      `/api/children/:childId/entries`
- [ ] Caregivers and caregiver ↔ child access; entries record which caregiver
      logged them (today `createdBy` is a free-text name)
- [ ] Deleting a child (via the notice-period flow in §7)
- [ ] Multiple children per caregiver, child switcher in the UI
- [ ] Invite another caregiver by email. Access is per child; the invite screen shows
      all of the inviter's children as checkboxes, all checked by default
- [ ] Every caregiver is a full admin of the child: invite, remove others, edit,
      delete
- [ ] **Settings are per child**, and every caregiver of that child can edit them
      (enabled categories, defaults). Replaces today's single global settings row.
      Per-caregiver / per-device settings (theme etc.) stay separate.
- [ ] Entry times stay local time with no time zone (as `occurredAt` is today):
      "14:30" means 14:30 wherever the caregiver was. Document this in
      `docs/TECHNICAL.md` and the user docs, including the known trade-off (travel
      across time zones can make entries look out of order).

### Safeguards, since everyone is a full admin

- [ ] **Removed caregivers keep the data up to their removal.** They're notified, and
      keep read-only access to (and export of) everything up to the moment of
      removal. Nothing logged after that is visible to them. This access expires
      after 6 months.
- [ ] **Request access again.** A removed caregiver can ask to be let back in; the
      remaining caregivers get the request and can accept or ignore it.
- [ ] **Soft deletes everywhere.** Deleted entries (and children) go to a recovery
      state first and can be restored. Purged for good after 6 months.
- [ ] **Burst-delete alert.** Many deletions in a short window (e.g. 10 within a few
      minutes) notify the other caregivers, with a way to restore them.
- [ ] **Last caregiver.** What happens when the last caregiver leaves or deletes
      their account: delete the child's data, with a final export? (See §7.)
- [ ] **Support path for disputes.** Clear policy for what support will and won't do.
      We shouldn't be deciding custody disputes; "any former caregiver can always get
      a copy of the data up to their removal" avoids most of that.
- [ ] Removal must also work the other way (e.g. removing an abusive ex): the removed
      person gets nothing logged after their removal, and can't see who removed them
      if that matters.

## 4. Apps: one Expo codebase (iOS, Android, web)

- [x] Monorepo with npm workspaces: `apps/backend`, `apps/frontend` (until the Expo
      app replaces it), root lockfile, Docker builds from the repo root
- [ ] Add `apps/app` (Expo) and `packages/*` workspaces as they're created
- [ ] Port the current Vite UI to Expo (screens, category registry, theming incl.
      dark mode, the date/time text input), then remove `apps/frontend/`. Until
      then the Vite UI may break: it's not kept working as the backend changes.
- [ ] Web build served by the backend or a static host, replacing the current Caddy
      setup; keep self-hosting simple (one `docker compose up`)
- [ ] Translations: every UI string in per-language JSON files (start with `en`),
      including category labels from `ENTRY_META`, plurals and the Insights copy.
      Server-generated text (emails, notifications) uses the same approach. Keep the
      stored date format fixed; only the displayed format may vary per language.
- [ ] Shared API contract package used by backend and clients. Prefer runtime schemas
      (e.g. zod) over bare TS types: types *and* request validation from one source,
      so the backend can't accept what the app types don't describe. Also replaces
      the duplicated `OCCURRED_AT_RE` in frontend and backend.
- [ ] Shared logic package (datetime formatting, stats, entry summaries) used by web
      and native
- [ ] Offline logging + sync (logging at 3am with bad signal must not fail)
- [ ] Live updates between caregivers (polling today; push/websocket later?)
- [ ] App Store / Play Store listings, review, privacy labels, screenshots
- [ ] Release pipeline (EAS / CI builds)

## 5. Data portability

- [ ] One-tap export, generated instantly, of everything: all children the caregiver
      has access to, all entries, settings, who logged what
- [ ] Open, documented formats: JSON (complete, re-importable) + CSV (spreadsheet
      friendly)
- [ ] Import the same format, so hosted ↔ self-hosted moves both ways
- [ ] Export available in the app, on the web, and to removed caregivers (§3)
- [ ] Maybe: import from other baby trackers, if their exports are usable

## 6. Admin console (separate app, VPN-only)

- [ ] Separate app on the same DB, not exposed publicly
- [ ] Caregiver/child lookup, access history (for support disputes, §3)
- [ ] Audit log of admin actions
- [ ] VPN setup (WireGuard / Tailscale) and network rules so it truly isn't reachable
      otherwise

## 7. Legal and privacy

Baby feeding, sleep and medication logs are arguably health data under GDPR, which
raises the bar.

- [ ] Terms of service (incl. "not medical advice" disclaimer)
- [ ] Privacy policy (separate from ToS; required by both app stores)
- [ ] **No-selling commitment that holds**: no selling, renting, or sharing data for
      profit; no ads, no third-party trackers. To make it hard to undo: changes never
      apply to data already collected, long notice period with export before any
      change, and the commitment explicitly survives a sale or transfer of the
      service. Have a lawyer review this part.
- [ ] GDPR basics: legal basis, retention, list of sub-processors (hosting, email,
      error tracking), EU hosting
- [ ] **GDPR built into the product, not handled by email to support:**
  - Export: self-service and instant (§5).
  - **Caregiver account deletion is fully automated.** Entries they logged for a
    child others still care for stay (they're the child's history), but their name
    is replaced with "former caregiver".
  - **Deleting a child's data: any caregiver can request it, nobody can block it.**
    Every other caregiver gets a notification with X days' notice to download their
    data. After that, the child's data is deleted for good. Export + import (§5)
    means anyone who wants to continue can start over with their copy.
  - Notice period: 14 days (GDPR expects erasure within about a month).
  - Removed caregivers still in their 6-month window get the notice too, since their
    read-only copy disappears as well.
  - The requester can cancel during the notice period.
  - An erasure request is a hard delete after the notice period, not the 6-month
    soft delete (that one is for everyday deletions).
  - Backups: document how long deleted data can linger in backups, and keep that
    short.
- [ ] No cookie banner needed if we only use strictly necessary cookies. Keep it that
      way.

## 8. Public website + docs

- [ ] Marketing site: what/why, screenshots, and the principles above front and
      center
- [ ] Docs / help pages (getting started, inviting a caregiver, exporting, FAQ)
- [ ] Self-hosting guide
- [ ] Support contact / feedback channel, incl. the removed-caregiver path (§3)

## 9. Infrastructure and operations

- [ ] Hosting on a Leafcloud VPS: provisioning, OS updates, firewall, TLS
- [x] Move from SQLite to Postgres: `pg` with plain SQL, migrations in
      `src/migrations.ts` applied on startup, Postgres service in
      `docker-compose.yml` so self-hosting stays one `docker compose up`
- [ ] Proper secrets for production (the compose default password is only fine
      because Postgres isn't reachable from outside the machine)
- [ ] Separate Postgres roles: app vs admin console (§6), each with only the
      permissions it needs
- [ ] Backups via `pg_dump` (or WAL archiving) to storage off the VPS
- [ ] Staging + production environments
- [ ] CI/CD (typecheck, lint, build, deploy)
- [ ] Automated backups + tested restore
- [ ] Error tracking and uptime monitoring (self-hosted or EU, in line with §7)
- [ ] Product analytics: none, or self-hosted and privacy-friendly
- [x] Unit test setup: Vitest across all workspaces, run from the root
- [ ] Jest (jest-expo) for the Expo app's components once the app exists; logic
      lives in shared packages and is tested with Vitest
- [ ] Run tests, typecheck and lint in CI (needs a Postgres service for the tests)
- [x] Backend routes covered by supertest tests against real Postgres (one
      migrated schema per test)
- [ ] Validation gaps found while testing routes (tests currently cover the intended
      behavior only): `PUT /api/settings` without a JSON body returns 200 and wipes
      the shared settings to `{}`; `PUT /api/settings` accepts a JSON array; entry
      `data` accepts an array on POST and PUT
- [ ] Everything unit tested, existing code included. Highest priority: auth and data
      access rules (a caregiver must never see a child they don't have access to)

## 10. Rename Bean → Beansprout in code

Docs and markdown are done. Most of the code gets rewritten anyway (Expo app,
Postgres), so rename as part of that work rather than as a separate pass.

- [ ] Page title, PWA manifest name, app display names, onboarding/UI copy
- [ ] Package names (`apps/backend/package.json`, the new app and shared packages)
- [ ] `localStorage` keys `bean.*` (just rename, no migration)
- [ ] Repo name/folder, domain, app store bundle IDs (bundle IDs can't change after
      publishing, so get them right the first time)
- [ ] Maybe: an icon that's a sprout rather than beans (keep the Credits section
      in README accurate if it changes)

## 11. New onboarding flow

Running list of what the new (much more substantial) onboarding needs. Today's
onboarding only asks for a name and which categories to track.

- [ ] Sign up / sign in as a caregiver (magic link, §1)
- [ ] Caregiver's own name
- [ ] Create a child (just a name, see §12), or accept an invite to an existing child
- [ ] Choose which categories to track
- [ ] Optionally invite other caregivers (per child, all children pre-checked, §3)

## 12. UI notes (for the Expo app)

Running list of UI ideas to pick up when building the Expo app. Not for the current
Vite UI.

- [ ] Header shows the current child's name where it now says "Bean", with a small
      arrow next to it to switch child or add a new one
- [ ] One name per child (no separate full name / nickname)
