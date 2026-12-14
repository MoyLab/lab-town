// Shared lifecycle for opt-in footstep effects. Art lives in footstep-effects.js.
(function (root) {
  const registry = new Map();
  const failedRenderers = new Set();
  const positive = value => Number.isFinite(value) && value > 0;

  function register(id, definition) {
    if (typeof id !== "string" || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)) {
      throw new TypeError("Effect id must be lower-case words separated by hyphens.");
    }
    if (registry.has(id)) throw new Error(`Effect '${id}' is already registered.`);
    if (!definition || typeof definition !== "object") throw new TypeError("Effect definition is required.");
    const {label, variants, life, draw, spacing = 8, minInterval = .18} = definition;
    if (typeof label !== "string" || !label.trim()) throw new TypeError("Effect label is required.");
    if (typeof draw !== "function") throw new TypeError("Effect draw must be a function.");
    if (!Number.isSafeInteger(variants) || variants < 1) throw new TypeError("Effect variants must be a positive integer.");
    if (!Array.isArray(life) || life.length !== 2 || !life.every(positive) || life[1] < life[0]) {
      throw new TypeError("Effect life must be [positive minimum, maximum] seconds.");
    }
    if (!positive(spacing)) throw new TypeError("Effect spacing must be a positive pixel distance.");
    if (!positive(minInterval)) throw new TypeError("Effect minInterval must be positive seconds.");
    registry.set(id, Object.freeze({label: label.trim(), variants, life: Object.freeze([...life]), spacing, minInterval, draw}));
  }

  function list() {
    return Array.from(registry, ([id, {label}]) => ({id, label}));
  }

  function create(random = Math.random) {
    if (typeof random !== "function") throw new TypeError("Effect random source must be a function.");
    const steps = new Map();
    let particles = [];
    let previousTime = -Infinity;
    const sample = () => {
      const value = random();
      return Number.isFinite(value) ? Math.max(0, Math.min(1 - Number.EPSILON, value)) : .5;
    };
    return {
      update(entries, time) {
        if (!Number.isFinite(time)) return particles;
        if (time < previousTime) {
          particles = [];
          steps.clear();
        }
        previousTime = time;
        particles = particles.filter(particle => time - particle.born < particle.life);
        const present = new Set();
        for (const {member, pose} of entries) {
          const effect = member.footstepEffect;
          const definition = registry.get(effect);
          if (!definition || !member.role) continue;
          present.add(member.role);
          if (!pose?.moving || member.travel) {
            steps.delete(member.role);
            continue;
          }
          const x = pose.x * 16, y = pose.y * 16;
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          const saved = steps.get(member.role);
          const previous = saved?.effect === effect ? saved : undefined;
          if (previous && (time - previous.time < definition.minInterval || Math.hypot(x - previous.x, y - previous.y) < definition.spacing)) continue;
          const side = previous ? -previous.side : 1;
          const sideways = pose.direction === "left" || pose.direction === "right";
          particles.push({
            effect, role: member.role,
            x: x + (sideways ? 0 : side * 3) + (sample() - .5) * 3,
            y: y + (sideways ? side * 2 : 0) + (sample() - .5) * 2,
            born: time,
            life: definition.life[0] + sample() * (definition.life[1] - definition.life[0]),
            variant: Math.floor(sample() * definition.variants),
            seed: sample(),
          });
          steps.set(member.role, {effect, x, y, time, side});
        }
        for (const role of steps.keys()) if (!present.has(role)) steps.delete(role);
        // Keep the freshest particles without letting one member dominate.
        const counts = new Map();
        for (const particle of particles) counts.set(particle.role, (counts.get(particle.role) || 0) + 1);
        particles = particles.filter(particle => {
          const count = counts.get(particle.role);
          if (count <= 16) return true;
          counts.set(particle.role, count - 1);
          return false;
        }).slice(-64);
        return particles;
      },
    };
  }

  function draw(context, particles, time) {
    // Keep a plugin's save/restore stack inside its drawing boundary, including
    // when it throws between save() and restore(). Bind native canvas methods.
    let pluginSaves = 0;
    const methods = new Map();
    const scopedContext = new Proxy(context, {
      get(target, key) {
        if (key === "save") return () => {target.save(); pluginSaves++;};
        if (key === "restore") return () => {if (pluginSaves > 0) {target.restore(); pluginSaves--;}};
        const value = Reflect.get(target, key, target);
        if (typeof value !== "function") return value;
        if (!methods.has(key)) methods.set(key, value.bind(target));
        return methods.get(key);
      },
      set: (target, key, value) => Reflect.set(target, key, value, target),
    });
    for (const particle of particles) {
      const definition = registry.get(particle.effect);
      if (!definition || failedRenderers.has(particle.effect)) continue;
      const age = time - particle.born;
      const opacity = Math.min(1, age / .12, (particle.life - age) / .65);
      if (!(opacity > 0)) continue;
      context.save();
      try {
        context.globalAlpha *= opacity;
        definition.draw(scopedContext, particle, age, age / particle.life);
      } catch (error) {
        failedRenderers.add(particle.effect);
        console.warn(`Footstep effect '${particle.effect}' was disabled after a drawing error.`, error);
      } finally {
        while (pluginSaves > 0) {context.restore(); pluginSaves--;}
        context.restore();
      }
    }
  }

  const api = Object.freeze({register, list, create, draw});
  root.TownFootsteps = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
