const publishedMembers = [];
const activityIcons = {study: 3, project: 0, travel: 5};
const townSquare = [33, 20.7];
const memberRoutes = {
  study: {
    approach: [[21.25, 20.7], [21.25, 19.65]],
    stops: [[21.25, 18.55, "book", 5], [21.25, 19.65], [22.65, 19.65, "notes", 4], [21.25, 19.65]],
  },
  writing: {
    approach: [[31, 20.7], [31, 23], [28.5, 27], [28.5, 34], [30, 35], [30, 46], [34.5, 46]],
    stops: [[34.5, 52, "notes", 4], [29, 52, "water", 4], [34.5, 52], [34.5, 57, "water", 3]],
  },
  project: {
    approach: [[31, 20.7], [31, 19], [29, 18]],
    stops: [[29, 15.5, "blueprint", 5], [29, 18], [31, 19, "paper", 4], [29, 18]],
  },
};
const idleRoute = [[33, 20.7, null, 3], [34.6, 20.7], [34.6, 22.2, null, 2], [33, 22.2], [32, 21.4]];
// Feet follow the existing lanes and orchard aisles. Branches retrace their
// approach so the loop never cuts through the pond, buildings or planting beds.
const townRoamRoute = [
  // Bank and travel square; pass below the noticeboard in the central plaza.
  [33,20.7,null,1],[40,20.7],[40,18.5,null,2],[40,20.7],
  [47,20.7],[47,23],[47.5,25],[47.5,28.1],[53.6,28.1,null,2],
  [47.5,28.1],[47.5,25],[47,23],[47,20.7],[33,20.7],
  // Hall, library and the western bridge.
  [29,20.7],[29,18],[29,14.3,null,2],[29,18],[29,20.7],
  [27,20],[21.25,20],[21.25,18.55,null,2],[21.25,20],
  [6,20,null,2],[21.25,20],[27,20],[29,20.7],[31,20.7],
  // Cafe and the stepping-stone aisle between the farm beds.
  [31,23],[28.5,27],[26,29],[20.6,28.9],[20.6,27.3,null,2],
  [20.6,28.9],[26,29],[22,31],[21.6,32.5],[21.6,34.25],
  [20.9,34.25],[12.35,34.1,null,2],[20.9,34.25],[21.6,34.25],
  [21.6,32.5],[22,31],[26,29],[28.5,27],[28.5,34],[30,35],
  // Tool street: stop outside each of its five buildings.
  [30,46],[16.5,46],[16.5,44.4,null,2],[16.5,46],
  [25.5,46],[25.5,44.4,null,2],[25.5,46],
  [34.5,46],[34.5,44.4,null,2],[34.5,46],
  [43.5,46],[43.5,44.4,null,2],[43.5,46],
  [53,46],[53,44.4,null,2],[53,46],[34.5,46],
  // All four orchard rows, including the eastern extension (shifted by -3).
  [34.5,52],[16,52,null,2],[16,57],[69,57,null,2],
  [69,52],[52,52],[52,62],[16,62],[16,67,null,2],
  [69,67,null,2],[69,62],[52,62],[34.5,62],[34.5,46],
  // Return along the main lane, then close the loop through the plaza.
  [30,46],[30,35],[28.5,34],[28.5,27],[31,23],[31,20.7],
];
const travelWaitRoute = [[46.5, 29.2, null, 3], [47.8, 28.1], [50, 28.1, null, 2], [51.7, 28.5]];

// Rendering stays in this file; the controller owns session intent and continuous poses.
const characterController = typeof TownCharacterControl === "undefined" ? null : TownCharacterControl.create({
  members: publishedMembers,
  endPreview: role => setMemberAppearancePreview(role, "normal", {redraw: false}),
  paths: [townRoamRoute, idleRoute, travelWaitRoute,
    ...Object.values(memberRoutes).map(({approach, stops}) => [townSquare, ...approach, ...stops, ...approach.slice().reverse()])],
  requestRender: () => { if (typeof render === "function") render(); },
  ridePose: index => typeof publishedRidePose === "function" ? publishedRidePose(index) : null,
});
if (characterController) globalThis.TownCharacters = characterController.api;

