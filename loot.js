const { spawnsFor, size } = require("./maps");
const { upgrades, permanent, M } = require("./arsenal");

// Use the existing round-only upgrades so collection never changes a loadout.
function dropLoot(combat, players) {
  if (combat.loot.length >= 3) return;
  const points = [];
  const [w, h] = size(combat.index);
  const spawn = spawnsFor(combat.index);
  for (let x = 70; x < w - 50; x += 40)
    for (let y = 60; y < h - 40; y += 40) {
      if (combat.solid(x, y, 26)) continue;
      if (spawn.some(([a, b]) => Math.hypot(x - a, y - b) < 110)) continue;
      if (players.some((p) => p.hp > 0 && Math.hypot(x - p.x, y - p.y) < 80))
        continue;
      if (combat.mines.some((m) => Math.hypot(x - m.x, y - m.y) < 85)) continue;
      if (combat.loot.some((m) => Math.hypot(x - m.x, y - m.y) < 170)) continue;
      points.push({ x, y });
    }
  if (!points.length) return;
  const pool = upgrades
    .map((_, i) => i)
    .filter((i) => i >= permanent && !combat.loot.some((l) => l.mod === i));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  combat.loot.push({ ...pick(points), mod: pick(pool) });
}
function collectLoot(combat, players) {
  combat.loot = combat.loot.filter((item) => {
    const dist = (p) => Math.hypot(item.x - p.x, item.y - p.y);
    const p = players
      .filter((p) => p.hp > 0 && !p.mods[item.mod] && dist(p) <= 30)
      .sort((a, b) => dist(a) - dist(b))[0];
    if (!p) return true;
    p.mods[item.mod] = 1;
    if (item.mod === M.forceField) p.shield = true;
    if (item.mod === M.repair) p.hp = Math.min(p.max, p.hp + 15);
    if (item.mod === M.plating) {
      p.max += 25;
      p.hp += 25;
    }
    p.pickup = { mod: item.mod, life: 120 };
    return false;
  });
}
module.exports = { dropLoot, collectLoot };
