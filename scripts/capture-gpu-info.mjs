#!/usr/bin/env node
// Capture edge://gpu info before deleting model files
import { chromium } from 'playwright';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');

const context = await chromium.launchPersistentContext(config.userDataDir, config.launchOptions);
const page = await context.newPage();
await page.goto('chrome://gpu');
await page.waitForTimeout(3000);
const gpuText = await page.evaluate(() => document.body.innerText.substring(0, 3000));
console.log('=== chrome://gpu ===');
console.log(gpuText.substring(0, 2000));
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error:' + e.message);
console.log('\nLanguageModel.availability():', av);
await context.close();
