(() => {
  "use strict";
  if (window.TownTeleport) return;

  const routeFor = id => id === "community" ? "#" : "#region/" + id;
  const travelerName = () => TownJourney.current()?.name || "访客";
  const ringMarkup = '<i></i><i></i><i></i>';
  let app, travelDialog, status;
  let scene = null, trip = null, locationId = 'community', mapOrigin = null;
  let pendingAnchorFocus = null;

  function squares(count, scatter) {
    return Array.from({ length: count }, (_, index) => {
      const angle = 360 * index / count + (index % 3) * 3;
      return '<i style="--angle:' + angle + 'deg;--delay:-' + (index * .27).toFixed(2) + 's;' +
        '--distance:' + (scatter ? 24 + (index * 17) % 70 : 6 + (index * 7) % 14) + 'px"></i>';
    }).join('');
  }

  function mountView({region,changed}) {
    if (!changed) return;
    if (!region) {
      scene = null;
      return;
    }
    const id = locationId = region.id;
    const host = id === "community" ? world : document.getElementById("region-world");
    const [x,y] = region.scene.spawn;
    host.querySelector(".tt-scene")?.remove();
    const layer = document.createElement('div');
    layer.className = 'tt-scene';
    layer.style.setProperty('--tt-x', x + '%');
    layer.style.setProperty('--tt-y', y + '%');
    layer.innerHTML = '<div class="tt-station"><span class="tt-portal-burst" aria-hidden="true"></span>' +
      '<div class="tt-ground-runes" aria-hidden="true">' + ringMarkup + '</div>' +
      '<span class="tt-sky-beam" aria-hidden="true"><i></i><i></i></span>' +
      '<span class="tt-motes" aria-hidden="true">' + squares(10, true) + '</span>' +
      '<button type="button" class="tt-anchor" aria-label="打开地图总览">' +
      '<span class="tt-spire-aura" aria-hidden="true"></span>' +
      '<span class="tt-spire" aria-hidden="true"></span>' +
      '<span class="tt-rune-band" aria-hidden="true"><i></i><i></i></span></button></div>';
    host.insertBefore(layer, host.querySelector("#region-actors"));
    scene = {host, layer, station: layer.querySelector(".tt-station"), anchor: layer.querySelector(".tt-anchor")};
    if (trip?.committed && trip.destination === id) beginArrival(trip);
  }

  function rememberDeparture() {
    if (!scene) return;
    const point = scene.station.getBoundingClientRect();
    const bounds = scene.host.getBoundingClientRect();
    const style = getComputedStyle(scene.host);
    const actor = TownJourney.current();
    const pose = actor && TownCharacters.getCharacter(actor.role).character.position;
    const scale = bounds.width / scene.host.offsetWidth || 1;
    const home = locationId === "community";
    const originX = pose && bounds.left + (pose.x*16 + (home ? centralOffset : 0)) * scale;
    const originY = pose && bounds.top + pose.y*16*scale;
    const visible = pose && originX>0 && originX<innerWidth && originY>0 && originY<innerHeight;
    mapOrigin = {
      id: locationId, x: point.left, y: point.top,
      dx: visible ? originX-point.left : 20, dy: visible ? originY-point.top : 12,
      spriteSize: (home ? 64 : 110) * scale,
      background: {
        left: bounds.left + "px", top: bounds.top + "px",
        width: bounds.width + "px", height: bounds.height + "px",
        backgroundImage: home ? 'url("' + town.toDataURL("image/webp",.8) + '")' : style.backgroundImage,
        backgroundSize: "100% 100%", backgroundRepeat: "no-repeat",
      },
    };
  }

  function openMap() {
    if (trip || location.hash === "#atlas") return false;
    pendingAnchorFocus = null;
    rememberDeparture();
    location.hash = "atlas";
    return true;
  }

  function focusRestoredAnchor() {
    if (!pendingAnchorFocus || !scene || locationId !== pendingAnchorFocus) return;
    if (getComputedStyle(scene.anchor).visibility === 'hidden') return;
    pendingAnchorFocus = null;
    const current = document.activeElement;
    if (current && current !== document.body && current.id !== 'region-title' && current !== scene.anchor &&
        !current.closest('.tt-travel')) return;
    const bounds = scene.anchor.getBoundingClientRect();
    const onScreen = bounds.right > 16 && bounds.left < innerWidth - 16 && bounds.bottom > 75 && bounds.top < innerHeight - 24;
    const target = onScreen ? scene.anchor : document.querySelector('.region-hud a[href="#atlas"], #open-atlas');
    target?.focus({preventScroll: true});
  }

  function restoreAnchor(id) {
    pendingAnchorFocus = id;
    focusRestoredAnchor();
  }

  function closeMap() {
    if (location.hash !== '#atlas') return false;
    if (trip) return true;
    const id = mapOrigin?.id || locationId;
    mapOrigin = null;
    location.hash = routeFor(id);
    restoreAnchor(id);
    return true;
  }

  function prepareOverlay(activeTrip, origin) {
    travelDialog.style.setProperty('--tt-size', (origin?.spriteSize || 76) + 'px');
    travelDialog.className = 'tt-travel ' + (activeTrip.reduced ? 'tt-reduced' : 'tt-flight');
    const backdrop = travelDialog.querySelector('.tt-memory');
    backdrop.removeAttribute('style');
    if (origin?.background) Object.assign(backdrop.style, origin.background);
    const sourceOnscreen = origin && origin.y > 90 && origin.y < innerHeight - 32;
    travelDialog.style.setProperty('--tt-source-x', (sourceOnscreen ? Math.min(innerWidth - 35, Math.max(35, origin.x)) : innerWidth * .5) + 'px');
    travelDialog.style.setProperty('--tt-source-y', (sourceOnscreen ? origin.y : innerHeight * .59) + 'px');
    travelDialog.style.setProperty('--tt-origin-x', (sourceOnscreen ? origin.dx : 20) + 'px');
    travelDialog.style.setProperty('--tt-origin-y', (sourceOnscreen ? origin.dy : 13) + 'px');
    travelDialog.querySelector('.tt-travel-title').textContent = '前往 ' + activeTrip.title;
    TownJourney.portrait(travelDialog.querySelector('canvas'));
    travelDialog.setAttribute('aria-label', travelerName() + ' 传送中');
    travelDialog.showModal();
    travelDialog.querySelector('.tt-skip').focus({ preventScroll: true });
  }

  function commitTrip(activeTrip) {
    if (trip !== activeTrip || activeTrip.committed) return;
    clearTimeout(activeTrip.midpoint);
    activeTrip.committed = true;
    location.hash = routeFor(activeTrip.destination);
    // Fall back to the routed DOM if the host dispatches its view hook on another tick.
    activeTrip.fallback = setTimeout(() => {
      if (trip !== activeTrip || activeTrip.arrived) return;
      beginArrival(activeTrip);
    }, 130);
  }

  function beginArrival(activeTrip) {
    if (trip !== activeTrip || activeTrip.arrived) return;
    activeTrip.arrived = true;
    clearTimeout(activeTrip.fallback);
    if (activeTrip.skipped) {
      finishTrip(activeTrip);
      return;
    }
    travelDialog.classList.add('tt-arrived');
    if (!activeTrip.reduced) scene?.layer.classList.add('tt-landing');
    activeTrip.end = setTimeout(() => finishTrip(activeTrip), activeTrip.reduced ? 140 : 825);
  }

  function finishTrip(activeTrip) {
    if (trip !== activeTrip) return;
    clearTimeout(activeTrip.midpoint);
    clearTimeout(activeTrip.fallback);
    clearTimeout(activeTrip.end);
    trip = null;
    mapOrigin = null;
    scene?.layer.classList.remove('tt-landing');
    travelDialog.close();
    document.body.classList.remove('teleporting');
    status.textContent = travelerName() + ' 已到达' + activeTrip.title;
    if (locationId === activeTrip.destination) restoreAnchor(activeTrip.destination);
  }

  function skipTrip() {
    const activeTrip = trip;
    if (!activeTrip) return;
    activeTrip.skipped = true;
    if (activeTrip.arrived) finishTrip(activeTrip);
    else commitTrip(activeTrip);
  }

  function goTo(id) {
    if (trip) return true;
    if (id === "home") id = "community";
    const region = window.townRegions?.find(candidate => candidate.id === id);
    if (!region) return false;
    if (id === locationId) {
      if (!closeMap()) restoreAnchor(id);
      return true;
    }
    if (scene) rememberDeparture();
    const activeTrip = { destination: id, title: region.title, reduced: paused, startHash: location.hash };
    pendingAnchorFocus = null;
    trip = activeTrip;
    status.textContent = '';
    document.body.classList.add('teleporting');
    prepareOverlay(activeTrip, mapOrigin);
    activeTrip.midpoint = setTimeout(() => commitTrip(activeTrip), activeTrip.reduced ? 80 : 760);
    return true;
  }

  function handleClick(event) {
    if (!(event.target instanceof Element) || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (target.closest('.tt-anchor, #open-atlas')) {
      event.preventDefault();
      openMap();
      return;
    }
    if (target.closest('[data-close-map]') && closeMap()) {
      event.preventDefault();
      return;
    }
    if (target.closest('a[href="#atlas"]')) {
      if (openMap()) event.preventDefault();
      return;
    }
    if (target.closest('#atlas-app a[href="#"], #atlas-app a[href="#home"]') && goTo('home')) {
      event.preventDefault();
      return;
    }
    const link = target.closest('a[href^="#region/"]');
    const id = link?.hash.match(/^#region\/([^/]+)$/)?.[1];
    if (id && goTo(id)) event.preventDefault();
  }

  function init() {
    if (app) return;
    app = document.getElementById('atlas-app');
    status = document.createElement('div');
    status.className = 'tt-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    travelDialog = document.createElement('dialog');
    travelDialog.className = 'tt-travel';
    travelDialog.innerHTML = '<div class="tt-world" aria-hidden="true"><i class="tt-memory"></i>' +
      '<div class="tt-source"><div class="tt-ground-runes">' + ringMarkup + '</div>' +
      '<div class="tt-source-spread">' + squares(18, true) + '</div><i class="tt-beam"></i><canvas class="tt-traveler" width="64" height="64"></canvas></div>' +
      '<div class="tt-tunnel"><i class="tt-vortex"></i><i class="tt-vortex tt-outer"></i>' +
      '<div class="tt-rays">' + squares(26, true) + '</div><i class="tt-flash"></i></div></div>' +
      '<p class="tt-travel-title"></p><button type="button" class="tt-skip">跳过动画</button>';
    document.body.append(status, travelDialog);
    travelDialog.querySelector('.tt-skip').addEventListener('click', skipTrip);
    travelDialog.addEventListener('cancel', event => {
      event.preventDefault();
      skipTrip();
    });

    window.addEventListener('town-view-change', event => { mountView(event.detail); focusRestoredAnchor(); });
    window.addEventListener('hashchange', event => {
      if (!trip) return;
      const expected = trip.committed ? routeFor(trip.destination) : trip.startHash;
      if (new URL(event.newURL).hash.replace(/^#/, '') === expected.replace(/^#/, '')) return;
      clearTimeout(trip.midpoint);
      clearTimeout(trip.fallback);
      clearTimeout(trip.end);
      trip = null;
      mapOrigin = null;
      pendingAnchorFocus = null;
      scene?.layer.classList.remove('tt-landing');
      travelDialog.close();
      document.body.classList.remove('teleporting');
      status.textContent = '传送已取消';
    });
    document.addEventListener('click', handleClick, true);
    document.addEventListener("visibilitychange", () => { if (document.hidden) skipTrip(); });
  }
  window.TownTeleport = {init, openMap, closeMap, goTo, currentLocation: () => locationId, busy: () => Boolean(trip)};
})();
