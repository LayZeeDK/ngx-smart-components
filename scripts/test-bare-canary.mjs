#!/usr/bin/env node
// Test bare Edge Canary launch without AI flags
import { chromium } from 'playwright';

const context = await chromium.launchPersistentContext(
  '.playwright-profiles/msedge-bare',
  {
    channel: 'msedge-canary',
    headless: false,
    args: [],
    // Only remove --disable-field-trial-config to test if it's causing crash
    ignoreDefaultArgs: ['--disable-field-trial-config'],
    timeout: 30000,
  }
);
const page = await context.newPage();
await page.goto('https://example.com');
console.log('Page title:', await page.title());
await page.waitForTimeout(5000);
console.log('Still alive after 5s');
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability();
}).catch(e => 'error:' + e.message);
console.log('availability:', av);
await page.waitForTimeout(120000);
console.log('Still alive after 2 min!');
await context.close();
