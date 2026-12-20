const test = require("node:test");
const assert = require("node:assert/strict");
const Combat = require("./combat");
const Standings = require("./standings");
const { Room, choices, randomArena } = require("./room");
const { distribute, scatter, underdogGap } = require("./round");
const { upgrades } = require("./arsenal");
const { maps } = require("./maps");

const board = { knockout() {} };
function pilot(id, x, y) {
  return { id, x, y, hp: 100, max: 100, mods: Array(upgrades.length).fill(0) };
}
function room() {
  let serial = 100;
  const r = new Room(1, "Test", new Standings(), () => ++serial);
  r.add(1, "Ana", 0);
  r.add(2, "Ben", 1);
  return r;
}

test("hits, blocks and knockouts become events with their cause", () => {
  const arena = new Combat(0, board);
  const a = pilot(1, 100, 300),
    b = pilot(2, 140, 300),
    players = [a, b];
  arena.hit(b, 1, 30, players);
  assert.deepEqual(arena.events.at(-1), {
    kind: "hit",
    id: 2,
    by: 1,
    damage: 30,
    x: 140,
    y: 300,
  });
  b.shield = true;
  arena.hit(b, 1, 30, players);
  assert.equal(arena.events.at(-1).kind, "block");
  assert.equal(b.hp, 70);
  arena.hit(b, 1, 80, players, "laser");
  assert.deepEqual(arena.events.at(-1), {
    kind: "ko",
    id: 2,
    by: 1,
    cause: "laser",
  });
  // Explosions report their size for screen shake.
  arena.impact({ kind: "seeker", id: 1, x: 500, y: 300 }, players);
  assert.equal(arena.events.at(-1).kind, "boom");
  assert.equal(arena.events.at(-1).radius, 94);
});

test("snapshots hand out each event once and zone knockouts are reported", () => {
  const r = room();
  r.startMatch();
  for (let i = 0; i < 160; i++) r.tick();
  r.combat.events.push({ kind: "boom", x: 1, y: 1, radius: 5 });
  assert.equal(r.snapshot().events.length, 1);
  assert.equal(r.snapshot().events.length, 0);
  const ana = r.players[0];
  ana.hp = 0.5;
  r.ring = 1;
  r.ticks = 10; // keep the zone closed around the centre
  r.tick();
  const ko = r.snapshot().events.find((e) => e.kind === "ko");
  assert.deepEqual(ko, { kind: "ko", id: 1, by: null, cause: "zone" });
});

test("only the host can change match settings, within the allowed choices", () => {
  const r = room();
  r.handle(2, { type: "settings", wins: 5 });
  assert.equal(r.wins, 3);
  r.handle(1, { type: "settings", wins: 5, seconds: 45, mines: 8 });
  assert.deepEqual([r.wins, r.seconds, r.mineCount], [5, 45, 8]);
  r.handle(1, { type: "settings", wins: 99, seconds: "60", mines: -1 });
  assert.deepEqual([r.wins, r.seconds, r.mineCount], [5, 45, 8]);
  for (const key of Object.keys(choices))
    assert.ok(choices[key].length >= 3, key);
});

test("round length, mine count and wins needed take effect", () => {
  const r = room();
  r.handle(1, { type: "settings", wins: 2, seconds: 45, mines: 0 });
  r.startMatch();
  assert.equal(r.combat.mines.length, 0);
  for (let i = 0; i < 150; i++) r.tick();
  assert.equal(r.phase, "fight");
  assert.equal(r.ticks, 45 * 60);
  const ana = r.players[0];
  ana.score = 1;
  r.players[1].hp = 0;
  r.tick();
  assert.equal(ana.score, 2);
  for (let i = 0; i < 135; i++) r.tick();
  assert.equal(r.phase, "end", "first to 2 ends the match");
});

test("every arena fits the largest mine setting without breaking spacing", () => {
  maps.forEach((map, index) => {
    const mines = scatter(index, 8);
    assert.ok(mines.length >= 5, map.name + " placed " + mines.length);
    assert.equal(scatter(index, 0).length, 0);
  });
});

test("pilots two rounds behind get a round bonus that never blocks a pick", () => {
  for (let n = 0; n < 50; n++) {
    const players = [0, 1, 2].map((i) => ({
      ...pilot(i + 1, 0, 0),
      score: [2, 1, 0][i],
    }));
    distribute(players, false);
    const [leader, close, trailing] = players;
    assert.equal(leader.underdog, null);
    assert.equal(close.underdog, null, "one round behind is not enough");
    assert.ok(trailing.underdog >= 12, "two behind earns a bonus");
    assert.equal(trailing.mods[trailing.underdog], 1);
    assert.ok(!trailing.options.includes(trailing.underdog));
  }
  assert.equal(underdogGap, 2);
});

test("a random arena is drawn per match, or every round with rotation", () => {
  const r = room();
  r.handle(1, { type: "map", index: randomArena });
  assert.equal(r.selected, randomArena);
  assert.equal(r.summary().map, "Random arena");
  r.startMatch();
  const first = r.arenaIndex;
  assert.ok(maps[first]);
  r.begin();
  assert.equal(r.arenaIndex, first, "fixed for the match without rotation");

  r.rotate = true;
  for (let n = 0; n < 20; n++) {
    const before = r.arenaIndex;
    r.begin();
    assert.ok(maps[r.arenaIndex]);
    assert.notEqual(r.arenaIndex, before, "rotation never repeats a map");
  }
  r.phase = "lobby";
  r.handle(1, { type: "map", index: 99 });
  assert.equal(r.selected, randomArena, "unknown maps are ignored");
});
