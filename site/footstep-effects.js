// Add a registration here to make an effect available to the map and previews.
(function (effects) {
  const mushroomStyles = [
    {cap: "#e8483f", shade: "#982e39", spots: "#fff4da", shape: "round"},
    {cap: "#64bd66", shade: "#367d53", spots: "#fff4da", shape: "round"},
    {cap: "#9e76d5", shade: "#654396", spots: "#f7d8fb", shape: "tall"},
    {cap: "#efa34a", shade: "#af6139", spots: "#fff3c8", shape: "wide"},
    {cap: "#57a8dc", shade: "#376ba4", spots: "#e8f7ff", shape: "tall"},
    {cap: "#e9cf57", shade: "#a58a3a", spots: "#fff7da", shape: "wide"},
    {cap: "#e883ae", shade: "#a94e83", spots: "#fff0ef", shape: "pair"},
    {cap: "#62c3b5", shade: "#347e80", spots: "#e6ffe5", shape: "pair"},
  ];

  effects.register("mushrooms", {
    label: "彩色蘑菇", variants: mushroomStyles.length, life: [1.6, 2.4],
    draw(context, particle, age) {
      const style = mushroomStyles[particle.variant];
      const x = Math.round(particle.x);
      const y = Math.round(particle.y + Math.max(0, 1 - age / .2) * 3);
      const pixel = (color, left, top, width, height) => {
        context.fillStyle = color;
        context.fillRect(x + left, y + top, width, height);
      };
      const alpha = context.globalAlpha;
      context.globalAlpha = alpha * .25;
      pixel("#444e35", -4, 0, 9, 1);
      context.globalAlpha = alpha;
      pixel("#b9996a", -2, -4, 5, 4);
      pixel("#fff0cd", -1, -4, 3, 3);
      if (style.shape === "tall") {
        pixel(style.shade, -3, -9, 7, 5);
        pixel(style.cap, -2, -11, 5, 6);
        pixel(style.cap, -3, -8, 7, 2);
        pixel(style.spots, -1, -10, 2, 2);
        pixel(style.spots, 2, -7, 1, 1);
      } else if (style.shape === "wide") {
        pixel(style.shade, -6, -6, 13, 2);
        pixel(style.cap, -5, -7, 11, 2);
        pixel(style.cap, -3, -8, 7, 2);
        pixel(style.spots, -4, -6, 2, 1);
        pixel(style.spots, 1, -7, 2, 2);
      } else if (style.shape === "pair") {
        pixel(style.shade, -5, -7, 8, 3);
        pixel(style.cap, -4, -9, 6, 4);
        pixel(style.cap, -5, -7, 8, 1);
        pixel(style.spots, -3, -8, 2, 2);
        pixel("#fff0cd", 3, -3, 2, 3);
        pixel(style.shade, 1, -5, 6, 2);
        pixel(style.cap, 2, -6, 4, 2);
        pixel(style.spots, 3, -6, 1, 1);
      } else {
        pixel(style.shade, -5, -7, 11, 3);
        pixel(style.cap, -4, -8, 9, 3);
        pixel(style.cap, -2, -9, 5, 2);
        pixel(style.spots, -3, -7, 2, 2);
        pixel(style.spots, 1, -8, 2, 2);
        pixel(style.spots, 4, -6, 1, 1);
      }
    },
  });

  const starStyles = [
    {color: "#77c5f2", shade: "#356fba", light: "#ecfbff"},
    {color: "#f5cd63", shade: "#b67d35", light: "#fff6ca"},
    {color: "#b8a4ed", shade: "#7760b6", light: "#f6ebff"},
    {color: "#8ed9c0", shade: "#448c79", light: "#e6fff2"},
  ];
  effects.register("stars", {
    label: "闪烁星星", variants: starStyles.length, life: [1.2, 1.8],
    draw(context, particle, age, progress) {
      const style = starStyles[particle.variant];
      const x = Math.round(particle.x), y = Math.round(particle.y - progress * 4);
      const pixel = (color, left, top, width, height) => {
        context.fillStyle = color;
        context.fillRect(x + left, y + top, width, height);
      };
      pixel(style.shade, -1, -10, 3, 11);
      pixel(style.shade, -5, -6, 11, 3);
      pixel(style.color, 0, -9, 1, 9);
      pixel(style.color, -4, -5, 9, 1);
      pixel(style.color, -2, -7, 5, 5);
      pixel(style.light, -1, -7, 2, 2);
      pixel(style.light, -1, -4, 1, 1);
      if (Math.floor(age * 7 + particle.seed * 4) % 2 === 0) {
        pixel(style.light, 5, -10, 1, 3);
        pixel(style.light, 4, -9, 3, 1);
      }
    },
  });
})(typeof module !== "undefined" && module.exports ? require("./member-effects.js") : globalThis.TownFootsteps);
