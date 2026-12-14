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
      const landmark = desktop.locator('[data-landmark]').getByText(name, { exact: true });
      const selection = desktop.locator('[data-map-selection]');
      await landmark.hover();
      assert.equal(await selection.isVisible(), false);
      await landmark.click();
      await selection.waitFor();
      assert.match(await selection.innerText(), new RegExp(name));
      assert.equal(new URL(desktop.url()).pathname, '/');
      assert.equal(new URL(await selection.getByRole('link', { name: 'Open project' }).getAttribute('href')).pathname, route);
      await desktop.keyboard.press('Escape');
      await selection.waitFor({ state: 'hidden' });
      assert.equal(await desktop.evaluate(() => document.activeElement.dataset.name), name);
    }
    await desktop.reload();
    const terrain = desktop.locator('[data-map-terrain]');
    const selection = desktop.locator('[data-map-selection]');
    await terrain.focus();
    await desktop.keyboard.press('ArrowLeft');
    for (let step = 0; step < 10; step++) await desktop.keyboard.press('ArrowUp');
    assert.equal(await selection.isVisible(), false);
    await desktop.keyboard.press('Enter');
    await selection.waitFor();
    assert.match(await selection.innerText(), /Kachka/);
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
    await mobile.locator('[data-map-selection]').waitFor();
    await Promise.all([mobile.waitForURL('**/work/luna/'), mobile.getByRole('link', { name: 'Open project' }).tap()]);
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
