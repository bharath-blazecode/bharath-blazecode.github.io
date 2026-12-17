// Homepage responder, chess launcher and Experience path.
(() => {
  'use strict';
  const here = document.currentScript ? document.currentScript.src : location.href;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Responder: one short loop per pose, then still. Other poses are fetched ahead so a change never flashes.
  const responder = document.querySelector('[data-responder]');
  function pose(name) {
    if (!responder || reduced.matches) return;
    responder.classList.remove('is-playing');
    responder.dataset.pose = name;
    void responder.getBoundingClientRect();
    responder.classList.add('is-playing');
  }
  if (responder) {
    const sprite = name => new URL(`../assets/incident-responder/${name}.png`, here).href;
    responder.addEventListener('animationend', event => {
      if (event.animationName === 'walk-in') { responder.classList.remove('is-walking'); pose('idle'); return; }
      responder.classList.remove('is-playing');
      responder.dataset.pose = 'idle';
    });
    // Walk in once the walking frames have arrived, so nothing flashes.
    addEventListener('load', () => {
      const walk = new Image();
      walk.onload = () => responder.classList.add('is-here', 'is-walking');
      walk.onerror = () => { responder.classList.add('is-here'); pose('idle'); };
      walk.src = sprite('walk');
      for (const name of ['point', 'scan']) new Image().src = sprite(name);
    }, { once: true });
    responder.addEventListener('pointerenter', () => { if (!responder.classList.contains('is-walking')) pose('point'); });
    responder.addEventListener('click', () => { const opener = document.querySelector('[data-terminal-open]'); if (opener) opener.click(); });
    const actions = document.querySelector('.hero-actions');
    if (actions) actions.addEventListener('pointerenter', () => pose('point'));
  }

  // Chess loads only when asked for.
  const chess = document.querySelector('[data-chess]');
  if (chess) {
    const begin = chess.querySelector('[data-chess-start]');
    const game = chess.querySelector('[data-chess-game]');
    begin.addEventListener('click', async () => {
      begin.disabled = true;
      try {
        const { startChess } = await import(new URL('chess.js', here).href);
        startChess(game, { trigger: begin });
      } catch (_) {
        begin.disabled = false;
      }
    });
  }

  // Experience: each role becomes a point on the path. One role at a time shows in the panel.
  const experience = document.getElementById('experience');
  const xpPath = document.querySelector('[data-experience-path]');
  const xpStops = document.querySelector('[data-experience-stops]');
  const xpRoles = document.querySelector('[data-experience-roles]');
  const xpEmpty = document.querySelector('[data-experience-empty]');
  const xpHead = document.querySelector('[data-experience-detail-head]');
  const xpClose = document.querySelector('[data-experience-close]');
  const xpStatus = document.querySelector('[data-experience-status]');
  const roles = xpRoles ? [...xpRoles.querySelectorAll(':scope > .role')] : [];
  const roleInfo = roles.map(role => {
    const summary = role.querySelector(':scope > summary');
    const time = summary && summary.querySelector('.role-time');
    return {
      role,
      date: time && time.firstChild.textContent.trim(),
      organisation: summary && summary.querySelector('.role-title > strong'),
      title: summary && summary.querySelector('.role-title > span')
    };
  });
  if (experience && xpPath && xpStops && xpEmpty && xpHead && xpClose && xpStatus && roleInfo.length &&
      roleInfo.every(item => item.role.id && item.role.dataset.pathLabel && item.date && item.organisation && item.title)) {
    let selected = null;
    let printing = false;
    const buttons = roleInfo.map(({ role, date, organisation, title }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'experience-stop';
      button.dataset.experienceTarget = role.id;
      button.setAttribute('aria-controls', role.id);
      button.setAttribute('aria-expanded', 'false');
      const full = organisation.textContent.trim();
      // Same order as the visible text, so the spoken name contains what is on screen.
      const extra = role.dataset.pathLabel === full ? '' : `, ${full}`;
      button.setAttribute('aria-label', `${date}, ${role.dataset.pathLabel}, ${title.textContent}${extra}`);
      const marker = document.createElement('span');
      marker.className = 'experience-marker';
      marker.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.className = 'experience-stop-label';
      for (const [className, value] of [['experience-stop-date', date], ['experience-stop-name', role.dataset.pathLabel], ['experience-stop-role', title.textContent]]) {
        const part = document.createElement('span');
        part.className = className;
        part.textContent = value;
        // The space keeps the words apart when the text is read as one string; flex layout does not show it.
        label.append(part, ' ');
      }
      button.append(marker, label);
      xpStops.append(button);
      return button;
    });
    const phone = matchMedia('(max-width: 760px)');
    const layout = xpRoles.closest('.experience-layout');
    const layoutAnchor = document.createComment('Experience detail panel');
    layout.before(layoutAnchor);
    function positionPanel() {
      layoutAnchor.after(layout);
      if (phone.matches && selected && !printing) buttons[roles.indexOf(selected)].after(layout);
    }
    phone.addEventListener('change', positionPanel);
    function selectRole(next, restoreFocus = false, announce = true) {
      const previous = selected;
      selected = next;
      positionPanel();
      roles.forEach((role, index) => {
        const active = role === next;
        role.hidden = !active;
        role.open = active;
        buttons[index].setAttribute('aria-expanded', String(active));
      });
      xpHead.hidden = !next;
      xpRoles.hidden = !next;
      xpEmpty.hidden = Boolean(next);
      if (announce) xpStatus.textContent = next ? `${next.querySelector('.role-title > span').textContent}, ${next.dataset.pathLabel}. Details opened.` : 'Role details closed.';
      if (restoreFocus && previous) buttons[roles.indexOf(previous)].focus();
    }
    buttons.forEach((button, index) => button.addEventListener('click', () => {
      const next = selected === roles[index] ? null : roles[index];
      selectRole(next);
      // On phones the path scrolls sideways; keep the chosen point in view.
      if (next && !phone.matches) button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
    }));
    xpClose.addEventListener('click', () => selectRole(null, true));
    experience.addEventListener('keydown', event => {
      if (event.key === 'Escape' && selected) { event.preventDefault(); selectRole(null, true); }
    });
    roles.forEach(role => {
      role.querySelector('summary').addEventListener('click', event => event.preventDefault());
      role.addEventListener('toggle', () => { if (!printing && role === selected && !role.open) selectRole(null, role.contains(document.activeElement)); });
    });
    addEventListener('beforeprint', () => { printing = true; positionPanel(); roles.forEach(role => { role.open = true; }); });
    addEventListener('afterprint', () => { printing = false; positionPanel(); roles.forEach(role => { role.open = role === selected; }); });
    experience.classList.add('has-experience-path');
    // The first role is open to begin with, so the panel is never empty on first view.
    selectRole(roles[0], false, false);
    xpPath.hidden = false;
  }

})();
