---
name: merge
description: >-
  Merges changes into the main branch of the Beansprout repository when explicitly
  requested by the user. Runs local verification (tests, typecheck, lint) and pushes
  directly to origin/main. Only invoked via Merge Change or explicit merge requests.
disable-model-invocation: true
metadata:
  delta-action: land
---

# Merge Skill for Beansprout

This skill merges changes into the `main` branch of the Beansprout repository. It is only invoked when the user has explicitly requested merging (via the Merge Change action or a direct merge request). Do not run this skill for review, preparation, or verification alone.

## Applicability

This skill applies to the Beansprout repository (npm workspaces monorepo with backend and frontend). It performs direct pushes to `origin/main` — this project does not use pull requests.

## Workflow

### 1. Verify intent and preconditions

- Confirm this is an explicit merge request (the skill invocation itself establishes this).
- Check that the working tree is clean: `git status --short` must show no uncommitted changes.
- Verify the current branch is `main` or can be fast-forwarded to `main`.

### 2. Run local verification

All commands run from the repo root. Tests require Postgres in Docker.

1. **Start Postgres if needed** (tests will fail without it):
   ```bash
   docker compose up -d postgres
   ```
   Wait for the container to be ready.

2. **Run tests** (source: root `package.json`, `"test": "vitest run"`):
   ```bash
   npm test
   ```
   All tests must pass. If tests fail, stop and report the failures — do not merge.

3. **Run typecheck** (source: root `package.json`, `"typecheck": "npm run typecheck --workspaces --if-present"`):
   ```bash
   npm run typecheck
   ```
   TypeScript checking must pass. If it fails, stop and report.

4. **Run lint** (source: root `package.json`, `"lint": "npm run lint --workspaces --if-present"`):
   ```bash
   npm run lint
   ```
   Linting must pass. If it fails, stop and report.

### 3. Check for conflicts

- Fetch the latest from origin: `git fetch origin`
- Check if local `main` is ahead of or equal to `origin/main`: `git log --oneline origin/main..HEAD`
- If there are commits on `origin/main` not in local `main`, attempt a dry-run merge:
  ```bash
  git merge --no-commit --no-ff origin/main
  ```
  - If this succeeds with no conflicts, abort the dry-run: `git merge --abort`
  - If conflicts occur:
    - **Automatic resolution**: If the conflicts are straightforward (e.g., adjacent additions, whitespace, or clearly non-overlapping changes), resolve them automatically and continue.
    - **Pause on ambiguity**: If conflicts are ambiguous, affect unrelated work, or the resolution is unclear, abort the merge (`git merge --abort`), stop, and report the conflict to the user. Wait for their decision.

### 4. Push to origin

Once all checks pass and any conflicts are resolved:

```bash
git push origin main
```

- If the push fails due to remote changes, fetch and re-check conflicts (return to step 3).
- If the push succeeds, the merge is complete.

### 5. Report outcome

Report to the user:
- Whether the merge succeeded or failed
- Which commits were landed (commit hashes and messages)
- Which verification steps passed
- Any steps that were skipped or failed (with reasons)

## Conflict handling preference

- **Automatic resolution** when the intent is clear and unambiguous.
- **Pause and report** on ambiguous conflicts, failed checks, or when conflicts affect unrelated work.

## Important notes

- This skill does not create pull requests — Beansprout uses direct pushes to `main`.
- Do not merge if any verification step fails.
- Do not merge if there are uncommitted changes in the working tree.
- The skill is non-interactive: all commands must complete without requiring user input during execution.
- If Docker is not available or Postgres cannot start, report this as a blocker and stop.
