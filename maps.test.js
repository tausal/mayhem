const test = require("node:test");
const assert = require("node:assert/strict");
const { maps, spawn, blocked, mapForRound } = require("./maps");

for (const [index, map] of maps.entries()) {
  test(map.name + " has solid walls and eight routes to the center", () => {
    for (const [x, y, w, h] of map.walls) {
      assert.ok(
        x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1000 && y + h <= 600,
      );
      assert.ok(blocked(index, x + w / 2, y + h / 2, 5));
    }
    // Flood fill from the final safe zone in 5 px steps with ship clearance.
    const queue = [[500, 300]];
    const seen = new Set();
    for (const [x, y] of queue) {
      const key = x + "," + y;
      if (seen.has(key) || blocked(index, x, y, 16)) continue;
      seen.add(key);
      queue.push([x + 5, y], [x - 5, y], [x, y + 5], [x, y - 5]);
    }
    assert.equal(new Set(spawn.map(String)).size, 8);
    for (const point of spawn)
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
