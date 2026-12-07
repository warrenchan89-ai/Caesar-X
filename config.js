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
    width: 64,         // map width in tiles
    height: 36,        // map height in tiles
    tileSize: 20,      // pixels per tile (bigger = bigger picture)
    seed: 7,           // change this number to get a different map
    forests: 7,        // how many patches of trees
  },

  // ---------------- TIME ----------------
  // One "month" is one tick of the city simulation.
  secondsPerMonth: 3,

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
  foodReserve: 40,          // food kept in store before the rest is sold

  // ---------------- BUILDINGS ----------------
  //  cost    = denarii to place it
  //  w, h    = size in tiles
  //  workers = jobs it gives (it works at full speed only when full)
  //  radius  = how far (in tiles) it reaches houses
  buildings: {
    house:  { name: 'House',  cost: 10, w: 1, h: 1 },
    road:   { name: 'Road',   cost: 2,  w: 1, h: 1 },
    farm:   { name: 'Farm',   cost: 40, w: 3, h: 3, workers: 15, foodPerMonth: 15 },
    market: { name: 'Market', cost: 40, w: 2, h: 2, workers: 8,  radius: 6 },
    well:   { name: 'Well',   cost: 5,  w: 1, h: 1, radius: 2 },
  },

  // ---------------- HOUSES ----------------
  //  Level 1 needs a road. Level 2 also needs water (a well).
  //  Level 3 also needs food (a working market with food in store).
  houseLevels: [
    { name: 'Tent',  capacity: 5,  taxPerPerson: 0.10 },
    { name: 'Hut',   capacity: 10, taxPerPerson: 0.15 },
    { name: 'Villa', capacity: 20, taxPerPerson: 0.20 },
  ],
  foodPerPersonPerMonth: 0.1,  // food eaten by each person in a house served by a market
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
  arrivalsBase: 2,           // settlers per month when mood is just good enough
  arrivalsPerMoodPoints: 5,  // +1 settler per month for every this many mood points above moodToArrive
  leaveShare: 0.03,          // share of people who leave each month when mood is too low

  // ---------------- PLAYERS ----------------
  players: [
    { name: 'Player 1', color: '#e0523f', startX: 12, startY: 18 },
    { name: 'Player 2', color: '#3f86e0', startX: 51, startY: 18 },
  ],
};
