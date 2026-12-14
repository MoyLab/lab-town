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
const travelWaitRoute = [[46.5, 29.2, null, 3], [47.8, 28.1], [50, 28.1, null, 2], [51.7, 28.5]];

function routeForActivities(kinds, projectId) {
  const projectRoute = publishedProjectRoutes.get(projectId);
  const routes = kinds.filter(kind => Object.hasOwn(memberRoutes, kind))
    .map(kind => kind === "project" && projectRoute ? projectRoute : memberRoutes[kind]);
  if (!routes.length) return idleRoute;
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
  image.src = `member-characters/${member.role}.png`;
  try {
    await image.decode();
    return image.naturalWidth === 192 && image.naturalHeight === 320 ? image : null;
  } catch {
    return null;
  }
}

async function loadPublishedMembers() {
  // The existing file:// map preview works independently of published data.
  if (location.protocol === "file:") return;
  try {
    const response = await fetch("member-status/roster.json", {cache: "no-cache"});
    if (!response.ok) throw new Error("Member roster unavailable.");
    const roster = await response.json();
    const members = await Promise.all(Object.values(roster).map(async member => {
      try {
        const [response, characterImage, animationImages] = await Promise.all([
          fetch(`member-status/${member.role}.json`, {cache: "no-cache"}),
          loadCharacterImage(member),
          loadMemberAnimationImages(member),
        ]);
        if (!response.ok && response.status !== 404) return null;
        const {activities} = response.ok ? await response.json() : {activities: []};
        return {...member, characterImage, animationImages, activities: activities.map(activity => ({
          kind: activity.kind, expiresAt: Date.parse(activity.expiresAt), projectId: activity.projectId,
        }))};
      } catch (error) {
        console.warn("Member status unavailable.", error);
        return null;
      }
    }));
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
  return activeMembers.flatMap(({member, kinds, projectId, teacher}, index) => {
    const preview = memberAppearancePreview(member, time);
    if (preview) return [preview];
    const enrolled = teacher || member.memberType === "student";
    if (!enrolled && !kinds.length) return [];
    const traveling = kinds.includes("travel");
    const icons = (traveling ? ["travel"] : kinds).filter(kind => Object.hasOwn(activityIcons, kind))
      .map(kind => activityIcons[kind]);
    const rideIndex = traveling ? travelIndex++ : -1;
    const character = {...member, teacher, icons, writing: !traveling && kinds.includes("writing")};
    if (rideIndex >= 0 && rideIndex < rideCount) {
      return [{member: {...character, travel: true}, rideIndex}];
    }
    const route = traveling ? travelWaitRoute : routeForActivities(kinds, projectId);
    const pose = routePosition(route, time + index * 3.7);
    const canGetCoffee = enrolled && !teacher && !traveling && coffeeElapsed !== null;
    return [{member: character, pose: canGetCoffee
      ? coffeePose(character, pose, coffeeIndex++, coffeeElapsed) : pose}];
  });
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
