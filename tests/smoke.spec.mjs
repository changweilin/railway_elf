import { test, expect } from '@playwright/test';
import { captureErrors, mockMapTiles, waitForAppReady } from './helpers.mjs';

test.beforeEach(async ({ page }) => {
  await mockMapTiles(page);
});

test.describe('homepage smoke', () => {
  test('boots without errors and renders core UI', async ({ page }) => {
    const errors = captureErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    // App container is non-empty
    const appHandle = page.locator('#app');
    await expect(appHandle).not.toBeEmpty();

    // Toolbar + region select present
    await expect(page.locator('select[aria-label="選擇地區"]')).toBeVisible();

    // Map HUD clock is visible (now/predict tabs)
    await expect(page.locator('.map-hud-clock')).toBeVisible();

    // No console / page errors during boot
    expect(errors, `errors during boot:\n${errors.join('\n')}`).toEqual([]);
  });

  test('region toggle TW ↔ JP', async ({ page }) => {
    const errors = captureErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    const regionSelect = page.locator('select[aria-label="選擇地區"]');
    await expect(regionSelect).toHaveValue('taiwan');
    await regionSelect.selectOption('japan');
    await expect(regionSelect).toHaveValue('japan');
    // Tiles should still load after region switch
    await expect(page.locator('.leaflet-tile-loaded').first()).toBeVisible();
    await regionSelect.selectOption('taiwan');
    await expect(regionSelect).toHaveValue('taiwan');

    expect(errors, `errors during region toggle:\n${errors.join('\n')}`).toEqual([]);
  });

  test('map click drops a location and surfaces train list', async ({ page }) => {
    const errors = captureErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    // Click the centre of the map. The map starts framed on the regional
    // default (台北車站) which sits on multiple TRA / metro lines, so a
    // centre click reliably snaps to a candidate.
    const mapBox = await page.locator('#map').boundingBox();
    expect(mapBox).not.toBeNull();
    await page.mouse.click(mapBox.x + mapBox.width / 2, mapBox.y + mapBox.height / 2);

    // Either the train list populates with cards, or it shows a "no trains"
    // empty state. Both are acceptable as long as nothing throws.
    const sheet = page.locator('.train-list');
    await expect(sheet).toBeVisible();
    const hasTrains = await page.locator('.train-list .train-card').count();
    const hasEmpty = await page.locator('.train-list .train-empty').count();
    expect(hasTrains + hasEmpty).toBeGreaterThan(0);

    expect(errors, `errors after map click:\n${errors.join('\n')}`).toEqual([]);
  });

  test('desktop sidebar pushes train sheet instead of covering it', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop-only layout check');
    const errors = captureErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    const main = page.locator('.main');
    const panel = page.locator('.panel');
    const sheet = page.locator('.sheet');
    const collapseBtn = page.locator('.tb-collapse-btn');

    await expect(panel).toBeVisible();
    await expect(sheet).toBeVisible();

    const openPanelBox = await panel.boundingBox();
    const openSheetBox = await sheet.boundingBox();
    expect(openPanelBox).not.toBeNull();
    expect(openSheetBox).not.toBeNull();
    expect(openSheetBox.x).toBeGreaterThanOrEqual(openPanelBox.x + openPanelBox.width - 1);

    await collapseBtn.click();
    await expect(main).toHaveClass(/panel-hidden/);
    await expect.poll(async () => (await sheet.boundingBox())?.x ?? -1).toBeLessThan(1);

    await collapseBtn.click();
    await expect(main).not.toHaveClass(/panel-hidden/);
    await expect.poll(async () => {
      const panelBox = await panel.boundingBox();
      const sheetBox = await sheet.boundingBox();
      if (!panelBox || !sheetBox) return -1;
      return sheetBox.x - (panelBox.x + panelBox.width);
    }).toBeGreaterThanOrEqual(-1);

    expect(errors, `errors during desktop sidebar layout check:\n${errors.join('\n')}`).toEqual([]);
  });

  test('train detail modal opens and closes', async ({ page }) => {
    const errors = captureErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    // Use the regional default location's pre-snapped trains. Cards may take
    // a tick to render after generate() runs, so use locator auto-waiting.
    const firstCard = page.locator('.train-list .train-card').first();
    if ((await firstCard.count()) === 0) {
      test.skip(true, 'no trains in default snap window — skipping modal check');
      return;
    }
    await firstCard.click();
    const modal = page.locator('.modal-backdrop .modal');
    await expect(modal).toBeVisible();
    // Click backdrop to close
    await page.locator('.modal-backdrop').click({ position: { x: 5, y: 5 } });
    await expect(modal).toHaveCount(0);

    expect(errors, `errors during modal flow:\n${errors.join('\n')}`).toEqual([]);
  });

  test('HUD now/predict tab drives global targetTime without opening time panel', async ({ page }) => {
    const errors = captureErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    const nowTab = page.locator('.map-hud-tab', { hasText: '現在' });
    const predictTab = page.locator('.map-hud-tab', { hasText: '預測' });
    const clock = page.locator('.map-hud-clock-time');

    await expect(nowTab).toHaveAttribute('aria-selected', 'true');
    const before = (await clock.textContent())?.trim() ?? '';

    await predictTab.click();
    await expect(predictTab).toHaveAttribute('aria-selected', 'true');

    // After clicking 預測 from a 'now' state, targetTime jumps +30 min so
    // the clock text must change. Allow a tick for React state propagation.
    await expect.poll(async () => (await clock.textContent())?.trim() ?? '',
      { timeout: 4000 }).not.toBe(before);

    // The 預測 tab only switches modes; the time body is the explicit affordance
    // for jumping to the side-panel time controls.
    const menuBtn = page.locator('.tb-menu-btn');
    const hasMobileDrawer = await menuBtn.isVisible().catch(() => false);
    if (hasMobileDrawer) {
      await expect(page.locator('.panel.open')).toHaveCount(0);
    }

    await page.locator('.map-hud-clock-body').click();
    await expect(page.locator('.panel-section.flash')).toHaveCount(1);
    if (hasMobileDrawer) {
      await expect(page.locator('.panel.open')).toBeVisible();
      await menuBtn.click();
      await expect(page.locator('.panel.open')).toHaveCount(0);
    }

    // Switching back to 現在 resyncs.
    await nowTab.click();
    await expect(nowTab).toHaveAttribute('aria-selected', 'true');

    expect(errors, `errors during HUD toggle:\n${errors.join('\n')}`).toEqual([]);
  });

  test('mobile viewport: key controls are within viewport and not occluded', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'mobile-only check');
    const errors = captureErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    const viewport = page.viewportSize();
    const mustBeVisible = ['.toolbar', '#map', '.map-hud-clock', '.train-list'];
    for (const sel of mustBeVisible) {
      const el = page.locator(sel).first();
      await expect(el).toBeVisible();
      const box = await el.boundingBox();
      expect(box, `${sel} bounding box`).not.toBeNull();
      // Must intersect the viewport on both axes
      expect(box.x).toBeLessThan(viewport.width);
      expect(box.y).toBeLessThan(viewport.height);
      expect(box.x + box.width).toBeGreaterThan(0);
      expect(box.y + box.height).toBeGreaterThan(0);
    }

    expect(errors, `errors during mobile layout check:\n${errors.join('\n')}`).toEqual([]);
  });

  test('help modal opens from toolbar button and closes with Escape', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile', 'toolbar help button is hidden at <=900px');
    const errors = captureErrors(page);
    await page.goto('/');
    await waitForAppReady(page);

    await page.locator('button[aria-label="說明與關於"]').click();
    const dialog = page.locator('[role="dialog"][aria-label="使用說明與關於"]');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    expect(errors, `errors during help modal check:\n${errors.join('\n')}`).toEqual([]);
  });
});
