// Project links remain usable without JavaScript.
(() => {
  'use strict';
  const map = document.querySelector('[data-field-map]');
  if (!map) return;

  const terrain = map.querySelector('[data-map-terrain]');
  const world = map.querySelector('[data-map-world]');
  const traveler = map.querySelector('[data-map-traveler]');
  const selection = map.querySelector('[data-map-selection]');
  const stay = selection.querySelector('[data-map-stay]');
  const destination = selection.querySelector('[data-map-destination]');
  const continueLink = selection.querySelector('[data-map-continue]');
  const landmarks = [...map.querySelectorAll('[data-landmark]')];
  const characters = [...map.querySelectorAll('[data-map-character]')];
  const motion = map.querySelector('[data-map-motion]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 600px)');

  const start = [37, 53];
  const steps = { ArrowUp: [0, -3], ArrowDown: [0, 3], ArrowLeft: [-2, 0], ArrowRight: [2, 0] };
  // Walkable clearings follow the shoreline in the two artwork crops.
  const desktopLand = [[15, 47], [24, 32], [49, 20], [65, 21], [81, 30], [88, 47], [85, 67], [68, 79], [53, 78], [33, 72], [20, 66]];
  const phoneLand = [[9, 44], [18, 28], [43, 19], [65, 20], [85, 31], [92, 47], [88, 67], [69, 79], [56, 80], [36, 74], [18, 66], [10, 56]];

  let [x, y] = start;
  let view = null;
  let target = null;
  let returnFocus = null;
  let frame = 0;
  let lastTime = 0;
  let stride = 0;
  const held = new Set();

  function setting(key, value) {
    try {
      if (value !== undefined) localStorage.setItem(key, value);
      return localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }
  function setCharacter(character) {
    map.dataset.traveler = character;
    for (const control of characters) control.setAttribute('aria-pressed', String(control.dataset.mapCharacter === character));
  }
  function pauseScenery(paused) {
    map.classList.toggle('is-motion-paused', paused);
    motion.textContent = paused ? 'Resume scenery' : 'Pause scenery';
  }

  setCharacter(setting('bs-map-traveler') === 'man' ? 'man' : 'woman');
  pauseScenery(setting('bs-map-scenery') === 'paused');
  for (const control of characters) {
    control.addEventListener('click', () => {
      const character = control.dataset.mapCharacter;
      setCharacter(character);
      setting('bs-map-traveler', character);
    });
  }
  motion.addEventListener('click', () => {
    const paused = !map.classList.contains('is-motion-paused');
    pauseScenery(paused);
    setting('bs-map-scenery', paused ? 'paused' : 'playing');
  });

  terrain.tabIndex = 0;
  terrain.setAttribute('aria-label', 'Walk the traveler around the project map');
  terrain.setAttribute('aria-describedby', 'field-map-help');
  map.querySelector('[data-map-help]').hidden = false;
  map.querySelector('[data-map-controls]').hidden = false;
  map.classList.add('is-playable');

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => map.classList.toggle('is-in-view', entry.isIntersecting)).observe(terrain);
  } else {
    map.classList.add('is-in-view');
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }
  function limitToLand(nextX, nextY) {
    const land = narrow.matches ? phoneLand : desktopLand;
    let inside = true;
    let closest = start;
    let best = Infinity;
    for (const [index, [ax, ay]] of land.entries()) {
      const [bx, by] = land[(index + 1) % land.length];
      const dx = bx - ax, dy = by - ay;
      if (dx * (nextY - ay) - dy * (nextX - ax) < 0) inside = false;
      const t = clamp(((nextX - ax) * dx + (nextY - ay) * dy) / (dx * dx + dy * dy), 0, 1);
      const px = ax + t * dx, py = ay + t * dy;
      const distance = Math.hypot(nextX - px, nextY - py);
      if (distance < best) {
        best = distance;
        closest = [px, py];
      }
    }
    return inside ? [nextX, nextY] : closest;
  }
  function camera() {
    if (!view) return;
    const [width, height, left, top, right, bottom] = view;
    const moveX = (start[0] - x) * width * .0016;
    const moveY = (start[1] - y) * height * .0014;
    world.style.setProperty('--camera-x', (reduced.matches ? 0 : clamp(moveX, -left, right)) + 'px');
    world.style.setProperty('--camera-y', (reduced.matches ? 0 : clamp(moveY, -top, bottom)) + 'px');
  }
  function measure() {
    const bounds = world.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const boxes = landmarks.map(landmark => landmark.getBoundingClientRect());
    // Camera pans with the traveler while keeping every project link in the frame.
    view = [
      bounds.width, bounds.height,
      Math.max(0, Math.min(bounds.width * .037, ...boxes.map(box => box.left - bounds.left - 3))),
      Math.max(0, Math.min(bounds.height * .037, ...boxes.map(box => box.top - bounds.top - 3))),
      Math.max(0, Math.min(bounds.width * .037, ...boxes.map(box => bounds.right - box.right - 3))),
      Math.max(0, Math.min(bounds.height * .037, ...boxes.map(box => bounds.bottom - box.bottom - 3)))
    ];
    camera();
  }
  if ('ResizeObserver' in window) {
    new ResizeObserver(measure).observe(terrain);
  } else {
    addEventListener('resize', measure);
  }
  document.fonts?.ready.then(measure);
  reduced.addEventListener('change', () => {
    camera();
    if (reduced.matches && target) {
      place(...target);
      stop();
    }
  });
  measure();

  function position(clientX, clientY) {
    const bounds = world.getBoundingClientRect();
    return [(clientX - bounds.left) / bounds.width * 100, (clientY - bounds.top) / bounds.height * 100];
  }
  function locationOf(landmark) {
    const icon = landmark.querySelector('img').getBoundingClientRect();
    return position(icon.left + icon.width / 2, icon.top + icon.height / 2);
  }
  function place(nextX, nextY) {
    if (Math.abs(nextX - x) > .001) traveler.style.setProperty('--facing', Math.sign(nextX - x));
    x = nextX;
    y = nextY;
    traveler.style.left = x + '%';
    traveler.style.top = y + '%';
    camera();
  }
  function nearbyLandmark() {
    return landmarks.find(landmark => {
      const [landmarkX, landmarkY] = locationOf(landmark);
      return Math.hypot((landmarkX - x) / 1.5, landmarkY - y) < 9;
    });
  }
  function markNearby(nearby) {
    for (const landmark of landmarks) landmark.classList.toggle('is-near', landmark === nearby);
  }
  function choose(landmark, source, keyboard) {
    returnFocus = source;
    destination.textContent = landmark.dataset.name;
    continueLink.href = landmark.href;
    markNearby(landmark);
    selection.hidden = false;
    if (keyboard) stay.focus();
    else selection.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function clearSelection(restoreFocus = false) {
    selection.hidden = true;
    markNearby(null);
    if (restoreFocus) returnFocus?.focus({ preventScroll: true });
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    target = null;
    traveler.classList.remove('is-walking');
    traveler.style.setProperty('--walk-frame', 0);
    if (selection.hidden && terrain === document.activeElement) markNearby(nearbyLandmark());
  }
  function tick(now) {
    const [width, height] = view;
    const elapsed = lastTime ? Math.min(40, now - lastTime) : 16;
    lastTime = now;
    const speed = clamp(width * .13, 70, 170);
    if (!target && held.size) {
      let dx = 0, dy = 0;
      for (const key of held) {
        dx += steps[key][0];
        dy += steps[key][1];
      }
      const distance = Math.hypot(dx * width, dy * height);
      const step = speed * elapsed / 10;
      if (distance) target = limitToLand(x + dx * step / distance, y + dy * step / distance);
    }
    if (!target) { stop(); return; }
    const [targetX, targetY] = target;
    const distance = Math.hypot((targetX - x) * width, (targetY - y) * height) / 100;
    if (distance < .04) { stop(); return; }

    const advance = Math.min(distance, speed * elapsed / 1000);
    const fraction = advance / distance;
    place(x + (targetX - x) * fraction, y + (targetY - y) * fraction);
    stride += advance;
    traveler.style.setProperty('--walk-frame', 1 + Math.floor(stride / Math.max(10, traveler.offsetHeight * .21)) % 4);
    if (fraction === 1) target = null;
    if (target || held.size) frame = requestAnimationFrame(tick);
    else stop();
  }
  function walk(nextX, nextY) {
    target = limitToLand(nextX, nextY);
    if (reduced.matches || !view) {
      place(...target);
      stop();
    } else if (!frame) {
      traveler.classList.add('is-walking');
      frame = requestAnimationFrame(tick);
    }
  }

  for (const landmark of landmarks) {
    landmark.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      held.clear();
      const [landmarkX, landmarkY] = locationOf(landmark);
      walk(landmarkX + (landmarkX < 50 ? 11 : -11), landmarkY + (landmarkY < 50 ? 6 : -6));
      choose(landmark, landmark, event.detail === 0);
    });
  }
  terrain.addEventListener('click', event => {
    if (event.target !== terrain && event.target !== world) return;
    terrain.focus({ preventScroll: true });
    held.clear();
    clearSelection();
    walk(...position(event.clientX, event.clientY));
  });
  terrain.addEventListener('keydown', event => {
    if (event.target !== terrain) return;
    if (Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      if (!reduced.matches && held.has(event.key)) return;
      if (!reduced.matches) held.add(event.key);
      clearSelection();
      const [dx, dy] = steps[event.key];
      const [baseX, baseY] = target || [x, y];
      walk(baseX + dx, baseY + dy);
    } else if (event.key === 'Enter' && !event.repeat) {
      event.preventDefault();
      const nearby = nearbyLandmark();
      if (nearby) {
        held.clear();
        stop();
        choose(nearby, terrain, true);
      }
    }
  });
  terrain.addEventListener('keyup', event => held.delete(event.key));
  terrain.addEventListener('blur', () => held.clear());
  addEventListener('blur', () => held.clear());
  map.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !selection.hidden) clearSelection(true);
  });
  stay.addEventListener('click', () => clearSelection(true));
  continueLink.addEventListener('click', () => clearSelection(true));
})();
