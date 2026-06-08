#!/usr/bin/env node
/**
 * Bootstrap the on-device AI model for a browser channel.
 *
 * Usage:
 *   node scripts/bootstrap-ai-model.mjs \
 *     --browser <chrome-beta|msedge-dev> \
 *     --profile <path> \
 *     [--timeout <ms>] \
 *     [--perf-param <number>] \
 *     [--headless] \
 *     [--disable-gpu] \
 *     [--extra-arg <flag>]
 */

import { chromium } from 'playwright';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Full playwright default --disable-features string WITH OptimizationHints (for ignoreDefaultArgs).
// Regenerate after upgrading playwright-core:
//   node -e "const fs=require('fs');const c=fs.readFileSync('./node_modules/playwright-core/lib/coreBundle.js','utf8');const idx=c.indexOf('OptimizationHints');let start=c.lastIndexOf('[',idx);let end=c.indexOf(']',idx);const arr=c.substring(start,end+1);const items=arr.match(/\\\"([A-Za-z]+)\\\"/g).map(s=>s.replace(/\\\"/g,''));console.log('--disable-features='+items.join(','));"
const PLAYWRIGHT_DISABLE_FEATURES_WITH_OPT_HINTS =
  '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion';

// Same string WITHOUT OptimizationHints (for args -- re-enable the on-device model system).
const DISABLE_FEATURES_WITHOUT_OPT_HINTS =
  '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion';

const AI_IGNORE_DEFAULT_ARGS = [
  PLAYWRIGHT_DISABLE_FEATURES_WITH_OPT_HINTS,
  '--disable-field-trial-config',
  '--disable-background-networking',
  '--disable-component-update',
];

// Blocklist for --extra-arg values (S1: reject flags that could escalate browser privileges)
const BLOCKED_ARG_PATTERNS = [
  /^--remote-debugging/,
  /^--no-sandbox/,
  /^--disable-web-security/,
  /^--js-flags/,
  /^--renderer-cmd-prefix/,
  /^--browser-subprocess-path/,
  /^--utility-cmd-prefix/,
  /^--gpu-launcher/,
];

function validateExtraArg(arg) {
  for (const pattern of BLOCKED_ARG_PATTERNS) {
    if (pattern.test(arg)) {
      throw new Error(
        `Disallowed --extra-arg value: "${arg}". The following flag patterns are not permitted: ` +
          `--remote-debugging-*, --no-sandbox, --disable-web-security, --js-flags, ` +
          `--renderer-cmd-prefix, --browser-subprocess-path, --utility-cmd-prefix, --gpu-launcher.`,
      );
    }
  }

  return arg;
}

function seedLocalState(profileDir, flags) {
  if (!fs.existsSync(profileDir)) {
    fs.mkdirSync(profileDir, { recursive: true });
  }

  const localStatePath = path.join(profileDir, 'Local State');
  const localState = {
    browser: {
      enabled_labs_experiments: flags,
    },
    internal_only_uis_enabled: true,
  };

  fs.writeFileSync(localStatePath, JSON.stringify(localState, null, 2), 'utf8');
}

const BROWSER_CONFIGS = {
  'msedge-canary': {
    channel: 'msedge-canary',
    // on-device-internals shows Foundational Model state + perf class (better signal than edge://gpu).
    gpuPage: 'edge://on-device-internals',
    args: [
      // Aion-1.0-Instruct (CPU-only): available from 150.0.4070+.
      // Do NOT add --disable-features here: disabling OnDeviceModelPerformanceParams would
      // override the BypassPerfRequirement flag (@2), and disabling OptimizationHints (handled
      // via AI_IGNORE_DEFAULT_ARGS) would break model-criteria registration.
      '--enable-features=AIPromptAPI,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
    ],
    flags: [
      // "Enable prerelease on-device language model" -- swaps backing model to Aion-1.0-Instruct.
      'edge-llm-on-device-model-prerelease@1',
      // Keep Phi-4-mini flag -- it gates the Prompt API surface; Aion flag overrides the model.
      'edge-llm-prompt-api-for-phi-mini@1',
      // @2 = "Enabled BypassPerfRequirement" -> compatible_on_device_performance_classes=*.
      // This skips the device-perf-class gate the Adreno X1-85 ("Very Low") fails. @1 is NOT enough.
      'edge-llm-on-device-model-performance-param@2',
      'edge-llm-on-device-model-debug-logs@1',
    ],
  },
  'chrome-beta': {
    channel: 'chrome-beta',
    gpuPage: 'chrome://gpu',
    args: [
      '--enable-features=OptimizationGuideOnDeviceModel,PromptAPIForGeminiNano,AISummarizationAPI,AIWriterAPI,AIRewriterAPI,TranslationAPI,LanguageDetectionAPI,AIProofreadingAPI',
      DISABLE_FEATURES_WITHOUT_OPT_HINTS,
    ],
    flags: [
      'optimization-guide-on-device-model@1',
      'prompt-api-for-gemini-nano@1',
    ],
  },
  'msedge-dev': {
    channel: 'msedge-dev',
    gpuPage: 'edge://gpu',
    args: [
      // Enable Aion-1.0-Instruct (CPU-only) alongside Phi-4-mini.
      // AIPromptAPIMultimodalInput + OnDeviceModelService route through CPU service,
      // bypassing the Phi-4-mini VRAM check that fails on Qualcomm Adreno (shared RAM).
      '--enable-features=AIPromptAPI,AIPromptAPIMultimodalInput,OnDeviceModelService,AISummarizationAPI,AIWriterAPI,AIRewriterAPI',
      `--disable-features=OnDeviceModelPerformanceParams,${DISABLE_FEATURES_WITHOUT_OPT_HINTS.replace('--disable-features=', '')}`,
    ],
    flags: [
      // Aion-1.0-Instruct (CPU-only; no VRAM requirement) -- available in 150.0.4070+.
      // Silently ignored on earlier builds; try it anyway.
      'edge-prerelease-on-device-language-model@1',
      'edge-llm-prompt-api-for-phi-mini@1',
      'edge-llm-on-device-model-performance-param@1',
      'edge-llm-on-device-model-debug-logs@1',
    ],
  },
};

