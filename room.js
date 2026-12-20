// One lobby and its match. The server keeps any number of these side by side.
const { upgrades, grant, M } = require("./arsenal");
const { zoneRadius, closingTicks, distribute, scatter } = require("./round");
const { dropLoot, collectLoot } = require("./loot");
const steer = require("./movement");
const Combat = require("./combat");
const { maps, seats, center, mapForRound } = require("./maps");

const capacity = 8;
// Match settings the host can pick from in the lobby. The middle value of
// each list is the default.
const choices = {
  wins: [2, 3, 5],
  seconds: [45, 60, 90],
  mines: [0, 3, 5, 8],
};
// The lobby's map picker uses this index for a random arena.
const randomArena = -1;
// Blaster heat: every trigger pull adds heat and it bleeds off each tick.
// At the limit the blaster locks until it cools back down to resume.
const heat = {
  shot: 16,
  split: 20,
  cool: 0.35,
  lockedCool: 0.8,
  limit: 100,
  resume: 40,
};
// Seconds a dropped pilot's ship waits mid-match for them to reconnect.
const graceTicks = 60 * 60;
const botNames = ["Nova", "Orbit", "Bolt", "Jinx", "Flare", "Echo", "Blitz", "Flux"];
const choose = (a) => a[Math.floor(Math.random() * a.length)];

class Room {
  players = [];
  shots = [];
  phase = "lobby";
  round = 0;
  ticks = 0;
  winner = "";
  ring = 0;
  frame = 0;
  selected = 0;
  wins = 3;
  seconds = 60;
  mineCount = 5;
  randomUpgrades = false;
  rotate = false;
  arenaIndex = 0;
  // Private per-pilot data that must never reach snapshots.
  owners = new Map(); // pilot id -> browser id
  watchers = new Map(); // socket pilot id -> { name, c, browserId }

  constructor(id, name, board, nextId) {
    this.id = id;
    this.name = name;
    this.board = board;
    this.nextId = nextId;
    this.combat = new Combat(0, board);
  }

  host() {
    return this.players.find((p) => !p.bot && !p.offline)?.id;
  }
  // A lobby closes once no humans remain, counting dropped pilots who are
  // still inside their grace period, so everyone can reconnect after an outage.
  get empty() {
    return !this.players.some((p) => !p.bot);
  }
  get full() {
    return this.players.length >= capacity;
  }
  get open() {
    return this.phase === "lobby" && !this.full;
  }
  has(id) {
    return this.players.some((p) => p.id === id);
  }
  watching(id) {
    return this.watchers.has(id);
  }
  // Mid-match, a dropped ship stays for a while so its pilot can reconnect.
  get midMatch() {
    return !["lobby", "end"].includes(this.phase);
  }

  add(id, name, c, bot = false, browserId) {
    const free = Array.from({ length: capacity }, (_, i) => i).filter(
      (i) => !this.players.some((p) => p.c === i),
    );
    if (!free.length) return false;
    this.players.push({
      id,
      name,
      c: free.includes(c) ? c : free[0],
      bot,
      score: 0,
      slot: 1,
      mods: Array(upgrades.length).fill(0),
      input: {},
    });
    if (browserId) this.owners.set(id, browserId);
    this.board.join(this.players.at(-1), browserId);
    return true;
  }

  disconnect(id) {
    const p = this.players.find((p) => p.id === id);
    if (!p) return this.watchers.delete(id);
    if (!this.midMatch || !this.owners.has(id)) return this.leave(id);
    p.offline = Math.max(1, this.frame);
    p.input = {};
    p.aiming = false;
  }

  // Returns the pilot id a reconnecting browser should take over, if any.
  resume(browserId) {
    for (const p of this.players)
      if (p.offline && this.owners.get(p.id) === browserId) {
        delete p.offline;
        return p.id;
      }
  }

  dropOffline() {
    for (const p of this.players.filter((p) => p.offline)) this.leave(p.id);
  }

  watch(id, name, c, browserId) {
    const color = Number.isInteger(c) && c >= 0 && c < capacity ? c : 0;
    this.watchers.set(id, { name, c: color, browserId });
  }

