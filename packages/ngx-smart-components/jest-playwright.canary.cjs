// Must be .cjs -- @storybook/test-runner reads this via require() regardless of project type.
// Edge Canary 150.0.4070+ with Aion-1.0-Instruct (CPU inference) -- the only on-device
// model that runs on a low/no-GPU Snapdragon X Elite (Adreno X1-85, shared RAM).
//
// PROVEN-WORKING launch recipe (verified 2026-06-08 via playwright-cli headed:
// availability()==='available', prompt() returned a real Aion completion in ~2.5s).
// Three things MUST hold together:
//   1. Local State enables edge-llm-on-device-model-performance-param@2
//      ("Enabled BypassPerfRequirement" -> compatible_on_device_performance_classes=*),
//      which skips the device-perf-class gate this hardware fails. (@1 is NOT enough.)
//   2. OptimizationHints must NOT be disabled. Playwright's default args disable it;
//      it is the optimization-guide machinery that computes the foundational-model
//      criteria and registers the model. Disabled => availability() stuck 'unavailable'.
//      We strip Playwright's default --disable-features=... via ignoreDefaultArgs.
//   3. OnDeviceModelPerformanceParams must NOT be disabled -- the BypassPerfRequirement
//      flag rides on it. (The prior configs disabled it in args, overriding the @2 flag.)
// The model weights (~1440MB) live under the profile's EdgeLLMOnDeviceModel/ dir; the
// profile is primed via: node scripts/bootstrap-ai-model.mjs --browser msedge-canary
//   --profile .playwright-profiles/msedge-canary
//
// Regenerate the --disable-features string below after upgrading Playwright:
//   node -e "const fs=require('fs');const c=fs.readFileSync('./node_modules/playwright-core/lib/coreBundle.js','utf8');const idx=c.indexOf('OptimizationHints');let start=c.lastIndexOf('[',idx);let end=c.indexOf(']',idx);const arr=c.substring(start,end+1);const items=arr.match(/\"([A-Za-z]+)\"/g).map(s=>s.replace(/\"/g,''));console.log('--disable-features='+items.join(','));"
module.exports = {
  browsers: ['chromium'],
  launchType: 'PERSISTENT',
  userDataDir: '.playwright-profiles/msedge-canary',
  launchOptions: {
    channel: 'msedge-canary',
    headless: false,
    args: [
      // Expose the Prompt API surface. Do NOT add --disable-features here: disabling
      // OnDeviceModelPerformanceParams would override the BypassPerfRequirement flag,
      // and disabling OptimizationHints would break model-criteria registration.
      '--enable-features=AIPromptAPI,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
    ],
    ignoreDefaultArgs: [
      // Playwright injects --disable-field-trial-config which blocks AI flag propagation.
      '--disable-field-trial-config',
      // Removed so the optimization-guide service can fetch criteria / supplementary models.
      '--disable-background-networking',
      '--disable-component-update',
      // Playwright's default --disable-features INCLUDES OptimizationHints, which disables
      // the on-device model system entirely. Strip the whole default arg so OptimizationHints
      // (and OnDeviceModelPerformanceParams) stay enabled.
      '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
    ],
    timeout: 60000,
  },
};
