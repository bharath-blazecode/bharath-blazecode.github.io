const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startSite } = require('./helpers/site.cjs');

(async () => {
  const site = await startSite(48794);
  let browser;
  try {
    browser = await chromium.launch();
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(site.url);
    const first = await desktop.locator('.map-luna img').evaluate(el => getComputedStyle(el).transform);
    await desktop.waitForFunction(initial => getComputedStyle(document.querySelector('.map-luna img')).transform !== initial, first);
    for (const [name, route] of [
      ['ITDR Home Lab', '/work/homelab/'], ['Kachka', '/work/kachka/'], ['ClassQuest', '/work/classquest/'],
      ['LUNA', '/work/luna/'], ['SpeedQ', '/work/speedq/'], ['Research', '/research/']
    ]) {
      await desktop.locator('[data-landmark]').getByText(name, { exact: true }).click();
      const dialog = desktop.getByRole('dialog', { name });
      await dialog.waitFor();
      assert.equal(new URL(desktop.url()).pathname, '/');
      assert.equal(new URL(await dialog.getByRole('link', { name: 'Yes, open page' }).getAttribute('href')).pathname, route);
      await desktop.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(await desktop.evaluate(() => document.activeElement.dataset.name), name);
    }
    await desktop.reload();
    const terrain = desktop.locator('[data-map-terrain]');
    await terrain.focus();
    for (let i = 0; i < 9 && !(await desktop.getByRole('dialog').isVisible()); i++) await desktop.keyboard.press('ArrowUp');
    await desktop.getByRole('dialog', { name: 'Kachka' }).waitFor();
    await desktop.getByRole('button', { name: 'Stay here' }).click();
    await desktop.waitForFunction(() => document.activeElement.matches('[data-map-terrain]'));
    await desktop.close();

    const mobile = await browser.newPage({ viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await mobile.goto(site.url + '/#work');
    assert.equal(await mobile.locator('.map-luna img').evaluate(el => getComputedStyle(el).animationName), 'none');
    for (const link of await mobile.locator('[data-landmark]').all()) {
      const box = await link.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
    }
    await mobile.locator('.map-luna').tap();
    await mobile.getByRole('dialog', { name: 'LUNA' }).waitFor();
    await Promise.all([mobile.waitForURL('**/work/luna/'), mobile.getByRole('link', { name: 'Yes, open page' }).tap()]);
    await mobile.close();

    const fallback = await browser.newPage({ javaScriptEnabled: false });
    await fallback.goto(site.url);
    await Promise.all([fallback.waitForURL('**/work/kachka/'), fallback.locator('.map-kachka').click()]);
    console.log('PASS field map: six destinations, robot patrol, keyboard walking, cancellation, focus, mobile touch, reduced motion and direct links without JavaScript');
  } finally {
    if (browser) await browser.close();
    site.stop();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
