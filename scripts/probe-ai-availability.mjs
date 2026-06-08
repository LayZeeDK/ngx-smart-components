#!/usr/bin/env node
/**
 * Probe LanguageModel availability every 10s until 'available' or timeout.
 * If 'downloadable', calls create() with a 60s timeout and retries.
 *
 * Usage:
 *   node scripts/probe-ai-availability.mjs --browser msedge-dev --profile .playwright-profiles/msedge-dev [--timeout 3600000]
 */

import { chromium } from 'playwright';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    browser: { type: 'string', default: 'msedge-dev' },
    profile: { type: 'string', default: '.playwright-profiles/msedge-dev' },
    timeout: { type: 'string', default: '1800000' }, // 30 min max
    interval: { type: 'string', default: '10000' },  // probe every 10s
  },
});

const TIMEOUT_MS = parseInt(values.timeout, 10);
const INTERVAL_MS = parseInt(values.interval, 10);
const start = Date.now();

function elapsed() {
  return Math.round((Date.now() - start) / 1000) + 's';
}

const DISABLE_WITHOUT_OPT_HINTS =
  '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion';

const channelConfigs = {
  'msedge-dev': {
    channel: 'msedge-dev',
    args: [
      '--enable-features=AIPromptAPI,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
      `--disable-features=OnDeviceModelPerformanceParams,${DISABLE_WITHOUT_OPT_HINTS.replace('--disable-features=', '')}`,
    ],
  },
  'chrome-beta': {
    channel: 'chrome-beta',
    args: [
      '--enable-features=OptimizationGuideOnDeviceModel,PromptAPIForGeminiNano,AISummarizationAPI,AIWriterAPI,AIRewriterAPI,TranslationAPI,LanguageDetectionAPI',
      DISABLE_WITHOUT_OPT_HINTS,
    ],
  },
};

const cfg = channelConfigs[values.browser];
if (!cfg) { console.error('Unknown browser:', values.browser); process.exit(1); }

console.log(`[${elapsed()}] Launching ${values.browser} (profile: ${values.profile})...`);

const context = await chromium.launchPersistentContext(values.profile, {
  channel: cfg.channel,
  headless: false,
  args: cfg.args,
  ignoreDefaultArgs: [
    '--disable-field-trial-config',
    '--disable-background-networking',
    '--disable-component-update',
    `--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion`,
  ],
  timeout: 30000,
});

const page = await context.newPage();
await page.goto('edge://gpu');
await page.waitForTimeout(2000);

console.log(`[${elapsed()}] Probing LanguageModel availability every ${INTERVAL_MS / 1000}s (timeout ${TIMEOUT_MS / 1000}s)...`);

let attempt = 0;
while (Date.now() - start < TIMEOUT_MS) {
  attempt++;
  const av = await page.evaluate(async () => {
    try {
      if (typeof LanguageModel === 'undefined') return 'undefined';
      return await LanguageModel.availability({
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      });
    } catch (e) { return 'error:' + e.message; }
  }).catch(e => 'eval-error:' + e.message);

  console.log(`[${elapsed()}] attempt ${attempt}: availability = ${av}`);

  if (av === 'available') {
    console.log(`[${elapsed()}] Model is AVAILABLE. Testing create() + prompt...`);
    const testResult = await page.evaluate(async () => {
      try {
        const session = await LanguageModel.create({
          expectedOutputs: [{ type: 'text', languages: ['en'] }],
        });
        const response = await session.prompt('Complete in 5 words: Thank you for cont');
        session.destroy();
        return { ok: true, response: response.substring(0, 80) };
      } catch (e) { return { ok: false, error: e.message }; }
    }, undefined, { timeout: 60000 }).catch(e => ({ ok: false, error: e.message }));

    console.log(`[${elapsed()}] Prompt test:`, JSON.stringify(testResult));
    await context.close();
    process.exit(testResult.ok ? 0 : 2);
  }

  if (av === 'unavailable') {
    console.log(`[${elapsed()}] UNAVAILABLE -- device not supported. Exiting.`);
    await context.close();
    process.exit(1);
  }

  // downloadable or downloading -- wait and retry
  await page.waitForTimeout(INTERVAL_MS);
}

console.log(`[${elapsed()}] TIMEOUT after ${TIMEOUT_MS / 1000}s. Last status: ${values.browser} not yet available.`);
await context.close();
process.exit(3);
