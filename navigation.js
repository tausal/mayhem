const { size } = require("./arsenal");
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

// Visibility graph around obstacle corners. Rebuild only when cover changes.
class Navigation {
  constructor(walls, blocks) {
    const rectangles = walls.concat(blocks.map((b) => [b.x, b.y, size, size]));
    this.blocks = blocks.slice();
    this.rects = rectangles.map(([x, y, w, h]) => [
      x - 8,
      y - 8,
      x + w + 8,
      y + h + 8,
    ]);
    this.nodes = [];
    for (const [x, y, w, h] of rectangles) {
      for (const u of [x - 16, x + w + 16])
        for (const v of [y - 16, y + h + 16]) {
          const pt = { x: u, y: v, edges: [] };
          if (!this.clear(pt, pt)) continue;
          for (const other of this.nodes)
            if (this.clear(pt, other)) {
              const cost = distance(pt, other);
              pt.edges.push([other, cost]);
              other.edges.push([pt, cost]);
            }
          this.nodes.push(pt);
        }
    }
  }
  clear(a, b) {
    if (b.x < 7 || b.x > 993 || b.y < 7 || b.y > 593) return false;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    for (const [left, top, right, bottom] of this.rects) {
      if (
        (a.x < left && b.x < left) ||
        (a.x > right && b.x > right) ||
        (a.y < top && b.y < top) ||
        (a.y > bottom && b.y > bottom)
      )
        continue;
      let enter = 0,
        exit = 1;
      if (dx) {
        enter = Math.max(enter, ((dx > 0 ? left : right) - a.x) / dx);
        exit = Math.min(exit, ((dx > 0 ? right : left) - a.x) / dx);
      }
      if (dy) {
        enter = Math.max(enter, ((dy > 0 ? top : bottom) - a.y) / dy);
        exit = Math.min(exit, ((dy > 0 ? bottom : top) - a.y) / dy);
      }
      if (enter <= exit) return false;
    }
    return true;
  }
  waypoint(start, end) {
    if (this.clear(start, end)) return end;
    // A* keeps the first turn of the shortest visible route.
    const open = new Set();
    for (const n of this.nodes) {
      n.cost = Infinity;
      n.h = distance(n, end);
      if (this.clear(start, n)) {
        n.cost = distance(start, n);
        n.first = n;
        open.add(n);
      }
    }
    while (open.size) {
      let best;
      for (const n of open)
        if (!best || n.cost + n.h < best.cost + best.h) best = n;
      if (this.clear(best, end)) return best.first;
      open.delete(best);
      for (const [n, d] of best.edges) {
        if (best.cost + d >= n.cost) continue;
        n.cost = best.cost + d;
        n.first = best.first;
        open.add(n);
      }
    }
    return end;
  }
  steer(s, target) {
    const goal = this.waypoint(s, target);
    const current = Math.atan2(s.vy, s.vx);
    const desired = Math.atan2(goal.y - s.y, goal.x - s.x);
    const diff = desired - current;
    const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
    let angle = current + Math.max(-0.19, Math.min(0.19, turn));
    // Tight corners need a sharper turn before the missile reaches the wall.
    if (
      !this.clear(s, {
        x: s.x + Math.cos(angle) * 19,
        y: s.y + Math.sin(angle) * 19,
      })
    )
      angle = desired;
    s.vx = 5 * Math.cos(angle);
    s.vy = 5 * Math.sin(angle);
  }
}
module.exports = Navigation;
