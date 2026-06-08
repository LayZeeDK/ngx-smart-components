#!/usr/bin/env node
/**
 * Open Edge Canary, navigate to edge://flags, search for Aion/prerelease flag,
 * and print the exact internal flag name.
 */
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const DISABLE_WITHOUT_OPT_HINTS =
  '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion';

const context = await chromium.launchPersistentContext('.playwright-profiles/msedge-canary', {
  channel: 'msedge-canary',
  headless: false,
  args: [
    '--enable-features=AIPromptAPI,AIPromptAPIMultimodalInput,OnDeviceModelService',
    '--disable-gpu',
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
await page.goto('edge://flags');
await page.waitForTimeout(2000);

// Search for prerelease/aion/language model flags
const searchBox = await page.$('#search');
if (searchBox) {
  await searchBox.fill('prerelease');
  await page.waitForTimeout(1000);
  const flags = await page.evaluate(() => {
    const items = document.querySelectorAll('.experiment-name');
    return Array.from(items).map(el => ({
      name: el.textContent,
      id: el.closest('.experiment')?.id,
    }));
  });
  console.log('Flags matching "prerelease":');
  flags.forEach(f => console.log(' ', f.id, '|', f.name));

  await searchBox.fill('language model');
  await page.waitForTimeout(1000);
  const flags2 = await page.evaluate(() => {
    const items = document.querySelectorAll('.experiment-name');
    return Array.from(items).map(el => ({
      name: el.textContent.trim(),
      id: el.closest('.experiment')?.id,
    }));
  });
  console.log('\nFlags matching "language model":');
  flags2.forEach(f => console.log(' ', f.id, '|', f.name));
} else {
  console.log('Search box not found');
}

// Also check availability after our flags
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'LanguageModel undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error:' + e.message);
console.log('\nLanguageModel.availability():', av);

await context.close();
