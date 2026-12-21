const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const root = path.join(__dirname,"..");
function setup(presence) {
  const context = {console};
  vm.createContext(context);
  const source = path.join(root,"site/characters/character-control.js");
  if (fs.existsSync(source)) vm.runInContext(fs.readFileSync(source,"utf8"),context);
  assert.equal(typeof context.TownCharacterControl?.create,"function","runtime factory exists");
  let now = Date.parse("2026-12-11T01:00:00Z");
  let renders=0;
  const member = {role:"mario",name:"Mario",memberType:"student",activities:[],presence,characterImage:{secret:true}};
  const destinations = [
    {id:"town-square",label:"广场",approach:[[0,0]],roamRoute:[[0,0],[2,0]]},
    {id:"library",label:"图书馆",approach:[[0,0],[0,5],[5,5]],roamRoute:[[5,5,"book",1],[6,5]]},
  ];
  const engine = context.TownCharacterControl.create({members:[member],destinations,now:()=>now,requestRender:()=>renders++});
  const entry = {member,pose:{x:1,y:0,direction:"right",moving:true,action:null},route:[[0,0],[2,0]],routeTime:1/2.1};
  engine.update([entry],0);
  return {engine,api:engine.api,member,entry,setNow:value=>now=value,getRenders:()=>renders};
}
function advance(s,time) {
 s.entry.routeTime=time+1/2.1;
 const phase=((s.engine.timeFor("mario",s.entry.routeTime,s.entry.route)*2.1)%4+4)%4;
 s.entry.pose={x:phase<=2?phase:4-phase,y:0,direction:phase<=2?"right":"left",moving:true,action:null};
 return s.engine.update([s.entry],time)[0].pose;
}
const command = {action:"move_to",destinationId:"library",behavior:"stay"};
test("public API discovers safe character and destination snapshots",()=>{
 const s=setup();
 assert.deepEqual(Object.keys(s.api).sort(),["execute","getCharacter","getOperation","listCharacters","listDestinations"]);
 assert.equal(s.api.listCharacters().characters[0].role,"mario");
 assert.equal(s.api.listDestinations().destinations[1].id,"library");
 assert.equal(JSON.stringify(s.api.getCharacter("mario")).includes("secret"),false);
 assert.equal(s.api.getCharacter("missing").error.code,"UNKNOWN_CHARACTER");
});
test("invalid commands are atomic and cannot inject coordinates or script fields",()=>{
 const s=setup(); const before=JSON.stringify(s.api.getCharacter("mario"));
 for(const c of [{...command,destinationId:"missing"},{...command,x:99},{action:"set_activity",kind:"study",expiresAt:"tomorrow"},{action:"set_behavior",behavior:"fly"}]){
  assert.equal(s.api.execute("mario",c).ok,false);
  assert.equal(JSON.stringify(s.api.getCharacter("mario")),before);
 }
});
test("move starts at current position and follows connected roads without query-driven motion",()=>{
 const s=setup(); const op=s.api.execute("mario",command).operation;
 assert.equal(op.state,"moving");
 assert.equal(s.api.getCharacter("mario").character.position.x,1);
 for(let i=0;i<10;i++)s.api.getOperation(op.id);
 assert.equal(s.api.getCharacter("mario").character.position.x,1);
 let previous=s.api.getCharacter("mario").character.position;
 for(let i=1;i<=80;i++){
  const p=advance(s,i/10); assert.ok(Math.hypot(p.x-previous.x,p.y-previous.y)<=.211);
  assert.ok(Math.abs(p.y)<1e-6||Math.abs(p.x)<1e-6||Math.abs(p.y-5)<1e-6,"follows road L, not diagonal"); previous=p;
 }
 assert.equal(s.api.getOperation(op.id).operation.state,"completed");
 assert.equal(previous.x,5);assert.equal(previous.y,5);assert.equal(previous.moving,false);
 assert.equal(advance(s,8).x,5,"paused animation does not move");
});
test("activities and explicit location remain independent, including paused rendering",()=>{
 const s=setup();const op=s.api.execute("mario",command).operation;
 const result=s.api.execute("mario",{action:"set_activity",kind:"writing",expiresAt:"2026-12-12T01:00:00Z"});
 assert.equal(result.ok,true);assert.equal(s.member.activities[0].kind,"writing");
 assert.equal(s.api.getCharacter("mario").character.destinationId,"library");
 assert.equal(s.api.getOperation(op.id).operation.state,"moving");
 assert.ok(s.getRenders()>=2);
 s.api.execute("mario",{action:"clear_activity"});assert.equal(s.member.activities.length,0);
});
test("replacement cancels old receipt and stop holds the actual intermediate pose",()=>{
 const s=setup();const a=s.api.execute("mario",command).operation;advance(s,1);
 const before=s.api.getCharacter("mario").character.position;
 const b=s.api.execute("mario",{action:"return_home"}).operation;
 assert.equal(s.api.getOperation(a.id).operation.state,"cancelled");
 assert.equal(s.api.getCharacter("mario").character.position.x,before.x);
 s.api.execute("mario",{action:"set_behavior",behavior:"stay"});
 assert.equal(s.api.getOperation(b.id).operation.state,"cancelled");
 assert.equal(advance(s,2).x,before.x);assert.equal(advance(s,2).y,before.y);
});
test("cancel and expiry release control without clearing activity or teleporting",()=>{
 const s=setup();s.api.execute("mario",{...command,expiresAt:"2026-12-11T01:00:02Z"});advance(s,1);
 const before=s.api.getCharacter("mario").character.position;
 s.setNow(Date.parse("2026-12-11T01:00:03Z"));const p=advance(s,1.1);
 assert.ok(Math.hypot(p.x-before.x,p.y-before.y)<=.211);
 assert.equal(s.api.getCharacter("mario").character.destinationId,null);
 const s2=setup();const op=s2.api.execute("mario",command).operation;advance(s2,2);
 const p2=s2.api.getCharacter("mario").character.position;
 s2.api.execute("mario",{action:"cancel"});const after=advance(s2,2.1);
 assert.ok(Math.hypot(after.x-p2.x,after.y-p2.y)<=.211);
 assert.equal(s2.api.getOperation(op.id).operation.state,"cancelled");
});
test("unavailable saved destinations fail visibly and retain autonomous behavior",()=>{
 const s=setup({destinationId:"project-removed",behavior:"stay",expiresAt:"2026-12-12T01:00:00Z"});
 const snapshot=s.api.getCharacter("mario").character;
 assert.equal(snapshot.destinationId,null);
 assert.equal(s.api.getOperation(snapshot.operationId).operation.state,"failed");
 assert.equal(s.api.getOperation(snapshot.operationId).operation.error.code,"UNKNOWN_DESTINATION");
 assert.equal(snapshot.position.x,1);
});
test("new disconnected destinations fail instead of teleporting",()=>{
 const s=setup();s.engine.registerDestination({id:"island",label:"岛",approach:[[99,99]],roamRoute:[[99,99],[100,99]]});
 assert.equal(s.api.listDestinations().destinations.at(-1).id,"island");
 assert.equal(s.api.execute("mario",{action:"move_to",destinationId:"island"}).error.code,"UNREACHABLE_DESTINATION");
 assert.equal(s.api.getCharacter("mario").character.position.x,1);
});
test("roaming begins only on arrival and moves through the destination route",()=>{
 const s=setup();const op=s.api.execute("mario",{...command,behavior:"roam"}).operation;
 let moved=false;
 for(let i=1;i<=100;i++){const p=advance(s,i/10);if(i>70&&p.x>5)moved=true;}
 assert.equal(s.api.getOperation(op.id).operation.state,"completed");assert.ok(moved);
});

