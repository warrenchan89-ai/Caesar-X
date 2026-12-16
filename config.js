// =====================================================================
//  CIVITAS: TWO HILLS OF ROME - GAME SETTINGS
// ---------------------------------------------------------------------
//  This is the ONE file to edit when you want to tune the game.
//  Change a number, save the file, then refresh the browser page.
//
//  Rules for editing safely:
//   - Only change the numbers (or text inside "quotes").
//   - Keep every comma at the end of a line.
//   - Lines starting with // are notes for you; the game ignores them.
// =====================================================================

window.CONFIG = {

  // ---------------- MAP ----------------
  map: {
    width: 180,        // map width in tiles
    height: 120,       // map height in tiles
    tileSize: 20,      // pixels per tile (bigger = bigger picture)
    seed: 7,           // change this number to get a different map
    forests: 56,       // how many patches of trees
    riverWidth: 4,     // the river is this many tiles wide (sometimes one more)
    valleyPatches: 7,  // each side has one fertile valley beside the river or a lake, made of this many patches (farms only grow on fertile soil)
    valleyRadius: 8,   // how spread out the valley's patches are
    fertileSpecks: 6,  // small fertile specks scattered elsewhere on each side (most of them near water)
    resourceValleyGap: 34, // rock and ore stay at least this many tiles from a fertile valley
    stoneIronGap: 30,  // rock and ore stay at least this many tiles apart from each other
    fishShoals: 12,    // fish shoals in the river and lakes (fishing boats sail out to them)
    rockOutcrops: 5,   // grey rock outcrops on each side of the river (quarries are built beside them)
    orePatches: 3,     // rusty iron ore patches on each side of the river (mines are built on them)
    ironFarmPatches: 2, // small fertile patches near each iron region, so a mining town can feed itself
    ironFarmDist: 9,   // ...about this many tiles from the middle of the iron
    resourceKeepOut: 14, // rock and ore stay at least this many tiles from each player's start
  },

  birds: 25,         // gulls flying over the map (just for looks)
  flockEverySeconds: 30, // now and then a small V of birds crosses the whole map
  fishJumpSeconds: 1.2,  // a fish leaps out of the water about this often

  // ---------------- TIME ----------------
  // One "month" is one tick of the city simulation.
  secondsPerMonth: 3,
  walkerStepSeconds: 0.25, // walkers move one road tile this often

  // ---------------- WIN AND LOSE ----------------
  winPopulation: 2500,      // both cities added together
  // Map 1 on the title screen: learn the basics. No walls, army, bandits, raids or invasion.
  tutorial: { winPopulation: 1500, noBuild: ['wall', 'barracks', 'fort_jav', 'fort_cav', 'fort_sco'] },
  brokeMonthsToLose: 12,    // you lose if BOTH players are in debt this many months in a row

  // ---------------- MONEY ----------------
  wellsShared: true,        // any well waters both cities' houses (from the start)
  startGap: 5,              // both players' cursors start side by side, this many tiles either side of the bridge
  startMoney: 1000,         // denarii each player starts with
  defaultTax: 8,            // tax rate % at the start
  minTax: 0,
  maxTax: 20,
  wagePerWorker: 0.3,       // denarii per worker per month (paid by the city)
  foodSellPrice: 1,         // denarii for each unit of spare food sold
  marketReserve: 40,        // food each market keeps before the rest is sold
  marketShareAbove: 20,     // a market with at least this much food carts some to a linked market that has less

  // ---------------- TRADE ----------------
  //  When BOTH cities have a working trading post, each earns this every month:
  //  perPerson x (both cities' people added together) x distance factor (further apart = more).
  trade: {
    perPerson: 0.03,
    soloFactor: 1.5,          // one player: your post alone earns perPerson x your people x this
    distanceBonusPerTile: 0.01,    // separate cities: the factor grows this much per road tile between the two posts...
    maxDistanceFactor: 2.5,        // ...up to this (linked cities get no distance bonus)
    traderEveryMonths: 4,          // a trader caravan comes in at one end of the main road this often, visits each trading post, then leaves at the other end
    traderGrain: 20, traderFish: 10, // food a trader sells to each trading post it visits (markets nearby fetch it like from a warehouse)
    traderFoodPrice: 1.5,          // denarii you pay for each unit of that food
    postFoodCap: 60,               // most food a trading post holds
  },

  // ---------------- PORT (trade with cities off the map) ----------------
  //  Warehouses cart their spare goods to the port, where ships buy them; ships also
  //  bring stone and iron when a city runs short (carted from the port to its warehouse).
  portTrade: {
    sell: { grain: 1.5, fish: 1.5, tools: 6, weapons: 8 },   // denarii you get for each unit
    keep: { grain: 100, fish: 60, tools: 20, weapons: 40 },  // each warehouse keeps this much before selling
    buy: { stone: 4, iron: 5 },          // denarii you pay for each unit
    buyBelow: { stone: 20, iron: 10 },   // ...bought when your warehouses hold less than this (iron only if you have a smithery)
    buyLoad: 20,                         // units per purchase (at most one of each a month)
    autoBuy: ['iron'],                   // bought by itself when short; stone is only ordered when you try to build without enough
    cartLoad: 30, cartsPerMonth: 3,      // carts of spare goods to the port
    ships: 3, dockSteps: 36,             // merchant ships taking turns at the port, and how long each stays moored (looks only)
  },

  // ---------------- BANDITS ----------------
  //  Now and then bandits block a road that carts or traders use, out in the wilderness
  //  (at least wildDistance tiles from any Hovel or better, outside Senate areas), at the
  //  spot nearest a city. Carts and traders stop there. Prefects band together, fight
  //  (weapons from a warehouse make each blow count double) until the bandits flee.
  // The great invasion: the end of the game. Beat the invaders (or let Rome's army do it) to win.
  // Units shown bigger than drawn (Warren 2026-12-16): people at a legionary's size, carts filling the road, elephants 1.5x.
  unitScale: {
    prefect: 1.7, firefighter: 1.7, settler: 1.7, fighter: 1.7, cheer: 1.7, dance: 1.7, bandit: 1.7,
    cart: 1.5, stonecart: 1.5, ironcart: 1.5, fishcart: 1.5, toolscart: 1.5, weaponscart: 1.5, baggage: 1.5, caravan: 1.5,
    elephant: 1.5, elephanthit: 1.5,
  },
  invasion: {
    startPop: 3000,        // both cities together: Carthage's army is sighted... (Warren 2026-12-16: was 2000)
    warnMonths: 6,         // ...and arrives this many months later
    men: 2000,             // Carthaginians (with war elephants)
    columns: 7,            // marching in side by side...
    frontShare: 0.5,       // ...spread along about half of one side of the map
    elephantsPerColumn: 2, // (looks: elephants lead each column)
    speed: 0.375,          // tiles per step: half a raid's speed
    front: 150,            // only this many of a column fight a legion at once (so it can, in theory, be beaten)
    wreckPerStep: 12,      // damage to a building per step per column (100 = a small building)
    rescueAfter: 8,        // buildings wrecked before Rome sends its army...
    rescueMonths: 30,      // ...or after this many months if they can't reach anything
    rescueDelay: 2,        // months between the "Rome's army is coming" badge and its arrival
    rescueMen: 2000,       // the Roman army: as big as Carthage's, and it always wins
    rescueCohorts: 6,      // legionary bands
    rescueScorpions: 2,    // scorpion batteries (shoot from afar)
    scorpionShare: 0.15,   // share of the Roman army in the scorpion batteries
    scorpionRange: 5,
    rescueSpeed: 1.2,
    battleSeconds: 180,    // the battle lasts about 3 minutes (at normal speed)
    romanLossShare: 0.55,  // Roman losses compared with Carthage's (it swings back and forth)
    helpShare: 0.15, chargeEvery: 80, chargeSteps: 12, chargeReach: 6, chargeHit: 6, fanGroups: 3, fanSpread: 10,
     romanFloor: 0.4,       // a Roman band never drops below this share (Rome always wins)
    fleeAt: 1 / 3,         // Carthage runs once down to a third
    fleeSpeed: 1.2,
    cheerSteps: 48,        // the legions cheer (about 12 s) before the victory screen
  },


  bandits: {
    startPop: 1500,        // no bandits until both cities together have this many people
    firstDelay: 3,         // ...then the first blockade comes this many months later
    everyMonths: 10,       // on average this many months between blockades
    wildDistance: 12,      // tiles from the nearest Hovel-or-better house
    minUse: 6,             // a road must carry at least this much traffic (cart steps, fading) to be worth blocking
    strength: 100,         // the blockade's strength; each blow takes some off
    crew: 3,               // prefects sent to fight
    crewRange: 90,         // road tiles from a prefecture to the blockade
    blow: 6,               // strength each prefect takes off per fight (every month at the blockade)
    weaponBonus: 2,        // ...times this with a weapon (one used per prefect per fight)
    fightEverySteps: 6,    // walker steps between fights
    regen: 10,             // a blockade nobody is fighting gets this much strength back each month
    cheerSteps: 16,        // steps the prefects dance (about 4 seconds) before going home
    shown: 4,              // thieves drawn at a blockade (looks only)
  },

  // ---------------- WALLS, RAIDS AND THE ARMY ----------------
  //  Raiders walk in from the map edge. Walls (key 6 group), gatehouses (a wall placed on a
  //  road), forest, rock and water stop them. Anything they can't reach is safe.
  wallTax: 0.1,            // houses inside a closed ring round your Senate pay 10% more tax
  raids: {
    startPop: 2000,        // a warning comes when both cities together reach this many people, or a Senate is built (whichever is first)...
    warnMonths: 20,        // ...and the first raid comes this many months later (1 month = 3 seconds)
    everyMonths: 24,       // then about this many months between raids (20% either way)
    size: 24,              // pikemen in the first raid...
    growth: 3,             // ...and this many more in each raid after it
    maxSize: 48,           // (a full legion can still beat the biggest raid)
    speed: 0.75,           // tiles per step (a bit faster than people walking)
    prefectSlow: 0.5, slowRange: 2,   // a prefect within slowRange tiles halves their speed (prefects can't kill them)
    wreckHP: 100,          // how much wrecking a farm, warehouse or prefecture takes...
    wreckRate: 0.3,        // ...each pikeman does this much per step
    wreckMax: 4,           // they leave the map after wrecking this many buildings
    chargeRange: 3,        // they charge a legion that comes this close
    hit: 0.06,             // each man (or soldier) in reach knocks out this many enemies per fight
    fightEverySteps: 2,
    scoutMonths: 10,       // a cavalry fort's scouts tell you this many months ahead where the next raid comes from (without one: just a warning)
    finalWarnMonths: 3,    // a last reminder banner this many months before each raid
  },
  army: {
    legion: 96,            // soldiers in a full legion (one legion per fort)
    banditHit: 0.1,        // blockade strength a soldier takes off per fight
    trainPerMonth: 8,      // soldiers a fully staffed Barracks trains each month (one weapon each, from your warehouses)
    forgeFactor: 5,        // ...this many times faster when the Barracks, a mine and a smithery all stand in Senate auras
    minSoldiers: 6,        // a legion marches out only with at least this many soldiers
    sight: 15,             // a legion attacks raiders that come within this many tiles of it or of its post (rally flag, or its fort)
    chaseFactor: 1.5,      // ...and gives up the chase once they are sight x this from the post
    javelin: { speed: 0.5, range: 3, attack: 1, hurt: 0.5 },     // slow, throws from 3 tiles away, pikes hurt them half as much
    cavalry: { speed: 1.5, range: 1, attack: 1.3, hurt: 1.2 },   // fast, hits hard up close, but pikes hurt them more
    scorpion: { speed: 0.4, range: 6, attack: 1.1, hurt: 1.6, elephants: 1.5 },   // bolt-throwers: shoot from 6 tiles, very slow, weak up close, +50% vs Carthage's elephants
  },

  // ---------------- BUILDINGS ----------------
  //  cost    = denarii to place it
  //  w, h    = size in tiles
  //  workers = jobs it gives (it works at full speed only when full)
  //  fireRate    = fire risk added each month (fire starts at 100)
  //  walkerRange = how many road tiles its walker roams before heading home
  //  radius      = (well only) how far in tiles it reaches, in a square, no road needed
  buildings: {
    house:      { name: 'House',      cost: 10, w: 1, h: 1, fireRate: 2 },
    road:       { name: 'Road',       cost: 2,  w: 1, h: 1 },
    farm:       { name: 'Farm',       cost: 40, w: 3, h: 3, workers: 15, food: 'grain', foodPerMonth: 15, fireRate: 2,
                  needsFertile: true, cartLoad: 10, cartRange: 40,   // cartRange = max road tiles to a market; with no market that close, carts go to the nearest warehouse instead (any distance)
                  toolsBonus: 0.5,     // a farm with tools grows 50% more
                  toolsMonths: 12,     // a set of tools lasts this many months
                  toolsRange: 10 },    // tools come only from a warehouse within this many road tiles
    wharf:      { name: 'Fishing wharf', cost: 60, w: 2, h: 2, workers: 8, food: 'fish', foodPerMonth: 10, fireRate: 2,
                  needsShore: true, cartLoad: 10, cartRange: 40,    // part water, part land; fish carts go to markets
                  shoalNear: 8 },   // full catch when a fish shoal is within this many water tiles; less the further the boat sails
    market:     { name: 'Market',     cost: 40, w: 2, h: 2, workers: 8,  fireRate: 3,
                  serveRange: 20,                   // families walk up to this many road tiles to their nearest market
                  cartLoad: 10, linkRange: 40, fetchRange: 999,   // linkRange = max road tiles to pass food to another market; fetchRange = how far a hungry market fetches from any warehouse
                  chainCartLoad: 30,               // most food one market-to-market cart carries (smallest is cartLoad)
                  chainCartsPerMonth: 3 },         // most carts a market sends to other markets each month
    tradepost:  { name: 'Trading post', cost: 60, w: 2, h: 2, workers: 4, fireRate: 2, onePerPlayer: true,
                  warehouseRange: 20 },             // one each; must be within this many road tiles of one of your warehouses
    prefecture: { name: 'Prefecture', cost: 30, w: 1, h: 1, workers: 6,  fireRate: 1,
                  walker: 'prefect', walkerRange: 30 },
    well:       { name: 'Well',       cost: 5,  w: 1, h: 1, radius: 2,
                  waterNear: 4,        // within this many tiles of a river or lake it is a fountain...
                  fountainRadius: 3,   // ...which reaches this far
                  luxuryRadius: 4 },   // inside your Senate aura it is a luxury fountain, reaching this far

    // Stone and iron (Phase 2). Carts take each load by road to your nearest warehouse with room.
    //  makes = what it produces, perMonth = how much with every job filled
    quarry:     { name: 'Quarry',     cost: 50, w: 2, h: 2, workers: 10, fireRate: 1,
                  makes: 'stone', perMonth: 4, cartLoad: 4, cartRange: 5, warehouseRange: 5,   // must be within 5 road tiles of your warehouse
                  needsRock: true },                // must touch a grey rock outcrop
    mine:       { name: 'Iron mine',  cost: 60, w: 2, h: 2, workers: 10, fireRate: 1,
                  makes: 'iron', perMonth: 4, cartLoad: 4, cartRange: 5, warehouseRange: 5,
                  needsOre: true },                 // must stand on rusty iron ore ground
    warehouse:  { name: 'Warehouse',  cost: 50, w: 3, h: 3, workers: 4, fireRate: 2,
                  capacity: 4000,                   // most goods it holds (grain, fish, stone, iron, tools, weapons)
                  shareLoad: 30, shareCarts: 6,     // warehouses cart goods to each other (no distance limit): this much per cart, this many carts a month
                  shareSpeed: 4,                    // warehouse-to-warehouse carts move this many road tiles per step (other carts 1, or 2 in the Senate aura)
                  foodMonths: 3,                    // a warehouse near a market aims to hold this many months of food for the houses that market feeds
                  wantIron: 20, wantToolsPerFarm: 2, // a warehouse near a smithery wants this much iron; near farms, this many tools per farm
                  fullShare: 0.8 },                 // a warehouse fuller than this sends goods on to emptier ones
    smithery:   { name: 'Smithery',   cost: 80, w: 2, h: 2, workers: 10, fireRate: 3,
                  crafts: true, perMonth: 2,        // iron turned into tools (until every farm has a set) or weapons
                  cartLoad: 2, cartRange: 10, warehouseRange: 10 }, // must be within 10 road tiles of a warehouse: iron comes from it, tools and weapons go to it

    // Walls and the army (key 6 cycles Prefecture / Wall / Barracks / Javelin fort / Cavalry fort).
    wall:       { name: 'Wall',       cost: 4, stone: 2, w: 1, h: 1 },   // on a road it becomes a free gatehouse
    barracks:   { name: 'Barracks',   cost: 150, w: 3, h: 3, workers: 10, fireRate: 1 },
    fort_jav:   { name: 'Javelin fort', cost: 150, w: 3, h: 6, unit: 'javelin' },   // fort + its drill square in front; no road needed, never burns
    fort_cav:   { name: 'Cavalry fort', cost: 200, w: 3, h: 6, unit: 'cavalry' },
    fort_sco:   { name: 'Scorpion fort', cost: 250, w: 3, h: 6, unit: 'scorpion' },   // bolt-throwers on wheels: long range, slow

    // The port: only ONE on the map, on the harbour site (deep water, marked with an anchor).
    // Whoever builds it first owns it, but both players' warehouses cart spare goods to it to sell.
    port:       { name: 'Port',       cost: 200, w: 3, h: 3, workers: 12, fireRate: 2, needsHarbour: true },

    // The Senate (one per player) fixes your city centre. Buildings inside its
    // aura (a circle auraRadius tiles round it) get bonuses. stone = stone it costs.
    senate:     { name: 'Senate',     cost: 300, stone: 40, w: 3, h: 3, onePerPlayer: true,   // needs no road or workers, never burns
                  wreckFactor: 3,     // raiders take 3x as long to wreck it as a farm
                  auraRadius: 10,
                  walledAuraFactor: 2, // inside a closed wall ring the aura reaches twice as far
                  popShare: 0.5,      // can only be built where at least this share of your people live inside its aura
                  auraMood: 10,       // + mood, scaled by the share of your people living in the aura
                  auraTax: 0.2,       // houses in the aura pay 20% more tax
                  auraOutput: 0.5,    // farms, quarries and mines in the aura make 50% more
                },
  },

  // ---------------- WALKERS ----------------
  walkerServiceRange: 2,   // walkers serve buildings up to this many tiles from the road they walk
  walkerRestSteps: 12,     // steps a walker rests at home before going out again
  peopleSpeed: 0.5,        // people on foot (prefects, settlers, families moving) walk this many tiles per step
  migrantSpeed: 1,         // settlers and moving families ride horse-drawn baggage carts over open ground
  caravanSpeed: 2,         // trade caravans (horses) walk this many tiles per step
  migrantGroup: 10,        // most settlers walking together in one group (bigger, since they walk slowly)
  // Workers fill jobs in this order: food first, then prefectures, then everything else.
  jobPriority: [['farm', 'wharf', 'market'], ['prefecture']],
  jobBaseShare: 0.25,      // but every job building first gets up to this share of its workers
  houseRoadReach: 2,       // a house counts as on a road if a road is within this many tiles

  // ---------------- FIRE ----------------
  //  A building that catches fire is always lost (it ends as rubble). A prefect who
  //  brings water from a well ends the fire at once, so it stops spreading.
  fire: {
    burnMonths: 3,         // months a fire burns (spreading) before the building is rubble
    spreadRisk: 25,        // fire risk added to neighbours each month while burning
    riskFactor: 1.5,         // every building's fireRate is multiplied by this
    earlyPop: 500, earlyFactor: 0.5, // fire risk x0.5 in a city until it has earlyPop people (each city on its own)
    prefectCut: 0.5,       // a prefect walking past keeps this share of the risk (0.5 = halves it, 0 = resets it)
    crewRange: 20,         // a prefect runs at most this many road tiles to a well, and again from the well to the fire
    crewSpeed: 1,          // road tiles a prefect runs each step when fighting a fire (people are slow)
    saves: false,          // true = a prefect with water saves the building
  },
  // Secret test mode (type CAESAR on the title screen): the old, easy fires.
  rainFireFactor: 0.25,   // RAIN cheat: fires start 4x less often
  testModeFire: { burnMonths: 3, riskFactor: 1, prefectCut: 0, crewRange: 40, saves: true },

  music: { volume: 0.22, tempo: 76 },  // background music loudness (0-1) and beats per minute; M turns it on/off

  treeClearCost: 3,        // denarii to chop down the trees on one tile with Clear

  // Split-screen camera (key C switches to the whole map).
  camera: {
    zoom: 0.8,          // how close each view is (1 = closest, smaller = see more)
    farZoom: 0.55,      // key V switches both views to this (a bit further out) and back
    smoothing: 0.12,    // how gently the views glide (smaller = slower)
  },

  houseLevels: [
    { name: 'Tent',  capacity: 5,  taxPerPerson: 0.10, fireRateFactor: 1.5 },
    { name: 'Hovel',  capacity: 10, taxPerPerson: 0.15, fireRateFactor: 1.0 },
    { name: 'House', capacity: 20, taxPerPerson: 0.20, fireRateFactor: 0.8 },
    { name: 'Villa', capacity: 30, taxPerPerson: 0.30, fireRateFactor: 0.7 },
  ],
  //  Tent needs a road + water (a well). Hovel also needs grain. House also needs fish.
  //  Villa: everything a House needs, inside your Senate aura.
  fishPerPersonPerMonth: 0.05, // fish eaten by each person each month
  noWaterGraceMonths: 2,
  downgradeGraceMonths: 2,     // a house drops a level only after missing a need this many months in a row       // a house without water loses one person a month after this many months
  foodPerPersonPerMonth: 0.1,  // food eaten by each person each month
  houseFoodMonths: 2,
  foodWarnMonths: 1,           // warn when a city's stored food (markets + warehouses) lasts less than this          // months of spare food a house keeps, so one bad month doesn't drop its level
  workerShare: 0.25,           // share of people who can work (0.25 = one in four)

  // ---------------- MOOD AND MIGRATION ----------------
  //  Mood is 0-100. Settlers arrive when mood is at or above moodToArrive
  //  and there are empty homes. They leave when mood drops below moodToLeave.
  mood: {
    start: 60,
    base: 50,                // starting point of the mood sum
    jobsBonus: 10,           // + this when everyone has a job
    unemploymentPenalty: 30, // - this when nobody has a job
    foodBonus: 15,           // + this when everyone is fed by a market
    taxPerPoint: 3,          // each % of tax below default adds this, above default removes it
    changeSpeed: 0.2,        // how fast mood moves toward its target (0-1)
    graceWorkers: 12,        // small towns: jobless people only count once you have this many workers
  },
  moodToArrive: 50,
  moodToLeave: 30,
  arrivalsBase: 6,           // fewest settlers per month when mood is just good enough
  arrivalShare: 0.25,        // ...or this share of your free home space each month, if that is more
  arrivalsPerMoodPoints: 3,  // +1 settler per month for every this many mood points above moodToArrive
  leaveShare: 0.03,          // share of people who leave each month when mood is too low

  // ---------------- PLAYERS ----------------
  players: [
    { name: 'Player 1', color: '#e0523f', startX: 35, startY: 57 },
    { name: 'Player 2', color: '#3f86e0', startX: 144, startY: 57 },
  ],
};
