#!/usr/bin/env node
// Quick one-shot availability check using a NEW browser instance (no profile lock conflict)
// Opens a temporary context, checks availability, and exits immediately.
import { chromium } from 'playwright';

const DISABLE_WITHOUT_OPT_HINTS =
  '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion';

// Use a temp profile so it doesn't conflict with the bootstrap's locked profile
const context = await chromium.launchPersistentContext('.playwright-profiles/msedge-dev-check', {
  channel: 'msedge-dev',
  headless: false,
  args: [
    '--enable-features=AIPromptAPI',
    `--disable-features=OnDeviceModelPerformanceParams,${DISABLE_WITHOUT_OPT_HINTS.replace('--disable-features=', '')}`,
  ],
  ignoreDefaultArgs: [
    '--disable-field-trial-config',
    '--disable-background-networking',
    '--disable-component-update',
    `--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion`,
  ],
  timeout: 15000,
});

const page = await context.newPage();
await page.goto('edge://gpu');
await page.waitForTimeout(2000);

const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error:' + e.message);

console.log(new Date().toISOString(), 'availability =', av);
await context.close();
