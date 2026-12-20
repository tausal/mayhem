const $ = (id) => document.getElementById(id);
const upgrades = [
  ["Armor", "+30 health"],
  ["Thrusters", "Move faster"],
  ["Heavy shot", "+7 damage"],
  ["Rapid fire", "Fire 30% faster"],
  ["Ricochet", "+1 bounce"],
  ["Split shot", "+2 projectiles"],
  ["Mega shot", "Bigger projectiles"],
  ["Afterburner", "Recharge dash faster"],
];
let dashUntil = 0,
  fireUntil = 0,
  sparks = [];
let socket,
  id,
  maps,
  state,
  me,
  color = 0,
  muted = false,
  audio,
  lastRoom = "",
  lastOverlay = "",
  keys = {},
  mouse = { x: 500, y: 300 },
  fire = false;
const arena = $("arena"),
  g = arena.getContext("2d");
function soundIcon() {
  $("sound").innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3Z ' +
    (muted ? "M16 9l6 6m0-6-6 6" : "M16 8q4 4 0 8m3-11q7 7 0 14") +
    '"/></svg>';
}
soundIcon();
document.addEventListener(
  "pointerdown",
  () => {
    audio ??= new AudioContext();
    audio.resume();
  },
  true,
);
function tone(freq, duration = 0.09) {
  if (!audio || muted) return;
  const osc = audio.createOscillator(),
    gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = freq;
  osc.frequency.exponentialRampToValueAtTime(
    freq * 0.45,
    audio.currentTime + duration,
  );
  gain.gain.value = 0.11;
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + duration);
}
$("sound").onclick = () => {
  muted = !muted;
  soundIcon();
  tone(660);
};
function send(type, data = {}) {
  if (socket?.readyState === 1) socket.send(JSON.stringify({ type, ...data }));
}
function connect() {
  socket = new WebSocket(location.origin.replace(/^http/, "ws") + "/socket");
  socket.onclose = () => {
    $("status").className = "";
    $("status").textContent = "Reconnecting";
    $("join").disabled = true;
    state = me = null;
    lastRoom = lastOverlay = "";
    setTimeout(connect, 1300);
  };
  socket.onmessage = (e) => {
    const s = JSON.parse(e.data);
    if (s.id) {
      id = s.id;
      maps = s.maps;
      buildMaps();
      $("status").className = "on";
      $("status").textContent = "Connected";
      return;
    }
    const p = s.players.find((p) => p.id === id);
    if (s.phase === "fight" && state?.phase === "fight")
      for (const q of s.players) {
        if (q.hp < state.players.find((t) => t.id === q.id)?.hp)
          for (let i = 0; i < (q.hp <= 0 ? 36 : 10); i++)
            sparks.push({
              x: q.x,
              y: q.y,
              vx: Math.random() * 10 - 5,
              vy: Math.random() * 10 - 5,
              life: 14,
              c: palette[q.c],
            });
      }
    if (s.phase !== state?.phase) {
      sparks = [];
      tone(s.phase === "fight" ? 980 : 540, 0.25);
      fire = false;
    }
    if (p?.cd > me?.cd) tone(350);
    if (p?.hp < me?.hp) tone(110, 0.2);
    state = s;
    me = p;
    const playing = !!me && s.phase !== "lobby";
    $("home").hidden = playing;
    $("play").hidden = !playing;
    if (!playing) lobby();
    else draw();
  };
}
connect();
function swatches() {
  const used = state.players.map((p) => p.c);
  if (used.includes(color))
    color = palette.findIndex((_, i) => !used.includes(i));
  $("colors").replaceChildren(
    ...palette.map((c, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.style.setProperty("--t", c);
      b.title = [
        "Cyan",
        "Rose",
        "Orange",
        "Gold",
        "Mint",
        "Blue",
        "Violet",
        "Pink",
      ][i];
      b.disabled = used.includes(i);
      b.textContent = b.disabled ? "×" : color === i ? "✓" : "";
      if (color === i) b.className = "selected";
      b.onclick = () => {
        color = i;
        swatches();
        tone(600 + i * 50);
      };
      return b;
    }),
  );
}
function buildMaps() {
  $("maps").replaceChildren(
    ...maps.map((map, index) => {
      const button = document.createElement("button");
      const canvas = document.createElement("canvas");
      canvas.width = 500;
      canvas.height = 300;
      const ctx = canvas.getContext("2d");
      ctx.scale(0.5, 0.5);
      ctx.fillStyle = map.colors[0];
      ctx.fillRect(0, 0, 1000, 600);
      ctx.fillStyle = map.colors[1];
      for (let i = 0; i < 1000; i += 80) {
        ctx.fillRect(i, 0, 5, 600);
        ctx.fillRect(0, i, 1000, 5);
      }
      ctx.fillStyle = map.colors[4];
      for (const wall of map.walls) ctx.fillRect(...wall);
      button.append(canvas, map.name);
      button.onclick = () => send("map", { index });
      return button;
    }),
  );
}
$("rotate").onchange = (e) => send("rotate", { enabled: e.target.checked });
function lobby() {
  const { players, phase, host } = state;
  const signature = JSON.stringify([
    players.map((p) => p.id),
    phase,
    id,
    state.selected,
    state.rotate,
  ]);
  if (signature === lastRoom) return;
  lastRoom = signature;
  lastOverlay = "";
  $("room").hidden = !me;
  $("mapPanel").hidden = !me;
  $("guide").hidden = !!me;
  $("mapRole").textContent =
    host === id
      ? state.rotate
        ? "Pick first map"
        : "Pick a map"
      : "Host selects";
  Array.from($("maps").children).forEach((button, i) => {
    button.disabled = host !== id;
    button.setAttribute("aria-pressed", i === state.selected);
  });
  $("rotate").disabled = host !== id;
  $("rotate").checked = state.rotate;
  $("tip").textContent = maps[state.selected].tip;
  $("setup").hidden = !!me;
  $("heading").textContent = me ? "Match lobby" : "Player setup";
  $("count").textContent = players.length
    ? players.length + " / 8 players"
    : "";
  $("join").disabled = phase !== "lobby" || players.length === 8;
  $("join").innerHTML =
    phase !== "lobby"
      ? "Match in progress"
      : players.length === 8
        ? "Lobby full"
        : "Join lobby <b>→</b>";
  swatches();
  $("roster").replaceChildren(
    ...players.map((p) => {
      const el = document.createElement("div");
      el.className = "member";
      const icon = document.createElement("canvas");
      icon.width = 52;
      icon.height = 30;
      ship(icon.getContext("2d"), 30, 15, 0, p.c, 2);
      const tag = document.createElement(
        p.bot && host === id ? "button" : "span",
      );
      tag.textContent = p.bot
        ? host === id
          ? "Remove bot"
          : "Bot"
        : host === p.id
          ? "Host"
          : "Player";
      if (p.bot) tag.onclick = () => send("remove", { id: p.id });
      el.append(icon, p.name + (p.id === id ? " (you)" : ""), tag);
      return el;
    }),
  );
  $("start").hidden = $("bot").hidden = host !== id;
  $("bot").disabled = players.length === 8;
  $("start").textContent = players.length === 1 ? "Play vs bot" : "Start match";
  $("wait").hidden = host === id;
  $("wait").textContent = "Waiting for the host to start…";
}
$("setup").onsubmit = (e) => {
  e.preventDefault();
  send("join", { name: $("name").value, c: color });
};
for (const type of ["bot", "start", "leave"])
  $(type).onclick = () => send(type);
