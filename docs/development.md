# Development

> **Documentation map**
>
> - [CONTRIBUTING.md](../CONTRIBUTING.md) -- contribution workflow, PR process, commit conventions
> - [README.md](../README.md) -- install and usage overview

## Prerequisites

- **Node.js >= 24** (see [`.node-version`](../.node-version): `lts/krypton`; CI pins the same version -- see [`docs/github/workflows/ci.md`](github/workflows/ci.md))
- **npm >= 10**

```sh
git clone https://github.com/LayZeeDK/ngx-smart-components.git
cd ngx-smart-components
npm install
```

## Browser AI test setup

The `test`, `test-chrome`, and `test-edge` targets run in real browser instances (Chrome Beta and Edge Dev) with on-device AI models. These require one-time setup before first run.

### Install browser channels

```sh
# Install Chrome Beta
npx playwright install chrome-beta

# Install Edge Dev
npx playwright install msedge-dev
```

### Bootstrap on-device AI models

The first run on a new machine or a fresh profile directory must download the on-device model (Gemini Nano for Chrome Beta, Phi-4-mini for Edge Dev). This can take 12-48 minutes depending on network speed and hardware.

```sh
# Chrome Beta (Gemini Nano)
node scripts/bootstrap-ai-model.mjs \
  --browser chrome-beta \
  --profile .playwright-profiles/chrome-beta \
  --timeout 600000

# Edge Dev (Phi-4-mini)
node scripts/bootstrap-ai-model.mjs \
  --browser msedge-dev \
  --profile .playwright-profiles/msedge-dev \
  --timeout 600000 \
  --perf-param 3
```

The script seeds the browser profile with AI feature flags, launches the browser with a persistent context, and triggers the model download if needed. The profile directories (`.playwright-profiles/`) are gitignored -- they hold downloaded model weights (hundreds of MB to several GB) and must not be committed.

### Warmup on first test run

`packages/ngx-smart-components/browser-warmup.ts` runs automatically as a Vitest setup file on the first test execution after bootstrap. It calls `LanguageModel.availability()` and creates a warmup session if the model is available, allowing ONNX Runtime compilation state to persist for subsequent test files.

Installed versions: **Nx 22.6.5**, **Storybook 10.3.5**, **Angular 21.2**. See [`package.json`](../package.json) for the full dependency list.

## Quick start

Each npm script is a thin wrapper that delegates to `npm exec nx <target> ngx-smart-components`.

