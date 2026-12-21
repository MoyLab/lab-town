// Install only when the real town has loaded its catalog and roster.
window.TownAtlas = {
  drawRegion: TownJourney.drawRegion, frozen: TownJourney.frozen,
  selectTraveler: TownJourney.selectTraveler,
  start: installAtlas,
};

function installAtlas(catalog, members, tools) {
  "use strict";
  const regions = buildTownRegions(catalog, members, tools, window.atlasExamples);
  window.townRegions = regions;
  const index = new Map(regions.map(region => [region.id, region]));
  const app = document.getElementById("atlas-app");
  const overlay = document.getElementById("atlas-dialog");
  const effects = new Set(["petals", "sparks", "smoke", "fireflies", "stars", "waves"]);
  const filters = new Map();
  const cameras = new Map();
  const warmedScenes = new Set();
  const regionDataURL = document.getElementById("town-region-data").src;
  const assetDirectory = new URL("./assets/", regionDataURL);
  const assetURL = filename => new URL(filename, assetDirectory).href;
  const escape = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[character]));
  const linkToRegion = region => "#region/" + region.id;
  const linkToBuilding = region => "#building/" + region.id;
  const linkToItem = (region, item) => "#item/" + region.id + "/" + item.id;
  const setById = id => index.get(id);
  let mode = window.atlasExamples ? "example" : "public";
  const travelerName = () => escape(TownJourney.current()?.name || "访客");
  let viewKey = null;
  let dialogKey = null;
  let directorySource = null;
  let selectedItemLink = null;
  let camera = null;
  let heldMapClick = 0;
  let lastSpotlight = regions[0];

  function visibleRecords(region) {
    return region.records.filter(item => (mode === "example" || !item.example) &&
      (!item.expiresAt || Date.parse(item.expiresAt) > Date.now()));
  }

  function getRoute() {
    const [page, regionId, itemId, ...extra] = location.hash.slice(1).split("/");
    const region = setById(regionId);
    if (page === "region" && region && !itemId && !extra.length) return {page, region};
    if (page === "building" && region && !itemId && !extra.length) return {page, region};
    if (page === "item" && region && !extra.length) {
      const item = region.records.find(record => record.id === itemId &&
        (!record.expiresAt || Date.parse(record.expiresAt) > Date.now()));
      if (item) return {page, region, item};
    }
    if (!page || page === "home") return {page: "home", region: setById("community")};
    return {page: "atlas"};
  }

  function modeSwitch() {
    if (!window.atlasExamples) return "";
    return '<div class="mode" role="group" aria-label="内容来源">' +
      [["example", "示例内容"], ["public", "公开内容"]].map(([value, label]) =>
        '<button type="button" data-mode="' + value + '" aria-pressed="' + (mode === value) + '">' + label + '</button>'
      ).join("") + '</div>';
  }

  function motionButton() {
    return '<button type="button" class="wood-button" data-motion aria-pressed="' + !paused + '">' +
      (paused ? "播放动画" : "暂停动画") + '</button>';
  }

  function topbar() {
    return '<header class="topbar"><a class="identity" href="#" aria-label="返回当前小镇">' +
      '<span class="wordmark">moylab</span><span class="brand-divider" aria-hidden="true"></span><strong>小镇旅行图鉴</strong></a>' +
      '<nav class="toolbar" aria-label="图鉴操作">' +
      '<button class="wood-button" type="button" data-directory>区域目录</button>' + motionButton() + '</nav></header>';
  }

  function markerRegion(region) {
    const [x, y] = region.marker;
    const here = window.TownTeleport?.currentLocation() === region.id;
    return '<a class="marker" data-region-preview="' + region.id + '" href="' + linkToRegion(region) +
      '" style="--marker-x:' + x + '%;--marker-y:' + y + '%;--marker-ink:' + region.ink + '"' +
      ' title="' + escape(region.landmark) + '" aria-label="' + escape(region.title + "，" + visibleRecords(region).length + " 条图鉴") + '">' +
      '<span class="marker-pin" aria-hidden="true">' + escape(region.emblem) + '</span>' +
      '<span class="marker-sign">' + escape(region.title) + '</span>' + (here ? '<span class="location-badge">' + travelerName() + ' 在这里</span>' : '') + '</a>';
  }

  function navigationEntry(region, preview = false) {
    return '<li><a href="' + linkToRegion(region) + '" ' + (preview ? 'data-region-preview="' + region.id + '" ' : '') +
      'style="--marker-ink:' + region.ink + '">' +
      '<span class="mini-emblem" aria-hidden="true">' + escape(region.emblem) + '</span><span>' + escape(region.title) + '</span>' +
      (preview ? '<span class="amount" aria-label="' + visibleRecords(region).length + ' 条图鉴">' + visibleRecords(region).length + '</span>' :
        '<small>' + escape(region.kind) + '</small>') + '</a></li>';
  }

  function atlas() {
    const departure = window.TownTeleport?.currentLocation();
    const departureAsset = index.get(departure)?.scene.asset;
    const departureArt = departureAsset
      ? ' style="--departure-art:url(&quot;' + escape(assetURL(departureAsset)) + '&quot;)"' : '';
    return '<div class="shell atlas-shell" role="dialog" aria-modal="true" aria-labelledby="atlas-title"' + departureArt + '>' + topbar() +
      '<main class="sheet" aria-labelledby="atlas-title"><header class="folio-head"><div>' +
      '<div class="folio-kicker">MOYLAB TOWN</div><h1 id="atlas-title" tabindex="-1">小镇总地图</h1>' +
      '<p>选择地区，让 ' + travelerName() + ' 从高塔启程。</p></div><div class="toolbar"><button type="button" class="wood-button" data-close-map>收起地图 <span aria-hidden="true">×</span></button></div></header>' +
      '<div class="atlas-grid"><div class="map-panel"><nav class="map-frame" aria-label="总地图地区">' +
      '<div class="compass" aria-hidden="true"><b>N</b><span>✦</span></div>' + regions.map(markerRegion).join("") +
      '</nav></div><aside class="notebook" aria-labelledby="handbook-heading">' +
      '<div class="folio-kicker">' + regions.length + ' 个地区</div><h2 id="handbook-heading">旅行手册</h2>' +
      '<p class="notebook-guide">点击地标传送，到达后自动闲逛。</p><div class="spotlight" id="spotlight" aria-live="polite"></div>' +
      '<nav aria-label="旅行手册地区"><ul class="entry-list">' + regions.map(region => navigationEntry(region, true)).join("") +
      '</ul></nav></aside></div></main></div>';
  }

  function openSpotlight(region) {
    lastSpotlight = region;
    const panel = document.getElementById("spotlight");
    if (!panel) return;
    panel.style.setProperty("--spot-color", region.accent);
    panel.innerHTML = '<strong>' + escape(region.landmark) + '</strong><p>' + escape(region.intro) + '</p>' +
      '<span class="spot-count">' + (mode === "public" ? "公开图鉴 " : "图鉴 ") + visibleRecords(region).length + ' 条</span>';
    document.querySelectorAll("[data-region-preview]").forEach(link => {
      link.classList.toggle("active", link.dataset.regionPreview === region.id);
    });
    if (region.scene.type !== "town" && !warmedScenes.has(region.id)) {
      warmedScenes.add(region.id);
      const map = new Image();
      map.src = assetURL(region.scene.asset);
    }
  }

  function particles(effect) {
    const className = effects.has(effect) ? effect : "fireflies";
    const marks = Array.from({length: 13}, (_, n) => {
      const y = className === "waves" ? 49 + (n * 11) % 38 : 11 + (n * 37) % 58;
      return '<i style="--particle-x:' + (8 + (n * 29) % 81) + '%;--particle-y:' + y +
        '%;--delay:-' + (n * .47).toFixed(2) + 's"></i>';
    }).join("");
    return '<div class="particles ' + className + '" aria-hidden="true">' + marks + '</div>';
  }

  function getFilter(region) {
    if (!filters.has(region.id)) filters.set(region.id, {query: "", type: ""});
    return filters.get(region.id);
  }

  function availableTypes(region) {
    return [...new Set(visibleRecords(region).map(item => item.type))];
  }

  function regionView(region) {
    const {asset, width, height, building} = region.scene;
    const worldStyle = '--region-art:url(&quot;' + escape(assetURL(asset)) + '&quot;);--world-width:' + width +
      'px;--world-height:' + height + 'px;--region-air:' + region.air;
    const buildingStyle = '--b-x:' + building.x + '%;--b-y:' + building.y + '%;--b-w:' + building.w + '%;--b-h:' + building.h + '%;--sign-offset-x:' + (building.labelOffsetX || 0) + 'px' +
      (building.shape ? ';--building-shape:' + escape(building.shape) : '');
    return '<main id="region-viewport" class="region-map" style="' + worldStyle + '" aria-labelledby="region-title" tabindex="0">' +
      '<section class="region-hero" id="region-world" aria-label="' + escape(region.title) + '地图">' +
      particles(region.effect) + '<button type="button" class="building-hotspot" data-building aria-haspopup="dialog" style="' +
      buildingStyle + '" aria-label="' + escape(building.label) + '，查看汇总"><span class="building-sign">' +
      escape(building.label) + ' <span class="building-action">· 查看汇总</span></span></button>' +
      '<canvas id="region-actors" width="' + width + '" height="' + height + '" aria-hidden="true"></canvas>' +
      '<span id="region-name"></span></section>' +
      '<header class="region-hud"><div class="hud-region"><a class="wood-button" href="#" aria-label="传送回当前小镇">小镇</a>' +
      '<h1 id="region-title" tabindex="-1">' + escape(region.title) + '</h1></div>' +
      '<nav class="hud-actions" aria-label="地区地图操作"><select id="region-appearance" aria-label="旅行角色形态" hidden></select><a class="wood-button" href="#atlas">总图</a>' + motionButton() +
      '<button type="button" class="wood-button hud-zoom" data-camera="out" aria-label="缩小">−</button>' +
      '<button type="button" class="wood-button hud-zoom" data-camera="in" aria-label="放大">+</button>' +
      '<button type="button" class="wood-button" data-camera="fit">全览</button></nav></header>' +
      '<p class="region-credit">' + escape(region.scene.building.label) + ' · 点击建筑查看图鉴</p></main>';
  }

  function catalogView(region) {
    const filter = getFilter(region);
    const types = availableTypes(region);
    if (!types.includes(filter.type)) filter.type = "";
    const records = visibleRecords(region);
    const open = records.filter(item => !item.example).length;
    const name = escape(region.scene.building.label);
    return '<section class="catalog" style="--region-accent:' + region.accent + ';--region-ink:' + region.ink + '" aria-labelledby="dialog-title">' +
      '<header class="catalog-heading"><div><div class="folio-kicker">' + escape(region.kind) +
      ' · 建筑图鉴</div><h2 id="dialog-title" tabindex="-1">' + name + '</h2></div>' + modeSwitch() + '</header>' +
      '<ul class="catalog-summary" aria-label="目录汇总"><li><strong>' + records.length + '</strong> 条图鉴</li><li><strong>' +
      types.length + '</strong> 个分类</li><li>公开 ' + open + (mode === "example" ? ' · 示例 ' + (records.length - open) : '') + '</li></ul>' +
      '<div class="catalog-tools"><label class="sr-only" for="catalog-query">搜索图鉴</label>' +
      '<input id="catalog-query" type="search" placeholder="搜索图鉴" value="' + escape(filter.query) + '">' +
      '<label class="sr-only" for="catalog-type">按类型筛选</label><select id="catalog-type"><option value="">全部类型</option>' +
      types.map(type => '<option value="' + escape(type) + '"' + (filter.type === type ? " selected" : "") + '>' + escape(type) + '</option>').join("") +
      '</select></div><p id="results-status" class="results-status" aria-live="polite"></p><div id="catalog-results"></div></section>';
  }

  function mountCamera(region) {
    const viewport = document.getElementById("region-viewport");
    const world = document.getElementById("region-world");
    const {width, height, building} = region.scene;
    const spawn = region.scene.spawn;
    const memory = cameras.get(region.id);
    let x = 0;
    let y = 0;
    let scale = 1;
    let fit = 1;
    let drag = null;
    const size = () => [viewport.clientWidth, viewport.clientHeight];
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const constrained = (value, content, view) => content < view ? (view - content) / 2 : clamp(value, view - content, 0);

    function paint() {
      const [vw, vh] = size();
      x = constrained(x, width * scale, vw);
      y = constrained(y, height * scale, vh);
      world.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + scale + ')';
      world.style.setProperty("--camera-scale", scale);
      cameras.set(region.id, {cx: (vw / 2 - x) / scale, cy: (vh / 2 - y) / scale, zoom: scale / fit});
    }

    function centerAt(cx, cy) {
      const [vw, vh] = size();
      x = vw / 2 - cx * scale;
      y = vh / 2 - cy * scale;
      paint();
    }

    function overview() {
      scale = fit;
      centerAt(width / 2, height / 2);
    }

    function layout(saved) {
      const [vw, vh] = size();
      if (!vw || !vh) return;
      fit = Math.min(vw / width, vh / height);
      if (saved) {
        scale = clamp(fit * saved.zoom, fit, Math.max(2.4, fit * 4));
        centerAt(saved.cx, saved.cy);
        return;
      }
      const cover = Math.max(vw / width, vh / height);
      const portrait = vw / vh < 1;
      const landmarkCenter = building.x + building.w / 2;
      scale = cover;
      centerAt(portrait ? (landmarkCenter + spawn[0]) * width / 200 : width / 2,
        portrait ? (building.y + building.h / 2 + spawn[1]) * height / 200 : height / 2);
    }

    function zoom(factor, px = viewport.clientWidth / 2, py = viewport.clientHeight / 2) {
      const next = clamp(scale * factor, fit, Math.max(2.4, fit * 4));
      x = px - (px - x) * next / scale;
      y = py - (py - y) * next / scale;
      scale = next;
      paint();
    }

    layout(memory);
    const observer = new ResizeObserver(() => layout(cameras.get(region.id)));
    observer.observe(viewport);
    viewport.addEventListener("wheel", event => {
      if (event.target.closest(".region-hud")) return;
      event.preventDefault();
      const bounds = viewport.getBoundingClientRect();
      zoom(event.deltaY < 0 ? 1.14 : 1 / 1.14, event.clientX - bounds.left, event.clientY - bounds.top);
    }, {passive: false});
    viewport.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || event.target.closest("a, button, .region-hud")) return;
      heldMapClick = 0;
      drag = {id: event.pointerId, px: event.clientX, py: event.clientY, x, y, active: false};
      viewport.setPointerCapture(event.pointerId);
    });
    viewport.addEventListener("pointermove", event => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.px;
      const dy = event.clientY - drag.py;
      if (!drag.active && Math.hypot(dx, dy) < 6) return;
      drag.active = true;
      viewport.classList.add("is-dragging");
      x = drag.x + dx;
      y = drag.y + dy;
      paint();
    });
    function finishDrag(event) {
      if (!drag || event.pointerId !== drag.id) return;
      if (drag.active) heldMapClick = performance.now() + 130;
      drag = null;
      viewport.classList.remove("is-dragging");
    }
    viewport.addEventListener("pointerup", finishDrag);
    viewport.addEventListener("pointercancel", finishDrag);
    viewport.addEventListener("lostpointercapture", finishDrag);
    viewport.addEventListener("focusin", event => {
      if (!event.target.matches(".building-hotspot:focus-visible, .tt-anchor:focus-visible")) return;
      const bounds = event.target.getBoundingClientRect();
      const [vw, vh] = size();
      if (bounds.right < 20 || bounds.left > vw - 20) x += vw / 2 - (bounds.left + bounds.right) / 2;
      if (bounds.bottom < 75 || bounds.top > vh - 35) y += vh / 2 - (bounds.top + bounds.bottom) / 2;
      paint();
    });
    viewport.addEventListener("keydown", event => {
      if (event.target !== viewport) return;
      const directions = {ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48]};
      const move = directions[event.key];
      if (!move) return;
      event.preventDefault();
      x += move[0];
      y += move[1];
      paint();
    });
    return {
      control: action => action === "fit" ? overview() : zoom(action === "in" ? 1.23 : 1 / 1.23),
      disconnect: () => observer.disconnect(),
    };
  }

  function itemSlot(region, item) {
    return '<li><a class="slot" data-item-link href="' + linkToItem(region, item) + '">' +
      '<span class="slot-icon" aria-hidden="true">' + escape(region.emblem) + '</span><span>' +
      '<strong>' + escape(item.title) + '</strong><p>' + escape(item.summary) + '</p></span>' +
      '<span class="slot-tags"><span class="tag">' + escape(item.type) + '</span>' +
      (item.example ? '<span class="example">示例</span>' : '') + '</span></a></li>';
  }

  function updateCatalog(region) {
    const output = document.getElementById("catalog-results");
    const status = document.getElementById("results-status");
    const {query, type} = getFilter(region);
    const records = visibleRecords(region);
    const needle = query.trim().toLowerCase();
    const matches = records.filter(item => (!type || type === item.type) &&
      (!needle || [item.title, item.type, item.summary, item.detail].join(" ").toLowerCase().includes(needle)));
    status.textContent = matches.length + " 条图鉴" + (records.length > matches.length ? "，共 " + records.length + " 条" : "");
    if (matches.length) {
      output.innerHTML = '<ul class="slot-list">' + matches.map(item => itemSlot(region, item)).join("") + '</ul>';
      return;
    }
    const heading = records.length ? "没有符合条件的条目" : "这里暂时没有公开图鉴";
    const text = records.length ? "可以缩短关键词，或切换类型。" : region.empty;
    const action = records.length
      ? '<button type="button" class="outline-button" data-clear-filter>清除筛选</button>' :
      window.atlasExamples ? '<button type="button" class="outline-button" data-mode="example">查看示例内容</button>' : "";
    output.innerHTML = '<div class="empty-view"><span class="slot-icon" aria-hidden="true">' + escape(region.emblem) +
      '</span><h3>' + heading + '</h3><p>' + escape(text) + '</p>' + action + '</div>';
  }

  function makeDialog(name, body) {
    overlay.innerHTML = '<header class="dialog-head"><strong>' + escape(name) + '</strong>' +
      '<button class="wood-button dialog-close" type="button" aria-label="关闭" data-close-dialog>×</button></header>' + body;
    if (!overlay.open) overlay.showModal();
    overlay.scrollTop = 0;
    overlay.querySelector("#dialog-title").focus({preventScroll: true});
  }

  function showDirectory(opener) {
    directorySource = opener;
    dialogKey = "directory";
    overlay.dataset.view = "directory";
    makeDialog("旅行图鉴", '<div class="dialog-content"><h2 id="dialog-title" tabindex="-1">区域目录</h2>' +
      '<nav aria-label="所有主题区"><ul class="directory-list">' + regions.map(region => navigationEntry(region)).join("") + '</ul></nav></div>');
  }

  function showBuilding(region, returning = false) {
    dialogKey = linkToBuilding(region);
    overlay.dataset.view = "building";
    makeDialog(region.title + " · 建筑汇总", catalogView(region));
    updateCatalog(region);
    if (returning) {
      [...overlay.querySelectorAll("[data-item-link]")].find(link => link.hash === selectedItemLink)?.focus();
    }
  }

  function showItem(region, item) {
    dialogKey = linkToItem(region, item);
    overlay.dataset.view = "item";
    makeDialog(region.title + " · 图鉴册页", '<article class="dialog-content" style="--region-ink:' + region.ink + '">' +
      '<h2 id="dialog-title" tabindex="-1">' + escape(item.title) + '</h2><span class="tag">' + escape(item.type) + '</span>' +
      (item.example ? ' <span class="example">示例</span>' : '') +
      '<p class="caption">' + escape(item.summary) + '</p><p>' + escape(item.detail) + '</p>' +
      (item.url ? '<a class="outline-button" href="' + escape(item.url) + '" target="_blank" rel="noopener">打开原站 <span aria-hidden="true">↗</span></a>' : '') +
      ' <button type="button" class="outline-button" data-back-building>回建筑汇总</button>' +
      '</article>');
  }

  function stopDialog(returnFocus = true) {
    if (!overlay.open) return;
    const wasDirectory = dialogKey === "directory";
    const source = wasDirectory ? directorySource : document.querySelector("#region-world [data-building]") || world.querySelector("[data-building]");
    dialogKey = null;
    if (wasDirectory) directorySource = null;
    overlay.close();
    if (returnFocus && source?.isConnected) source.focus({preventScroll: true});
    else if (returnFocus) (document.getElementById("region-title") || document.getElementById("atlas-title"))?.focus();
  }

  function dismissDialog() {
    if (dialogKey === "directory") {
      stopDialog();
      return;
    }
    const route = getRoute();
    if (route.page !== "item" && route.page !== "building") return;
    const fallback = route.item ? linkToBuilding(route.region) : linkToRegion(route.region);
    const parent = history.state?.catalogParent;
    if (parent === fallback || (route.page === "building" && route.region.scene.type === "town" && ["#", "#home"].includes(parent))) {
      history.back();
      return;
    }
    history.replaceState(null, "", fallback);
    render();
  }

  function render({force = false, focusSelector = null} = {}) {
    const route = getRoute();
    if (route.item?.example && mode === "public") mode = "example";
    const nextView = route.region ? route.region.id : route.page;
    const homeScene = route.region?.scene.type === "town";
    const overlayRoute = route.page === "item" || route.page === "building";
    const changed = viewKey !== nextView;
    if ((!overlayRoute || changed) && dialogKey && dialogKey !== "directory") stopDialog(!changed);
    if (changed || (force && !route.region)) {
      camera?.disconnect();
      camera = null;
      viewKey = nextView;
      for (const node of document.querySelectorAll("body > header, body > main, #editor-panel")) node.inert = !homeScene;
      document.body.classList.toggle("atlas-open", !homeScene);
      app.innerHTML = homeScene ? "" : route.region ? regionView(route.region) : atlas();
      TownJourney.mount(route.region);
      if (route.region && !homeScene) camera = mountCamera(route.region);
      if (route.page === "atlas") openSpotlight(lastSpotlight);
      if (changed) window.scrollTo(0, 0);
      if (changed && !overlayRoute) {
        (document.getElementById("region-title") || document.getElementById("atlas-title"))?.focus({preventScroll: true});
      }
    }
    if (route.page === "building" && (force || dialogKey !== linkToBuilding(route.region))) {
      showBuilding(route.region, dialogKey?.startsWith("#item/"));
    }
    if (route.item && dialogKey !== linkToItem(route.region, route.item)) showItem(route.region, route.item);
    if (focusSelector) (overlay.open ? overlay : app).querySelector(focusSelector)?.focus({preventScroll: true});
    const scenePage = homeScene ? "home" : route.region ? "region" : route.page;
    window.dispatchEvent(new CustomEvent("town-view-change", {detail: {
      page: scenePage, routePage: route.page, region: route.region, changed, force,
    }}));
  }

  function syncMotion() {
    document.body.classList.toggle("motion-paused", paused);
    document.body.classList.toggle("motion-override", !paused);
    app.querySelectorAll("[data-motion]").forEach(button => {
      button.textContent = paused ? "播放动画" : "暂停动画";
      button.setAttribute("aria-pressed", String(!paused));
    });
  }

  function mapShortcut() {
    if (window.TownTeleport?.busy()) return;
    if (dialogKey === "directory") stopDialog(false);
    if (overlay.open) return;
    const route = getRoute();
    if (route.page === "atlas") { if (!window.TownTeleport?.closeMap()) location.hash = ""; }
    else if (!window.TownTeleport?.openMap()) location.hash = "atlas";
  }

  function openBuilding() {
    const route = getRoute();
    if (!route.region || (route.page !== "home" && route.page !== "region") || window.TownTeleport?.busy()) return false;
    history.pushState({catalogParent: location.hash || "#"}, "", linkToBuilding(route.region));
    render();
    return true;
  }

  Object.assign(window.TownAtlas, {
    openBuilding, syncMotion, refresh: () => render({force:true}),
    listRegions: () => regions.map(({id,title}) => ({id,title})),
  });
  const hall = index.get("community").scene.building;
  const entry = document.createElement("button");
  entry.type = "button";
  entry.dataset.building = "";
  entry.className = "building-hotspot";
  entry.setAttribute("aria-haspopup","dialog");
  entry.style.cssText = "--b-x:" + hall.x + "%;--b-y:" + hall.y + "%;--b-w:" + hall.w +
    "%;--b-h:" + hall.h + "%;--sign-offset-x:" + hall.labelOffsetX + "px";
  entry.innerHTML = '<span class="building-sign">' + escape(hall.label) + ' · 查看汇总</span>';
  world.append(entry);
  TownJourney.start(members, () => {
    history.replaceState(null, "", "#");
    render();
    resetView();
  });
  TownTeleport.init();
  document.getElementById("open-atlas").disabled = false;

  document.addEventListener("click", event => {
    const target = event.target;
    if (target === overlay) {
      dismissDialog();
      return;
    }
    const directoryLink = target.closest(".directory-list a");
    if (directoryLink) {
      stopDialog(false);
      if (directoryLink.hash === location.hash) document.getElementById("region-title")?.focus();
      return;
    }
    const entry = target.closest("[data-item-link]");
    if (entry && event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      selectedItemLink = entry.hash;
      const {region} = getRoute();
      history.pushState({catalogParent: linkToBuilding(region)}, "", entry.hash);
      render();
      return;
    }
    const control = target.closest("button");
    if (!control) return;
    if (control.hasAttribute("data-building")) {
      if (!event.detail || performance.now() >= heldMapClick) openBuilding();
      return;
    }
    if (control.dataset.camera) camera?.control(control.dataset.camera);
    if (control.hasAttribute("data-directory")) showDirectory(control);
    if (control.hasAttribute("data-close-dialog") || control.hasAttribute("data-back-building")) dismissDialog();
    if (control.hasAttribute("data-motion")) {
      motion.click();
    }
    if (control.dataset.mode && control.dataset.mode !== mode) {
      mode = control.dataset.mode;
      render({force: true, focusSelector: '.mode [data-mode="' + mode + '"]'});
    }
    if (control.hasAttribute("data-clear-filter")) {
      const {region} = getRoute();
      if (!region) return;
      filters.delete(region.id);
      render({force: true, focusSelector: "#catalog-query"});
    }
  });

  app.addEventListener("pointerover", event => {
    const link = event.target.closest("[data-region-preview]");
    if (link && !link.contains(event.relatedTarget)) openSpotlight(setById(link.dataset.regionPreview));
  });
  app.addEventListener("focusin", event => {
    const link = event.target.closest("[data-region-preview]");
    if (link) openSpotlight(setById(link.dataset.regionPreview));
  });
  overlay.addEventListener("input", event => {
    if (event.target.id !== "catalog-query") return;
    const {region} = getRoute();
    getFilter(region).query = event.target.value;
    updateCatalog(region);
  });
  overlay.addEventListener("change", event => {
    if (event.target.id !== "catalog-type") return;
    const {region} = getRoute();
    getFilter(region).type = event.target.value;
    updateCatalog(region);
  });
  overlay.addEventListener("cancel", event => {
    event.preventDefault();
    dismissDialog();
  });
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (window.TownTeleport?.busy()) return;
    const typing = event.target.closest("input, select, textarea, [contenteditable]");
    if (event.key.toLowerCase() === "m" && !typing && !event.repeat) {
      event.preventDefault();
      mapShortcut();
    }
    if (event.key === "Escape" && !overlay.open && !typing) {
      const route = getRoute();
      if (route.page === "region" && route.region.scene.type !== "town") mapShortcut();
      else if (route.page === "atlas") { if (!window.TownTeleport?.closeMap()) location.hash = ""; }
    }
  });
  window.addEventListener("hashchange", () => {
    if (dialogKey === "directory") stopDialog(false);
    render();
  });
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  let manualMotion = false;
  motion.addEventListener("click", () => { manualMotion = true; });
  preference.addEventListener("change", event => {
    if (manualMotion) return;
    paused = event.matches;
    setMotion();
  });
  const initialRoute = getRoute();
  if (location.hash && initialRoute.page === "atlas" && location.hash !== "#atlas") {
    history.replaceState(null, "", "#atlas");
  }
  render();
  syncMotion();
}