async function main() {
  const { values } = parseArgs({
    options: {
      browser: { type: 'string' },
      profile: { type: 'string' },
      timeout: { type: 'string', default: '600000' },
      'perf-param': { type: 'string' },
      headless: { type: 'boolean', default: false },
      'disable-gpu': { type: 'boolean', default: false },
      'extra-arg': { type: 'string', multiple: true, default: [] },
    },
  });

  const browser = values['browser'];
  const profileDir = values['profile'];
  const timeout = parseInt(values['timeout'], 10);
  const extraArgs = (values['extra-arg'] ?? []).map(validateExtraArg);

  if (!browser || !BROWSER_CONFIGS[browser]) {
    console.error(
      `Error: --browser must be one of: ${Object.keys(BROWSER_CONFIGS).join(', ')}`,
    );
    process.exit(1);
  }

  if (!profileDir) {
    console.error('Error: --profile is required');
    process.exit(1);
  }

  const resolvedProfile = path.resolve(profileDir);
  const allowedBase = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '.playwright-profiles',
  );

  if (
    !resolvedProfile.startsWith(allowedBase + path.sep) &&
    resolvedProfile !== allowedBase
  ) {
    console.error(
      `Error: --profile must be under .playwright-profiles/. Got: ${profileDir}`,
    );
    process.exit(1);
  }

  if (values['perf-param'] !== undefined) {
    if (!/^\d+$/.test(values['perf-param'])) {
      console.error(
        `Error: --perf-param must be a non-negative integer with no leading zeros. Got: ${values['perf-param']}`,
      );
      process.exit(1);
    }
  }

  const config = BROWSER_CONFIGS[browser];

  console.log(`Seeding Local State for ${browser} at ${profileDir}...`);
  seedLocalState(profileDir, config.flags);

  const launchArgs = [...config.args, ...extraArgs];

  if (values['perf-param'] !== undefined) {
    launchArgs.push(
      `--edge-llm-on-device-model-performance-param=${values['perf-param']}`,
    );
  }

  if (values['disable-gpu']) {
    launchArgs.push('--disable-gpu');
  }

  console.log(
    `Launching ${browser} with persistent context at ${profileDir}...`,
  );

  const context = await chromium.launchPersistentContext(profileDir, {
    channel: config.channel,
    headless: values['headless'],
    args: launchArgs,
    ignoreDefaultArgs: AI_IGNORE_DEFAULT_ARGS,
    timeout,
  });

  const page = await context.newPage();

  try {
    console.log(`Navigating to ${config.gpuPage}...`);
    await page.goto(config.gpuPage);

    console.log('Checking LanguageModel availability...');
    const availability = await page.evaluate(async () => {
      if (typeof LanguageModel === 'undefined') {
        return 'unavailable';
      }

      return await LanguageModel.availability();
    });

    console.log(`LanguageModel availability: ${availability}`);

    if (availability === 'unavailable') {
      console.error(
        'Error: LanguageModel API is unavailable. Check browser flags and channel.',
      );
      process.exitCode = 1;
      return;
    }

    if (availability === 'downloadable' || availability === 'downloading') {
      console.log('Triggering model download via LanguageModel.create()...');
      await page.evaluate(async () => {
        const session = await LanguageModel.create({
          monitor(monitor) {
            monitor.addEventListener('downloadprogress', (e) => {
              console.log(`Download progress: ${e.loaded}/${e.total}`);
            });
          },
        });
        session.destroy();
      });
      console.log('Model download complete.');
    } else {
      console.log('Model already available -- no download needed.');
    }
  } finally {
    await context.close();
  }
}

main().catch((err) => {
  console.error('Bootstrap failed:', err);
  process.exit(1);
});
