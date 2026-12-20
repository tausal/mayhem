const http = require("http"),
  fs = require("fs"),
  os = require("os"),
  { WebSocketServer } = require("ws");
const port = Number(process.env.PORT) || 3000;
const addresses = Object.values(os.networkInterfaces())
  .flat()
  .filter((i) => i.family === "IPv4" && !i.internal)
  .map((i) => "http://" + i.address + ":" + port);
const files = {
  "/": "index.html",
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
const { maps, spawn, blocked, mapForRound } = require("./maps");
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
    mods: Array(8).fill(0),
    input: {},
  });
}
function leave(id) {
  players = players.filter((p) => p.id !== id);
  if (!host()) {
    players = [];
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
    if (p && phase === "pick" && p.options?.includes(m.pick))
      upgrade(p, m.pick);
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
  round++;
  shots = [];
  ring = 0;
  winner = "";
  players.forEach((p, i) => {
    const [x, y] = spawn[i],
      max = 100 + 30 * p.mods[0];
    Object.assign(p, {
      x,
      y,
      max,
      hp: max,
      a: Math.atan2(300 - y, 500 - x),
      cd: 0,
      dash: 0,
      burst: 0,
      options: null,
      flash: 0,
    });
  });
}
function upgrade(p, i) {
  p.mods[i]++;
  p.options = null;
}
function move(p) {
  const [armor, speed, damage, rapid, bounce, multi, size, boost] = p.mods;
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
  if (dash && !p.dash) {
    p.dash = Math.round(150 / (1 + 0.35 * boost));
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
  if (!blocked(arenaIndex, p.x + x * k, p.y, 16)) p.x += x * k;
  if (!blocked(arenaIndex, p.x, p.y + y * k, 16)) p.y += y * k;
  if (ring && Math.hypot(p.x - 500, p.y - 300) > ring) p.hp -= 0.65;
  if (p.cd > 0) p.cd--;
  if (fire && p.cd <= 0) {
    p.cd = Math.ceil(17 / (1 + rapid * 0.3));
    for (let i = -multi; i <= multi; i++) {
      const angle = a + i * 0.19;
      shots.push({
        x: p.x,
        y: p.y,
        vx: 9 * Math.cos(angle),
        vy: 9 * Math.sin(angle),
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
  if (phase === "ready") {
    if (!ticks) {
      phase = "fight";
      ticks = 3600;
    }
    return;
  }
  if (phase === "result") {
    if (!ticks) {
      if (players.some((p) => p.score >= 3)) {
        phase = "end";
        return;
      }
      phase = "pick";
      ticks = 720;
      for (const p of players) {
        p.options = [];
        while (p.options.length < 3) {
          const i = Math.floor(Math.random() * 8);
          if (!p.options.includes(i)) p.options.push(i);
        }
        if (p.bot) upgrade(p, choose(p.options));
      }
    }
    return;
  }
  if (phase === "pick") {
    if (!ticks)
      for (const p of players) if (p.options) upgrade(p, p.options[0]);
    if (players.every((p) => !p.options)) begin();
    return;
  }
  ring = ticks < 1200 ? Math.max(1, ticks * 0.5) : 0;
  for (const p of players) if (p.hp > 0) move(p);
  shots = shots.filter((s) => {
    if (--s.life <= 0) return false;
    if (blocked(arenaIndex, s.x + s.vx, s.y, s.r)) {
      if (s.b-- <= 0) return false;
      s.vx *= -1;
    }
    s.x += s.vx;
    if (blocked(arenaIndex, s.x, s.y + s.vy, s.r)) {
      if (s.b-- <= 0) return false;
      s.vy *= -1;
    }
    s.y += s.vy;
    for (const p of players)
      if (
        p.hp > 0 &&
        p.id !== s.id &&
        Math.hypot(p.x - s.x, p.y - s.y) < 16 + s.r
      ) {
        p.hp -= s.d;
        p.flash = 5;
        return false;
      }
    return true;
  });
  const alive = players.filter((p) => p.hp > 0).sort((a, b) => b.hp - a.hp);
  if (alive.length <= 1 || ticks <= 0) {
    phase = "result";
    ticks = 135;
    if (alive.length && alive[0].hp !== alive[1]?.hp) {
      alive[0].score++;
      winner = alive[0].name;
    }
  }
}
let frame = 0;
setInterval(() => {
  tick();
  if (++frame % (phase === "fight" ? 2 : 6)) return;
  for (const s of ws.clients)
    if (s.readyState === 1 && s.bufferedAmount < 50000)
      s.send(
        JSON.stringify(
          {
            players,
            phase,
            shots,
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
}, 1000 / 60);
