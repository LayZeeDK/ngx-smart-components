#!/usr/bin/env node
// Single check: is WebGPU available? Does requestAdapter() return non-null?
// Does NOT call availability() more than once.
import { chromium } from 'playwright';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const config = require('../packages/ngx-smart-components/jest-playwright.canary.cjs');

const context = await chromium.launchPersistentContext(config.userDataDir, config.launchOptions);
const page = await context.newPage();
await page.goto('edge://gpu');
await page.waitForTimeout(3000);

const result = await page.evaluate(async () => {
  // Check WebGPU adapter -- if null, Aion cannot use WebGPU and stays 'downloadable'
  const gpu = navigator.gpu;
  if (!gpu) return { webgpu: false, reason: 'navigator.gpu is null' };
  const adapter = await gpu.requestAdapter();
  if (!adapter) return { webgpu: false, reason: 'requestAdapter() returned null' };
  let adapterInfo = {};
  try {
    const info = await adapter.requestAdapterInfo();
    adapterInfo = { vendor: info.vendor, device: info.device, description: info.description };
  } catch { adapterInfo = { note: 'requestAdapterInfo not available (API version)' }; }
  return {
    webgpu: true,
    ...adapterInfo,
    backend: adapter.isCompatibilityMode ? 'compatibility' : 'WebGPU',
    maxBufferSize: adapter.limits?.maxBufferSize,
  };
});

console.log('WebGPU result:', JSON.stringify(result, null, 2));

// Check LanguageModel ONCE only
const av = await page.evaluate(async () => {
  if (typeof LanguageModel === 'undefined') return 'undefined';
  return await LanguageModel.availability({ expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}).catch(e => 'error:' + e.message);
console.log('LanguageModel.availability (once):', av);

// Close immediately - don't call availability() again
await context.close();
