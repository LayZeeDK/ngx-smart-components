#!/usr/bin/env node
/**
 * Verify that Edge Dev launches with correct AI flags and check availability.
 * Uses sleep-style polling every 30s for up to 15 minutes.
 */
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const fs = require('fs');
const path = require('path');
const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');
console.log('Config channel:', config.launchOptions?.channel);
console.log('Config userDataDir:', config.userDataDir);

// Seed Local State with Aion-enabling flags
const profileDir = config.userDataDir;
if (!fs.existsSync(profileDir)) fs.mkdirSync(profileDir, { recursive: true });
const localStatePath = path.join(profileDir, 'Local State');
const localState = {
  browser: {
    enabled_labs_experiments: [
      // Correct internal flag ID for "Enable prerelease on-device language model"
      // Scraped from edge://flags in Canary 150.0.4077.0
      'edge-llm-on-device-model-prerelease@1',
      'edge-llm-prompt-api-for-phi-mini@1',
      'edge-llm-on-device-model-performance-param@1',
      'edge-llm-on-device-model-debug-logs@1',
    ],
  },
  internal_only_uis_enabled: true,
};
fs.writeFileSync(localStatePath, JSON.stringify(localState, null, 2), 'utf8');
console.log('Seeded Local State with Aion flags');

// Remove ALL lock/singleton files that cause "Opening in existing session" error
function removeLocks(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      removeLocks(full);  // recurse into subdirs
    } else if (/LOCK|Singleton|lockfile/i.test(name)) {
      try { fs.unlinkSync(full); console.log('Removed lock:', full); } catch {}
    }
  }
}
removeLocks(config.userDataDir);

const context = await chromium.launchPersistentContext(
  config.userDataDir,
  config.launchOptions
);
const page = await context.newPage();
// Use Storybook iframe page -- simpler than the full manager, no HMR interference
await page.goto('http://127.0.0.1:4200/iframe.html');
await page.waitForTimeout(3000);

const ua = await page.evaluate(() => navigator.userAgent);
console.log('\nUser-Agent:', ua);
const isEdge = ua.includes('Edg/');
console.log('Is Edge Dev:', isEdge);

console.log('\nPolling availability every 30s (max 60 min)...');
const start = Date.now();
const MAX_MS = 60 * 60 * 1000;

while (Date.now() - start < MAX_MS) {
  const elapsed = Math.round((Date.now() - start) / 1000);
  const av = await page.evaluate(async () => {
    if (typeof LanguageModel === 'undefined') return 'undefined';
    return await LanguageModel.availability({
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
  }).catch(e => 'error:' + e.message);

  console.log(`[${elapsed}s] availability = ${av}`);

  if (av === 'available') {
    console.log('\nModel AVAILABLE! Running prompt test...');
    const result = await page.evaluate(async () => {
      const s = await LanguageModel.create({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
      const r = await s.prompt('Complete in 5 words: Thank you for cont');
      s.destroy();
      return r.substring(0, 80);
    }).catch(e => 'error:' + e.message);
    console.log('Prompt result:', result);
    await context.close();
    process.exit(0);
  }

  if (av === 'unavailable' || av === 'undefined') {
    console.log('Model unavailable/undefined. Exiting.');
    await context.close();
    process.exit(1);
  }

  if (av === 'downloadable') {
    // Wait for Edge component service to provision model files before calling create().
    // Calling create() when model files don't exist crashes the renderer immediately.
    const modelDir = path.join(config.userDataDir, 'EdgeLLMOnDeviceModel');
    let modelSize = 0;
    for (let i = 0; i < 20; i++) {  // wait up to 10 min (20 x 30s)
      try {
        const subdirs = fs.readdirSync(modelDir);
        for (const sub of subdirs) {
          const modelFile = path.join(modelDir, sub, 'model.onnx.data');
          if (fs.existsSync(modelFile)) {
            modelSize = fs.statSync(modelFile).size;
            break;
          }
        }
      } catch {}
      if (modelSize > 100 * 1024 * 1024) break;  // > 100 MB = model provisioned
      console.log(`[${Math.round((Date.now()-start)/1000)}s] waiting for model files... size: ${Math.round(modelSize/1024/1024)}MB`);
      await page.waitForTimeout(30000);
    }
    if (modelSize < 100 * 1024 * 1024) {
      console.log('Model files never appeared. Skipping create().');
      continue;
    }
    console.log(`[${Math.round((Date.now()-start)/1000)}s] Model files present (${Math.round(modelSize/1024/1024)}MB). Starting create()...`);
    // Trigger create() non-blocking -- store status in browser window variable
    // so Node.js can poll for progress without blocking the event loop.
    console.log('\nAion model DOWNLOADABLE -- starting non-blocking create()...');
    await page.evaluate(() => {
      window._createStatus = 'pending';
      window._createProgress = 0;
      window._createError = null;
      LanguageModel.create({
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
        monitor(m) {
          m.addEventListener('downloadprogress', e => {
            window._createProgress = Math.round(e.loaded * 100);
          });
        },
      }).then(session => {
        session.destroy();
        window._createStatus = 'done';
      }).catch(e => {
        window._createStatus = 'error';
        window._createError = e.message;
      });
    });

    // Poll create() status every 30s until done, error, or timeout
    const createStart = Date.now();
    const CREATE_TIMEOUT = 20 * 60 * 1000; // 20 min max for cold init
    while (Date.now() - createStart < CREATE_TIMEOUT) {
      await page.waitForTimeout(30000);
      const status = await page.evaluate(() => ({
        status: window._createStatus,
        progress: window._createProgress,
        error: window._createError,
      })).catch(() => ({ status: 'eval-error', progress: 0, error: 'page closed' }));

      const createElapsed = Math.round((Date.now() - createStart) / 1000);
      console.log(`[create ${createElapsed}s] status=${status.status} progress=${status.progress}%`);

      if (status.status === 'done') {
        console.log('create() succeeded! Re-checking availability...');
        break;
      }
      if (status.status === 'error' || status.status === 'eval-error') {
        console.log('create() failed:', status.error, '-- waiting 30s before retry');
        await page.waitForTimeout(30000);
        break;
      }
    }
    continue;  // re-check availability in next outer loop iteration
  }

  // downloading -- wait 30s then retry
  await page.waitForTimeout(30000);
}

console.log('Timeout. Last status: not available.');
await context.close();
process.exit(3);
