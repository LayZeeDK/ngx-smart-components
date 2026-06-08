#!/usr/bin/env node
/**
 * Open edge://on-device-internals and extract model status information.
 */
import { chromium } from 'playwright';

const DISABLE_WITHOUT_OPT_HINTS =
  '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion';

const context = await chromium.launchPersistentContext('.playwright-profiles/msedge-dev', {
  channel: 'msedge-dev',
  headless: false,
  args: [
    '--enable-features=AIPromptAPI,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
    `--disable-features=OnDeviceModelPerformanceParams,${DISABLE_WITHOUT_OPT_HINTS.replace('--disable-features=', '')}`,
  ],
  ignoreDefaultArgs: [
    '--disable-field-trial-config',
    '--disable-background-networking',
    '--disable-component-update',
    `--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion`,
  ],
  timeout: 30000,
});

const page = await context.newPage();

// Check on-device internals
await page.goto('edge://on-device-internals');
await page.waitForTimeout(4000);

const internals = await page.evaluate(() => document.body.innerText.substring(0, 3000));
console.log('=== edge://on-device-internals ===');
console.log(internals);

// Check availability
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'LanguageModel undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error: ' + e.message);
console.log('\n=== LanguageModel.availability() ===', av);

// Click Model Status tab
try {
  await page.click('[data-tabid="modelstatus"]', { timeout: 2000 }).catch(() => {});
  await page.getByRole('tab', { name: /Model Status/i }).click({ timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(2000);
  const modelStatus = await page.evaluate(() => document.body.innerText.substring(0, 2000));
  console.log('\n=== Model Status tab ===');
  console.log(modelStatus);
} catch(e) { console.log('Could not get model status tab:', e.message); }

await context.close();
