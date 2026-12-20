const spawn = [
  [85, 300],
  [915, 300],
  [500, 65],
  [500, 535],
  [85, 65],
  [915, 535],
  [915, 65],
  [85, 535],
];

// Rectangles are [x, y, width, height] in the 1000 by 600 arena.
const maps = [
  {
    name: "Overdrive",
    tip: "Classic cover with a clear shot down the middle.",
    colors: ["#100f26", "#231e40", "#6352ac", "#312958", "#a28cea"],
    walls: [
      [215, 115, 60, 125],
      [215, 360, 60, 125],
      [725, 115, 60, 125],
      [725, 360, 60, 125],
      [425, 180, 150, 38],
      [425, 382, 150, 38],
    ],
  },
  {
    name: "Slipstream",
    tip: "Three long firing lanes. Switch lanes through the gaps.",
    colors: ["#071a24", "#0f303f", "#168aaa", "#10495b", "#46e3ff"],
    walls: [
      [130, 170, 205, 44],
      [426, 170, 148, 44],
      [665, 170, 205, 44],
      [130, 386, 205, 44],
      [426, 386, 148, 44],
      [665, 386, 205, 44],
      [224, 270, 44, 60],
      [732, 270, 44, 60],
    ],
  },
  {
    name: "Pinball",
    tip: "Weave between pillars or bank shots with Ricochet.",
    colors: ["#241024", "#411b36", "#ba386b", "#652246", "#ff85aa"],
    walls: [
      [190, 110, 70, 70],
      [190, 420, 70, 70],
      [740, 110, 70, 70],
      [740, 420, 70, 70],
      [310, 265, 70, 70],
      [620, 265, 70, 70],
      [465, 140, 70, 70],
      [465, 390, 70, 70],
    ],
  },
  {
    name: "Citadel",
    tip: "Hold the central courtyard or flank along the perimeter.",
    colors: ["#1d1513", "#382821", "#b77231", "#654123", "#ffca67"],
    walls: [
      [280, 125, 160, 42],
      [280, 167, 42, 80],
      [560, 125, 160, 42],
      [678, 167, 42, 80],
      [280, 433, 160, 42],
      [280, 353, 42, 80],
      [560, 433, 160, 42],
      [678, 353, 42, 80],
      [140, 250, 44, 100],
      [816, 250, 44, 100],
    ],
  },
];

function blocked(arenaIndex, x, y, r) {
  return (
    x < r ||
    x > 1000 - r ||
    y < r ||
    y > 600 - r ||
    maps[arenaIndex].walls.some(
      ([u, v, w, h]) =>
        x > u - r && x < u + w + r && y > v - r && y < v + h + r,
    )
  );
}

function mapForRound(selected, rotate, round) {
  return (selected + (rotate ? round - 1 : 0)) % maps.length;
}

module.exports = { maps, spawn, blocked, mapForRound };
