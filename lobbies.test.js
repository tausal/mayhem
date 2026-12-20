const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const WebSocket = require("ws");
const Standings = require("./standings");
const { Room } = require("./room");

function room(id = 1) {
  let serial = 100 * id;
  return new Room(id, "Room " + id, new Standings(), () => ++serial);
}

test("a room tracks its own host, capacity and phase", () => {
  const r = room();
  assert.ok(r.empty);
  r.add(1, "Ana", 0);
  assert.equal(r.host(), 1);
  assert.ok(r.open);
  for (let i = 0; i < 7; i++) r.bot();
  assert.ok(r.full);
  assert.equal(r.add(2, "Late", 0), false);
  assert.ok(!r.open);
});

test("the next human becomes host and bots leave with the last human", () => {
  const r = room();
  r.add(1, "Ana", 0);
  r.add(2, "Ben", 1);
  r.bot();
  r.leave(1);
  assert.equal(r.host(), 2);
  r.leave(2);
  assert.ok(r.empty);
  assert.equal(r.players.length, 0);
});

test("two rooms run separate matches", () => {
  const a = room(1),
    b = room(2);
  a.add(1, "Ana", 0);
  a.add(2, "Ben", 1);
  b.add(3, "Cy", 0);
  a.handle(1, { type: "map", index: 2 });
  a.handle(1, { type: "start" });
  assert.equal(a.phase, "ready");
  assert.equal(a.arenaIndex, 2);
  assert.equal(b.phase, "lobby");
  assert.equal(b.selected, 0);
  // Only the host of a room can start it, and only from inside it.
  b.handle(1, { type: "start" });
  assert.equal(b.phase, "lobby");
  for (let i = 0; i < 150; i++) a.tick(), b.tick();
  assert.equal(a.phase, "fight");
  assert.equal(b.phase, "lobby");
  assert.ok(!a.summary().open);
  assert.equal(a.summary().players, 2);
});

test("three pilots start at the spread-out seats for that round", () => {
  const { seats } = require("./maps");
  const r = room();
  r.add(1, "Ana", 0);
  r.add(2, "Ben", 1);
  r.add(3, "Cy", 2);
  r.startMatch();
  assert.deepEqual(
    r.players.map((p) => [p.x, p.y]),
    seats(3, 1),
  );
});

test("a match stays playable after a guest leaves mid-round", () => {
  const r = room();
  r.add(1, "Ana", 0);
  r.add(2, "Ben", 1);
  r.add(3, "Cy", 2);
  r.startMatch();
  for (let i = 0; i < 200; i++) r.tick();
  r.leave(3);
  assert.equal(r.phase, "fight");
  assert.equal(r.players.length, 2);
  r.leave(2);
  assert.equal(r.phase, "lobby");
});

// End to end: real server, real sockets.
function startServer() {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = spawn(process.execPath, ["server.js"], {
    cwd: __dirname,
    env: { ...process.env, PORT: String(port) },
  });
  return new Promise((resolve, reject) => {
    proc.stdout.on("data", (d) => {
      if (String(d).includes("Host:")) resolve({ proc, port });
    });
    proc.on("exit", (code) => reject(new Error("server exited " + code)));
  });
}
function client(port) {
  const s = new WebSocket("ws://localhost:" + port + "/socket");
  s.inbox = [];
  s.on("message", (d) => s.inbox.push(JSON.parse(d)));
  s.until = (check, ms = 2000) =>
    new Promise((resolve, reject) => {
      const started = Date.now();
      const poll = () => {
        const hit = s.inbox.findLast(check);
        if (hit) return resolve(hit);
        if (Date.now() - started > ms) return reject(new Error("timed out"));
        setTimeout(poll, 20);
      };
      poll();
    });
  s.say = (m) => s.send(JSON.stringify(m));
  return new Promise((resolve) => s.on("open", () => resolve(s)));
}

test("pilots create, browse and join separate lobbies", async (t) => {
  const { proc, port } = await startServer();
  t.after(() => proc.kill());
  const [ana, ben, cy, dee] = await Promise.all(
    [1, 2, 3, 4].map(() => client(port)),
  );
  t.after(() => [ana, ben, cy, dee].forEach((s) => s.close()));

  ana.say({ type: "create", name: "Ana", c: 0, title: "Ana's arena" });
  ben.say({ type: "create", name: "Ben", c: 0 });
  const both = await cy.until((m) => m.lobbies?.length === 2);
  const names = both.lobbies.map((l) => l.name).sort();
  assert.deepEqual(names, ["Ana's arena", "Ben's lobby"]);

  const anas = both.lobbies.find((l) => l.host === "Ana");
  cy.say({ type: "join", room: anas.id, name: "Cy", c: 0 });
  const inRoom = await cy.until((m) => m.players?.length === 2);
  assert.equal(inRoom.roomName, "Ana's arena");
  assert.deepEqual(inRoom.players.map((p) => p.name), ["Ana", "Cy"]);
  // Cy asked for Ana's color, so the room gave Cy a free one.
  assert.notEqual(inRoom.players[0].c, inRoom.players[1].c);

  // Chat stays inside the lobby.
  cy.say({ type: "chat", text: "hi ana" });
  await ana.until((m) => m.chat?.text === "hi ana");
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(!ben.inbox.some((m) => m.chat));

  // Starting Ana's match closes it to newcomers but leaves Ben's open.
  ana.say({ type: "start" });
  const list = await dee.until((m) =>
    m.lobbies?.some((l) => l.host === "Ana" && l.phase !== "lobby"),
  );
  assert.ok(!list.lobbies.find((l) => l.host === "Ana").open);
  assert.ok(list.lobbies.find((l) => l.host === "Ben").open);
  dee.say({ type: "join", room: anas.id, name: "Dee", c: 3 });
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(!dee.inbox.some((m) => m.players));

  // Leaving returns the pilot to the browser; the last human closes the lobby.
  ben.say({ type: "leave" });
  await ben.until((m) => m.room === null);
  const after = await ben.until(
    (m) => m.lobbies && !m.lobbies.some((l) => l.host === "Ben"),
  );
  assert.equal(after.lobbies.length, 1);
});