  // Watchers become players when the next match can include them.
  admit() {
    for (const [id, w] of this.watchers) {
      if (this.full) break;
      this.watchers.delete(id);
      this.add(id, w.name, w.c, false, w.browserId);
    }
  }

  leave(id) {
    if (this.watchers.delete(id) || !this.has(id)) return;
    this.board.leave(id);
    this.owners.delete(id);
    this.players = this.players.filter((p) => p.id !== id);
    if (this.empty) {
      for (const other of this.players) this.board.leave(other.id);
      this.players = [];
      return;
    }
    if (this.players.length < 2) this.toLobby();
    else if (this.phase === "lobby") this.admit();
  }

  toLobby() {
    this.phase = "lobby";
    this.shots = [];
    this.round = 0;
    this.ticks = 0;
    this.players.forEach((p) => (p.score = 0));
    this.dropOffline();
    this.admit();
  }

  bot() {
    const names = botNames.filter(
      (n) => !this.players.some((p) => p.bot && p.name === n),
    );
    if (names.length) this.add(this.nextId(), choose(names), -1, true);
  }

  // Messages from a pilot who is in this room. Returns nothing.
  handle(id, m) {
    const p = this.players.find((p) => p.id === id);
    if (!p) return;
    if (m.type === "input" && [m.x, m.y, m.a].every(Number.isFinite))
      p.input = { ...m, expires: this.frame + 24 };
    if (this.phase === "fight" && m.type !== "input")
      this.combat.action(p, m, this.players, this.shots);
    if (this.phase === "pick" && m.type === "pick") grant(p, m.pick);
    if (this.host() !== id) return;
    if (m.type === "rematch" && this.phase === "end") return this.startMatch();
    if (m.type === "back" && this.phase === "end") this.toLobby();
    if (this.phase !== "lobby") return;
    if (
      m.type === "map" &&
      Number.isInteger(m.index) &&
      (maps[m.index] || m.index === randomArena)
    )
      this.selected = m.index;
    if (m.type === "settings")
      for (const key of ["wins", "seconds", "mines"])
        if (choices[key].includes(m[key]))
          this[key === "mines" ? "mineCount" : key] = m[key];
    if (m.type === "mode" && typeof m.random === "boolean")
      this.randomUpgrades = m.random;
    if (m.type === "rotate" && typeof m.enabled === "boolean")
      this.rotate = m.enabled;
    if (
      m.type === "remove" &&
      this.players.some((p) => p.bot && p.id === m.id)
    )
      this.leave(m.id);
    if (m.type === "bot") this.bot();
    if (m.type === "start") this.startMatch();
  }

  // A random arena is drawn once per match, or each round with rotation on.
  pickArena() {
    if (this.selected !== randomArena)
      return mapForRound(this.selected, this.rotate, this.round + 1);
    const others = maps
      .map((_, i) => i)
      .filter((i) => maps.length < 2 || i !== this.arenaIndex);
    if (this.round === 0 || this.rotate)
      this.randomPick = others[Math.floor(Math.random() * others.length)];
    return this.randomPick;
  }

  startMatch() {
    this.dropOffline();
    this.admit();
    if (this.players.length === 1) this.bot();
    this.board.markPlaying(this.players);
    this.players.forEach((p) => {
      p.score = 0;
      p.mods.fill(0);
      p.slot = 1;
    });
    this.round = 0;
    this.begin();
  }

  begin() {
    this.phase = "ready";
    this.ticks = 150;
    this.arenaIndex = this.pickArena();
    this.combat = new Combat(this.arenaIndex, this.board);
    this.combat.mines = scatter(this.arenaIndex, this.mineCount);
    dropLoot(this.combat, []);
    dropLoot(this.combat, []);
    this.round++;
    this.shots = [];
    this.ring = 0;
    this.winner = "";
    const starts = seats(this.players.length, this.round, this.arenaIndex);
    const [cx, cy] = center(this.arenaIndex);
    this.players.forEach((p, i) => {
      this.combat.reset(p);
      const [x, y] = starts[i],
        max = 100 + 30 * p.mods[M.armor] + 25 * p.mods[M.plating];
      Object.assign(p, {
        x,
        y,
        max,
        hp: max,
        vx: 0,
        vy: 0,
        a: Math.atan2(cy - y, cx - x),
        options: null,
        flash: 0,
      });
    });
  }

