const $ = (id) => document.getElementById(id);
const { upgrades, M, permanent } = Arsenal;
// Arena size in world units. Larger arenas are drawn scaled to fit.
const arenaSize = (index) => maps?.[index]?.size ?? [1000, 600];
// True while one of your cannon shells is still flying.
const shellInFlight = () =>
  state?.shots.some((s) => s.kind === "shell" && s.id === id);
// Abilities show "Touch" instead of a key on touch screens.
const isAbility = (i) => i >= M.dash && i < permanent;
let stickX = 0,
  stickY = 0,
  stickAngle = null,
  touchMode = false;
let previousFrame,
  receivedAt = 0,
  lastPaint = 0;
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
// The server resets flash on every weapon or mine hit, but not for zone damage,
// so a rising flash marks a real hit without firing every frame in the red zone.
const struck = (now, before) => now.flash > (before.flash || 0);
const knockedOut = (now, before) => now.hp <= 0 && before.hp > 0;
function connect() {
  socket = new WebSocket(location.origin.replace(/^http/, "ws") + "/socket");
  socket.onclose = () => {
    $("status").className = "";
    $("status").textContent = "Reconnecting";
    lobbyList = [];
    exitRoom();
    $("join").disabled = true;
    setTimeout(connect, 1300);
  };
  socket.onmessage = (e) => {
    const s = JSON.parse(e.data);
    if (s.chat) {
      receiveChat(s.chat);
      return;
    }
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
      choices = s.choices ?? {};
      buildMaps();
      $("status").className = "on";
      $("status").textContent = "Connected";
      // Ask to take back a ship this browser left mid-match.
      if (!s.resumed) send("resume", { browserId: pilotBrowserId() });
      home();
      return;
    }
    if (s.lobbies) {
      lobbyList = s.lobbies;
      if (!state) renderLobbies();
      return;
    }
    // The server confirms we left a lobby; go back to the lobby browser.
    if (!s.players) {
      if (s.room === null) exitRoom();
      return;
    }
    // Watchers get a stand-in ship with no hull so the spectating view applies.
    const p = s.players.find((p) => p.id === id) ?? spectator(s.arenaIndex);
    if (s.phase === "fight" && state?.phase === "fight")
      for (const q of s.players) {
        const old = state.players.find((t) => t.id === q.id);
        if (old && (struck(q, old) || knockedOut(q, old)))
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
      if (["pick", "reveal", "ready", "end"].includes(s.phase))
        $("chat").close();
      if (["ready", "pick", "reveal"].includes(s.phase)) $("board").close();
      sparks = [];
      clearFeel();
      tone(s.phase === "fight" ? 980 : 540, 0.25);
      fire = false;
    }
    if (
      s.phase === "fight" &&
      s.mines.some(
        (m) =>
          m.fuse &&
          state?.mines.some(
            (old) => old.x === m.x && old.y === m.y && !old.fuse,
          ),
      )
    )
      sfx.armed();
    if (me && !me.spectator) {
      if (p.laser > me.laser) sfx.laser();
      if (p.blast > me.blast) sfx.cannon();
      if (p.missile > me.missile) sfx.seeker();
      if (p.cd > me.cd) sfx.blaster();
    }
    if (s.events?.length) handleEvents(s.events, s.players);
    previousFrame =
      s.phase === "fight" && state?.phase === "fight" ? state : null;
    receivedAt = performance.now();
    if (me && !p) resetChat();
    if (Boolean(me) !== Boolean(p) && $("chat").open) $("chat").close();
    if (p?.pickup && (!me?.pickup || p.pickup.life > me.pickup.life))
      sfx.pickup();
    state = s;
    me = p;
    const playing = !!me && s.phase !== "lobby";
    const locked = playing && ["ready", "fight"].includes(s.phase);
    if (locked && !document.documentElement.classList.contains("fighting"))
      scrollTo(0, 0);
    document.documentElement.classList.toggle("fighting", locked);
    $("home").hidden = playing;
    $("play").hidden = !playing;
    if (touchMode) updateTouch(playing);
    if (!playing) lobby();
    else draw();
  };
}
let standings = [],
  lobbyList = [],
  choices = {};
