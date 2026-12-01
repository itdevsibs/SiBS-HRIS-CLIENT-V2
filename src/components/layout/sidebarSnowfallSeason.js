const manilaMonth = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  month: "numeric",
});

export function isSidebarSnowfallSeason(now = new Date()) {
  return manilaMonth.format(now) === "12";
}

// Stable pseudo-random positions keep the animation intact across re-renders.
export function createSidebarSnowflakes(
  count = 24,
  {
    minSize = 10,
    maxSize = 22,
    minOpacity = 0.24,
    maxOpacity = 0.48,
  } = {},
) {
  let seed = 20261201;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: count }, (_, index) => {
    const duration = 9 + next() * 10;
    return {
      id: index,
      left: `${((index + 0.15 + next() * 0.7) / count * 100).toFixed(2)}%`,
      size: `${(minSize + next() * Math.max(0.1, maxSize - minSize)).toFixed(1)}px`,
      duration: `${duration.toFixed(2)}s`,
      delay: `${(-next() * duration).toFixed(2)}s`,
      opacity: (minOpacity + next() * Math.max(0.01, maxOpacity - minOpacity)).toFixed(2),
      drift: `${(8 + next() * 13).toFixed(1)}px`,
      sway: `${(2.4 + next() * 3).toFixed(2)}s`,
    };
  });
}
