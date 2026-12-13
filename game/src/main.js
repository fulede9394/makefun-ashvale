// Ashvale Command — browser controller: input, turn flow with enemy-turn
// pacing, damage floaters, deterministic screenshot staging (?shot=...),
// and a small playtest API on window for headless verification.

import { createBattle, currentUnit, advanceTurn, forecast, legalTargets, healTargets, applyMove, applyAttack, applyHeal, applyWait, aiTakeTurn, living } from './battle.js';
import { moveRange, threatTiles, pathTo, key } from './board.js';
import { drawScene, tileAtPixel, VIEW_W, VIEW_H } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed')) || 7;

let state, mode, undo, hover, cursor, floaters, banner, busyUntil, enemyTimer;

function newGame(newSeed) {
  seed = newSeed;
  state = createBattle(seed);
  mode = 'move';
  undo = null;
  hover = null;
  cursor = null;
  floaters = [];
  banner = null;
  busyUntil = 0;
  clearTimeout(enemyTimer);
  if (shot) stageShot(shot);
  else maybeEnemyTurn();
}

const isPlayerTurn = () => {
  const u = currentUnit(state);
  return u && u.side === 'player' && !state.winner;
};

function selectedUnit() {
  const u = currentUnit(state);
  return u && u.side === 'player' && !state.winner ? u : null;
}

function overlays() {
  const sel = selectedUnit();
  if (!sel || busy()) return {};
  const range = moveRange(sel, state.units);
  const view = { selected: sel };
  if (mode === 'move') {
    view.moveTiles = range;
    view.threatTiles = threatTiles(sel, state.units);
    if (hover && range.has(key(hover.x, hover.y))) view.path = pathTo(range, hover.x, hover.y);
  }
  const targets = legalTargets(state, sel);
  const heals = healTargets(state, sel);
  if (mode === 'act' || targets.length) view.targetTiles = targets.map((t) => ({ x: t.x, y: t.y }));
  if (mode === 'act' && heals.length) view.healTiles = heals.map((t) => ({ x: t.x, y: t.y }));
  if (hover) {
    const foe = targets.find((t) => t.x === hover.x && t.y === hover.y);
    if (foe) view.forecastInfo = { ...forecast(state, sel, foe), attacker: sel, defender: foe };
    const ally = heals.find((t) => t.x === hover.x && t.y === hover.y);
    if (ally && mode === 'act') {
      view.healInfo = { healer: sel, target: ally, amount: Math.min(sel.heal, ally.maxHp - ally.hp) };
    }
  }
  return view;
}

const busy = () => performance.now() < busyUntil;

function pushFloaters(events) {
  const now = performance.now();
  events.forEach((e, i) => {
    const target = state.units.find((u) => u.id === e.to);
    if (!target) return;
    const text = e.kind === 'heal' ? `+${-e.dmg}` : e.hit ? `-${e.dmg}` : 'MISS';
    const color = e.kind === 'heal' ? '#5ee08a' : e.hit ? (target.side === 'player' ? '#ff8a75' : '#ffd94d') : '#c9d4e6';
    floaters.push({ x: target.x, y: target.y, text, color, born: now + i * 420 });
  });
}

function afterAction(events) {
  pushFloaters(events);
  busyUntil = performance.now() + 650 + events.length * 420;
  mode = 'move';
  undo = null;
  if (state.winner) return;
  advanceTurn(state);
  maybeEnemyTurn();
}

function maybeEnemyTurn() {
  if (shot || state.winner) return;
  const u = currentUnit(state);
  if (!u || u.side !== 'enemy') return;
  // Pace enemy activations so the player can follow the initiative order.
  const wait = Math.max(0, busyUntil - performance.now()) + 520;
  enemyTimer = setTimeout(() => {
    if (state.winner) return;
    const unit = currentUnit(state);
    if (!unit || unit.side !== 'enemy' || unit.hp <= 0) { advanceTurn(state); maybeEnemyTurn(); return; }
    const { events } = aiTakeTurn(state, unit);
    afterAction(events);
  }, wait);
}

function handleTile(tile) {
  if (!tile) return;
  if (state.winner) { newGame(seed + 1); return; }
  if (busy() || !isPlayerTurn()) return;
  const sel = selectedUnit();
  const clicked = state.units.find((u) => u.hp > 0 && u.x === tile.x && u.y === tile.y);

  if (mode === 'move') {
    const range = moveRange(sel, state.units);
    const node = range.get(key(tile.x, tile.y));
    if (clicked && clicked.side === 'enemy' && legalTargets(state, sel).includes(clicked)) {
      afterAction(applyAttack(state, sel, clicked));
      return;
    }
    if (node) {
      undo = { x: sel.x, y: sel.y };
      applyMove(state, sel, tile.x, tile.y, node.cost);
      mode = 'act';
      // Nothing to hit or mend from here? Still let the player confirm Wait,
      // unless they clicked their own tile twice (handled in act mode).
    }
    return;
  }
  // act mode: strike, mend, or confirm wait by clicking the unit itself.
  if (clicked && clicked.side === 'enemy' && legalTargets(state, sel).includes(clicked)) {
    afterAction(applyAttack(state, sel, clicked));
  } else if (clicked && healTargets(state, sel).includes(clicked)) {
    afterAction(applyHeal(state, sel, clicked));
  } else if (clicked === sel) {
    afterAction(applyWait(state, sel));
  }
}

