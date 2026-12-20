const http = require("http"),
  fs = require("fs"),
  os = require("os"),
  { WebSocketServer } = require("ws");
const Standings = require("./standings");
const { maps } = require("./maps");
const { Room, choices } = require("./room");
const board = new Standings();
const port = Number(process.env.PORT) || 3000;
const addresses = Object.values(os.networkInterfaces())
  .flat()
  .filter((i) => i.family === "IPv4" && !i.internal)
  .map((i) => "http://" + i.address + ":" + port);
const files = {
  "/": "index.html",
  "/arsenal.js": "arsenal.js",
  "/touch.js": "touch.js",
  "/game.js": "game.js",
  "/feel.js": "feel.js",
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
  // A missing file must not crash the server for everyone in the match.
  fs.createReadStream(__dirname + "/" + file)
    .on("error", () => {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    })
    .pipe(res);
});
const ws = new WebSocketServer({ server, maxPayload: 1024 });
server.listen(port, "0.0.0.0", () =>
  console.log("Host: http://localhost:" + port, "Friends:", addresses),
);

// Lobbies by id. A lobby closes as soon as its last human leaves.
const rooms = new Map();
const maxRooms = 24;
let serial = 0,
  roomSerial = 0,
  frame = 0,
  shotSerial = 0;
const nextId = () => ++serial;
const clean = (text, length) =>
  String(text ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, " ")
    .trim()
    .slice(0, length);
// The room a pilot plays in or watches.
const roomOf = (id) =>
  [...rooms.values()].find((r) => r.has(id) || r.watching(id));
const lobbies = () =>
  [...rooms.values()].filter((r) => !r.empty).map((r) => r.summary());

function leaveRoom(s) {
  const room = roomOf(s.pilotId);
  if (!room) return;
  room.leave(s.pilotId);
  closeIfEmpty(room);
  backToBrowser(s);
}

function backToBrowser(s) {
  if (s.readyState === 1) s.send(JSON.stringify({ room: null }));
  sendLobbies(s);
}

// A lobby with no connected humans closes and its watchers return to the list.
function closeIfEmpty(room) {
  if (!room.empty) return;
  const watchers = [...room.watchers.keys()];
  for (const id of watchers) room.leave(id);
  for (const p of [...room.players]) room.leave(p.id);
  rooms.delete(room.id);
  for (const s of ws.clients)
    if (watchers.includes(s.pilotId)) backToBrowser(s);
}

function sendLobbies(s) {
  if (s.readyState !== 1) return;
  s.lobbyList = JSON.stringify({ lobbies: lobbies() });
  s.send(s.lobbyList);
}

const browserIdOf = (m) =>
  typeof m.browserId === "string" && /^[a-f0-9]{32}$/.test(m.browserId)
    ? m.browserId
    : undefined;

function enterRoom(s, room, m) {
  const id = s.pilotId;
  const name = clean(m.name, 14) || "Pilot " + id;
  return room.add(id, name, m.c, false, browserIdOf(m));
}

function watchRoom(s, room, m) {
  const id = s.pilotId;
  room.watch(id, clean(m.name, 14) || "Pilot " + id, m.c, browserIdOf(m));
}

// A reconnecting browser takes back the ship it left mid-match.
function resume(s, m) {
  const browserId = browserIdOf(m);
  if (!browserId) return;
  for (const room of rooms.values()) {
    const id = room.resume(browserId);
    if (!id) continue;
    s.pilotId = id;
    s.send(JSON.stringify({ id, maps, addresses, choices, resumed: true }));
    return;
  }
}

ws.on("connection", (s) => {
  s.pilotId = nextId();
  let nextChat = 0;
  s.send(JSON.stringify({ id: s.pilotId, maps, addresses, choices }));
  sendLobbies(s);
  s.on("close", () => {
    const room = roomOf(s.pilotId);
    if (!room) return;
    room.disconnect(s.pilotId);
    closeIfEmpty(room);
  });
  s.on("message", (raw) => {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    const id = s.pilotId;
    const room = roomOf(id);
    if (!room) {
      if (m.type === "create" && rooms.size < maxRooms) {
        const fresh = new Room(++roomSerial, "", board, nextId);
        if (!enterRoom(s, fresh, m)) return;
        fresh.name =
          clean(m.title, 24) || fresh.players[0].name + "'s lobby";
        rooms.set(fresh.id, fresh);
      }
      const target = rooms.get(m.room);
      if (m.type === "join" && target?.open && !target.empty)
        enterRoom(s, target, m);
      if (m.type === "watch" && target && !target.empty && !target.open)
        watchRoom(s, target, m);
      if (m.type === "resume") resume(s, m);
      return;
    }
    if (m.type === "leave") return leaveRoom(s);
    if (m.type === "chat") {
      const p =
        room.players.find((p) => p.id === id) ?? room.watchers.get(id);
      if (typeof m.text !== "string" || performance.now() < nextChat) return;
      const text = clean(m.text, 160);
      if (!text) return;
      nextChat = performance.now() + 650;
      const packet = JSON.stringify({
        chat: { name: p.name, c: p.c, id, text },
      });
      for (const peer of ws.clients)
        if (
          peer.readyState === 1 &&
          (room.has(peer.pilotId) || room.watching(peer.pilotId))
        )
          peer.send(packet);
      return;
    }
    room.handle(id, m);
  });
});

// Schedule against elapsed time so fractional milliseconds don't shorten rounds.
const stepMs = 1000 / 60;
let nextStep = performance.now() + stepMs;
function runStep() {
  const now = performance.now();
  if (now < nextStep) {
    setTimeout(runStep, nextStep - now);
    return;
  }
  nextStep = Math.max(now, nextStep + stepMs);
  setTimeout(runStep, nextStep - now);
  frame++;
  for (const room of [...rooms.values()]) {
    room.tick();
    closeIfEmpty(room);
  }
  broadcast();
}

function broadcast() {
  const ready = [...ws.clients].filter(
    (s) => s.readyState === 1 && s.bufferedAmount < 50000,
  );
  let standings;
  for (const s of ready)
    if (s.boardVersion !== board.version) {
      standings ??= JSON.stringify({ standings: board.ranked() });
      s.send(standings);
      s.boardVersion = board.version;
    }
  // Each room's snapshot is serialized once and sent only to its own pilots.
  const members = new Map();
  for (const room of rooms.values()) {
    if (frame % (room.phase === "fight" ? 2 : 6)) continue;
    for (const shot of room.shots) shot.uid ??= ++shotSerial;
    const snapshot = JSON.stringify(room.snapshot(), (k, v) =>
      k === "input" ? undefined : v,
    );
    for (const p of room.players) members.set(p.id, snapshot);
    for (const id of room.watchers.keys()) members.set(id, snapshot);
  }
  for (const s of ready) {
    const snapshot = members.get(s.pilotId);
    if (snapshot) s.send(snapshot);
  }
  // Pilots outside a room see the lobby browser, refreshed when it changes.
  if (frame % 15) return;
  const list = JSON.stringify({ lobbies: lobbies() });
  for (const s of ready)
    if (!roomOf(s.pilotId) && s.lobbyList !== list) {
      s.send(list);
      s.lobbyList = list;
    }
}
setTimeout(runStep, stepMs);
