// Must be .cjs -- @storybook/test-runner reads this via require() regardless of project type.
// Constants are inlined (not imported from browser-profiles) to avoid a TS build step at runtime.
const PLAYWRIGHT_DISABLE_FEATURES =
  '--disable-features=Translate,BackForwardCache,AcceptCHFrame,MediaRouter,OptimizationHints';
const DISABLE_FEATURES_WITHOUT_OPT_HINTS =
  '--disable-features=Translate,BackForwardCache,AcceptCHFrame,MediaRouter';
const AI_IGNORE_DEFAULT_ARGS = [
  PLAYWRIGHT_DISABLE_FEATURES,
  '--disable-field-trial-config',
  '--disable-background-networking',
  '--disable-component-update',
];

module.exports = {
  browsers: ['chromium'],
  launchType: 'PERSISTENT',
  userDataDir: '.playwright-profiles/chrome-beta',
  launchOptions: {
    channel: 'chrome-beta',
    headless: false,
    args: [
      '--enable-features=OptimizationGuideOnDeviceModel,PromptAPIForGeminiNano',
      DISABLE_FEATURES_WITHOUT_OPT_HINTS,
      '--disable-background-networking',
      '--disable-component-update',
    ],
    ignoreDefaultArgs: AI_IGNORE_DEFAULT_ARGS,
    timeout: 60000,
  },
};
