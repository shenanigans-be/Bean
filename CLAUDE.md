# Beansprout

A baby tracker, formerly called **Bean** (renamed to Beansprout in Nov 2026; the code
still says `bean` in places — package names, `localStorage` keys, the DB file, the
Docker volume — until the rename todo in the roadmap is done).

Deliberately minimal: "log something, see what's been logged." One exception exists —
a plain-text Insights screen comparing this week to last week per category, no charts
— added because the user asked for that specific thing, not because the door is now
open to analytics in general. Still resist graphs/streaks/dashboards by default, and
**confirm scope with the user before building any new feature** rather than
implementing it unprompted — minimalism here is a deliberate choice, not something to
quietly work around. See [README.md](README.md) for the product pitch and
[docs/TECHNICAL.md](docs/TECHNICAL.md) for the stack writeup.

## Where it's going: hosted product

Beansprout is turning from a self-hosted, no-accounts tracker for two people into a
hosted product with caregiver accounts and native apps.
**[docs/ROADMAP.md](docs/ROADMAP.md) is the source of truth** for the plan,
principles and decisions. Keep it updated as work lands and as new decisions are
made, and check it before proposing designs. The key points:

- **Principles** (check designs against these): no walled garden (exports easy,
  instant, complete), never sell caregiver data in any form, open source (MIT) and easy to
  self-host, green hosting (Leafcloud VPS), inclusive wording (accounts are
  *caregivers*), still minimal.
- **Stack direction**: one Expo (React Native) codebase for iOS, Android and web,
  replacing the Vite frontend; shared zod schemas in `@beansprout/shared` between
  backend and app; Postgres replacing SQLite; separate VPN-only admin console
  on the same DB.
- **Caregivers ↔ children**, many-to-many, every caregiver a full admin of the child.
  Safeguards (soft deletes, removed caregivers keep read-only access to data up to
  their removal, deletion notice periods) are spelled out in the roadmap.
- **Free for everyone for now.** Billing research is parked in the roadmap.
- **No backward compatibility.** Existing data is test data only, and the user's own
  household keeps running the current no-accounts version separately. Don't write
  data migrations or compatibility shims for the old app; change schemas, keys and
  names freely.
- **Entry times are local time, no time zones** — deliberate, keep it that way.
- **English first, more languages coming**: no hardcoded UI strings in new code;
  labels go in per-language JSON files.

- **The current Vite frontend (`apps/frontend/`) may break.** It's being replaced by
  the Expo app, so don't spend time keeping it working or verifying it in the browser
  when the backend changes. It's only a reference for porting screens/behavior.
- **Children**: entries belong to a child. API is `/api/children` (list, create, get,
  rename) and `/api/children/:childId/entries` (entry CRUD, scoped to that child).
  Settings are still global for now.

The sections below describe the app **as it is today** (some of it, like the
no-accounts shared-settings model, is on its way out).

## Shape of the app

- npm workspaces monorepo: root `package.json` + one root `package-lock.json`;
  workspaces live in `packages/*` (shared code) and `apps/*`.
  `apps/frontend/` — Vite + React 19 + TS. `apps/backend/` — Express 5 + Postgres
  via `pg` (plain parameterised SQL, no ORM). Schema changes go in
  `src/migrations.ts` as a new migration (applied on startup). Install with
  `npm install` at the root only; per-app lockfiles are gone.
