// Must be .cjs -- @storybook/test-runner reads this via require() regardless of project type.
// Edge Canary 150.0.4077.0+ with Aion-1.0-Instruct (CPU-only, no VRAM required).
// Provisioned via: node scripts/bootstrap-ai-model.mjs --browser msedge-canary --profile .playwright-profiles/msedge-canary
// --disable-features string captured from Playwright 1.60.0; regenerate after upgrading:
//   node -e "const fs=require('fs');const c=fs.readFileSync('./node_modules/playwright-core/lib/coreBundle.js','utf8');const idx=c.indexOf('OptimizationHints');let start=c.lastIndexOf('[',idx);let end=c.indexOf(']',idx);const arr=c.substring(start,end+1);const items=arr.match(/\\\"([A-Za-z]+)\\\"/g).map(s=>s.replace(/\\\"/g,''));console.log('--disable-features='+items.join(','));"
module.exports = {
  browsers: ['chromium'],
  launchType: 'PERSISTENT',
  userDataDir: '.playwright-profiles/msedge-canary',
  launchOptions: {
    channel: 'msedge-canary',
    headless: false,
    args: [
      // Enable Prompt API; Aion-1.0-Instruct activated via Local State flag
      // 'edge-llm-on-device-model-prerelease@1' seeded by bootstrap-ai-model.mjs.
      '--enable-features=AIPromptAPI,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
      // REQUIRED for model load: disabling GPU prevents Adreno GPU driver crash.
      // Empirically verified: without --disable-gpu, model init crashes at 0% (WebGPU driver crash).
      // With --disable-gpu: model stages via CPU, loads to 78% before renderer OOM.
      '--disable-gpu',
      // Disable WebGPU JS API to force ONNX Runtime CPU fallback path.
      '--disable-features=WebGPU,OnDeviceModelPerformanceParams,AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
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
