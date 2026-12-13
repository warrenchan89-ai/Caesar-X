# Civitas: Two Hills of Rome

(Formerly "Caesar X".)

A two-player, same-keyboard Roman city builder that runs in a web browser.
Each player governs their own city on one shared map. Build roads, houses,
farms, markets, prefectures and wells; settlers move in by themselves when your city is a
good place to live. Grow both cities to 2,000 people, then beat the great invasion to win.

This is **Phase 1**: a small playable version to check the core idea is fun.

## How to play

**Option 1 (easiest):** download this repository (green **Code** button → **Download ZIP**),
unzip it, and double-click `index.html`. It opens in your web browser. No install needed.

**Option 2:** open the online link (once GitHub Pages is switched on).

### Controls (both players on one keyboard)

| | Player 1 (left hand side) | Player 2 (right hand side) |
|---|---|---|
| Move cursor | W A S D | Arrow keys |
| Pick building | Q / E, or 1–8 | , / . or Numpad 0–9 |
| Build | Space | Enter or Numpad Enter |
| Draw a line of roads | Hold Space while moving | Hold Enter while moving |
| Jump to the other player | Z | [ or Numpad − |
| Jump to your Senate | X | ] or Numpad + |

Both: **Esc** menu, **H** help, **P** pause, **F** speed (x1, x2, x4), **V** zoom out, **C** whole map, **M** music on/off.

### Menu, music and the end of the game

- **Esc** pauses and opens the menu: Resume, Music on/off, How to play, Restart, Exit to title screen.
  Move with W/S or the arrow keys and pick with Space or Enter. Restart and Exit ask first.
- **Music** is three original Roman-style tunes that follow the furthest-along city: Village (only
  tents and hovels), City (any House) and Imperial (a Senate). They are played with short recordings
  of real instruments (`assets/music-samples.js`, built by `tools/make_music_samples.py`). Open
  `music.html` to hear each one. **M** switches music on or off and the game remembers your choice.
  Instrument sounds: FluidR3_GM soundfont by Frank Wen, CC BY 3.0, via gleitz/midi-js-soundfonts.
- **Victory screen**: gold laurels, a fanfare, and a table of each governor's people, homes,
  money, best mood, food and buildings, with Play again or Exit.

### View and camera

The map is a square grid turned slightly (20°) and seen from above at an angle,
drawn in Roman pixel art. W / up moves the cursor up the screen (a little to the right).
People, ox carts and horse caravans have walking animations, with front, back and side views.

**Follow camera** (on at start): one shared camera keeps both cursors in view.
It only uses a few set zoom levels and only pans when a cursor gets near the edge
of the screen, so it stays calm. It zooms out a step when the cursors spread apart
and back in after they have been close for a couple of seconds. Press **C** to switch
to a fixed view of the whole map and back. Tune it in `config.js` under `camera`.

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
| House | 10 | 1×1 | Needs a road within 2 tiles. Tent 5 → Hovel 10 (water) → House 20 (water + food) people |
| Road | 2 | 1×1 | Must join the main road, or nothing on it works |
| Clear | 0 / 3 | 1×1 | Removes your own building or rubble (free), or chops down trees (3 denarii) |
| Farm | 40 | 3×3 | Fertile soil only. 15 jobs. Sends carts of food to the nearest market within 40 road tiles |
| Market | 40 | 2×2 | 8 jobs. Feeds houses that have it as their nearest market within 20 road tiles (closest first when food is short). Also stores food and carts it on to other markets up to 40 road tiles away |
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

Farms send a cart for every full load of 10 food, so several carts can be on the road at once.
Markets double as granaries. A market with spare food sends carts of up to 30 food (up to 3
a month) to a linked market (within 40 road tiles) until that one has caught up, so a chain
of markets can feed a district far from the farms.
Markets even out their food: each sends carts to the neediest market it links to.
Spare food is only sold once every market in the connected chain has a full store (40).

Each house keeps a small store of about 2 months of food. A house only drops a level once
its store is empty, so one bad month doesn't wreck a street. When placing a farm or market: **gold dots** on roads = in reach of
your markets, **gold lines** = market links, **green lines** = farm to market.

### Fire

Buildings slowly heat up (an **orange triangle** means high risk) and catch fire at 100%.
Fire spreads risk to neighbours and leaves **rubble**, which you remove with Clear.
A prefect walking past resets the risk and puts out fires.

### Signs on the map

| Sign | Meaning |
|---|---|
| Blue dot on a house | Has water |
| Yellow dot on a house | Has food |
| Red **!** | Not joined to the main road |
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
| `src/game.js` | Drawing, camera, controls, menus and the info bars |
| `src/music.js` | The background music (three tunes by city stage) and victory fanfare |
| `assets/music-samples.js` | Recorded instrument notes the music plays (CC BY 3.0) |
| `music.html` | Music preview page |
| `assets/sprites.js` | The pixel art pictures (made by `tools/make_sprites.py`) |
| `tools/make_sprites.py` | Draws all the pixel art (`python3 tools/make_sprites.py`, needs Pillow) |
| `lib/phaser.min.js` | [Phaser 3.90](https://phaser.io), the free game library we use (MIT licence) |
| `tests/sim.test.js` | Automatic checks of the rules (`node tests/sim.test.js`) |

## Roadmap

- **Phase 1** (this): map, two cities, housing, migration, farms, markets, wells.
- **Phase 2**: shared objective, close vs far city effects, trade, buffs, army and computer enemy.
- **Phase 3**: civil war, raids, wild animals, more unit types, online play.