test("removing a live destination fails its receipt and releases control continuously",()=>{
 const s=setup();const op=s.api.execute("mario",command).operation;const before=advance(s,1);
 s.engine.removeDestination("library");const after=advance(s,1.1);
 assert.ok(Math.hypot(after.x-before.x,after.y-before.y)<=.211);
 assert.equal(s.api.getOperation(op.id).operation.state,"failed");
 assert.equal(s.api.getCharacter("mario").character.destinationId,null);
});
test("elapsed time rollback does not move a controlled character",()=>{
 const s=setup();s.api.execute("mario",command);const before=advance(s,1);
 assert.equal(JSON.stringify(advance(s,.5)),JSON.stringify({...before,moving:false}));
});
test("live set_behavior rejects a removed destination without mutating state",()=>{
 const s=setup();s.api.execute("mario",command);s.api.execute("mario",{action:"set_behavior",behavior:"stay"});
 s.engine.removeDestination("library");const before=JSON.stringify(s.api.getCharacter("mario"));
 assert.equal(s.api.execute("mario",{action:"set_behavior",behavior:"roam"}).error.code,"UNKNOWN_DESTINATION");
 assert.equal(JSON.stringify(s.api.getCharacter("mario")),before);
});
function integrated({coffee=false,travel=false,presence}={}) {
 const context=vm.createContext({console,Image:class{},window:{addEventListener(){}},document:{querySelector:()=>null},publishedProjectRoutes:new Map(),coffeeWindow:()=>coffee?12:null,
  coffeePose:(member,pose)=>({...pose,x:20.6,y:27.3,moving:false,action:"coffee"}),
  publishedRidePose:()=>({x:45.55,y:24.1,direction:"down",moving:false,action:null})});
 for(const file of ["site/assets/characters/actors.js","site/characters/member-appearance.js","site/characters/character-control.js","site/characters/member-status.js"])vm.runInContext(fs.readFileSync(path.join(root,file),"utf8"),context);
 context.destinations=JSON.parse(fs.readFileSync(path.join(root,"site/character-destinations.json"),"utf8")).destinations;
 vm.runInContext('for (const d of destinations) characterController.registerDestination(d); publishedMembers.push({role:"mario",name:"Mario",memberType:"student",activities:[],presence:undefined});',context);
 context.presence=presence;
 vm.runInContext('publishedMembers[0].presence=presence;',context);
 if(travel)vm.runInContext('publishedMembers[0].activities=[{kind:"travel",expiresAt:Date.now()+86400000},{kind:"writing",expiresAt:Date.now()+86400000}]',context);
 return {context,run:code=>vm.runInContext(code,context)};
}
test("integrated cancel returns to a travel seat continuously without losing writing",()=>{
 const s=integrated({travel:true});s.run('publishedMemberPoses(0,5)');
 assert.equal(s.run('TownCharacters.getCharacter("mario").character.position.x'),45.55);
 assert.equal(s.run('TownCharacters.execute("mario",{action:"move_to",destinationId:"library"}).ok'),true);
 s.run('publishedMemberPoses(1,5)');s.run('TownCharacters.execute("mario",{action:"cancel"})');
 let previous=s.run('TownCharacters.getCharacter("mario").character.position');
 for(let i=11;i<90;i++){
  s.run(`publishedMemberPoses(${i/10},5)`);const pose=s.run('TownCharacters.getCharacter("mario").character.position');
  assert.ok(Math.hypot(pose.x-previous.x,pose.y-previous.y)<=.211,`continuous return at ${i/10}`);previous=pose;
 }
 assert.equal(previous.x,45.55);
 s.run('TownCharacters.execute("mario",{action:"clear_activity",kind:"travel"})');
 assert.equal(s.run('TownCharacters.getCharacter("mario").character.activities[0].kind'),"writing");
});
test("cancelling during coffee rejoins the automatic route without replaying a missed queue",()=>{
 const s=integrated({coffee:true});s.run('publishedMemberPoses(0,0)');
 s.run('TownCharacters.execute("mario",{action:"move_to",destinationId:"library"})');s.run('publishedMemberPoses(1,0)');
 s.run('TownCharacters.execute("mario",{action:"cancel"})');let previous=s.run('TownCharacters.getCharacter("mario").character.position');
 for(let i=11;i<160;i++){
  s.run(`publishedMemberPoses(${i/10},0)`);const pose=s.run('TownCharacters.getCharacter("mario").character.position');
  assert.ok(Math.hypot(pose.x-previous.x,pose.y-previous.y)<=.211,`continuous coffee return at ${i/10}`);previous=pose;
 }
 assert.equal(s.run('characterController.useCoffee("mario",12)'),false);
 s.run('coffeeWindow=()=>null; publishedMemberPoses(17,0)');
 assert.equal(s.run('characterController.useCoffee("mario",12)'),true,"next coffee event is eligible again");
});
test("saved presence initializes without reentering render",()=>{
 const s=integrated({presence:{destinationId:"library",behavior:"stay",expiresAt:new Date(Date.now()+86400000).toISOString().replace(/\.\d{3}Z$/,"Z")}});
 s.run('let reentries=0; function render(){reentries++; publishedMemberPoses(0,0);} publishedMemberPoses(0,0);');
 assert.equal(s.run('reentries'),0);assert.equal(s.run('TownCharacters.getCharacter("mario").character.destinationId'),"library");
});

