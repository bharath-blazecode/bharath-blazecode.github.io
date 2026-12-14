// Project links stay usable while the map is loading or when JavaScript is disabled.
(() => {
  'use strict';
  const map = document.querySelector('[data-field-map]');
  if (!map) return;
  const terrain = map.querySelector('[data-map-terrain]');
  const traveler = map.querySelector('[data-map-traveler]');
  const selection = map.querySelector('[data-map-selection]');
  const stay = selection.querySelector('[data-map-stay]');
  const destination = selection.querySelector('[data-map-destination]');
  const continueLink = selection.querySelector('[data-map-continue]');
  const landmarks = [...map.querySelectorAll('[data-landmark]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const steps = { ArrowUp: [0, -3], ArrowDown: [0, 3], ArrowLeft: [-2, 0], ArrowRight: [2, 0] };
  let x = 37, y = 53, frame = 0;
  let returnFocus = null;

  terrain.tabIndex = 0;
  terrain.setAttribute('aria-label', 'Walk the traveler around the project map');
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
    const facing = nextX === x ? traveler.style.getPropertyValue('--facing') : Math.sign(nextX - x);
    x = Math.min(95, Math.max(5, nextX));
    y = Math.min(89, Math.max(9, nextY));
    traveler.style.left = x + '%';
    traveler.style.top = y + '%';
    if (facing) traveler.style.setProperty('--facing', facing);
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
  function walk(target) {
    cancelAnimationFrame(frame);
    markNearby(null);
    const startX = x, startY = y, start = performance.now();
    const duration = reduced.matches ? 0 : Math.min(740, 180 + Math.hypot(target[0] - x, target[1] - y) * 7);
    function tick(now) {
      const progress = duration ? Math.min(1, (now - start) / duration) : 1;
      place(startX + (target[0] - startX) * progress, startY + (target[1] - startY) * progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else {
        traveler.classList.remove('is-walking');
      }
    }
    traveler.classList.add('is-walking');
    frame = requestAnimationFrame(tick);
  }
  landmarks.forEach(landmark => landmark.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const [landmarkX, landmarkY] = locationOf(landmark);
    // Stop on the clearing side of the landmark, away from the shoreline.
    walk([landmarkX + (landmarkX < 50 ? 11 : -11), landmarkY + (landmarkY < 50 ? 6 : -6)]);
    choose(landmark, landmark, event.detail === 0);
  }));
  terrain.addEventListener('click', event => {
    if (event.target !== terrain) return;
    terrain.focus({ preventScroll: true });
    clearSelection();
    walk(position(event.clientX, event.clientY));
  });
  terrain.addEventListener('keydown', event => {
    if (event.target !== terrain) return;
    if (Object.hasOwn(steps, event.key)) {
      event.preventDefault();
      cancelAnimationFrame(frame);
      traveler.classList.remove('is-walking');
      clearSelection();
      const [dx, dy] = steps[event.key];
      place(x + dx, y + dy);
      markNearby(nearbyLandmark());
    } else if (event.key === 'Enter' && !event.repeat) {
      event.preventDefault();
      const nearby = nearbyLandmark();
      if (nearby) choose(nearby, terrain, true);
    }
  });
  map.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !selection.hidden) clearSelection(true);
  });
  stay.addEventListener('click', () => clearSelection(true));
  continueLink.addEventListener('click', () => clearSelection(true));
})();
