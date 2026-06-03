import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  webServer: {
    command: 'npm exec nx storybook ngx-smart-components',
    url: 'http://127.0.0.1:4200/index.json',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
  use: {
    baseURL: 'http://127.0.0.1:4200',
  },
});
