// Canvas rendering: terrain, unit silhouettes, range overlays, turn-order
// strip, side panel with forecast, battle log, banners and damage floaters.
// The board must read at thumbnail size: bold tiles, big HP bars, team rings.

import { GRID_W, GRID_H, OBJECTIVE } from './config.js';
import { terrainChar, key } from './board.js';
import { tileHash } from './random.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const TILE = 60;
export const BOARD_X = 28;
export const BOARD_Y = 96;

const TEAM = { player: '#2e7fd9', enemy: '#d9402e' };
const INK = '#f2ead8';
const PANEL = '#1c2431';
const PANEL_EDGE = '#3a4a63';
const GOLD = '#e8b64c';

export const tileCenter = (x, y) => ({ px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 });
export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H ? { x, y } : null;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function drawScene(ctx, view) {
  const { state, time } = view;
  ctx.fillStyle = '#141a24';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawTopBar(ctx, view);
  drawBoard(ctx, view);
  drawUnits(ctx, view);
  drawSidePanel(ctx, view);
  drawLogPanel(ctx, view);
  drawFloaters(ctx, view);
  if (view.banner) drawBanner(ctx, view.banner);
  if (state.winner) drawEndScreen(ctx, view);
  void time;
}

// --- top bar: title, round, initiative chips --------------------------------
function drawTopBar(ctx, view) {
  const { state } = view;
  ctx.fillStyle = PANEL;
  ctx.fillRect(0, 0, VIEW_W, 80);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 80, VIEW_W, 3);
  ctx.fillStyle = INK;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('ASHVALE COMMAND', 28, 32);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = '#b9c6da';
  const cur = state.units.find((u) => u.id === state.order[state.turnIdx]);
  const phase = state.winner ? 'Battle over'
    : cur && cur.side === 'player' ? `${cur.name}'s turn — your move`
    : cur ? `${cur.name} acts…` : '';
  ctx.fillText(`Round ${state.round}   ·   ${phase}`, 28, 60);

  // Turn order chips, left to right in initiative order.
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillStyle = '#8fa3bf';
  ctx.fillText('TURN ORDER', 372, 16);
  let cx = 372;
  state.order.forEach((id, i) => {
    const u = state.units.find((o) => o.id === id);
    if (!u) return;
    const w = 76;
    const dead = u.hp <= 0;
    const isCur = i === state.turnIdx && !state.winner;
    ctx.globalAlpha = dead ? 0.32 : u.acted && !isCur ? 0.55 : 1;
    rr(ctx, cx, 26, w, 44, 8);
    ctx.fillStyle = isCur ? '#f5d78a' : '#28334a';
    ctx.fill();
    ctx.lineWidth = isCur ? 3 : 2;
    ctx.strokeStyle = TEAM[u.side];
    ctx.stroke();
    ctx.fillStyle = isCur ? '#241a05' : INK;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(`${u.glyph} ${u.name.split(' ').pop()}`, cx + 8, 42);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillStyle = isCur ? '#5a4308' : '#9fb2cc';
    ctx.fillText(dead ? 'fallen' : `${u.hp}/${u.maxHp} HP`, cx + 8, 60);
    ctx.globalAlpha = 1;
    cx += w + 6;
  });
}

// --- board -------------------------------------------------------------------
const TILE_FILL = {
  '.': ['#7fae56', '#76a34f'],
  F: ['#4d7d43', '#45703c'],
  H: ['#c2a15e', '#b69552'],
  '~': ['#3d7fc4', '#3573b5'],
  '#': ['#8a8d94', '#7d8087'],
  '+': ['#a8a29a', '#9a948c'],
};

