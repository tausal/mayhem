const http = require("http"),
  fs = require("fs"),
  os = require("os"),
  { WebSocketServer } = require("ws");
const Standings = require("./standings");
const { upgrades, permanent, deal, grant } = require("./arsenal");
const Combat = require("./combat");
const board = new Standings();
const winsNeeded = 3;
const port = Number(process.env.PORT) || 3000;
const addresses = Object.values(os.networkInterfaces())
  .flat()
  .filter((i) => i.family === "IPv4" && !i.internal)
  .map((i) => "http://" + i.address + ":" + port);
const files = {
  "/": "index.html",
  "/arsenal.js": "arsenal.js",
  "/game.js": "game.js",
  "/art.js": "art.js",
  "/style.css": "style.css",
};
for (const [f, w] of [
  ["barlow-condensed", 900],
  ["space-grotesk", 600],
])
  files["/" + f] =
    "node_modules/@fontsource/" +
    f +
    "/files/" +
    f +
    "-latin-" +
    w +
    "-normal.woff2";
const server = http.createServer((req, res) => {
  const file = files[req.url.split("?")[0]];
  if (typeof file !== "string") return res.writeHead(404).end();
  res.setHeader(
    "Content-Type",
    {
      html: "text/html",
      js: "text/javascript",
      css: "text/css",
      woff2: "font/woff2",
    }[file.split(".").pop()],
  );
  fs.createReadStream(__dirname + "/" + file).pipe(res);
});
const ws = new WebSocketServer({ server, maxPayload: 1024 });
server.listen(port, "0.0.0.0", () =>
  console.log("Host: http://localhost:" + port, "Friends:", addresses),
);
let players = [],
  shots = [],
  phase = "lobby",
  round = 0,
  ticks = 0,
  winner = "",
  serial = 0,
  ring = 0;
const { maps, spawn, mapForRound } = require("./maps");
let combat = new Combat(0, board);
let selected = 0,
  rotate = false,
  arenaIndex = 0;
