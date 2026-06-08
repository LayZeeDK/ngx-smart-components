// Must be .cjs -- @storybook/test-runner reads this via require() regardless of project type.
// Edge Canary 150.0.4077.0+ with Aion-1.0-Instruct.
// Model provisioned via: node scripts/watch-aion-provision.mjs (DO NOT add Vulkan/WebGPU flags
// during provisioning -- they prevent model download. Add them ONLY for actual test runs.)
// --disable-features string captured from Playwright 1.60.0.
module.exports = {
  browsers: ['chromium'],
  launchType: 'PERSISTENT',
  userDataDir: '.playwright-profiles/msedge-test-full',
  launchOptions: {
    channel: 'msedge-canary',
    headless: false,
    args: [
      // Enable Prompt API; Aion-1.0-Instruct activated via Local State flag
      '--enable-features=AIPromptAPI,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
      // Re-add Playwright defaults without OptimizationHints + Edge-specific disables
      '--disable-features=OnDeviceModelPerformanceParams,AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
    ],
    ignoreDefaultArgs: [
      '--disable-field-trial-config',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
    ],
    timeout: 60000,
  },
};
