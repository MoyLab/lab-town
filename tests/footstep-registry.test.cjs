const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadEffects(withCatalog = false) {
  const warnings = [];
  const context = vm.createContext({module: {exports: {}}, console: {warn: (...args) => warnings.push(args)}});
  vm.runInContext(fs.readFileSync('site/effects/member-effects.js', 'utf8'), context);
  const effects = context.module.exports;
  if (withCatalog) {
    context.require = () => effects;
    vm.runInContext(fs.readFileSync('site/effects/footstep-effects.js', 'utf8'), context);
  }
  return {effects, warnings, context};
}

const definition = overrides => ({label: '测试效果', variants: 3, life: [1, 2], draw() {}, ...overrides});
const walker = (role, effect, x = 10) => ({member: {role, footstepEffect: effect}, pose: {x, y: 10, moving: true, direction: 'right'}});

// A small stateful canvas boundary: assertions below inspect rendered output and
// downstream drawing state, rather than save/restore call counts.
function canvasContext() {
  const stack = [];
  return {
    fillStyle: '#123456', globalAlpha: .8, dx: 0, dy: 0, rendered: [],
    save() {stack.push({fillStyle: this.fillStyle, globalAlpha: this.globalAlpha, dx: this.dx, dy: this.dy});},
    restore() {Object.assign(this, stack.pop());},
    translate(x, y) {this.dx += x; this.dy += y;},
    fillRect(x, y, width, height) {this.rendered.push({x: x + this.dx, y: y + this.dy, width, height, color: this.fillStyle, alpha: this.globalAlpha});},
  };
}

test('the public registry can add an effect without altering the engine or map', () => {
  const {effects, context} = loadEffects();
  assert.equal(typeof effects.register, 'function');
  assert.equal(context.TownFootsteps, effects);
  effects.register('petals', definition());
  assert.deepEqual(Array.from(effects.list(), item => item.id), ['petals']);
  const particles = effects.create(() => .5).update([walker('alice', 'petals')], 0);
  assert.equal(particles.length, 1);
  assert.equal(particles[0].effect, 'petals');
  assert.equal(particles[0].role, 'alice');
  assert.equal(particles[0].variant, 1);
  assert.equal(particles[0].life, 1.5);
  assert.equal(particles[0].seed, .5);
});

test('registrations reject malformed definitions and duplicate IDs', () => {
  const {effects} = loadEffects();
  assert.equal(typeof effects.register, 'function');
  for (const id of ['', 'Uppercase', 'two words', '../outside', 'double--dash']) {
    assert.throws(() => effects.register(id, definition()), /effect|id/i);
  }
  const invalidOptions = [{label: ''}, {draw: null}, {variants: 0}, {variants: 1.5},
    {life: [0, 2]}, {life: [3, 2]}, {life: [1, Infinity]}, {life: [1]},
    {spacing: 0}, {spacing: NaN}, {minInterval: -1}, {minInterval: Infinity}];
  for (const invalid of [null, {}, ...invalidOptions.map(definition)]) {
    assert.throws(() => effects.register('bad', invalid), /effect|definition|label|draw|variants|life|spacing|minInterval/i);
  }
  effects.register('petals', definition());
  assert.throws(() => effects.register('petals', definition()), /already|duplicate/i);
  assert.deepEqual(Array.from(effects.list(), item => item.id), ['petals']);
});

test('changing the input definition or listing cannot mutate a registered effect', () => {
  const {effects} = loadEffects();
  assert.equal(typeof effects.register, 'function');
  const spec = definition();
  effects.register('petals', spec);
  spec.life[0] = 1000; spec.variants = 1000; spec.label = 'changed';
  const listing = effects.list();
  listing[0].label = 'changed again'; listing.length = 0;
  assert.equal(effects.list()[0].label, '测试效果');
  const [particle] = effects.create(() => 0).update([walker('alice', 'petals')], 0);
  assert.equal(particle.life, 1);
  assert.equal(particle.variant, 0);
});

test('different members keep different effect identities and unsupported effects are skipped', () => {
  const {effects} = loadEffects(true);
  const trail = effects.create();
  const particles = trail.update([walker('alice', 'mushrooms'), walker('bob', 'stars'), walker('carol', 'missing'), walker('dave')], 0);
  assert.deepEqual(Array.from(particles, p => `${p.role}:${p.effect}`), ['alice:mushrooms', 'bob:stars']);
  assert.equal(particles[0].effect, 'mushrooms');
  assert.equal(particles[1].effect, 'stars');
});

test('hot-switching effects starts the new effect and lets old particles fade in their original style', () => {
  const {effects} = loadEffects(true);
  const trail = effects.create();
  trail.update([walker('alice', 'mushrooms')], 0);
  const switched = trail.update([walker('alice', 'stars', 10.01)], .01);
  assert.deepEqual(Array.from(switched, p => p.effect), ['mushrooms', 'stars']);
  const disabled = trail.update([walker('alice', 'missing', 11)], .1);
  assert.equal(disabled.length, 2);
  assert.equal(trail.update([walker('alice', 'missing', 12)], 20).length, 0);
});

test('each effect controls its emission spacing and minimum interval', () => {
  const {effects} = loadEffects();
  assert.equal(typeof effects.register, 'function');
  effects.register('slow', definition({spacing: 32, minInterval: 1, life: [5, 5]}));
  const trail = effects.create();
  assert.equal(trail.update([walker('alice', 'slow')], 0).length, 1);
  assert.equal(trail.update([walker('alice', 'slow', 13)], .5).length, 1);
  assert.equal(trail.update([walker('alice', 'slow', 11)], 1).length, 1);
  assert.equal(trail.update([walker('alice', 'slow', 12)], 1.1).length, 2);
});

