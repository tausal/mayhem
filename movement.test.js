const { test } = require("node:test");
const assert = require("node:assert/strict");
const steer = require("./movement");
function ship() {
  return { x: 100, y: 100, vx: 0, vy: 0, burst: 0 };
}
const open = () => false;

test("acceleration, soft braking and stopping without drift", () => {
  const p = ship();
  steer(p, 1, 0, 3.6, open);
  assert.ok(p.vx > 0 && p.vx < 2);
  for (let i = 0; i < 25; i++) steer(p, 1, 0, 3.6, open);
  assert.ok(p.vx > 3.59 && p.vx <= 3.6);
  const before = p.x;
  steer(p, 0, 0, 3.6, open);
  assert.ok(p.x > before && p.vx < 3);
  for (let i = 0; i < 16; i++) steer(p, 0, 0, 3.6, open);
  assert.equal(p.vx, 0);
  assert.ok(p.x - before < 6);
});
test("half stick gives half speed and diagonal input is capped", () => {
  const p = ship(),
    q = ship();
  for (let i = 0; i < 40; i++) {
    steer(p, 0.3, 0.4, 3.6, open);
    steer(q, 1, 1, 3.6, open);
  }
  assert.ok(Math.abs(Math.hypot(p.vx, p.vy) - 1.8) < 0.001);
  assert.ok(Math.abs(Math.hypot(q.vx, q.vy) - 3.6) < 0.001);
});
test("sliding along a wall cancels only the blocked velocity", () => {
  const p = ship();
  for (let i = 0; i < 25; i++) steer(p, 1, 1, 3.6, (x, y, r) => x + r > 130);
  assert.ok(p.x <= 114 && p.y > 140);
  assert.equal(p.vx, 0);
});
test("dash stays full length on partial stick input without drifting after", () => {
  const p = ship();
  p.burst = 8;
  for (let i = 0; i < 8; i++) steer(p, 0.25, 0, 3.6, open);
  assert.equal(p.x, 180);
  assert.equal(p.vx, 0);
});
