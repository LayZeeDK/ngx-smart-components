#!/usr/bin/env node
/**
 * Directly test LanguageModel.create() regardless of availability state.
 * Uses a 120s timeout for create() to handle slow NPU compilation.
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
// Built-in AI APIs require a navigated page -- about:blank returns undefined
await page.goto('edge://on-device-internals');
await page.waitForTimeout(3000);

console.log('Checking availability...');
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
});
console.log('availability =', av);

console.log('Trying create() directly (120s timeout for NPU compilation)...');
const t0 = Date.now();
// Set default timeout on the page for long evaluate calls
page.setDefaultTimeout(120000);
const result = await page.evaluate(async () => {
  try {
    const session = await LanguageModel.create({
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
      monitor(m) {
        m.addEventListener('downloadprogress', e => {
          console.log(`progress: ${Math.round(e.loaded * 100)}%`);
        });
      },
    });
    const r = await session.prompt('Complete in 5 words: Thank you for cont');
    session.destroy();
    return { ok: true, response: r.substring(0, 80) };
  } catch (e) {
    return { ok: false, error: e.message, stack: e.stack?.split('\n')[0] };
  }
}).catch(e => ({ ok: false, error: 'evaluate timeout: ' + e.message }));

console.log(`create() completed in ${Math.round((Date.now()-t0)/1000)}s`);
console.log('Result:', JSON.stringify(result));
await context.close();
process.exit(result.ok ? 0 : 1);
