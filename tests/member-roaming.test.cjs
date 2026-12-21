const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadMembers() {
  const context = vm.createContext({
    Image: class {},
    window: { addEventListener() {} },
    publishedProjectRoutes: new Map(),
    coffeeWindow: () => null,
  });
  for (const file of ['site/assets/characters/actors.js', 'site/characters/member-appearance.js', 'site/characters/member-status.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), context);
  }
  return code => vm.runInContext(code, context);
}

test('Mario opts into town roaming without changing other members idle routes', () => {
  const roster = JSON.parse(fs.readFileSync('site/member-status/roster.json', 'utf8'));
  assert.equal(roster['173225601'].idleRoute, 'town-roam');
  assert.equal(roster['236174621'].idleRoute, undefined);
  assert.equal(roster['101260001'].idleRoute, undefined);
});

test('town roaming visits all open town areas and all four orchard rows', () => {
  const run = loadMembers();
  const route = run('routeForActivities([], undefined, "town-roam")');
  const visits = (left, top, right, bottom) => route.some(([x,y]) => x >= left && x <= right && y >= top && y <= bottom);
  for (const [name, box] of [
    ['hall', [28,14,30,16]], ['library', [20,18,23,19]], ['bank', [39,18,41,19]],
    ['cafe', [20,27,22,29]], ['travel square', [46,27,54,29]], ['farm', [12,33,20,35]],
    ['west bridge', [5,19.5,10,20.5]],
  ]) assert.ok(visits(...box), `route should visit ${name}`);
  for (const x of [16.5,25.5,34.5,43.5,53]) assert.ok(visits(x-.3,44,x+.3,45), `route should visit tool building at ${x}`);
  for (const y of [52,57,62,67]) {
    assert.ok(visits(16,y,16,y), `route should reach western orchard row ${y}`);
    assert.ok(visits(69,y,69,y), `route should reach eastern orchard row ${y}`);
  }
  assert.ok(route.some(p => p[3] > 0), 'the roaming character should occasionally pause');
});

test('non-opted-in members keep their short idle route and activities override roaming', () => {
  const run = loadMembers();
  assert.equal(run('routeForActivities([]) === idleRoute'), true);
  assert.equal(run('routeForActivities([], undefined, "unknown") === idleRoute'), true);
  for (const kinds of ['["study"]', '["writing"]', '["project"]', '["study","writing"]']) {
    assert.equal(run(`JSON.stringify(routeForActivities(${kinds}, undefined, "town-roam")) === JSON.stringify(routeForActivities(${kinds}))`), true);
  }
});

test('an active writing fixture overrides town roaming until the activity expires', () => {
  const run = loadMembers();
  run('publishedMembers.push({role:"writer",name:"Writer",memberType:"student",idleRoute:"town-roam",activities:[{kind:"writing",expiresAt:Date.parse("2026-12-11T12:00:00Z")}]})');
  const writing = run('publishedMemberPoses(0, 5, new Date("2026-12-10T12:00:00Z"))[0]');
  assert.equal(writing.member.writing, true);
  assert.deepEqual([writing.pose.x, writing.pose.y], [34.5, 52], 'writing should use the orchard route');
  const expired = run('publishedMemberPoses(0, 5, new Date("2026-12-11T12:00:00Z"))[0]');
  assert.equal(expired.member.writing, false);
  assert.deepEqual([expired.pose.x, expired.pose.y], [33, 20.7], 'expired writing should restore town roaming');
});

test('travel square approach avoids the upper middle ride', () => {
  const route = loadMembers()('routeForActivities([], undefined, "town-roam")');
  // The ride at (49, 26.5) occupies roughly x=48.06–49.94, y=24.5–26.5.
  for (let i=0;i<route.length;i++) {
    const a=route[i], b=route[(i+1)%route.length];
    const samples=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*20));
    for(let j=0;j<=samples;j++){
      const x=a[0]+(b[0]-a[0])*j/samples, y=a[1]+(b[1]-a[1])*j/samples;
      assert.ok(!(x>=48.06 && x<=49.94 && y>=24.5 && y<=26.5), 'foot position must not cross the ride');
    }
  }
});

test('published Mario actually follows the roaming route while travel still uses a ride', () => {
  const run = loadMembers();
  run('publishedMembers.push({role:"mario",name:"Mario",memberType:"student",idleRoute:"town-roam",activities:[]})');
  const route = run('routeForActivities([], undefined, "town-roam")');
  const duration = route.reduce((total, point, index) => {
    const next = route[(index+1)%route.length];
    return total + (point[3] || 0) + Math.hypot(next[0]-point[0],next[1]-point[1])/2.1;
  }, 0);
  let minX=Infinity, maxX=-Infinity, minY=Infinity, maxY=-Infinity, previous;
  for(let time=0;time<=duration+.1;time+=.1){
    const {pose}=run(`publishedMemberPoses(${time}, 5, new Date("2026-12-10T12:00:00Z"))[0]`);
    assert.ok(Number.isFinite(pose.x)&&Number.isFinite(pose.y));
    if(previous) assert.ok(Math.hypot(pose.x-previous.x,pose.y-previous.y)<=.211,'route must remain continuous, including the loop boundary');
    previous=pose; minX=Math.min(minX,pose.x);maxX=Math.max(maxX,pose.x);minY=Math.min(minY,pose.y);maxY=Math.max(maxY,pose.y);
  }
  assert.ok(minX<11&&maxX>68&&minY<16&&maxY>66,'actual rendered poses must leave the central plaza');
  run('publishedMembers[0].activities=[{kind:"travel",expiresAt:Date.parse("2026-12-11T12:00:00Z")}]');
  const rider=run('publishedMemberPoses(5,5,new Date("2026-12-10T12:00:00Z"))[0]');
  assert.equal(rider.rideIndex,0);
  assert.equal(rider.member.travel,true);
  assert.equal(rider.pose,undefined);
});