onkeydown = (e) => {
  if (!me || state.phase === "lobby") return;
  if (e.code === "Space") e.preventDefault();
  keys[e.code] = true;
  if (!e.repeat && e.code === "Space") input(true);
};
onkeyup = (e) => (keys[e.code] = false);
onblur = () => {
  keys = {};
  fire = false;
};
function aim(e) {
  const r = arena.getBoundingClientRect();
  mouse = {
    x: ((e.clientX - r.left) * 1000) / r.width,
    y: ((e.clientY - r.top) * 600) / r.height,
  };
}
arena.onpointermove = aim;
arena.onpointerdown = (e) => {
  aim(e);
  fire = true;
  fireUntil = performance.now() + 55;
  input(false);
};
onpointerup = () => (fire = false);
function input(dash) {
  if (!me || !["fight", "ready"].includes(state.phase)) return;
  if (dash) dashUntil = performance.now() + 65;
  const down = (k) => (keys["Key" + k] ? 1 : 0);
  send("input", {
    x: down("D") - down("A"),
    y: down("S") - down("W"),
    a: Math.atan2(mouse.y - me.y, mouse.x - me.x),
    fire: fire || performance.now() < fireUntil,
    dash: performance.now() < dashUntil,
  });
}
setInterval(() => input(false), 1000 / 40);
function box(x, y, w, h, c) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}
function draw() {
  const { players, round, ticks, phase, shots, ring, winner, host } = state;
  const { name, walls, colors } = maps[state.arenaIndex];
  const [floor, grid, edge, fill, accent] = colors;
  arena.style.borderColor = edge;
  const seconds = Math.ceil(ticks / 60);
  $("hud").replaceChildren(
    name + " · Round " + round,
    ...players.map((p) => {
      const t = document.createElement("span");
      t.style.color = palette[p.c];
      t.textContent = p.name + " • " + p.score;
      return t;
    }),
    phase === "fight" ? seconds + "s" : "",
  );
  $("stats").replaceChildren(
    ...[
      me.hp > 0 ? "Hull " + Math.ceil(me.hp) + " / " + me.max : "Spectating",
      me.mods
        .map((v, i) => (v ? upgrades[i][0] + " ×" + v : ""))
        .filter(Boolean)
        .join("   ·   "),
      me.dash
        ? "Dash " + (me.dash / 60).toFixed(1) + "s"
        : "Space · Dash ready",
    ].map((text) => {
      const el = document.createElement("span");
      el.textContent = text;
      return el;
    }),
  );
  box(0, 0, 1000, 600, floor);
  for (let i = 0; i < 1000; i += 40) {
    box(i, 0, 1, 600, grid);
    box(0, i, 1000, 1, grid);
  }
  if (ring) {
    g.fillStyle = "#ff235344";
    g.beginPath();
    g.rect(0, 0, 1000, 600);
    g.arc(500, 300, ring, 0, Math.PI * 2);
    g.fill("evenodd");
  }
  for (const [x, y, w, h] of walls) {
    box(x, y + 6, w, h, "#070719");
    box(x, y, w, h, edge);
    box(x + 2, y + 3, w - 4, h - 6, fill);
    box(x, y, w, 3, accent);
  }
  for (const p of sparks) {
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
    box(p.x, p.y, Math.ceil(p.life / 3), Math.ceil(p.life / 3), p.c);
  }
  sparks = sparks.filter((p) => p.life > 0);
  for (const s of shots) {
    for (let j = 1; j < 5; j++)
      box(
        s.x - j * s.vx * 0.6 - 2,
        s.y - j * s.vy * 0.6 - 2,
        5,
        5,
        palette[s.c] + ["", "aa", "88", "55", "33"][j],
      );
    g.shadowColor = palette[s.c];
    g.shadowBlur = 12;
    box(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2, palette[s.c]);
    box(s.x - 2, s.y - 2, 4, 4, "white");
    g.shadowBlur = 0;
  }
  for (const p of players)
    if (p.hp > 0) {
      g.filter = p.flash ? "brightness(3)" : "none";
      ship(g, p.x, p.y, p.a, p.c, 1.8, p.burst);
      g.filter = "none";
      const x = Math.max(52, Math.min(948, p.x)),
        y = p.y < 45 ? p.y + 35 : p.y - 28;
      box(x - 22, y, 44, 4, "#474362");
      box(x - 22, y, (44 * p.hp) / p.max, 4, palette[p.c]);
      g.textAlign = "center";
      g.font = "14px Space";
      g.fillStyle = "white";
      g.fillText(p.id === id ? "YOU" : p.name, x, y - 4, 100);
    }
  const sig = [
    phase,
    phase === "pick" ? 0 : seconds,
    !!me.options,
    host,
    round,
  ].join("/");
  if (sig === lastOverlay) {
    if (phase === "pick")
      $("overlay").firstChild.textContent =
        (me.options ? "Pick an upgrade" : "Waiting for players") +
        " · " +
        seconds;
    return;
  }
  lastOverlay = sig;
  const o = $("overlay");
  o.replaceChildren();
  if (phase === "fight") return;
  const h = document.createElement("h3");
  h.textContent =
    phase === "ready"
      ? name + " · " + seconds
      : phase === "pick"
        ? (me.options ? "Pick an upgrade" : "Waiting for players") +
          " · " +
          seconds
        : !winner
          ? "Draw"
          : winner +
            (phase === "end" ? " wins the match!" : " wins the round!");
  o.append(h);
  if (phase === "pick" && me.options) {
    const list = document.createElement("div");
    list.className = "choices";
    for (const i of me.options) {
      const b = document.createElement("button");
      b.innerHTML = "<strong>" + upgrades[i][0] + "</strong>" + upgrades[i][1];
      b.onclick = () => send("pick", { pick: i });
      list.append(b);
    }
    o.append(list);
  }
  if (phase === "end") {
    const b = document.createElement("button");
    b.className = "yellow";
    b.textContent = host === id ? "Back to lobby" : "Leave match";
    b.onclick = () => send(host === id ? "back" : "leave");
    o.append(b);
  }
}
