#!/usr/bin/env node
/**
 * Probe Edge Canary for Aion-1.0-Instruct availability.
 * Auto-retries on crash. Polls every 30s. 60-min overall timeout.
 * Strategy: ONLY check availability(). Don't call create() until available.
 * When downloading, the model downloads in Edge's background service.
 * Once available, call create() + prompt to verify.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const fs = require('fs');
const path = require('path');

const PROFILE_DIR = '.playwright-profiles/msedge-canary';
const OVERALL_TIMEOUT_MS = 60 * 60 * 1000;  // 60 min

// Seed Local State with Aion-enabling flags
if (!fs.existsSync(PROFILE_DIR)) fs.mkdirSync(PROFILE_DIR, { recursive: true });
const localState = {
  browser: {
    enabled_labs_experiments: [
      'edge-llm-on-device-model-prerelease@1',
      'edge-llm-prompt-api-for-phi-mini@1',
      'edge-llm-on-device-model-performance-param@1',
      'edge-llm-on-device-model-debug-logs@1',
    ],
  },
  internal_only_uis_enabled: true,
};
fs.writeFileSync(path.join(PROFILE_DIR, 'Local State'), JSON.stringify(localState, null, 2), 'utf8');
console.log('Seeded Local State with Aion flags');

function removeLocks(dir) {
  if (!fs.existsSync(dir)) return;
  try {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      try {
        if (fs.statSync(full).isDirectory()) removeLocks(full);
        else if (/LOCK|Singleton|lockfile/i.test(name)) fs.unlinkSync(full);
      } catch {}
    }
  } catch {}
}

function killEdgeCanary() {
  try {
    execSync(`Get-CimInstance Win32_Process -Filter "name='msedge.exe'" | Where-Object { $_.ExecutablePath -like "*SxS*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`, { shell: 'powershell.exe' });
  } catch {}
}

const LAUNCH_OPTS = {
  channel: 'msedge-canary',
  headless: false,
  args: [
    '--enable-features=AIPromptAPI,AISummarizationAPI,AIWriterAPI,AIRewriterAPI,Vulkan,WebGPU',
    '--enable-unsafe-webgpu',
    '--disable-features=OnDeviceModelPerformanceParams,AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
  ],
  ignoreDefaultArgs: [
    '--disable-field-trial-config',
    '--disable-background-networking',
    '--disable-component-update',
    '--enable-unsafe-swiftshader',
    '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
  ],
  timeout: 60000,
};

const overallStart = Date.now();
let attempt = 0;
let lastAvailability = 'unknown';

while (Date.now() - overallStart < OVERALL_TIMEOUT_MS) {
  attempt++;
  const elapsedMin = Math.round((Date.now() - overallStart) / 60000);
  console.log(`\n=== Attempt ${attempt} [${elapsedMin}min elapsed] lastAv=${lastAvailability} ===`);

  killEdgeCanary();
  await new Promise(r => setTimeout(r, 3000));
  removeLocks(PROFILE_DIR);

  let context, page;
  try {
    context = await chromium.launchPersistentContext(PROFILE_DIR, LAUNCH_OPTS);
    page = await context.newPage();
    await page.goto('http://127.0.0.1:4200/index.json');
    await page.waitForTimeout(5000);
  } catch (e) {
    console.log(`Launch failed: ${e.message.substring(0, 80)}`);
    await new Promise(r => setTimeout(r, 10000));
    continue;
  }

  // Poll availability every 30s -- don't call create() until available
  // The model downloads via Edge's background service when availability=downloading
  let sessionAlive = true;
  for (let i = 0; i < 20 && sessionAlive; i++) {  // 20 x 30s = 10 min max per session
    const av = await page.evaluate(async () => {
      if (typeof LanguageModel === 'undefined') return 'undefined';
      return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
    }).catch(e => { sessionAlive = false; return 'closed'; });

    const sessionElapsed = i * 30;
    console.log(`[session ${sessionElapsed}s] availability = ${av}`);
    lastAvailability = av;

    if (av === 'available') {
      console.log('\nMODEL AVAILABLE! Running prompt test...');
      const result = await page.evaluate(async () => {
        const s = await LanguageModel.create({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
        const r = await s.prompt('Complete in 5 words: Thank you for cont');
        s.destroy();
        return r.substring(0, 80);
      }).catch(e => 'prompt-error:' + e.message);
      console.log('Prompt result:', result);
      await context.close().catch(() => {});
      process.exit(result.startsWith('prompt-error') ? 2 : 0);
    }

    if (av === 'unavailable' || av === 'undefined' || av === 'closed') {
      console.log('Unavailable/closed. Breaking session.');
      sessionAlive = false;
      break;
    }

    // downloadable or downloading -- wait and poll again
    const closed = await page.waitForTimeout(30000).then(() => false).catch(() => true);
    if (closed) { sessionAlive = false; console.log('Page closed.'); }
  }

  await context.close().catch(() => {});
  await new Promise(r => setTimeout(r, 5000));
}

console.log(`Overall timeout. Last availability: ${lastAvailability}`);
process.exit(3);
