# Caesar X

A two-player, same-keyboard Roman city builder that runs in a web browser.
Each player governs their own city on one shared map. Build roads, houses,
farms, markets, prefectures and wells; settlers move in by themselves when your city is a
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
| Pick building | Q / E, or 1–8 | , / . or Numpad 1–8 |
| Build | Space | Enter or Numpad 0 |
| Draw a line of roads | Hold Space while moving | Hold Enter while moving |
| Tax down / up | Z / X | [ / ] or Numpad − / + |

Both: **H** help, **P** pause, **F** speed (x1, x2, x4), **R** play again after the game ends.

### How a city grows

```
Main road (crosses the map) ──► your roads ──► houses
          │                                      ▲
   settlers walk in ─────────────────────────────┘   (if mood is 50+)

Farm (fertile soil) ──cart by road──► Market ◄──families walk by road── houses get food
Well (square reach, no road) ──► houses get water
Prefecture ──prefect walks roads──► fire risk reset, fires put out
```

| Building | Cost | Size | What it does |
|---|---|---|---|
| House | 10 | 1×1 | Needs a road within 2 tiles. Tent 5 → Hut 10 (water) → Villa 20 (water + food) people |
| Road | 2 | 1×1 | Must join the main road, or nothing on it works |
| Farm | 40 | 3×3 | Fertile soil only. 15 jobs. Sends carts of food to the nearest market within 40 road tiles |
| Market | 40 | 2×2 | 8 jobs. Feeds houses that have it as their nearest market within 30 road tiles (closest first when food is short). Also stores food and carts it on to other markets up to 40 road tiles away |
| Prefecture | 30 | 1×1 | 6 jobs. Its prefect roams up to 30 road tiles, stopping fires within 2 tiles |
| Well | 5 | 1×1 | Water for houses within 2 tiles in a square. No road needed |
| Trading post | 60 | 2×2 | 4 jobs. Must be right next to your market. Once both cities have one, each earns money monthly (more people = more trade, a little less the further apart they are) |

### Walkers (like Caesar 3)

Prefects leave their building, walk the roads choosing turns at random
(preferring roads they haven't walked yet this trip), and after their maximum distance
they walk home by the shortest way. Buildings within 2 tiles of the road they walk get served.

**Placement preview:** shaded roads show the farthest a walker could ever go;
**yellow** buildings are the ones it could reach.

### Food chains

Markets double as granaries. A market with spare food carts it on to a linked market
(within 40 road tiles) that has less, so a chain of markets can feed a district far
from the farms. When placing a farm or market: **gold dots** on roads = in reach of
your markets, **gold lines** = market links, **green lines** = farm to market.

### Fire

Buildings slowly heat up (an **orange dot** means high risk) and catch fire at 100%.
Fire spreads risk to neighbours and leaves **rubble**, which you remove with Clear.
A prefect walking past resets the risk and puts out fires.

### Signs on the map

| Sign | Meaning |
|---|---|
| Blue dot on a house | Has water |
| Yellow dot on a house | Has food |
| Red corner | Not joined to the main road |
| Pink road | Road not joined to the main road |
| Brown speckled ground | Fertile soil (farms) |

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
