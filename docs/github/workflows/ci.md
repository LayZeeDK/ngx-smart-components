# CI workflow

> **Workflow file:** [`.github/workflows/ci.yml`](../../../.github/workflows/ci.yml)

## Overview

The `verify` and `storybook` jobs run on every `pull_request` and on every `push` to `main`. The browser AI jobs (`build-chrome-image`, `test-chrome`, `test-edge`, `storybook-chrome`, `storybook-edge`) run on `push` only -- they require GHCR write access and model cache write paths that are closed on PRs by design. See [SECURITY.md](../../../SECURITY.md) for the security controls applied to these jobs.

| Job | Runner | Triggers | Steps |
|-----|--------|----------|-------|
| `verify` | `ubuntu-latest` | push + PR | format check, lint, build, unit tests |
| `storybook` | `ubuntu-latest` | push + PR | build Storybook, run Playwright story tests |
| `build-chrome-image` | `ubuntu-latest` | push only | build + cache Chrome Beta Docker image |
| `test-chrome` | `ubuntu-latest` (Docker) | push only | AI tests in Chrome Beta container |
| `test-edge` | `windows-11-arm` | push only | AI tests with Edge Dev + model cache |
| `storybook-chrome` | `ubuntu-latest` (Docker) | push only | AI-tagged story tests in Chrome Beta |
| `storybook-edge` | `windows-11-arm` | push only | AI-tagged story tests in Edge Dev |

All jobs install dependencies with `npm ci` independently (no shared cache -- no Nx Cloud).

## Triggers

| Event | When | Jobs |
|-------|------|------|
| `pull_request` | Any PR targeting any branch | `verify`, `storybook` |
| `push` to `main` | Merges and direct pushes to `main` | all jobs |

`build-chrome-image`, `test-chrome`, `test-edge`, `storybook-chrome`, and `storybook-edge` run on `push` only (job-level `if: github.event_name == 'push'` gate). On PRs, these jobs are skipped: `packages: write` is push-only by design, and the model cache write path is closed on PRs to prevent PR-writable cache poisoning.

A `concurrency` group cancels any in-progress run for the same ref when a new push arrives.

## Affected vs run-many

`nrwl/nx-set-shas` sets `NX_BASE` and `NX_HEAD` in both jobs.

| Event | Strategy | Rationale |
|-------|----------|-----------|
| `pull_request` | `nx affected` | Fast feedback -- only changed projects |
| `push` to `main` | `nx run-many` | Full coverage -- integrity gate |

## Node.js version

All jobs use `node-version-file: '.node-version'`, which resolves to `lts/krypton` (Node 24). See [Prerequisites](../../development.md#prerequisites) for local setup.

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

### `build-chrome-image`

**Push only.** Builds and caches the Chrome Beta Docker image used by `test-chrome` and `storybook-chrome`.

- Job-level `permissions: packages: write` (all other jobs retain `contents: read, actions: read`).
- Computes Docker tag from Playwright + Node versions + Dockerfile hash; skips build if image tag already exists.
- `cache-from: type=gha,scope=main` (reads only trusted main-scoped layers).
- `cache-to` gated on push with `scope=main`.
- Outputs `image` path and `digest` (SHA256) for downstream jobs to reference by immutable digest.

See `SECURITY.md` for C1-C3 mitigations.

### `test-chrome`

**Push only.** Runs `nx test-chrome ngx-smart-components` inside the Chrome Beta Docker container.

- Uses `${{ needs.build-chrome-image.outputs.image }}@${{ needs.build-chrome-image.outputs.digest }}` (immutable digest, not `:latest`).
- Container options: `--shm-size=2gb --user 1001`.
- `xvfb-run --auto-servernum` for headed mode on a headless Linux runner.
- `timeout-minutes: 45`.

### `test-edge`

**Push only.** Runs `nx test-edge ngx-smart-components` on `windows-11-arm` with Edge Dev.

- Restores AI model cache from `.playwright-profiles/msedge-dev` on `push` only; skips on PR.
- SHA256 manifest verified immediately after cache restore.
- Bootstraps model via `scripts/bootstrap-ai-model.mjs` if cache miss (up to 600 s).
- `timeout-minutes: 180`.

See `SECURITY.md` for I2-I3 mitigations.

### `storybook-chrome`

**Push only.** Runs AI-tagged story tests (`--includeTags ai`) against a static Storybook build in Chrome Beta.

- Same Docker container as `test-chrome` (reuses `build-chrome-image` output).
- `xvfb-run --auto-servernum` for headed mode.
- Separate model cache key prefix (`chrome-beta-storybook-v1-*`) from `test-chrome` to avoid collisions.
- `timeout-minutes: 45`.

### `storybook-edge`

**Push only.** Runs AI-tagged story tests against a static Storybook build in Edge Dev on `windows-11-arm`.

- Same model cache strategy as `test-edge` with `storybook`-prefixed keys.
- `timeout-minutes: 180`.

## Local reproduction

Run the same commands the CI jobs run:

```sh
# verify job equivalent (full, as on main push)
npm exec nx format:check --all
npm exec nx run-many -t lint build test

# storybook job equivalent
npm exec nx run-many -t build-storybook --configuration=ci
npm exec nx run-many -t test-static-storybook --configuration=ci

# test-chrome equivalent (requires Chrome Beta + model at .playwright-profiles/chrome-beta)
npm exec nx test-chrome ngx-smart-components

# test-edge equivalent (requires Edge Dev + model at .playwright-profiles/msedge-dev)
npm exec nx test-edge ngx-smart-components

# storybook-chrome equivalent
npm run test-static-storybook-chrome

# storybook-edge equivalent
npm run test-static-storybook-edge
```
