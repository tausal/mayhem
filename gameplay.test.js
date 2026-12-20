const test = require("node:test");
const assert = require("node:assert/strict");
const Combat = require("./combat");
const Standings = require("./standings");
const { Room, choices, randomArena } = require("./room");
const { distribute, scatter, underdogGap } = require("./round");
const { upgrades, M, permanent } = require("./arsenal");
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
    assert.ok(trailing.underdog >= permanent, "two behind earns a bonus");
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

// Shooting down seekers
function bolt(id, x, y, vx, vy = 0) {
  return { id, x, y, vx, vy, r: 5, b: 0, life: 150, d: 22 };
}
function seekerAt(arena, owner, x, y, a = 0) {
  const shots = [];
  arena.launch(owner, a, "seeker", shots);
  Object.assign(shots[0], { x, y });
  return shots[0];
}

test("another pilot's bolt shoots down a seeker and is spent", () => {
  const arena = new Combat(0, board);
  const a = pilot(1, 100, 100),
    b = pilot(2, 900, 500);
  const s = seekerAt(arena, a, 500, 300);
  const shot = bolt(2, 510, 302, -9);
  const left = arena.intercept([s, shot], [a, b]);
  assert.deepEqual(left, []);
  assert.deepEqual(arena.events.at(-1), {
    kind: "downed",
    id: 1,
    by: 2,
    x: 500,
    y: 300,
  });
  assert.equal(arena.effects.at(-1).kind, "pop");
  assert.equal(b.hp, 100, "a downed seeker does no damage");
});

test("a pilot's own shots pass through their own seeker", () => {
  const arena = new Combat(0, board);
  const a = pilot(1, 100, 100);
  const s = seekerAt(arena, a, 500, 300);
  const left = arena.intercept([s, bolt(1, 500, 300, 9)], [a]);
  assert.equal(left.length, 2);
  assert.equal(arena.events.length, 0);
});

test("fast head-on bolts can't skip past a seeker between ticks", () => {
  const arena = new Combat(0, board);
  const a = pilot(1, 100, 100);
  // Seeker flying right at 5, bolt flying left at 12; after this step they
  // have already swapped sides by 30 units, far beyond the hit reach.
  const s = seekerAt(arena, a, 500, 300);
  const shot = bolt(2, 485, 300, -12);
  assert.equal(arena.intercept([s, shot], [a]).length, 0);
  // A bolt that never came close is left alone.
  const far = bolt(2, 485, 340, -12);
  const again = seekerAt(arena, a, 500, 300);
  assert.equal(arena.intercept([again, far], [a]).length, 2);
});

test("cannon shells burst on seekers and rival seekers destroy each other", () => {
  const arena = new Combat(0, board);
  const a = pilot(1, 100, 100),
    b = pilot(2, 520, 300);
  const s = seekerAt(arena, a, 500, 300);
  const shells = [];
  arena.launch(b, Math.PI, "shell", shells);
  Object.assign(shells[0], { x: 505, y: 300 });
  assert.equal(arena.intercept([s, shells[0]], [a, b]).length, 0);
  assert.ok(arena.events.some((e) => e.kind === "boom"), "the shell explodes");

  const mine = seekerAt(arena, a, 300, 300, 0);
  const theirs = seekerAt(arena, b, 310, 300, Math.PI);
  assert.equal(arena.intercept([mine, theirs], [a, b]).length, 0);
  const downed = arena.events.filter((e) => e.kind === "downed");
  assert.deepEqual(downed.slice(-2).map((e) => e.id).sort(), [1, 2]);
});

test("a laser burns through enemy seekers on its line but not its own", () => {
  const arena = new Combat(0, board);
  const a = pilot(1, 100, 300),
    b = pilot(2, 900, 100);
  a.mods[M.laser] = 1;
  a.slot = 2;
  const theirs = seekerAt(arena, b, 400, 305);
  const own = seekerAt(arena, a, 600, 300);
  const offLine = seekerAt(arena, b, 400, 380);
  const shots = [theirs, own, offLine];
  arena.action(a, { type: "click", a: 0 }, [a, b], shots);
  arena.action(a, { type: "click", a: 0 }, [a, b], shots);
  assert.ok(theirs.gone);
  assert.ok(!own.gone);
  assert.ok(!offLine.gone);
  // A downed seeker is dropped on the next step without exploding.
  assert.equal(arena.advance(theirs, [a, b]), false);
  assert.ok(!arena.events.some((e) => e.kind === "boom"));
});

test("seekers are shot down during a real match tick", () => {
  let serial = 100;
  const r = new Room(1, "Test", new Standings(), () => ++serial);
  r.add(1, "Ana", 0);
  r.add(2, "Ben", 1);
  // No mines or crates, so nothing random sits between the two shots.
  r.handle(1, { type: "settings", mines: 0 });
  r.handle(1, { type: "map", index: 0 });
  r.startMatch();
  r.combat.loot = [];
  for (let i = 0; i < 150; i++) r.tick();
  const [ana, ben] = r.players;
  Object.assign(ana, { x: 300, y: 300 });
  Object.assign(ben, { x: 700, y: 300 });
  ana.mods[M.seeker] = 1;
  r.handle(1, { type: "missile", a: 0 });
  assert.equal(r.shots.length, 1);
  r.shots.push(bolt(2, 340, 300, -9));
  // They close 14 units per tick and meet within a few ticks.
  for (let i = 0; i < 4 && r.shots.length; i++) r.tick();
  assert.equal(r.shots.length, 0);
  assert.equal(ben.hp, ben.max, "nothing exploded");
  assert.ok(r.snapshot().events.some((e) => e.kind === "downed" && e.by === 2));
});

