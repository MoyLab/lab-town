const test = require('node:test');
const assert = require('node:assert/strict');
const {create: createMushroomTrail} = require('../site/effects/member-effects.js');
require('../site/effects/footstep-effects.js');

const mario = {role: 'mario', footstepEffect: 'mushrooms'};
const at = (x, y = 10, moving = true, member = mario) => ({
  member, pose: {x, y, moving, direction: 'right'},
});

test('only opted-in members walking on the ground leave mushrooms', () => {
  const trail = createMushroomTrail();
  assert.equal(trail.update([
    at(10, 10, false),
    at(10, 10, true, {role: 'other'}),
    at(10, 10, true, {...mario, role: 'traveler', travel: true}),
    {member: {...mario, role: 'rider'}, rideIndex: 0},
  ], 0).length, 0);
  const mushrooms = trail.update([at(10)], 1);
  assert.equal(mushrooms.length, 1);
  assert.ok(Math.abs(mushrooms[0].x - 160) < 8);
  assert.ok(Math.abs(mushrooms[0].y - 160) < 8);
});

test('repeated renders and moving flags without displacement cannot emit more mushrooms', () => {
  const trail = createMushroomTrail();
  trail.update([at(10)], 0);
  assert.equal(trail.update([at(10)], 0).length, 1);
  assert.equal(trail.update([at(10)], .5).length, 1);
  assert.equal(trail.update([at(10.02)], .55).length, 1);
  assert.equal(trail.update([at(10.6)], .6).length, 2);
});

test('many position changes in a short frame burst do not create a mushroom flood', () => {
  const trail = createMushroomTrail();
  trail.update([at(10)], 0);
  for (let frame = 1; frame <= 10; frame++) {
    assert.equal(trail.update([at(10 + frame)], frame * .01).length, 1);
  }
  assert.equal(trail.update([at(21)], .3).length, 2);
});

test('footprints stay on the ground while their owner walks away and then expire', () => {
  const trail = createMushroomTrail();
  const first = {...trail.update([at(10)], 0)[0]};
  const later = trail.update([at(11)], .4);
  assert.equal(later[0].x, first.x);
  assert.equal(later[0].y, first.y);
  assert.equal(trail.update([at(11, 10, false)], 5).length, 0);
});

test('a new object for the same role keeps the same step cadence', () => {
  const trail = createMushroomTrail();
  trail.update([at(10)], 0);
  assert.equal(trail.update([at(10.1, 10, true, {...mario})], .1).length, 1);
  assert.equal(trail.update([at(10.6, 10, true, {...mario})], .4).length, 2);
});

test('teleporting or resuming after a long pause never fills the skipped route', () => {
  const trail = createMushroomTrail();
  trail.update([at(10)], 0);
  const later = trail.update([at(1000)], 100);
  assert.equal(later.length, 1);
  assert.ok(Math.abs(later[0].x - 16000) < 8);
});

test('stationary pauses and seated riders stop emitting while existing mushrooms fade', () => {
  const trail = createMushroomTrail();
  trail.update([at(10)], 0);
  assert.equal(trail.update([at(10, 10, false)], .3).length, 1);
  assert.equal(trail.update([{member: {...mario, travel: true}, rideIndex: 0}], .6).length, 1);
  assert.equal(trail.update([], 5).length, 0);
});

test('random footsteps use several visual varieties', () => {
  let seed = 12345;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const trail = createMushroomTrail(random);
  const variants = new Set();
  for (let i = 0; i < 100; i++) {
    for (const mushroom of trail.update([at(10 + i)], i * .3)) variants.add(mushroom.variant);
  }
  assert.ok(variants.size >= 6, 'walking should produce visibly different mushroom varieties');
});

test('many members cannot accumulate an unbounded number of mushrooms', () => {
  const trail = createMushroomTrail();
  for (let step = 0; step < 100; step++) {
    const walkers = Array.from({length: 100}, (_, i) => at(10 + step, i, true, {...mario, role: `member-${i}`}));
    assert.ok(trail.update(walkers, step * .2).length <= 64);
  }
  assert.equal(trail.update([], 100).length, 0);
});

test('restarting the animation clock clears particles from its previous timeline', () => {
  const trail = createMushroomTrail();
  trail.update([at(10)], 20);
  assert.equal(trail.update([], 0).length, 0);
});