function spectator(index) {
  const [w, h] = arenaSize(index);
  return {
    id,
    spectator: true,
    hp: 0,
    max: 0,
    x: w / 2,
    y: h / 2,
    slot: 1,
    heat: 0,
    mods: upgrades.map(() => 0),
    options: null,
    reward: null,
  };
}
// Leave the current room view, whether we left, it closed or we disconnected.
function exitRoom() {
  clearControls();
  resetChat();
  document.documentElement.classList.remove("fighting");
  state = me = previousFrame = null;
  lastRoom = lastOverlay = "";
  if (touchMode) updateTouch(false);
  home();
}
// The home screen before joining: player setup plus the lobby browser.
function home() {
  if (!maps) return;
  $("home").hidden = false;
  $("play").hidden = true;
  $("room").hidden = $("mapPanel").hidden = true;
  $("setup").hidden = $("lobbies").hidden = $("guide").hidden = false;
  $("heading").textContent = "Player setup";
  $("count").textContent = "";
  $("join").disabled = socket?.readyState !== 1;
  swatches();
  renderLobbies();
}
function renderLobbies() {
  const list = $("lobbyList");
  $("lobbyCount").textContent = lobbyList.length
    ? lobbyList.length + (lobbyList.length === 1 ? " lobby" : " lobbies")
    : "";
  if (!lobbyList.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent =
      "No lobbies yet. Create one and your friends will see it here.";
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...lobbyList.map((l) => {
      const row = document.createElement("div");
      row.className = "lobby";
      const icon = document.createElement("canvas");
      icon.width = 52;
      icon.height = 30;
      ship(icon.getContext("2d"), 30, 15, 0, l.c, 2);
      const info = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = l.name;
      const detail = document.createElement("small");
      detail.textContent = [
        "Host " + l.host,
        l.players + " / " + l.capacity,
        l.watchers ? l.watchers + " watching" : "",
        l.phase === "lobby" ? l.map : "In match · Round " + l.round,
      ]
        .filter(Boolean)
        .join(" · ");
      info.append(title, detail);
      const join = document.createElement("button");
      join.type = "button";
      // Lobbies mid-match or full can be watched; watchers join the next match.
      join.textContent = l.open ? "Join" : "Watch";
      if (!l.open) join.className = "watch";
      join.title = l.open ? "" : "Watch now and join the next match";
      join.onclick = () => {
        if (!$("setup").reportValidity()) return;
        send(l.open ? "join" : "watch", { room: l.id, ...pilot() });
      };
      row.append(icon, info, join);
      return row;
    }),
  );
}
function renderScores(container) {
  if (!standings.length) {
    container.textContent = "Join a lobby to start a session.";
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
  clearControls();
  $("board").showModal();
};
$("dismiss").onclick = () => $("board").close();
connect();
function swatches() {
  const used = (state?.players ?? []).map((p) => p.c);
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
      const [w, h] = arenaSize(index);
      ctx.scale(500 / w, 300 / h);
      ctx.fillStyle = map.colors[0];
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = map.colors[1];
      for (let i = 0; i < w; i += 80) {
        ctx.fillRect(i, 0, 5, h);
        ctx.fillRect(0, i, w, 5);
      }
      ctx.fillStyle = map.colors[4];
      for (const wall of map.walls) ctx.fillRect(...wall);
      const best = document.createElement("small");
      best.textContent = map.best;
      button.append(canvas, map.name, best);
      button.dataset.index = index;
      button.onclick = () => send("map", { index });
      return button;
    }),
    randomMapButton(),
  );
}
// Shown to pilots two or more rounds behind the leader.
function underdogNote() {
  const note = document.createElement("p");
  note.className = "underdog";
  note.textContent =
    "Underdog bonus next round: " + upgrades[me.underdog][0];
  return note;
}
function randomMapButton() {
  const button = document.createElement("button");
  const canvas = document.createElement("canvas");
  canvas.width = 500;
  canvas.height = 300;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#15172a";
  ctx.fillRect(0, 0, 500, 300);
  ctx.fillStyle = "#ffdb46";
  ctx.font = "bold 190px Arial";
  ctx.textAlign = "center";
  ctx.fillText("?", 250, 220);
  const best = document.createElement("small");
  best.textContent = "Any";
  button.append(canvas, "Random", best);
  button.dataset.index = -1;
  button.onclick = () => send("map", { index: -1 });
  return button;
}
// Host match settings: first to N wins, round length and mines per round.
function renderSettings() {
  const labels = {
    wins: (n) => n,
    seconds: (n) => n + "s",
    mines: (n) => (n ? n : "None"),
  };
  const current = {
    wins: state.wins,
    seconds: state.seconds,
    mines: state.mineCount,
  };
  for (const row of $("match").querySelectorAll("[data-key]")) {
    const key = row.dataset.key;
    row.replaceChildren(
      ...(choices[key] ?? []).map((value) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = labels[key](value);
        b.setAttribute("aria-pressed", value === current[key]);
        b.onclick = () => send("settings", { [key]: value });
        return b;
      }),
    );
  }
  $("match").disabled = state.host !== id;
}
$("classic").onclick = () => send("mode", { random: false });
$("random").onclick = () => send("mode", { random: true });
$("rotate").onchange = (e) => send("rotate", { enabled: e.target.checked });
function lobby() {
  if (!me) return home();
  const { players, host } = state;
  const signature = JSON.stringify([
    state.roomName,
    players.map((p) => p.id),
    state.phase,
    id,
    state.selected,
    state.wins,
    state.seconds,
    state.mineCount,
    state.rotate,
    state.randomUpgrades,
  ]);
  if (signature === lastRoom) return;
  lastRoom = signature;
  lastOverlay = "";
  $("room").hidden = $("mapPanel").hidden = false;
  $("setup").hidden = $("lobbies").hidden = $("guide").hidden = true;
  $("mapRole").textContent =
    host === id
      ? state.rotate
        ? "Pick first map"
        : "Pick a map"
      : "Host selects";
  Array.from($("maps").children).forEach((button, i) => {
    button.disabled = host !== id;
    button.setAttribute(
      "aria-pressed",
      Number(button.dataset.index) === state.selected,
    );
  });
  $("mode").disabled = host !== id;
  $("classic").setAttribute("aria-pressed", !state.randomUpgrades);
  $("random").setAttribute("aria-pressed", state.randomUpgrades);
  $("modeHint").textContent = state.randomUpgrades
    ? "Everyone gets a random upgrade between rounds."
    : "Each player chooses from five upgrades.";
  $("rotate").disabled = host !== id;
  $("rotate").checked = state.rotate;
  const chosen = maps[state.selected];
  $("tip").textContent = chosen
    ? chosen.tip + " Best for " + chosen.best + " pilots."
    : "A surprise arena each match. Turn on rotation for a new one every round.";
  renderSettings();
  $("heading").textContent = state.roomName;
  $("count").textContent = players.length + " / 8 players";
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
  $("wait").textContent = me.spectator
    ? "This lobby is full. You'll join when a spot opens."
    : "Waiting for the host to start…";
}
// getRandomValues also works over plain HTTP on a LAN.
function pilotBrowserId() {
  const key = "mayhem.browserId";
  try {
    let token = localStorage.getItem(key);
    if (!token) {
      token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      localStorage.setItem(key, token);
    }
    return token;
  } catch {
    return undefined;
  }
}
function pilot() {
  return { name: $("name").value, c: color, browserId: pilotBrowserId() };
}
// Submitting the setup form creates a new lobby with this pilot as host.
$("setup").onsubmit = (e) => {
  e.preventDefault();
  send("create", { title: $("lobbyName").value, ...pilot() });
};
for (const type of ["bot", "start", "leave"])
  $(type).onclick = () => send(type);
