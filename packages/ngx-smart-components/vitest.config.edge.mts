import { createVitestConfig } from './vitest.shared.mts';

export default createVitestConfig({
  instanceFilter: 'edge-phi4-mini',
  globalSetup: 'packages/ngx-smart-components/global-setup.edge.ts',
});
