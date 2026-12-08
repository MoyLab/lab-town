const publishedMembers = [];
const activityIcons = {study: 3, project: 0, travel: 5};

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
        const [response, characterImage] = await Promise.all([
          fetch(`member-status/${member.role}.json`, {cache: "no-cache"}),
          loadCharacterImage(member),
        ]);
        if (!response.ok && response.status !== 404) return null;
        const {activities} = response.ok ? await response.json() : {activities: []};
        return {...member, characterImage, activities: activities.map(activity => ({
          kind: activity.kind, expiresAt: Date.parse(activity.expiresAt),
        }))};
      } catch (error) {
        console.warn("Member status unavailable.", error);
        return null;
      }
    }));
    publishedMembers.push(...members.filter(Boolean));
  } catch (error) {
    console.warn("Published member statuses unavailable.", error);
  }
}

function publishedMemberPoses(now = new Date()) {
  const activeMembers = publishedMembers.map(member => {
    const kinds = member.activities.filter(activity => activity.expiresAt > now.getTime())
      .map(activity => activity.kind);
    return {member, kinds, teacher: member.memberType === "teacher"};
  });
  const availableTeacher = activeMembers.find(({teacher, kinds}) => teacher && !kinds.includes("travel"));
  const coffeeElapsed = coffeeWindow(now, availableTeacher);
  let coffeeIndex = 0;
  return activeMembers.flatMap(({member, kinds, teacher}, index) => {
    const enrolled = teacher || member.memberType === "student";
    if (!enrolled && !kinds.length) return [];
    const traveling = kinds.includes("travel");
    const icons = (traveling ? ["travel"] : kinds).filter(kind => Object.hasOwn(activityIcons, kind))
      .map(kind => activityIcons[kind]);
    const pose = {
      x: (traveling ? 46 : 25) + (index % 5) * 1.5,
      y: (traveling ? 28.3 : 22) + Math.floor(index / 5) * 1.4,
      direction: "down",
    };
    const character = {...member, teacher, icons, writing: !traveling && kinds.includes("writing")};
    const canGetCoffee = enrolled && !teacher && !traveling && coffeeElapsed !== null;
    return [{member: character, pose: canGetCoffee
      ? coffeePose(character, pose, coffeeIndex++, coffeeElapsed) : pose}];
  });
}

function drawPublishedMember(member, pose, time) {
  drawMember(member, pose, time);
  ctx.save();
  ctx.font = "bold 10px sans-serif";
  ctx.textAlign = "center";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#293a30";
  ctx.fillStyle = "#fff6da";
  ctx.strokeText(member.name, pose.x * 16, pose.y * 16 + 11);
  ctx.fillText(member.name, pose.x * 16, pose.y * 16 + 11);
  ctx.restore();
}
