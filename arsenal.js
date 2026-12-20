// Shared by the server and browser so the placement preview matches collision rules.
const Arsenal = (() => {
  const laserSeconds = 15;
  const upgrades = [
    ["Armor", "+30 hull health", "Passive"],
    ["Thrusters", "Move 14% faster", "Passive"],
    ["Heavy shot", "+7 damage per blaster hit", "Blaster"],
    ["Rapid fire", "Fire the blaster 30% faster", "Blaster"],
    ["Ricochet", "Blaster bolts bounce once", "Blaster"],
    ["Split shot", "Fire three blaster bolts", "Blaster"],
    ["Mega shot", "Wider blaster bolts", "Blaster"],
    ["Dash", "Burst forward every 2.5s", "Space"],
    [
      "Laser",
      `Click to aim, click again to pierce walls. ${laserSeconds}s recharge.`,
      "2",
    ],
    ["Blast cannon", "Explode on impact for area damage. 1.5s reload.", "3"],
    ["Seeker", "Homes around walls. 3s fuse, 8s recharge.", "Q"],
    [
      "Barricade",
      "Click next to a wall. Three blocks per round, lasting 10s.",
      "4",
    ],
    ["Repair kit", "Restore 15 hull every 10s", "One round"],
    ["Fast bolts", "Blaster bolts fly 35% faster", "One round"],
    ["Force field", "Absorb the first hit", "One round"],
    ["Leech", "Heal 5 hull per damaging hit", "One round"],
    ["Storm suit", "Take half zone damage", "One round"],
  ];
  const permanent = 12;
  const slots = [null, null, 8, 9, 11];

  function deal(mods) {
    const pool = upgrades
      .slice(0, permanent)
      .map((_, i) => i)
      .filter((i) => !mods[i]);
    const reserve = [12, 13, 14, 15, 16];
    while (pool.length < 5)
      pool.push(
        reserve.splice(Math.floor(Math.random() * reserve.length), 1)[0],
      );
    const cards = [];
    while (cards.length < 5 && pool.length)
      cards.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return cards.length ? cards : null;
  }
  function grant(p, i) {
    if (!p.options?.includes(i) || p.mods[i]) return;
    p.mods[i] = 1;
    p.options = null;
    if (slots.includes(i)) p.slot = slots.indexOf(i);
  }

  const size = 48;
  function covers(block, x, y, r) {
    return (
      x > block.x - r &&
      x < block.x + size + r &&
      y > block.y - r &&
      y < block.y + size + r
    );
  }
  function placement(mx, my, walls, blocks, players, mines = []) {
    if (!Number.isFinite(mx) || !Number.isFinite(my)) return;
    const candidates = [];
    for (const [x, y, w, h] of walls) {
      const u = Math.round(
        Math.max(
          x - size / 2 + 12,
          Math.min(x + w - size / 2 - 12, mx - size / 2),
        ),
      );
      const v = Math.round(
        Math.max(
          y - size / 2 + 12,
          Math.min(y + h - size / 2 - 12, my - size / 2),
        ),
      );
      candidates.push([x - size, v], [x + w, v], [u, y - size], [u, y + h]);
    }
    let best,
      distance = 52;
    for (const [x, y] of candidates) {
      const d = Math.hypot(mx - x - size / 2, my - y - size / 2);
      if (d >= distance || x < 0 || y < 0 || x + size > 1000 || y + size > 600)
        continue;
      if (
        walls.some(
          ([a, b, w, h]) =>
            x < a + w && x + size > a && y < b + h && y + size > b,
        )
      )
        continue;
      if (blocks.some((b) => covers(b, x + size / 2, y + size / 2, size / 2)))
        continue;
      if (players.some((p) => p.hp > 0 && covers({ x, y }, p.x, p.y, 16)))
        continue;
      if (mines.some((m) => covers({ x, y }, m.x, m.y, 12))) continue;
      best = { x, y };
      distance = d;
    }
    return best;
  }
  return {
    laserSeconds,
    permanent,
    upgrades,
    slots,
    deal,
    grant,
    placement,
    covers,
    size,
  };
})();
if (typeof module !== "undefined") module.exports = Arsenal;