function drawBoard(ctx, view) {
  const { state, time } = view;
  // Frame
  ctx.fillStyle = '#0d1119';
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16, 10);
  ctx.fill();
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) {
      const ch = terrainChar(x, y);
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      ctx.fillStyle = TILE_FILL[ch][(x + y) % 2];
      ctx.fillRect(px, py, TILE, TILE);
      drawTerrainDetail(ctx, ch, x, y, px, py, time);
      ctx.strokeStyle = 'rgba(20,26,18,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }
  }
  // Threat wash (red) under move range (blue) so both stay readable.
  if (view.threatTiles) {
    ctx.fillStyle = 'rgba(217,64,46,0.42)';
    for (const t of view.threatTiles) ctx.fillRect(BOARD_X + t.x * TILE + 2, BOARD_Y + t.y * TILE + 2, TILE - 4, TILE - 4);
  }
  if (view.moveTiles) {
    for (const node of view.moveTiles.values()) {
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(64,156,255,0.45)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(160,210,255,0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  // Path preview dots to the hovered move tile.
  if (view.path && view.path.length > 1) {
    ctx.fillStyle = '#ffffff';
    for (const p of view.path.slice(1)) {
      const { px, py } = tileCenter(p.x, p.y);
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Target outlines.
  const pulse = 3 + Math.sin(time / 180) * 1.5;
  for (const t of view.targetTiles || []) {
    ctx.strokeStyle = '#ffdf4d';
    ctx.lineWidth = pulse;
    ctx.strokeRect(BOARD_X + t.x * TILE + 4, BOARD_Y + t.y * TILE + 4, TILE - 8, TILE - 8);
  }
  for (const t of view.healTiles || []) {
    ctx.strokeStyle = '#5ee08a';
    ctx.lineWidth = pulse;
    ctx.strokeRect(BOARD_X + t.x * TILE + 4, BOARD_Y + t.y * TILE + 4, TILE - 8, TILE - 8);
  }
  if (view.cursor) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(BOARD_X + view.cursor.x * TILE + 1, BOARD_Y + view.cursor.y * TILE + 1, TILE - 2, TILE - 2);
  }
  void state;
}

function drawTerrainDetail(ctx, ch, x, y, px, py, time) {
  const h1 = tileHash(x, y, 1), h2 = tileHash(x, y, 2), h3 = tileHash(x, y, 3);
  if (ch === '.') {
    ctx.strokeStyle = 'rgba(46,84,32,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + tileHash(x, y, 10 + i) * 40;
      const gy = py + 14 + tileHash(x, y, 20 + i) * 36;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 8); ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 9); ctx.stroke();
    }
  } else if (ch === 'F') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 14 + tileHash(x, y, 30 + i) * 32;
      const ty = py + 34 + tileHash(x, y, 40 + i) * 18;
      const s = 0.8 + tileHash(x, y, 50 + i) * 0.5;
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(tx - 2, ty - 4, 4, 8);
      ctx.fillStyle = i % 2 ? '#2c5a34' : '#356b3e';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 30 * s); ctx.lineTo(tx - 12 * s, ty - 4); ctx.lineTo(tx + 12 * s, ty - 4);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tx, ty - 38 * s); ctx.lineTo(tx - 9 * s, ty - 16 * s); ctx.lineTo(tx + 9 * s, ty - 16 * s);
      ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'H') {
    ctx.strokeStyle = 'rgba(120,90,40,0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(px + 30, py + 40, 20, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + 30, py + 42, 12, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#8a6d35';
    ctx.beginPath(); ctx.moveTo(px + 30, py + 12); ctx.lineTo(px + 38, py + 24); ctx.lineTo(px + 22, py + 24); ctx.closePath(); ctx.fill();
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(220,240,255,0.75)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 2; i++) {
      const wy = py + 18 + i * 24 + Math.sin(time / 600 + h1 * 6 + i) * 2;
      ctx.beginPath();
      ctx.arc(px + 16 + h2 * 10, wy, 8, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px + 40 + h3 * 8, wy + 4, 7, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  } else if (ch === '#') {
    ctx.fillStyle = '#6d7076';
    ctx.fillRect(px + 6, py + 22, 22, 30);
    ctx.fillRect(px + 32, py + 12, 20, 40);
    ctx.fillStyle = '#9a9da3';
    ctx.fillRect(px + 6, py + 22, 22, 6);
    ctx.fillRect(px + 32, py + 12, 20, 6);
    ctx.strokeStyle = 'rgba(40,42,46,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 38, py + 20); ctx.lineTo(px + 44, py + 34); ctx.lineTo(px + 40, py + 46); ctx.stroke();
  } else if (ch === '+') {
    ctx.strokeStyle = 'rgba(90,84,74,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
    ctx.fillStyle = '#7c766c';
    for (const [bx, by] of [[5, 5], [47, 5], [5, 47], [47, 47]]) ctx.fillRect(px + bx, py + by, 8, 8);
    // Banner pole with a gold pennant: the fort worth holding.
    ctx.strokeStyle = '#4a3a28';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + 30, py + 50); ctx.lineTo(px + 30, py + 10); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(px + 30, py + 10); ctx.lineTo(px + 48, py + 16); ctx.lineTo(px + 30, py + 23); ctx.closePath(); ctx.fill();
  }
}