test('one member has at most 16 particles and all members together have at most 64', () => {
  const {effects} = loadEffects();
  assert.equal(typeof effects.register, 'function');
  effects.register('long-lived', definition({life: [100, 100]}));
  const trail = effects.create();
  for(let n=0;n<40;n++) trail.update([walker('alice', 'long-lived', n)], n*.2);
  assert.equal(trail.update([walker('alice', 'long-lived', 40)], 8).length, 16);
  const many = Array.from({length: 100}, (_, i) => walker(`member-${i}`, 'long-lived'));
  assert.equal(trail.update(many, 9).length, 64);
});

test('per-particle drawing isolation preserves map state and the next effect after a renderer throws', () => {
  const {effects, warnings} = loadEffects();
  assert.equal(typeof effects.register, 'function');
  effects.register('broken', definition({draw(ctx) {ctx.fillStyle = 'red';ctx.globalAlpha = 0;ctx.translate(200, 200);throw Error('bad effect');}}));
  effects.register('healthy', definition({draw(ctx, particle, age, progress) {ctx.fillStyle = 'blue';ctx.fillRect(particle.x, particle.y, age, progress);}}));
  const particles = effects.create(() => .5).update([walker('alice', 'broken'), walker('bob', 'healthy')], 0);
  const ctx = canvasContext();
  effects.draw(ctx, particles, .3);
  assert.equal(ctx.rendered.length, 1);
  assert.equal(ctx.rendered[0].color, 'blue');
  assert.equal(ctx.rendered[0].x, particles[1].x);
  assert.equal(ctx.rendered[0].alpha, .8);
  assert.equal(ctx.rendered[0].width, .3);
  assert.ok(Math.abs(ctx.rendered[0].height - .2) < 1e-9);
  assert.equal(ctx.fillStyle, '#123456');
  assert.equal(ctx.globalAlpha, .8);
  assert.equal(ctx.dx, 0);
  effects.draw(ctx, particles, .4);
  assert.equal(ctx.rendered.length, 2);
  assert.equal(warnings.length, 1, 'a failing plugin should not flood the console each frame');
});

test('a healthy renderer can change drawing state without contaminating the next particle', () => {
  const {effects} = loadEffects();
  assert.equal(typeof effects.register, 'function');
  effects.register('shifted', definition({draw(ctx) {ctx.translate(100,100);ctx.globalAlpha = .1;ctx.fillStyle='red';ctx.fillRect(0,0,1,1);}}));
  effects.register('plain', definition({draw(ctx,p) {ctx.fillRect(p.x,p.y,1,1);}}));
  const p = effects.create(() => .5).update([walker('alice','shifted'),walker('bob','plain')],0);
  const ctx=canvasContext();effects.draw(ctx,p,.3);
  assert.equal(ctx.rendered[0].x,100);
  assert.equal(ctx.rendered[1].x,p[1].x);
  assert.equal(ctx.rendered[1].color,'#123456');
  assert.equal(ctx.rendered[1].alpha,.8);
});

test('shared drawing applies fade-in and fade-out and skips expired particles', () => {
  const {effects} = loadEffects();
  assert.equal(typeof effects.register, 'function');
  effects.register('dot', definition({life: [2,2], draw(ctx,p) {ctx.fillRect(p.x,p.y,1,1);}}));
  const p=effects.create().update([walker('alice','dot')],0), ctx=canvasContext();
  effects.draw(ctx,p,0);assert.equal(ctx.rendered.length,0);
  effects.draw(ctx,p,.06);assert.ok(Math.abs(ctx.rendered.at(-1).alpha-.4)<1e-9);
  effects.draw(ctx,p,1.675);assert.ok(Math.abs(ctx.rendered.at(-1).alpha-.4)<1e-9);
  effects.draw(ctx,p,2);assert.equal(ctx.rendered.length,2);
});

test('an exception inside a nested canvas save cannot leak transforms into the map', () => {
  const {effects} = loadEffects();
  effects.register('nested-error', definition({draw(ctx) {ctx.translate(40,0);ctx.save();ctx.translate(10,0);throw Error('nested failure');}}));
  effects.register('plain', definition({draw(ctx,p) {ctx.fillRect(p.x,p.y,1,1);}}));
  const p=effects.create().update([walker('alice','nested-error'),walker('bob','plain')],0);
  const ctx=canvasContext();effects.draw(ctx,p,.3);
  assert.equal(ctx.rendered[0].x,p[1].x);
  assert.equal(ctx.dx,0);
  assert.equal(ctx.globalAlpha,.8);
});

test('a renderer cannot pop the map canvas state with an unmatched restore', () => {
  const {effects} = loadEffects();
  effects.register('extra-restore', definition({draw(ctx) {ctx.restore();ctx.translate(40,0);ctx.fillStyle='red';}}));
  effects.register('plain', definition({draw(ctx,p) {ctx.fillRect(p.x,p.y,1,1);}}));
  const p=effects.create().update([walker('alice','extra-restore'),walker('bob','plain')],0);
  const ctx=canvasContext();effects.draw(ctx,p,.3);
  assert.equal(ctx.rendered[0].x,p[1].x);
  assert.equal(ctx.rendered[0].color,'#123456');
  assert.equal(ctx.dx,0);
});
