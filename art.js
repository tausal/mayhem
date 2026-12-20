const palette = [
  "#42dcff",
  "#ff5985",
  "#ff9950",
  "#ffdb45",
  "#55ec9b",
  "#538bff",
  "#ad83ff",
  "#ff77e4",
];
const sprite = [
  "     ###           ",
  "    #hwc###        ",
  "    #hccccc##      ",
  "    #ccdddddd#     ",
  "  ######ccc########",
  " #hhhhhwwwwcccccdd#",
  "#whhcccccdddd##### ",
  " #ddddd#######     ",
  "  ###hhccccccc###  ",
  "#hhwhhhhhhhhhcccc##",
  "#ccccc####cccddddd#",
  "#dcd##    ######## ",
  "#cc#               ",
  " ##                ",
];
function ship(ctx, x, y, a, c, z, boost = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.scale(z, Math.cos(a) < 0 ? -z : z);
  const color = palette[c],
    mix = { h: "#f3ffff", w: "#bbf5ff", c: color, d: color, "#": "#100e31" };
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = [color, "#fff5ae", "white"][i];
    ctx.fillRect(
      -10 - (boost ? 9 : 4) + i * 2,
      1 + i,
      boost ? 11 - i * 2 : 6 - i * 2,
      5 - i * 2,
    );
  }
  sprite.forEach((line, j) =>
    [...line].forEach((s, i) => {
      if (s === " ") return;
      ctx.fillStyle = mix[s];
      ctx.fillRect(i - 9, j - 7, 1.04, 1.04);
      if (s === "d") {
        ctx.fillStyle = "#1d074c88";
        ctx.fillRect(i - 9, j - 7, 1.04, 1.04);
      }
    }),
  );
  ctx.restore();
}
(() => {
  const g = document.querySelector("#art").getContext("2d");
  let seed = 81;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function rect(x, y, w, h, c) {
    g.fillStyle = c;
    g.fillRect(Math.floor(x), Math.floor(y), w, h);
  }
  function grad(y, h, ...colors) {
    const f = g.createLinearGradient(0, y, 0, h);
    colors.forEach((c, i) => f.addColorStop(i / (colors.length - 1), c));
    return f;
  }
  rect(
    0,
    0,
    540,
    148,
    grad(0, 116, "#120e36", "#442080", "#b2389a", "#ff7964"),
  );
  for (let i = 0; i < 370; i++) {
    let x = rand() * 540,
      y = rand() * 100;
    rect(x, y, 1, 1, chooseStar());
    if (i % 17 === 0) {
      rect(x - 2, y, 5, 1, "#ffe2ff");
      rect(x, y - 2, 1, 5, "white");
    }
  }
  function chooseStar() {
    return rand() < 0.6 ? "#ab86f9" : "#fff4ff";
  }
  const sun = grad(18, 109, "#fff17b", "#ffa44e", "#ff4476", "#ea248a");
  for (let y = -46; y <= 46; y++) {
    const w = Math.round(Math.sqrt(46 * 46 - y * y));
    if (y < 0 || y % 7 > y / 12) rect(381 - w, 68 + y, w * 2, 1, sun);
  }
  for (let i = 0; i < 100; i++)
    rect(
      rand() * 540,
      60 + rand() * 45,
      3 + Math.floor(rand() * 35),
      1,
      "#ffafc235",
    );
  for (let j = 0; j < 3; j++) {
    for (let x = 0; x < 540; x += 2) {
      let y =
        96 +
        j * 10 -
        9 * Math.sin(x * 0.049 + j * 4) -
        6 * Math.sin(x * 0.1 + j) -
        rand() * 4 -
        Math.abs(x - 381) * 0.1;
      rect(x, y, 2, 130, ["#71318c", "#41216f", "#1d1747"][j]);
      rect(x, y, 2, 1, ["#dd59a0", "#9146af", "#62409b"][j]);
    }
  }
  rect(0, 116, 540, 32, grad(116, 148, "#60259c", "#160d42"));
  for (let y = 116; y < 148; y++) {
    for (let i = -55; i < 55; i++)
      rect(380 + i * (y - 111) * 1.45, y, 1, 1, "#9755f8");
    if ([116, 118, 121, 126, 134, 146].includes(y))
      rect(0, y, 540, 1, "#ba5fff");
  }
  rect(
    0,
    0,
    540,
    148,
    (() => {
      const f = g.createLinearGradient(110, 0, 310, 0);
      f.addColorStop(0, "#0f0c2bea");
      f.addColorStop(1, "#160b3100");
      return f;
    })(),
  );
  for (let i = 0; i < 100; i++)
    rect(rand() * 270, rand() * 148, 1, 1, chooseStar());
  function fighter(x, y, a, c, z) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    for (let i = 0; i < 38; i++)
      rect(
        -20 - rand() * 104,
        rand() * 38 - 10,
        Math.ceil(rand() * 24),
        1,
        palette[c] + "88",
      );
    rect(-109, 5, 90, 10, palette[c] + "66");
    rect(-80, 7, 62, 6, palette[c]);
    for (const u of [53, 85]) {
      rect(u, -6, 21, 6, palette[c]);
      rect(u + 3, -5, 14, 3, "#fff");
    }
    g.restore();
    ship(g, x, y, a, c, z, true);
  }
  fighter(310, 101, -0.34, 0, 3.5);
  fighter(464, 47, Math.PI - 0.32, 1, 2.9);
})();
