import { test, expect } from '@playwright/test';
import { mockMapTiles } from './helpers.mjs';

test('custom time persists across now/custom toggling', async ({ page }) => {
  await mockMapTiles(page);
  await page.goto('/');
  await expect(page.locator('#app .toolbar')).toBeVisible();

  // Make sure the panel is open (mobile drawer)
  const menuBtn = page.locator('.tb-menu-btn');
  if (await menuBtn.isVisible().catch(() => false)) {
    const isOpen = await menuBtn.evaluate((el) => el.classList.contains('active'));
    if (!isOpen) await menuBtn.click();
  }

  // 1) Click 自訂
  await page.locator('.time-quick button', { hasText: '自訂' }).click();

  // 2) Adjust the time input to a fixed value guaranteed to differ from current local time
  const customTime = await page.evaluate(() => {
    const now = new Date();
    const hour = (now.getHours() + 6) % 24;
    return `${String(hour).padStart(2, '0')}:30`;
  });
  const timeInput = page.locator('input[type="time"]').first();
  await timeInput.fill(customTime);
  await expect(timeInput).toHaveValue(customTime);

  // 3) Click 現在
  await page.locator('.time-quick button', { hasText: '現在' }).click();
  // time input no longer customTime (it tracks now)
  await expect.poll(async () => (await timeInput.inputValue())).not.toBe(customTime);

  // 4) Click 自訂 again — should restore customTime
  await page.locator('.time-quick button', { hasText: '自訂' }).click();
  await expect(timeInput).toHaveValue(customTime);
});
