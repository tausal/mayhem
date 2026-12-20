const { laserSeconds, placement, slots, covers } = require("./arsenal");
const { maps, blocked } = require("./maps");

const Navigation = require("./navigation");

// Seeker tuning: peak blast damage and recharge in 60 Hz ticks (8 seconds).
const seekerDamage = 52;
const seekerRecharge = 8 * 60;
class Combat {
  loot = [];
  mines = [];
  blocks = [];
  effects = [];
  // Hits, blocks, knockouts and explosions since the last snapshot, so
  // clients can show damage numbers, a kill feed and screen shake.
  events = [];
  constructor(index, board) {
    this.index = index;
    this.board = board;
  }
  reset(p) {
    Object.assign(p, {
      pickup: null,
      shield: !!p.mods[14],
      laser: 0,
      blast: 0,
      missile: 0,
      aiming: false,
      stock: 3,
      input: {},
      dash: 0,
      burst: 0,
      cd: 0,
    });
  }
  solid(x, y, r) {
    return (
      blocked(this.index, x, y, r) ||
      this.blocks.some((b) => covers(b, x, y, r))
    );
  }
  step() {
    this.blocks = this.blocks.filter((b) => --b.life > 0);
    this.effects = this.effects.filter((e) => --e.life > 0);
  }
  arm(mine, owner) {
    if (mine.fuse) return;
    mine.owner = owner;
    mine.fuse = 30;
  }
  tickMines(players) {
    this.mines = this.mines.filter((m) => {
      if (!m.fuse || --m.fuse > 0) return true;
      const radius = 120;
      this.effects.push({ kind: "blast", x: m.x, y: m.y, radius, life: 14 });
      this.events.push({ kind: "boom", x: m.x, y: m.y, radius });
      for (const p of players) {
        const d = Math.hypot(p.x - m.x, p.y - m.y);
        if (d <= radius)
          this.hit(
            p,
            p.id === m.owner ? null : m.owner,
            Math.round(65 - (40 * d) / radius),
            players,
            "mine",
          );
      }
      return false;
    });
  }
  hit(p, owner, damage, players, cause = "blaster") {
    if (p.hp <= 0 || p.id === owner) return;
    if (p.shield) {
      p.shield = false;
      this.events.push({ kind: "block", id: p.id, x: p.x, y: p.y });
      return;
    }
    const attacker = players.find((q) => q.id === owner);
    if (attacker?.mods[15] && attacker.hp > 0)
      attacker.hp = Math.min(attacker.max, attacker.hp + 5);
    p.hp -= damage;
    p.flash = 5;
    this.events.push({ kind: "hit", id: p.id, by: owner, damage, x: p.x, y: p.y });
    if (p.hp > 0) return;
    this.events.push({ kind: "ko", id: p.id, by: owner, cause });
    if (owner !== null) this.board.knockout(owner);
  }
  action(p, m, players, shots) {
    if (p.hp <= 0) return;
    if (m.type === "equip") {
      if (
        m.slot === 1 ||
        (Number.isInteger(m.slot) &&
          m.slot >= 2 &&
          m.slot <= 4 &&
          p.mods[slots[m.slot]])
      ) {
        p.slot = m.slot;
        p.aiming = false;
      }
      return;
    }
    if (m.type === "cancel") {
      p.aiming = false;
      return;
    }
    if (!Number.isFinite(m.a)) return;
    if (m.type === "missile" && p.mods[10] && !p.missile) {
      p.missile = seekerRecharge;
      this.launch(p, m.a, "seeker", shots);
    }
    if (m.type !== "click") return;
    if (p.slot === 2 && p.mods[8] && !p.laser) {
      if (!p.aiming) {
        p.aiming = true;
        return;
      }
      p.aiming = false;
      p.laser = laserSeconds * 60;
      const dx = Math.cos(m.a),
        dy = Math.sin(m.a);
      this.effects.push({
        kind: "beam",
        x: p.x,
        y: p.y,
        a: m.a,
        c: p.c,
        life: 14,
      });
      for (const mine of this.mines) {
        const x = mine.x - p.x,
          y = mine.y - p.y;
        if (x * dx + y * dy >= 0 && Math.abs(x * dy - y * dx) <= 16)
          this.arm(mine, p.id);
      }
      for (const q of players) {
        const x = q.x - p.x,
          y = q.y - p.y;
        if (x * dx + y * dy >= 0 && Math.abs(x * dy - y * dx) <= 20)
          this.hit(q, p.id, 55, players, "laser");
      }
    }
    if (p.slot === 3 && p.mods[9] && !p.blast) {
      p.blast = 90;
      this.launch(p, m.a, "shell", shots);
    }
    if (p.slot === 4 && p.mods[11] && p.stock) {
      const pos = placement(
        m.x,
        m.y,
        maps[this.index].walls,
        this.blocks,
        players,
        [...this.mines, ...this.loot],
      );
      if (pos) {
        this.blocks.push({ ...pos, c: p.c, life: 600 });
        if (!--p.stock) p.slot = 1;
      }
    }
  }
  launch(p, a, kind, shots) {
    const speed = kind === "shell" ? 7 : 5;
    shots.push({
      kind,
      id: p.id,
      c: p.c,
      x: p.x,
      y: p.y,
      vx: speed * Math.cos(a),
      vy: speed * Math.sin(a),
      life: kind === "shell" ? 150 : 180,
      r: 7,
      b: 0,
    });
  }
  guide(s, players) {
    const distance = (p) => Math.hypot(p.x - s.x, p.y - s.y);
    const q = players
      .filter((p) => p.id !== s.id && p.hp > 0)
      .sort((a, b) => distance(a) - distance(b))[0];
    if (!q) return;
    if (
      !this.nav ||
      this.nav.blocks.length !== this.blocks.length ||
      this.blocks.some((b, i) => b !== this.nav.blocks[i])
    )
      this.nav = new Navigation(maps[this.index].walls, this.blocks);
    this.nav.steer(s, q);
  }
  impact(s, players) {
    if (s.kind) {
      const radius = s.kind === "seeker" ? 94 : 110;
      this.effects.push({ kind: "blast", x: s.x, y: s.y, radius, life: 14 });
      this.events.push({ kind: "boom", x: s.x, y: s.y, radius });
      for (const q of players) {
        const d = Math.hypot(q.x - s.x, q.y - s.y);
        if (d <= radius)
          this.hit(
            q,
            s.id,
            Math.round(
              (s.kind === "seeker" ? seekerDamage : 46) *
                (1 - (0.75 * d) / radius),
            ),
            players,
            s.kind === "shell" ? "cannon" : "seeker",
          );
      }
    }
    return false;
  }
  advance(s, players) {
    if (--s.life <= 0) return this.impact(s, players);
    if (s.kind === "seeker") this.guide(s, players);
    if (this.solid(s.x + s.vx, s.kind === "seeker" ? s.y + s.vy : s.y, s.r)) {
      if (s.b-- <= 0) return this.impact(s, players);
      s.vx *= -1;
    }
    s.x += s.vx;
    if (this.solid(s.x, s.y + s.vy, s.r)) {
      if (s.b-- <= 0) return this.impact(s, players);
      s.vy *= -1;
    }
    s.y += s.vy;
    for (const mine of this.mines) {
      if (!mine.fuse && Math.hypot(mine.x - s.x, mine.y - s.y) <= 12 + s.r) {
        this.arm(mine, s.id);
        return this.impact(s, players);
      }
    }
    for (const p of players) {
      if (
        p.hp > 0 &&
        p.id !== s.id &&
        Math.hypot(p.x - s.x, p.y - s.y) < 16 + s.r
      ) {
        if (s.kind) return this.impact(s, players);
        this.hit(p, s.id, s.d, players);
        return false;
      }
    }
    return true;
  }
}
module.exports = Combat;
