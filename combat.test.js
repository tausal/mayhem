const test = require("node:test");
const assert = require("node:assert/strict");
const { upgrades, permanent, deal, grant } = require("./arsenal");
const Combat = require("./combat");

function fixture() {
  const kos = [],
    shots = [];
  const combat = new Combat(0, { knockout: (id) => kos.push(id) });
  const players = [85, 915].map((x, id) => ({
    x,
    y: 160,
    id,
    hp: 100,
    slot: 1,
    mods: Array(upgrades.length).fill(0),
  }));
  players.forEach((p) => combat.reset(p));
  const [p, q] = players;
  function act(type, data = {}) {
    combat.action(p, { type, a: 0, ...data }, players, shots);
  }
  return { combat, players, p, q, act, shots, kos };
}

test("five distinct offers exclude owned upgrades, even with stale picks", () => {
  const { p } = fixture();
  for (let iRound = 0; iRound < 20; iRound++) {
    p.mods.fill(0, permanent);
    p.options = deal(p.mods);
    assert.equal(new Set(p.options).size, 5);
    assert.ok(p.options.every((i) => !p.mods[i]));
    const i = p.options.find((v) => v < permanent) ?? p.options[0];
    grant(p, i);
    grant(p, i);
    assert.equal(p.mods[i], 1);
  }
  assert.ok(p.mods.slice(0, permanent).every(Boolean));
});

test("locked slots and missile cannot be activated", () => {
  const { act, p, shots } = fixture();
  for (const slot of [2, 3, 4]) act("equip", { slot });
  act("missile");
  assert.equal(p.slot, 1);
  assert.equal(shots.length, 0);
});

test("laser waits for click two, pierces walls, then locks for five seconds", () => {
  const { p, q, act, combat, kos } = fixture();
  p.mods[8] = 1;
  act("equip", { slot: 2 });
  act("click", { a: 1 });
  assert.equal(q.hp, 100);
  assert.equal(p.aiming, true);
  act("cancel");
  assert.equal(p.aiming, false);
  act("click", { a: 1 });
  act("click");
  assert.equal(q.hp, 45);
  assert.equal(p.laser, 300);
  act("equip", { slot: 1 });
  act("equip", { slot: 2 });
  act("click");
  act("click");
  assert.equal(q.hp, 45);
  assert.equal(combat.effects.length, 1);
  p.laser = 0;
  act("click");
  act("click");
  assert.deepEqual(kos, [p.id]);
});

test("barricades must touch permanent cover, avoid ships, expire and consume stock", () => {
  const { p, q, act, combat } = fixture();
  p.mods[11] = 1;
  act("equip", { slot: 4 });
  const place = (x, y) => act("click", { x, y });
  place(500, 300);
  assert.equal(p.stock, 3);
  q.x = 191;
  place(191, 160);
  assert.equal(p.stock, 3);
  q.x = 915;
  place(191, 160);
  assert.equal(p.stock, 2);
  assert.ok(combat.solid(191, 160, 5));
  assert.ok(combat.solid(191, 160, 16));
  place(143, 160);
  assert.equal(p.stock, 2);
  place(299, 160);
  place(191, 415);
  place(299, 415);
  assert.equal(combat.blocks.length, 3);
  assert.equal(p.stock, 0);
  for (let i = 0; i < 600; i++) combat.step();
  assert.equal(combat.blocks.length, 0);
  assert.equal(combat.solid(191, 160, 16), false);
  combat.reset(p);
  assert.equal(p.stock, 3);
});

test("impact splash hits multiple opponents and credits each KO once", () => {
  const { combat, p, q, players, shots, kos, act } = fixture();
  p.mods[9] = 1;
  act("equip", { slot: 3 });
  q.x = 180;
  q.hp = 5;
  players.push({ ...q, id: 2, y: 212 });
  act("click");
  act("click");
  assert.equal(shots.length, 1);
  for (let i = 0; i < 30 && combat.advance(shots[0], players); i++);
  assert.deepEqual(kos, [0, 0]);
  assert.equal(p.hp, 100);
});

test("seeker turns, respects cooldown and detonates at the fuse limit", () => {
  const { combat, p, q, players, shots, act } = fixture();
  p.mods[10] = 1;
  q.y = 300;
  act("missile");
  act("missile");
  assert.equal(shots.length, 1);
  const s = shots[0];
  assert.equal(s.life, 180);
  assert.equal(p.missile, 420);
  combat.advance(s, players);
  assert.ok(s.vy > 0);
  s.life = 1;
  assert.equal(combat.advance(s, players), false);
  assert.equal(combat.effects[0].kind, "blast");
});

test("one-round shield absorbs exactly one hit and leech heals only on damage", () => {
  const { p, q, combat, players } = fixture();
  q.mods[14] = 1;
  p.mods[15] = 1;
  p.max = 100;
  p.hp = 98;
  combat.reset(q);
  combat.hit(q, p.id, 22, players);
  assert.equal(p.hp, 98);
  assert.equal(q.hp, 100);
  combat.hit(q, p.id, 22, players);
  assert.equal(p.hp, 100);
  assert.equal(q.hp, 78);
});
