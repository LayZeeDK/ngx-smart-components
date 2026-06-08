// Must be .cjs -- @storybook/test-runner reads this via require() regardless of project type.
// --disable-features string captured from Playwright 1.60.0; regenerate after upgrading Playwright:
//   node -e "const fs=require('fs');const c=fs.readFileSync('./node_modules/playwright-core/lib/coreBundle.js','utf8');const idx=c.indexOf('OptimizationHints');let start=c.lastIndexOf('[',idx);let end=c.indexOf(']',idx);const arr=c.substring(start,end+1);const items=arr.match(/\\\"([A-Za-z]+)\\\"/g).map(s=>s.replace(/\\\"/g,''));console.log('--disable-features='+items.join(','));"
module.exports = {
  browsers: ['chromium'],
  launchType: 'PERSISTENT',
  userDataDir: '.playwright-profiles/msedge-dev',
  launchOptions: {
    channel: 'msedge-dev',
    headless: false,
    args: [
      // Enable Aion-1.0-Instruct (CPU-only) + Phi-4-mini. AIPromptAPIMultimodalInput
      // and OnDeviceModelService route through the CPU model service, bypassing the
      // Phi-4-mini VRAM check that fails on Qualcomm Adreno (shared RAM).
      '--enable-features=AIPromptAPI,AIPromptAPIMultimodalInput,OnDeviceModelService,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
      // Force CPU-only inference -- skip Adreno WebGPU graph compilation
      '--disable-gpu',
      // Disable Edge-specific perf params AND re-add Playwright's defaults without OptimizationHints
      // in ONE flag (Chromium last-wins for duplicate --disable-features; do NOT split into two).
      '--disable-features=OnDeviceModelPerformanceParams,AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
    ],
    ignoreDefaultArgs: [
      // Playwright injects --disable-field-trial-config which blocks AI feature flag propagation
      '--disable-field-trial-config',
      // Playwright injects these networking/update flags -- remove them so the AI service can start
      '--disable-background-networking',
      '--disable-component-update',
      // Playwright injects this with OptimizationHints which disables the on-device model system
      // entirely; ignore it and re-add it without OptimizationHints in the args entry above
      '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
    ],
    timeout: 60000,
  },
};
