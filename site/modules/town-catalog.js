const publishedProjectRoutes = new Map();
const publicPage = typeof document !== "undefined" && document.documentElement?.hasAttribute("data-public");
const publicCharacters = new Map();

// Only this renderer assigns plots, trees and sprites. Extra items stay in the atlas.
function townFromSnapshot(data, now = Date.now()) {
  if (data.version !== 2 || !Array.isArray(data.entries) || !Array.isArray(data.characters))
    throw new Error("Unsupported public data");
  const projects = [], outputs = [], resources = [];
  const counts = {paper: 0, patent: 0};
  for (const {kind, title, id, url, expiresAt} of data.entries) {
    if (!(Date.parse(expiresAt) > now) || !/^https:\/\//.test(url)) continue;
    const item = {id, url, visible: true, expiresAt};
    if (kind === "project") {
      const index = projects.length;
      projects.push({...item, name: title, building: index % 5, stage: "finished", showcase: true,
        plotId: index < 10 ? "C" + String(index + 1).padStart(2,"0") : null});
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
  if (!publicPage) return sites;
  const approved = new Map(resources.filter(r => Date.parse(r.expiresAt) > now).map(r => [r.url, r]));
  return sites.filter(site => approved.has(site.url)).map(site => ({...site, ...approved.get(site.url)}));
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
async function loadModules() {
  const options = {mode:"same-origin",credentials:"omit",redirect:"error",cache:"no-cache"};
  const res = await fetch("data/manifest.json",options);
  if (!res.ok) throw Error("Manifest unavailable");
  const {version,modules} = await res.json();
  if (version !== 2) throw Error("Unsupported manifest");
  const names = ["members","activities","papers","patents","projects","resources","tools"];
  const [members,characters,...sections] = await Promise.all(names.map(async name => {
    const {sha256,count} = modules[name];
    if (!/^[0-9a-f]{64}$/.test(sha256)) throw Error("Invalid module digest");
    const response = await fetch("data/"+name+".json?v="+sha256,{...options,cache:"force-cache"});
    if (!response.ok) throw Error("Missing module");
    const raw = await response.arrayBuffer();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256",raw));
    if (Array.from(hash,b=>b.toString(16).padStart(2,"0")).join("") !== sha256) throw Error("Stale module");
    const list = JSON.parse(new TextDecoder().decode(raw));
    if (!Array.isArray(list) || list.length !== count) throw Error("Incomplete module");
    return list;
  }));
  const catalog = townFromSnapshot({version, characters, entries:sections.flat()});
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