// Blaster heat, ricochet falloff and the new round bonuses
const { heat } = require("./room");
const { roundBonuses } = require("./arsenal");
const collectLoot = require("./loot").collectLoot;

function fighting() {
  let serial = 100;
  const r = new Room(1, "Test", new Standings(), () => ++serial);
  r.add(1, "Ana", 0);
  r.add(2, "Ben", 1);
  r.handle(1, { type: "settings", mines: 0 });
  r.startMatch();
  for (let i = 0; i < 150; i++) r.tick();
  const [ana, ben] = r.players;
  // Park Ben out of the line of fire so the round keeps going.
  Object.assign(ana, { x: 150, y: 300 });
  Object.assign(ben, { x: 850, y: 80 });
  r.combat.loot = [];
  return { r, ana, ben };
}
// Holds the trigger and returns how many volleys fired before overheating.
function holdTrigger(r, p, ticks) {
  p.input = { x: 0, y: 0, a: Math.PI, fire: true, expires: Infinity };
  let volleys = 0,
    lockedAt = null;
  for (let t = 0; t < ticks; t++) {
    const before = p.cd;
    r.tick();
    if (p.cd > before) volleys++;
    if (p.overheated && lockedAt === null) lockedAt = t;
  }
  return { volleys, lockedAt };
}

test("holding the trigger overheats the blaster for a moment", () => {
  const { r, ana } = fighting();
  const { volleys, lockedAt } = holdTrigger(r, ana, 600);
  assert.ok(lockedAt !== null, "continuous fire overheats");
  assert.ok(lockedAt > 120 && lockedAt < 200, "after about 2-3 seconds: " + lockedAt);
  const first = holdTrigger(r, ana, 0);
  // While locked, holding the trigger fires nothing.
  ana.overheated = true;
  ana.heat = heat.limit;
  const locked = holdTrigger(r, ana, 60);
  assert.equal(locked.volleys, 0);
  // It cools back to the resume point in about a second and a quarter.
  let wait = 0;
  ana.input = {};
  while (ana.overheated && wait < 300) r.tick(), wait++;
  assert.ok(wait > 0 && wait < 60, "unlocks after cooling: " + wait);
  assert.ok(volleys >= 8, "a full burst is still about ten volleys: " + volleys);
  assert.equal(first.volleys, 0);
  const events = r.snapshot().events.filter((e) => e.kind === "overheat");
  assert.ok(events.length >= 1);
});

test("short bursts never overheat and Coolant halves the heat", () => {
  const { r, ana } = fighting();
  // Fire for half a second, rest for a second, repeat.
  for (let burst = 0; burst < 6; burst++) {
    holdTrigger(r, ana, 30);
    ana.input = {};
    for (let i = 0; i < 60; i++) r.tick();
  }
  assert.ok(!ana.overheated);
  ana.heat = 0;
  ana.mods[M.coolant] = 1;
  ana.cd = 0;
  holdTrigger(r, ana, 1);
  // Cooling runs before the shot within a tick, so one shot from cold is
  // exactly half the usual heat.
  assert.equal(ana.heat, heat.shot / 2);
});

test("a ricochet bolt hits softer and fades soon after it bounces", () => {
  const arena = new Combat(0, board);
  const shot = { id: 1, x: 205, y: 150, vx: 9, vy: 0, r: 5, b: 1, life: 150, d: 22 };
  // Overdrive has a wall starting at x = 215 on this line.
  arena.advance(shot, []);
  assert.ok(shot.bounced);
  assert.equal(shot.vx, -9);
  assert.equal(shot.d, 11);
  assert.ok(shot.life <= 40);
  let alive = 0;
  while (arena.advance(shot, [])) alive++;
  assert.ok(alive < 40, "gone within two thirds of a second");
});

test("new round bonuses: Afterburner, Quick charge and Plating", () => {
  const { r, ana, ben } = fighting();
  assert.ok(roundBonuses.includes(M.afterburner));
  assert.ok(roundBonuses.includes(M.plating));
  // Afterburner: same input, 25% more top speed.
  ana.input = { x: 1, y: 0, a: 0, expires: Infinity };
  for (let i = 0; i < 30; i++) r.tick();
  const normal = ana.vx;
  ana.mods[M.afterburner] = 1;
  for (let i = 0; i < 30; i++) r.tick();
  assert.ok(Math.abs(ana.vx / normal - 1.25) < 0.01);
  // Quick charge: abilities recharge 40% faster.
  ana.missile = ben.missile = 140;
  ana.mods[M.quickCharge] = 1;
  for (let i = 0; i < 50; i++) r.tick();
  assert.ok(Math.abs(ana.missile - 70) < 1e-6);
  assert.equal(ben.missile, 90);
  // Plating from a crate raises hull above the normal maximum.
  r.combat.loot = [{ x: ben.x, y: ben.y, mod: M.plating }];
  collectLoot(r.combat, r.players);
  assert.equal(ben.max, 125);
  assert.equal(ben.hp, Math.min(100, ben.hp - 25) + 25);
});

