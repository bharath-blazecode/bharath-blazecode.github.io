// Project links stay usable while the map is loading or when JavaScript is disabled.
(() => {
  'use strict';
  const map = document.querySelector('[data-field-map]');
  if (!map) return;
  const terrain = map.querySelector('[data-map-terrain]');
  const bird = map.querySelector('[data-map-bird]');
  const dialog = map.querySelector('[data-map-dialog]');
  if (typeof dialog.showModal !== 'function') return;
  const destination = dialog.querySelector('[data-map-destination]');
  const continueLink = dialog.querySelector('[data-map-continue]');
  const landmarks = [...map.querySelectorAll('[data-landmark]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const steps = { ArrowUp: [0, -3], ArrowDown: [0, 3], ArrowLeft: [-2, 0], ArrowRight: [2, 0] };
  let x = 50, y = 49, frame = 0;
  let lastLandmark = null;
  let returnFocus = null;

  terrain.tabIndex = 0;
  terrain.setAttribute('aria-label', 'Walk the bird around the project map');
  terrain.setAttribute('aria-describedby', 'field-map-help');
  map.querySelector('[data-map-help]').hidden = false;
  map.classList.add('is-playable');

  function position(clientX, clientY) {
    const bounds = terrain.getBoundingClientRect();
    return [(clientX - bounds.left) / bounds.width * 100, (clientY - bounds.top) / bounds.height * 100];
  }
  function locationOf(landmark) {
    const icon = landmark.querySelector('img').getBoundingClientRect();
    return position(icon.left + icon.width / 2, icon.top + icon.height / 2);
  }
  function place(nextX, nextY) {
    const facing = nextX === x ? bird.style.getPropertyValue('--facing') : Math.sign(nextX - x);
    x = Math.min(95, Math.max(5, nextX));
    y = Math.min(89, Math.max(9, nextY));
    bird.style.left = x + '%';
    bird.style.top = y + '%';
    if (facing) bird.style.setProperty('--facing', facing);
  }
  function open(landmark, source) {
    lastLandmark = landmark;
    returnFocus = source;
    destination.textContent = landmark.dataset.name;
    continueLink.href = landmark.href;
    map.classList.add('is-reading');
    dialog.showModal();
  }
  function walk(target, landmark) {
    cancelAnimationFrame(frame);
    const startX = x, startY = y, start = performance.now();
    const duration = reduced.matches ? 0 : Math.min(740, 180 + Math.hypot(target[0] - x, target[1] - y) * 7);
    function tick(now) {
      const progress = duration ? Math.min(1, (now - start) / duration) : 1;
      place(startX + (target[0] - startX) * progress, startY + (target[1] - startY) * progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else {
        bird.classList.remove('is-walking');
        if (landmark) open(landmark, landmark);
      }
    }
    bird.classList.add('is-walking');
    frame = requestAnimationFrame(tick);
  }
  landmarks.forEach(landmark => landmark.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    walk(locationOf(landmark), landmark);
  }));
  terrain.addEventListener('click', event => {
    if (event.target !== terrain) return;
    terrain.focus({ preventScroll: true });
    lastLandmark = null;
    walk(position(event.clientX, event.clientY));
  });
  terrain.addEventListener('keydown', event => {
    if (event.target !== terrain || !Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    cancelAnimationFrame(frame);
    bird.classList.remove('is-walking');
    const [dx, dy] = steps[event.key];
    place(x + dx, y + dy);
    const nearby = landmarks.find(landmark => {
      const [landmarkX, landmarkY] = locationOf(landmark);
      return Math.hypot((landmarkX - x) / 1.5, landmarkY - y) < 6;
    });
    if (nearby && nearby !== lastLandmark) open(nearby, terrain);
    if (!nearby) lastLandmark = null;
  });
  dialog.addEventListener('close', () => {
    map.classList.remove('is-reading');
    returnFocus?.focus({ preventScroll: true });
  });
  continueLink.addEventListener('click', () => dialog.close());
})();
