const test = require("node:test");
const assert = require("node:assert/strict");
const {
  maps,
  spawn,
  spawnsFor,
  size,
  center,
  seats,
  blocked,
  mapForRound,
} = require("./maps");

for (const [index, map] of maps.entries()) {
  test(map.name + " has solid walls and eight routes to the center", () => {
    const [width, height] = size(index);
    assert.equal(width * 3, height * 5, "arenas keep the 5:3 screen shape");
    for (const [x, y, w, h] of map.walls) {
      assert.ok(
        x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height,
      );
      assert.ok(blocked(index, x + w / 2, y + h / 2, 5));
    }
    // Flood fill from the final safe zone in 5 px steps with ship clearance.
    const queue = [center(index)];
    const seen = new Set();
    for (const [x, y] of queue) {
      const key = x + "," + y;
      if (seen.has(key) || blocked(index, x, y, 16)) continue;
      seen.add(key);
      queue.push([x + 5, y], [x - 5, y], [x, y + 5], [x, y - 5]);
    }
    const points = spawnsFor(index);
    assert.equal(new Set(points.map(String)).size, 8);
    for (const point of points)
      assert.ok(seen.has(String(point)), "unreachable spawn " + point);
  });

  test(map.name + " can stay fixed or start a full rotation", () => {
    const order = maps.map((_, i) => mapForRound(index, true, i + 1));
    assert.equal(order[0], index);
    assert.equal(new Set(order).size, maps.length);
    assert.equal(mapForRound(index, true, maps.length + 1), index);
    assert.equal(mapForRound(index, false, 3), index);
  });
}

const closest = (points) => {
  let min = Infinity;
  for (const a of points)
    for (const b of points)
      if (a !== b) min = Math.min(min, Math.hypot(a[0] - b[0], a[1] - b[1]));
  return min;
};

test("every player count gets distinct, well spread starting seats", () => {
  for (let n = 1; n <= 8; n++) {
    const starts = seats(n, 1);
    assert.equal(starts.length, n);
    assert.equal(new Set(starts.map(String)).size, n);
    for (const point of starts)
      assert.ok(spawn.some((p) => String(p) === String(point)));
    // Never worse than handing out the first n spawn points.
    if (n > 1) assert.ok(closest(starts) >= closest(spawn.slice(0, n)));
  }
  assert.deepEqual(seats(2, 1), [spawn[0], spawn[1]]);
  assert.ok(closest(seats(3, 1)) > 600, "three ships start far apart");
  assert.ok(closest(seats(5, 1)) > 400);
  assert.ok(closest(seats(6, 1)) > 400);
});

test("players rotate through every seat over consecutive rounds", () => {
  for (const n of [2, 3, 4, 5]) {
    const visited = Array.from({ length: n }, () => new Set());
    for (let round = 1; round <= n; round++)
      seats(n, round).forEach((point, i) => visited[i].add(String(point)));
    for (const seen of visited) assert.equal(seen.size, n);
  }
});

test("every arena advertises a tip and a player-count range", () => {
  assert.ok(maps.length >= 7);
  assert.equal(new Set(maps.map((m) => m.name)).size, maps.length);
  for (const map of maps) {
    assert.ok(map.tip.length > 10, map.name);
    assert.match(map.best, /^\d(–\d)?$/, map.name);
    assert.equal(map.colors.length, 5, map.name);
  }
});

test("large arenas give three pilots a wide, fair triangle", () => {
  const large = maps
    .map((map, index) => ({ map, index }))
    .filter(({ map }) => map.size);
  assert.ok(large.length >= 3);
  for (const { map, index } of large) {
    const [w, h] = size(index);
    assert.ok(w > 1000 && h > 600, map.name);
    const [bottom, left, right] = seats(3, 1, index);
    assert.deepEqual(bottom, [w / 2, h - 65]);
    // Both top corners are equally far from the bottom start.
    const reach = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    assert.equal(reach(bottom, left), reach(bottom, right));
    assert.ok(closest([bottom, left, right]) > 800, map.name);
    // Walls mirror left to right so the two top corners are equal.
    const mirrored = (x, y, ww, hh) => [w - x - ww, y, ww, hh].join();
    const set = new Set(map.walls.map((r) => r.join()));
    for (const r of map.walls) assert.ok(set.has(mirrored(...r)), map.name + " " + r);
  }
});
