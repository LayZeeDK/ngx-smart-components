#!/usr/bin/env node
/**
 * Launch Edge Canary with Aion flags, then poll the profile directory
 * for model files without calling LanguageModel.create().
 * Edge should download the Aion component in the background.
 * Exit when model.onnx.data appears OR after 20 min timeout.
 */
import { chromium } from 'playwright';
import { createRequire } from 'module';
import { statSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
const require = createRequire(import.meta.url);

const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');
const profileDir = config.userDataDir;
const modelBase = join(profileDir, 'EdgeLLMOnDeviceModel');

// Seed Local State before launching
const fs = require('fs');
const path = require('path');
const localState = {
  browser: { enabled_labs_experiments: [
    'edge-llm-on-device-model-prerelease@1',
    'edge-llm-prompt-api-for-phi-mini@1',
    'edge-llm-on-device-model-performance-param@1',
    'edge-llm-on-device-model-debug-logs@1',
  ]},
  internal_only_uis_enabled: true,
};
fs.writeFileSync(join(profileDir, 'Local State'), JSON.stringify(localState, null, 2), 'utf8');
console.log('Seeded Local State. Launching Edge Canary...');

const context = await chromium.launchPersistentContext(profileDir, config.launchOptions);
const page = await context.newPage();
await page.goto('https://example.com');
await page.waitForTimeout(5000);

const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error:' + e.message);
console.log(`LanguageModel.availability: ${av}`);

if (av !== 'downloadable' && av !== 'downloading') {
  console.log('Model not in downloadable state -- exiting');
  await context.close();
  process.exit(1);
}

// Don't call create() -- let Edge download as a background component
console.log('NOT calling create(). Watching for model files...');
const start = Date.now();
const TIMEOUT = 20 * 60 * 1000;

function getModelSizeMB() {
  if (!existsSync(modelBase)) return 0;
  let total = 0;
  function walk(dir) {
    for (const f of readdirSync(dir)) {
      const full = join(dir, f);
      try {
        const s = statSync(full);
        if (s.isDirectory()) walk(full);
        else total += s.size;
      } catch {}
    }
  }
  walk(modelBase);
  return Math.round(total / 1024 / 1024);
}

while (Date.now() - start < TIMEOUT) {
  await new Promise(r => setTimeout(r, 60000));  // wait 1 min
  const sizeMB = getModelSizeMB();
  const elapsed = Math.round((Date.now() - start) / 60);
  console.log(`[${elapsed}min] EdgeLLMOnDeviceModel: ${sizeMB} MB`);
  if (sizeMB > 1000) {  // > 1 GB = model downloaded
    console.log('Model files provisioned! Exiting.');
    await context.close();
    process.exit(0);
  }
}

console.log('Timeout -- model not provisioned in 20 min');
await context.close();
process.exit(3);