test("saved presence waits for destination loading while animation keeps rendering",async()=>{
 let resolveDestinations;
 const delayed=new Promise(resolve=>resolveDestinations=resolve);
 const status={activities:[],presence:{destinationId:"library",behavior:"stay",expiresAt:new Date(Date.now()+86400000).toISOString().replace(/\.\d{3}Z$/,"Z")}};
 const context=vm.createContext({console,Image:class{},window:{addEventListener(){}},document:{querySelector:()=>null},location:{protocol:"http:"},publishedProjectRoutes:new Map(),coffeeWindow:()=>null,
  fetch:async url=>url==="character-destinations.json"?delayed:{ok:true,json:async()=>url.endsWith("roster.json")?{1:{role:"mario",name:"Mario",memberType:"student"}}:status}});
 for(const file of ["site/assets/characters/actors.js","site/characters/member-appearance.js","site/characters/character-control.js","site/characters/member-status.js"])vm.runInContext(fs.readFileSync(path.join(root,file),"utf8"),context);
 const loading=vm.runInContext('loadPublishedMembers()',context);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(vm.runInContext('TownCharacters.listCharacters().characters.length',context),0,"do not publish members until destination catalog has loaded");
 vm.runInContext('publishedMemberPoses(1,0)',context);
 resolveDestinations({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,"site/character-destinations.json"),"utf8"))});
 await loading;
 vm.runInContext('publishedMemberPoses(2,0)',context);
 assert.equal(vm.runInContext('TownCharacters.getCharacter("mario").character.destinationId',context),"library");
 assert.equal(vm.runInContext('TownCharacters.getOperation(TownCharacters.getCharacter("mario").character.operationId).operation.state',context),"moving");
});
test("removing a remote destination keeps its approach long enough to walk back",()=>{
 const s=setup();s.api.execute("mario",command);let previous=advance(s,6);
 assert.equal(previous.x,5);assert.equal(previous.y,5);
 s.engine.removeDestination("library");
 for(let i=61;i<120;i++) {
  const pose=advance(s,i/10);assert.ok(Math.hypot(pose.x-previous.x,pose.y-previous.y)<=.211,`continuous evacuation at ${i/10}`);previous=pose;
 }
});

