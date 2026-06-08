#!/usr/bin/env node
/**
 * Open Microsoft's Edge AI playground with the Aion model provisioned.
 * Uses check-edge-config approach but navigates to the MS playground.
 */
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { writeFileSync, existsSync, mkdirSync } = await import('fs');
const { join } = await import('path');

const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');

// Seed Local State
const profileDir = config.userDataDir;
if (!existsSync(profileDir)) mkdirSync(profileDir, { recursive: true });
const localState = {
  browser: { enabled_labs_experiments: [
    'edge-llm-on-device-model-prerelease@1',
    'edge-llm-prompt-api-for-phi-mini@1',
    'edge-llm-on-device-model-performance-param@1',
    'edge-llm-on-device-model-debug-logs@1',
  ]},
  internal_only_uis_enabled: true,
};
writeFileSync(join(profileDir, 'Local State'), JSON.stringify(localState, null, 2), 'utf8');

console.log('Launching Edge Canary with Aion flags...');
const context = await chromium.launchPersistentContext(profileDir, config.launchOptions);
const page = await context.newPage();

// Navigate to Microsoft's Edge AI playground
await page.goto('https://microsoftedge.github.io/Demos/built-in-ai/playgrounds/prompt-api/');
await page.waitForTimeout(5000);

// Check the status banner
const status = await page.evaluate(() => {
  const banner = document.querySelector('.status-message, .api-status, [class*="status"], [class*="Status"]');
  return banner?.textContent?.trim() || 'no status found';
}).catch(e => 'error: ' + e.message);
console.log('Page status:', status);

// Check LanguageModel availability
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error:' + e.message);
console.log('LanguageModel availability:', av);

// Poll for status every 30s
let lastStatus = av;
const start = Date.now();
while (Date.now() - start < 5 * 60 * 1000) {  // 5 min max
  await page.waitForTimeout(30000);
  const elapsed = Math.round((Date.now() - start) / 1000);
  const currentAv = await page.evaluate(async () => {
    if (typeof LanguageModel === 'undefined') return 'undefined';
    return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
  }).catch(e => 'browser-closed');

  console.log(`[${elapsed}s] availability = ${currentAv}`);

  if (currentAv === 'available') {
    console.log('AVAILABLE! Running test prompt...');
    const result = await page.evaluate(async () => {
      const s = await LanguageModel.create({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
      const r = await s.prompt('Complete: Thank you for');
      s.destroy();
      return r.substring(0, 80);
    }).catch(e => 'prompt error: ' + e.message);
    console.log('Prompt result:', result);
    await context.close();
    process.exit(0);
  }
  if (currentAv === 'browser-closed') {
    console.log('Browser closed unexpectedly');
    process.exit(1);
  }
}

console.log('Timeout: model not available in 5 minutes');
await context.close();
process.exit(3);
