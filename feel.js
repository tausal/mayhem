// Combat feedback: sound effects, floating damage numbers, kill feed and
// screen shake. Driven by the events the server attaches to each snapshot.
// Shares globals with game.js (audio, muted, state, id, me, g, palette).

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let shake = 0,
  floaters = [],
  noiseBuffer;

// A pitched blip that slides from one frequency to another.
function sweep(type, from, to, duration, volume = 0.1, delay = 0) {
  if (!audio || muted) return;
  const start = audio.currentTime + delay;
  const osc = audio.createOscillator(),
    gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration);
}

// Filtered white noise for explosions.
function noise(duration, volume, cutoff) {
  if (!audio || muted || volume < 0.01) return;
  if (!noiseBuffer) {
    noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = audio.createBufferSource(),
    filter = audio.createBiquadFilter(),
    gain = audio.createGain();
  src.buffer = noiseBuffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, audio.currentTime);
  filter.frequency.exponentialRampToValueAtTime(
    80,
    audio.currentTime + duration,
  );
  gain.gain.setValueAtTime(volume, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  src.connect(filter).connect(gain).connect(audio.destination);
  src.start();
  src.stop(audio.currentTime + duration);
}

const sfx = {
  blaster: () => sweep("square", 620, 300, 0.06, 0.035),
  laser: () => {
    sweep("sawtooth", 2400, 220, 0.4, 0.05);
    sweep("sine", 1200, 90, 0.4, 0.08);
  },
  cannon: () => {
    sweep("square", 160, 50, 0.22, 0.1);
    noise(0.12, 0.08, 1200);
  },
  seeker: () => sweep("sawtooth", 180, 1100, 0.32, 0.045),
  armed: () => {
    sweep("square", 880, 880, 0.05, 0.05);
    sweep("square", 880, 880, 0.05, 0.05, 0.1);
  },
  boom: (volume) => {
    noise(0.5, 0.3 * volume, 1400);
    sweep("sine", 90, 35, 0.4, 0.25 * volume);
  },
  hurt: () => sweep("triangle", 240, 80, 0.2, 0.14),
  hitConfirm: () => sweep("square", 1500, 1300, 0.04, 0.03),
  block: () => sweep("sine", 700, 1600, 0.14, 0.09),
  knockout: () =>
    [523, 659, 784].forEach((f, i) =>
      sweep("triangle", f, f, 0.12, 0.09, i * 0.07),
    ),
  knockedOut: () =>
    [392, 311, 233].forEach((f, i) =>
      sweep("triangle", f, f * 0.95, 0.16, 0.1, i * 0.09),
    ),
  shotDown: () => {
    sweep("square", 1800, 600, 0.09, 0.05);
    sweep("triangle", 900, 1350, 0.12, 0.07, 0.06);
  },
  seekerLost: () => sweep("sawtooth", 700, 120, 0.25, 0.05),
  overheat: () => {
    noise(0.35, 0.12, 4000);
    sweep("square", 300, 120, 0.3, 0.04);
  },
  pickup: () =>
    [660, 880, 1320].forEach((f, i) =>
      sweep("sine", f, f, 0.08, 0.08, i * 0.05),
    ),
};

const causes = {
  blaster: "Blaster",
  laser: "Laser",
  cannon: "Cannon",
  seeker: "Seeker",
  mine: "Mine",
  zone: "Red zone",
};

function float(x, y, text, color, size = 18) {
  floaters.push({
    x: x + Math.random() * 16 - 8,
    y: y - 22,
    text,
    color,
    size,
    life: 50,
  });
}

function addShake(amount) {
  if (!reducedMotion.matches) shake = Math.min(14, shake + amount);
}

function handleEvents(events, players) {
  const who = (pilot) => players.find((p) => p.id === pilot);
  const [w, h] = arenaSize(state?.arenaIndex);
  const view = me && !me.spectator && me.hp > 0 ? me : { x: w / 2, y: h / 2 };
  for (const e of events) {
    if (e.kind === "hit") {
      const mine = e.by === id;
      float(
        e.x,
        e.y,
        "-" + Math.round(e.damage),
        e.id === id ? "#ff5d6c" : mine ? "#ffdb46" : "#ffffffcc",
        mine || e.id === id ? 20 : 15,
      );
      if (e.id === id) {
        sfx.hurt();
        addShake(3);
      } else if (mine) sfx.hitConfirm();
    }
    if (e.kind === "block") {
      float(e.x, e.y, "Blocked", "#68f8ff", 16);
      if (e.id === id) sfx.block();
    }
    if (e.kind === "downed") {
      const mine = e.by === id;
      float(e.x, e.y, "Shot down!", mine ? "#ffdb46" : "#ffe888cc", mine ? 18 : 14);
      if (mine) sfx.shotDown();
      else if (e.id === id) sfx.seekerLost();
    }
    if (e.kind === "overheat" && e.id === id) {
      float(e.x, e.y - 24, "Overheated", "#ff8a3d", 16);
      sfx.overheat();
    }
    if (e.kind === "boom") {
      const near = Math.max(
        0,
        1 - Math.hypot(e.x - view.x, e.y - view.y) / 600,
      );
      sfx.boom(0.35 + 0.65 * near);
      addShake(10 * near * near + 1);
    }
    if (e.kind === "ko") {
      const victim = who(e.id);
      const killer = e.by != null && e.by !== e.id ? who(e.by) : null;
      feed(killer, victim, e.cause);
      if (victim) float(victim.x, victim.y - 10, "KO", "#ff5d6c", 26);
      if (e.id === id) sfx.knockedOut();
      else if (e.by === id) sfx.knockout();
    }
  }
}

function feed(killer, victim, cause) {
  if (!victim) return;
  const row = document.createElement("div");
  const name = (p) => {
    const el = document.createElement("b");
    el.style.color = palette[p.c];
    el.textContent = p.id === id ? "You" : p.name;
    return el;
  };
  const how = document.createElement("small");
  how.textContent = causes[cause] ?? "";
  if (killer) row.append(name(killer), how, name(victim));
  else row.append(name(victim), how);
  if (!killer) row.title = "No one gets credit for this knockout";
  const list = $("feed");
  list.append(row);
  while (list.childElementCount > 4) list.firstChild.remove();
  setTimeout(() => row.remove(), 4500);
}

function clearFeel() {
  floaters = [];
  shake = 0;
  $("feed").replaceChildren();
}

// Wraps a frame: shakes the camera, then draws damage numbers on top.
function withShake(dt, draw) {
  const amount = shake > 0.3 ? shake : 0;
  shake *= Math.pow(0.86, dt);
  g.save();
  if (amount)
    g.translate((Math.random() * 2 - 1) * amount, (Math.random() * 2 - 1) * amount);
  draw();
  g.textAlign = "center";
  for (const f of floaters) {
    f.y -= 0.7 * dt;
    f.life -= dt;
    g.globalAlpha = Math.max(0, Math.min(1, f.life / 20));
    g.font = "bold " + f.size + "px Space";
    g.fillStyle = "#070719";
    g.fillText(f.text, f.x + 1, f.y + 2);
    g.fillStyle = f.color;
    g.fillText(f.text, f.x, f.y);
  }
  g.globalAlpha = 1;
  floaters = floaters.filter((f) => f.life > 0);
  g.restore();
}
