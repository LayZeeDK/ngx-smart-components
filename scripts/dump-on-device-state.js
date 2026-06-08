// Diagnostic: reads edge://on-device-internals (shadow DOM) to surface the
// Foundational Model state, device performance class, foundational-model criteria,
// supplementary safety models, and event logs. The primary tool for diagnosing why
// LanguageModel.availability() is not 'available' on a given Edge profile.
//   npx playwright-cli -s=canary --config=scripts/playwright-canary-cli.config.json open about:blank
//   npx playwright-cli -s=canary --raw run-code --filename=scripts/dump-on-device-state.js
// Healthy state: perf class is a class name (not "Loading..."), criteria populated.
async (page) => {
  // Reload as the page instructs, then give the criteria evaluation time to run.
  await page.goto('edge://on-device-internals');
  await page.waitForTimeout(20000);

  const data = await page.evaluate(() => {
    const out = {
      criteria: '',
      foundational: '',
      perf: '',
      eventLogs: [],
      rawLines: [],
    };
    const seen = new Set();
    const allText = [];
    const walk = (node) => {
      if (!node) {
        return;
      }
      if (node.shadowRoot) {
        walk(node.shadowRoot);
      }
      for (const k of node.children || []) {
        if (k.children && k.children.length === 0) {
          const t = (k.innerText || k.textContent || '').trim();
          if (t && t.length < 400 && !seen.has(t)) {
            seen.add(t);
            allText.push(t);
          }
        }
        if (k.shadowRoot) {
          walk(k.shadowRoot);
        }
        walk(k);
      }
      // Capture table rows (event logs) with multiple cells
      if (node.querySelectorAll) {
        for (const tr of node.querySelectorAll('tr')) {
          const cells = Array.from(tr.querySelectorAll('td,th'))
            .map((c) => (c.innerText || c.textContent || '').trim())
            .filter(Boolean);
          if (cells.length) {
            out.eventLogs.push(cells.join(' | '));
          }
        }
      }
    };
    walk(document.body);
    out.rawLines = allText;
    return out;
  });

  return JSON.stringify(data, null, 2);
};
