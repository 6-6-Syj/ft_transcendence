import { test, expect } from '@playwright/test';

test('The frontend loads and is accessible.', async ({ page }) => {
  await page.goto('http://localhost:5173');

  await expect(page.locator('body')).toBeVisible();
});