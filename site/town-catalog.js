const publishedProjectRoutes = new Map();

async function loadTownCatalog() {
  const empty = {projects: [], outputs: [], resources: []};
  if (location.protocol === "file:") return empty;
  try {
    const response = await fetch("town-catalog.json", {cache: "no-cache"});
    if (!response.ok) throw new Error("Town catalog unavailable.");
    const data = await response.json();
    return Object.fromEntries(Object.keys(empty).map(key => [key, data[key].filter(record => record.visible)]));
  } catch (error) {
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
