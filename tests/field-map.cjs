const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startSite } = require('./helpers/site.cjs');

const destinations = [
  ['ITDR Home Lab', '/work/homelab/'], ['Kachka', '/work/kachka/'], ['ClassQuest', '/work/classquest/'],
  ['LUNA', '/work/luna/'], ['SpeedQ', '/work/speedq/'], ['Research', '/research/']
];

(async () => {
  const site = await startSite(48803);
  let browser;
  try {
    browser = await chromium.launch();
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(site.url);
    const first = await desktop.locator('.map-luna img').evaluate(el => getComputedStyle(el).transform);
    await desktop.waitForFunction(initial => getComputedStyle(document.querySelector('.map-luna img')).transform !== initial, first);
    for (const [name, route] of destinations) {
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
    const { horizontal, vertical } = await terrain.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const traveler = getComputedStyle(el.querySelector('[data-map-traveler]'));
      const kachka = el.querySelector('.map-kachka img').getBoundingClientRect();
      return {
        horizontal: (kachka.left + kachka.width / 2 - bounds.left - parseFloat(traveler.left)) / bounds.width * 100,
        vertical: (kachka.top + kachka.height / 2 - bounds.top - parseFloat(traveler.top)) / bounds.height * 100
      };
    });
    // Each arrow advances two horizontal or three vertical map percentage points.
    const approach = [
      [horizontal < 0 ? 'ArrowLeft' : 'ArrowRight', Math.round(Math.abs(horizontal) / 2)],
      [vertical < 0 ? 'ArrowUp' : 'ArrowDown', Math.round(Math.abs(vertical) / 3)]
    ];
    for (const [key, count] of approach) {
      for (let step = 0; step < count; step++) {
        await desktop.keyboard.press(key);
        assert.equal(await selection.isVisible(), false, 'walking never opens a selection');
      }
    }
    await desktop.keyboard.press('Enter');
    await selection.waitFor();
    assert.match(await selection.innerText(), /Kachka/);
    await desktop.getByRole('button', { name: 'Stay here' }).click();
    await desktop.waitForFunction(() => document.activeElement.matches('[data-map-terrain]'));
    await desktop.close();

    const mobile = await browser.newPage({ viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await mobile.goto(site.url + '/#work');
    assert.equal(await mobile.locator('.map-luna img').evaluate(el => getComputedStyle(el).animationName), 'none');
    const mapBounds = await mobile.locator('[data-map-terrain]').boundingBox();
    const boxes = await mobile.locator('[data-landmark]').evaluateAll(links => links.map(link => ({
      name: link.dataset.name,
      ...link.getBoundingClientRect().toJSON()
    })));
    assert.equal(boxes.length, destinations.length);
    for (const [index, box] of boxes.entries()) {
      assert.ok(box.width >= 44 && box.height >= 44, `${box.name} has a 44px touch target`);
      assert.ok(box.left >= mapBounds.x && box.right <= mapBounds.x + mapBounds.width + 0.5 &&
        box.top >= mapBounds.y && box.bottom <= mapBounds.y + mapBounds.height + 0.5, `${box.name} fits in the map`);
      for (const other of boxes.slice(index + 1)) {
        assert.ok(box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top,
          `${box.name} and ${other.name} have distinct touch targets`);
      }
    }
    const mobileSelection = mobile.locator('[data-map-selection]');
    for (const [name, route] of destinations) {
      const sprite = mobile.locator('[data-landmark]').filter({
        has: mobile.getByText(name, { exact: true })
      }).locator('img');
      await sprite.scrollIntoViewIfNeeded();
      const { x, y, width, height } = await sprite.boundingBox();
      await mobile.touchscreen.tap(x + width / 2, y + height / 2);
      await mobileSelection.waitFor();
      assert.match(await mobileSelection.innerText(), new RegExp(name));
      assert.equal(new URL(mobile.url()).pathname, '/');
      assert.equal(new URL(await mobileSelection.getByRole('link', { name: 'Open project' }).getAttribute('href')).pathname, route);
      await mobileSelection.getByRole('button', { name: 'Stay here' }).tap();
      await mobileSelection.waitFor({ state: 'hidden' });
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
