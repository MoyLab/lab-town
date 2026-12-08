const publishedMembers = [];
const activityIcons = {study: 3, project: 0, travel: 5};

async function loadPublishedMembers() {
  // The existing file:// map preview works independently of published data.
  if (location.protocol === "file:") return;
  try {
    const response = await fetch("member-status/roster.json", {cache: "no-cache"});
    if (!response.ok) throw new Error("Member roster unavailable.");
    const roster = await response.json();
    const members = await Promise.all(Object.values(roster).map(async member => {
      try {
        const response = await fetch(`member-status/${member.role}.json`, {cache: "no-cache"});
        if (!response.ok) return null;
        const {activities} = await response.json();
        return {...member, activities: activities.map(activity => ({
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

function publishedMemberPoses() {
  const now = Date.now();
  return publishedMembers.flatMap((member, index) => {
    const kinds = member.activities.filter(activity => activity.expiresAt > now)
      .map(activity => activity.kind);
    if (!kinds.length) return [];
    const traveling = kinds.includes("travel");
    const icons = kinds.filter(kind => Object.hasOwn(activityIcons, kind))
      .map(kind => activityIcons[kind]);
    const pose = {
      x: (traveling ? 46 : 25) + (index % 5) * 1.5,
      y: (traveling ? 28.3 : 22) + Math.floor(index / 5) * 1.4,
      direction: "down",
    };
    return [{member: {...member, icons, writing: kinds.includes("writing")}, pose}];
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
