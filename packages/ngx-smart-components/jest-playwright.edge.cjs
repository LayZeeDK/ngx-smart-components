// Must be .cjs -- @storybook/test-runner reads this via require() regardless of project type.
// --disable-features string captured from Playwright 1.59.1; regenerate after upgrading Playwright:
//   node -e "const m=require('./node_modules/playwright-core/lib/server/chromium/chromiumSwitches');console.log(m.chromiumSwitches().find(s=>s.startsWith('--disable-features=')))")
module.exports = {
  browsers: ['chromium'],
  launchType: 'PERSISTENT',
  userDataDir: '.playwright-profiles/msedge-dev',
  launchOptions: {
    channel: 'msedge-dev',
    headless: false,
    args: [
      // Edge Dev: enable all 4 supported Edge AI APIs
      '--enable-features=AIPromptAPI,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
      // Disable Edge-specific perf params AND re-add Playwright's defaults without OptimizationHints
      // in ONE flag (Chromium last-wins for duplicate --disable-features; do NOT split into two).
      '--disable-features=OnDeviceModelPerformanceParams,AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument',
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
