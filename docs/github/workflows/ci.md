# CI workflow

> **Workflow file:** [`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml)

## Overview

Two parallel jobs run on every `pull_request` and on every `push` to `main`:

| Job | Steps |
|-----|-------|
| `verify` | format check, lint, build, unit tests |
| `storybook` | build Storybook, run Playwright story tests |

Both jobs install dependencies with `npm ci` independently (no shared cache -- no Nx Cloud).

## Triggers

| Event | When |
|-------|------|
| `pull_request` | Any PR targeting any branch |
| `push` to `main` | Merges and direct pushes to `main` |

A `concurrency` group cancels any in-progress run for the same ref when a new push arrives.

## Jobs

### `verify`

Runs format check, lint, build, and unit tests. Uses `nx affected` on PRs (fast feedback) and `nx run-many` on push to `main` (full coverage).

Format check scope:
- PRs: `nx format:check --base=$NX_BASE --head=$NX_HEAD` (changed files only)
- Push to main: `nx format:check --all` (all files -- integrity gate)

> Note: bare `nx format:check` in a job that has run `nrwl/nx-set-shas` silently becomes affected-scoped via env vars; only `--all` guarantees full workspace coverage on main.

### `storybook`

Builds the static Storybook artifact then runs Playwright story tests against it.

1. `nx affected -t build-storybook --configuration=ci` (PR) / `nx run-many -t build-storybook --configuration=ci` (main) -- populates the job-local Nx cache and provides isolated build-failure signal.
2. `nx affected -t test-static-storybook --configuration=ci` (PR) / `nx run-many -t test-static-storybook --configuration=ci` (main) -- `@nx/web:file-server` hits the cache from step 1, skips rebuild, serves on `127.0.0.1:6006`.

Both steps pin `--configuration=ci` to share the same Nx cache key.

## Affected vs run-many

`nrwl/nx-set-shas` sets `NX_BASE` and `NX_HEAD` in both jobs.

| Event | Strategy | Rationale |
|-------|----------|-----------|
| `pull_request` | `nx affected` | Fast feedback -- only changed projects |
| `push` to `main` | `nx run-many` | Full coverage -- integrity gate |

## Node.js version

Both jobs use `node-version-file: '.node-version'`, which resolves to `lts/krypton` (Node 24). See [Prerequisites](../../development.md#prerequisites) for local setup.

## Local reproduction

Run the same commands the CI jobs run:

```sh
# verify job equivalent (full, as on main push)
npm exec nx format:check --all
npm exec nx run-many -t lint build test

# storybook job equivalent
npm exec nx run-many -t build-storybook --configuration=ci
npm exec nx run-many -t test-static-storybook --configuration=ci
```
