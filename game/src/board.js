// Board geometry: terrain lookup, movement ranges (Dijkstra over terrain
// costs), attack-range tiles, and path reconstruction for the move preview.

import { GRID_W, GRID_H, MAP, TERRAIN } from './config.js';

export const key = (x, y) => y * GRID_W + x;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

export function terrainAt(x, y) {
  return TERRAIN[MAP[y][x]];
}
export function terrainChar(x, y) {
  return MAP[y][x];
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Every tile `unit` can end its move on, as a Map of key -> {x, y, cost, from}.
// Enemy-occupied tiles block movement entirely; allies can be passed through
// but not stopped on. `units` is the full living roster.
export function moveRange(unit, units) {
  const occupied = new Map();
  for (const u of units) if (u.hp > 0 && u !== unit) occupied.set(key(u.x, u.y), u);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, from: -1 };
  best.set(key(unit.x, unit.y), start);
  const frontier = [start];
  while (frontier.length) {
    // Tiny grid: linear-scan priority queue is plenty.
    let bi = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].cost < frontier[bi].cost) bi = i;
    const cur = frontier.splice(bi, 1)[0];
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inGrid(nx, ny)) continue;
      const step = terrainAt(nx, ny).cost;
      if (!isFinite(step)) continue;
      const blocker = occupied.get(key(nx, ny));
      if (blocker && blocker.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = key(nx, ny);
      if (!best.has(k) || best.get(k).cost > cost) {
        const node = { x: nx, y: ny, cost, from: key(cur.x, cur.y) };
        best.set(k, node);
        frontier.push(node);
      }
    }
  }
  // Cannot stop on an ally.
  for (const [k, node] of [...best]) {
    const blocker = occupied.get(k);
    if (blocker && blocker.side === unit.side) best.delete(k);
    else if (node.cost === 0 && k !== key(unit.x, unit.y)) best.delete(k);
  }
  return best;
}

// Tiles a unit standing at (x, y) could strike with its weapon range.
export function attackTiles(unit, x, y) {
  const [lo, hi] = unit.range;
  const tiles = [];
  for (let ty = 0; ty < GRID_H; ty++) {
    for (let tx = 0; tx < GRID_W; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
    }
  }
  return tiles;
}

// Union of attack tiles from every reachable move tile: the red danger wash
// shown while a unit is selected, so threat is readable before committing.
export function threatTiles(unit, units) {
  const seen = new Set();
  const tiles = [];
  for (const node of moveRange(unit, units).values()) {
    for (const t of attackTiles(unit, node.x, node.y)) {
      const k = key(t.x, t.y);
      if (!seen.has(k)) { seen.add(k); tiles.push(t); }
    }
  }
  return tiles;
}

// Reconstruct the walked path to a moveRange node, start tile first.
export function pathTo(range, tx, ty) {
  const path = [];
  let node = range.get(key(tx, ty));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.from >= 0 ? range.get(node.from) : null;
  }
  return path;
}