test("large arenas scale the red zone and starting spots to their size", () => {
  const { zoneRadius } = require("./round");
  const index = maps.findIndex((m) => m.size);
  const [w, h] = maps[index].size;
  assert.equal(zoneRadius(15 * 60, index), Math.hypot(w / 2, h / 2));
  assert.ok(zoneRadius(15 * 60, index) > zoneRadius(15 * 60, 0));
  let serial = 100;
  const r = new Room(1, "Big", new Standings(), () => ++serial);
  r.add(1, "Ana", 0);
  r.add(2, "Ben", 1);
  r.add(3, "Cy", 2);
  r.handle(1, { type: "map", index });
  r.startMatch();
  assert.equal(r.arenaIndex, index);
  const spots = r.players.map((p) => [p.x, p.y]);
  assert.deepEqual(spots[0], [w / 2, h - 65]);
  assert.ok(spots.every(([x, y]) => x > 0 && x < w && y > 0 && y < h));
  // Ships start facing the middle of this arena.
  const [x, y] = spots[1];
  const a = r.players[1].a;
  assert.ok(Math.abs(a - Math.atan2(h / 2 - y, w / 2 - x)) < 1e-9);
});

// Cannon shrapnel
function cannonFight() {
  const arena = new Combat(0, board);
  const a = pilot(1, 100, 500),
    b = pilot(2, 560, 300),
    players = [a, b];
  a.mods[M.cannon] = 1;
  a.slot = 3;
  const shots = [];
  arena.action(a, { type: "click", a: 0 }, players, shots);
  Object.assign(shots[0], { x: 500, y: 300 });
  return { arena, a, b, players, shots };
}

test("detonating a shell throws shrapnel that spares the shooter", () => {
  const { arena, a, b, players, shots } = cannonFight();
  a.x = 505;
  a.y = 300; // right on top of their own shell
  arena.action(a, { type: "detonate" }, players, shots);
  assert.ok(shots[0].gone);
  const frags = arena.takePending();
  assert.equal(frags.length, 10);
  assert.ok(frags.every((f) => f.frag && f.id === 1 && !f.kind));
  assert.equal(a.hp, 100, "neither blast nor shrapnel hurts the shooter");
  // Let the fragments fly; the one heading right finds Ben 60 units away.
  const blastHp = b.hp;
  let field = frags;
  for (let i = 0; i < 30; i++) field = field.filter((s) => arena.advance(s, players));
  assert.ok(b.hp < blastHp, "shrapnel adds damage on top of the blast");
  const ko = arena.events.filter((e) => e.kind === "hit" && e.id === 2);
  assert.ok(ko.some((e) => e.damage === 9), "fragments deal 9 each");
});

test("shells burst into shrapnel on timeout but not on contact", () => {
  const timed = cannonFight();
  timed.shots[0].life = 1;
  timed.arena.advance(timed.shots[0], timed.players);
  assert.equal(timed.arena.takePending().length, 10);

  const hit = cannonFight();
  Object.assign(hit.shots[0], { x: 545, y: 300 });
  hit.arena.advance(hit.shots[0], hit.players);
  assert.ok(hit.arena.events.some((e) => e.kind === "boom"));
  assert.equal(hit.arena.takePending().length, 0);
});

test("only your own shells detonate and fragments credit the cannon", () => {
  const { arena, b, players, shots } = cannonFight();
  arena.action(b, { type: "detonate" }, players, shots);
  assert.ok(!shots[0].gone, "Ben can't detonate Ana's shell");
  b.hp = 5;
  const frag = { id: 1, x: 545, y: 300, vx: 9, vy: 0, r: 3, b: 0, life: 24, d: 9, frag: true };
  arena.advance(frag, players);
  const ko = arena.events.find((e) => e.kind === "ko");
  assert.equal(ko.cause, "cannon");
});

test("shrapnel joins the field during a real match", () => {
  let serial = 100;
  const r = new Room(1, "Test", new Standings(), () => ++serial);
  r.add(1, "Ana", 0);
  r.add(2, "Ben", 1);
  r.handle(1, { type: "settings", mines: 0 });
  r.handle(1, { type: "map", index: 0 });
  r.startMatch();
  r.combat.loot = [];
  for (let i = 0; i < 150; i++) r.tick();
  const [ana] = r.players;
  ana.mods[M.cannon] = 1;
  r.handle(1, { type: "equip", slot: 3 });
  r.handle(1, { type: "click", a: Math.PI / 2 });
  r.tick();
  r.handle(1, { type: "detonate" });
  r.tick();
  assert.equal(r.shots.filter((s) => s.frag).length, 10);
  assert.ok(!r.shots.some((s) => s.kind === "shell"));
});
