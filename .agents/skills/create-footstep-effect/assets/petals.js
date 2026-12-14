// Copy this registration into the effects IIFE in site/footstep-effects.js.
// This example is not loaded by the map until it is registered there.
effects.register("petals", {
  label: "花瓣",
  variants: 3,
  life: [1.4, 2.1],
  spacing: 9,
  minInterval: 0.2,
  draw(context, particle, age, progress) {
    const colors = ["#f19eb0", "#d9b4f2", "#f2cf91"];
    const x = Math.round(particle.x + Math.sin(age * 3 + particle.seed * 6) * 2);
    const y = Math.round(particle.y - 3 - Math.sin(progress * Math.PI) * 3);
    context.fillStyle = colors[particle.variant];
    context.fillRect(x - 3, y - 2, 3, 3);
    context.fillRect(x + 1, y - 2, 3, 3);
    context.fillRect(x - 1, y - 4, 3, 3);
    context.fillRect(x - 1, y + 1, 3, 3);
    context.fillStyle = "#fff1bc";
    context.fillRect(x, y - 1, 1, 2);
  },
});