for(const change of ["set","clear","expire","travel"])test(`automatic route ${change} during cancellation replans from the current pose`,()=>{
 const s=integrated();s.run('publishedMemberPoses(0,5)');
 if(change==="clear"||change==="expire")assert.equal(s.run('TownCharacters.execute("mario",{action:"set_activity",kind:"study",expiresAt:new Date(Date.now()+86400000).toISOString().slice(0,19)+"Z"})').ok,true);
 s.run('TownCharacters.execute("mario",{action:"move_to",destinationId:"orchard"})');s.run('publishedMemberPoses(100,5)');
 s.run('TownCharacters.execute("mario",{action:"cancel"})');s.run('publishedMemberPoses(100.1,5)');
 if(change==="set"||change==="travel")assert.equal(s.run(`TownCharacters.execute("mario",{action:"set_activity",kind:"${change==="set"?"study":"travel"}",expiresAt:new Date(Date.now()+86400000).toISOString().slice(0,19)+"Z"})`).ok,true);
 if(change==="clear")s.run('TownCharacters.execute("mario",{action:"clear_activity",kind:"study"})');
 if(change==="expire")s.run('publishedMembers[0].activities[0].expiresAt=Date.now()-1000');
 let previous=s.run('TownCharacters.getCharacter("mario").character.position');
 for(let i=1002;i<=1500;i++) {
  s.run(`publishedMemberPoses(${i/10},5)`);const pose=s.run('TownCharacters.getCharacter("mario").character.position');
  assert.ok(Math.hypot(pose.x-previous.x,pose.y-previous.y)<=.211,`continuous ${change} at ${i/10}`);previous=pose;
 }
});

test("action must be a string, not a value coerced into an action name",()=>{
 const s=setup(),before=JSON.stringify(s.api.getCharacter("mario"));
 assert.equal(s.api.execute("mario",{...command,action:["move_to"]}).error.code,"INVALID_COMMAND");
 assert.equal(JSON.stringify(s.api.getCharacter("mario")),before);
});
test("paused expired presence cannot accept a behavior change",()=>{
 const s=setup();s.api.execute("mario",{...command,expiresAt:"2026-12-11T01:00:01Z"});
 s.setNow(Date.parse("2026-12-11T01:00:03Z"));const before=JSON.stringify(s.api.getCharacter("mario"));
 assert.equal(s.api.execute("mario",{action:"set_behavior",behavior:"stay"}).error.code,"NO_PRESENCE");
 assert.equal(JSON.stringify(s.api.getCharacter("mario")),before);
});

test("cancel without explicit control leaves the existing automatic coffee visit intact",()=>{
 const s=integrated({coffee:true});s.run('publishedMemberPoses(0,0)');
 assert.equal(s.run('TownCharacters.execute("mario",{action:"cancel"}).ok'),true);
 s.run('publishedMemberPoses(.1,0)');
 assert.equal(s.run('TownCharacters.getCharacter("mario").character.position.action'),"coffee");
 assert.equal(s.run('characterController.useCoffee("mario",12)'),true);
});

