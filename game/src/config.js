// Ashvale Command — static data: unit classes, terrain rules, and the battlefield map.
// Everything balance-related lives here so battle.js stays pure mechanics.

export const GRID_W = 12;
export const GRID_H = 9;

// Terrain legend for MAP rows: . plain, F forest, H hill, ~ water, # ruin wall, + fort.
// cost: movement points to enter (Infinity = impassable). cover: hit-chance penalty
// for anyone attacking a unit standing here. high: attacker bonus from this tile.
export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, cover: 0, high: 0 },
  F: { name: 'Forest', cost: 2, cover: 20, high: 0 },
  H: { name: 'Hill', cost: 2, cover: 10, high: 10 },
  '~': { name: 'River', cost: Infinity, cover: 0, high: 0 },
  '#': { name: 'Ruin wall', cost: Infinity, cover: 0, high: 0 },
  '+': { name: 'Fort', cost: 1, cover: 25, high: 0 },
};

// The Ashvale ford: your squad holds the west bank and the old fort; raiders
// come down the east road and through the pines. The river bends through the
// middle with two shallow crossings (the plain tiles in column 5).
export const MAP = [
  '....FF..H...',
  '.F...~...F..',
  '...F.~.##...',
  '..H..~......',
  '.+......FF..',
  '....~~......',
  '..F..~..H.F.',
  '.....~......',
  '.H...~..F...',
];

// Class table. range is [min, max] in Manhattan tiles. speed sets initiative.
// heal > 0 marks a support class that can mend allies instead of attacking.
export const CLASSES = {
  knight:   { label: 'Knight',   hp: 27, move: 4, atk: 9, def: 3, range: [1, 1], speed: 5, heal: 0, glyph: 'K' },
  archer:   { label: 'Archer',   hp: 16, move: 4, atk: 8, def: 1, range: [2, 3], speed: 7, heal: 0, glyph: 'A' },
  cleric:   { label: 'Cleric',   hp: 16, move: 4, atk: 4, def: 1, range: [1, 2], speed: 6, heal: 11, glyph: 'C' },
  lancer:   { label: 'Lancer',   hp: 21, move: 6, atk: 8, def: 2, range: [1, 1], speed: 8, heal: 0, glyph: 'L' },
  brute:    { label: 'Brute',    hp: 20, move: 4, atk: 7, def: 2, range: [1, 1], speed: 4, heal: 0, glyph: 'B' },
  skirmish: { label: 'Skirmisher', hp: 15, move: 5, atk: 7, def: 1, range: [1, 1], speed: 9, heal: 0, glyph: 'S' },
  hexer:    { label: 'Hexer',    hp: 14, move: 4, atk: 8, def: 0, range: [2, 3], speed: 6, heal: 0, glyph: 'X' },
  captain:  { label: 'Captain',  hp: 30, move: 4, atk: 9, def: 3, range: [1, 1], speed: 6, heal: 0, glyph: '★' },
};

// Starting roster: [class, name, x, y]. Player squad west, raiders east.
export const SQUAD = [
  ['lancer', 'Rook', 2, 6],
  ['archer', 'Wren', 1, 3],
  ['cleric', 'Mira', 1, 5],
  ['knight', 'Bram', 2, 4],
];
export const RAIDERS = [
  ['skirmish', 'Vex', 9, 2],
  ['brute', 'Ghor', 10, 4],
  ['hexer', 'Sable', 11, 3],
  ['brute', 'Maw', 10, 6],
  ['skirmish', 'Pike', 9, 7],
  ['captain', 'Captain Varg', 11, 5],
];

// Two more skirmishers ride in from the east road at the start of this round.
export const REINFORCEMENT_ROUND = 4;
export const REINFORCEMENTS = [
  ['skirmish', 'Ash', 11, 1],
  ['skirmish', 'Flint', 11, 8],
];

export const OBJECTIVE = 'Rout the raiders — defeat Captain Varg and his band.';
