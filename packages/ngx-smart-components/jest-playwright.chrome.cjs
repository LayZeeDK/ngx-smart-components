// Must be .cjs -- @storybook/test-runner reads this via require() regardless of project type.
// --disable-features string captured from Playwright 1.59.1; regenerate after upgrading Playwright:
//   node -e "const m=require('./node_modules/playwright-core/lib/server/chromium/chromiumSwitches');console.log(m.chromiumSwitches().find(s=>s.startsWith('--disable-features=')))")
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
      '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument',
    ],
    ignoreDefaultArgs: [
      // Playwright injects --disable-field-trial-config which blocks AI feature flag propagation
      '--disable-field-trial-config',
      // Playwright injects these networking/update flags -- remove them so the AI service can start
      '--disable-background-networking',
      '--disable-component-update',
      // Playwright injects this with OptimizationHints which disables the on-device model system
      // entirely; ignore it and re-add it without OptimizationHints in the args entry above
      '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints',
    ],
    timeout: 60000,
  },
};
