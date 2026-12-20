const { laserSeconds, slots, M } = require("./arsenal");
const { maps, blocked, size } = require("./maps");

const Navigation = require("./navigation");

// Seeker tuning: peak blast damage and recharge in 60 Hz ticks (8 seconds).
const seekerDamage = 52;
const seekerRecharge = 8 * 60;
// Gap added to the two radii so a seeker is a fair target to hit.
const interceptMargin = 4;
// A ricochet bolt hits softer after its bounce and fades out quickly, so
// spraying bounces across the arena stops being a free kill.
const bounceDamage = 0.5;
const bounceLife = 40;
// A cannon shell detonated by its pilot, or left to time out, also throws
// shrapnel: small fast fragments that hurt anyone but the shooter.
const shrapnel = { count: 10, speed: 9, life: 24, damage: 9, r: 3 };
class Combat {
  loot = [];
  mines = [];
  effects = [];
  // Hits, blocks, knockouts and explosions since the last snapshot, so
  // clients can show damage numbers, a kill feed and screen shake.
  events = [];
  // Projectiles created mid-step (shrapnel), added to the field next tick.
  pending = [];
  constructor(index, board) {
    this.index = index;
    this.board = board;
  }
  reset(p) {
    Object.assign(p, {
      pickup: null,
      shield: !!p.mods[M.forceField],
      laser: 0,
      blast: 0,
      missile: 0,
      aiming: false,
      heat: 0,
      overheated: false,
      input: {},
      dash: 0,
      burst: 0,
      cd: 0,
    });
  }
  solid(x, y, r) {
    return blocked(this.index, x, y, r);
  }
  step() {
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
    if (attacker?.mods[M.leech] && attacker.hp > 0)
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
          m.slot <= 3 &&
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
    if (m.type === "detonate") {
      for (const s of shots)
        if (s.kind === "shell" && s.id === p.id && !s.gone) {
          s.gone = true;
          this.burst(s, players);
        }
      return;
    }
    if (!Number.isFinite(m.a)) return;
    if (m.type === "missile" && p.mods[M.seeker] && !p.missile) {
      p.missile = seekerRecharge;
      this.launch(p, m.a, "seeker", shots);
    }
    if (m.type !== "click") return;
    if (p.slot === 2 && p.mods[M.laser] && !p.laser) {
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
      // The beam also burns through any enemy seeker on its line.
      for (const s of shots) {
        if (s.kind !== "seeker" || s.gone || s.id === p.id) continue;
        const x = s.x - p.x,
          y = s.y - p.y;
        if (x * dx + y * dy >= 0 && Math.abs(x * dy - y * dx) <= 16)
          this.down(s, p.id);
      }
    }
    if (p.slot === 3 && p.mods[M.cannon] && !p.blast) {
      p.blast = 90;
      this.launch(p, m.a, "shell", shots);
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
    this.nav ??= new Navigation(maps[this.index].walls, size(this.index));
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
  // Shell bursts from a detonation or timeout add shrapnel to the blast.
  burst(s, players) {
    this.impact(s, players);
    for (let i = 0; i < shrapnel.count; i++) {
      const a = (i / shrapnel.count) * Math.PI * 2 + Math.random() * 0.3;
      this.pending.push({
        id: s.id,
        c: s.c,
        x: s.x,
        y: s.y,
        vx: shrapnel.speed * Math.cos(a),
        vy: shrapnel.speed * Math.sin(a),
        r: shrapnel.r,
        b: 0,
        life: shrapnel.life,
        d: shrapnel.damage,
        frag: true,
      });
    }
    return false;
  }
  takePending() {
    const fresh = this.pending;
    this.pending = [];
    return fresh;
  }
  advance(s, players) {
    if (s.gone) return false;
    if (--s.life <= 0)
      return s.kind === "shell" ? this.burst(s, players) : this.impact(s, players);
    if (s.kind === "seeker") this.guide(s, players);
    if (this.solid(s.x + s.vx, s.kind === "seeker" ? s.y + s.vy : s.y, s.r)) {
      if (s.b-- <= 0) return this.impact(s, players);
      s.vx *= -1;
      bounce(s);
    }
    s.x += s.vx;
    if (this.solid(s.x, s.y + s.vy, s.r)) {
      if (s.b-- <= 0) return this.impact(s, players);
      s.vy *= -1;
      bounce(s);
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
        this.hit(p, s.id, s.d, players, s.frag ? "cannon" : "blaster");
        return false;
      }
    }
    return true;
  }
  // Another pilot's bolt, shell or seeker shoots down a seeker on contact.
  // Checks the whole step of relative motion so fast head-on shots can't
  // pass through each other between ticks.
  intercept(shots, players) {
    for (const s of shots) {
      if (s.kind !== "seeker" || s.gone) continue;
      for (const b of shots) {
        if (b === s || b.gone || b.id === s.id) continue;
        if (!crossed(s, b, s.r + b.r + interceptMargin)) continue;
        this.down(s, b.id);
        if (b.kind === "shell") this.impact(b, players);
        if (b.kind === "seeker") this.down(b, s.id);
        // A bolt is spent on the seeker it destroys.
        b.gone = true;
        break;
      }
    }
    return shots.filter((s) => !s.gone);
  }
  down(s, by) {
    s.gone = true;
    this.effects.push({ kind: "pop", x: s.x, y: s.y, c: s.c, life: 14 });
    this.events.push({ kind: "downed", id: s.id, by, x: s.x, y: s.y });
  }
}
function bounce(s) {
  if (s.bounced) return;
  s.bounced = true;
  s.d = Math.round(s.d * bounceDamage);
  s.life = Math.min(s.life, bounceLife);
}

// Did b come within reach of s at any point during the last step?
function crossed(s, b, reach) {
  const rx = b.x - s.x,
    ry = b.y - s.y;
  const dx = b.vx - s.vx,
    dy = b.vy - s.vy;
  const length = dx * dx + dy * dy;
  // Relative position one step ago was (rx - dx, ry - dy).
  const t = length
    ? Math.max(0, Math.min(1, ((rx * dx + ry * dy) / length)))
    : 0;
  const cx = rx - dx * t,
    cy = ry - dy * t;
  return cx * cx + cy * cy <= reach * reach;
}

module.exports = Combat;
