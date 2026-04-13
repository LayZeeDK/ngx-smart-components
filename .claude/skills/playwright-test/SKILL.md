---
name: playwright-test
description: >
  This skill should be used when end-to-end tests need to be planned,
  generated, or healed using Playwright Test. Covers the full Playwright
  Test Agents workflow: exploring the running app to create test plans in
  specs/, writing Playwright test files from those plans, and running a
  diagnose/fix/re-run healing loop. Trigger when: "write e2e tests",
  "plan test scenarios", "create Playwright tests", "fix failing tests",
  "test the app end to end", "generate tests from plan", "heal broken
  tests". Do NOT trigger for unit tests (use Vitest) or component-level
  browser tests for AI APIs (use vitest-browser skill).
---

# Playwright Testing

Framework: [Playwright Test](https://playwright.dev/) (1.52+)
Pattern: [Playwright Test Agents](https://playwright.dev/docs/test-agents) (plan/generate/heal)
CLI: [playwright-cli](https://www.npmjs.com/package/@playwright/cli) for browser automation

This skill orchestrates the three-phase Playwright Test Agents workflow
using Claude Code agents. Each phase is handled by a dedicated agent that
uses `playwright-cli` for browser interaction and Claude's file tools for
reading/writing.

## Agents

| Phase    | Agent                       | Purpose                                                |
| -------- | --------------------------- | ------------------------------------------------------ |
| Plan     | `playwright-test-planner`   | Explore the running app, create test plans in `specs/` |
| Generate | `playwright-test-generator` | Write Playwright test files from plans in `specs/`     |
| Heal     | `playwright-test-healer`    | Run tests, diagnose failures, fix code, re-run         |

Delegate to the appropriate agent for each phase. The agents are defined
in `.claude/agents/` and Claude will auto-delegate when the task matches
an agent's description.

## When to use the full workflow

Use all three phases (plan -> generate -> heal) when:

- The app has 3 or more pages or routes
- User flows span multiple pages (checkout, onboarding, multi-step forms)
- The app has complex interactions (drag-and-drop, real-time updates)
- The app has authentication or authorization flows

### Skip planning

Write tests directly (generate -> heal) when:

- The app is a single-page application with few interactions
- There are only 1-2 obvious user flows
- The test plan would be shorter than the tests themselves

### Skip generation

Go straight to healing when tests already exist but are failing.

## File conventions

```
project/
|-- specs/                  # Test plans (Markdown)
|   '-- basic-operations.md
|-- tests/                  # Generated Playwright test files
|   |-- seed.spec.ts        # Environment setup (always first)
|   '-- create/
|       '-- add-valid-todo.spec.ts
|-- seed.spec.ts            # Seed test (project root)
'-- playwright.config.ts    # Playwright configuration
```

- **specs/** -- Markdown test plans. One file per feature area. Created
  by the planner agent. Read by the generator agent.
- **tests/** -- Playwright test files. One file per scenario.
- **seed.spec.ts** -- Seed test that sets up the environment. The planner
  runs this to bootstrap, and generated tests reference it.
- **playwright.config.ts** -- Playwright configuration at project root.

## Playwright configuration

Default `playwright.config.ts`:

```typescript
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: 'line',
  use: {
    baseURL: 'http://localhost:4200',
    headless: true,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'edge',
      use: { ...devices['Desktop Edge'], channel: 'msedge' },
    },
  ],
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
  },
});
```

Default channel is `msedge`. If Edge is unavailable, fall back to
`channel: 'chrome'`, then omit `channel` for bundled Chromium.

For apps using Browser Built-in AI APIs, read
`references/browser-ai-config.md` for required configuration changes
(headed mode, launch args, dev channel).

## Selector strategy

Prefer accessibility-tree-first selectors. `playwright-cli` auto-generates
role-based locators with each command -- use them as-is:

1. `getByRole()` -- first choice for interactive elements
2. `getByLabel()` -- form fields with visible labels
3. `getByPlaceholder()` -- form fields without visible labels
4. `getByText()` -- static text content
5. `getByTestId()` -- elements with no semantic alternative
6. CSS/XPath -- last resort only

## Key principles

- **Test plans are the test oracle.** Plans in `specs/` define what tests
  verify. Tests assert plan requirements, not implementation details.
- **Behavior over implementation.** Tests verify what the user sees and
  can do, not internal state or DOM structure.
- **One scenario per test file.** Keeps files focused and failures easy
  to diagnose.
- **Coverage priority.** Core flows first, feature flows second, edge
  cases last.
- **playwright-cli for browser, npx for tests.** Use `playwright-cli`
  commands for all browser interaction. Use `npx playwright test` for
  running the test suite.

## References

- [In-browser AI configuration](references/browser-ai-config.md) --
  browser channels, headed mode, launch args for AI API testing
