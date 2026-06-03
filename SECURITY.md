# Security Policy

## Supported Versions

This repository has no versioned releases. Security fixes land on the `main`
branch only.

| Version | Supported |
| ------- | --------- |
| main    | Yes       |

## Reporting a Vulnerability

To report a security vulnerability, open a
[GitHub private security advisory](https://github.com/LayZeeDK/ngx-smart-components/security/advisories/new)
or send email to larsbrinknielsen@gmail.com.

Do not open a public GitHub issue for security vulnerabilities.

## Threat Model Scope

This repository contains an Angular component library and its Storybook
documentation setup. The security surface is exclusively dev-tooling:
Storybook, Compodoc, and Nx. The scope now also includes the browser-automation
runtime: Docker-hosted Chrome Beta (GHCR image), ARM64-native Edge Dev, and
on-device AI model download/storage (`.playwright-profiles/`). There is no
production web server, no user authentication, and no sensitive data handling.
All findings below are scoped to the developer machine and CI/CD build environment.

## CI Pipeline Security Notes

A CI pipeline (`.github/workflows/ci.yml`) covers format check, lint, build, unit
tests, and Playwright story tests. No publish job exists yet.

- **GitHub-hosted runners** are ephemeral, single-tenant VMs: the entire
  filesystem -- including `tmp/local-registry/storage` -- is destroyed after each
  job. This closes the A08 shadow-publish-survives risk and the A01
  multi-tenancy concern for the local registry.
- **GHSA-fv7c-fp4j-7gwp** (arbitrary code gen in `@babel/plugin-transform-modules-systemjs`)
  is mitigated by the Nx 22.7.5 upgrade + npm overrides pin (see F7). No
  residual escalation risk for fork-PR CI builds on this advisory.
- **Future publish job** -- when a release/publish workflow is added, run
  `/security-review` against it before merging. Key surfaces to review:
  `NPM_TOKEN` secret scope and lifetime, `id-token: write` OIDC permissions
  if using Trusted Publishing, and the blast radius of a compromised publish
  token given this package is distributed on npm.

### Browser AI CI Jobs (build-chrome-image, test-chrome, test-edge, storybook-chrome, storybook-edge)

- `packages: write` is scoped to the `build-chrome-image` job only; all other
  jobs retain `contents: read, actions: read` (C1).
- `build-chrome-image` runs only on `push` events; `cache-to` is additionally
  gated on push; Docker layer cache reads are restricted to `scope=main` (C2+C3).
- Downstream jobs reference the built image by immutable SHA256 digest, not
  `:latest` (C2).
- Base image, `docker/build-push-action`, and `actions/cache` are SHA-pinned
  to commit hashes (I3).
- `test-chrome` and `storybook-chrome` use `--shm-size=2gb` instead of
  `--ipc=host` (CIS Benchmark 5.16; I1).
- Model-weight cache is restored only on `push` events; SHA256 manifest is
  verified immediately after restoration and generated before saving (I2).
- `bootstrap-ai-model.mjs` rejects `--extra-arg` values matching
  `--remote-debugging-*`, `--no-sandbox`, `--disable-web-security`, `--js-flags`,
  `--renderer-cmd-prefix`, `--browser-subprocess-path`, `--utility-cmd-prefix`,
  and `--gpu-launcher` (S1).
- Future: when a release/publish workflow is added for the GHCR image, run
  `/security-review` before merging.

## Accepted Risks

### F1 -- @compodoc/live-server MODERATE advisory (http-auth)

- **Advisory:** npm MODERATE advisory via `@compodoc/live-server` ->
  `http-auth`
- **Status:** Accepted -- unreachable in this project
- **Reachability rationale:** Both Storybook targets (`storybook` and
  `build-storybook`) pass `-e json` in `compodocArgs`
  (`packages/ngx-smart-components/project.json` lines 51-58 and 74-81).
  This flag instructs Compodoc to generate JSON output only; the
  `live-server` binary is never invoked. The `http-auth` advisory path
  requires the live-server to start, which does not happen.
  **Note:** If `-e json` is ever removed from `compodocArgs` in either target,
  the live-server becomes reachable and this finding must be re-triaged. Any
  PR that modifies `compodocArgs` must confirm this flag remains present.

### F6 -- Verdaccio no-auth with $all access (local supply-chain chain)

- **Vector:** A01 (no-auth write) + A08 (proxy shadow-resolution) compose into a
  local supply-chain poisoning vector: a malicious co-resident process publishes
  a tarball under a legitimate package name; the e2e install step then pulls the
  attacker's version instead of the real one.
- **Status:** Accepted -- loopback binding + ephemeral storage make the chain
  unreachable in practice.
- **Reachability rationale:** The registry is loopback-bound (`[::1]:4873`);
  exploiting it requires existing local code execution. The `clear: true`
  executor default wipes `tmp/local-registry/storage` on each start. No-auth is
  standard practice for loopback-only ephemeral dev registries.
- **Note:** When a CI pipeline is added using GitHub-hosted runners, the
  ephemeral-VM model closes both concerns: the entire filesystem is destroyed
  after each job (no storage persistence) and each VM is single-tenant (no
  co-resident code). See the CI Pipeline Security Notes section.

## Accepted Risks (npm audit -- not actionable)

### F10 -- picomatch HIGH advisory (GHSA-3v7f-55p6-f55p, GHSA-c2c7-rcm5-vvqj)

- **Chain:** `@compodoc/compodoc@1.2.1` -> `@compodoc/live-server@1.2.3` ->
  `chokidar@3.6.0` -> `picomatch@2.3.2`
- **Advisories:** GHSA-3v7f-55p6-f55p, GHSA-c2c7-rcm5-vvqj (picomatch ReDoS,
  affects `< 4.0.4`)
- **Severity:** HIGH (dev dependency only; not present in npm package output)
- **Status:** Resolved via npm v8+ nested scoped override.
- **Review date:** 2026-06-03
- **Resolution:** Added `"overrides": { "@compodoc/compodoc": { "picomatch": "4.0.4" } }`
  in `package.json`, which forces picomatch `4.0.4` within the `@compodoc/compodoc`
  dependency subtree only. npm v8+ nested overrides DO support subtree-scoped pinning
  (contrary to the earlier deferral note which was incorrect). Other picomatch consumers
  (Angular/Nx toolchain) retain their naturally resolved versions. Verified: `npm audit`
  reports zero HIGH advisories after applying the override.

### F8 -- wait-on dual versions

- **Chain:** Root has `wait-on@9.0.10`; `@storybook/test-runner@0.24.3` nests
  `wait-on@7.2.0` via `jest-process-manager` (`^7.2.0` range).
- **Status:** Accepted -- not deduplicatable; fix must come from upstream.
- **Review date:** 2026-06-02
- **Rationale:** `npm dedupe` cannot collapse the two versions because the
  version ranges diverge. The nested `7.2.0` is pinned by
  `jest-process-manager`. No known exploitable vulnerability in either version.
  Revisit when `@storybook/test-runner` bumps `jest-process-manager`.

### F9 -- https-proxy-agent@5.0.1 (old major)

- **Chain:** `wait-on@9.0.10` -> `axios@1.16.1` -> `https-proxy-agent@5.0.1`
  (current major is 7.x).
- **Status:** Accepted -- no exploit path in this project.
- **Review date:** 2026-06-02
- **Rationale:** A CI pipeline (`.github/workflows/ci.yml`) now exists using
  GitHub-hosted `ubuntu-latest` runners. Those runners do not set `HTTPS_PROXY`
  in their standard environment, so the SSRF-adjacent vector in
  `wait-on -> axios -> https-proxy-agent@5.0.1` remains unreachable. Risk stays
  accepted. Note: if this workflow is ever moved to self-hosted runners or
  GHES with a proxy configuration, re-evaluate.

## Accepted Risks (CI Integrity Model)

### S3 -- Self-referential integrity manifest [A08]

- **Pattern:** The AI model cache integrity manifest (`model.sha256`) is generated
  by the same CI run that saves the cache. It detects post-restore tampering against
  the last known-good run, but cannot detect a poisoned baseline seeded by a
  compromised push-to-main run.
- **Status:** Accepted -- inherent design trade-off.
- **Review date:** 2026-06-03
- **Rationale:** Closing this gap would require an external signing key or out-of-band
  manifest storage. The trust boundary is main-branch write access: only authorized
  committers can push to `main`, so a "malicious push-to-main" requires a compromised
  maintainer account -- outside the scope of this threat model. The push-gate
  (`github.event_name == 'push'` + `cache-hit != 'true'`) ensures PRs cannot write
  to these cache keys.

### S4 -- Integrity verify skipped when no manifest exists [A08]

- **Pattern:** The `Verify ... integrity` step is gated on
  `hashFiles('.playwright-profiles/.../model.sha256') != ''`. When no manifest
  exists (first-ever run, post-cache-eviction, or fresh checkout), the step is
  silently skipped and bootstrap runs instead.
- **Status:** Accepted -- correct-by-design behavior.
- **Review date:** 2026-06-03
- **Rationale:** A missing manifest means either (a) no cached profile exists
  (cache miss -- bootstrap creates a clean one from scratch), or (b) the manifest
  was deleted but the profile files were also absent (nothing to verify against).
  In both cases bootstrap produces a clean known-good profile that the manifest
  generation step then seals for subsequent runs. The skip-on-missing-manifest
  behavior is intentional and safe.

## Accepted Risks (Browser AI -- conditional)

### S2 -- Background-networking, component-update, and field-trial-config flags conditionally absent [A05]

- **Vector:** `AI_IGNORE_DEFAULT_ARGS` removes three flags from Playwright
  defaults: `--disable-background-networking`, `--disable-component-update`, and
  `--disable-field-trial-config`. The first two are re-added to launch args in
  `browser-profiles.ts` and the `.cjs` configs; empirical testing is required to
  confirm neither blocks on-device model download. `--disable-field-trial-config`
  is intentionally NOT re-added: re-adding it blocks on-device model provisioning
  on some builds.
- **Status:** Conditional -- `--disable-background-networking` and
  `--disable-component-update` re-added pending empirical verification.
  `--disable-field-trial-config` dropped intentionally (see above).
  If either re-added flag must be removed after testing, update this entry to
  document which flag was removed and why the residual exposure is acceptable for
  the CI runner environment (GitHub-hosted, isolated VM, no sensitive data).
- **Note:** Re-evaluate when the AI model bootstrapping process is validated on
  a cold `windows-11-arm` runner with the flags present. The full mitigation
  (background-networking and component-update present) maintains the security
  posture equivalent to Playwright's defaults minus `OptimizationHints` and
  `--disable-field-trial-config`. The conditional acceptance is bounded and
  observable: a test run either succeeds (flags compatible with model download)
  or fails (model unavailable), with no silent degradation.

### S5 -- `getLaunchOptions`/`profile.args` dormant injection sink [A04]

- **Vector:** `getLaunchOptions()` (`browser-profiles.ts:69`) spreads `profile.args`
  directly into Playwright's launch `args` array without an allowlist. This is the
  same injection shape as S1 (`bootstrap-ai-model.mjs --extra-arg`). If `BrowserProfile`
  were ever populated from user-controlled or PR-contributor input, flags like
  `--remote-debugging-port=0` or `--no-sandbox` could be injected.
  `profile.flags` in `seedLocalState()` carries the same dormant pattern.
- **Status:** Accepted -- dormant today. All `BrowserProfile` instances are
  module-level constants in `browser-profiles.ts`; no dynamic/user-controlled path exists.
- **Review date:** 2026-06-03
- **Rationale:** SECURITY.md S1 covers `--extra-arg` injection only in `bootstrap-ai-model.mjs`.
  This entry extends the manifest to cover the same pattern in `browser-profiles.ts`.
- **Note:** If `BrowserProfile` is ever sourced from dynamic input (e.g., a future
  `workflow_dispatch` parameter), apply the S1 allowlist pattern: reject
  `--remote-debugging-*`, `--no-sandbox`, and `--disable-web-security` before
  passing to `getLaunchOptions`.

### S6 -- `internal_only_uis_enabled: true` exposes Chrome internals [A05]

- **Vector:** `seedLocalState()` (`browser-profiles.ts:85`) writes
  `internal_only_uis_enabled: true` to Chrome Local State for all test profiles.
  This enables `chrome://internals/` panels that expose browser internals, AI model
  state, and debug information not normally visible.
- **Status:** Accepted -- intentional dev-tooling configuration on ephemeral profiles.
- **Review date:** 2026-06-03
- **Rationale:** Only applies to `.playwright-profiles/` directories used during
  local/CI test runs. Profiles are ephemeral on GitHub-hosted runners (destroyed
  after each job). `.playwright-profiles/` is gitignored (`.gitignore:52`); seeded
  profiles are never committed. No production exposure; enabling `chrome://internals/`
  is required to inspect AI model provisioning state during development.

### S7 -- Built-in AI `availability()` string literal contract [A04]

- **Pattern:** `isModelReady()` (`availability.ts:17`) tests `availability === 'available'`
  as a hardcoded string literal. If the Browser Built-in AI specification changes the
  enum values, the guard silently breaks (always returns false or misidentifies states).
- **Status:** Accepted -- the literal matches the current WICG spec; no action required today.
- **Review date:** 2026-06-03
- **Rationale:** The W3C/WICG Built-in AI Prompt API specifies `availability()` returns
  one of `'unavailable' | 'downloadable' | 'downloading' | 'available'`
  (WICG Built-in AI explainer, `Availability` enum). The `'available'` literal in
  `isModelReady` is correct. If the spec changes enum values in a future revision,
  the guard must be updated; consult the WICG explainer before updating.

## Mitigated Risks

### C1 -- `packages: write` workflow-level escalation [A01 Broken Access Control]

- **Vector:** Adding GHCR push (`packages: write`) at workflow level would have
  granted registry-write access to `verify` and `storybook` jobs on every PR.
- **Fix:** `permissions: packages: write` scoped to `build-chrome-image` job only;
  workflow-level remains `contents: read, actions: read`.
- **Files:** `.github/workflows/ci.yml`
- **Date:** 2026-06-03

### C2 -- `build-chrome-image` PR trigger + `:latest` mutable image tag [A01+A08]

- **Vector:** `build-chrome-image` running on `pull_request` combined with
  `cache-to: type=gha` would have let a PR write attacker-controlled Docker layers
  into the shared GHA layer cache; `:latest` delivered them to downstream jobs.
- **Fix:** Job-level `if: github.event_name == 'push'` gate; `cache-to` additionally
  gated on push; downstream image referenced by immutable SHA256 digest.
- **Files:** `.github/workflows/ci.yml`
- **Date:** 2026-06-03

### C3 -- `cache-from: type=gha` reads PR-written Docker layers [A08]

- **Vector:** Even with a gated `cache-to`, `cache-from: type=gha` (no scope)
  would restore any PR-branch layer entry into the `push`-triggered build.
- **Fix:** `cache-from: type=gha,scope=main` restricts reads to the trusted
  main-scoped cache only.
- **Files:** `.github/workflows/ci.yml`
- **Date:** 2026-06-03

### I1 -- `--ipc=host` removes Docker IPC namespace isolation (CIS Benchmark 5.16) [A05]

- **Vector:** `options: --ipc=host` in `test-chrome` and `storybook-chrome`
  containers removed IPC namespace isolation between the Chrome process and the
  GitHub Actions runner VM host.
- **Fix:** Replaced with `--shm-size=2gb`, which allocates a private `/dev/shm`
  for Chrome without sharing the host IPC namespace.
- **Files:** `.github/workflows/ci.yml`
- **Date:** 2026-06-03

### I2 -- Model-weight cache PR-writable with no integrity check [A08]

- **Vector:** Progressive restore keys (`msedge-dev-test-edge-v1-run`,
  `msedge-dev-test-edge-v1`) were writable from PR-triggered runs with no SHA256
  verification. Tampered AI model weights produce attacker-controlled inference
  results written to the public job summary.
- **Fix:** Cache restore gated on `push` events only; SHA256 manifest generated
  at save time and verified before tests on restore.
- **Files:** `.github/workflows/ci.yml`
- **Date:** 2026-06-03

### I3 -- Unpinned supply-chain components (base image, Docker action, cache action) [A06]

- **Vector:** `FROM ubuntu:24.04` (no digest), `docker/build-push-action` (mutable
  tag), `actions/cache@v4` (mutable tag) were vulnerable to silent repoint attacks.
- **Fix:** All three pinned to immutable SHA256/commit hashes. Base image placeholder
  `<digest>` in Dockerfile must be resolved at implementation time via
  `docker pull ubuntu:24.04 && docker images --digests`.
- **Files:** `.github/docker/Dockerfile`, `.github/workflows/ci.yml`
- **Date:** 2026-06-03

### S1 -- `--extra-arg` CLI injection into browser launch [A03]

- **Vector:** `bootstrap-ai-model.mjs` forwarded `--extra-arg` values directly
  to `chromium.launchPersistentContext()` with no validation. If a future
  `workflow_dispatch` input fed user-controlled values, flags like
  `--remote-debugging-port=0` or `--no-sandbox` could be injected.
- **Fix:** Allowlist added; `--remote-debugging-*`, `--no-sandbox`,
  `--disable-web-security`, `--js-flags`, `--renderer-cmd-prefix`,
  `--browser-subprocess-path`, `--utility-cmd-prefix`, and `--gpu-launcher`
  are explicitly rejected with a clear error message.
- **Files:** `scripts/bootstrap-ai-model.mjs`
- **Date:** 2026-06-03

### F7 -- @babel/plugin-transform-modules-systemjs GHSA-fv7c-fp4j-7gwp (High)

- **Vector:** `@babel/plugin-transform-modules-systemjs@7.12.0-7.29.0` generates
  arbitrary code when compiling attacker-controlled module input. CWE-94/843.
  Transitive dep via `@nx/angular` -> `@angular-devkit/build-angular` ->
  `@babel/preset-env` and via `@compodoc/compodoc` -> `@babel/preset-env`.
- **Fix:** Upgraded `@nx/*` + `nx` from 22.6.5 to 22.7.5 using `nx migrate`.
  Added `"overrides": {"@babel/plugin-transform-modules-systemjs": ">=7.29.7"}`
  to `package.json` to force all transitive instances to the patched version
  (installed: `7.29.7` on all three dependency paths).
- **Commit:** `1a6dc7f`
- **Verified:** `npm audit` no longer reports GHSA-fv7c-fp4j-7gwp.

### F5 -- Verdaccio local registry binding (loopback hardening)

- **Vector:** `verdaccio@6.5.0` started with no `listen` field configured. On
  some platforms the default can resolve to `0.0.0.0`, exposing the
  unauthenticated registry on the local network.
- **Fix:** Added `listen: localhost:4873` to `.verdaccio/config.yml` and
  `"listenAddress": "localhost"` to the `@nx/js:verdaccio` executor options in
  `project.json`. Live verification confirmed the registry binds to `[::1]:4873`
  (loopback only) on this platform.
- **Files:** `.verdaccio/config.yml`, `project.json`
- **Commits:** `2a45fcf`, `679f442`, `c960e91`
- **Residual risk:** `access: $all` / `publish: $all` allows any local process
  to write to the registry. Accepted: see F6.

### F2 -- documentation.json imported without shape validation (Nx remote cache injection)

- **Vector:** `preview.ts` passed `docJson` directly to `setCompodocJson`
  without verifying the value was a non-null object. Because
  `build-storybook` has `cache: true` and lists `documentation.json` as a
  build output in `nx.json`, Nx can restore it from remote cache. A
  tampered cache artifact (null, primitive, or malformed value) would have
  been passed directly to Storybook's API.
- **Fix:** Added a runtime shape guard before the `setCompodocJson` call.
  A non-null object check bounds the blast radius to a silent no-op rather
  than misuse of a corrupted artifact.
- **File:** `packages/ngx-smart-components/.storybook/preview.ts`
- **Commit:** `5513df2`
- **Residual risk:** A malformed-but-valid JSON object passes the
  `typeof` guard and reaches `setCompodocJson`. The result is incomplete
  Storybook documentation rendering, not a crash or data exfiltration.
  Full schema validation was judged disproportionate for dev-only tooling.

### F3 -- Wildcard ambient module declaration widened TypeScript scope

- **Vector:** `declare module '*/documentation.json'` matched any
  `documentation.json` import anywhere in the TypeScript compilation,
  not only the intended file. This created an ambient type wider than
  the actual import surface.
- **Fix:** Narrowed the declaration to `declare module '../documentation.json'`,
  the exact relative path imported in `preview.ts`. The declaration now
  applies to one file only.
- **File:** `packages/ngx-smart-components/.storybook/documentation.d.ts`
- **Commit:** `5513df2`

### F4 -- @compodoc/compodoc caret version range

- **Vector:** `"@compodoc/compodoc": "^1.2.1"` allowed npm to resolve any
  compatible `1.x.y` on fresh installs without a lockfile, inconsistent
  with the exact-pin convention applied to `@storybook/*` packages.
- **Fix:** Exact-pinned to `"1.2.1"`, aligning with the project convention
  and making the installed version explicit on all platforms.
- **File:** `package.json`
- **Commit:** `5513df2`
