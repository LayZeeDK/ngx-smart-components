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
Storybook, Compodoc, and Nx. There is no production web server, no user
authentication, and no sensitive data handling. All findings below are
scoped to the developer machine and CI/CD build environment.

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

## Mitigated Risks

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
