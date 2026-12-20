// Independent pointer capture lets either thumb lift without interrupting the other.
touchMode =
  navigator.maxTouchPoints > 0 || matchMedia("(any-pointer: coarse)").matches;
const pads = [$("movePad"), $("aimPad")];
const activePads = new Map();
const aimLabel = $("aimPad").querySelector("span");
let previousPhase = "";
if (touchMode) {
  document.body.classList.add("touch");
  document
    .querySelector("#guide h2")
    .append(
      Object.assign(document.createElement("small"), {
        textContent: "Touch controls",
      }),
    );
  document.querySelector(".controls").innerHTML = `
  <div>Move <span>Left stick</span></div>
  <div>Aim &amp; fire <span>Right stick or tap</span></div>
  <div>Laser <span>Tap to aim, tap to fire</span></div>
  <div>Upgrades <span>Tap the action bar</span></div>`;
  addEventListener("resize", () => {
    if (!$("play").hidden) clearControls();
  });
}

function resetPads() {
  activePads.clear();
  stickX = stickY = 0;
  fire = false;
  for (const pad of pads) pad.querySelector("i").style.transform = "";
}

function updateTouch(playing) {
  document.body.classList.toggle("inGame", playing);
  const live = playing && state.phase === "fight" && me.hp > 0;
  if (previousPhase !== state?.phase) {
    resetPads();
    stickAngle = null;
    previousPhase = state?.phase;
    if (playing) scrollTo(0, 0);
  }
  $("pads").hidden = $("touchGear").hidden = !live;
  if (!playing) return;
  if (!live && activePads.size) resetPads();
  const hint = [
    "",
    "Drag right stick to shoot",
    me.laser
      ? "Recharging · Tap Blaster"
      : me.aiming
        ? "Tap again to fire"
        : "Tap to aim, tap again to fire",
    "Release to fire",
    "Tap beside a wall",
  ][me.slot];
  const hull =
    me.hp > 0 ? "Hull " + Math.ceil(me.hp) + " / " + me.max : "Spectating";
  const status = hull + (live ? "   ·   " + hint : "");
  if ($("stats").textContent !== status) $("stats").textContent = status;
  if (!live) return;
  const delay = (t) => (t ? " " + Math.ceil(t / 6) / 10 + "s" : "");
  const labels = [
    "",
    "Blaster",
    me.mods[8] ? "Laser" + delay(me.laser) : "",
    me.mods[9] ? "Cannon" + delay(me.blast) : "",
    me.mods[11] ? "Blocks " + me.stock : "",
  ];
  for (const b of document.querySelectorAll("[data-slot]")) {
    const slot = Number(b.dataset.slot);
    b.hidden = !labels[slot];
    b.disabled = slot === 4 && !me.stock;
    b.setAttribute("aria-pressed", slot === me.slot);
    if (b.textContent !== labels[slot]) b.textContent = labels[slot];
  }
  for (const [key, label, owned, cd] of [
    ["dashTap", "Dash", me.mods[7], me.dash],
    ["seekTap", "Seeker", me.mods[10], me.missile],
  ]) {
    const b = $(key);
    b.hidden = !owned;
    b.disabled = !!cd;
    if (b.textContent !== label + delay(cd)) b.textContent = label + delay(cd);
  }
  $("cancelTap").hidden = !me.aiming;
  const label = [
    "",
    "Aim & fire",
    me.aiming ? "Fire laser" : "Aim laser",
    "Cannon",
    "Tap wall",
  ][me.slot];
  if (aimLabel.textContent !== label) aimLabel.textContent = label;
}
for (const b of document.querySelectorAll("[data-slot]")) {
  b.onpointerdown = () => {
    resetRight();
    send("equip", { slot: Number(b.dataset.slot) });
  };
}
$("dashTap").onpointerdown = () => input(true);
$("seekTap").onpointerdown = () => send("missile", { a: aimAngle() });
$("cancelTap").onpointerdown = () => {
  resetRight();
  send("cancel");
};
function resetRight() {
  activePads.delete(pads[1]);
  pads[1].querySelector("i").style.transform = "";
  fire = false;
  fireUntil = 0;
}
function updateStick(pad, e) {
  const finger = activePads.get(pad);
  if (!finger || finger.id !== e.pointerId) return;
  const r = pad.getBoundingClientRect();
  const dx = e.clientX - r.left - r.width / 2,
    dy = e.clientY - r.top - r.height / 2;
  const length = Math.hypot(dx, dy);
  const radius = r.width * 0.33;
  const scale = Math.min(1, radius / (length || 1));
  pad.querySelector("i").style.transform =
    `translate(${dx * scale}px,${dy * scale}px)`;
  const power = Math.max(0, Math.min(1, (length / radius - 0.12) / 0.88));
  if (pad === pads[0]) {
    stickX = (dx / (length || 1)) * power;
    stickY = (dy / (length || 1)) * power;
  } else {
    if (power > 0) stickAngle = Math.atan2(dy, dx);
    fire = finger.slot === 1 && power > 0;
  }
}
for (const pad of pads) {
  pad.onpointerdown = (e) => {
    if (!me || state.phase !== "fight" || activePads.has(pad)) return;
    if (pad === pads[1] && me.slot === 4) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    activePads.set(pad, { id: e.pointerId, slot: me.slot, armed: me.aiming });
    updateStick(pad, e);
    if (pad === pads[1] && me.slot === 2 && !me.aiming)
      send("click", { a: aimAngle() });
    input(false);
  };
  pad.onpointermove = (e) => updateStick(pad, e);
  pad.onlostpointercapture =
    pad.onpointercancel =
    pad.onpointerup =
      (e) => {
        const finger = activePads.get(pad);
        if (!finger || finger.id !== e.pointerId) return;
        activePads.delete(pad);
        pad.querySelector("i").style.transform = "";
        if (pad === pads[0]) stickX = stickY = 0;
        else {
          fire = false;
          if (
            e.type === "pointerup" &&
            me?.slot === finger.slot &&
            (finger.slot === 3 || finger.armed)
          )
            send("click", { a: aimAngle() });
        }
        input(false);
      };
}
