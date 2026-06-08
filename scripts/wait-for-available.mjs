#!/usr/bin/env node
/**
 * Open Edge Canary with Aion provisioned, call availability() ONCE,
 * then wait 10 minutes (Node.js timeout, not page.waitForTimeout),
 * then call availability() again to check if model auto-initialized.
 */
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const fs = require('fs');
const path = require('path');
const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');

const profileDir = config.userDataDir;
const localState = {
  browser: { enabled_labs_experiments: [
    'edge-llm-on-device-model-prerelease@1',
    'edge-llm-prompt-api-for-phi-mini@1',
    'edge-llm-on-device-model-performance-param@1',
    'edge-llm-on-device-model-debug-logs@1',
  ]},
  internal_only_uis_enabled: true,
};
fs.writeFileSync(path.join(profileDir, 'Local State'), JSON.stringify(localState, null, 2), 'utf8');

const context = await chromium.launchPersistentContext(profileDir, config.launchOptions);
const page = await context.newPage();
await page.goto('https://example.com');
await page.waitForTimeout(3000);

// Call availability() ONCE
const av1 = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error:' + e.message);
console.log('Initial availability (once):', av1);

if (av1 === 'available') {
  console.log('Already available! Running test prompt...');
  const r = await page.evaluate(async () => {
    const s = await LanguageModel.create({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
    const resp = await s.prompt('Complete in 5 words: Thank you for cont');
    s.destroy();
    return resp.substring(0, 80);
  }).catch(e => 'error: ' + e.message);
  console.log('Prompt result:', r);
  await context.close();
  process.exit(r.startsWith('error') ? 1 : 0);
}

// Wait using Node.js intervals (NOT page.waitForTimeout) to avoid renderer crash
console.log('Status: ' + av1 + '. Waiting 10 min with Node.js interval (no browser API calls)...');
const INTERVAL_MINS = 2;
const MAX_MINS = 10;
let waitedMins = 0;

while (waitedMins < MAX_MINS) {
  // Use Node.js setTimeout, not page API
  await new Promise(r => setTimeout(r, INTERVAL_MINS * 60 * 1000));
  waitedMins += INTERVAL_MINS;

  // Check if page is still alive
  const alive = await page.evaluate(() => 'alive').catch(() => 'dead');
  if (alive === 'dead') {
    console.log('Browser closed during wait. Model initialization crashed renderer.');
    process.exit(1);
  }

  console.log(`[${waitedMins}min] Browser alive. Checking availability...`);
  const av = await page.evaluate(async () => {
    if (typeof LanguageModel === 'undefined') return 'undefined';
    return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
  }).catch(e => 'error:' + e.message);
  console.log(`[${waitedMins}min] availability = ${av}`);

  if (av === 'available') {
    console.log('Model AVAILABLE! Running test prompt...');
    const r = await page.evaluate(async () => {
      const s = await LanguageModel.create({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
      const resp = await s.prompt('Complete in 5 words: Thank you for cont');
      s.destroy();
      return resp.substring(0, 80);
    }).catch(e => 'error: ' + e.message);
    console.log('Prompt result:', r);
    await context.close();
    process.exit(r.startsWith('error') ? 1 : 0);
  }
}

console.log(`${MAX_MINS} minutes elapsed. Model still not available.`);
await context.close();
process.exit(3);
