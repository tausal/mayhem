const $ = (id) => document.getElementById(id);
const { upgrades, placement, size } = Arsenal;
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
    if (s.standings) {
      standings = s.standings;
      renderScores($("boardBody"));
      const results = $("results");
      if (results) renderScores(results);
      return;
    }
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
      if (s.phase === "ready" || s.phase === "pick") $("board").close();
      sparks = [];
      tone(s.phase === "fight" ? 980 : 540, 0.25);
      fire = false;
    }
    if (p?.laser > me?.laser) tone(1300, 0.4);
    if (p?.blast > me?.blast || p?.missile > me?.missile) tone(150, 0.35);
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
let standings = [];
function renderScores(container) {
  if (!standings.length) {
    container.textContent = "Join the lobby to start a session.";
    return;
  }
  const table = document.createElement("table");
  table.setAttribute("aria-label", "Session standings");
  const head = table.createTHead().insertRow();
  for (const label of ["#", "Pilot", "Wins", "Rounds", "KOs"]) {
    const th = document.createElement("th");
    th.textContent = label;
    head.append(th);
  }
  const body = table.createTBody();
  for (const p of standings) {
    const row = body.insertRow();
    if (p.rank === 1 && (p.rounds || p.kos)) row.className = "leader";
    row.insertCell().textContent = p.rank;
    const pilot = row.insertCell();
    const icon = document.createElement("canvas");
    icon.width = 52;
    icon.height = 30;
    ship(icon.getContext("2d"), 30, 15, 0, p.c, 2);
    const tag = document.createElement("small");
    tag.textContent = !p.active
      ? "Left"
      : p.bot
        ? "Bot"
        : p.id === id
          ? "You"
          : "";
    pilot.append(icon, p.name, tag);
    for (const n of [p.wins, p.rounds, p.kos]) row.insertCell().textContent = n;
  }
  container.replaceChildren(table);
}
$("scores").onclick = () => {
  keys = {};
  fire = false;
  $("board").showModal();
};
$("dismiss").onclick = () => $("board").close();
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
  if ($("board").open || !me || state.phase === "lobby") return;
  if (e.code === "Space") e.preventDefault();
  if (!e.repeat && state.phase === "fight") {
    if (/^Digit[1-4]$/.test(e.code)) {
      fire = false;
      fireUntil = 0;
      send("equip", { slot: Number(e.code.at(-1)) });
    }
    if (e.code === "KeyQ") send("missile", { a: aimAngle() });
    if (e.code === "Escape") send("cancel");
  }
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
function aimAngle() {
  return Math.atan2(mouse.y - me.y, mouse.x - me.x);
}
arena.oncontextmenu = (e) => e.preventDefault();
arena.onpointerdown = (e) => {
  if (e.button === 2) {
    send("cancel");
    return;
  }
  if (e.button !== 0 || !me || state.phase !== "fight") return;
  aim(e);
  send("click", { a: aimAngle(), ...mouse });
  if (me.slot !== 1) return;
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
    a: aimAngle(),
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
  const reload = (t) => (t ? " · " + (t / 60).toFixed(1) + "s" : "");
  const gear = [
    "",
    "1 Blaster",
    me.mods[8] ? "2 Laser" + reload(me.laser) : "",
    me.mods[9] ? "3 Cannon" + reload(me.blast) : "",
    me.mods[11] ? "4 Blocks · " + me.stock : "",
  ];
  const hints = [
    "",
    "",
    me.laser
      ? "1 to switch back"
      : me.aiming
        ? "Click to fire · Right click to cancel"
        : "Click to aim · Click again to fire",
    "Click to fire",
    "Click beside a permanent wall",
  ];
  $("stats").replaceChildren(
    ...[
      me.hp > 0 ? "Hull " + Math.ceil(me.hp) + " / " + me.max : "Spectating",
      ...gear,
      me.mods[10] ? "Q Seeker" + reload(me.missile) : "",
      me.mods[7] ? "Space Dash" + reload(me.dash) : "",
      hints[me.slot] ||
        me.mods
          .map((v, i) => (v && (i < 7 || i >= 12) ? upgrades[i][0] : ""))
          .filter(Boolean)
          .join(" · "),
    ]
      .filter(Boolean)
      .map((text) => {
        const el = document.createElement("span");
        if (text === gear[me.slot]) el.className = "equipped";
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
  drawAbilities(walls);
  for (const p of sparks) {
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
    box(p.x, p.y, Math.ceil(p.life / 3), Math.ceil(p.life / 3), p.c);
  }
  sparks = sparks.filter((p) => p.life > 0);
  for (const s of shots) {
    if (s.kind) {
      g.save();
      g.translate(s.x, s.y);
      g.rotate(Math.atan2(s.vy, s.vx));
      box(-21, -3, 16, 6, "#ff713b");
      box(-10, -6, 16, 12, s.kind === "shell" ? "#ffb436" : "#fa5677");
      box(5, -4, 5, 8, "white");
      if (s.kind === "seeker") {
        box(-10, -9, 5, 18, palette[s.c]);
        box(-30, -1, 16, 2, "#ffe888");
      }
      g.restore();
      continue;
    }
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
      if (p.shield) {
        g.strokeStyle = "#68f8ff";
        g.beginPath();
        g.arc(p.x, p.y, 23, 0, Math.PI * 2);
        g.stroke();
      }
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
      b.innerHTML =
        "<small>" +
        upgrades[i][2] +
        "</small><strong>" +
        upgrades[i][0] +
        "</strong>" +
        upgrades[i][1];
      b.onclick = () => send("pick", { pick: i });
      list.append(b);
    }
    o.append(list);
  }
  if (phase === "end") {
    const heading = document.createElement("h2");
    heading.textContent = "Session leaderboard";
    const results = document.createElement("div");
    results.id = "results";
    renderScores(results);
    o.append(heading, results);
    const b = document.createElement("button");
    b.className = "yellow";
    b.textContent = host === id ? "Back to lobby" : "Leave match";
    b.onclick = () => send(host === id ? "back" : "leave");
    o.append(b);
  }
}

function drawAbilities(walls) {
  const beam = (x, y, a, color, width) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 1200 * Math.cos(a), y + 1200 * Math.sin(a));
    g.stroke();
  };
  g.save();
  for (const b of state.blocks) {
    const c = palette[b.c];
    box(b.x, b.y, size, size, c);
    box(b.x + 3, b.y + 3, size - 6, size - 6, "#14172c");
    for (let i = 0; i < 4; i++)
      box(b.x + 7, b.y + 7 + i * 9, size - 14, 4, c + "88");
    box(b.x, b.y + size - 4, (size * b.life) / 600, 4, "white");
  }
  if (me.slot === 4 && me.stock && me.hp > 0 && state.phase === "fight") {
    const b = placement(mouse.x, mouse.y, walls, state.blocks, state.players);
    if (b) {
      box(b.x, b.y, size, size, "#52ffbc66");
      g.strokeStyle = "#52ffbc";
      g.lineWidth = 2;
      g.strokeRect(b.x, b.y, size, size);
    } else {
      g.strokeStyle = "#ff6988";
      g.strokeRect(mouse.x - size / 2, mouse.y - size / 2, size, size);
    }
  }
  g.setLineDash([9, 6]);
  for (const p of state.players)
    if (p.aiming && p.hp > 0) {
      beam(p.x, p.y, p.id === id ? aimAngle() : p.a, palette[p.c], 2);
    }
  g.setLineDash([]);
  for (const e of state.effects) {
    g.globalAlpha = e.life / 14;
    if (e.kind === "beam") {
      beam(e.x, e.y, e.a, palette[e.c] + "55", 24);
      beam(e.x, e.y, e.a, palette[e.c], 10);
      beam(e.x, e.y, e.a, "white", 4);
    } else {
      g.fillStyle = "#ff7a4466";
      g.strokeStyle = "#ffdf72";
      g.lineWidth = 5;
      g.beginPath();
      g.arc(e.x, e.y, e.radius * (1 - e.life / 19), 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  }
  g.restore();
}