  move(p) {
    const { players, shots, combat, ring, ticks } = this;
    const has = (name) => p.mods[M[name]];
    const [cx, cy] = center(this.arenaIndex);
    if (p.input.expires < this.frame) p.input = {};
    let { x = 0, y = 0, a = p.a, fire, dash } = p.input;
    if (p.bot) {
      const dist = (q) => Math.hypot(q.x - p.x, q.y - p.y);
      const q = players
        .filter((q) => q !== p && q.hp > 0)
        .sort((a, b) => dist(a) - dist(b))[0];
      if (!q) return;
      a = Math.atan2(q.y - p.y, q.x - p.x);
      let d = a + Math.sin(ticks / 52 + p.id) * (dist(q) > 275 ? 1 : 2.4);
      if (ring && Math.hypot(p.x - cx, p.y - cy) > ring - 40)
        d = Math.atan2(cy - p.y, cx - p.x);
      x = Math.cos(d);
      y = Math.sin(d);
      fire = Math.random() < 0.08;
      a += Math.random() * 0.36 - 0.18;
      dash = Math.random() < 0.003;
    }
    p.a = a;
    // Quick charge speeds every ability recharge, including dash.
    const recharge = has("quickCharge") ? 1.4 : 1;
    if (p.dash > 0) p.dash = Math.max(0, p.dash - recharge);
    if (p.flash > 0) p.flash--;
    if (has("dash") && dash && !p.dash) {
      p.dash = 150;
      p.burst = 8;
    }
    if (p.burst && !x && !y) {
      x = Math.cos(a);
      y = Math.sin(a);
    }
    const pace =
      (3.6 + 0.52 * has("thrusters")) *
      (has("afterburner") ? 1.25 : 1) *
      (p.bot ? 0.82 : 1);
    steer(p, x, y, pace, (u, v, r) => combat.solid(u, v, r));
    if (ring && Math.hypot(p.x - cx, p.y - cy) > ring) {
      p.hp -= has("stormSuit") ? 0.325 : 0.65;
      if (p.hp <= 0)
        combat.events.push({ kind: "ko", id: p.id, by: null, cause: "zone" });
    }
    if (p.hp > 0 && has("repair") && ticks % 600 === 0)
      p.hp = Math.min(p.max, p.hp + 15);
    if (p.cd > 0) p.cd--;
    for (const key of ["laser", "blast", "missile"])
      if (p[key] > 0) p[key] = Math.max(0, p[key] - recharge);
    p.heat = Math.max(0, p.heat - (p.overheated ? heat.lockedCool : heat.cool));
    if (p.overheated && p.heat <= heat.resume) p.overheated = false;
    if (p.hp <= 0) return;
    if (p.bot) {
      if (has("seeker") && !p.missile && fire)
        combat.action(p, { type: "missile", a }, players, shots);
      p.slot = has("laser") && !p.laser ? 2 : has("cannon") && !p.blast ? 3 : 1;
      if (p.slot !== 1 && fire)
        combat.action(p, { type: "click", a }, players, shots);
      // Bots burst their shell once it is close to someone.
      const close = shots.some(
        (s) =>
          s.kind === "shell" &&
          s.id === p.id &&
          players.some(
            (q) => q !== p && q.hp > 0 && Math.hypot(q.x - s.x, q.y - s.y) < 110,
          ),
      );
      if (close) combat.action(p, { type: "detonate" }, players, shots);
    }
    if (p.slot === 1 && fire && p.cd <= 0 && !p.overheated) {
      p.cd = Math.ceil(17 / (1 + has("rapid") * 0.3));
      const multi = has("split");
      p.heat += (multi ? heat.split : heat.shot) * (has("coolant") ? 0.5 : 1);
      if (p.heat >= heat.limit) {
        p.heat = heat.limit;
        p.overheated = true;
        combat.events.push({ kind: "overheat", id: p.id, x: p.x, y: p.y });
      }
      for (let i = -multi; i <= multi; i++) {
        const angle = a + i * 0.19;
        const velocity = has("fastBolts") ? 12.15 : 9;
        shots.push({
          x: p.x,
          y: p.y,
          vx: velocity * Math.cos(angle),
          vy: velocity * Math.sin(angle),
          id: p.id,
          c: p.c,
          r: 5 + has("mega") * 2,
          b: has("ricochet"),
          life: 150,
          d: 22 + 7 * has("heavy"),
        });
      }
    }
  }

