const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { startSite } = require('./helpers/site.cjs');

const destinations = [
  ['ITDR Home Lab', '/work/homelab/'], ['Kachka', '/work/kachka/'], ['ClassQuest', '/work/classquest/'],
  ['LUNA', '/work/luna/'], ['SpeedQ', '/work/speedq/'], ['Research', '/research/']
];

function walkingFrames(page) {
  return page.evaluate(() => new Promise(resolve => {
    const traveler = document.querySelector('[data-map-traveler]');
    const frames = new Set();
    const deadline = performance.now() + 1800;
    function sample(now) {
      const frame = Number(traveler.style.getPropertyValue('--walk-frame'));
      if (traveler.classList.contains('is-walking') && frame >= 1 && frame <= 4) frames.add(frame);
      if (frames.size >= 2 || now >= deadline) resolve([...frames]);
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
}

(async () => {
  const site = await startSite(48803);
  let browser;
  try {
    browser = await chromium.launch();
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto(site.url);
    const map = desktop.locator('[data-field-map]');
    const terrain = desktop.locator('[data-map-terrain]');
    const world = desktop.locator('[data-map-world]');
    const selection = desktop.locator('[data-map-selection]');
    const traveler = desktop.locator('[data-map-traveler]');
    const travelerControls = desktop.getByRole('group', { name: 'Traveler' });
    const originalTraveler = await map.getAttribute('data-traveler');
    const nextTraveler = originalTraveler === 'woman' ? 'man' : 'woman';
    const travelerButton = id => travelerControls.getByRole('button', { name: id === 'woman' ? 'Woman' : 'Man', exact: true });
    assert.ok(['woman', 'man'].includes(originalTraveler));
    assert.equal(await travelerButton(originalTraveler).getAttribute('aria-pressed'), 'true');
    await travelerButton(nextTraveler).click();
    assert.equal(await map.getAttribute('data-traveler'), nextTraveler);
    assert.equal(await travelerButton(nextTraveler).getAttribute('aria-pressed'), 'true');
    assert.equal(await travelerButton(originalTraveler).getAttribute('aria-pressed'), 'false');
    assert.equal(await selection.isVisible(), false);
    await desktop.reload();
    assert.equal(await map.getAttribute('data-traveler'), nextTraveler, 'traveler choice survives a reload');
    assert.equal(await travelerButton(nextTraveler).getAttribute('aria-pressed'), 'true');

    await terrain.scrollIntoViewIfNeeded();
    const waitForRipple = () => desktop.waitForFunction(() =>
      getComputedStyle(document.querySelector('.map-effects .map-ripple')).animationName === 'lake-ripple');
    const ripple = map.locator('.map-effects .map-ripple').first();
    await waitForRipple();
    await map.getByRole('button', { name: 'Pause scenery' }).click();
    assert.ok(await map.evaluate(el => el.classList.contains('is-motion-paused')));
    assert.equal(await ripple.evaluate(el => getComputedStyle(el).animationName), 'none');
    await map.getByRole('button', { name: 'Resume scenery' }).click();
    assert.equal(await map.evaluate(el => el.classList.contains('is-motion-paused')), false);
    await waitForRipple();

    const first = await desktop.locator('.map-luna img').evaluate(el => getComputedStyle(el).transform);
    await desktop.waitForFunction(initial => getComputedStyle(document.querySelector('.map-luna img')).transform !== initial, first);
    await terrain.focus();
    const startX = await traveler.evaluate(el => el.offsetLeft);
    const cameraBeforeWalk = await world.evaluate(el => getComputedStyle(el).transform);
    const [keyFrames] = await Promise.all([
      walkingFrames(desktop),
      (async () => {
        for (let step = 0; step < 8; step++) await desktop.keyboard.press('ArrowRight', { delay: 60 });
      })()
    ]);
    assert.ok(keyFrames.length >= 2, `keyboard walking shows distinct gait frames (saw ${keyFrames.join(', ')})`);
    await desktop.waitForFunction(() => !document.querySelector('[data-map-traveler]').classList.contains('is-walking'));
    assert.ok(await traveler.evaluate(el => el.offsetLeft) > startX, 'keyboard walking moves the traveler');
    await desktop.waitForFunction(initial => getComputedStyle(document.querySelector('[data-map-world]')).transform !== initial, cameraBeforeWalk);
    assert.equal(await selection.isVisible(), false);
    await travelerButton(originalTraveler).click();
    assert.equal(await map.getAttribute('data-traveler'), originalTraveler);

    // Send a physical click to a clear patch of terrain, far enough away to see the gait.
    const walkPoint = await terrain.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const avatar = el.querySelector('[data-map-traveler]').getBoundingClientRect();
      let best = null;
      for (const xFraction of [.15, .3, .5, .7, .85]) {
        for (const yFraction of [.25, .4, .55, .7, .8]) {
          const x = bounds.left + bounds.width * xFraction;
          const y = bounds.top + bounds.height * yFraction;
          const hit = document.elementFromPoint(x, y);
          if (hit !== el && !hit?.matches('[data-map-world]')) continue;
          const distance = Math.hypot(x - avatar.x - avatar.width / 2, y - avatar.y - avatar.height / 2);
          if (!best || distance > best.distance) best = { x, y, distance };
        }
      }
      return best;
    });
    assert.ok(walkPoint?.distance > 100, 'the camera leaves a clear click-to-walk target');
    const [pointerFrames] = await Promise.all([
      walkingFrames(desktop),
      desktop.mouse.click(walkPoint.x, walkPoint.y)
    ]);
    assert.ok(pointerFrames.length >= 2, `pointer walking shows distinct gait frames (saw ${pointerFrames.join(', ')})`);
    await desktop.waitForFunction(() => !document.querySelector('[data-map-traveler]').classList.contains('is-walking'));
    assert.equal(await selection.isVisible(), false, 'clicking terrain does not open a project');

    for (const [name, route] of destinations) {
      const landmark = desktop.locator('[data-landmark]').getByText(name, { exact: true });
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
    await terrain.focus();
    const { horizontal, vertical } = await world.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const traveler = getComputedStyle(el.querySelector('[data-map-traveler]'));
      const kachka = el.querySelector('.map-kachka img').getBoundingClientRect();
      return {
        horizontal: ((kachka.left + kachka.width / 2 - bounds.left) / bounds.width - parseFloat(traveler.left) / el.clientWidth) * 100,
        vertical: ((kachka.top + kachka.height / 2 - bounds.top) / bounds.height - parseFloat(traveler.top) / el.clientHeight) * 100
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
        await desktop.waitForFunction(() => !document.querySelector('[data-map-traveler]').classList.contains('is-walking'));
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
    assert.equal(await mobile.locator('.map-effects .map-ripple').first().evaluate(el => getComputedStyle(el).animationName), 'none');
    const mobileWorld = mobile.locator('[data-map-world]');
    const mobileCamera = await mobileWorld.evaluate(el => getComputedStyle(el).transform);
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
      assert.equal(await mobileWorld.evaluate(el => getComputedStyle(el).transform), mobileCamera, 'reduced motion keeps the camera still');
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
    console.log('PASS field map: six destinations, traveler switching, keyboard and pointer gait, camera, scenery controls, robot patrol, cancellation, focus, mobile touch, reduced motion and direct links without JavaScript');
  } finally {
    if (browser) await browser.close();
    site.stop();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