| Script                               | Purpose                                                           | See                                             |
| ------------------------------------ | ----------------------------------------------------------------- | ----------------------------------------------- |
| `npm start`                          | Start Storybook dev server (alias for `npm run storybook`)        | [Storybook -- Development](#development-1)      |
| `npm run build`                      | Build the library for publishing                                  | [build](#build)                                 |
| `npm run test`                       | Run unit tests (Chrome Beta + Edge Dev, requires model bootstrap) | [test](#test)                                   |
| `npm run lint`                       | Run ESLint                                                        | [lint](#lint)                                   |
| `npm run storybook`                  | Start Storybook dev server on port 4200                           | [Storybook -- Development](#development-1)      |
| `npm run build-storybook`            | Build Storybook to `dist/storybook/`                              | [build-storybook](#build-storybook)             |
| `npm run test-storybook`             | Run story tests against live dev server                           | [Storybook -- Story tests](#story-tests)        |
| `npm run static-storybook`           | Serve pre-built Storybook on port 6006                            | [static-storybook](#static-storybook)           |
| `npm run test-static-storybook`      | Run story tests against static build                              | [Storybook -- Story tests](#story-tests)        |
| `npm run test-static-storybook-chrome` | Run AI-tagged story tests in Chrome Beta                        | [Storybook -- Story tests](#story-tests)        |
| `npm run test-static-storybook-edge` | Run AI-tagged story tests in Edge Dev                             | [Storybook -- Story tests](#story-tests)        |
| `npm run release`                    | Cut a release with `nx release`                                   | [nx-release-publish](#nx-release-publish)       |

Commit messages must follow Conventional Commits -- see [Commit conventions](#commit-conventions).

## Nx targets

All targets are defined in [`packages/ngx-smart-components/project.json`](../packages/ngx-smart-components/project.json). Run any target with:

```sh
npm exec nx run ngx-smart-components:<target>
```

### build

- **Executor:** `@nx/angular:package`
- **Output:** `dist/packages/ngx-smart-components/`
- **Default configuration:** `production`
- **Configurations:** `production` (strict tsconfig), `development`

Builds the Angular library as an npm-publishable package using ng-packagr. Nx caches this target -- subsequent builds with no changed inputs restore the output from cache.

```sh
npm run build
# or with configuration
npm exec nx run ngx-smart-components:build:development
```

### test

- **Executor:** `@angular/build:unit-test`
- **Runner config:** `packages/ngx-smart-components/vitest.config.mts`
- **Browsers:** Chrome Beta (Gemini Nano) + Edge Dev (Phi-4-mini), both headed
- **`fileParallelism`:** disabled (parallel file execution causes race conditions on model state)
- **`retry`:** 0 (a retry re-launches the browser and re-warms the on-device model -- 12-48 min on ARM64)
- **Cached:** yes

Runs unit tests with Vitest Browser Mode in real Chrome Beta and Edge Dev browsers via `@vitest/browser-playwright`. Both browser instances use persistent contexts so the on-device AI model download state survives between runs. Requires Chrome Beta and Edge Dev installed with pre-warmed models -- see [Browser AI test setup](#browser-ai-test-setup).

```sh
npm run test
```

### test-chrome

- **Executor:** `@angular/build:unit-test`
- **Runner config:** `packages/ngx-smart-components/vitest.config.chrome.mts`
- **Browser:** Chrome Beta (Gemini Nano)
- **Profile:** `.playwright-profiles/chrome-beta` (cached in CI)
- **Cached:** yes

Runs unit tests in Chrome Beta only. Use when debugging Chrome-specific AI behaviour.

```sh
npm exec nx test-chrome ngx-smart-components
```

### test-edge

- **Executor:** `@angular/build:unit-test`
- **Runner config:** `packages/ngx-smart-components/vitest.config.edge.mts`
- **Browser:** Edge Dev (Phi-4-mini)
- **Profile:** `.playwright-profiles/msedge-dev` (cached in CI)
- **Cached:** yes

Runs unit tests in Edge Dev only. Use when debugging Edge-specific AI behaviour.

```sh
npm exec nx test-edge ngx-smart-components
```

### lint

- **Executor:** `@nx/eslint:lint`
- **Cached:** yes
- **Covers:** `*.ts`, `*.html`, `*.json` (including `@nx/dependency-checks` on `package.json`)

```sh
npm run lint
```

### storybook

- **Executor:** `@storybook/angular:start-storybook`
- **Continuous:** yes (long-running dev server; Nx does not wait for it to exit)
- **Port:** 4200, bound to `127.0.0.1`
- **Configurations:** `ci` (adds `quiet: true`)

Starts the Storybook dev server with Compodoc integration. Compodoc regenerates `documentation.json` on each start so the Docs tab reflects current JSDoc. Access at `http://127.0.0.1:4200`.

### build-storybook

- **Executor:** `@storybook/angular:build-storybook`
- **Output:** `dist/storybook/ngx-smart-components/`, `packages/ngx-smart-components/documentation.json`
- **Cached:** yes
- **Configurations:** `ci` (adds `quiet: true`)

Builds Storybook as a static site. Also generates `documentation.json` via Compodoc for the Docs tab.

```sh
npm run build-storybook
```

### static-storybook

- **Executor:** `@nx/web:file-server`
- **Continuous:** yes (long-running HTTP server; Nx manages teardown)
- **Port:** 6006, bound to `127.0.0.1`
- **Serves:** `dist/storybook/ngx-smart-components/`
- **Configurations:** `ci` (overrides `buildTarget` to `build-storybook:ci`)

Triggers `build-storybook` (or `build-storybook:ci`) via the executor's `buildTarget` option, then serves the output as a static SPA. Nx infers the graph dependency from `buildTarget` automatically.

```sh
npm run build-storybook   # or let static-storybook trigger it
npm run static-storybook  # serves on http://127.0.0.1:6006
```

### test-storybook

- **Executor:** `nx:run-commands`
- **Depends on:** `storybook` (continuous)
- **Configurations:** `ci` (cascades `ci` to the `storybook` dependency)
- **Command:** `wait-on http-get://127.0.0.1:4200/index.json --timeout 180000 && test-storybook -c packages/ngx-smart-components/.storybook --url=http://127.0.0.1:4200`

Runs Playwright-based story tests via `@storybook/test-runner` against the live Storybook dev server. Nx starts the dev server as a continuous background task, `wait-on` polls until Storybook is ready, then the test runner executes. Nx tears down the dev server when the test process exits.

```sh
npm run test-storybook
# CI variant:
npm exec nx run ngx-smart-components:test-storybook:ci
```

### test-static-storybook

- **Executor:** `nx:run-commands`
- **Depends on:** `static-storybook` (continuous)
- **Configurations:** `ci` (cascades `ci` to the `static-storybook` dependency, which uses `build-storybook:ci`)
- **Command:** `wait-on http-get://127.0.0.1:6006/index.json --timeout 180000 && test-storybook -c packages/ngx-smart-components/.storybook --url=http://127.0.0.1:6006`

Same Playwright-based test suite as `test-storybook` but runs against the pre-built static Storybook. Use this to validate the production artifact before publishing.

```sh
npm run test-static-storybook
# CI variant:
npm exec nx run ngx-smart-components:test-static-storybook:ci
```

### nx-release-publish

- **Executor:** `@nx/js:release-publish` (inferred)
- **Package root:** `dist/packages/ngx-smart-components/`

Used by `nx release` to publish the built package to npm. Run via the `release` script which invokes `nx release --projects=ngx-smart-components`.

## Storybook

The project has three Storybook workflows.

### Development

```sh
npm start          # alias for npm run storybook
# or
npm run storybook
```

Starts the live dev server on `http://127.0.0.1:4200` with hot-reload. Compodoc regenerates the component API documentation on each start so the Docs tab stays current with JSDoc changes. Leave this running while developing stories.

### Build and preview

```sh
npm run build-storybook    # outputs to dist/storybook/ngx-smart-components/
npm run static-storybook   # serves on http://127.0.0.1:6006
```

Builds Storybook to a static site and serves it locally. Use this to review the exact artifact that would be published -- it exercises the production build path, including Compodoc JSON generation and webpack bundling.

### Story tests

Four modes:

| Command                                | Server                      | Use when                                              |
| -------------------------------------- | --------------------------- | ----------------------------------------------------- |
| `npm run test-storybook`               | Live dev server (port 4200) | Fast iteration during development                     |
| `npm run test-static-storybook`        | Static build (port 6006)    | Validating the production artifact                    |
| `npm run test-static-storybook-chrome` | Static build (port 6006)    | AI stories in Chrome Beta (Gemini Nano)               |
| `npm run test-static-storybook-edge`   | Static build (port 6006)    | AI stories in Edge Dev (Phi-4-mini)                   |

All four run `@storybook/test-runner` (Playwright) and execute the `play` functions defined in each story file. The dev-server mode skips the build step; the static modes build first (or hit the Nx cache) then test the result.

The `-chrome` and `-edge` variants require pre-warmed models -- see [Browser AI test setup](#browser-ai-test-setup). They use `--includeTags ai` to run only stories tagged `@ai`.

In CI, use the `:ci` configuration to suppress verbose output:

```sh
npm exec nx run ngx-smart-components:test-storybook:ci
npm exec nx run ngx-smart-components:test-static-storybook:ci
```

## Commit conventions

This project uses [Conventional Commits](https://www.conventionalcommits.org/). `nx release` reads commit messages to generate the changelog and determine the version bump automatically.

| Type       | When to use                              | Example                                                |
| ---------- | ---------------------------------------- | ------------------------------------------------------ |
| `feat`     | New feature visible to library consumers | `feat(component): add size input`                      |
| `fix`      | Bug fix                                  | `fix(storybook): align wait-on probe with server host` |
| `docs`     | Documentation only                       | `docs: add design decisions section`                   |
| `refactor` | Code change with no behaviour change     | `refactor: extract readiness helper`                   |
| `test`     | Adding or updating tests                 | `test: add story for edge case`                        |
| `chore`    | Tooling, dependency updates              | `chore: update nx to 22.7`                             |
| `perf`     | Performance improvement                  | `perf: enable Nx remote cache`                         |

Breaking changes: add `!` after the type (`feat!:`) and include a `BREAKING CHANGE:` footer in the commit body.

## Design decisions

### IPv4 `127.0.0.1` instead of `localhost`

On Windows 11 with Node.js 18+, `http-server` binds `localhost` to `::1` (IPv6) rather than `127.0.0.1` (IPv4). The `wait-on` readiness probe uses `127.0.0.1` by default. A hostname mismatch between the server binding and the probe URL causes an indefinite connection failure. Both the Storybook dev server (`storybook` target) and the file server (`static-storybook` target) explicitly bind to `host: "127.0.0.1"`, and all `wait-on` probe URLs use `http-get://127.0.0.1:...` to match.

### `/index.json` as the readiness probe

`wait-on` could poll the root URL (`/`) or any stable path. The root returns HTTP 200 before Webpack finishes compiling stories -- an early false-positive that causes the test runner to start before stories are available. Storybook's `/index.json` (the story index) is generated only after compilation completes, making it a reliable content-level readiness signal. The dev server and the static file server both serve the same `index.json`.

### 180-second `wait-on` timeout

Cold Compodoc + Angular Webpack compilation in CI can take 90-120 seconds on a runner with no cache. `wait-on` defaults to `Infinity` (no timeout) -- without an explicit `--timeout`, a server startup failure hangs the CI job indefinitely. 180 seconds was chosen to cover the worst-case cold compile while still failing the job within a reasonable time.

### `continuous: true` on `storybook` and `static-storybook`

Nx 21 introduced `continuous: true` for targets that run indefinitely (dev servers, file servers). When a target depends on a `continuous` task, Nx starts it as a background daemon without waiting for it to exit -- which it never would. Nx manages the daemon lifecycle: when the dependent task exits (success or failure), Nx sends the termination signal to the continuous dependency. Without `continuous: true`, adding a `dependsOn` reference to a long-running server would cause the dependent task to wait forever.

### `ci: {}` empty configuration in `test-storybook` and `test-static-storybook`

The `ci: {}` entry in `test-storybook.configurations` and `test-static-storybook.configurations` contains no option overrides. Its purpose is to declare `:ci` as a valid configuration name for each target.

When Nx runs `test-storybook:ci`, it uses `resolveConfiguration` to cascade the active configuration (`ci`) through the `dependsOn` chain. Because `test-storybook` declares `ci: {}`, Nx knows to run its dependency `storybook` with the `:ci` configuration -- which activates `storybook:ci`'s `quiet: true` option, suppressing verbose build output in CI logs.

The same applies to `test-static-storybook:ci`: the empty `ci: {}` causes Nx to run `static-storybook:ci`, which overrides `buildTarget` to `ngx-smart-components:build-storybook:ci` (also quiet).

Without the `ci: {}` entries, running either target with `--configuration=ci` would fail with "configuration not found", and the cascade to the server dependency's `:ci` configuration would not occur.

### Browser AI test architecture

#### `fileParallelism: false`

Vitest's parallel file execution opens multiple browser pages on the same persistent context, causing race conditions on model state. Disabled to serialize file execution so ONNX Runtime compilation state remains stable across files.

#### `retry: 0`

A test retry re-launches the browser and re-warms the on-device model (12-48 minutes on ARM64). Retries are disabled to prevent CI step timeout overruns.

#### Persistent browser profile

`persistentContext: profileDir` in each Vitest browser instance lets the on-device model download state survive between test runs. Without it, the model re-downloads on every run. The profile directory is cached in CI.

#### Chrome Beta / Edge Dev channels

These pre-release channels use separate profile directories (`.playwright-profiles/chrome-beta`, `.playwright-profiles/msedge-dev`), preventing interference with the developer's own Chrome and Edge installations and their session state.

#### Split CI runners

Chrome Beta runs on Ubuntu + Docker (`xvfb-run` for headed mode). Edge Dev runs on `windows-11-arm` because the Edge Phi-4-mini AI stack is ARM64-native and does not run reliably under x64 emulation on `windows-latest`.

#### `PLAYWRIGHT_DISABLE_FEATURES` override is load-bearing

Playwright injects a `--disable-features` arg that includes `OptimizationHints`, which disables the on-device model system entirely. This exact string must appear in `ignoreDefaultArgs` and be replaced with the same list minus `OptimizationHints`. Omitting it causes all AI APIs to return `undefined` even with the correct `--enable-features` flags.

### Compodoc `-e json -d packages/ngx-smart-components`

Both `storybook` and `build-storybook` pass `compodocArgs: ["-e", "json", "-d", "packages/ngx-smart-components"]` to Compodoc. The `-e json` flag generates `documentation.json` instead of the HTML documentation site. The `-d` flag sets the output directory to the package root (`packages/ngx-smart-components/`), which is where `@storybook/angular` expects to find `documentation.json` for the Docs tab. Without this flag, Compodoc would write to the workspace root and the Docs tab would show no component descriptions.

## Running in CI

### Story tests against the dev server

```sh
npm exec nx run ngx-smart-components:test-storybook:ci
```

Nx starts `storybook:ci` (quiet output) as a continuous background task. `wait-on` polls `http://127.0.0.1:4200/index.json` every second until Storybook responds or the 180-second timeout elapses. `@storybook/test-runner` then runs Playwright against the live server. Nx terminates the dev server when the test process exits, whether the tests pass or fail.

### Story tests against the static build

```sh
npm exec nx run ngx-smart-components:test-static-storybook:ci
```

The `static-storybook:ci` executor triggers `build-storybook:ci`. If `build-storybook:ci` outputs are cached (no source changes), Nx restores them in milliseconds and skips the Webpack compile. The file server then serves `dist/storybook/ngx-smart-components/` on port 6006. `wait-on` polls `/index.json`, and the test runner runs against the static site.

Use `test-static-storybook:ci` to validate the exact build artifact that would be published. Use `test-storybook:ci` for faster feedback during development.
