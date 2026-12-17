const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startSite } = require('./helpers/site.cjs');

const projects = [
  ['ITDR Home Lab', '/work/homelab/'], ['Kachka', '/work/kachka/'],
  ['ClassQuest', '/work/classquest/'], ['LUNA', '/work/luna/'],
  ['SpeedQ', '/work/speedq/'], ['Research', '/research/']
];

const pixels = canvas => canvas.evaluate(el => el.toDataURL());
const different = (page, image) => page.waitForFunction(previous =>
  document.querySelector('[data-map-terrain]').toDataURL() !== previous, image);

async function start(page, url) {
  await page.goto(url + '/#work');
  await page.locator('[data-map-terrain]').waitFor();
  await page.evaluate(async () => {
    // Let the local textures finish and give the scene a frame to paint them.
    const files = ['signal-district.webp', 'signal-landmarks.png', 'signal-travelers.png'];
    await Promise.all(files.map(async file => {
      const img = new Image();
      img.src = 'assets/map/' + file;
      await img.decode();
    }));
    await new Promise(resolve => requestAnimationFrame(resolve));
  });
}

(async () => {
  const site = await startSite(48803);
  const browser = await chromium.launch();
  try {
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await start(desktop, site.url);
    const canvas = desktop.locator('[data-map-terrain]');
    await canvas.scrollIntoViewIfNeeded();
    await different(desktop, await pixels(canvas));
    await desktop.getByText("Game settings", { exact: true }).click();
    await desktop.getByRole('button', { name: 'Pause scenery' }).click();
    await desktop.waitForTimeout(100);
    const paused = await pixels(canvas);
    await desktop.waitForTimeout(180);
    assert.equal(await pixels(canvas), paused, 'ambient art can be paused');

    const man = desktop.getByRole('button', { name: 'Man', exact: true });
    await man.click();
    assert.equal(await man.getAttribute('aria-pressed'), 'true');
    await different(desktop, paused);
    await desktop.reload();
    await desktop.getByText('Game settings', { exact: true }).click();
    assert.equal(await man.getAttribute('aria-pressed'), 'true', 'traveler selection persists');

    await canvas.focus();
    await desktop.keyboard.down('ArrowRight');
    await desktop.getByRole('status').filter({ hasText: 'ITDR Home Lab' }).waitFor();
    await desktop.keyboard.up('ArrowRight');
    assert.equal(await desktop.locator('[data-map-selection]').isVisible(), false, 'passing a landmark leaves the visitor in the game');
    await desktop.keyboard.press('Enter');
    const panel = desktop.getByRole('region', { name: 'Project discovered' });
    await panel.waitFor();
    assert.equal(await panel.locator('[data-map-destination]').textContent(), 'ITDR Home Lab');
    assert.equal(new URL(await panel.getByRole('link', { name: 'Open project' }).getAttribute('href')).pathname, '/work/homelab/');
    assert.equal(new URL(desktop.url()).pathname, '/');
    assert.equal(await desktop.locator('[data-map-discovered]').textContent(), '1 of 6 found');
    await desktop.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    assert.ok(await canvas.evaluate(el => el === document.activeElement));

    // The balance sensor is high above the river. Traverse the brick staircase to reach it.
    const bounds = await canvas.boundingBox();
    const logicalSize = Number(await canvas.getAttribute('width'));
    await desktop.mouse.click(bounds.x + 181 * bounds.width / logicalSize, bounds.y + 170 * bounds.height / 202);
    await desktop.waitForTimeout(1150);
    await desktop.keyboard.press('ArrowUp');
    await desktop.waitForFunction(() => Number(document.querySelector('[data-map-coins]').textContent.split(' ')[0]) > 0, null, { timeout: 4000 });
    await desktop.waitForTimeout(850);
    for (let step = 0; step < 1; step++) {
      await desktop.keyboard.press('ArrowUp');
      await desktop.keyboard.down('ArrowRight');
      await desktop.waitForTimeout(350);
      await desktop.keyboard.up('ArrowRight');
      await desktop.waitForTimeout(650);
    }
    await desktop.getByRole('status').filter({ hasText: 'Kachka' }).waitFor({ timeout: 2500 });
    assert.equal(await desktop.locator('[data-map-selection]').isVisible(), false);
    await desktop.keyboard.press('Enter');
    assert.equal(await panel.locator('[data-map-destination]').textContent(), 'Kachka');
    assert.equal(await desktop.locator('[data-map-discovered]').textContent(), '2 of 6 found');
    await desktop.close();

    const mobile = await browser.newPage({
      viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce'
    });
    await start(mobile, site.url);
    const scene = mobile.locator('[data-map-terrain]');
    await scene.scrollIntoViewIfNeeded();
    const still = await pixels(scene);
    await mobile.waitForTimeout(200);
    assert.equal(await pixels(scene), still, 'reduced motion freezes ambient art');
    const right = mobile.getByRole('button', { name: 'Right', exact: true });
    for (let i = 0; i < 5; i++) await right.tap();
    await mobile.getByRole('status').filter({ hasText: 'ITDR Home Lab' }).waitFor();
    await mobile.getByRole('button', { name: 'Inspect' }).tap();
    const mobilePanel = mobile.getByRole('region', { name: 'Project discovered' });
    await mobilePanel.waitFor();
    assert.equal(await mobilePanel.locator('[data-map-destination]').textContent(), 'ITDR Home Lab');
    await mobilePanel.getByRole('button', { name: 'Keep exploring' }).tap();
    const jump = mobile.getByRole('button', { name: 'Jump' });
    for (const control of [right, jump]) {
      const box = await control.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44, 'phone controls have full touch targets');
    }
    await scene.scrollIntoViewIfNeeded();
    const ground = await scene.boundingBox();
    const logicalWidth = await scene.getAttribute('width');
    await mobile.touchscreen.tap(ground.x + 97 * ground.width / Number(logicalWidth), ground.y + 125 * ground.height / 202);
    await mobilePanel.waitFor();
    assert.equal(await mobilePanel.locator('[data-map-destination]').textContent(), 'ITDR Home Lab', 'actual landmark art responds to touch');

    await mobile.getByLabel('Go to project').selectOption({ label: 'ITDR Home Lab' });
    await mobilePanel.getByRole('button', { name: 'Keep exploring' }).tap();
    await jump.tap();
    await mobile.waitForFunction(() => Number(document.querySelector('[data-map-coins]').textContent.split(' ')[0]) > 0, null, { timeout: 4000 });

    await mobile.getByLabel('Go to project').selectOption({ label: 'Research' });
    await mobilePanel.waitFor();
    assert.equal(await mobilePanel.locator('[data-map-destination]').textContent(), 'Research');
    assert.equal(await mobile.locator('[data-map-nearby]').textContent(), 'Nearby: Research.');
    assert.equal(new URL(mobile.url()).pathname, '/', 'the shortcut stays in the game');
    assert.equal(new URL(await mobilePanel.getByRole('link', { name: 'Open project' }).getAttribute('href')).pathname, '/research/');
    await mobile.getByText('Case study links', { exact: true }).tap();

    for (const [name, route] of projects) {
      const link = mobile.getByRole('navigation', { name: 'Signal Trail project links' }).getByRole('link', { name, exact: true });
      const href = await link.getAttribute('href');
      assert.equal(new URL(href, site.url).pathname, route);
      const box = await link.boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44);
    }
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await mobile.close();

    const fallback = await browser.newPage({ javaScriptEnabled: false });
    await fallback.goto(site.url);
    assert.equal(await fallback.locator('[data-map-terrain]').isVisible(), false);
    const direct = fallback.getByRole('navigation', { name: 'Signal Trail project links' }).getByRole('link', { name: 'Kachka' });
    await Promise.all([fallback.waitForURL('**/work/kachka/'), direct.click()]);
    console.log('PASS Signal Trail: animation, pause, reduced motion, character switching, movement, climbing, coins, discovery, touch controls, six project routes and no-JavaScript links');
  } finally {
    await browser.close();
    site.stop();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
