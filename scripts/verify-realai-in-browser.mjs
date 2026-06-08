#!/usr/bin/env node
/**
 * Open Edge Canary (headed) with Aion provisioned, navigate to the RealAI
 * Storybook story, and verify the play function uses real AI.
 * The story's play function calls LanguageModel naturally (via the component),
 * not via Playwright's page.evaluate() -- this avoids the CDP-evaluation crash.
 */
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const fs = require('fs');
const path = require('path');
const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');

// Seed Local State
const profileDir = config.userDataDir;
if (!fs.existsSync(profileDir)) fs.mkdirSync(profileDir, { recursive: true });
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
console.log('Seeded Local State with Aion flags');

const context = await chromium.launchPersistentContext(profileDir, config.launchOptions);
const page = await context.newPage();
page.setDefaultTimeout(120000);

// Navigate to RealAI Suggestion story in Storybook
const storybookUrl = 'http://127.0.0.1:4200/?path=/story/smarttextarea-realai--real-ai-suggestion';
console.log('Navigating to:', storybookUrl);
await page.goto(storybookUrl);
await page.waitForTimeout(5000);

// Click Interactions tab
console.log('Opening Interactions panel...');
await page.getByRole('tab', { name: 'Interactions' }).click({ timeout: 10000 }).catch(() => {});
await page.waitForTimeout(2000);

// Check console for skip message or AI usage
const consoleLogs = [];
page.on('console', msg => {
  const text = msg.text();
  if (text.includes('skip') || text.includes('AI') || text.includes('LanguageModel') ||
      text.includes('available') || text.includes('download')) {
    consoleLogs.push(`[${msg.type()}] ${text}`);
    console.log(`Console: [${msg.type()}] ${text.substring(0, 120)}`);
  }
});

// Poll Interactions panel for story result (up to 5 minutes for AI response)
console.log('Waiting for story play function to complete (up to 5 min for AI)...');
const start = Date.now();
const MAX_WAIT = 5 * 60 * 1000;
let lastStatus = '';
while (Date.now() - start < MAX_WAIT) {
  await page.waitForTimeout(15000);
  const elapsed = Math.round((Date.now() - start) / 1000);

  const status = await page.evaluate(() => {
    const statusEl = document.querySelector('[aria-label*="Story status"]') ||
                     document.querySelector('[class*="status"]');
    return statusEl?.textContent?.trim() || 'unknown';
  }).catch(() => 'browser-closed');

  if (status === 'browser-closed') {
    console.log('Browser closed unexpectedly');
    break;
  }

  // Get interaction steps count
  const stepsInfo = await page.evaluate(() => {
    const steps = document.querySelectorAll('[role="button"][aria-label*="step"], .interaction-step, [class*="interaction"]');
    return { count: steps.length, status: document.body.innerHTML.substring(0, 200) };
  }).catch(() => ({ count: 0, status: 'error' }));

  // Check iframe for interactions
  const iframeStatus = await page.evaluate(() => {
    const skipMsg = document.querySelector('iframe')?.contentDocument?.body?.textContent?.includes('skipping');
    return skipMsg;
  }).catch(() => null);

  console.log(`[${elapsed}s] Story status: "${status}" | Steps: ${stepsInfo.count}`);

  if (status && status !== lastStatus && status !== 'unknown') {
    console.log(`Status changed to: "${status}"`);
    lastStatus = status;
  }

  // Take a snapshot every 30s to track Interactions panel
  if (elapsed % 30 === 0 || elapsed < 20) {
    const snapshot = await page.evaluate(() => {
      const interactions = document.querySelector('[role="tabpanel"]');
      return interactions?.textContent?.trim()?.substring(0, 300) || 'no interactions panel';
    }).catch(() => 'eval error');
    console.log(`[${elapsed}s] Interactions panel: ${snapshot.substring(0, 150)}`);
  }
}

// Final result
console.log('\n=== FINAL RESULT ===');
console.log('Console logs related to AI:');
consoleLogs.forEach(l => console.log(' ', l));

const finalStatus = await page.evaluate(() => {
  const el = document.querySelector('[aria-label*="Story status"]');
  return el?.textContent?.trim() || 'check browser manually';
}).catch(() => 'browser closed');
console.log('Final story status:', finalStatus);

await context.close();