function undoMove() {
  const sel = selectedUnit();
  if (mode === 'act' && undo && sel && !busy()) {
    sel.x = undo.x; sel.y = undo.y; sel.movedDist = 0;
    undo = null;
    mode = 'move';
  }
}

function waitTurn() {
  const sel = selectedUnit();
  if (sel && !busy()) afterAction(applyWait(state, sel));
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (event.clientX - rect.left) * (VIEW_W / rect.width),
    py: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const { px, py } = canvasPos(event);
  hover = tileAtPixel(px, py);
  cursor = hover;
});
canvas.addEventListener('click', (event) => {
  const { px, py } = canvasPos(event);
  handleTile(tileAtPixel(px, py));
});
window.addEventListener('keydown', (event) => {
  const k = event.key;
  if (k === 'r' || k === 'R') { newGame(seed + 1); return; }
  if (k === 'Escape') { undoMove(); return; }
  if (k === ' ' || k === 'Enter') {
    event.preventDefault();
    if (k === 'Enter' && cursor) handleTile(cursor);
    else waitTurn();
    return;
  }
  const sel = selectedUnit();
  const base = cursor || (sel ? { x: sel.x, y: sel.y } : { x: 0, y: 0 });
  const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
  if (delta) {
    event.preventDefault();
    cursor = {
      x: Math.max(0, Math.min(11, base.x + delta[0])),
      y: Math.max(0, Math.min(8, base.y + delta[1])),
    };
    hover = cursor;
  }
});

// --- deterministic staging for screenshots -----------------------------------
// Each scene is a real battle state arranged mid-fight; overlays and panels
// are computed by the same code paths as live play.
function place(name, x, y, hp) {
  const u = state.units.find((o) => o.name === name);
  u.x = x; u.y = y;
  if (hp !== undefined) u.hp = hp;
  return u;
}
function setOrder(firstName) {
  const alive = living(state);
  alive.sort((a, b) => b.speed - a.speed);
  const first = alive.find((u) => u.name === firstName);
  state.order = [first.id, ...alive.filter((u) => u !== first).map((u) => u.id)];
  state.turnIdx = 0;
  for (const u of state.units) u.acted = false;
}

function stageShot(name) {
  state.round = 3;
  // A mid-battle board: squad pushed to the river, raiders bloodied.
  place('Rook', 4, 6, 15);
  place('Wren', 4, 3, 16);
  place('Mira', 2, 5, 12);
  place('Bram', 4, 4, 19);
  place('Vex', 7, 3, 9);
  place('Ghor', 6, 4, 14);
  place('Sable', 9, 3, 14);
  place('Maw', 8, 6, 20);
  place('Pike', 7, 7, 15);
  place('Captain Varg', 9, 5, 30);
  state.stats = { dealt: 38, taken: 26, healed: 11, kills: 0, losses: 0 };
  state.log = [
    '— Round 3 —',
    'Rook charges Vex for 9 (charge!) (9 HP left)',
    'Sable hexes Mira for 7 (12 HP left)',
    'Mira mends Rook (+11 HP).',
  ];
  if (name === 'cover') {
    setOrder('Wren');
    mode = 'move';
    hover = { x: 6, y: 4 }; // Ghor: forecast shows beside the range wash
    cursor = hover;
  } else if (name === 'forecast') {
    place('Bram', 8, 5, 19);
    setOrder('Bram');
    mode = 'act';
    hover = { x: 9, y: 5 };
    cursor = hover;
    state.log.push('Bram squares up to Captain Varg…');
  } else if (name === 'enemy') {
    setOrder('Sable');
    banner = { title: "RAIDERS' TURN", sub: 'Sable looses a hex bolt at Wren' };
    floaters = [{ x: 4, y: 3, text: '-7', color: '#ff8a75', born: 0, frozen: true }];
    state.log.push('Sable hexes Wren for 7 (9 HP left)');
    place('Wren', 4, 3, 9);
  } else if (name === 'victory') {
    state.round = 9;
    for (const u of state.units) if (u.side === 'enemy') u.hp = 0;
    place('Bram', 8, 5, 11);
    place('Rook', 7, 6, 8);
    place('Wren', 6, 3, 13);
    place('Mira', 5, 5, 12);
    state.winner = 'player';
    state.stats = { dealt: 141, taken: 78, healed: 44, kills: 8, losses: 0 };
    state.log.push('Captain Varg falls — the ford is held. Ashvale stands!');
    setOrder('Bram');
  }
}

function frame() {
  const view = {
    state,
    time: performance.now(),
    hover,
    cursor,
    floaters,
    banner,
    inspect: hover ? state.units.find((u) => u.hp > 0 && u.x === hover.x && u.y === hover.y) : null,
    ...overlays(),
  };
  if (shot === 'enemy') view.selected = state.units.find((u) => u.name === 'Sable');
  drawScene(ctx, view);
  requestAnimationFrame(frame);
}

newGame(seed);
frame();

// Headless playtest surface: drive full AI-vs-AI battles through the same
// rules the browser uses and assert they terminate.
window.__ashvale = {
  get state() { return state; },
  createBattle, aiTakeTurn, advanceTurn, currentUnit, living,
  newGame,
};
