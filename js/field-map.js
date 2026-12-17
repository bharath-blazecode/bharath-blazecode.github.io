(() => {
  'use strict';

  const root = document.querySelector('[data-field-map]');
  const canvas = root?.querySelector('[data-map-terrain]');
  const context = canvas?.getContext('2d');
  if (!root || !context) return;

  const source = document.currentScript.src;
  import(new URL('signal-scene.js', source)).then(start).catch(() => {
    // The project links remain available if the game cannot start.
  });

  function start({ createScene, floor, height, worldWidth, groundSections, platforms, coinLocations, stations }) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const links = [...root.querySelectorAll('[data-landmark]')];
    const choice = root.querySelector('[data-map-selection]');
    const motion = root.querySelector('[data-map-motion]');
    const inspect = root.querySelector('[data-map-inspect]');
    const status = root.querySelector('[data-map-nearby]');
    const progress = root.querySelector('[data-map-progress]');
    const discovered = root.querySelector('[data-map-discovered]');
    const coinCount = root.querySelector('[data-map-coins]');
    const surfaces = [...platforms, ...groundSections];
    const picker = root.querySelector('[data-map-picker]');
    const stay = root.querySelector('[data-map-stay]');
    const open = root.querySelector('[data-map-continue]');
    const characters = [...root.querySelectorAll('[data-map-character]')];

    const draw = createScene(context);
    const held = new Map();
    const found = new Set();
    const actions = { ArrowLeft: -1, ArrowRight: 1 };
    const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
    const state = { x: 81, y: floor, camera: 0, facing: 1, pose: 0, clock: 0, nearby: -1, found, coins: new Set(), shadow: floor };
    let velocity = 0;
    let airDirection = 0;
    let airTravel = 0;
    let checkpoint = groundSections[0];
    let stepDistance = 0;
    let grounded = true;
    let target = null;
    let returnFocus = null;
    let frame = 0;
    let previousTime = 0;
    let visible = true;
    let paused = setting('bs-map-scenery') === 'paused';

    stations.forEach((station, index) => {
      station.name = links[index].dataset.name;
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = station.name;
      picker.append(option);
    });
    root.querySelector('[data-map-links]').open = false;
    for (const control of root.querySelectorAll('[data-map-controls]')) control.hidden = false;
    progress.hidden = false;
    coinCount.textContent = `0 of ${coinLocations.length} coins`;

    function setting(key, value) {
      try {
        if (value !== undefined) localStorage.setItem(key, value);
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    }

    function setTraveler(character) {
      state.character = character;
      for (const control of characters) control.setAttribute('aria-pressed', String(control.dataset.mapCharacter === character));
      render();
    }

    function render() {
      draw(state, render);
    }

    function resize() {
      const { width, height: displayHeight } = canvas.getBoundingClientRect();
      if (!width || !displayHeight) return;
      state.width = Math.min(worldWidth, Math.round(width * height / displayHeight));
      canvas.width = state.width;
      canvas.height = height;
      centerCamera(1);
      render();
    }

    function centerCamera(easing) {
      const end = clamp(state.x - state.width * .42, 0, worldWidth - state.width);
      state.camera += (end - state.camera) * (reduced.matches ? 1 : easing);
      if (Math.abs(end - state.camera) < .3) state.camera = end;
    }

    function nearest(x, radius, matches) {
      let result = -1;
      for (const [index, station] of stations.entries()) {
        const distance = Math.abs(x - station.x);
        if (distance <= radius && matches(station)) {
          result = index;
          radius = distance;
        }
      }
      return result;
    }

    function updateProximity() {
      const next = nearest(state.x, 43, station => Math.abs(state.y - station.y) < 19);
      if (next === state.nearby) return;
      state.nearby = next;
      inspect.setAttribute('aria-disabled', String(next < 0));
      status.textContent = next < 0 ? 'Find a landmark to inspect.' : `Nearby: ${stations[next].name}.`;
    }

    function closeChoice(restoreFocus) {
      if (choice.hidden) return;
      choice.hidden = true;
      if (restoreFocus) returnFocus?.focus({ preventScroll: true });
    }

    function discover(index, opener) {
      if (index < 0) return;
      const station = stations[index];
      found.add(index);
      discovered.textContent = `${found.size} of ${stations.length} found`;
      choice.querySelector('[data-map-destination]').textContent = station.name;
      choice.querySelector('[data-map-description]').textContent = station.description;
      open.href = links[index].href;
      choice.hidden = false;
      returnFocus = opener;
      // Keyboard users go directly to the newly available actions.
      if (opener.matches(':focus-visible')) stay.focus({ preventScroll: true });
      choice.scrollIntoView({ block: 'nearest' });
      render();
    }

    function update(dt) {
      const heldDirection = [...held.values()].reduce((sum, value) => sum + value, 0);
      const direction = heldDirection || (airTravel > 0 ? airDirection : 0);
      const begin = state.x;
      if (direction) {
        const step = heldDirection ? 137 * dt : Math.min(137 * dt, airTravel);
        state.x = clamp(begin + Math.sign(direction) * step, 14, worldWidth - 14);
        if (!heldDirection) airTravel -= step;
      } else if (target) {
        const distance = target.x - begin;
        const forward = Math.sign(distance);
        const step = Math.min(Math.abs(distance), 154 * dt);
        state.x = begin + forward * step;
        if (step >= Math.abs(distance)) {
          const { station } = target;
          target = null;
          if (station >= 0) discover(station, canvas);
        }
      }

      const before = state.y;
      velocity += 452 * dt;
      state.y += velocity * dt;
      const below = surfaces.filter(surface =>
        state.x >= surface.x && state.x <= surface.x + surface.width && before <= surface.y);
      const landing = velocity >= 0 && below.find(surface => state.y >= surface.y);
      state.shadow = Math.min(...below.map(surface => surface.y), height + 10);
      grounded = Boolean(landing);
      if (landing) {
        state.y = landing.y;
        velocity = 0;
        airDirection = 0;
        if (landing.y === floor) checkpoint = landing;
      } else if (state.y > height + 18) {
        // A missed jump returns to the latest bank and preserves discoveries.
        state.x = checkpoint.x + 24;
        state.y = floor;
        velocity = 0;
        grounded = true;
        airDirection = 0;
        target = null;
        held.clear();
        centerCamera(1);
      }
      for (const [index, coin] of coinLocations.entries()) {
        if (state.coins.has(index) || Math.abs(state.x - coin.x) >= 11 ||
            coin.y > state.y + 3 || coin.y < state.y - 34) continue;
        state.coins.add(index);
        coinCount.textContent = `${state.coins.size} of ${coinLocations.length} coins`;
      }
      const distance = state.x - begin;
      if (distance) state.facing = Math.sign(distance);
      stepDistance += Math.abs(distance);
      state.pose = grounded ? (distance ? 1 + Math.floor(stepDistance / 7) % 4 : 0) : 2;
      updateProximity();
      centerCamera(Math.min(1, dt * 8));
    }

    function tick(now) {
      frame = 0;
      const dt = previousTime ? Math.min(.04, (now - previousTime) / 1000) : .016;
      previousTime = now;
      if (!paused && !reduced.matches) state.clock += dt;
      update(dt);
      render();
      animate();
    }

    function animate() {
      if (frame || !visible || document.hidden) return;
      const cameraEnd = clamp(state.x - state.width * .42, 0, worldWidth - state.width);
      if ((!paused && !reduced.matches) || held.size || target || !grounded || state.pose ||
          Math.abs(state.camera - cameraEnd) > .3) {
        frame = requestAnimationFrame(tick);
      } else {
        previousTime = 0;
      }
    }

    function stopInputs() {
      held.clear();
      previousTime = 0;
    }

    function beginMove(input, direction) {
      if (held.has(input)) return;
      closeChoice(false);
      target = null;
      airTravel = 0;
      held.set(input, direction);
      // A quick tap or key press should still advance at least one step.
      state.x = clamp(state.x + direction * 9, 14, worldWidth - 14);
      state.facing = direction;
      updateProximity();
      animate();
    }

    function jump(direction = 0) {
      if (!grounded) return;
      closeChoice(false);
      grounded = false;
      velocity = -223;
      airDirection = direction;
      airTravel = direction ? 66 : 0;
      animate();
    }

    for (const control of characters) {
      control.addEventListener('click', () => {
        setTraveler(control.dataset.mapCharacter);
        setting('bs-map-traveler', state.character);
      });
    }
    motion.hidden = reduced.matches;
    motion.textContent = paused ? 'Resume scenery' : 'Pause scenery';
    motion.addEventListener('click', () => {
      paused = !paused;
      motion.textContent = paused ? 'Resume scenery' : 'Pause scenery';
      setting('bs-map-scenery', paused ? 'paused' : 'playing');
      animate();
    });
    reduced.addEventListener('change', () => {
      motion.hidden = reduced.matches;
      centerCamera(1);
      render();
      animate();
    });
    picker.addEventListener('change', () => {
      if (picker.value === '') return;
      const index = Number(picker.value);
      const station = stations[index];
      picker.value = '';
      stopInputs();
      target = null;
      airTravel = 0;
      velocity = 0;
      grounded = true;
      state.x = station.x - 16;
      state.y = station.y;
      state.shadow = station.y;
      state.facing = 1;
      state.pose = 0;
      checkpoint = groundSections.findLast(bank => bank.x <= station.x);
      centerCamera(1);
      updateProximity();
      discover(index, picker);
      animate();
    });
    inspect.addEventListener('click', () => discover(state.nearby, inspect));
    root.querySelector('[data-map-jump]').addEventListener('click', event => {
      jump(event.pointerType === 'touch' && !held.size ? state.facing : 0);
    });
    stay.addEventListener('click', () => closeChoice(true));

    for (const button of root.querySelectorAll('[data-map-move]')) {
      const direction = Number(button.dataset.mapMove);
      button.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        button.setPointerCapture(event.pointerId);
        beginMove(event.pointerId, direction);
      });
      button.addEventListener('lostpointercapture', event => held.delete(event.pointerId));
      button.addEventListener('click', event => {
        if (event.detail !== 0) return;
        beginMove(button, direction);
        held.delete(button);
      });
    }

    canvas.addEventListener('pointerup', event => {
      if (event.button !== 0) return;
      canvas.focus({ preventScroll: true });
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) * state.width / rect.width + state.camera;
      const y = (event.clientY - rect.top) * height / rect.height;
      const station = nearest(x, 34, site => y >= site.y - 64 && y <= site.y + 5);
      if (station >= 0) {
        if (Math.abs(state.y - stations[station].y) < 19 && Math.abs(state.x - stations[station].x) < 53) {
          discover(station, canvas);
          return;
        }
        if (Math.abs(state.y - stations[station].y) >= 19) {
          status.textContent = 'Jump up to the landmark to inspect it.';
          return;
        }
      }
      const surface = surfaces.find(item => item.y === state.y &&
        state.x >= item.x && state.x <= item.x + item.width);
      if (!surface) return;
      stopInputs();
      closeChoice(false);
      const destination = station < 0 ? x : stations[station].x - 24;
      // Tap-to-walk stays on the current platform. Gaps require a jump.
      const end = clamp(destination, surface.x + 14, surface.x + surface.width - 14);
      target = { x: end, station: station >= 0 && Math.abs(end - stations[station].x) < 43 ? station : -1 };
      animate();
    });

    canvas.addEventListener('keydown', event => {
      if (!(Object.hasOwn(actions, event.key) || ['ArrowUp', ' ', 'Enter'].includes(event.key))) return;
      event.preventDefault();
      if (Object.hasOwn(actions, event.key)) beginMove(event.key, actions[event.key]);
      else if (!event.repeat && event.key === 'Enter') discover(state.nearby, canvas);
      else if (!event.repeat) jump();
    });
    addEventListener('keyup', event => held.delete(event.key));
    addEventListener('blur', stopInputs);
    canvas.addEventListener('blur', stopInputs);
    root.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeChoice(true);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopInputs();
      else animate();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) stopInputs();
        else animate();
      }).observe(canvas);
    }

    resize();
    updateProximity();
    setTraveler(setting('bs-map-traveler') === 'man' ? 'man' : 'woman');
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else addEventListener('resize', resize);
    animate();
  }
})();