onkeydown = (e) => {
  if ($("chat").open || $("board").open || !me) return;
  if (e.key === "Enter" && !e.repeat && !e.target.closest("button,input")) {
    e.preventDefault();
    openChat();
    return;
  }
  if (state.phase === "lobby") return;
  if (e.code === "Space") e.preventDefault();
  if (!e.repeat && state.phase === "fight") {
    if (/^Digit[1-3]$/.test(e.code)) {
      fire = false;
      fireUntil = 0;
      send("equip", { slot: Number(e.code.at(-1)) });
    }
    if (e.code === "KeyQ") send("missile", { a: aimAngle() });
    if (e.code === "KeyE") send("detonate");
    if (e.code === "Escape") send("cancel");
  }
  keys[e.code] = true;
  if (!e.repeat && /^Key[WASD]$/.test(e.code)) input(false);
  if (!e.repeat && e.code === "Space") input(true);
};
onkeyup = (e) => {
  keys[e.code] = false;
  if (/^Key[WASD]$/.test(e.code)) input(false);
};
function clearControls() {
  if (touchMode) resetPads();
  aimPointer = null;
  stickAngle = null;
  fireUntil = dashUntil = 0;
  keys = {};
  fire = false;
  input(false);
}
onblur = clearControls;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearControls();
});
function aim(e) {
  stickAngle = null;
  const r = arena.getBoundingClientRect();
  mouse = {
    x: ((e.clientX - r.left) * arena.width) / r.width,
    y: ((e.clientY - r.top) * arena.height) / r.height,
  };
}
let aimPointer = null;
arena.onpointermove = (e) => {
  if (e.pointerType === "mouse" || aimPointer === e.pointerId) aim(e);
};
function aimAngle() {
  return stickAngle ?? Math.atan2(mouse.y - me.y, mouse.x - me.x);
}
$("play").ondragstart = $("play").onselectstart = (e) => e.preventDefault();
arena.oncontextmenu = (e) => e.preventDefault();
arena.onpointerdown = (e) => {
  e.preventDefault();
  if (e.button === 2) {
    send("cancel");
    return;
  }
  if (e.button !== 0 || !me || me.spectator || state.phase !== "fight")
    return;
  if (aimPointer !== null) return;
  aimPointer = e.pointerId;
  arena.setPointerCapture(e.pointerId);
  aim(e);
  send("click", { a: aimAngle(), ...mouse });
  if (me.slot !== 1) return;
  fire = true;
  fireUntil = performance.now() + 55;
  input(false);
};
arena.onlostpointercapture =
  arena.onpointercancel =
  arena.onpointerup =
    (e) => {
      if (e.pointerId === aimPointer) {
        aimPointer = null;
        fire = false;
        input(false);
      }
    };
