const { blocked, spawn } = require("./maps");
const { permanent, deal, grant } = require("./arsenal");

const roundTicks = 60 * 60;
const closingTicks = 15 * 60;
function zoneRadius(remaining) {
  if (remaining > closingTicks) return 0;
  return Math.max(1, (Math.hypot(500, 300) * remaining) / closingTicks);
}

// Pilots this many round wins behind the leader get a free round bonus.
const underdogGap = 2;
const roundBonuses = [12, 13, 14, 15, 16];

function distribute(players, random) {
  const score = (p) => p.score ?? 0;
  const lead = Math.max(0, ...players.map(score));
  for (const p of players) {
    p.mods.fill(0, permanent);
    p.options = deal(p.mods);
    p.reward = null;
    p.underdog = null;
    if (random || p.bot) {
      p.reward = p.options[Math.floor(Math.random() * p.options.length)];
      grant(p, p.reward);
    }
    if (lead - score(p) < underdogGap) continue;
    // Skip bonuses on offer so the free one never blocks the player's pick.
    const free = roundBonuses.filter(
      (i) => !p.mods[i] && !p.options?.includes(i),
    );
    if (!free.length) continue;
    p.underdog = free[Math.floor(Math.random() * free.length)];
    p.mods[p.underdog] = 1;
  }
}

// Random placement can paint itself into a corner on tight maps, so try a
// few layouts and keep the first that fits every mine (or the fullest).
function scatter(index, count = 5) {
  let best = [];
  for (let attempt = 0; attempt < 12 && best.length < count; attempt++) {
    const mines = layMines(index, count);
    if (mines.length > best.length) best = mines;
  }
  return best;
}

function layMines(index, count) {
  const pool = [];
  for (let x = 50; x < 1000; x += 50)
    for (let y = 50; y < 600; y += 50) {
      if (blocked(index, x, y, 30)) continue;
      if (spawn.some(([a, b]) => Math.hypot(a - x, b - y) < 140)) continue;
      pool.push({ x, y, fuse: 0 });
    }
  const mines = [];
  while (pool.length && mines.length < count) {
    const [m] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    if (mines.every((other) => Math.hypot(other.x - m.x, other.y - m.y) >= 135))
      mines.push(m);
  }
  return mines;
}
module.exports = {
  zoneRadius,
  roundTicks,
  closingTicks,
  distribute,
  scatter,
  underdogGap,
};
