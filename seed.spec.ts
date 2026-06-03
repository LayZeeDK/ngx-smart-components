import { test, expect } from '@playwright/test';

test('seed', async ({ page }) => {
  await page.goto('http://127.0.0.1:4200');
  await expect(page).toHaveTitle(/Storybook/);
});