function input(dash) {
  if (!me || me.spectator || !["fight", "ready"].includes(state.phase))
    return;
  if (dash) dashUntil = performance.now() + 65;
  const down = (k) => (keys["Key" + k] ? 1 : 0);
  send("input", {
    x: stickX + down("D") - down("A"),
    y: stickY + down("S") - down("W"),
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
  const { players, round, ticks, phase, winner, host } = state;
  const { name, colors } = maps[state.arenaIndex];
  arena.style.borderColor = colors[2];
  const seconds = Math.ceil(ticks / 60);
  $("hud").replaceChildren(
    name + " · Round " + round + " · First to " + state.wins,
    ...players.map((p) => {
      const t = document.createElement("span");
      t.style.color = palette[p.c];
      t.textContent =
        p.name + (p.offline ? " (reconnecting)" : "") + " • " + p.score;
      return t;
    }),
    phase === "fight" ? (state.ring ? "Red zone · " : "") + seconds + "s" : "",
  );
  const reload = (t) => (t ? " · " + (t / 60).toFixed(1) + "s" : "");
  const gear = [
    "",
    me.spectator
      ? ""
      : "1 Blaster" +
        (me.overheated
          ? " · Overheated"
          : me.heat >= 1
            ? " · Heat " + Math.round(me.heat) + "%"
            : ""),
    me.mods[M.laser] ? "2 Laser" + reload(me.laser) : "",
    me.mods[M.cannon] ? "3 Cannon" + reload(me.blast) : "",
  ];
  const hints = [
    "",
    "",
    me.laser
      ? "1 to switch back"
      : me.aiming
        ? "Click to fire · Right click to cancel"
        : "Click to aim · Click again to fire",
    shellInFlight() ? "E to burst into shrapnel" : "Click to fire · E to burst",
  ];
  if (!touchMode)
    $("stats").replaceChildren(
      ...[
        me.spectator
          ? "Watching · You'll join the next match"
          : me.hp > 0
            ? "Hull " + Math.ceil(me.hp) + " / " + me.max
            : "Spectating",
        ...gear,
        me.mods[M.seeker] ? "Q Seeker" + reload(me.missile) : "",
        me.mods[M.dash] ? "Space Dash" + reload(me.dash) : "",
        hints[me.slot] ||
          me.mods
            .map((v, i) => (v && !isAbility(i) ? upgrades[i][0] : ""))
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
  if (phase !== "fight") paint(performance.now());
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
  if (phase === "reveal" && me.reward == null) {
    h.textContent = "Next round in " + seconds;
    o.append(h);
    return;
  }
  if (phase === "reveal") {
    const [title, description, key] = upgrades[me.reward];
    h.textContent = "Random upgrade";
    const card = document.createElement("div");
    card.className = "reward";
    const label = document.createElement("strong");
    label.textContent = title;
    const hint = document.createElement("small");
    hint.textContent =
      (touchMode && isAbility(me.reward) ? "Touch" : key) +
      " · Next round in " +
      seconds +
      "s";
    card.append(
      label,
      touchMode ? description.replace(/click/gi, "tap") : description,
      hint,
    );
    o.append(h, card);
    if (me.underdog != null) o.append(underdogNote());
    return;
  }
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
  if (["pick", "reveal"].includes(phase) && me.underdog != null)
    o.append(underdogNote());
  if (phase === "pick" && me.options) {
    const list = document.createElement("div");
    list.className = "choices";
    for (const i of me.options) {
      const b = document.createElement("button");
      b.innerHTML =
        "<small>" +
        (touchMode && isAbility(i) ? "Touch" : upgrades[i][2]) +
        "</small><strong>" +
        upgrades[i][0] +
        "</strong>" +
        (touchMode ? upgrades[i][1].replace(/click/gi, "tap") : upgrades[i][1]);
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
    const actions = document.createElement("div");
    actions.className = "matchActions";
    if (host === id) {
      const replay = document.createElement("button");
      replay.id = "rematch";
      replay.className = "yellow";
      replay.textContent = "Rematch";
      replay.onclick = () => send("rematch");
      actions.append(replay);
    } else {
      const hint = document.createElement("span");
      hint.textContent = me.spectator
        ? "You'll join if the host starts a rematch"
        : "Waiting for the host to rematch";
      actions.append(hint);
    }
    b.textContent =
      host === id ? "Back to lobby" : me.spectator ? "Stop watching" : "Leave match";
    b.onclick = () => send(host === id ? "back" : "leave");
    actions.append(b);
    o.append(actions);
  }
}

// Smooth the 30 Hz network snapshots at the display's refresh rate.
function blend(item, old, t) {
  if (!old) return item;
  const view = {
    ...item,
    x: old.x + (item.x - old.x) * t,
    y: old.y + (item.y - old.y) * t,
  };
  if (item.a !== undefined) {
    const delta = item.a - old.a;
    view.a =
      item.id === id
        ? aimAngle()
        : old.a + Math.atan2(Math.sin(delta), Math.cos(delta)) * t;
  }
  return view;
}
function animate(now) {
  requestAnimationFrame(animate);
  if (me && state.phase === "fight") paint(now);
}
requestAnimationFrame(animate);
function paint(now) {
  const dt = Math.max(0, Math.min(2, (now - lastPaint) * 0.03));
  lastPaint = now;
  // Resize the canvas for this arena; CSS keeps it the same size on screen.
  const [w, h] = arenaSize(state.arenaIndex);
  if (arena.width !== w || arena.height !== h) {
    arena.width = w;
    arena.height = h;
  }
  withShake(dt, () => paintScene(dt, now));
}
function paintScene(dt, now) {
  const t = Math.max(0, Math.min(1, (now - receivedAt) * 0.03));
  const { ring } = state;
  const { walls, colors } = maps[state.arenaIndex];
  const [floor, grid, edge, fill, accent] = colors;
  const players = state.players.map((p) =>
    blend(
      p,
      previousFrame?.players.find((q) => q.id === p.id),
      t,
    ),
  );
  const oldShots = new Map(previousFrame?.shots.map((s) => [s.uid, s]));
  const shots = state.shots.map((s) => blend(s, oldShots.get(s.uid), t));
  const [w, h] = [arena.width, arena.height];
  box(0, 0, w, h, floor);
  for (let i = 0; i < w; i += 40) {
    box(i, 0, 1, h, grid);
    box(0, i, w, 1, grid);
  }
  if (ring) {
    g.fillStyle = "#ff235344";
    g.beginPath();
    g.rect(0, 0, w, h);
    g.arc(w / 2, h / 2, ring, 0, Math.PI * 2);
    g.fill("evenodd");
  }
  for (const [x, y, w, h] of walls) {
    box(x, y + 6, w, h, "#070719");
    box(x, y, w, h, edge);
    box(x + 2, y + 3, w - 4, h - 6, fill);
    box(x, y, w, 3, accent);
  }
  drawMines();
  drawLoot(now);
  drawAbilities(walls, players);
  for (const p of sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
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
      const x = Math.max(52, Math.min(w - 52, p.x)),
        y = p.y < 45 ? p.y + 35 : p.y - 28;
      box(x - 22, y, 44, 4, "#474362");
      box(x - 22, y, (44 * Math.max(0, p.hp)) / p.max, 4, palette[p.c]);
      // Your own blaster heat sits just under your health bar.
      if (p.id === id && p.heat >= 1)
        box(
          x - 22,
          y + 6,
          (44 * p.heat) / 100,
          3,
          p.overheated ? "#ff4d5e" : "#ffb347",
        );
      g.textAlign = "center";
      g.font = "14px Space";
      g.fillStyle = "white";
      g.fillText(
        p.id === id ? "YOU" : p.name + (p.offline ? " ⋯" : ""),
        x,
        y - 4,
        100,
      );
      if (p.pickup) {
        const label = "+ " + upgrades[p.pickup.mod][0],
          cx = Math.max(68, Math.min(w - 68, p.x)),
          cy = p.y > 90 ? p.y - 64 : p.y + 60;
        box(cx - 63, cy - 15, 126, 21, "#081e24");
        g.fillStyle = "#65ffc4";
        g.fillText(label, cx, cy, 120);
      }
    }
}
function drawAbilities(walls, players) {
  const beam = (x, y, a, color, width) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 2000 * Math.cos(a), y + 2000 * Math.sin(a));
    g.stroke();
  };
  g.save();
  g.setLineDash([9, 6]);
  for (const p of players)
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
    } else if (e.kind === "pop") {
      // A downed seeker: a quick ring and four sparks, no blast.
      const grow = 1 - e.life / 14;
      g.strokeStyle = "#ffe888";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(e.x, e.y, 6 + 22 * grow, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4,
          r = 8 + 26 * grow;
        box(e.x + Math.cos(a) * r - 2, e.y + Math.sin(a) * r - 2, 4, 4, palette[e.c]);
      }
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

function drawMines() {
  g.save();
  for (const { x, y, fuse } of state.mines) {
    const color = fuse ? "#ff405e" : "#ffb544";
    if (fuse) {
      g.beginPath();
      g.arc(x, y, 120, 0, 2 * Math.PI);
      g.fillStyle = "#ff294b33";
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.stroke();
      g.beginPath();
      g.arc(x, y, (120 * fuse) / 30, 0, 2 * Math.PI);
      g.stroke();
    }
    g.save();
    g.translate(x, y);
    for (let i = 0; i < 4; i++) {
      box(-3, -15, 6, 30, "#110f25");
      box(-2, -14, 4, 28, color);
      g.rotate(Math.PI / 4);
    }
    g.beginPath();
    g.arc(0, 0, 10, 0, Math.PI * 2);
    g.fillStyle = "#231527";
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.stroke();
    g.shadowBlur = 10;
    g.shadowColor = color;
    box(-4, -4, 8, 8, fuse && fuse % 8 < 4 ? "white" : color);
    g.restore();
  }
  g.restore();
}

function drawLoot(now) {
  g.save();
  g.textAlign = "center";
  g.font = "13px Space";
  for (const item of state.loot) {
    const { x, y, mod } = item;
    const owned = me.mods[mod];
    const color = owned ? "#94a7b0" : "#6dffc1";
    const lift = 2 * Math.sin(now / 300 + x);
    g.shadowColor = color;
    g.shadowBlur = owned ? 0 : 12;
    box(x - 13, y - 10 + lift, 26, 22, color);
    g.shadowBlur = 0;
    box(x - 11, y - 8 + lift, 22, 18, "#124047");
    box(x - 13, y - 4 + lift, 26, 2, color);
    box(x - 4, y - 6 + lift, 8, 7, color);
    box(x - 2, y - 4 + lift, 4, 3, "#14363f");
    box(x - 4, y - 18 + lift, 8, 2, color);
    box(x - 1, y - 21 + lift, 2, 8, color);
    const label = upgrades[mod][0] + (owned ? " ✓" : "");
    const w = g.measureText(label).width + 10;
    box(x - w / 2, y + 15, w, 18, "#071121ed");
    g.fillStyle = color;
    g.fillText(label, x, y + 28);
  }
  g.restore();
}

let toastTimeout,
  lastChat = -Infinity;
function resetChat() {
  $("chat").close();
  clearTimeout(toastTimeout);
  $("message").value = "";
  $("messages").replaceChildren();
  $("chatToast").hidden = true;
  $("chatButton").classList.remove("unread");
}
function openChat() {
  $("chatJoin").hidden = !!me;
  for (const el of $("chat").querySelectorAll(
    "#quiet,#messages,#compose,small",
  ))
    el.hidden = !me;
  if (!me) {
    $("chat").showModal();
    $("goToSetup").focus();
    return;
  }
  clearControls();
  $("chatButton").classList.remove("unread");
  $("chatToast").hidden = true;
  $("chat").showModal();
  $("messages").scrollTop = $("messages").scrollHeight;
  $("message").focus();
}
function receiveChat(msg) {
  const row = document.createElement("div");
  const author = document.createElement("bdi");
  author.style.color = palette[msg.c];
  author.textContent = msg.name + (msg.id === id ? " (you)" : "");
  row.append(author, "  ", msg.text);
  const list = $("messages");
  list.append(row);
  if (list.childElementCount > 60) list.firstChild.remove();
  list.scrollTop = list.scrollHeight;
  if ($("chat").open || $("quiet").getAttribute("aria-pressed") === "true")
    return;
  if (msg.id !== id) $("chatButton").classList.add("unread");
  const toast = $("chatToast");
  toast.replaceChildren(row.cloneNode(true));
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => (toast.hidden = true), 3600);
}
$("chatButton").onclick = openChat;
$("closeChat").onclick = () => $("chat").close();
$("chat").onclose = () => {
  if (document.activeElement === $("chatButton")) $("chatButton").blur();
};
$("goToSetup").onclick = () => {
  $("chat").close();
  $("name").focus();
  $("setup").scrollIntoView({ block: "center" });
};
$("quiet").onclick = () => {
  const muted = $("quiet").getAttribute("aria-pressed") !== "true";
  $("quiet").setAttribute("aria-pressed", muted);
  $("quiet").textContent = muted ? "Unmute alerts" : "Mute alerts";
};
$("compose").onsubmit = (e) => {
  e.preventDefault();
  const text = $("message").value.trim();
  if (!text || performance.now() - lastChat < 700) return;
  lastChat = performance.now();
  send("chat", { text });
  $("message").value = "";
  $("chat").close();
};
