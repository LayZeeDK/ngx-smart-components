#!/usr/bin/env node
/**
 * Open Storybook in Edge Canary and keep browser alive for playwright-cli inspection.
 * Run: node scripts/open-storybook-canary.mjs
 * Then use playwright-cli to interact with the running browser.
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

console.log('Launching Edge Canary...');
const context = await chromium.launchPersistentContext(profileDir, config.launchOptions);
const page = await context.newPage();

await page.goto('http://127.0.0.1:4200/?path=/story/smarttextarea-realai--real-ai-suggestion');
await page.waitForTimeout(3000);

// Just check availability once
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error:' + e.message);
console.log('LanguageModel.availability (once):', av);

// Keep browser open for 10 minutes for playwright-cli inspection
console.log('Browser is open. Use playwright-cli attach to inspect.');
console.log('Waiting 10 minutes before closing...');
await page.waitForTimeout(10 * 60 * 1000);
await context.close();
