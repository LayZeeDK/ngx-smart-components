import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { playwright } from '@vitest/browser-playwright';
import { allProfiles, getLaunchOptions } from '@ngx-smart-components/browser-profiles';
import { defineConfig } from 'vitest/config';

const allInstances = allProfiles.map((p) => ({
  browser: 'chromium' as const,
  name: p.name,
  provider: playwright({
    persistentContext: p.profileDir,
    launchOptions: getLaunchOptions(p),
  }),
}));

interface VitestConfigOptions {
  instanceFilter?: string;
  globalSetup?: string;
}

export function createVitestConfig(options: VitestConfigOptions = {}) {
  const instances = options.instanceFilter
    ? allInstances.filter((i) => i.name === options.instanceFilter)
    : allInstances;

  return defineConfig({
    plugins: [nxViteTsPaths()],
    test: {
      globalSetup: options.globalSetup ?? 'packages/ngx-smart-components/global-setup.ts',
      setupFiles: ['packages/ngx-smart-components/browser-warmup.ts'],
      fileParallelism: false,
      retry: 0,
      reporters: process.env['CI'] ? ['default', 'github-actions'] : ['default'],
      browser: {
        enabled: true,
        headless: false,
        instances,
        trace: process.env['CI'] ? 'retain-on-failure' : 'off',
      },
    },
  });
}
