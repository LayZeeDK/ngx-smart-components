# In-Browser AI Configuration for Playwright Testing

This reference covers Playwright configuration for testing web apps that
use Browser Built-in AI APIs (LanguageModel, Summarizer, Writer, Rewriter,
Translator, Language Detector, Prompt API, etc.).

## Browser channel hierarchy

Each branded browser channel provides different AI API access:

| Channel         | Browser               | AI Model    | API Access                               |
| --------------- | --------------------- | ----------- | ---------------------------------------- |
| `msedge`        | Microsoft Edge Stable | Phi-4-mini  | Prompt API, LanguageModel                |
| `msedge-dev`    | Microsoft Edge Dev    | Phi-4-mini  | Full surface including preview APIs      |
| `chrome`        | Google Chrome Stable  | Gemini Nano | Prompt API, Summarizer, Writer, Rewriter |
| `chrome-canary` | Chrome Canary         | Gemini Nano | Full surface including preview APIs      |
| _(omitted)_     | Bundled Chromium      | None        | No AI API access                         |

**Fallback chain:** `msedge` -> `chrome` -> bundled Chromium (no AI).

Use `msedge-dev` or `chrome-canary` for preview/experimental AI APIs
not yet available in stable channels.

## Headed mode requirement

**AI APIs require headed mode.** Headless Chromium silently fails for all
Browser Built-in AI APIs -- `window.ai`, `LanguageModel.create()`, and
related APIs return `undefined` or reject without error.

In `playwright.config.ts`:

```typescript
use: {
  headless: false, // REQUIRED for Built-in AI APIs
},
```

With `playwright-cli`, headed mode is the default -- no special flag
needed:

```bash
playwright-cli open --browser=msedge <url>
```

## AI-aware playwright.config.ts

When the app uses Browser Built-in AI APIs:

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
    headless: false, // REQUIRED for Built-in AI APIs
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'edge',
      use: {
        ...devices['Desktop Edge'],
        channel: 'msedge-dev',
        launchOptions: {
          args: ['--enable-features=AIPromptAPI', '--disable-features=OnDeviceModelPerformanceParams'],
          ignoreDefaultArgs: ['--disable-field-trial-config', '--disable-background-networking', '--disable-component-update'],
        },
      },
    },
  ],
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
  },
});
```

If Edge is unavailable, substitute Chrome:

```typescript
{
  name: 'chrome',
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chrome',
    launchOptions: {
      args: [
        '--enable-features=AIPromptAPI',
        '--disable-features=OnDeviceModelPerformanceParams',
      ],
      ignoreDefaultArgs: [
        '--disable-field-trial-config',
        '--disable-background-networking',
        '--disable-component-update',
      ],
    },
  },
},
```

## playwright-cli flags for AI testing

```bash
# Edge for Phi-4-mini access
playwright-cli open --browser=msedge <url>

# Edge Dev for experimental AI APIs
playwright-cli open --browser=msedge-dev <url>

# Chrome for Gemini Nano access
playwright-cli open --browser=chrome <url>

# Persistent profile (preserves AI model downloads across sessions)
playwright-cli open --browser=msedge --persistent <url>
```

**Persistent profiles** are recommended for AI testing. Some AI models
require a download step on first use. A persistent profile preserves the
downloaded model so subsequent sessions do not re-download.

## Diagnostic checklist for AI test failures

When tests involving AI features fail, check in order:

1. **Is the browser running headed?**
   - `headless: false` must be set in playwright.config.ts
   - playwright-cli always runs headed (no issue there)

2. **Is the correct browser channel set?**
   - Must be `msedge`, `msedge-dev`, `chrome`, or `chrome-canary`
   - Bundled Chromium (no `channel` property) has no AI API access

3. **Are the required launch args present?**
   - `--enable-features=AIPromptAPI` enables the Prompt API
   - `--disable-features=OnDeviceModelPerformanceParams` prevents
     performance gating that blocks AI on some hardware

4. **Are default args correctly excluded?**
   - `--disable-field-trial-config` must be excluded (disables AI trials)
   - `--disable-background-networking` must be excluded (AI needs network
     for model management)
   - `--disable-component-update` must be excluded (AI model downloads)

5. **Is the AI model downloaded?**
   - First run with a new profile requires model download (can take minutes)
   - Use `--persistent` profile to cache the model across sessions
   - Check `chrome://on-device-internals` (Chrome) or
     `edge://on-device-internals` (Edge) for model status

6. **Is the API available in this channel?**
   - Some APIs are only in dev/canary channels
   - Check the channel hierarchy table above

## When the app does NOT use AI APIs

If the app does not use Browser Built-in AI APIs, none of the above
applies. Use the standard configuration:

- `headless: true` (default)
- `channel: 'msedge'` (preferred) or `channel: 'chrome'`
- No special launch args needed
