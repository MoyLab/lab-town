// The town keeps its canvas and controller mounted during travel. Districts
// share their clock, live roster, sprite renderer and footstep registry.
const TownJourney = (() => {
  let traveler, district, surface, footsteps, onReturn;
  let showingAtlas = false;
  const current = () => traveler;
  const frozen = () => showingAtlas || !!window.TownTeleport?.busy();

  function start(members, returnToTown) {
    onReturn = returnToTown;
    traveler = members.find(m => m.name === "Mario") || members[0];
    const picker = document.getElementById("atlas-traveler");
    picker.replaceChildren(...members.map(m => new Option(m.name, m.role)));
    picker.hidden = !traveler;
    if (traveler) picker.value = traveler.role;
    picker.addEventListener("change", () => selectTraveler(picker.value));
  }

  function selectTraveler(role) {
    const next = publishedMembers.find(m => m.role === role);
    if (!next || next === traveler || window.TownTeleport.busy()) return;
    const active = district;
    district = null;
    if (active) leave();
    district = active;
    traveler = next;
    document.getElementById("atlas-traveler").value = role;
    if (district) { enter(district); if (!showingAtlas) render(); }
    if (showingAtlas) window.TownAtlas.refresh();
    window.dispatchEvent(new CustomEvent("atlas-traveler", {detail: role}));
  }

  function leave() {
    if (traveler && TownCharacters.getCharacter(traveler.role).character.regionId) {
      TownCharacters.execute(traveler.role, {action:"cancel"});
    }
  }

  function enter(region) {
    footsteps = TownFootsteps.create();
    if (traveler) characterController.visitRegion(traveler.role, region.id, regionRoute(region.scene));
    attachPicker();
  }

  function attachPicker() {
    const picker = document.querySelector("#region-appearance");
    if (!picker) return;
    const entry = memberPosePickers.get(traveler?.role);
    picker.hidden = !entry;
    if (!entry) return;
    picker.replaceChildren(...entry.options.map(o => new Option(o.label, o.id)));
    picker.value = entry.select.value;
    picker.onchange = () => setMemberAppearancePreview(traveler.role, picker.value);
  }

  function mount(region) {
    showingAtlas = !region;
    if (showingAtlas) return;
    if (region.id === "community") {
      const wasAway = !!district;
      district = surface = null;
      if (wasAway) {
        leave();
        resetView();
        render();
      }
      return;
    }
    const canvas = document.getElementById("region-actors");
    surface = canvas.getContext("2d");
    surface.imageSmoothingEnabled = false;
    if (district !== region) enter(region);
    else attachPicker();
    district = region;
    render();
  }

  function drawRegion(time) {
    if (!district) return showingAtlas;
    if (!traveler) return true;
    // An explicit town move or cancel from the side panel leaves the district.
    if (!TownCharacters.getCharacter(traveler.role).character.regionId) {
      district = surface = null;
      onReturn();
      return false;
    }
    if (showingAtlas) return true;
    const entry = publishedMemberPoses(time, publicRides.length).find(e => e.member.role === traveler.role);
    if (!entry?.pose) return true;
    const {member,pose} = entry;
    const picker = document.getElementById("region-appearance");
    if (picker && !picker.hidden) picker.value = member.poseAnimation || "normal";
    const context = surface;
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    TownFootsteps.draw(context, footsteps.update([entry], time), time);
    context.save();
    context.translate(pose.x * 16, pose.y * 16);
    context.scale(1.8, 1.8);
    drawMember(member, {...pose,x:0,y:0}, time, context);
    context.restore();
    const name = document.getElementById("region-name");
    if (name.textContent !== member.name) name.textContent = member.name;
    name.style.transform = "translate(" + Math.round(pose.x * 16) + "px," + Math.round(pose.y * 16 + 10) + "px) translateX(-50%)";
    return true;
  }

  function portrait(canvas) {
    const context = canvas.getContext("2d");
    context.clearRect(0,0,64,64);
    if (!traveler) return;
    const preview = memberAppearancePreview(traveler, seconds);
    drawMember(preview?.member || {...traveler,icons:[]},
      {x:2,y:3.6,direction:preview?.pose.direction || "down",moving:false}, seconds, context);
  }
  return {start, mount, current, selectTraveler, frozen, drawRegion, portrait};
})();
