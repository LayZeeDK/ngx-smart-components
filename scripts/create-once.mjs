#!/usr/bin/env node
/**
 * Correct approach per advisor:
 * - Call availability() ONCE only (repeated calls reset state to 'downloadable')
 * - If 'downloading', call create() ONCE with no timeout
 * - page.setDefaultTimeout(0) prevents Playwright from killing the evaluate
 *
 * WebGPU adapter is null on Qualcomm Adreno → Edge falls back to CPU inference.
 * CPU loading of 1.4 GB Aion model may take 2-10 minutes.
 */
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');

const context = await chromium.launchPersistentContext(config.userDataDir, config.launchOptions);
const page = await context.newPage();
// Disable ALL playwright-level timeouts so create() can run as long as needed
page.setDefaultTimeout(0);
page.setDefaultNavigationTimeout(0);

await page.goto('https://example.com');
await page.waitForTimeout(5000);

console.log('Checking availability (once only)...');
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
});
console.log('availability:', av);

if (av === 'available') {
  console.log('Already available! Testing prompt...');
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

if (av !== 'downloading' && av !== 'downloadable') {
  console.log('Not available or downloading. Exiting.');
  await context.close();
  process.exit(1);
}

if (av === 'downloading') {
  console.log('Model still initializing. Waiting 3 minutes for background init to complete...');
  // Don't call availability() again -- repeated calls reset the state.
  // Just wait for the background initialization to finish.
  await page.waitForTimeout(3 * 60 * 1000);  // 3 minutes
  console.log('Wait complete. Now calling create()...');
}

console.log(`Calling create() ONCE with no timeout...`);
const t0 = Date.now();
const result = await page.evaluate(async () => {
  try {
    const session = await LanguageModel.create({
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
      monitor(m) {
        m.addEventListener('downloadprogress', e => {
          console.log(`progress: ${Math.round(e.loaded * 100)}%`);
        });
      },
    });
    // Model loaded -- run a test prompt
    const response = await session.prompt('Complete in 5 words: Thank you for cont');
    session.destroy();
    return { ok: true, response: response.substring(0, 80) };
  } catch(e) {
    return { ok: false, error: e.message };
  }
});

const secs = Math.round((Date.now() - t0) / 1000);
console.log(`create() completed in ${secs}s:`, JSON.stringify(result));
await context.close();
process.exit(result.ok ? 0 : 1);