- **npm lockfile gotcha**: npm 11.5.1 drops esbuild/rolldown platform binaries from
  `package-lock.json` on any `npm install <pkg>` (npm/cli#4828). To add or remove a
  dependency: edit the `package.json`, then `rm -rf node_modules apps/*/node_modules
  package-lock.json && npm install`, and diff the old vs new lockfile versions to
  make sure only the intended packages changed.
- **One type per thing, database to frontend — never converted.** `Child`, `Entry`,
  `Settings` and request bodies are zod schemas in `packages/shared/src`
  (`@beansprout/shared`); TS types come from `z.infer`. Backend queries select with
  `CHILD_COLUMNS` / `ENTRY_COLUMNS` (`apps/backend/src/db.ts`), which alias snake_case
  columns so rows come back as exactly those types, and timestamps come back as ISO
  strings (type parser in `createDb`). No `toX(row)` mapping functions; don't
  reintroduce them. Request bodies are validated with the shared schemas
  (`sendValidationError` on failure). Entry `data` is typed per category
  (`ENTRY_DATA`); `Entry` is a discriminated union on `type`.
- **Changing a stored type** = new migration + shared schema change + (if a column
  is added) the column list. `apps/backend/src/schema.test.ts` compares the migrated
  database with the shared schemas (fields, types, nullability, unmapped columns) and
  fails if they drift. Backend-only columns go in its `internalColumns`.
- Workspace packages resolve via a `"source"` export condition to their TS sources in
  dev (`tsx --conditions=source`), tests (vitest `resolve.conditions`) and typecheck
  (`customConditions`), and to `dist/` in production builds. So no build step is
  needed during development; `npm run build` builds `packages/*` first.
- Docker builds use the repo root as build context (see `docker-compose.yml`) so
  they can use the root lockfile; ignores are in the root `.dockerignore`.
- **Everything server-side is shared by everyone using the app** — there's one global
  settings row, no per-caregiver accounts. `enabledCategories` and `defaults` in Settings
  affect every device. Only `localStorage` is per-device: `bean.whoami`, `bean.theme`,
  `bean.onboarded`, `bean.lastFetchedAt`. When touching Settings UI, keep being explicit
  in the copy about which is which (see `SettingsPanel.tsx` hint text) — this confused
  the user before.
- Category system is a registry, not a switch statement: `ENTRY_TYPES` in `types.ts`,
  display metadata in `entryMeta.ts` (`ENTRY_META`, `categoryVars()`), CSS colors as
  `--{type}-bg/-bg-strong/-accent/-fill/-on-accent` custom properties in `index.css`,
  mapped to generic `--cat-*` vars via `categoryVars()` so components style any category
  with one rule. Adding a category = add to `ENTRY_TYPES`, `ENTRY_META`, the CSS block,
  and the per-type branch in `EntryForm.tsx` / `SettingsPanel.tsx`.
- `occurredAt` is stored and transmitted as the literal string `"dd/mm/yyyy - HH:MM"`,
  not ISO — see `OCCURRED_AT_RE` in both `apps/frontend/src/utils/datetime.ts` and
  `apps/backend/src/types.ts` (duplicated, not shared). Sorting uses a derived
  `"yyyy-mm-dd HH:MM"` key, not `Date` parsing.
- **iOS input gotcha, do not reintroduce**: the date/time field must never get
  `inputMode="numeric"` — it kills the ability to type `/` and `:` on iOS. It's a plain
  text input with auto-formatting (`formatDateTimeInput` in `datetime.ts`) that inserts
  separators as you type digits.

## Dev workflow

- Postgres for dev and tests runs in Docker: `docker compose up -d postgres` (from the
  repo root, published on `127.0.0.1:5432`). `npm run dev:backend` defaults
  `DATABASE_URL` to it.
- `.agents/launch.json` only starts the frontend (`npm run dev -w frontend -- --host`,
  port 5173, proxies `/api` → `:3001`). The backend is not auto-started — run
  `npm install && npm run dev:backend` at the repo root yourself first, or the proxy
  404s.
- **Work in the main checkout** (`/Users/sam/Sites/bean`), not Delta worktrees. Create
  branches and commit directly there — Delta worktrees are for viewing only, not for
  git operations.
  - **At the start of a thread, run `pwd` and check.** It must be
    `/Users/sam/Sites/bean`. If it's under `.delta/worktrees/` (or anywhere
    else), this thread was born in an isolated Delta worktree: **stop and tell
    the user**. Do not try to repair it by merging worktrees, pushing side
    branches, or re-applying the same edits in both checkouts. The user
    switches the thread to the local checkout (Project Settings in the status
    bar, ⌘⌥O — only before the thread's first message) or restores the setting
    below, then restarts the thread.
  - **If threads keep arriving in isolated worktrees**, the checkout setting
    was reset. It's a Delta client setting, not part of this repo, so it can be
    lost on a new machine or client reinstall. Restore it: [New Thread
    Checkout](delta://settings/general/general.new-thread-checkout) (Settings →
    General → Project Checkouts) → for this project, select the **existing
    local checkout** (this folder). Background and history:
    [docs/TECHNICAL.md](docs/TECHNICAL.md#agent-checkouts), "Agent checkouts".
- Before calling a change done: run `npm run typecheck`, `npm run lint` and
  `npm test` (all from the root) clean. For UI changes in the *new* app, also
  exercise them in the Browser pane preview in light and dark mode — this user
  actually looks at screenshots/behavior, not just diffs. (Not needed for the old
  Vite frontend, see above.)
- **Keep everything unit tested.** The user wants all code covered by unit tests: new
  and changed code ships with tests, and existing code gets covered over time.
  Vitest, one run for all workspaces from the root (`vitest.config.ts`, one project
  per workspace): `npm test`, `npm run test:watch`, `npm run test:coverage`. Tests sit
  next to the code as `*.test.ts`. The future Expo app uses Jest (jest-expo) for
  its components only — keep logic in shared packages so it's tested with Vitest.
- Every backend route has supertest tests (`src/routes/*.test.ts`) against a real
  Postgres: `createTestDb()` (`src/testing/db.ts`) gives each test its own freshly
  migrated schema. Tests need `docker compose up -d postgres`. New or changed routes
  get tests the same way:
  happy path, every validation branch, 404s, and that failed requests change nothing.
- Backend has two tsconfigs: `tsconfig.json` typechecks everything incl. tests
  (`npm run typecheck`), `tsconfig.build.json` emits `dist/` without test files.

## Working style this user has confirmed (not just my defaults)

- **Commits happen proactively once a change is built and verified**, without waiting
  for an explicit "commit" each time — established over many turns across the prior
  session where features were shipped and committed turn after turn with no request to
  commit and no pushback. Still use judgment (batch related work into one commit, don't
  commit half-finished things), but don't ask permission first in this repo.
  Reconfirmed by the user on 2026-11-30: this repo is an explicit exception to the
  "never commit" rule in their global instructions. Still never push.
- Avoid dropdowns/native pickers/fiddly widgets for input — plain text fields with
  light-touch JS formatting are preferred (see the date field saga above).
- Keep feature scope tight; if a refactor rides along with a feature (e.g. the
  `--cat-*` CSS indirection), call that out explicitly as "cleanup in service of this
  feature" rather than silently expanding scope.
- README is written for non-technical caregivers: lead with what/why + screenshots, keep
  install steps, push stack/architecture detail into `docs/TECHNICAL.md`.

## Icon / branding

- Brand green: `#6EA14D`. App icon artwork is Noun Project "beans" by Trend Icons
  (CC BY 3.0) — attribution lives in `README.md` under Credits; don't drop it if the
  icon changes again.
- `apps/frontend/public/icon.svg` = white circle background + bean (app/PWA icon, used for
  `icon-192.png`, `icon-512.png`). `apps/frontend/public/favicon.svg` = bean only, no
  background, tightly cropped (browser tab favicon, `favicon-64.png` fallback).
  Regenerate PNGs with ImageMagick: `magick -background none icon.svg -depth 8 -resize
  <N>x<N> icon-<N>.png` (no `rsvg-convert` installed, but `magick`'s built-in MSVG
  renderer handles these files fine — verify visually via the `Read` tool on the PNG,
  ImageMagick has no visual feedback of its own).
- Maskable-icon safe zone: keep the meaningful mark within ~76-80% of canvas diameter
  centered, even though the background circle can go closer to the edge.
- **`icon-180.png` (apple-touch-icon) must be fully opaque, no alpha channel at all.**
  If it has any transparency, iOS fills the transparent areas with black instead of
  leaving them alone — this actually happened (white circle on transparent bg → black
  box around it on the real device). Generate it separately from the other sizes with
  the transparency stripped: `magick -background white icon.svg -flatten -alpha remove
  -alpha off -depth 8 -resize 180x180 icon-180.png`. `icon-192.png`/`icon-512.png` (used
  via the web manifest, not this tag) can keep transparency — Android's install flow
  handles it correctly.
- **Third-party browsers on iOS (Firefox, Chrome, etc.) cannot create a proper Home
  Screen icon at all** — this is an Apple platform restriction, not fixable via any
  manifest/meta-tag config. Only Safari gets the system API to read
  `apple-touch-icon`/the web manifest when adding to Home Screen; other iOS browsers'
  "Add to Home Screen" just generates their own generic monogram tile (e.g. Firefox
  shows a plain "B"), ignoring the page's icons entirely. Don't spend time debugging
  this for a specific non-Safari iOS browser — confirm which platform/browser first, and
  if it's iOS + non-Safari, the only fix is "use Safari instead" or "use the actual
  browser's proper PWA-install flow if it has one" (Firefox for Android does support
  the manifest properly, unlike Firefox for iOS).

## Recent additions (this session, for context)

- Manual refresh button (`Log.tsx` toolbar, left side) + auto-refresh on app-resume
  after 5 min staleness (`utils/refresh.ts`, `visibilitychange` listener in `App.tsx`) +
  a shared "Loading…"/"Updating…" indicator in the header for all three loading states.
- Onboarding shows only the name field (no category picker) when entries already exist
  server-side — treated as a signal the app was already set up on another device
  (`App.tsx` passes `alreadyInUse={entries.length > 0}` to `Onboarding`).
