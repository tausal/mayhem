const { test } = require("node:test");
const assert = require("node:assert/strict");
const Combat = require("./combat");
const { dropLoot, collectLoot } = require("./loot");
const { scatter, distribute } = require("./round");
const { maps, spawn } = require("./maps");
const { upgrades } = require("./arsenal");

function pilot(id, x, y) {
  return { id, x, y, hp: 100, max: 100, mods: Array(upgrades.length).fill(0) };
}
test("each map keeps loot clear of mines, cover, and other items", () => {
  maps.forEach((_, i) => {
    const arena = new Combat(i, {});
    arena.mines = scatter(i);
    for (let n = 0; n < 4; n++) dropLoot(arena, []);
    assert.equal(arena.loot.length, 3);
    assert.equal(new Set(arena.loot.map((l) => l.mod)).size, 3);
    for (const item of arena.loot) {
      assert.ok(!arena.solid(item.x, item.y, 26));
      assert.ok(
        arena.mines.every((m) => Math.hypot(m.x - item.x, m.y - item.y) >= 85),
      );
    }
  });
});
test("only a living eligible pilot can collect each drop and it expires between rounds", () => {
  const arena = new Combat(0, {});
  const a = pilot(1, 100, 300),
    b = pilot(2, 101, 300);
  a.mods[14] = 1;
  b.hp = 0;
  arena.loot = [{ x: 100, y: 300, mod: 14 }];
  collectLoot(arena, [a, b]);
  assert.equal(arena.loot.length, 1);
  b.hp = 100;
  collectLoot(arena, [a, b]);
  assert.equal(arena.loot.length, 0);
  assert.equal(b.shield, true);
  assert.equal(b.pickup.mod, 14);
  distribute([a, b], false);
  arena.reset(b);
  assert.equal(b.mods[14], 0);
  assert.equal(b.shield, false);
  assert.equal(b.pickup, null);
});
test("repair kit grants immediate health capped at max", () => {
  const arena = new Combat(0, {});
  const p = pilot(1, 300, 300);
  p.hp = 91;
  arena.loot = [{ x: 300, y: 300, mod: 12 }];
  collectLoot(arena, [p]);
  assert.equal(p.hp, 100);
});

test("seekers navigate every spawn pair without wall impact before timeout", () => {
  maps.forEach((map, i) => {
    const arena = new Combat(i, {});
    for (const [x, y] of spawn)
      for (const [u, v] of spawn) {
        if (x === u && y === v) continue;
        const p = pilot(1, x, y),
          q = pilot(2, u, v),
          shots = [];
        arena.launch(p, Math.atan2(v - y, u - x), "seeker", shots);
        const s = shots[0];
        while (arena.advance(s, [p, q])) {}
        assert.ok(q.hp < 100 || s.life === 0, map.name + " " + [x, y, u, v]);
      }
  });
});
test("seekers steer around newly built blocks and use the 52 damage peak", () => {
  const arena = new Combat(0, {});
  const p = pilot(1, 85, 300),
    q = pilot(2, 600, 300),
    shots = [];
  arena.launch(p, 0, "seeker", shots);
  const s = shots[0];
  arena.advance(s, [p, q]);
  arena.blocks.push({ x: 350, y: 276 });
  let bend = 0;
  while (arena.advance(s, [p, q])) bend = Math.max(bend, Math.abs(s.y - 300));
  assert.ok(bend >= 31);
  assert.ok(q.hp < 100);
  q.hp = 100;
  arena.impact({ ...s, x: q.x, y: q.y }, [p, q]);
  assert.equal(q.hp, 48);
});
