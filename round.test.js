const test = require("node:test");
const assert = require("node:assert/strict");
const { zoneRadius, roundTicks, scatter, distribute } = require("./round");
const { maps, blocked, spawn } = require("./maps");
const { upgrades, placement } = require("./arsenal");
const Combat = require("./combat");

test("red zone starts at 45 seconds and closes over the final 15", () => {
  assert.equal(roundTicks, 3600);
  assert.equal(zoneRadius(901), 0);
  assert.ok(zoneRadius(900) > 0);
  assert.equal(zoneRadius(450), zoneRadius(900) / 2);
  assert.equal(zoneRadius(0), 1);
});

test("both modes respect owned upgrades, clear temporary bonuses and handle bots", () => {
  const players = [false, true].map((bot) => ({
    bot,
    mods: Array(upgrades.length).fill(0),
  }));
  const p = players[0];
  p.mods[0] = 1;
  p.mods[12] = 1;
  distribute(players, false);
  assert.equal(p.options.length, 5);
  assert.ok(!p.options.includes(0));
  assert.equal(p.mods[12], 0);
  assert.equal(players[1].options, null);
  distribute(players, true);
  for (const q of players) {
    assert.equal(q.options, null);
    assert.equal(q.mods[q.reward], 1);
    assert.equal(
      q.mods.reduce((a, b) => a + b),
      2,
    );
  }
  assert.notEqual(p.reward, 0);
});

test("mine spawns are clear of walls, starting positions and each other", () => {
  maps.forEach((map, index) => {
    for (let n = 0; n < 20; n++) {
      const mines = scatter(index);
      assert.equal(mines.length, 5);
      for (const m of mines) {
        assert.equal(m.fuse, 0);
        assert.equal(blocked(index, m.x, m.y, 30), false);
        assert.ok(spawn.every(([x, y]) => Math.hypot(m.x - x, m.y - y) >= 140));
        assert.ok(
          mines.every(
            (q) => m === q || Math.hypot(m.x - q.x, m.y - q.y) >= 135,
          ),
        );
      }
    }
  });
});

test("mines ignore contact, warn for half a second and credit the shooter once", () => {
  const kos = [],
    c = new Combat(0, { knockout: (id) => kos.push(id) });
  const p = { id: 1, x: 500, y: 300, hp: 100, mods: [] },
    q = { id: 2, x: 520, y: 300, hp: 20 };
  const mine = { x: 500, y: 300, fuse: 0 };
  c.mines = [mine];
  c.tickMines([p, q]);
  assert.equal(mine.fuse, 0);
  assert.equal(
    c.advance({ id: 1, x: 481, y: 300, r: 5, vx: 9, vy: 0, life: 10 }, [p, q]),
    false,
  );
  for (let i = 0; i < 29; i++) c.tickMines([p, q]);
  assert.equal(p.hp, 100);
  c.arm(mine, 2);
  c.tickMines([p, q]);
  assert.equal(c.mines.length, 0);
  assert.equal(p.hp, 35);
  assert.deepEqual(kos, [1]);
});

test("a laser arms only mines on the forward ray and only on the second click", () => {
  const c = new Combat(0, {}),
    p = { x: 150, y: 300, id: 1, hp: 100, slot: 2, mods: [] };
  p.mods[8] = 1;
  c.mines = [100, 300, 500].map((x) => ({ x, y: 300, fuse: 0 }));
  const click = () => c.action(p, { type: "click", a: 0 }, [p], []);
  click();
  assert.ok(c.mines.every((m) => !m.fuse));
  click();
  assert.deepEqual(
    c.mines.map((m) => m.fuse),
    [0, 30, 30],
  );
});

test("a barricade cannot conceal a mine", () => {
  const wall = [[100, 100, 100, 100]];
  assert.ok(placement(224, 150, wall, [], []));
  assert.equal(
    placement(224, 150, wall, [], [], [{ x: 230, y: 150 }]),
    undefined,
  );
});
