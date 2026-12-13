# Ashvale Command

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/fulede9394/makefun-ashvale/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/fulede9394/makefun-ashvale/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A turn-based tactics battle on a 12×9 grid. Your four-person squad — Rook the
lancer, Wren the archer, Mira the cleric and Bram the knight — holds the
Ashvale ford against Captain Varg's raiders. Rout the raiders to win; lose
your whole squad and the ford falls. Reinforcements ride in on round 4.

## How to play

Units act in initiative order (fastest first — watch the turn-order strip).
On your unit's turn:

- **Blue tiles** are its move range; the **red wash** is everywhere it could
  strike after moving. Click a blue tile to move (path preview follows the
  mouse), then click a foe in range to attack, an ally to mend (Mira), or
  the unit itself to wait.
- Hovering a foe shows the **forecast**: hit chance, damage, and the counter
  coming back. **Esc** undoes a move before you commit.
- Terrain matters: forest and the fort blunt incoming hits, hills sharpen
  yours, the river blocks movement except at the two crossings, and whoever
  holds the fort mends each round. Rook's charge deals +3 after moving 4+
  tiles; Wren and the hexer strike at range 2–3 but cannot counter up close.
- Keyboard works too: arrows move the cursor, Enter confirms, Space waits,
  R restarts with a new seed.

## Run it

Serve `game/` with any static server and open `index.html`, e.g.
`python3 -m http.server -d game 8080`, then visit http://localhost:8080.
No network, no build step, no dependencies.

Deterministic scenes for screenshots: `?shot=cover|forecast|enemy|victory&seed=7`.
