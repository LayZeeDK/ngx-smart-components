import { createVitestConfig } from './vitest.shared.mts';

export default createVitestConfig({
  instanceFilter: 'chrome-gemini-nano',
  globalSetup: 'packages/ngx-smart-components/global-setup.chrome.ts',
});
