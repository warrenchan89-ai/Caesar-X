// =====================================================================
//  CAESAR X - GAME SETTINGS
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
    width: 96,         // map width in tiles
    height: 64,        // map height in tiles
    tileSize: 20,      // pixels per tile (bigger = bigger picture)
    seed: 7,           // change this number to get a different map
    forests: 16,       // how many patches of trees
    fertilePatches: 6, // patches of fertile soil on each side of the river (farms only grow there)
    rockOutcrops: 3,   // grey rock outcrops on each side of the river (quarries are built beside them)
    orePatches: 2,     // rusty iron ore patches on each side of the river (mines are built on them)
    resourceKeepOut: 10, // rock and ore stay at least this many tiles from each player's start
  },

  // ---------------- TIME ----------------
  // One "month" is one tick of the city simulation.
  secondsPerMonth: 3,
  walkerStepSeconds: 0.25, // walkers move one road tile this often

  // ---------------- WIN AND LOSE ----------------
  winPopulation: 1000,      // both cities added together
  brokeMonthsToLose: 12,    // you lose if BOTH players are in debt this many months in a row

  // ---------------- MONEY ----------------
  startMoney: 500,          // denarii each player starts with
  defaultTax: 8,            // tax rate % at the start
  minTax: 0,
  maxTax: 20,
  wagePerWorker: 0.3,       // denarii per worker per month (paid by the city)
  foodSellPrice: 1,         // denarii for each unit of spare food sold
  marketReserve: 40,        // food each market keeps before the rest is sold
  marketShareAbove: 20,     // a market with at least this much food carts some to a linked market that has less

  // ---------------- TRADE ----------------
  //  When BOTH cities have a working trading post, each earns this every month:
  //  perPerson x (both cities' people added together) x distance factor.
  trade: {
    perPerson: 0.03,
    distancePenaltyPerTile: 0.004, // the factor drops this much per road tile between the two posts
    minDistanceFactor: 0.5,        // but never below this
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
    farm:       { name: 'Farm',       cost: 40, w: 3, h: 3, workers: 15, foodPerMonth: 15, fireRate: 2,
                  needsFertile: true, cartLoad: 10, cartRange: 40 },  // cartRange = max road tiles to a market
    market:     { name: 'Market',     cost: 40, w: 2, h: 2, workers: 8,  fireRate: 3,
                  serveRange: 20,                   // families walk up to this many road tiles to their nearest market
                  cartLoad: 10, linkRange: 40,     // linkRange = max road tiles to pass food to another market
                  chainCartLoad: 30,               // most food one market-to-market cart carries (smallest is cartLoad)
                  chainCartsPerMonth: 3 },         // most carts a market sends to other markets each month
    tradepost:  { name: 'Trading post', cost: 60, w: 2, h: 2, workers: 4, fireRate: 2,
                  warehouseRange: 20 },             // must be within this many road tiles of one of your warehouses
    prefecture: { name: 'Prefecture', cost: 30, w: 1, h: 1, workers: 6,  fireRate: 1,
                  walker: 'prefect', walkerRange: 30 },
    well:       { name: 'Well',       cost: 5,  w: 1, h: 1, radius: 2 },

    // Stone and iron (Phase 2). Carts take each load by road to your nearest warehouse with room.
    //  makes = what it produces, perMonth = how much with every job filled
    quarry:     { name: 'Quarry',     cost: 50, w: 2, h: 2, workers: 10, fireRate: 1,
                  makes: 'stone', perMonth: 4, cartLoad: 4, cartRange: 80,
                  needsRock: true },                // must touch a grey rock outcrop
    mine:       { name: 'Iron mine',  cost: 60, w: 2, h: 2, workers: 10, fireRate: 1,
                  makes: 'iron', perMonth: 4, cartLoad: 4, cartRange: 80,
                  needsOre: true },                 // must stand on rusty iron ore ground
    warehouse:  { name: 'Warehouse',  cost: 40, w: 2, h: 2, workers: 4, fireRate: 2,
                  capacity: 200 },                  // most stone + iron it holds

    // The Senate (one per player) fixes your city centre. Buildings inside its
    // aura (a circle auraRadius tiles round it) get bonuses. stone = stone it costs.
    senate:     { name: 'Senate',     cost: 300, stone: 40, w: 3, h: 3, workers: 10, fireRate: 1,
                  auraRadius: 10,
                  auraMood: 10,       // + mood, scaled by the share of your people living in the aura
                  auraTax: 0.2,       // houses in the aura pay 20% more tax
                  auraOutput: 0.5,    // farms, quarries and mines in the aura make 50% more
                },
  },

  // ---------------- WALKERS ----------------
  walkerServiceRange: 2,   // walkers serve buildings up to this many tiles from the road they walk
  walkerRestSteps: 12,     // steps a walker rests at home before going out again
  migrantSpeed: 2,         // settlers walk this many tiles per step (faster than workers)
  migrantGroup: 5,         // most settlers walking together in one group
  houseRoadReach: 2,       // a house counts as on a road if a road is within this many tiles

  // ---------------- FIRE ----------------
  fire: {
    burnMonths: 3,         // months a fire burns before the building is rubble
    spreadRisk: 25,        // fire risk added to neighbours each month while burning
    crewRange: 40,         // a prefect runs at most this many road tiles to a well, and again from the well to the fire
    crewSpeed: 2,          // road tiles a prefect runs each step when fighting a fire
  },

  // ---------------- HOUSES ----------------
  //  Level 1 needs a road. Level 2 also needs water (a well).
  //  Level 3 also needs food (from the nearest market by road, if it has enough).
  music: { volume: 0.22, tempo: 76 },  // background music loudness (0-1) and beats per minute; M turns it on/off

  treeClearCost: 3,        // denarii to chop down the trees on one tile with Clear

  // Split-screen camera (key C switches to the whole map).
  camera: {
    zoom: 0.8,          // how close each view is (1 = closest, smaller = see more)
    smoothing: 0.12,    // how gently the views glide (smaller = slower)
  },

  houseLevels: [
    { name: 'Tent',  capacity: 5,  taxPerPerson: 0.10, fireRateFactor: 1.5 },
    { name: 'Hovel',  capacity: 10, taxPerPerson: 0.15, fireRateFactor: 1.0 },
    { name: 'House', capacity: 20, taxPerPerson: 0.20, fireRateFactor: 0.8 },
  ],
  foodPerPersonPerMonth: 0.1,  // food eaten by each person each month
  houseFoodMonths: 2,          // months of spare food a house keeps, so one bad month doesn't drop its level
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
  arrivalsBase: 6,           // settlers per month when mood is just good enough
  arrivalsPerMoodPoints: 3,  // +1 settler per month for every this many mood points above moodToArrive
  leaveShare: 0.03,          // share of people who leave each month when mood is too low

  // ---------------- PLAYERS ----------------
  players: [
    { name: 'Player 1', color: '#e0523f', startX: 18, startY: 29 },
    { name: 'Player 2', color: '#3f86e0', startX: 77, startY: 29 },
  ],
};
