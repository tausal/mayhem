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
    best: "2–4",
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
    best: "2–4",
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
    best: "2–8",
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
    best: "2–6",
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
  {
    name: "Crossroads",
    tip: "Four quarters split by a cross. Every corner is a fair start.",
    best: "3–6",
    colors: ["#0c1912", "#163021", "#2f9a5a", "#1b4a2f", "#6dffa6"],
    walls: [
      // Cross arms with an open junction in the middle.
      [290, 282, 150, 36],
      [560, 282, 150, 36],
      [482, 130, 36, 110],
      [482, 360, 36, 110],
      // One pillar per quarter to break long diagonals.
      [205, 150, 56, 56],
      [739, 150, 56, 56],
      [205, 394, 56, 56],
      [739, 394, 56, 56],
    ],
  },
  {
    name: "Hive",
    tip: "Dense staggered cover for crowded brawls. Shots rarely fly far.",
    best: "4–8",
    colors: ["#0f1420", "#1c2538", "#4d7bd1", "#233a66", "#8fb8ff"],
    walls: [
      [190, 140, 44, 44],
      [350, 140, 44, 44],
      [606, 140, 44, 44],
      [766, 140, 44, 44],
      [270, 278, 44, 44],
      [400, 278, 44, 44],
      [556, 278, 44, 44],
      [686, 278, 44, 44],
      [190, 416, 44, 44],
      [350, 416, 44, 44],
      [606, 416, 44, 44],
      [766, 416, 44, 44],
    ],
  },
  {
    name: "Halo",
    tip: "A broken ring guards the center. Hold it before the zone closes.",
    best: "3–6",
    colors: ["#131418", "#262935", "#b9c2d6", "#555d72", "#f4f7ff"],
    walls: [
      // Eight segments with ship-wide gaps between them.
      [430, 120, 140, 30],
      [430, 450, 140, 30],
      [285, 265, 30, 70],
      [685, 265, 30, 70],
      [330, 170, 50, 50],
      [620, 170, 50, 50],
      [330, 380, 50, 50],
      [620, 380, 50, 50],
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

// Spawn indices for each player count, chosen so ships start as far apart as
// possible. Duels keep the classic left versus right line.
const layouts = {
  1: [0],
  2: [0, 1],
  3: [3, 4, 6],
  4: [4, 6, 5, 7],
  5: [2, 4, 6, 5, 7],
  6: [2, 3, 4, 6, 5, 7],
  7: [0, 1, 2, 4, 6, 5, 7],
  8: [0, 1, 2, 3, 4, 5, 6, 7],
};
// Rotate seats every round so nobody keeps the lonely or crowded corner.
function seats(count, round = 1) {
  const layout = layouts[count] ?? layouts[8];
  return Array.from(
    { length: count },
    (_, i) => spawn[layout[(i + round - 1) % layout.length]],
  );
}

function mapForRound(selected, rotate, round) {
  return (selected + (rotate ? round - 1 : 0)) % maps.length;
}

module.exports = { maps, spawn, seats, blocked, mapForRound };
