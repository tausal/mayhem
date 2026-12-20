const { placement, slots, covers } = require("./arsenal");
const { maps, blocked } = require("./maps");

class Combat {
  blocks = [];
  effects = [];
  constructor(index, board) {
    this.index = index;
    this.board = board;
  }
  reset(p) {
    Object.assign(p, {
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
  hit(p, owner, damage, players) {
    if (p.hp <= 0 || p.id === owner) return;
    if (p.shield) {
      p.shield = false;
      return;
    }
    const attacker = players.find((q) => q.id === owner);
    if (attacker?.mods[15] && attacker.hp > 0)
      attacker.hp = Math.min(attacker.max, attacker.hp + 5);
    p.hp -= damage;
    p.flash = 5;
    if (p.hp <= 0) this.board.knockout(owner);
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
      p.missile = 420;
      this.launch(p, m.a, "seeker", shots);
    }
    if (m.type !== "click") return;
    if (p.slot === 2 && p.mods[8] && !p.laser) {
      if (!p.aiming) {
        p.aiming = true;
        return;
      }
      p.aiming = false;
      p.laser = 300;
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
      for (const q of players) {
        const x = q.x - p.x,
          y = q.y - p.y;
        if (x * dx + y * dy >= 0 && Math.abs(x * dy - y * dx) <= 20)
          this.hit(q, p.id, 55, players);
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
    const a = Math.atan2(s.vy, s.vx),
      diff = Math.atan2(q.y - s.y, q.x - s.x) - a;
    const angle =
      a +
      Math.max(
        -0.065,
        Math.min(0.065, Math.atan2(Math.sin(diff), Math.cos(diff))),
      );
    s.vx = 5 * Math.cos(angle);
    s.vy = 5 * Math.sin(angle);
  }
  impact(s, players) {
    if (s.kind) {
      const radius = s.kind === "seeker" ? 94 : 110;
      this.effects.push({ kind: "blast", x: s.x, y: s.y, radius, life: 14 });
      for (const q of players) {
        const d = Math.hypot(q.x - s.x, q.y - s.y);
        if (d <= radius)
          this.hit(
            q,
            s.id,
            Math.round(
              (s.kind === "seeker" ? 56 : 46) * (1 - (0.75 * d) / radius),
            ),
            players,
          );
      }
    }
    return false;
  }
  advance(s, players) {
    if (--s.life <= 0) return this.impact(s, players);
    if (s.kind === "seeker") this.guide(s, players);
    if (this.solid(s.x + s.vx, s.y, s.r)) {
      if (s.b-- <= 0) return this.impact(s, players);
      s.vx *= -1;
    }
    s.x += s.vx;
    if (this.solid(s.x, s.y + s.vy, s.r)) {
      if (s.b-- <= 0) return this.impact(s, players);
      s.vy *= -1;
    }
    s.y += s.vy;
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
