const publishedProjectRoutes = new Map();
const publicPage = typeof document !== "undefined" && document.documentElement?.hasAttribute("data-public");
const publicCharacters = new Map();

// Only this renderer assigns plots, trees and sprites. Extra items stay in the atlas.
function townFromSnapshot(data, now = Date.now()) {
  if (data.version !== 2 || !Array.isArray(data.entries) || !Array.isArray(data.characters))
    throw new Error("Unsupported public data");
  const projects = [], outputs = [], resources = [];
  const counts = {paper: 0, patent: 0};
  for (const {kind, title, id, url, expiresAt, number} of data.entries) {
    if (!(Date.parse(expiresAt) > now) || !/^https:\/\//.test(url)) continue;
    const item = {id, url, visible: true, expiresAt};
    if (kind === "project") {
      const index = projects.length;
      projects.push({...item, name: title, building: index % 5, stage: "finished", showcase: true,
        plotId: index < 10 ? "C" + String(index + 1).padStart(2,"0") : null});
    } else if (kind === "tool") {
      if (!Number.isInteger(number) || number < 1 || number > 999) throw Error("Invalid tool number");
      resources.push({...item, name:title, category:"tool", number});
    } else if (kind === "resource") {
      resources.push({...item, name: title, category: "tool"});
    } else if (kind === "paper" || kind === "patent") {
      const seq = ++counts[kind];
      const treeId = seq <= (kind === "paper" ? 24 : 12) ? kind + "-" + seq : null;
      const [,host,path] = url.match(/^https:\/\/([^/]+)\/(.*)$/);
      const identifier = host === "doi.org" ? "DOI " + path : host === "arxiv.org" ?
        "arXiv " + path.slice(4) : "专利号 " + path.split("/")[1];
      outputs.push({...item, kind, title, treeId, identifier, formatted: true});
    }
  }
  for (const row of data.characters) publicCharacters.set(row.id, row);
  return {projects, outputs, resources};
}

// Keep the existing streetscape even when none of its links are approved.
function publishedTools(sites, resources, now = Date.now()) {
  const positions = new Map(sites.map(site => [site.number, site]));
  return resources.filter(r => r.category === "tool" && Number.isInteger(r.number) &&
      r.visible && /^https:\/\//.test(r.url) && Date.parse(r.expiresAt) > now)
    .sort((a,b) => a.number - b.number)
    .map(r => ({...positions.get(r.number), ...r}));
}

function publicCharacter(account, now = Date.now()) {
  const {activity, presence} = publicCharacters.get("member-" + account) || {};
  const status = {activities: Date.parse(activity?.expiresAt) > now ? [activity] : []};
  if (Date.parse(presence?.expiresAt) > now) {
    if (presence.regionId === "community") {
      status.presence = {destinationId: presence.placeId, behavior: presence.behavior, expiresAt: presence.expiresAt};
    } else status.district = presence;
  }
  return status;
}

const publicProfiles = new Map();
const moduleNames = ["members","activities","papers","patents","projects","resources","tools"];
// SHA-256 of the publisher's canonical empty array, including the trailing newline.
const emptyDigest = "37517e5f3dc66819f61f5a7bb8ace1921282415f10551d2defa5c3eb0985b570";

function checkedModules(manifest) {
  const exact = (value,keys) => value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value,key));
  const digest = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
  if (!exact(manifest,["version","modules","sourceSha256"]) || manifest.version !== 2 ||
      !(manifest.sourceSha256 === null || digest(manifest.sourceSha256)) ||
      !exact(manifest.modules,moduleNames)) throw Error("Unsupported manifest");
  for (const name of moduleNames) {
    const part = manifest.modules[name];
    if (!exact(part,["sha256","count"]) || !Number.isSafeInteger(part.count) || part.count < 0 ||
        !digest(part.sha256) || (part.count === 0) !== (part.sha256 === emptyDigest) ||
        (manifest.sourceSha256 === null && part.count !== 0)) throw Error("Invalid module metadata");
  }
  return manifest.modules;
}

async function loadModules() {
  const options = {mode:"same-origin",credentials:"omit",redirect:"error",cache:"no-cache"};
  const res = await fetch("data/manifest.json",options);
  if (res.status !== 200) throw Error("Manifest unavailable");
  const manifest = await res.json();
  const modules = checkedModules(manifest);
  const [members,characters,...sections] = await Promise.all(moduleNames.map(async name => {
    const {sha256,count} = modules[name];
    const response = await fetch("data/"+name+".json?v="+sha256,{...options,cache:"force-cache"});
    if (response.status !== 200) throw Error("Missing module");
    const raw = await response.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",raw));
    if (Array.from(hash,b=>b.toString(16).padStart(2,"0")).join("") !== sha256) throw Error("Stale module");
    const list = JSON.parse(new TextDecoder().decode(raw));
    if (!Array.isArray(list) || list.length !== count) throw Error("Incomplete module");
    return list;
  }));
  const catalog = townFromSnapshot({version:manifest.version, characters, entries:sections.flat()});
  for (const profile of members) publicProfiles.set(profile.id.slice(7), profile);
  return catalog;
}

async function loadTownCatalog() {
  const empty = {projects: [], outputs: [], resources: []};
  if (location.protocol === "file:") return empty;
  try {
    publicCharacters.clear();
    publicProfiles.clear();
    if (publicPage) return await loadModules();
    const response = await fetch("town-catalog.json",
      {cache: "no-cache", mode: "same-origin", credentials: "same-origin", redirect: "error"});
    if (!response.ok) throw new Error("Town catalog unavailable.");
    const data = await response.json();
    // Only the authenticated local simulator opts in. Pages returns above.
    const directory = document.documentElement.dataset?.toolCatalog;
    if (directory) {
      const tools = await fetch(directory, {cache:"no-store", mode:"same-origin", credentials:"same-origin", redirect:"error"});
      if (!tools.ok) throw Error("Tool directory unavailable.");
      data.resources = data.resources.filter(row => !Number.isInteger(row.number))
        .concat((await tools.json()).resources.filter(row => Number.isInteger(row.number)));
    }
    return Object.fromEntries(Object.keys(empty).map(key => [key, data[key].filter(record => record.visible)]));
  } catch (error) {
    publicProfiles.clear();
    publicCharacters.clear();
    console.warn("Town catalog unavailable.", error);
    return empty;
  }
}

function addTownLink(container, name, url, x, y, width, height, style = "") {
  const link = document.createElement("a");
  link.className = `tool-link ${style}`.trim();
  link.href = url;
  link.title = name;
  link.setAttribute("aria-label", name);
  Object.assign(link.style, {
    left: `${x + centralOffset}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
  });
  container.append(link);
}
