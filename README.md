# Caesar X

A two-player, same-keyboard Roman city builder that runs in a web browser.
Each player governs their own city on one shared map. Build roads, houses,
farms, markets and wells; settlers move in by themselves when your city is a
good place to live. Grow both cities to **1,000 people in total** to win.

This is **Phase 1**: a small playable version to check the core idea is fun.

## How to play

**Option 1 (easiest):** download this repository (green **Code** button → **Download ZIP**),
unzip it, and double-click `index.html`. It opens in your web browser. No install needed.

**Option 2:** open the online link (once GitHub Pages is switched on).

### Controls (both players on one keyboard)

| | Player 1 (left hand side) | Player 2 (right hand side) |
|---|---|---|
| Move cursor | W A S D | Arrow keys |
| Pick building | Q / E, or 1–6 | , / . or Numpad 1–6 |
| Build | Space | Enter or Numpad 0 |
| Draw a line of roads | Hold Space while moving | Hold Enter while moving |
| Tax down / up | Z / X | [ / ] or Numpad − / + |

Both: **H** help, **P** pause, **F** speed (x1, x2, x4), **R** play again after the game ends.

### How a city grows

```
Road ──► Houses ──► Settlers arrive (if mood is 50+)
                        │
       Farm + Market ◄──┘  give jobs and food   (no jobs = unhappy)
                        │
   Well (water) ──► Tent becomes Hut (10 people)
   Market (food) ──► Hut becomes Villa (20 people)
```

| Building | Cost | Size | What it does |
|---|---|---|---|
| House | 10 | 1×1 | Home for settlers. Needs a road next to it. Tent 5 → Hut 10 → Villa 20 people |
| Road | 2 | 1×1 | Houses, farms and markets must touch one of **your** roads |
| Farm | 40 | 3×3 | Grows food, gives 15 jobs. Spare food is sold for money |
| Market | 40 | 2×2 | Feeds houses in the shaded area, gives 8 jobs |
| Well | 5 | 1×1 | Gives water to houses in the shaded area |

Little dots on houses: **blue** = has water, **yellow** = fed. A **red corner** on a building means it has no road.

**Win:** both cities together reach 1,000 people.
**Lose:** both players stay in debt (below 0 denarii) for 12 months in a row.

## Changing the numbers

Every cost, size, tax, speed and target lives in **`config.js`**. Open it in any
text editor (Notepad is fine), change a number, save, and refresh the browser.
Each setting has a note explaining it.

## What is in this folder

| File | What it is |
|---|---|
| `index.html` | The page you open to play |
| `config.js` | All the numbers you can tune |
| `src/sim.js` | The game rules (people, money, food, mood) |
| `src/game.js` | Drawing, controls and the info bars |
| `lib/phaser.min.js` | [Phaser 3.90](https://phaser.io), the free game library we use (MIT licence) |
| `tests/sim.test.js` | Automatic checks of the rules (`node tests/sim.test.js`) |

## Roadmap

- **Phase 1** (this): map, two cities, housing, migration, farms, markets, wells.
- **Phase 2**: shared objective, close vs far city effects, trade, buffs, army and computer enemy.
- **Phase 3**: civil war, raids, wild animals, more unit types, online play.
