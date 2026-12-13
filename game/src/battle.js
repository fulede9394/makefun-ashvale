// Battle state and rules: initiative order, combat forecast and resolution,
// healing, reinforcements, win/lose, and the enemy AI. Pure logic — no DOM —
// so the same code drives the browser game and the headless playtest.

import { CLASSES, SQUAD, RAIDERS, REINFORCEMENTS, REINFORCEMENT_ROUND } from './config.js';
import { moveRange, attackTiles, manhattan, terrainAt, key } from './board.js';
import { makeRng } from './random.js';

let nextId = 1;
function spawn([cls, name, x, y], side) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y,
    hp: c.hp, maxHp: c.hp, move: c.move, atk: c.atk, def: c.def,
    range: c.range, speed: c.speed, heal: c.heal, glyph: c.glyph, label: c.label,
    movedDist: 0, acted: false,
  };
}

export function createBattle(seed = 1) {
  nextId = 1;
  const units = [
    ...SQUAD.map((s) => spawn(s, 'player')),
    ...RAIDERS.map((s) => spawn(s, 'enemy')),
  ];
  const state = {
    seed, rng: makeRng(seed), units,
    round: 1, order: [], turnIdx: 0,
    winner: null, reinforcementsDone: false,
    log: ['Raiders at the Ashvale ford. Hold the west bank!'],
    stats: { dealt: 0, taken: 0, healed: 0, kills: 0, losses: 0 },
  };
  startRound(state);
  return state;
}

export const living = (state, side) =>
  state.units.filter((u) => u.hp > 0 && (!side || u.side === side));
export const unitById = (state, id) => state.units.find((u) => u.id === id);
export const currentUnit = (state) => unitById(state, state.order[state.turnIdx]);

function startRound(state) {
  // Initiative: fastest first; ties go to the squad, then roster order.
  state.order = living(state)
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map((u) => u.id);
  state.turnIdx = 0;
  for (const u of state.units) { u.acted = false; u.movedDist = 0; }
  if (state.round === REINFORCEMENT_ROUND && !state.reinforcementsDone) {
    state.reinforcementsDone = true;
    for (const r of REINFORCEMENTS) {
      const u = spawn(r, 'enemy');
      if (!state.units.some((o) => o.hp > 0 && o.x === u.x && o.y === u.y)) {
        state.units.push(u);
        state.order.push(u.id);
      }
    }
    state.log.push('More raiders ride in from the east road!');
  }
}

// Advance to the next living unit; wraps into a new round. Returns the unit
// whose turn begins, or null when the battle is over.
export function advanceTurn(state) {
  if (state.winner) return null;
  for (;;) {
    state.turnIdx++;
    if (state.turnIdx >= state.order.length) {
      state.round++;
      if (state.round > 40) { state.winner = 'enemy'; state.log.push('The squad is overrun at dusk.'); return null; }
      startRound(state);
      state.log.push(`— Round ${state.round} —`);
    }
    const u = currentUnit(state);
    if (u && u.hp > 0) {
      u.movedDist = 0;
      // The old fort mends whoever holds it.
      if (terrainAt(u.x, u.y).name === 'Fort' && u.hp < u.maxHp) {
        const mended = Math.min(4, u.maxHp - u.hp);
        u.hp += mended;
        state.log.push(`${u.name} rests in the fort (+${mended} HP).`);
      }
      return u;
    }
  }
}

function checkEnd(state) {
  if (state.winner) return;
  if (living(state, 'enemy').length === 0) {
    state.winner = 'player';
    state.log.push('The ford is held. Ashvale stands!');
  } else if (living(state, 'player').length === 0) {
    state.winner = 'enemy';
    state.log.push('The squad has fallen.');
  }
}

// Combat numbers if `attacker` strikes `defender` from tile (fx, fy).
export function forecast(state, attacker, defender, fx = attacker.x, fy = attacker.y) {
  const charge = attacker.cls === 'lancer' && attacker.movedDist >= 4 ? 3 : 0;
  const hit = clampHit(85 + terrainAt(fx, fy).high - terrainAt(defender.x, defender.y).cover);
  const dmg = Math.max(1, attacker.atk + charge - defender.def);
  let counter = null;
  const d = manhattan(fx, fy, defender.x, defender.y);
  if (d >= defender.range[0] && d <= defender.range[1]) {
    counter = {
      hit: clampHit(85 + terrainAt(defender.x, defender.y).high - terrainAt(fx, fy).cover),
      dmg: Math.max(1, defender.atk - attacker.def),
    };
  }
  return { hit, dmg, charge, counter };
}
const clampHit = (v) => Math.max(35, Math.min(100, v));

export function legalTargets(state, unit, x = unit.x, y = unit.y) {
  const tiles = new Set(attackTiles(unit, x, y).map((t) => key(t.x, t.y)));
  return living(state).filter((u) => u.side !== unit.side && tiles.has(key(u.x, u.y)));
}
export function healTargets(state, unit, x = unit.x, y = unit.y) {
  if (!unit.heal) return [];
  const tiles = new Set(attackTiles(unit, x, y).map((t) => key(t.x, t.y)));
  return living(state, unit.side).filter((u) => u.hp < u.maxHp && tiles.has(key(u.x, u.y)));
}

