# Technical overview

This describes Beansprout as it is today. The planned stack (Expo, Postgres, caregiver
accounts) is in [ROADMAP.md](ROADMAP.md).

## Architecture

For the hosted product with mobile apps, the backend follows a **layered architecture**
with clear separation of concerns. See [ARCHITECTURE.md](ARCHITECTURE.md) for the full
design.

## Stack

The repo is an npm workspaces monorepo: one root `package.json` and `package-lock.json`,
with the apps in `apps/` (`apps/frontend`, `apps/backend`).

**Frontend** (`apps/frontend/`) — React + TypeScript, built with Vite. Installable PWA via
`vite-plugin-pwa`. Plain CSS (no framework) driven by CSS custom properties for
theming — see `src/index.css`. Icons from
[`@tabler/icons-react`](https://tabler.io/icons). Font is
[Nunito Sans](https://fonts.google.com/specimen/Nunito+Sans), self-hosted via
`@fontsource-variable/nunito-sans` so the PWA works offline without a Google Fonts
dependency.

**Backend** (`apps/backend/`) — Express + TypeScript, with Postgres (via
[`pg`](https://node-postgres.com)) for storage. No ORM; queries are plain
parameterised SQL in `src/routes/`. See [Data model](#data-model) below.

Schema changes are migrations in `src/migrations.ts`: an ordered list of
`{ name, sql }`, applied by `migrate(db)` on every backend start. Each runs in its own
transaction and is recorded in `schema_migrations`, so it only ever runs once. Add a
new migration for every change instead of editing one that has already run somewhere
that matters.

**Deployment** — Docker Compose with two services, both built with the repo root as
build context so they can install from the root lockfile. `frontend` is a multi-stage build
that compiles the Vite app and serves it from a Caddy container, which also reverse
proxies `/api/*` to the `backend` container over the internal compose network — so
only `frontend` needs a public domain. A third service, `postgres`, keeps its data in
the `postgres-data` volume so it survives redeploys. Its port is published on
`127.0.0.1` only (for local development and tests), never beyond the machine; set
`POSTGRES_PORT` to move it and `POSTGRES_PASSWORD` to change the default password.

## Shared types

`packages/shared` (`@beansprout/shared`) holds zod schemas for everything that crosses
the API: `Child`, `Entry`, `Settings` and the request bodies (`ChildInput`, `NewEntry`,
`entryUpdate(type)`). TypeScript types are inferred from them, so there's one
definition of each thing. `Entry` is a discriminated union on `type`, and each
category's `data` has its own exact shape (`ENTRY_DATA`).

A child or an entry has the same type all the way from the database to the frontend
and is never converted. Backend queries select through `CHILD_COLUMNS` /
`ENTRY_COLUMNS` (`apps/backend/src/db.ts`), which alias the snake_case columns to the
camelCase field names, and the connection pool returns timestamps as ISO strings, so
a query result already *is* a `Child` or `Entry`. Incoming request bodies are parsed
with the shared schemas; invalid ones get a 400 with a list of issues.

`apps/backend/src/schema.test.ts` keeps the database and the types honest: it runs the
migrations and checks every mapped table against its schema (field names, Postgres
type vs zod type, nullability) and fails on any table column that's neither exposed
nor listed as internal.

Workspace packages are resolved through a `"source"` export condition: during
development, tests and typechecking that points at their TypeScript sources, so
nothing needs building first; production builds use the compiled `dist/`.

## Data model

Postgres tables (see `src/migrations.ts`):

- **`children`** — one row per child: just a `name` (one name per child) and
  `created_at`.
- **`entries`** — one row per logged event, belonging to a child (`child_id`).
  The API only exposes entries under their child:
  `/api/children/:childId/entries`. `type` is the category (`diaper`,
  `bottle`, etc.), `occurred_at` is the caregiver-entered `dd/mm/yyyy - HH:MM` string,
  `occurred_at_sort` is a derived `yyyy-mm-dd HH:MM` string used only for chronological
  sorting (the display string doesn't sort correctly on its own since the day comes
  first), and `data` is a JSONB object with whatever fields that category needs.
- **`settings`** — a single row (for now; settings become per child) holding one
  JSONB blob: `{ defaults, enabledCategories
}`. `defaults` holds the shared per-field pre-fill values shown in Settings;
  `enabledCategories` is a `{ [type]: boolean }` map (missing/`true` = shown,
  `false` = hidden). The backend treats this blob as opaque — it doesn't validate or
  migrate its shape, so the frontend owns the contract.

### Entry times are local time, on purpose

`occurred_at` has no time zone. "14:30" means 14:30 wherever the caregiver was when
it happened, and it's shown as 14:30 to everyone. This is deliberate: the app records
when a diaper was changed or a feed happened in the family's day, not a precise moment
to coordinate across continents. The one known trade-off is that after travelling
across time zones, entries around the trip can look out of order. Keep it this way
when the backend moves to Postgres.

Adding a new category means: add it to `ENTRY_TYPES` in both
`apps/backend/src/types.ts` and `apps/frontend/src/types.ts`, add its data interface and default
color tokens, add an icon entry in `apps/frontend/src/entryMeta.ts`, and add its field
inputs to `EntryForm.tsx` and `SettingsPanel.tsx`.

## Category colors

Each category has a set of CSS custom properties (`--<type>-bg`,
`--<type>-bg-strong`, `--<type>-accent`, `--<type>-fill`, `--<type>-on-accent`)
defined for both light and dark mode in `index.css`. Rather than writing separate CSS
rules per category, components set generic `--cat-*` properties via inline style
(see `categoryVars()` in `entryMeta.ts`), pointing them at that category's actual
tokens — so e.g. `.log-entry { background: var(--cat-bg); }` works for every
category without a rule per type.

`--fill` exists separately from `--accent` because the bright `--accent` color
doesn't have enough contrast for white button text in light mode — `--fill` is a
darker shade of the same color used specifically for solid buttons, while `--accent`
stays reserved for borders and decorative accents where there's no text sitting on
top of it.

## Theming

Theme (light/dark/auto) is stored in `localStorage` and applied as a `data-theme`
attribute on `<html>`. An inline script in `index.html` sets it before React mounts,
to avoid a flash of the wrong theme on load. `auto` follows `prefers-color-scheme`;
an explicit choice overrides it regardless of system setting.

## Local-only vs shared state

Two different persistence scopes are in play:

- **Local** (`localStorage`, per device): who's currently using the app
  (`utils/whoami.ts`), theme preference (`utils/theme.ts`), and whether onboarding has
  been completed (`utils/onboarding.ts`).
- **Shared** (backend, via `/api/settings`): default field values and which
  categories are enabled — both partners see the same categories and defaults.

The "who am I" value gets stamped onto each entry as a hidden `createdBy` field but
isn't surfaced in the UI anywhere yet.

## Testing

Unit tests use [Vitest](https://vitest.dev), configured once at the repo root
(`vitest.config.ts`) with each workspace as its own test project, so one
`npm test` runs everything. Tests live next to the code they cover as `*.test.ts`.
`npm run test:coverage` adds a V8 coverage report.

Backend routes are tested end to end over HTTP with
[supertest](https://github.com/ladjs/supertest), against a real Postgres. The backend
is split into `createDb(url)` (`src/db.ts`, a connection pool), `migrate(db)`
(`src/migrations.ts`), `createApp(db)` (`src/app.ts`, builds the Express app without
listening) and `src/index.ts` (connects, migrates, listens).

Tests need Postgres running: `docker compose up -d postgres` (or point
`TEST_DATABASE_URL` elsewhere). Each test calls `createTestDb()`
(`src/testing/db.ts`), which creates a uniquely named schema, runs the migrations in
it and drops it afterwards. So every test starts from an empty, fully migrated
database, tests run in parallel without seeing each other, and the dev data in the
`public` schema is never touched.

The backend's `tsconfig.json` includes the test files so `npm run typecheck` checks
them; `tsconfig.build.json` excludes them (and `src/testing/`) so they don't end up
in `dist/`.

When the Expo app arrives, its components get tested with Jest (`jest-expo`), Expo's
supported runner. Logic should live in shared packages so it stays covered by Vitest.

## Agent checkouts

Agent threads (Delta, Claude Code) do all work in the main checkout
(`/Users/sam/Sites/bean`), on feature branches — never in the isolated Delta
worktrees under `.delta/worktrees/`. By default, Delta gives every new thread
its own isolated worktree; for this project that default was changed to the
**existing local checkout** in the Delta client setting *New Thread Checkout*
(Settings → General → Project Checkouts →
[New Thread Checkout](delta://settings/general/general.new-thread-checkout)),
so new threads should always start in this folder.

**Why the rule exists.** Two checkouts doing the same work is the failure
mode: an agent that finishes in its private worktree reports "done" while the
main checkout — where the user looks and what `origin/main` tracks — never saw
the change; and worktree-to-worktree merges copy *file state*, not git history,
so a merge can "complete cleanly" while landing the state of however old a
fork the worktree was born on. Repairs layered on top (side branches, double
commits, re-applied edits) only deepen the divergence.

**The setting is not in the repo.** It lives in the Delta client, so it can
silently reset (new machine, client reinstall). `CLAUDE.md` therefore requires
every thread to `pwd` at start and **stop and report** if it finds itself in a
worktree, rather than improvising a merge. If that happens: restore the
setting above, switch the thread to the local checkout before its first
message (Project Settings in the status bar, ⌘⌥O), and start again. Work
already done in a stray worktree is recoverable from that thread's worktree
and commits.