async function loadCharacterDestinations() {
  if (!characterController) return;
  try {
    const response = await fetch("character-destinations.json", {cache: "no-cache"});
    if (!response.ok) throw new Error("Character destinations unavailable.");
    const data = await response.json();
    if (data.version !== 1 || !Array.isArray(data.destinations)) throw new Error("Unsupported destinations format.");
    for (const destination of data.destinations) characterController.registerDestination(destination);
  } catch (error) {
    console.warn("Character destinations unavailable.", error);
  }
  for (const [id, route] of publishedProjectRoutes) characterController.registerDestination({
    id: `project-${id}`, label: route.label || id,
    approach: [townSquare, ...route.approach], roamRoute: route.stops,
  });
}

function routeForActivities(kinds, projectId, idleRouteName) {
  const projectRoute = publishedProjectRoutes.get(projectId);
  const routes = kinds.filter(kind => Object.hasOwn(memberRoutes, kind))
    .map(kind => kind === "project" && projectRoute ? projectRoute : memberRoutes[kind]);
  if (!routes.length) return idleRouteName === "town-roam" ? townRoamRoute : idleRoute;
  if (routes.length === 1 && routes[0] !== projectRoute) return routes[0].stops;
  return routes.flatMap(({approach, stops}) => {
    const [lastX, lastY] = stops[stops.length - 1];
    const [arrivalX, arrivalY] = approach[approach.length - 1];
    const returnPath = approach.slice(0, lastX === arrivalX && lastY === arrivalY ? -1 : approach.length).reverse();
    const points = [townSquare, ...approach];
    if (lastX === arrivalX && lastY === arrivalY && stops.length === 1) points.pop();
    return [...points, ...stops, ...returnPath];
  });
}

async function loadCharacterImage(member) {
  if (member.appearance !== "custom" || !/^[a-z0-9-]+$/.test(member.role)) return null;
  const image = new Image();
  const path = `assets/characters/custom/${member.role}.png`;
  let objectURL;
  try {
    if (member.avatarSha256 !== undefined) {
      const version = member.avatarSha256;
      if (typeof version !== "string" || !/^[a-f0-9]{64}$/.test(version)) return null;
      const res = await fetch(path + "?v=" + version,
        {credentials:"omit", mode:"same-origin", redirect:"error", cache:"force-cache"});
      if (res.status !== 200) return null;
      const raw = await res.arrayBuffer();
      if (raw.byteLength > 256 * 1024) return null;
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
      if (Array.from(hash, b => b.toString(16).padStart(2,"0")).join("") !== version) return null;
      objectURL = URL.createObjectURL(new Blob([raw], {type:"image/png"}));
    }
    image.src = objectURL || path;
    await image.decode();
    return image.naturalWidth === 192 && image.naturalHeight === 320 ? image : null;
  } catch {
    return null;
  } finally {
    if (objectURL) URL.revokeObjectURL(objectURL);
  }
}

// A deploy may update the asset roster while an older manifest is still cached.
function matchesAvatar(member, {avatar}) {
  if (!avatar) return member.avatarSha256 === undefined;
  return member.sprite === avatar.sprite &&
    (member.footstepEffect ?? "none") === avatar.effect &&
    (member.idleRoute ?? "default") === avatar.route &&
    (member.appearance === "custom") === !!avatar.sha256 &&
    (member.avatarSha256 ?? null) === avatar.sha256;
}

