#!/usr/bin/env node
/**
 * Start Edge Canary WITHOUT model files, wait for model to download (5 min),
 * then wait ANOTHER 10 minutes for it to initialize WITHOUT calling availability(),
 * then check availability once and run create() if available.
 */
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const fs = require('fs');
const path = require('path');
const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');

const profileDir = config.userDataDir;
const modelBase = path.join(profileDir, 'EdgeLLMOnDeviceModel');

// Seed Local State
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

console.log('Launching Edge Canary...');
const context = await chromium.launchPersistentContext(profileDir, config.launchOptions);
const page = await context.newPage();
await page.goto('https://example.com');
await page.waitForTimeout(5000);

// Call availability() ONCE
const av1 = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability();  // No expectedOutputs -- avoids crash trigger
}).catch(e => 'error:' + e.message);
console.log('Initial availability:', av1);

if (av1 === 'available') {
  console.log('Already available!');
  const r = await page.evaluate(async () => {
    const s = await LanguageModel.create({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
    const t = await s.prompt('Complete in 5 words: Thank you for cont');
    s.destroy();
    return t.substring(0, 80);
  });
  console.log('SUCCESS:', r);
  await context.close();
  process.exit(0);
}

// Phase 1: Wait for model files to appear (5+ min) using Node.js setTimeout
console.log('Waiting for model files to download (up to 10 min, no browser API calls)...');
const downloadStart = Date.now();
let filesAppeared = false;
while (Date.now() - downloadStart < 10 * 60 * 1000) {
  await new Promise(r => setTimeout(r, 60000));
  const alive = await page.evaluate(() => 'alive').catch(() => 'dead');
  if (alive === 'dead') { console.log('Browser crashed during download wait'); process.exit(1); }
  const sizeMB = await new Promise(r => {
    let total = 0;
    function walk(d) { try { for (const f of fs.readdirSync(d)) { const p = path.join(d,f); const s = fs.statSync(p); if(s.isDirectory()) walk(p); else total+=s.size; } } catch {} }
    if (fs.existsSync(modelBase)) walk(modelBase);
    r(Math.round(total/1024/1024));
  });
  const elapsed = Math.round((Date.now() - downloadStart) / 60000);
  console.log(`[${elapsed}min] Model size: ${sizeMB} MB, Browser: alive`);
  if (sizeMB > 1000) { filesAppeared = true; console.log('Model files downloaded!'); break; }
}

if (!filesAppeared) { console.log('Model files did not appear in 10 min'); await context.close(); process.exit(3); }

// Phase 2: Wait ANOTHER 10 min for background initialization WITHOUT calling availability()
console.log('Waiting 10 more minutes for model to initialize in background...');
const initStart = Date.now();
while (Date.now() - initStart < 10 * 60 * 1000) {
  await new Promise(r => setTimeout(r, 2 * 60 * 1000));
  const alive = await page.evaluate(() => 'alive').catch(() => 'dead');
  const elapsed = Math.round((Date.now() - initStart) / 60000);
  console.log(`[${elapsed}min post-download] Browser: ${alive}`);
  if (alive === 'dead') { console.log('Browser crashed during init wait'); process.exit(1); }
}

// Phase 3: Check availability ONCE after long wait
console.log('Checking availability after extended wait...');
const av2 = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability();  // No expectedOutputs -- avoids crash trigger
}).catch(e => 'error:' + e.message);
console.log('Availability after wait:', av2);

if (av2 === 'available') {
  console.log('AVAILABLE! Running test...');
  const r = await page.evaluate(async () => {
    const s = await LanguageModel.create({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
    const t = await s.prompt('Complete in 5 words: Thank you for cont');
    s.destroy();
    return t.substring(0, 80);
  }).catch(e => 'error: ' + e.message);
  console.log('Result:', r);
  await context.close();
  process.exit(r.startsWith('error') ? 1 : 0);
}

console.log('Still not available after 20 min. Exiting.');
await context.close();
process.exit(3);
