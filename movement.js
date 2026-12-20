// Velocities are measured in arena units per 60 Hz simulation step.
function steer(p, x, y, speed, solid) {
  const length = Math.hypot(x, y);
  const burst = p.burst > 0;
  const divisor = burst ? length || 1 : Math.max(1, length);
  const response = burst ? 1 : length ? 0.31 : 0.39;
  for (const axis of ["x", "y"]) {
    const key = axis === "x" ? "vx" : "vy";
    const target = ((axis === "x" ? x : y) / divisor) * (burst ? 10 : speed);
    const velocity = p[key] + response * (target - p[key]);
    p[key] = Math.abs(velocity) < 0.015 ? 0 : velocity;
    if (!p[key]) continue;
    const next = p[axis] + p[key];
    if (solid(axis === "x" ? next : p.x, axis === "y" ? next : p.y, 16)) {
      p[key] = 0;
    } else p[axis] = next;
  }
  if (burst && !--p.burst) p.vx = p.vy = 0;
}
module.exports = steer;