// --- units -------------------------------------------------------------------
function drawUnits(ctx, view) {
  const { state, time } = view;
  const cur = state.units.find((u) => u.id === state.order[state.turnIdx]);
  const sorted = [...state.units].filter((u) => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const { px, py } = tileCenter(u.x, u.y);
    const bob = cur && u.id === cur.id && !state.winner ? Math.sin(time / 220) * 2.5 : 0;
    // Team ring + shadow
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(px, py + 22, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = TEAM[u.side];
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(px, py + 21, 21, 8, 0, 0, Math.PI * 2); ctx.stroke();
    if (view.selected && view.selected.id === u.id) {
      ctx.strokeStyle = '#ffdf4d';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(px, py + 21, 26, 10, 0, 0, Math.PI * 2); ctx.stroke();
    }
    drawFigure(ctx, u, px, py + bob);
    // HP bar
    const frac = u.hp / u.maxHp;
    ctx.fillStyle = 'rgba(10,12,16,0.85)';
    rr(ctx, px - 22, py - 40 + bob, 44, 9, 4); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#5ee08a' : frac > 0.25 ? '#e8b64c' : '#e04a3a';
    if (frac > 0) { rr(ctx, px - 20, py - 38 + bob, 40 * frac, 5, 2); ctx.fill(); }
    // Name label
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,12,16,0.75)';
    const label = u.name.split(' ').pop();
    const w = ctx.measureText(label).width + 10;
    rr(ctx, px - w / 2, py + 24, w, 15, 4); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(label, px, py + 32);
    ctx.textAlign = 'left';
    // Current-unit marker
    if (cur && u.id === cur.id && !state.winner) {
      const my = py - 52 + Math.sin(time / 200) * 3;
      ctx.fillStyle = '#ffdf4d';
      ctx.beginPath(); ctx.moveTo(px - 8, my); ctx.lineTo(px + 8, my); ctx.lineTo(px, my + 11); ctx.closePath(); ctx.fill();
    }
  }
}