function previewSession() {
  const s = integrated();
  s.run(`globalThis.parent=window;
    memberPosePickers.set("mario", {select:{}, options:memberBasePoses, x:36, y:21.3});
    publishedMemberPoses(0,0);`);
  return s;
}
test("appearance preview pauses a journey and normal mode resumes it from the same point", () => {
  const s = previewSession();
  const op = s.run('TownCharacters.execute("mario",{action:"move_to",destinationId:"library"}).operation');
  const before = s.run('publishedMemberPoses(1,0)[0].pose');
  s.run('setMemberAppearancePreview("mario","sit")');
  const preview = s.run('publishedMemberPoses(25,0)[0]');
  assert.equal(preview.member.travel, true);
  assert.equal(preview.pose.x, 36);
  assert.equal(s.context.TownCharacters.getCharacter("mario").character.position.x, 36);
  assert.equal(s.context.TownCharacters.getOperation(op.id).operation.state, "moving");
  s.run('setMemberAppearancePreview("mario","normal")');
  const resumed = s.run('publishedMemberPoses(25.1,0)[0].pose');
  assert.ok(Math.hypot(resumed.x-before.x,resumed.y-before.y) <= .211);
  s.run('publishedMemberPoses(45,0)');
  assert.equal(s.context.TownCharacters.getOperation(op.id).operation.state, "completed");
});
test("a valid move exits the preview at the displayed point, while an invalid move keeps it", () => {
  const s = previewSession();
  s.run('setMemberAppearancePreview("mario","left"); publishedMemberPoses(1,0)');
  const api = s.context.TownCharacters;
  assert.equal(api.execute("mario",{action:"move_to",destinationId:"missing"}).ok, false);
  assert.equal(s.run('memberPosePickers.get("mario").select.value'), "left");
  assert.equal(api.execute("mario",{action:"return_home"}).ok, true);
  assert.equal(s.run('memberPosePickers.get("mario").select.value'), "normal");
  const first = s.run('publishedMemberPoses(1.1,0)[0].pose');
  assert.ok(Math.hypot(first.x-36,first.y-21.3) <= .211);
  const last = s.run('publishedMemberPoses(10,0)[0].pose');
  assert.deepEqual([last.x,last.y],[33,20.7]);
});

test("a region uses its own route, preserves activity and resumes from the plaza",()=>{
  const s=setup(), read=()=>s.api.getCharacter("mario").character;
  s.api.execute("mario",{action:"set_activity",kind:"writing",expiresAt:"2026-12-12T00:00:00Z"});
  const pending=s.api.execute("mario",command).operation;
  s.engine.visitRegion("mario","papers",[[80,44],[85,44]]);
  const first=advance(s,.5);
  assert.equal(s.api.getOperation(pending.id).operation.state,"cancelled");
  assert.equal(read().regionId,"papers");
  assert.equal(read().activities[0].kind,"writing");
  assert.ok(first.x>80 && first.x<85);
  assert.equal(s.api.execute("mario",{...command,destinationId:"unknown"}).ok,false);
  assert.equal(read().regionId,"papers");
  s.api.execute("mario",{action:"set_behavior",behavior:"stay"});
  assert.equal(advance(s,4).x,first.x);
  assert.equal(read().position.moving,false);
  s.api.execute("mario",{action:"set_behavior",behavior:"roam"});
  assert.ok(advance(s,5).x>first.x);
  assert.equal(s.api.execute("mario",command).ok,true);
  assert.equal(read().regionId,undefined);
  assert.equal(read().position.x,0);
  assert.equal(advance(s,12).x,5);
});
test("shape previews pause a district walk in place and cancel restores the town",()=>{
  const s=setup();
  s.engine.visitRegion("mario","tools",[[70,42],[79,42]]);
  const first=advance(s,1);
  s.entry.preview={member:{...s.member,poseAnimation:"sit"},pose:{x:33,y:21,direction:"down",moving:false}};
  assert.equal(advance(s,6).x,first.x);
  assert.equal(s.api.getCharacter("mario").character.previewMode,"sit");
  delete s.entry.preview;
  assert.ok(advance(s,6.1).x>first.x);
  s.api.execute("mario",{action:"cancel"});
  assert.equal(s.api.getCharacter("mario").character.regionId,undefined);
  assert.ok(advance(s,7).x<=2);
});