const choose = (a) => a[Math.floor(Math.random() * a.length)];
const host = () => players.find((p) => !p.bot)?.id;
function add(id, name, c, bot = false) {
  const free = Array.from({ length: 8 }, (_, i) => i).filter(
    (i) => !players.some((p) => p.c === i),
  );
  if (!free.length) return;
  players.push({
    id,
    name,
    c: free.includes(c) ? c : free[0],
    bot,
    score: 0,
    slot: 1,
    mods: Array(upgrades.length).fill(0),
    input: {},
  });
  board.join(players.at(-1));
}
function leave(id) {
  board.leave(id);
  players = players.filter((p) => p.id !== id);
  if (!host()) {
    players = [];
    board.clear();
    selected = 0;
    rotate = false;
  }
  if (players.length < 2) {
    phase = "lobby";
    shots = [];
    round = 0;
    ticks = 0;
  }
}
ws.on("connection", (s) => {
  const id = ++serial;
  s.send(JSON.stringify({ id, maps, addresses }));
  s.on("close", () => leave(id));
  s.on("message", (raw) => {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m) return;
    const p = players.find((p) => p.id === id);
    if (m.type === "leave") return leave(id);
    if (m.type === "join" && phase === "lobby" && !p) {
      const name =
        String(m.name || "")
          .trim()
          .slice(0, 14) || "Pilot " + id;
      add(id, name, m.c);
    }
    if (p && m.type === "input" && [m.x, m.y, m.a].every(Number.isFinite))
      p.input = m;
    if (p && phase === "fight" && m.type !== "input")
      combat.action(p, m, players, shots);
    if (p && phase === "pick" && m.type === "pick") grant(p, m.pick);
    if (host() !== id) return;
    if (m.type === "back" && phase === "end") {
      phase = "lobby";
      round = 0;
      players.forEach((p) => (p.score = 0));
    }
    if (phase !== "lobby") return;
    if (m.type === "map" && Number.isInteger(m.index) && maps[m.index]) {
      selected = m.index;
    }
    if (m.type === "rotate" && typeof m.enabled === "boolean") {
      rotate = m.enabled;
    }
    if (m.type === "remove" && players.some((p) => p.bot && p.id === m.id))
      leave(m.id);
    if (m.type === "bot") bot();
    if (m.type === "start") {
      if (players.length === 1) bot();
      players.forEach((p) => {
        p.score = 0;
        p.mods.fill(0);
        p.slot = 1;
      });
      round = 0;
      begin();
    }
  });
});
function bot() {
  add(
    ++serial,
    choose(
      [
        "Nova",
        "Orbit",
        "Bolt",
        "Jinx",
        "Flare",
        "Echo",
        "Blitz",
        "Flux",
      ].filter((n) => !players.some((p) => p.bot && p.name === n)),
    ),
    -1,
    true,
  );
}
function begin() {
  phase = "ready";
  ticks = 150;
  arenaIndex = mapForRound(selected, rotate, round + 1);
  combat = new Combat(arenaIndex, board);
  round++;
  shots = [];
  ring = 0;
  winner = "";
  players.forEach((p, i) => {
    combat.reset(p);
    const [x, y] = spawn[i],
      max = 100 + 30 * p.mods[0];
    Object.assign(p, {
      x,
      y,
      max,
      hp: max,
      a: Math.atan2(300 - y, 500 - x),

      options: null,
      flash: 0,
    });
  });
}
function move(p) {
  const [armor, speed, damage, rapid, bounce, multi, size, canDash] = p.mods;
  let { x = 0, y = 0, a = p.a, fire, dash } = p.input;
  if (p.bot) {
    const dist = (q) => Math.hypot(q.x - p.x, q.y - p.y);
    const q = players
      .filter((q) => q !== p && q.hp > 0)
      .sort((a, b) => dist(a) - dist(b))[0];
    if (!q) return;
    a = Math.atan2(q.y - p.y, q.x - p.x);
    let d = a + Math.sin(ticks / 52 + p.id) * (dist(q) > 275 ? 1 : 2.4);
    if (ring && Math.hypot(p.x - 500, p.y - 300) > ring - 40)
      d = Math.atan2(300 - p.y, 500 - p.x);
    x = Math.cos(d);
    y = Math.sin(d);
    fire = Math.random() < 0.08;
    a += Math.random() * 0.36 - 0.18;
    dash = Math.random() < 0.003;
  }
  p.a = a;
  if (p.dash > 0) p.dash--;
  if (p.flash > 0) p.flash--;
  if (canDash && dash && !p.dash) {
    p.dash = 150;
    p.burst = 8;
  }
  if (p.burst && !x && !y) {
    x = Math.cos(a);
    y = Math.sin(a);
  }
  let k =
    ((p.burst ? 10 : 3.6 + 0.52 * speed) * (p.bot ? 0.82 : 1)) /
    Math.max(1, Math.hypot(x, y));
  if (p.burst) p.burst--;
  if (!combat.solid(p.x + x * k, p.y, 16)) p.x += x * k;
  if (!combat.solid(p.x, p.y + y * k, 16)) p.y += y * k;
  if (ring && Math.hypot(p.x - 500, p.y - 300) > ring)
    p.hp -= p.mods[16] ? 0.325 : 0.65;
  if (p.hp > 0 && p.mods[12] && ticks % 600 === 0)
    p.hp = Math.min(p.max, p.hp + 15);
  if (p.cd > 0) p.cd--;
  for (const key of ["laser", "blast", "missile"]) if (p[key] > 0) p[key]--;
  if (p.hp <= 0) return;
  if (p.bot) {
    if (p.mods[10] && !p.missile && fire)
      combat.action(p, { type: "missile", a }, players, shots);
    p.slot = p.mods[8] && !p.laser ? 2 : p.mods[9] && !p.blast ? 3 : 1;
    if (p.slot !== 1 && fire)
      combat.action(p, { type: "click", a }, players, shots);
    if (p.mods[11] && p.stock && Math.random() < 0.01) {
      const [x, y, w, h] = choose(maps[arenaIndex].walls);
      const slot = p.slot;
      p.slot = 4;
      combat.action(
        p,
        { type: "click", a, x: x + w / 2, y: y + h + 24 },
        players,
        shots,
      );
      p.slot = slot;
    }
  }
  if (p.slot === 1 && fire && p.cd <= 0) {
    p.cd = Math.ceil(17 / (1 + rapid * 0.3));
    for (let i = -multi; i <= multi; i++) {
      const angle = a + i * 0.19;
      const velocity = p.mods[13] ? 12.15 : 9;
      shots.push({
        x: p.x,
        y: p.y,
        vx: velocity * Math.cos(angle),
        vy: velocity * Math.sin(angle),
        id: p.id,
        c: p.c,
        r: 5 + size * 2,
        b: bounce,
        life: 150,
        d: 22 + 7 * damage,
      });
    }
  }
}
function tick() {
  if (phase === "lobby" || phase === "end") return;
  ticks--;
  if (phase === "result") combat.step();
  if (phase === "ready") {
    if (!ticks) {
      phase = "fight";
      ticks = 3600;
    }
    return;
  }
  if (phase === "result") {
    if (!ticks) {
      if (players.some((p) => p.score >= winsNeeded)) {
        phase = "end";
        return;
      }
      phase = "pick";
      ticks = 720;
      for (const p of players) {
        p.mods.fill(0, permanent);
        p.options = deal(p.mods);
        if (p.bot && p.options) grant(p, choose(p.options));
      }
    }
    return;
  }
  if (phase === "pick") {
    if (!ticks) for (const p of players) if (p.options) grant(p, p.options[0]);
    if (players.every((p) => !p.options)) begin();
    return;
  }
  combat.step();
  ring = ticks < 1200 ? Math.max(1, ticks * 0.5) : 0;
  for (const p of players) if (p.hp > 0) move(p);
  shots = shots.filter((s) => combat.advance(s, players));
  const alive = players.filter((p) => p.hp > 0).sort((a, b) => b.hp - a.hp);
  if (alive.length <= 1 || ticks <= 0) {
    phase = "result";
    ticks = 135;
    if (alive.length && alive[0].hp !== alive[1]?.hp) {
      alive[0].score++;
      board.roundWon(alive[0].id, alive[0].score === winsNeeded);
      winner = alive[0].name;
    }
  }
}
let frame = 0;
setInterval(() => {
  tick();
  if (++frame % (phase === "fight" ? 2 : 6)) return;
  for (const s of ws.clients)
    if (s.readyState === 1 && s.bufferedAmount < 50000) {
      if (s.boardVersion !== board.version) {
        s.send(JSON.stringify({ standings: board.ranked() }));
        s.boardVersion = board.version;
      }
      s.send(
        JSON.stringify(
          {
            players,
            phase,
            shots,
            blocks: combat.blocks,
            effects: combat.effects,
            round,
            ticks,
            winner,
            host: host(),
            ring,
            selected,
            rotate,
            arenaIndex,
          },
          (k, v) => (k === "input" ? undefined : v),
        ),
      );
    }
}, 1000 / 60);
