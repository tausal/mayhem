const { blocked, spawn } = require("./maps");
const { permanent, deal, grant } = require("./arsenal");

const roundTicks = 60 * 60;
const closingTicks = 15 * 60;
function zoneRadius(remaining) {
  if (remaining > closingTicks) return 0;
  return Math.max(1, (Math.hypot(500, 300) * remaining) / closingTicks);
}

function distribute(players, random) {
  for (const p of players) {
    p.mods.fill(0, permanent);
    p.options = deal(p.mods);
    p.reward = null;
    if (random || p.bot) {
      p.reward = p.options[Math.floor(Math.random() * p.options.length)];
      grant(p, p.reward);
    }
  }
}

function scatter(index) {
  const pool = [];
  for (let x = 50; x < 1000; x += 50)
    for (let y = 50; y < 600; y += 50) {
      if (blocked(index, x, y, 30)) continue;
      if (spawn.some(([a, b]) => Math.hypot(a - x, b - y) < 140)) continue;
      pool.push({ x, y, fuse: 0 });
    }
  const mines = [];
  while (pool.length && mines.length < 5) {
    const [m] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    if (mines.every((other) => Math.hypot(other.x - m.x, other.y - m.y) >= 135))
      mines.push(m);
  }
  return mines;
}
module.exports = { zoneRadius, roundTicks, distribute, scatter };