export function applyMove(state, unit, x, y, cost) {
  unit.x = x; unit.y = y; unit.movedDist = cost;
}

// Resolve an attack (and possible counter). Returns event list for animation:
// {kind:'strike'|'counter', from, to, hit, dmg, killed}.
export function applyAttack(state, attacker, defender) {
  const events = [];
  const f = forecast(state, attacker, defender);
  const hit = state.rng() * 100 < f.hit;
  if (hit) {
    defender.hp = Math.max(0, defender.hp - f.dmg);
    if (attacker.side === 'player') state.stats.dealt += f.dmg; else state.stats.taken += f.dmg;
  }
  events.push({ kind: 'strike', from: attacker.id, to: defender.id, hit, dmg: hit ? f.dmg : 0, killed: defender.hp === 0 });
  state.log.push(hit
    ? `${attacker.name} hits ${defender.name} for ${f.dmg}${f.charge ? ' (charge!)' : ''}${defender.hp === 0 ? ' — down!' : ` (${defender.hp} HP left)`}`
    : `${attacker.name} swings at ${defender.name} — miss! (${f.hit}% to hit)`);
  if (defender.hp === 0) {
    if (defender.side === 'enemy') state.stats.kills++; else state.stats.losses++;
  } else if (f.counter) {
    const cHit = state.rng() * 100 < f.counter.hit;
    if (cHit) {
      attacker.hp = Math.max(0, attacker.hp - f.counter.dmg);
      if (defender.side === 'player') state.stats.dealt += f.counter.dmg; else state.stats.taken += f.counter.dmg;
    }
    events.push({ kind: 'counter', from: defender.id, to: attacker.id, hit: cHit, dmg: cHit ? f.counter.dmg : 0, killed: attacker.hp === 0 });
    state.log.push(cHit
      ? `${defender.name} counters for ${f.counter.dmg}${attacker.hp === 0 ? ` — ${attacker.name} is down!` : ''}`
      : `${defender.name} counters — miss!`);
    if (attacker.hp === 0) {
      if (attacker.side === 'enemy') state.stats.kills++; else state.stats.losses++;
    }
  }
  attacker.acted = true;
  checkEnd(state);
  return events;
}

export function applyHeal(state, healer, target) {
  const amount = Math.min(healer.heal, target.maxHp - target.hp);
  target.hp += amount;
  if (healer.side === 'player') state.stats.healed += amount;
  state.log.push(`${healer.name} mends ${target.name} (+${amount} HP).`);
  healer.acted = true;
  return [{ kind: 'heal', from: healer.id, to: target.id, hit: true, dmg: -amount, killed: false }];
}

export function applyWait(state, unit) {
  unit.acted = true;
  return [];
}

// --- AI ---------------------------------------------------------------------
// One full turn for `unit`: pick the best (tile, target) by expected value,
// else advance on the nearest foe. Used for raiders and for playtest squads.
export function aiTakeTurn(state, unit) {
  const range = moveRange(unit, state.units);
  const foes = living(state).filter((u) => u.side !== unit.side);
  let best = null;

  const consider = (score, node, act) => {
    if (!best || score > best.score) best = { score, node, act };
  };

  for (const node of range.values()) {
    const cover = terrainAt(node.x, node.y).cover;
    const exposure = foes.filter((f) => {
      const d = manhattan(node.x, node.y, f.x, f.y);
      return d >= f.range[0] && d <= f.range[1] + f.move;
    }).length;
    // Healing first for support classes.
    for (const ally of healTargets(state, unit, node.x, node.y)) {
      const amount = Math.min(unit.heal, ally.maxHp - ally.hp);
      consider(30 + amount * 4 + cover * 0.1, node, { type: 'heal', target: ally });
    }
    for (const foe of legalTargets(state, unit, node.x, node.y)) {
      const saved = unit.movedDist;
      unit.movedDist = node.cost;
      const f = forecast(state, unit, foe, node.x, node.y);
      unit.movedDist = saved;
      let score = (f.hit / 100) * f.dmg * 6 + cover * 0.15 - exposure * 2;
      if (f.dmg >= foe.hp) score += 60;                    // secure the kill
      if (foe.cls === 'cleric' || foe.cls === 'hexer') score += 8;
      if (f.counter) score -= (f.counter.hit / 100) * f.counter.dmg * 4;
      if (unit.range[1] > 1) score += manhattan(node.x, node.y, foe.x, foe.y); // keep distance
      consider(score, node, { type: 'attack', target: foe });
    }
    // Advance: close on the nearest foe, preferring cover on the way.
    if (foes.length) {
      const nearest = Math.min(...foes.map((f) => manhattan(node.x, node.y, f.x, f.y)));
      consider(-nearest * 3 + cover * 0.2 - exposure, node, { type: 'wait' });
    }
  }

  const path = [];
  if (best) {
    applyMove(state, unit, best.node.x, best.node.y, best.node.cost);
    path.push({ x: best.node.x, y: best.node.y });
    if (best.act.type === 'attack') return { events: applyAttack(state, unit, best.act.target), path };
    if (best.act.type === 'heal') return { events: applyHeal(state, unit, best.act.target), path };
  }
  return { events: applyWait(state, unit), path };
}
