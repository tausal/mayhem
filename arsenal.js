// Upgrade definitions, shared by the server and the browser.
const Arsenal = (() => {
  const laserSeconds = 15;
  // [id, title, description, key or kind]. Code refers to upgrades by id
  // through M (for example p.mods[M.laser]), never by position.
  const list = [
    ["armor", "Armor", "+30 hull health", "Passive"],
    ["thrusters", "Thrusters", "Move 14% faster", "Passive"],
    ["heavy", "Heavy shot", "+7 damage per blaster hit", "Blaster"],
    ["rapid", "Rapid fire", "Fire the blaster 30% faster", "Blaster"],
    [
      "ricochet",
      "Ricochet",
      "Blaster bolts bounce once. Not with Split shot.",
      "Blaster",
    ],
    [
      "split",
      "Split shot",
      "Fire three blaster bolts. Not with Ricochet.",
      "Blaster",
    ],
    ["mega", "Mega shot", "Wider blaster bolts", "Blaster"],
    ["dash", "Dash", "Burst forward every 2.5s", "Space"],
    [
      "laser",
      "Laser",
      `Click to aim, click again to pierce walls. ${laserSeconds}s recharge.`,
      "2",
    ],
    [
      "cannon",
      "Blast cannon",
      "Explodes on impact. Press E to burst it into shrapnel. 1.5s reload.",
      "3",
    ],
    [
      "seeker",
      "Seeker",
      "Homes around walls. Can be shot down. 3s fuse, 8s recharge.",
      "Q",
    ],
    // Everything from here on lasts one round: loot crates and spare cards.
    ["repair", "Repair kit", "Restore 15 hull every 10s", "One round"],
    ["fastBolts", "Fast bolts", "Blaster bolts fly 35% faster", "One round"],
    ["forceField", "Force field", "Absorb the first hit", "One round"],
    ["leech", "Leech", "Heal 5 hull per damaging hit", "One round"],
    ["stormSuit", "Storm suit", "Take half zone damage", "One round"],
    ["afterburner", "Afterburner", "Move 25% faster", "One round"],
    ["coolant", "Coolant", "Blaster heats up half as fast", "One round"],
    [
      "quickCharge",
      "Quick charge",
      "Laser, cannon, seeker and dash recharge 40% faster",
      "One round",
    ],
    ["plating", "Plating", "+25 extra hull above your maximum", "One round"],
  ];
  const upgrades = list.map(([, title, text, key]) => [title, text, key]);
  const M = Object.fromEntries(list.map(([name], i) => [name, i]));
  const permanent = M.repair;
  const roundBonuses = upgrades.map((_, i) => i).slice(permanent);
  // Weapon slots: 1 is always the blaster.
  const slots = [null, null, M.laser, M.cannon];
  // Upgrades that can't be held together.
  const clashes = { [M.ricochet]: M.split, [M.split]: M.ricochet };

  const allowed = (mods, i) => !mods[i] && !(i in clashes && mods[clashes[i]]);

  function deal(mods) {
    const pool = upgrades
      .slice(0, permanent)
      .map((_, i) => i)
      .filter((i) => allowed(mods, i));
    const reserve = roundBonuses.slice();
    while (pool.length < 5 && reserve.length)
      pool.push(
        reserve.splice(Math.floor(Math.random() * reserve.length), 1)[0],
      );
    const cards = [];
    while (cards.length < 5 && pool.length)
      cards.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return cards.length ? cards : null;
  }
  function grant(p, i) {
    if (!p.options?.includes(i) || !allowed(p.mods, i)) return;
    p.mods[i] = 1;
    p.options = null;
    if (slots.includes(i)) p.slot = slots.indexOf(i);
  }

  return {
    laserSeconds,
    permanent,
    roundBonuses,
    upgrades,
    M,
    slots,
    clashes,
    deal,
    grant,
  };
})();
if (typeof module !== "undefined") module.exports = Arsenal;