function drawFigure(ctx, u, px, py) {
  const team = TEAM[u.side];
  const dark = u.side === 'player' ? '#1d4e79' : '#7c2318';
  const skin = u.side === 'player' ? '#f0c297' : '#c98a6b';
  ctx.lineCap = 'round';
  // Cloak / body
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(px - 15, py + 21); ctx.lineTo(px - 9, py - 8); ctx.lineTo(px + 9, py - 8); ctx.lineTo(px + 15, py + 21);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = team;
  ctx.beginPath();
  ctx.moveTo(px - 11, py + 21); ctx.lineTo(px - 7, py - 6); ctx.lineTo(px + 7, py - 6); ctx.lineTo(px + 11, py + 21);
  ctx.closePath(); ctx.fill();
  // Head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(px, py - 16, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26221e';
  ctx.beginPath(); ctx.arc(px - 3.5, py - 16, 1.6, 0, Math.PI * 2); ctx.arc(px + 3.5, py - 16, 1.6, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = '#d9dee6';
  ctx.lineWidth = 3.5;
  if (u.cls === 'knight' || u.cls === 'captain') {
    // Helm + shield + sword
    ctx.fillStyle = u.cls === 'captain' ? '#3a3f47' : '#aeb8c4';
    ctx.beginPath(); ctx.arc(px, py - 18, 10, Math.PI, 0); ctx.fill();
    ctx.fillRect(px - 10, py - 19, 20, 4);
    if (u.cls === 'captain') {
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(px - 9, py - 24); ctx.quadraticCurveTo(px - 18, py - 30, px - 17, py - 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + 9, py - 24); ctx.quadraticCurveTo(px + 18, py - 30, px + 17, py - 18); ctx.stroke();
    }
    ctx.fillStyle = u.cls === 'captain' ? '#5a1f16' : '#24507e';
    rr(ctx, px - 22, py - 6, 15, 24, 5); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, px - 22, py - 6, 15, 24, 5); ctx.stroke();
    ctx.strokeStyle = '#e6ecf4'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px + 13, py + 8); ctx.lineTo(px + 24, py - 16); ctx.stroke();
  } else if (u.cls === 'archer') {
    ctx.fillStyle = '#3d6b35';
    ctx.beginPath(); ctx.arc(px, py - 19, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(px + 15, py - 2, 17, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 1.8;
    const bx = px + 15 + 17 * Math.cos(Math.PI * 0.42), by = 17 * Math.sin(Math.PI * 0.42);
    ctx.beginPath(); ctx.moveTo(bx, py - 2 - by); ctx.lineTo(bx, py - 2 + by); ctx.stroke();
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(px + 2, py - 2); ctx.lineTo(px + 30, py - 2); ctx.stroke();
  } else if (u.cls === 'cleric') {
    ctx.fillStyle = '#e8e2d2';
    ctx.beginPath(); ctx.arc(px, py - 18, 11, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(px + 16, py + 20); ctx.lineTo(px + 16, py - 24); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px + 16, py - 30); ctx.lineTo(px + 16, py - 18); ctx.moveTo(px + 10, py - 25); ctx.lineTo(px + 22, py - 25); ctx.stroke();
  } else if (u.cls === 'lancer') {
    ctx.fillStyle = '#aeb8c4';
    ctx.beginPath(); ctx.arc(px, py - 18, 10, Math.PI, 0); ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.moveTo(px, py - 28); ctx.quadraticCurveTo(px - 12, py - 30, px - 14, py - 20); ctx.lineTo(px - 2, py - 22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(px - 14, py + 20); ctx.lineTo(px + 22, py - 30); ctx.stroke();
    ctx.fillStyle = '#e6ecf4';
    ctx.beginPath(); ctx.moveTo(px + 22, py - 30); ctx.lineTo(px + 28, py - 38); ctx.lineTo(px + 26, py - 27); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9402e';
    ctx.beginPath(); ctx.moveTo(px + 18, py - 25); ctx.lineTo(px + 30, py - 20); ctx.lineTo(px + 17, py - 16); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'brute') {
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.ellipse(px, py + 2, 16, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px + 12, py + 12); ctx.lineTo(px + 22, py - 18); ctx.stroke();
    ctx.fillStyle = '#c8cfd8';
    ctx.beginPath(); ctx.moveTo(px + 22, py - 20); ctx.quadraticCurveTo(px + 34, py - 14, px + 30, py - 2); ctx.lineTo(px + 20, py - 6); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'skirmish') {
    ctx.fillStyle = '#4a2c20';
    ctx.beginPath(); ctx.arc(px, py - 18, 11, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
    ctx.strokeStyle = '#e6ecf4'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px - 13, py + 6); ctx.lineTo(px - 22, py - 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 13, py + 6); ctx.lineTo(px + 22, py - 6); ctx.stroke();
  } else if (u.cls === 'hexer') {
    ctx.fillStyle = '#3b2a56';
    ctx.beginPath(); ctx.moveTo(px, py - 42); ctx.lineTo(px - 13, py - 18); ctx.lineTo(px + 13, py - 18); ctx.closePath(); ctx.fill();
    ctx.fillRect(px - 15, py - 20, 30, 5);
    ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(px + 16, py + 20); ctx.lineTo(px + 16, py - 20); ctx.stroke();
    ctx.fillStyle = '#b46ce8';
    ctx.beginPath(); ctx.arc(px + 16, py - 25, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,190,255,0.9)';
    ctx.beginPath(); ctx.arc(px + 14, py - 27, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineCap = 'butt';
}

// --- side panel ---------------------------------------------------------------
function panelBox(ctx, x, y, w, h) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
}

function drawSidePanel(ctx, view) {
  const { state } = view;
  const x = 768, w = 484;
  panelBox(ctx, x, 96, w, 540);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('OBJECTIVE', x + 20, 122);
  ctx.fillStyle = INK;
  ctx.font = '600 17px system-ui, sans-serif';
  wrapText(ctx, OBJECTIVE, x + 20, 148, w - 40, 22);
  const squad = state.units.filter((u) => u.side === 'player' && u.hp > 0).length;
  const raiders = state.units.filter((u) => u.side === 'enemy' && u.hp > 0).length;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = '#7db8f0';
  ctx.fillText(`Squad standing: ${squad}/4`, x + 20, 196);
  ctx.fillStyle = '#f0927d';
  ctx.fillText(`Raiders left: ${raiders}`, x + 250, 196);

  const u = view.inspect || view.selected;
  let y = 232;
  if (u) {
    ctx.strokeStyle = PANEL_EDGE;
    ctx.beginPath(); ctx.moveTo(x + 20, y - 8); ctx.lineTo(x + w - 20, y - 8); ctx.stroke();
    ctx.fillStyle = TEAM[u.side];
    rr(ctx, x + 20, y, 52, 52, 10); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(u.glyph, x + 46, y + 27);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(u.name, x + 86, y + 16);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#b9c6da';
    ctx.fillText(`${u.label} · ${u.side === 'player' ? 'your squad' : 'raider'}`, x + 86, y + 40);
    y += 68;
    // HP bar big
    ctx.fillStyle = '#0d1119';
    rr(ctx, x + 20, y, w - 40, 20, 6); ctx.fill();
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#5ee08a' : frac > 0.25 ? '#e8b64c' : '#e04a3a';
    if (frac > 0) { rr(ctx, x + 22, y + 2, (w - 44) * frac, 16, 5); ctx.fill(); }
    ctx.fillStyle = '#fff';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${u.hp} / ${u.maxHp} HP`, x + w / 2, y + 11);
    ctx.textAlign = 'left';
    y += 38;
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = INK;
    const rangeTxt = u.range[0] === u.range[1] ? `${u.range[0]}` : `${u.range[0]}–${u.range[1]}`;
    ctx.fillText(`Move ${u.move}    Attack ${u.atk}    Defence ${u.def}    Range ${rangeTxt}`, x + 20, y);
    y += 26;
    ctx.fillStyle = '#b9c6da';
    ctx.font = '600 15px system-ui, sans-serif';
    const note = classNote(u);
    if (note) { wrapText(ctx, note, x + 20, y, w - 40, 20); y += 24; }
  }

  if (view.forecastInfo) {
    const f = view.forecastInfo;
    y += 10;
    rr(ctx, x + 20, y, w - 40, f.counter ? 118 : 92, 10);
    ctx.fillStyle = '#2a1f14'; ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('⚔ FORECAST — click to strike', x + 36, y + 22);
    ctx.fillStyle = INK;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(`${f.attacker.name} → ${f.defender.name}:  ${f.hit}% to hit · ${f.dmg} damage${f.charge ? ' (charge +3)' : ''}`, x + 36, y + 50);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#d8c9a8';
    if (f.dmg >= f.defender.hp) ctx.fillText('A hit finishes them — no counter.', x + 36, y + 76);
    else if (f.counter) ctx.fillText(`Counter: ${f.counter.hit}% to hit · ${f.counter.dmg} damage back.`, x + 36, y + 76);
    else ctx.fillText('No counter — out of their reach.', x + 36, y + 76);
    if (f.counter && f.dmg < f.defender.hp) {
      ctx.fillText('Cover blunts hits; high ground sharpens them.', x + 36, y + 100);
    }
    y += (f.counter ? 118 : 92) + 16;
  } else if (view.healInfo) {
    y += 10;
    rr(ctx, x + 20, y, w - 40, 76, 10);
    ctx.fillStyle = '#14281c'; ctx.fill();
    ctx.strokeStyle = '#5ee08a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#5ee08a';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('✚ MEND — click to heal', x + 36, y + 24);
    ctx.fillStyle = INK;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(`${view.healInfo.healer.name} restores ${view.healInfo.amount} HP to ${view.healInfo.target.name}.`, x + 36, y + 52);
    y += 92;
  }

  // Controls / legend pinned to panel bottom.
  const ly = 96 + 540 - 108;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.beginPath(); ctx.moveTo(x + 20, ly - 10); ctx.lineTo(x + w - 20, ly - 10); ctx.stroke();
  ctx.fillStyle = '#b9c6da';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Blue = move range · Red wash = strike range', x + 20, ly + 8);
  ctx.fillText('Click a blue tile to move, then a foe to attack.', x + 20, ly + 32);
  ctx.fillText('Enter/Space = Wait · Esc = undo move · Arrows + Enter work too', x + 20, ly + 56);
  ctx.fillText('Forest +cover · Hill +aim · Fort heals · River blocks', x + 20, ly + 80);
}

function classNote(u) {
  switch (u.cls) {
    case 'lancer': return 'Charge: +3 damage after moving 4+ tiles.';
    case 'archer': return 'Longbow: strikes at range 2–3, cannot counter up close.';
    case 'cleric': return 'Mends an ally for 11 HP instead of attacking.';
    case 'knight': return 'The wall of the squad — park him on the fort.';
    case 'captain': return 'Rout his band. He hits like a falling gate.';
    case 'hexer': return 'Hex bolts at range 2–3. Rush her.';
    case 'skirmish': return 'Fast and fragile; loves your back line.';
    case 'brute': return 'Slow, thick, and angry about it.';
    default: return '';
  }
}

function drawLogPanel(ctx, view) {
  const x = 28, y = 652, w = 720, h = 132;
  panelBox(ctx, x, y, w, h);
  ctx.fillStyle = GOLD;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('BATTLE LOG', x + 18, y + 22);
  ctx.font = '600 16px system-ui, sans-serif';
  const lines = view.state.log.slice(-4);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? INK : '#93a5bf';
    ctx.fillText(line, x + 18, y + 50 + i * 22);
  });
  // Right-bottom: score strip
  const sx = 768, sw = 484;
  panelBox(ctx, sx, y, sw, h);
  const s = view.state.stats;
  ctx.fillStyle = GOLD;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('SQUAD LEDGER', sx + 18, y + 22);
  ctx.fillStyle = INK;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText(`Damage dealt ${s.dealt}   ·   taken ${s.taken}   ·   healed ${s.healed}`, sx + 18, y + 56);
  ctx.fillText(`Raiders down ${s.kills}   ·   squad fallen ${s.losses}`, sx + 18, y + 86);
  ctx.fillStyle = '#93a5bf';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText('Reinforcements ride in on round 4. Plan for them.', sx + 18, y + 114);
}

function drawFloaters(ctx, view) {
  for (const f of view.floaters || []) {
    const age = f.frozen ? 0.45 : (view.time - f.born) / 1100;
    if (age < 0 || age > 1) continue;
    const { px, py } = tileCenter(f.x, f.y);
    ctx.globalAlpha = 1 - age * age;
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(10,12,16,0.9)';
    const yy = py - 44 - age * 42;
    ctx.strokeText(f.text, px, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, px, yy);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
}

function drawBanner(ctx, banner) {
  ctx.fillStyle = 'rgba(10,13,20,0.55)';
  ctx.fillRect(0, 272, 768, 112);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 272, 768, 3);
  ctx.fillRect(0, 381, 768, 3);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(banner.title, 384, 320);
  if (banner.sub) {
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillStyle = '#d8e2f0';
    ctx.fillText(banner.sub, 384, 362);
  }
  ctx.textAlign = 'left';
}

function drawEndScreen(ctx, view) {
  const { state } = view;
  const won = state.winner === 'player';
  ctx.fillStyle = 'rgba(8,10,16,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const bw = 640, bh = 420, bx = (VIEW_W - bw) / 2, by = (VIEW_H - bh) / 2;
  rr(ctx, bx, by, bw, bh, 18);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = won ? GOLD : '#d9402e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? GOLD : '#f0927d';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(won ? 'VICTORY' : 'DEFEAT', VIEW_W / 2, by + 76);
  ctx.fillStyle = INK;
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText(won ? 'The ford is held and Ashvale stands.' : 'The raiders take the ford… this time.', VIEW_W / 2, by + 122);
  const s = state.stats;
  const standing = state.units.filter((u) => u.side === 'player' && u.hp > 0);
  ctx.font = '700 19px system-ui, sans-serif';
  const rows = [
    `Rounds fought: ${state.round}`,
    `Damage dealt ${s.dealt} · taken ${s.taken} · healed ${s.healed}`,
    `Raiders down ${s.kills} · squad fallen ${s.losses}`,
    standing.length ? `Still standing: ${standing.map((u) => `${u.name} (${u.hp} HP)`).join(', ')}` : 'No one left standing.',
  ];
  rows.forEach((row, i) => ctx.fillText(row, VIEW_W / 2, by + 176 + i * 36));
  ctx.fillStyle = '#b9c6da';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('Press R or click to fight again with a new seed.', VIEW_W / 2, by + bh - 42);
  ctx.textAlign = 'left';
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word; yy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}