  tick() {
    this.frame++;
    for (const p of this.players)
      if (p.offline && this.frame - p.offline > graceTicks) this.leave(p.id);
    if (this.phase === "lobby" || this.phase === "end") return;
    this.ticks--;
    if (this.phase === "result") this.combat.step();
    if (this.phase === "ready") {
      if (!this.ticks) {
        this.phase = "fight";
        this.ticks = this.seconds * 60;
      }
      return;
    }
    if (this.phase === "result") {
      if (!this.ticks) {
        if (this.players.some((p) => p.score >= this.wins)) {
          this.phase = "end";
          return;
        }
        distribute(this.players, this.randomUpgrades);
        this.phase = this.randomUpgrades ? "reveal" : "pick";
        this.ticks = this.randomUpgrades ? 180 : 720;
      }
      return;
    }
    if (this.phase === "reveal") {
      if (!this.ticks) this.begin();
      return;
    }
    if (this.phase === "pick") {
      if (!this.ticks)
        for (const p of this.players) if (p.options) grant(p, p.options[0]);
      if (this.players.every((p) => !p.options)) this.begin();
      return;
    }
    const { combat, players } = this;
    combat.step();
    this.ring = zoneRadius(this.ticks, this.arenaIndex);
    combat.tickMines(players);
    for (const p of players) if (p.hp > 0) this.move(p);
    for (const p of players) if (p.pickup && !--p.pickup.life) p.pickup = null;
    // More crates every 15 seconds until the zone starts closing.
    const elapsed = this.seconds * 60 - this.ticks;
    if (elapsed % 900 === 0 && elapsed && this.ticks > closingTicks)
      dropLoot(combat, players);
    collectLoot(combat, players);
    this.shots = combat
      .intercept(
        this.shots.filter((s) => combat.advance(s, players)),
        players,
      )
      .concat(combat.takePending());
    const alive = players.filter((p) => p.hp > 0).sort((a, b) => b.hp - a.hp);
    if (alive.length <= 1 || this.ticks <= 0) {
      this.phase = "result";
      this.ticks = 135;
      // Compare health as the HUD shows it so hidden decimals never break a tie.
      const shown = (p) => p && Math.ceil(p.hp);
      if (alive.length && shown(alive[0]) !== shown(alive[1])) {
        alive[0].score++;
        this.board.roundWon(alive[0].id, alive[0].score === this.wins);
        this.winner = alive[0].name;
      }
    }
  }

  // Called once per broadcast; events are handed out exactly once.
  snapshot() {
    const events = this.combat.events;
    this.combat.events = [];
    return {
      events,
      room: this.id,
      roomName: this.name,
      players: this.players,
      phase: this.phase,
      shots: this.shots,
      randomUpgrades: this.randomUpgrades,
      mines: this.combat.mines,
      loot: this.combat.loot,
      effects: this.combat.effects,
      round: this.round,
      ticks: this.ticks,
      winner: this.winner,
      host: this.host(),
      ring: this.ring,
      selected: this.selected,
      wins: this.wins,
      seconds: this.seconds,
      mineCount: this.mineCount,
      rotate: this.rotate,
      arenaIndex: this.arenaIndex,
    };
  }

  // What the lobby browser shows to pilots who have not joined a room.
  summary() {
    const host = this.players.find((p) => p.id === this.host());
    return {
      id: this.id,
      name: this.name,
      host: host?.name ?? "",
      c: host?.c ?? 0,
      players: this.players.length,
      watchers: this.watchers.size,
      capacity,
      phase: this.phase,
      round: this.round,
      map: maps[this.selected]?.name ?? "Random arena",
      open: this.open,
    };
  }
}

module.exports = { Room, capacity, choices, randomArena, graceTicks, heat };
