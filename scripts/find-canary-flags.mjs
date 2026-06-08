#!/usr/bin/env node
/**
 * Open Edge Canary at edge://flags and find the internal ID
 * of the "Enable prerelease on-device language model" flag.
 */
import { chromium } from 'playwright';

const context = await chromium.launchPersistentContext('.playwright-profiles/msedge-canary', {
  channel: 'msedge-canary',
  headless: false,
  args: ['--enable-features=AIPromptAPI', '--disable-gpu'],
  ignoreDefaultArgs: [
    '--disable-field-trial-config',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-features=AvoidUnnecessaryBeforeUnloadCheckSync,BoundaryEventDispatchTracksNodeRemoval,DestroyProfileOnBrowserClose,DialMediaRouteProvider,GlobalMediaControls,HttpsUpgrades,LensOverlay,MediaRouter,PaintHolding,ThirdPartyStoragePartitioning,Translate,AutoDeElevate,RenderDocument,OptimizationHints,msForceBrowserSignIn,msEdgeUpdateLaunchServicesPreferredVersion',
  ],
  timeout: 30000,
});

const page = await context.newPage();
await page.goto('edge://flags');
await page.waitForTimeout(3000);

// Read version from page
const version = await page.evaluate(() => {
  const app = document.querySelector('flags-app');
  const sr = app?.shadowRoot;
  const versionEl = sr?.querySelector('.version');
  return versionEl?.textContent || document.querySelector('.version')?.textContent || 'not found';
});
console.log('Edge version on flags page:', version);

// Try to find the flag by text content in ALL elements
const flagInfo = await page.evaluate(() => {
  // Try different selectors for the flags app
  const targets = [
    document.querySelector('flags-app')?.shadowRoot,
    document,
  ].filter(Boolean);

  for (const root of targets) {
    const allExps = root.querySelectorAll('.experiment, [id*="prerelease"], [id*="llm"], [id*="language-model"]');
    if (allExps.length > 0) {
      const results = [];
      allExps.forEach(e => results.push({ id: e.id, text: e.textContent?.substring(0,80) }));
      return { found: true, count: allExps.length, items: results.slice(0,10) };
    }

    // Try looking for anything with prerelease in text
    const all = root.querySelectorAll('*');
    const matching = [];
    all.forEach(el => {
      const text = el.textContent || '';
      if (text.includes('prerelease') && text.length < 200 && el.children.length === 0) {
        matching.push({ tag: el.tagName, id: el.id, text: text.trim() });
      }
    });
    if (matching.length > 0) return { found: true, textMatches: matching.slice(0,5) };
  }

  return { found: false, rootsChecked: targets.length };
});

console.log('Flag search result:', JSON.stringify(flagInfo, null, 2));

// Try enabling by navigating directly to the flag hash URL
await page.goto('edge://flags/#enable-prerelease-on-device-language-model');
await page.waitForTimeout(2000);
const specificFlag = await page.evaluate(() => {
  const app = document.querySelector('flags-app');
  const sr = app?.shadowRoot;
  const highlighted = sr?.querySelector('.experiment.referenced, .experiment:target, [id*="prerelease"]');
  return highlighted ? { found: true, id: highlighted.id, text: highlighted.textContent?.substring(0,100) } : 'not found via hash URL';
});
console.log('Direct flag URL result:', JSON.stringify(specificFlag));

// Read Local State after page load to see if Edge added new flags
const { readFileSync } = await import('fs');
try {
  const ls = JSON.parse(readFileSync('.playwright-profiles/msedge-canary/Local State', 'utf8'));
  const flags = ls.browser?.enabled_labs_experiments || [];
  console.log('\nLocal State flags:', flags.join(', '));
} catch(e) { console.log('Local State read error:', e.message); }

await context.close();