async function loadPublishedMembers(lookup = null) {
  // The existing file:// map preview works independently of published data.
  if (location.protocol === "file:") return;
  try {
    const response = await fetch("member-status/roster.json", {cache: "no-cache"});
    if (!response.ok) throw new Error("Member roster unavailable.");
    const roster = await response.json();
    const members = await Promise.all(Object.entries(roster).map(async ([account,member],index) => {
      if (lookup) {
        const profile = publicProfiles.get(account);
        if (!profile || !matchesAvatar(member, profile)) return null;
        member = {...member, name:profile.name, memberType:profile.memberType};
      } else member = {name:"演示成员 " + (index+1),memberType:"student",...member};
      try {
        const [response, characterImage, animationImages] = await Promise.all([
          lookup ? null : fetch(`member-status/${member.role}.json`, {cache: "no-cache"}),
          loadCharacterImage(member),
          loadMemberAnimationImages(member),
        ]);
        if (response && !response.ok && response.status !== 404) return null;
        const {activities = [], presence, district} = lookup ? lookup(account) :
          response.ok ? await response.json() : {activities: []};
        return {...member, characterImage, animationImages, presence, district, activities: activities.map(activity => ({
          kind: activity.kind, expiresAt: Date.parse(activity.expiresAt), projectId: activity.projectId,
        }))};
      } catch (error) {
        console.warn("Member status unavailable.", error);
        return null;
      }
    }));
    await loadCharacterDestinations();
    publishedMembers.push(...members.filter(Boolean));
    installMemberAppearanceControls(publishedMembers);
  } catch (error) {
    console.warn("Published member statuses unavailable.", error);
  }
}

function publishedMemberPoses(time, rideCount, now = new Date()) {
  const activeMembers = publishedMembers.map(member => {
    const active = member.activities.filter(activity => activity.expiresAt > now.getTime());
    const kinds = active.map(activity => activity.kind);
    const projectId = active.find(activity => activity.kind === "project")?.projectId;
    return {member, kinds, projectId, teacher: member.memberType === "teacher"};
  });
  const availableTeacher = activeMembers.find(({teacher, kinds}) => teacher && !kinds.includes("travel"));
  const coffeeElapsed = coffeeWindow(now, availableTeacher);
  let coffeeIndex = 0;
  let travelIndex = 0;
  const entries = activeMembers.flatMap(({member, kinds, projectId, teacher}, index) => {
    const preview = memberAppearancePreview(member, time);
    if (preview && !characterController) return [preview];
    const enrolled = teacher || member.memberType === "student";
    if (!enrolled && !kinds.length) return [];
    const traveling = kinds.includes("travel");
    const icons = (traveling ? ["travel"] : kinds).filter(kind => Object.hasOwn(activityIcons, kind))
      .map(kind => activityIcons[kind]);
    const rideIndex = traveling ? travelIndex++ : -1;
    const character = {...member, teacher, icons, writing: !traveling && kinds.includes("writing")};
    if (rideIndex >= 0 && rideIndex < rideCount) {
      return [{preview, member: {...character, travel: true}, rideIndex, route: travelWaitRoute, routeTime: time + index * 3.7}];
    }
    const route = traveling ? travelWaitRoute : routeForActivities(kinds, projectId, member.idleRoute);
    const routeTime = time + index * 3.7;
    const pose = routePosition(route, characterController ? characterController.timeFor(member.role, routeTime, route) : routeTime);
    const coffeeAllowed = !characterController || characterController.useCoffee(member.role, coffeeElapsed);
    const canGetCoffee = enrolled && !teacher && !traveling && coffeeElapsed !== null && coffeeAllowed;
    return [{preview, member: character, route, routeTime, pose: canGetCoffee
      ? coffeePose(character, pose, coffeeIndex++, coffeeElapsed) : pose}];
  });
  return characterController ? characterController.update(entries, time) : entries;
}

function drawPublishedMember(member, pose, time) {
  drawMember(member, pose, time);
  drawMemberName(member.name, pose.x * 16, pose.y * 16 + 11);
}

function drawMemberName(name, x, y) {
  ctx.save();
  ctx.font = "bold 10px sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#293a30";
  ctx.fillStyle = "#fff6da";
  ctx.strokeText(name, x, y);
  ctx.fillText(name, x, y);
  ctx.restore();
}
