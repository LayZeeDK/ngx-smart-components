// Headed re-verification that both RealAI stories produce a REAL Aion completion
// (not a mock, not a skip) on this device. Requires the static Storybook on :6006
// and a primed Edge Canary profile.
//   npm exec nx static-storybook ngx-smart-components   # serve build on :6006
//   npx playwright-cli -s=canary --config=scripts/playwright-canary-cli.config.json open about:blank
//   npx playwright-cli -s=canary --raw run-code --filename=scripts/drive-both-realai.js
// Expect each story: aiAvailable "true", grew true, a non-empty suggestionText.
async (page) => {
  const stories = [
    'smarttextarea-realai--real-ai-suggestion',
    'smarttextarea-realai--real-ai-tab-accept',
  ];
  const prefix = 'Full-time employees have';
  const out = {};

  for (const id of stories) {
    await page.goto(
      'http://127.0.0.1:6006/iframe.html?id=' + id + '&viewMode=story',
    );
    let finalValue = null;
    let grew = false;
    let aiAvailable = null;
    for (let i = 0; i < 30; i++) {
      const snap = await page.evaluate(() => {
        const host = document.querySelector('smart-text-area');
        const ta = host ? host.querySelector('textarea') : null;
        return {
          v: ta ? ta.value : null,
          ai: host ? host.getAttribute('data-ai-available') : null,
        };
      });
      finalValue = snap.v;
      aiAvailable = snap.ai;
      if (snap.v && snap.v.length > prefix.length) {
        grew = true;
        // Capture a moment after growth so Tab-accept can commit.
        await page.waitForTimeout(1500);
        finalValue = await page.evaluate(() => {
          const ta = document.querySelector('smart-text-area textarea');
          return ta ? ta.value : null;
        });
        break;
      }
      await page.waitForTimeout(1500);
    }
    out[id] = {
      aiAvailable,
      grew,
      finalValue,
      suggestionText:
        grew && finalValue ? finalValue.slice(prefix.length) : null,
    };
  }
  return JSON.stringify(out, null, 2);
}
