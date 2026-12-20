// Arenas are 1000 by 600 unless a map sets a larger size. Larger arenas
// keep the same 5:3 shape and are drawn scaled down to fit the screen.
const standard = [1000, 600];

// The eight starting points for an arena of a given size: left, right, top,
// bottom, then the four corners.
function spawnPoints([w, h]) {
  return [
    [85, h / 2],
    [w - 85, h / 2],
    [w / 2, 65],
    [w / 2, h - 65],
    [85, 65],
    [w - 85, h - 65],
    [w - 85, 65],
    [85, h - 65],
  ];
}
const spawn = spawnPoints(standard);

// Rectangles are [x, y, width, height] in arena units.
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
  // Large arenas for three pilots. Three ships start bottom-centre,
  // top-left and top-right, so each layout mirrors left to right.
  {
    name: "Bastion",
    tip: "Three fortified starts around an open hub. Hold your base or raid.",
    best: "3–4",
    size: [1300, 780],
    colors: ["#0f1a16", "#1a2e27", "#4fd8a2", "#2a6650", "#b8ffe2"],
    walls: [
      // Corner bunkers: an L of cover facing the middle.
      [200, 160, 150, 30],
      [200, 190, 30, 110],
      [950, 160, 150, 30],
      [1070, 190, 30, 110],
      // Bottom bunker: a low wall with two posts.
      [555, 575, 190, 30],
      [470, 625, 30, 70],
      [800, 625, 30, 70],
      // Hub: three posts in a triangle around the centre.
      [610, 255, 80, 34],
      [470, 430, 40, 80],
      [790, 430, 40, 80],
      // Flank rocks along the outer lanes.
      [330, 420, 60, 60],
      [910, 420, 60, 60],
      [620, 120, 60, 40],
    ],
  },
  {
    name: "Trident",
    tip: "Three walled lanes meet in one hub. Pick your lane, or cross early.",
    best: "3",
    size: [1300, 780],
    colors: ["#0b1720", "#142a3a", "#3aa0d8", "#173d57", "#9ad8ff"],
    walls: [
      // The spine splits the two top starts.
      [635, 150, 30, 180],
      // Long walls shelter the bottom lane from the top two.
      [170, 470, 330, 30],
      [800, 470, 330, 30],
      // Hub posts on either side of the open centre.
      [540, 370, 40, 40],
      [720, 370, 40, 40],
      // Cover inside each lane.
      [300, 250, 60, 60],
      [940, 250, 60, 60],
      [410, 610, 60, 50],
      [830, 610, 60, 50],
    ],
  },
  {
    name: "Badlands",
    tip: "Wide open ground with scattered rocks. Long shots, nowhere to hide.",
    best: "3–5",
    size: [1300, 780],
    colors: ["#1a120c", "#2e2016", "#c8763a", "#5c3419", "#ffb27a"],
    walls: [
      [190, 200, 70, 50],
      [1040, 200, 70, 50],
      [330, 90, 50, 80],
      [920, 90, 50, 80],
      [420, 300, 90, 40],
      [790, 300, 90, 40],
      [610, 200, 80, 50],
      [250, 470, 60, 90],
      [990, 470, 60, 90],
      [480, 560, 70, 50],
      [750, 560, 70, 50],
      [620, 450, 60, 60],
      [120, 600, 60, 40],
      [1120, 600, 60, 40],
    ],
  },
  {
    name: "Void",
    tip: "No walls at all. Pure aim and movement; mines are the only cover.",
    best: "2–8",
    colors: ["#0a0a14", "#181830", "#6f7bf7", "#262a55", "#c3c8ff"],
    walls: [],
  },
  {
    name: "Labyrinth",
    tip: "A braided maze with loops everywhere. Ambush around corners.",
    best: "2–4",
    size: [1300, 780],
    colors: ["#14101c", "#251d33", "#b06cf0", "#3e2760", "#e2c4ff"],
    // Generated on a 10 by 6 grid of 130-unit cells: a random maze on the
    // left half with most dead ends opened, mirrored to the right half.
    // Corridors are 110 units wide.
    walls: [
      [120, 0, 20, 140],
      [120, 250, 20, 280],
      [250, 120, 20, 280],
      [380, 250, 20, 150],
      [510, 380, 20, 280],
      [640, 120, 20, 150],
      [640, 510, 20, 150],
      [770, 380, 20, 280],
      [900, 250, 20, 150],
      [1030, 120, 20, 280],
      [1160, 0, 20, 140],
      [1160, 250, 20, 280],
      [120, 120, 150, 20],
      [380, 120, 540, 20],
      [1030, 120, 150, 20],
      [0, 250, 140, 20],
      [380, 250, 150, 20],
      [770, 250, 150, 20],
      [1160, 250, 140, 20],
      [120, 510, 280, 20],
      [900, 510, 280, 20],
      [120, 640, 410, 20],
      [770, 640, 410, 20],
    ],
  },
];

const size = (index) => maps[index].size ?? standard;
const center = (index) => size(index).map((n) => n / 2);
const spawnsFor = (index) => spawnPoints(size(index));

function blocked(arenaIndex, x, y, r) {
  const [width, height] = size(arenaIndex);
  return (
    x < r ||
    x > width - r ||
    y < r ||
    y > height - r ||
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
function seats(count, round = 1, index = 0) {
  const points = spawnsFor(index);
  const layout = layouts[count] ?? layouts[8];
  return Array.from(
    { length: count },
    (_, i) => points[layout[(i + round - 1) % layout.length]],
  );
}

function mapForRound(selected, rotate, round) {
  return (selected + (rotate ? round - 1 : 0)) % maps.length;
}

module.exports = {
  maps,
  spawn,
  spawnsFor,
  size,
  center,
  seats,
  blocked,
  mapForRound,
};
