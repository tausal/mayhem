const test = require("node:test");
const assert = require("node:assert/strict");
const { upgrades, permanent, deal, grant, M } = require("./arsenal");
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
    assert.ok(!(p.mods[M.ricochet] && p.mods[M.split]), "never both");
  }
  // Every permanent upgrade except one of the Ricochet/Split pair.
  const owned = p.mods.slice(0, permanent).filter(Boolean).length;
  assert.equal(owned, permanent - 1);
});

test("Ricochet and Split shot are never offered or granted together", () => {
  for (const [held, other] of [
    [M.ricochet, M.split],
    [M.split, M.ricochet],
  ])
    for (let n = 0; n < 30; n++) {
      const { p } = fixture();
      p.mods[held] = 1;
      p.options = deal(p.mods);
      assert.ok(!p.options.includes(other));
      // Even a forged pick of the other one is refused.
      p.options = [other];
      grant(p, other);
      assert.equal(p.mods[other], 0);
    }
});

test("locked slots and missile cannot be activated", () => {
  const { act, p, shots } = fixture();
  for (const slot of [2, 3, 4]) act("equip", { slot });
  assert.equal(p.slot, 1, "slot 4 no longer exists");
  act("missile");
  assert.equal(p.slot, 1);
  assert.equal(shots.length, 0);
});

test("laser waits for click two, pierces walls, then locks for 15 seconds", () => {
  const { p, q, act, combat, kos } = fixture();
  p.mods[M.laser] = 1;
  act("equip", { slot: 2 });
  act("click", { a: 1 });
  assert.equal(q.hp, 100);
  assert.equal(p.aiming, true);
  act("cancel");
  assert.equal(p.aiming, false);
  act("click", { a: 1 });
  act("click");
  assert.equal(q.hp, 45);
  assert.equal(p.laser, 900);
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

test("impact splash hits multiple opponents and credits each KO once", () => {
  const { combat, p, q, players, shots, kos, act } = fixture();
  p.mods[M.cannon] = 1;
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
  p.mods[M.seeker] = 1;
  q.y = 300;
  act("missile");
  act("missile");
  assert.equal(shots.length, 1);
  const s = shots[0];
  assert.equal(s.life, 180);
  assert.equal(p.missile, 480);
  combat.advance(s, players);
  assert.ok(s.vy > 0);
  s.life = 1;
  assert.equal(combat.advance(s, players), false);
  assert.equal(combat.effects[0].kind, "blast");
});

test("one-round shield absorbs exactly one hit and leech heals only on damage", () => {
  const { p, q, combat, players } = fixture();
  q.mods[M.forceField] = 1;
  p.mods[M.leech] = 1;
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
