// Must be .cjs -- @storybook/test-runner reads this via require() regardless of project type.
// --disable-features string captured from Playwright 1.60.0; regenerate after upgrading Playwright:
//   node -e "const fs=require('fs');const c=fs.readFileSync('./node_modules/playwright-core/lib/coreBundle.js','utf8');const idx=c.indexOf('OptimizationHints');let start=c.lastIndexOf('[',idx);let end=c.indexOf(']',idx);const arr=c.substring(start,end+1);const items=arr.match(/\\\"([A-Za-z]+)\\\"/g).map(s=>s.replace(/\\\"/g,''));console.log('--disable-features='+items.join(','));"
module.exports = {
  browsers: ['chromium'],
  launchType: 'PERSISTENT',
  userDataDir: '.playwright-profiles/chrome-beta',
  launchOptions: {
    channel: 'chrome-beta',
    headless: false,
    args: [
      // Chrome Beta: enable all 7 Chrome AI APIs
      '--enable-features=OptimizationGuideOnDeviceModel,PromptAPIForGeminiNano,AISummarizationAPI,AIWriterAPI,AIRewriterAPI,TranslationAPI,LanguageDetectionAPI,AIProofreadingAPI',
      // Re-add Playwright's default --disable-features without OptimizationHints.
      // Chrome does not need OnDeviceModelPerformanceParams (Edge-specific).
      '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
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
