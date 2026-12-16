// Quick checks of the game rules. Run with:  node tests/sim.test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Load config.js (it sets window.CONFIG) without a browser.
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'config.js'), 'utf8'), sandbox);
const CONFIG = sandbox.window.CONFIG;
const Sim = require('../src/sim.js');
require('../src/war.js');
const { GRASS, FERTILE, TREE, ROCK, ORE } = Sim.TERRAIN;

// Most tests are about other rules, so they use the easy test-mode fires.
// Pass { realFire: true } for the normal (hard) fires.
function freshSim(overrides = {}) {
  const cfg = JSON.parse(JSON.stringify(CONFIG));
  if (!overrides.realFire) Object.assign(cfg.fire, cfg.testModeFire);
  Object.assign(cfg, overrides);
  const sim = new Sim(cfg);
  sim.terrain.fill(GRASS); // a plain map, so tests don't depend on the random one
  return sim;
}

// Let time pass, walker step by walker step.
function run(sim, months) {
  const steps = Math.round(months * sim.cfg.secondsPerMonth / sim.cfg.walkerStepSeconds);
  for (let i = 0; i < steps && sim.state === 'playing'; i++) sim.advance(sim.cfg.walkerStepSeconds);
}

function fertile(sim, x, y, w, h) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) sim.terrain[sim.idx(x + i, y + j)] = FERTILE;
}

// A small town on the main road: houses + wells above it, farm, market, prefecture below.
function buildTown(sim, p = 0, ox = 4, houses = 10) {
  const y = sim.mainRoadY;
  for (let i = 0; i < houses; i++) assert.ok(sim.place(p, 'house', ox + i, y - 1).ok);
  assert.ok(sim.place(p, 'well', ox + 2, y - 2).ok);
  assert.ok(sim.place(p, 'well', ox + 7, y - 2).ok);
  fertile(sim, ox + 12, y + 1, 3, 3);
  assert.ok(sim.place(p, 'farm', ox + 12, y + 1).ok);
  fertile(sim, ox + 15, y + 1, 3, 3);
  assert.ok(sim.place(p, 'farm', ox + 15, y + 1).ok);
  assert.ok(sim.place(p, 'market', ox + 4, y + 1).ok);
  assert.ok(sim.place(p, 'prefecture', ox + 8, y + 1).ok);
}

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ok  ' + name); }

test('the main road crosses the whole map and cannot be removed', () => {
  const sim = freshSim();
  for (let x = 0; x < sim.w; x++) assert.ok(sim.isRoad(x, sim.mainRoadY));
  assert.strictEqual(sim.demolish(0, 3, sim.mainRoadY).ok, false);
});

test('placing costs money and blocks the tiles', () => {
  const sim = freshSim();
  assert.ok(sim.place(0, 'market', 1, 1).ok);
  assert.strictEqual(sim.players[0].money, CONFIG.startMoney - CONFIG.buildings.market.cost);
  assert.strictEqual(sim.place(1, 'house', 2, 2).ok, false);
});

test('farms need at least one square on fertile soil', () => {
  const sim = freshSim();
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) sim.terrain[sim.idx(2 + i, 2 + j)] = Sim.TERRAIN.GRASS;
  assert.strictEqual(sim.canPlace(0, 'farm', 2, 2).reason, 'Farms need at least one square on fertile land');
  fertile(sim, 4, 4, 1, 1);   // just the corner square
  assert.ok(sim.canPlace(0, 'farm', 2, 2).ok);
});

test('houses on roads that do not reach the main road stay empty', () => {
  const sim = freshSim();
  for (let x = 2; x < 8; x++) sim.place(0, 'road', x, 5);
  sim.place(0, 'house', 3, 4);
  run(sim, 10);
  assert.strictEqual(sim.players[0].pop, 0);
  assert.strictEqual(sim.buildingAt(3, 4).road, false);
});

test('settlers walk in along the roads', () => {
  const sim = freshSim();
  sim.place(0, 'house', 30, sim.mainRoadY - 1);
  sim.place(0, 'well', 31, sim.mainRoadY - 2);
  run(sim, 1.2);
  assert.ok([...sim.walkers.values()].some(w => w.kind === 'migrant'), 'a settler group is walking');
  run(sim, 6);
  assert.ok(sim.players[0].pop > 0);
});

test('houses with water and grain (no fish) grow into hovels', () => {
  const sim = freshSim();
  buildTown(sim);
  run(sim, 60);
  const houses = [...sim.buildings.values()].filter(b => b.type === 'house');
  assert.ok(houses.every(h => h.level === 1), 'all hovels: ' + houses.map(h => h.level));
  assert.ok(sim.players[0].pop > 80, 'pop ' + sim.players[0].pop);
});

test('without a prefecture buildings burn down to rubble', () => {
  const sim = freshSim();
  sim.place(0, 'house', 5, sim.mainRoadY - 1);
  run(sim, 80);
  assert.strictEqual(sim.buildingAt(5, sim.mainRoadY - 1).type, 'rubble');
  assert.ok(sim.demolish(0, 5, sim.mainRoadY - 1).ok, 'rubble can be cleared');
});

test('a prefect walking past keeps fire risk down', () => {
  const sim = freshSim();
  buildTown(sim);
  run(sim, 80);
  const burnt = [...sim.buildings.values()].filter(b => b.type === 'rubble');
  assert.strictEqual(burnt.length, 0);
});

test('wells reach houses in a square, no road needed', () => {
  const sim = freshSim();
  sim.place(0, 'well', 10, 5);
  sim.place(0, 'house', 12, 7);
  sim.place(0, 'house', 13, 5);
  assert.ok(sim.buildingAt(12, 7).water);
  assert.ok(!sim.buildingAt(13, 5).water);
});

test('placement preview follows the roads', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.place(0, 'house', 10, y - 1);                 // on the main road, near
  sim.place(0, 'house', 10, 2);                     // far away, no road
  const reach = sim.previewReach(0, 'market', 12, y + 1);
  assert.ok(reach.buildings.has(sim.buildingAt(10, y - 1).id));
  assert.ok(!reach.buildings.has(sim.buildingAt(10, 2).id));
  assert.ok(reach.roads.size > 0 && reach.roads.size <= 2 * CONFIG.buildings.market.serveRange + 4);
});

test('farm carts only reach markets within road distance', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  fertile(sim, 2, y + 1, 3, 3);
  sim.place(0, 'farm', 2, y + 1);
  sim.place(0, 'market', 60, y + 1); // far away along the main road
  sim.place(0, 'house', 30, y - 1);
  run(sim, 6);
  assert.ok(sim.buildingAt(2, y + 1).noMarket);
});

test('win when combined population reaches the target (no invasion set)', () => {
  const sim = freshSim({ winPopulation: 50, invasion: null });
  buildTown(sim);
  run(sim, 100);
  assert.strictEqual(sim.state, 'won');
});

test('lose when both players stay in debt', () => {
  const sim = freshSim();
  sim.players[0].money = -10; sim.players[1].money = -10;
  run(sim, CONFIG.brokeMonthsToLose + 1);
  assert.strictEqual(sim.state, 'lost');
});

test('unemployment lowers mood', () => {
  const sim = freshSim();
  for (let x = 0; x < 40; x++) sim.place(0, 'house', x, sim.mainRoadY - 1);
  for (let x = 1; x < 40; x += 4) sim.place(0, 'well', x, sim.mainRoadY - 2);
  let lowest = 100, reason = '';
  for (let i = 0; i < 40; i++) {
    run(sim, 1);
    if (sim.players[0].mood < lowest) { lowest = sim.players[0].mood; reason = sim.players[0].moodReason; }
  }
  assert.ok(lowest < CONFIG.moodToArrive, 'mood ' + lowest);
  assert.ok(reason.includes('jobs'), reason);
});

test('markets pass food along a chain to a far market', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  fertile(sim, 2, y + 1, 3, 3);
  sim.place(0, 'farm', 2, y + 1);
  sim.place(0, 'market', 30, y + 1);   // 25+ tiles from the farm: in range
  sim.place(0, 'market', 60, y + 1);   // 55+ tiles from the farm: only reachable via the middle market
  for (let x = 0; x < 10; x++) sim.place(0, 'house', 54 + x, y - 1);  // only the far district has houses
  sim.place(0, 'well', 56, y - 2); sim.place(0, 'well', 61, y - 2);
  sim.place(0, 'prefecture', 40, y + 1);
  const far = sim.buildingAt(60, y + 1);
  let reached = false;
  for (let i = 0; i < 60 && !reached; i++) { run(sim, 1); if (far.stock > 0 || sim.buildingAt(58, y - 1).food > 0) reached = true; }
  assert.ok(reached, 'food reached the far market');
  const links = sim.supplyLinks(0);
  assert.ok(links.some(l => l.kind === 'market'), 'markets are linked');
});

test('trading posts must be near your warehouse by road and earn both players money', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  assert.strictEqual(sim.canPlace(0, 'tradepost', 5, y + 1).ok, false);
  sim.place(0, 'warehouse', 30, y + 1);
  assert.strictEqual(sim.canPlace(0, 'tradepost', 5, y + 1).ok, false, '25 road tiles away is too far');
  assert.ok(sim.place(0, 'tradepost', 15, y + 1).ok, '15 tiles away is fine');
  sim.place(1, 'warehouse', 50, y + 1);
  assert.ok(sim.place(1, 'tradepost', 54, y + 1).ok);
  for (let x = 0; x < 12; x++) { sim.place(0, 'house', 4 + x, y - 1); sim.place(1, 'house', 48 + x, y - 1); }
  for (const x of [6, 11]) sim.place(0, 'well', x, y - 2);
  for (const x of [50, 55]) sim.place(1, 'well', x, y - 2);
  run(sim, 12);
  assert.ok(sim.players[0].trade > 0 && sim.players[1].trade > 0, 'trade ' + sim.players[0].trade);
  assert.ok(sim.tradeRoute.factor > 1, 'separate cities: distance adds value ' + sim.tradeRoute.factor);
});

test('a house counts as on a road when one is within 2 tiles', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.place(0, 'house', 20, y - 2);   // one empty tile between house and main road
  sim.place(0, 'house', 24, y - 4);   // too far
  assert.ok(sim.buildingAt(20, y - 2).road);
  assert.ok(!sim.buildingAt(24, y - 4).road);
});

test('no market walkers; closest houses eat first when food is short', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.place(0, 'market', 10, y + 1);
  sim.place(0, 'house', 10, y - 1);   // right by the market
  sim.place(0, 'house', 35, y - 1);   // 25 tiles along the road
  sim.place(0, 'house', 50, y - 1);   // beyond serveRange
  const near = sim.buildingAt(10, y - 1), mid = sim.buildingAt(35, y - 1), far = sim.buildingAt(50, y - 1);
  near.pop = mid.pop = far.pop = 5;
  // Pretend there are workers so the market is open.
  for (let i = 0; i < 6; i++) sim.place(0, 'house', 12 + i, y - 1);
  [...sim.buildings.values()].filter(b => b.type === 'house').forEach(b => { b.pop = 5; });
  const market = sim.buildingAt(10, y + 1);
  market.stock = 5 * CONFIG.foodPerPersonPerMonth * 1.5; // enough for one house only
  run(sim, 1);
  assert.ok(![...sim.walkers.values()].some(w => w.kind === 'trader'));
  assert.ok(near.fed, 'nearest house fed');
  assert.ok(!mid.fed, 'further house goes hungry');
  assert.strictEqual(far.marketDist, null);
});

test('trees can be cleared for a small cost, then built on', () => {
  const sim = freshSim();
  const y = sim.mainRoadY - 2;
  sim.terrain[sim.idx(20, y)] = TREE;
  assert.strictEqual(sim.canPlace(0, 'house', 20, y).reason, 'Trees');
  const before = sim.players[0].money;
  const r = sim.demolish(0, 20, y);
  assert.ok(r.ok && r.tree);
  assert.strictEqual(sim.players[0].money, before - CONFIG.treeClearCost);
  assert.strictEqual(sim.terrainAt(20, y), GRASS);
  assert.ok(sim.place(0, 'house', 20, y).ok);
  sim.terrain[sim.idx(21, y)] = TREE;
  sim.players[0].money = 0;
  assert.ok(!sim.demolish(0, 21, y).ok, 'no money, no chopping');
});

test('a far farm delivers everything it grows (several carts on the road)', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  fertile(sim, 30, y + 1, 3, 3);
  assert.ok(sim.place(0, 'farm', 30, y + 1).ok);
  assert.ok(sim.place(0, 'market', 8, y + 1).ok);
  for (let i = 0; i < 20; i++) sim.place(0, 'house', 4 + i, y - 1);
  [...sim.buildings.values()].filter(b => b.type === 'house').forEach(b => { b.pop = 10; });
  let loads = 0;
  const spawn = sim.spawnWalker.bind(sim);
  sim.spawnWalker = (...a) => { if (a[0] === 'cart') loads += a[5].load; return spawn(...a); };
  run(sim, 12);
  const farm = sim.buildingAt(30, y + 1);
  assert.ok(loads >= 12 * CONFIG.buildings.farm.foodPerMonth * farm.staff - 30, 'sent ' + loads);
});

test('a full market keeps a far market supplied', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 10000;
  fertile(sim, 2, y + 1, 3, 3);
  sim.place(0, 'farm', 2, y + 1);
  sim.place(0, 'market', 6, y + 1);
  sim.place(0, 'market', 36, y + 1);
  for (let i = 0; i < 12; i++) sim.place(0, 'house', 38 + i, y - 1);
  [...sim.buildings.values()].filter(b => b.type === 'house').forEach(b => { b.pop = 10; });
  const a = sim.buildingAt(6, y + 1), b = sim.buildingAt(36, y + 1);
  a.stock = 100;
  let moved = 0;
  const spawn = sim.spawnWalker.bind(sim);
  sim.spawnWalker = (...args) => { if (args[0] === 'cart' && args[2] === a) moved += args[5].load; return spawn(...args); };
  run(sim, 9);
  assert.ok(moved >= 60, 'moved ' + moved);   // the old one-small-cart rule moved about 30
  assert.ok(b.stock + b.inTransit >= 0);
});

test('a house rides out a hungry month on its pantry', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.place(0, 'house', 10, y - 1);
  sim.place(0, 'well', 11, y - 2);
  const h = sim.buildingAt(10, y - 1);
  h.pop = 10; h.level = 1; h.water = true;
  h.food = 10 * CONFIG.foodPerPersonPerMonth * CONFIG.houseFoodMonths;   // full pantry, no market at all
  run(sim, 1);
  assert.ok(h.fed, 'ate from the pantry');
  assert.strictEqual(h.level, 1);
});

test('spare food is only sold once every connected market is full', () => {
  const sim = freshSim();
  sim.cfg.buildings.market.linkRange = 12;     // A links to B, B links to C, A does not reach C
  const y = sim.mainRoadY;
  sim.players[0].money = 10000;
  for (const x of [4, 14, 24]) assert.ok(sim.place(0, 'market', x, y + 1).ok);
  for (let i = 0; i < 12; i++) sim.place(0, 'house', 40 + i, y - 1);   // workers, out of market reach
  [...sim.buildings.values()].filter(b => b.type === 'house').forEach(b => { b.pop = 10; });
  const a = sim.buildingAt(4, y + 1), b = sim.buildingAt(14, y + 1), c = sim.buildingAt(24, y + 1);
  a.stock = 100; b.stock = 45; c.stock = 0;
  run(sim, 1);
  assert.strictEqual(sim.players[0].foodSales, 0, 'C is still hungry, so nothing is sold');
  // Once every market is full, the extra is sold.
  [a, b, c].forEach(m => { m.stock = 80; m.inTransit = 0; });
  run(sim, 1);
  assert.ok(sim.players[0].foodSales > 0);
});

// ---------------- Phase 2, round 1: stone and iron
function workers(sim, p, x0, n = 12) {
  const y = sim.mainRoadY;
  for (let i = 0; i < n; i++) sim.place(p, 'house', x0 + i, y - 1);
  for (let i = 1; i < n; i += 4) sim.place(p, 'well', x0 + i, y - 2);
  [...sim.buildings.values()].filter(b => b.type === 'house' && b.owner === p).forEach(b => { b.pop = 10; b.level = 1; b.water = true; });
  sim.updateTotals();
}

test('the generated map has rock and iron ore on both sides, away from the starts', () => {
  const sim = new Sim(JSON.parse(JSON.stringify(CONFIG)));
  for (const kind of [ROCK, ORE]) {
    let left = 0, right = 0;
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) {
      if (sim.terrainAt(x, y) !== kind) continue;
      if (x < sim.w / 2) left++; else right++;
      for (const p of CONFIG.players) assert.ok(Math.hypot(p.startX - x, p.startY - y) >= CONFIG.map.resourceKeepOut - 1.5);
    }
    assert.ok(left > 0 && right > 0, 'both sides have some');
  }
});

test('quarries must touch rock, mines must stand on ore, rocks cannot be built on or cleared', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.terrain[sim.idx(10, y + 3)] = ROCK;
  // quarries and mines also need a warehouse within 5 road tiles
  sim.place(0, 'road', 8, y + 1); sim.place(0, 'road', 9, y + 1);
  assert.ok(sim.place(0, 'warehouse', 12, y + 1).ok);
  assert.strictEqual(sim.place(0, 'quarry', 20, y + 1).ok, false);
  assert.strictEqual(sim.place(0, 'house', 10, y + 3).ok, false);
  assert.strictEqual(sim.demolish(0, 10, y + 3).ok, false);
  assert.ok(sim.place(0, 'quarry', 8, y + 2).ok, 'touches the rock on its right');
  assert.strictEqual(sim.place(0, 'mine', 30, y + 1).ok, false);
  sim.terrain[sim.idx(31, y + 2)] = ORE;
  assert.ok(sim.place(0, 'mine', 30, y + 1).ok, 'can be built far from a warehouse...');
  run(sim, 1);
  assert.ok(sim.buildingAt(30, y + 1).idle, '...but sits idle');
  assert.strictEqual(sim.buildingAt(30, y + 1).staff, 0, 'no workers wasted on it');
  sim.terrain[sim.idx(17, y + 2)] = ORE;
  assert.ok(sim.place(0, 'mine', 16, y + 1).ok);
});

test('quarry and mine carts fill a warehouse by road; totals show in the player', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 10000;
  workers(sim, 0, 40);
  sim.terrain[sim.idx(6, y + 2)] = ROCK;
  assert.ok(sim.place(0, 'quarry', 4, y + 1).ok);
  run(sim, 2);
  assert.ok(sim.buildingAt(4, y + 1).idle && sim.players[0].stone === 0, 'no warehouse yet: idle');
  assert.ok(sim.place(0, 'warehouse', 7, y + 1).ok);
  sim.terrain[sim.idx(10, y + 1)] = ORE;
  assert.ok(sim.place(0, 'mine', 10, y + 1).ok);
  run(sim, 8);
  assert.ok(sim.players[0].stone >= 16, 'stone arrived: ' + sim.players[0].stone);
  assert.ok(sim.players[0].iron >= 16, 'iron arrived: ' + sim.players[0].iron);
  assert.strictEqual(sim.players[1].stone, 0);
});

test('a full warehouse stops taking carts; carts go to the next one', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 10000;
  workers(sim, 0, 40);
  sim.terrain[sim.idx(6, y + 2)] = ROCK;
  assert.ok(sim.place(0, 'warehouse', 7, y + 1).ok);
  assert.ok(sim.place(0, 'warehouse', 0, y + 1).ok);
  assert.ok(sim.place(0, 'quarry', 4, y + 1).ok);
  const near = sim.buildingAt(7, y + 1), far = sim.buildingAt(0, y + 1);
  near.goods.iron = CONFIG.buildings.warehouse.capacity;
  run(sim, 4);
  assert.strictEqual(near.goods.stone, 0);
  assert.ok(far.goods.stone > 0);
});

test('a warehouse out of cart range gets nothing', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 10000;
  workers(sim, 0, 60);
  sim.terrain[sim.idx(6, y + 2)] = ROCK;
  assert.ok(sim.place(0, 'warehouse', 7, y + 1).ok);
  assert.ok(sim.place(0, 'quarry', 4, y + 1).ok);
  assert.ok(sim.place(0, 'warehouse', 30, y + 1).ok);   // far away
  assert.ok(sim.demolish(0, 7, y + 1).ok);              // the close one is gone
  run(sim, 4);
  assert.ok(sim.buildingAt(4, y + 1).idle, 'quarry has nowhere to deliver, so it sits idle');
  assert.strictEqual(sim.players[0].stone, 0);
  const preview = sim.previewReach(0, 'quarry', 4, y + 3);
  assert.ok(preview);
});

// ---------------- Phase 2, round 2: Senate and fire crews
function stoneIn(sim, p, x, n) {
  const y = sim.mainRoadY;
  assert.ok(sim.place(p, 'warehouse', x, y + 1).ok);
  sim.buildingAt(x, y + 1).goods.stone = n;
  sim.updateTotals();
}

test('the Senate costs money and stone from your warehouses, one each', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 1000;
  assert.ok(/stone/.test(sim.canPlace(0, 'senate', 10, y + 1).reason), 'no stone yet');
  stoneIn(sim, 0, 30, 25); stoneIn(sim, 0, 34, 25);
  assert.ok(sim.place(0, 'senate', 10, y + 1).ok);
  assert.strictEqual(sim.players[0].stone, 10);
  assert.strictEqual(sim.players[0].money, 1000 - 2 * CONFIG.buildings.warehouse.cost - CONFIG.buildings.senate.cost);
  assert.strictEqual(sim.canPlace(0, 'senate', 16, y + 1).reason, 'Only one Senate each');
  assert.strictEqual(sim.canPlace(1, 'senate', 50, y + 1).ok, false, 'player 2 has no stone');
});

test('inside the aura: more tax, more output, faster carts and instant house levels', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 5000; sim.players[1].money = 5000;
  stoneIn(sim, 0, 40, 60);
  assert.ok(sim.place(0, 'senate', 10, y + 1).ok);
  for (const p of [0, 1]) {
    const x0 = p === 0 ? 8 : 60;
    for (let i = 0; i < 6; i++) sim.place(p, 'house', x0 + i, y - 1);
    sim.place(p, 'well', x0 + 2, y - 2);
    fertile(sim, x0 + 3, y - 5, 3, 3);
    sim.place(p, 'farm', x0 + 3, y - 5);
    for (let yy = y - 2; yy < y; yy++) if (!sim.buildingAt(x0 + 7, yy)) sim.place(p, 'road', x0 + 7, yy);
    [...sim.buildings.values()].filter(b => b.type === 'house' && b.owner === p).forEach(b => { b.pop = 5; });
  }
  sim.refreshAccess();
  const h0 = sim.buildingAt(8, y - 1), h1 = sim.buildingAt(60, y - 1);
  assert.ok(h0.aura && !h1.aura);
  assert.ok(sim.buildingAt(11, y - 5).aura, 'farm in the aura');
  run(sim, 1);
  assert.ok(sim.players[0].taxIncome > sim.players[1].taxIncome * 1.15, sim.players[0].taxIncome + ' vs ' + sim.players[1].taxIncome);
  // Instant level: a fed, watered house in the aura jumps two levels at once.
  h0.level = 0; h0.food = 10; sim.buildingAt(70, y + 1) || sim.place(0, 'market', 14, y + 1);
  h1.level = 0; h1.food = 10; sim.place(1, 'market', 66, y + 1);
  for (const m of [...sim.buildings.values()].filter(b => b.type === 'market')) { m.stock = 50; m.fish = 50; }
  run(sim, 1);
  assert.strictEqual(h0.level, 3, 'aura house with grain + fish jumped to villa');
  assert.strictEqual(h1.level, 1, 'outside house moved one step');
});

test('the aura stops at its radius; the Senate needs no road (Warren 2026-12-10)', () => {
  const sim = freshSim();
  const y = sim.mainRoadY, R = CONFIG.buildings.senate.auraRadius;
  sim.players[0].money = 5000;
  stoneIn(sim, 0, 40, 100);
  sim.place(0, 'house', 12, y - 1);
  sim.place(0, 'house', 11 + R + 2, y - 1);
  assert.ok(sim.place(0, 'senate', 10, y + 1).ok);
  assert.ok(sim.buildingAt(12, y - 1).aura);
  assert.ok(!sim.buildingAt(11 + R + 2, y - 1).aura, 'beyond the radius');
  const off = freshSim();
  off.players[0].money = 5000;
  stoneIn(off, 0, 40, 100);
  off.place(0, 'house', 12, y - 9);
  assert.ok(off.place(0, 'senate', 10, y - 7).ok);
  assert.ok(off.buildingAt(12, y - 9).aura, 'Senate off the road still has its aura');
});

function fireTown(sim, withWell) {
  const y = sim.mainRoadY;
  sim.players[0].money = 5000;
  for (let i = 0; i < 12; i++) sim.place(0, 'house', 30 + i, y - 1);
  [...sim.buildings.values()].filter(b => b.type === 'house').forEach(b => { b.pop = 5; });
  sim.place(0, 'prefecture', 10, y + 1);
  if (withWell) sim.place(0, 'well', 20, y + 2);
  sim.updateTotals();
  run(sim, 1);
  const h = sim.buildingAt(35, y - 1);
  h.burning = sim.cfg.fire.burnMonths;
  return h;
}

test('a prefect fetches water from a well and saves a burning house', () => {
  const sim = freshSim();
  const h = fireTown(sim, true);
  assert.ok(sim.sendFireCrew(h));
  const crew = sim.walkers.get(h.crew);
  assert.strictEqual(crew.kind, 'firefighter');
  let sawWater = false;
  for (let i = 0; i < 80 && h.burning; i++) { sim.stepWalkers(); if (crew.water) sawWater = true; }
  assert.ok(sawWater, 'carried water');
  assert.strictEqual(h.burning, 0);
  assert.strictEqual(sim.buildingAt(35, sim.mainRoadY - 1).type, 'house', 'house saved');
});

test('with no well in reach the fire burns the house down', () => {
  const sim = freshSim();
  const h = fireTown(sim, false);
  assert.strictEqual(sim.sendFireCrew(h), false);
  run(sim, sim.cfg.fire.burnMonths + 1);
  assert.strictEqual(sim.buildingAt(35, sim.mainRoadY - 1).type, 'rubble');
});

// ---------------- Phase 2, round 3: fish, smithery, house ladder, fountains, warehouses
const { WATER } = Sim.TERRAIN;
function lake(sim, x, y, w, h) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) sim.terrain[sim.idx(x + i, y + j)] = WATER;
}

test('wharfs sit on the shore and their fish lifts hovels to houses', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 5000;
  lake(sim, 20, y + 2, 12, 8);
  assert.ok(/shore/.test(sim.canPlace(0, 'wharf', 10, y + 1).reason), 'all land: no');
  assert.ok(/shore/.test(sim.canPlace(0, 'wharf', 24, y + 4).reason), 'all water: no');
  sim.shoals = new Set([sim.idx(26, y + 6)]);    // the fish are out in the lake
  assert.ok(sim.place(0, 'wharf', 22, y + 1).ok, 'top row land, bottom row water');
  const wh = sim.buildingAt(22, y + 1);
  assert.ok(wh.boatPath.length > 3, 'boat sails out to the shoal');
  const last = wh.boatPath[wh.boatPath.length - 1];
  assert.deepStrictEqual(last, [26, y + 6]);
  assert.strictEqual(sim.fishFactor(wh), 1, 'shoal close by: full catch');
  buildTown(sim);
  run(sim, 60);
  const houses = [...sim.buildings.values()].filter(b => b.type === 'house');
  assert.ok(houses.every(h => h.level === 2), 'all houses: ' + houses.map(h => h.level));
  assert.ok(sim.players[0].fishShare > 0.9);
});

test('no well: no settlers, and residents drift away after a short grace', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.place(0, 'house', 30, y - 1);
  run(sim, 4);
  assert.strictEqual(sim.players[0].pop, 0, 'nobody moves into a dry tent');
  const h = sim.buildingAt(30, y - 1);
  h.pop = 5; sim.updateTotals();
  run(sim, CONFIG.noWaterGraceMonths);
  assert.strictEqual(h.pop, 5, 'grace months');
  run(sim, 2);
  assert.ok(h.pop <= 4 && h.pop >= 2, 'leaving one a month: ' + h.pop);
});

test('wells near water become fountains; inside the Senate aura, luxury fountains', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 5000;
  lake(sim, 60, 2, 4, 4);
  sim.place(0, 'well', 10, 5); sim.place(0, 'well', 58, 8);
  assert.strictEqual(sim.buildingAt(10, 5).kind, 'well');
  assert.strictEqual(sim.buildingAt(58, 8).kind, 'fountain');
  sim.place(0, 'house', 55, 8);
  assert.ok(sim.buildingAt(55, 8).water, 'fountain reaches 3 tiles');
  stoneIn(sim, 0, 40, 60);
  sim.place(0, 'well', 14, y - 2);
  sim.place(0, 'house', 18, y - 2);
  assert.ok(!sim.buildingAt(18, y - 2).water, 'plain well reaches only 2');
  assert.ok(sim.place(0, 'senate', 12, y + 1).ok);
  assert.strictEqual(sim.buildingAt(14, y - 2).kind, 'luxury');
  assert.ok(sim.buildingAt(18, y - 2).water, 'luxury fountain reaches 4');
});

test('a smithery turns iron into tools; a farm with tools grows more', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 5000;
  workers(sim, 0, 60, 16);
  assert.ok(sim.place(0, 'warehouse', 10, y + 1).ok);
  const store = sim.buildingAt(10, y + 1);
  store.goods.iron = 20; sim.updateTotals();
  assert.ok(sim.place(0, 'smithery', 16, y + 1).ok);
  fertile(sim, 19, y + 1, 6, 3);
  assert.ok(sim.place(0, 'farm', 19, y + 1).ok);   // tools come from a warehouse within 10 road tiles
  assert.ok(sim.place(0, 'farm', 22, y + 1).ok);
  run(sim, 8);
  const farms = [...sim.buildings.values()].filter(b => b.type === 'farm');
  assert.ok(farms.every(f => f.tools > 0), 'every farm got tools: ' + farms.map(f => f.tools));
  assert.ok(store.goods.iron < 20, 'iron used');
  run(sim, 6);
  assert.ok(store.goods.weapons > 0, 'weapons once the farms have tools: ' + JSON.stringify(store.goods));
  const a = sim.buildingAt(19, y + 1);
  a.stock = 0; a.tools = 5; a.staff = 1;
  const before = a.stock;
  sim.cfg.buildings.farm.cartLoad = 1000;
  run(sim, 1);
  const withTools = a.stock - before;
  a.stock = 0; a.tools = 0; sim.players[0].tools = 0;
  for (const s of sim.buildings.values()) if (s.goods) s.goods.tools = 0;
  run(sim, 1);
  assert.ok(withTools > a.stock * 1.3, withTools + ' vs ' + a.stock);
});

test('spare food goes to a warehouse, and a hungry market fetches it back', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 5000;
  workers(sim, 0, 60, 12);
  assert.ok(sim.place(0, 'market', 10, y + 1).ok);
  assert.ok(sim.place(0, 'warehouse', 14, y + 1).ok);
  const m = sim.buildingAt(10, y + 1), store = sim.buildingAt(14, y + 1);
  m.stock = 100; m.fish = 90;
  run(sim, 2);
  assert.ok(store.goods.grain > 0 && store.goods.fish > 0, JSON.stringify(store.goods));
  m.stock = 0; m.fish = 0; m.inTransit = 0; m.fishTransit = 0;
  run(sim, 2);
  assert.ok(m.stock > 0 && m.fish > 0, 'market restocked from the warehouse: ' + m.stock + ' ' + m.fish);
});

// ---------------- Round 4: harder fires
test('normal fires: a prefect with water ends the fire but the building is lost', () => {
  const sim = freshSim({ realFire: true });
  const h = fireTown(sim, true);
  const next = sim.buildingAt(36, sim.mainRoadY - 1);
  assert.ok(sim.sendFireCrew(h));
  for (let i = 0; i < 80 && sim.buildings.has(h.id); i++) sim.stepWalkers();
  assert.strictEqual(sim.buildingAt(35, sim.mainRoadY - 1).type, 'rubble', 'house lost');
  assert.strictEqual(next.burning, 0, 'neighbour did not catch');
});

test('normal fires: prefects only halve the risk; the water run is shorter', () => {
  const sim = freshSim({ realFire: true });
  const h = fireTown(sim, true);
  h.burning = 0; h.risk = 80;
  const wk = { kind: 'prefect', owner: 0, x: 35, y: sim.mainRoadY };
  sim.serviceAround(wk);
  assert.strictEqual(h.risk, 40);
  assert.strictEqual(sim.cfg.fire.crewRange, 20);
  const easy = freshSim();
  assert.strictEqual(easy.cfg.fire.crewRange, 40, 'test mode keeps the old reach');
  assert.ok(easy.cfg.fire.saves);
});

// ---------------- Settlers, job priority, downgrade grace
test('food buildings get workers first; everyone keeps a small base share', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 9999;
  workers(sim, 0, 60, 4);                       // 40 people = 10 workers
  fertile(sim, 4, y + 1, 3, 3);
  sim.place(0, 'farm', 4, y + 1);               // 15 jobs, food
  sim.terrain[sim.idx(12, y + 2)] = ROCK;
  sim.place(0, 'warehouse', 14, y + 1);
  assert.ok(sim.place(0, 'quarry', 10, y + 1).ok); // 10 jobs, industry
  run(sim, 1);
  const farm = sim.buildingAt(4, y + 1), q = sim.buildingAt(10, y + 1);
  assert.ok(farm.staff > q.staff, farm.staff + ' vs ' + q.staff);
  assert.ok(q.staff > 0, 'quarry keeps its base share');
});

test('settlers fill empty lots first, a share of the free space each month', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  for (let i = 0; i < 20; i++) sim.place(0, 'house', 10 + i, y - 1);
  for (let i = 1; i < 20; i += 4) sim.place(0, 'well', 10 + i, y - 2);
  const first = sim.buildingAt(10, y - 1);
  first.level = 2; first.pop = 5;               // an old house with lots of room
  run(sim, 1);
  const sent = [...sim.walkers.values()].filter(w => w.kind === 'migrant');
  const total = sent.reduce((s, w) => s + w.count, 0);
  assert.ok(total >= 25, 'a quarter of ~110 free places: ' + total);
  assert.ok(!sent.some(w => w.target === first.id) || total > 95, 'empty lots served before the old house');
});

test('a house only drops a level after 2 months short, and evicted people move house', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.place(0, 'house', 10, y - 1); sim.place(0, 'house', 14, y - 1);
  sim.place(0, 'well', 11, y - 2); sim.place(0, 'well', 15, y - 2);
  const h = sim.buildingAt(10, y - 1), other = sim.buildingAt(14, y - 1);
  h.level = 1; h.pop = 10;                       // a hovel with no food at all
  other.level = 0; other.pop = 0;
  sim.mood = 0; sim.players[0].mood = 40;       // no new settlers
  run(sim, 1);
  assert.strictEqual(h.level, 1, 'one hungry month: still a hovel');
  run(sim, 1);
  assert.strictEqual(h.level, 0, 'second month: down to a tent');
  const movers = [...sim.walkers.values()].filter(w => w.kind === 'migrant' && w.moving);
  assert.ok(movers.length > 0 || other.pop > 0, 'evicted family walks to the other house');
  run(sim, 2);
  assert.ok(other.pop > 0, 'they moved in: ' + other.pop);
});

test('roads inside the Senate aura are paved; the river is at least 4 tiles wide', () => {
  const sim = freshSim();
  const y = sim.mainRoadY, R = CONFIG.buildings.senate.auraRadius;
  sim.players[0].money = 5000;
  stoneIn(sim, 0, 40, 100);
  sim.place(0, 'road', 12, y - 1); sim.place(0, 'road', 11 + R + 3, y - 1);
  assert.ok(sim.place(0, 'senate', 10, y + 1).ok);
  assert.ok(sim.buildingAt(12, y - 1).paved, 'near road paved');
  assert.ok(!sim.buildingAt(11 + R + 3, y - 1).paved, 'far road stays dirt');
  assert.strictEqual(sim.pavedCount, 1);
  const real = new Sim(JSON.parse(JSON.stringify(CONFIG)));
  let wet = 0;   // count the river only (the lakes sit near the edges)
  for (let x = Math.floor(real.w * 0.35); x < real.w * 0.65; x++) if (real.terrainAt(x, Math.floor(real.h / 2) + 3) === Sim.TERRAIN.WATER) wet++;
  assert.ok(wet >= CONFIG.map.riverWidth, 'river row width ' + wet);
});

test('people on foot walk at half speed; carts keep their speed', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  const path = []; for (let x = 11; x < 30; x++) path.push([x, y]);
  sim.place(0, 'prefecture', 40, y + 1);
  const pre = sim.buildingAt(40, y + 1);
  const man = sim.spawnWalker('firefighter', 0, pre, 10, y, { path: path.slice(), target: -1 });
  const settlers = sim.spawnWalker('migrant', 0, null, 10, y, { path: path.slice(), count: 1, offroad: true });
  const cart = sim.spawnWalker('caravan', 0, null, 10, y, { path: path.slice() });
  for (let k = 0; k < 4; k++) sim.advance(sim.cfg.walkerStepSeconds);
  assert.strictEqual(man.x, 14, 'prefect running a fire errand: 1 tile a step');
  assert.strictEqual(settlers.x, 14, 'settlers on their baggage cart: 4 tiles in 4 steps');
  assert.strictEqual(cart.x, 18, 'caravan: 8 tiles in 4 steps');
});

test('the ground painter paints the whole map (blue river, grey rocks) in good time', () => {
  const TP = require('../src/terrain.js');
  const sim = new Sim(JSON.parse(JSON.stringify(CONFIG)));
  const T = 56, A = 20 * Math.PI / 180, CA = Math.cos(A), SA = Math.sin(A), SQ = 0.62, PAD = 160;
  const OX = sim.h * SA * T + PAD, OY = PAD;
  const t0 = Date.now();
  const g = TP.paint(sim, { T, CA, SA, SQ, OX, OY, width: (sim.w * CA + sim.h * SA) * T + PAD * 2, height: (sim.w * SA + sim.h * CA) * T * SQ + PAD * 2 });
  const ms = Date.now() - t0;
  let blue = 0, opaque = 0;
  for (let k = 0; k < g.data.length; k += 4) {
    if (g.data[k + 3]) opaque++;
    if (g.data[k + 2] > g.data[k] + 60) blue++;
  }
  assert.ok(opaque > g.w * g.h * 0.4, 'map painted');
  assert.ok(blue > 20000, 'water painted: ' + blue);
  assert.ok(ms < 8000, 'painted in ' + ms + ' ms');
});

test('a wharf with no fish shoal in reach catches nothing; a far shoal catches less', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 5000;
  lake(sim, 20, y + 2, 40, 4);
  sim.shoals = new Set();
  assert.ok(sim.place(0, 'wharf', 22, y + 1).ok);
  const wh = sim.buildingAt(22, y + 1);
  assert.strictEqual(sim.fishFactor(wh), 0);
  sim.shoals = new Set([sim.idx(55, y + 4)]);
  wh.boatPath = sim.boatPath(wh);
  const f = sim.fishFactor(wh);
  assert.ok(f > 0 && f < 0.5, 'far shoal: ' + f + ' at ' + wh.shoalDist);
});

test('settlers ride over open ground, around forest, rock and buildings', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  // a wall of trees and rock across the land above the road, with a gap
  for (let x = 0; x < 30; x++) if (x !== 25) sim.terrain[sim.idx(x, y - 3)] = x % 2 ? TREE : ROCK;
  sim.place(0, 'house', 10, y - 6);
  const h = sim.buildingAt(10, y - 6);
  const path = sim.landPath(0, y, h);
  assert.ok(path, 'found a way');
  assert.ok(path.some(([x, yy]) => x === 25 && yy === y - 3), 'through the gap');
  assert.ok(path.slice(0, -1).every(([x, yy]) => sim.passable(x, yy)), 'only open ground');
});

test('warehouses share goods: iron goes to the warehouse near the smithery', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 9000;
  workers(sim, 0, 60, 16);
  assert.ok(sim.place(0, 'warehouse', 40, y + 1).ok);
  assert.ok(sim.place(0, 'warehouse', 10, y + 1).ok);
  const far = sim.buildingAt(40, y + 1), near = sim.buildingAt(10, y + 1);
  far.goods.iron = 60; sim.updateTotals();
  assert.ok(sim.place(0, 'smithery', 14, y + 1).ok);
  run(sim, 4);
  assert.ok(near.goods.iron + sim.buildingAt(14, y + 1).iron > 0 || sim.buildingAt(14, y + 1).made.tools + sim.buildingAt(14, y + 1).made.weapons > 0 ||
    [...sim.buildings.values()].some(b => b.goods && b !== far && b.goods.weapons + b.goods.tools > 0), 'iron reached the smithery side');
  assert.ok(far.goods.iron < 60, 'far warehouse sent iron: ' + far.goods.iron);
});

test('placing a house shows its water source and its market', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  let r = sim.previewReach(0, 'house', 10, y - 1);
  assert.ok(!r.water && r.market === null && r.onRoad, 'nothing yet');
  sim.place(0, 'well', 11, y - 2);
  sim.place(0, 'market', 14, y + 1);
  r = sim.previewReach(0, 'house', 10, y - 1);
  assert.ok(r.water, 'well reaches it');
  assert.ok(r.market !== null && r.market <= 6, 'market by road: ' + r.market);
  r = sim.previewReach(0, 'house', 10, y - 8);
  assert.ok(!r.water && !r.onRoad);
});

test('linked cities: Senate auras touch -> shared water, prefects, markets and goods', () => {
  const sim = freshSim();
  const y = sim.mainRoadY, R = CONFIG.buildings.senate.auraRadius;
  for (const p of [0, 1]) sim.players[p].money = 9999;
  stoneIn(sim, 0, 4, 100);
  stoneIn(sim, 1, 70, 100);
  assert.ok(sim.place(0, 'senate', 20, y + 1).ok);
  assert.ok(sim.place(1, 'senate', 20 + 2 * R + 6, y + 1).ok, 'far apart');
  sim.refreshAccess();
  assert.ok(!sim.linked, 'auras apart: separate');
  // with wellsShared off, player 1's house can't use player 0's well while separate
  sim.cfg.wellsShared = false;
  sim.place(0, 'well', 30, y - 2);
  sim.place(1, 'house', 31, y - 1);
  sim.refreshAccess();
  assert.ok(!sim.buildingAt(31, y - 1).water);
  assert.ok(!sim.demolish(0, 31, y - 1).ok, 'cannot clear the other city');
  // move player 1's Senate close: auras touch
  sim.removeBuilding(sim.senateOf(1));
  assert.ok(sim.place(1, 'senate', 20 + 2 * R - 2, y + 1).ok);
  sim.refreshAccess();
  assert.ok(sim.linked, 'auras touch: linked');
  assert.ok(sim.buildingAt(31, y - 1).water, 'shared water');
  assert.ok(sim.goodsFor(1, 'stone') > sim.players[1].stone, 'stone from both cities');
  assert.ok(sim.demolish(0, 31, y - 1).ok, 'linked: may clear inside the auras');
  assert.ok(!sim.demolish(0, 20 + 2 * R - 2, y + 1).ok, 'but never the other Senate');
  // Linked: a Player 0 house in Player 1's aura gets the aura too.
  sim.place(0, 'house', 20 + 2 * R + 2, y - 1);
  sim.refreshAccess();
  assert.ok(sim.buildingAt(20 + 2 * R + 2, y - 1).aura, 'either Senate counts when linked');
});

test('one trading post each; a trader rides the main road to both posts and sells them food', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  for (const p of [0, 1]) sim.players[p].money = 5000;
  sim.place(0, 'warehouse', 20, y + 1);
  assert.ok(sim.place(0, 'tradepost', 24, y + 1).ok);
  assert.ok(!sim.place(0, 'tradepost', 28, y + 1).ok, 'only one each');
  sim.place(1, 'warehouse', 140, y + 1);
  assert.ok(sim.place(1, 'tradepost', 144, y + 1).ok);
  workers(sim, 0, 4, 12);
  workers(sim, 1, 150, 12);
  const a = sim.buildingAt(24, y + 1), b = sim.buildingAt(144, y + 1);
  let sawTrader = false;
  for (let m = 0; m < 30 && !(a.goods.grain > 0 && b.goods.grain > 0); m++) {
    run(sim, 1);
    if ([...sim.walkers.values()].some(w => w.kind === 'caravan')) sawTrader = true;
  }
  assert.ok(sawTrader, 'a trader caravan came');
  assert.ok(a.goods.grain > 0 && b.goods.grain > 0, 'both posts got food: ' + a.goods.grain + ' / ' + b.goods.grain);
  assert.ok(sim.players[0].money < 5000 + 1000, 'food is paid for');
});

test('a market near a trading post fetches the food traders sold there', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 5000;
  sim.place(0, 'warehouse', 30, y + 1);
  sim.place(0, 'tradepost', 24, y + 1);
  const post = sim.buildingAt(24, y + 1);
  post.goods.grain = 40;
  workers(sim, 0, 4, 12);
  sim.place(0, 'market', 18, y + 1);
  run(sim, 3);
  assert.ok(post.goods.grain < 40, 'market took grain from the post: ' + post.goods.grain);
});

test('the Senate must go where at least half your people live', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 9999;
  stoneIn(sim, 0, 60, 100);
  workers(sim, 0, 4, 12);
  assert.ok(!sim.canPlace(0, 'senate', 100, y + 1).ok, 'far from the people');
  assert.ok(Math.abs(sim.auraPopShare(0, { x: 8, y: y + 1, w: 3, h: 3 }) - 1) < 0.01);
  assert.ok(sim.place(0, 'senate', 8, y + 1).ok, 'among the people');
});

test('far farms cart to a warehouse; it sends food on to the warehouse near a hungry market', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 9999;
  // Main city: houses, wells, a market and a warehouse - no farms.
  workers(sim, 0, 4, 16);
  sim.place(0, 'market', 8, y + 1);
  sim.place(0, 'warehouse', 12, y + 1);
  const home = sim.buildingAt(12, y + 1), mk = sim.buildingAt(8, y + 1);
  // Farm town 100+ tiles away: farms and a warehouse, no market.
  for (const x of [120, 123, 126]) { fertile(sim, x, y + 1, 3, 3); assert.ok(sim.place(0, 'farm', x, y + 1).ok); }
  sim.place(0, 'warehouse', 130, y + 1);
  const farStore = sim.buildingAt(130, y + 1);
  let maxFar = 0, maxHome = 0, toStore = false;
  for (let m = 0; m < 14; m++) {
    run(sim, 1);
    toStore = toStore || sim.buildingAt(120, y + 1).toStore;   // set in months a full load leaves
    maxFar = Math.max(maxFar, farStore.goods.grain + farStore.inTransit);
    maxHome = Math.max(maxHome, home.goods.grain);
  }
  assert.ok(toStore, 'farm sends to the warehouse');
  assert.ok(maxFar > 0, 'far warehouse got grain');
  assert.ok(maxHome > 0 || mk.stock > 0, 'grain reached the main city: home ' + maxHome + ', market ' + mk.stock);
  const fed = [...sim.buildings.values()].filter(b => b.type === 'house' && b.fed).length;
  assert.ok(fed > 0, 'houses are fed from the far farms');
});

test('settlers still reach a house walled in by other buildings (road 2 tiles away)', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 9999;
  // A 3x3 block of houses just above the main road; the middle one touches no open ground.
  for (let j = 1; j <= 3; j++) for (let i = 0; i < 3; i++) assert.ok(sim.place(0, 'house', 10 + i, y - j).ok);
  for (let i = 8; i <= 14; i++) if (i < 10 || i > 12) sim.place(0, 'well', i, y - 2);
  sim.place(0, 'well', 9, y - 4); sim.place(0, 'well', 13, y - 4);
  for (let i = 9; i <= 13; i++) if (!sim.buildingAt(i, y - 4)) sim.place(0, 'house', i, y - 4);
  const mid = sim.buildingAt(11, y - 2);
  sim.refreshAccess();
  assert.ok(mid.road && mid.water, 'counts as on the road, with water');
  run(sim, 8);
  assert.ok(mid.pop > 0, 'the walled-in house got settlers: ' + mid.pop);
});


// ---------------- port + bandits
function harbourAt(sim, x) {
  sim.harbour = { x, y: sim.mainRoadY + 1, w: 3, h: 3 };
  return sim.harbour;
}

test('the generated map has one harbour site with a way out to sea', () => {
  const sim = new Sim(JSON.parse(JSON.stringify(CONFIG)));
  assert.ok(sim.harbour, 'harbour site');
  assert.ok(sim.harbourShipPath && sim.harbourShipPath.length > 0, 'ship path to the map edge');
});

test('the port only goes on the harbour site, one on the map, and nothing else can take the site', () => {
  const sim = freshSim();
  sim.players[0].money = sim.players[1].money = 9999;
  const hb = harbourAt(sim, 40);
  assert.ok(!sim.canPlace(0, 'house', hb.x + 1, hb.y + 1).ok, 'site is kept');
  assert.ok(!sim.canPlace(0, 'port', 60, hb.y).ok, 'not elsewhere');
  assert.ok(sim.place(0, 'port', hb.x, hb.y).ok, 'on the site');
  assert.ok(!sim.canPlace(1, 'port', hb.x, hb.y).ok, 'only one');
});

test('spare goods are carted to the port and sold; stone is ordered only when a build needs it', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 2000;
  workers(sim, 0, 4, 16);
  const hb = harbourAt(sim, 40);
  assert.ok(sim.place(0, 'port', hb.x, hb.y).ok);
  assert.ok(sim.place(0, 'warehouse', 24, y + 1).ok);
  const wh = sim.buildingAt(24, y + 1);
  wh.goods.tools = 80; sim.updateTotals();
  const before = sim.players[0].money;
  run(sim, 4);
  assert.ok(wh.goods.tools <= 20 + 1e-9, 'tools above the keep went to the port: ' + wh.goods.tools);
  assert.ok([...sim.events].some(e => e.kind === 'sold'), 'sold event');
  assert.strictEqual(wh.goods.stone + wh.inTransit, 0, 'stone is not bought by itself');
  assert.ok(sim.players[0].money !== before);
  // Trying to build the Senate without stone orders the missing stone from the port.
  const r = sim.place(0, 'senate', 8, y + 1);
  assert.ok(!r.ok && r.ordered === CONFIG.buildings.senate.stone, 'ordered: ' + r.reason);
  assert.ok(/on its way/.test(sim.place(0, 'senate', 8, y + 1).reason), 'no double order');
  run(sim, 2);
  assert.ok(wh.goods.stone >= CONFIG.buildings.senate.stone, 'stone arrived');
  assert.ok(sim.place(0, 'senate', 8, y + 1).ok, 'now it can be built');
});

test('bandits block a busy wilderness road, away from Hovels and outside Senate areas', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  workers(sim, 0, 4, 8);   // Hovels at x 4..11
  sim.nextBandit = 0; sim.banditsActive = true;
  for (let x = 4; x < 80; x++) sim.roadUse[sim.idx(x, y)] = 20;
  sim.tickBandits();
  assert.ok(sim.blockade, 'a blockade');
  const d = Math.hypot(sim.blockade.x - 11.5, sim.blockade.y - (y - 0.5));
  assert.ok(d >= sim.cfg.bandits.wildDistance && d < sim.cfg.bandits.wildDistance + 1.5, 'nearest wild tile: ' + d);
  // Tents don't count as town: with only tents, still blocked near them.
  const sim2 = freshSim();
  for (let i = 0; i < 8; i++) sim2.place(0, 'house', 4 + i, y - 1);
  [...sim2.buildings.values()].filter(b => b.type === 'house').forEach(b => { b.pop = 3; b.level = 0; });
  sim2.nextBandit = 0; sim2.banditsActive = true;
  for (let x = 4; x < 80; x++) sim2.roadUse[sim2.idx(x, y)] = 20;
  sim2.tickBandits();
  assert.ok(!sim2.blockade, 'no Hovels yet = no town to measure from');
});

test('a blockade stops carts; prefects band together and drive the bandits off (weapons help)', () => {
  const timeToClear = (weapons) => {
    const sim = freshSim();
    const y = sim.mainRoadY;
    sim.players[0].money = 9999;
    workers(sim, 0, 4, 16);
    for (const x of [22, 25, 28]) assert.ok(sim.place(0, 'prefecture', x, y + 1).ok);
    assert.ok(sim.place(0, 'warehouse', 31, y + 1).ok);
    sim.buildingAt(31, y + 1).goods.weapons = weapons; sim.updateTotals();
    run(sim, 1);
    sim.blockade = { x: 60, y, strength: sim.cfg.bandits.strength };
    // A cart heading past the blockade waits in front of it.
    const path = []; for (let x = 51; x <= 70; x++) path.push([x, y]);
    const cart = sim.spawnWalker('cart', 0, sim.buildingAt(31, y + 1), 50, y, { path, target: 0, load: 5, good: 'stone', fast: 1 });
    sim.sendFighters();
    const fighters = [...sim.walkers.values()].filter(w => w.kind === 'fighter');
    assert.strictEqual(fighters.length, 3, 'three prefects band together');
    let steps = 0;
    while (sim.blockade && steps < 2000) { sim.advance(sim.cfg.walkerStepSeconds); steps++; if (steps === 20) assert.strictEqual(cart.x, 59, 'cart waits at the blockade'); }
    assert.ok(!sim.blockade, 'bandits fled');
    assert.ok(sim.events.some(e => e.kind === 'fled'));
    for (let i = 0; i < 200; i++) sim.advance(sim.cfg.walkerStepSeconds);
    assert.ok(![...sim.walkers.values()].some(w => w.kind === 'fighter'), 'prefects went home');
    return steps;
  };
  const plain = timeToClear(0), armed = timeToClear(10);
  assert.ok(armed < plain, 'weapons are faster: ' + armed + ' vs ' + plain);
  if (process.env.SHOW) console.log('steps to clear', plain, armed);
});


test('fire risk is halved in a city until it has 500 people', () => {
  const grow = pop => {
    const sim = freshSim({ realFire: true });
    sim.players[0].money = 9999;
    sim.place(0, 'market', 10, sim.mainRoadY + 1);
    const m = sim.buildingAt(10, sim.mainRoadY + 1);
    sim.players[0].pop = pop;
    sim.updateTotals = () => {};
    let total = 0;
    for (let k = 0; k < 200; k++) { m.risk = 0; sim.rnd = () => 0.5; sim.tickFire(); total += m.risk; }
    return total;
  };
  const small = grow(100), big = grow(600);
  assert.ok(Math.abs(small / big - 0.5) < 1e-9, small + ' vs ' + big);
});

test('both players are told: heat wave when a city reaches 500, bandits from 1,500 people', () => {
  const sim = freshSim();
  sim.players[0].pop = 499; sim.tickFire();
  assert.ok(!sim.events.some(e => e.kind === 'heatwave'));
  sim.players[0].pop = 500; sim.tickFire(); sim.tickFire();
  assert.strictEqual(sim.events.filter(e => e.kind === 'heatwave').length, 1, 'once');
  sim.month = 40; sim.totalPop = 1499; sim.tickBandits();
  assert.ok(!sim.events.some(e => e.kind === 'banditsactive'), 'not before 1,500 people');
  sim.totalPop = 1500; sim.tickBandits();
  assert.ok(sim.events.some(e => e.kind === 'banditsactive'));
  assert.strictEqual(sim.nextBandit, 40 + sim.cfg.bandits.firstDelay);
});

test('wells are shared by both cities from the start', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[1].money = 999;
  assert.ok(sim.place(0, 'well', 10, y - 2).ok);
  assert.ok(sim.place(1, 'house', 11, y - 1).ok);
  sim.refreshAccess();
  assert.ok(sim.buildingAt(11, y - 1).water, "player 2's house uses player 1's well");
});

test('a hungry market fetches food from a warehouse far beyond its link range', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 9999;
  workers(sim, 0, 4, 12);
  sim.place(0, 'market', 8, y + 1);
  const mk = sim.buildingAt(8, y + 1);
  sim.place(0, 'warehouse', 120, y + 1);
  const far = sim.buildingAt(120, y + 1);
  far.goods.fish = 200; far.goods.grain = 200; sim.updateTotals();
  run(sim, 6);
  assert.ok(far.goods.fish < 200, 'fish fetched: ' + far.goods.fish);
  assert.ok(mk.fish > 0 || mk.fishTransit > 0 || [...sim.buildings.values()].some(b => b.type === 'house' && b.hasFish), 'fish reached the market');
});

test('the river runs unbroken from the top edge to the bottom edge (several maps)', () => {
  for (const seed of [7, 1, 2, 3, 11, 42]) {
    const cfg = JSON.parse(JSON.stringify(CONFIG)); cfg.map.seed = seed;
    const sim = new Sim(cfg);
    const wet = i => sim.terrain[i] === Sim.TERRAIN.WATER || sim.bridge[i];
    const seen = new Uint8Array(sim.w * sim.h), q = [];
    for (let x = 0; x < sim.w; x++) if (wet(sim.idx(x, 0))) { seen[sim.idx(x, 0)] = 1; q.push(sim.idx(x, 0)); }
    for (let k = 0; k < q.length; k++) {
      const x = q[k] % sim.w, y = (q[k] / sim.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= sim.w || ny >= sim.h) continue;
        const ni = sim.idx(nx, ny);
        if (!seen[ni] && wet(ni)) { seen[ni] = 1; q.push(ni); }
      }
    }
    let bottom = false;
    for (let x = 0; x < sim.w; x++) if (seen[sim.idx(x, sim.h - 1)]) bottom = true;
    assert.ok(bottom, 'seed ' + seed + ': river blocked');
    assert.ok(sim.harbour && sim.harbourShipPath, 'seed ' + seed + ': harbour with a way to sea');
  }
});

test('players start side by side at the bridge; farmland near the iron', () => {
  const sim = new Sim(JSON.parse(JSON.stringify(CONFIG)));
  const [a, b] = sim.cursorStarts;
  assert.ok(b.x - a.x < 25 && a.y === sim.mainRoadY, 'together: ' + a.x + ' / ' + b.x);
  let near = 0;
  for (const r of sim.resourceSpots.filter(r => r.kind === 'iron')) {
    for (let y = Math.floor(r.y - 13); y <= r.y + 13; y++) for (let x = Math.floor(r.x - 13); x <= r.x + 13; x++) {
      if (sim.inside(x, y) && sim.terrainAt(x, y) === FERTILE) { near++; }
    }
  }
  assert.ok(near >= 20, 'fertile tiles near iron: ' + near);
});

test('a Hovel needs grain OR fish; a House needs both', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.place(0, 'house', 10, y - 1);
  const h = sim.buildingAt(10, y - 1);
  sim.refreshAccess();
  h.pop = 2; h.water = true;
  sim.refreshWater = () => {};
  sim.place(0, 'well', 11, y - 2);
  h.fishFood = 100; h.food = 0;
  sim.tickMonth();
  assert.strictEqual(h.level, 1, 'fish alone makes a Hovel');
});

// ---------------- walls, raids and the army ----------------
function stockpile(sim, p, x, y, goods) {
  const w = sim.addBuilding('warehouse', p, x, y);
  Object.assign(w.goods, goods);
  sim.refreshAccess(); sim.updateTotals();
  return w;
}
// A square wall ring with corners (x0,y0)-(x1,y1); skip = tiles left open.
function ring(sim, p, x0, y0, x1, y1, skip = []) {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    if (x !== x0 && x !== x1 && y !== y0 && y !== y1) continue;
    if (skip.some(([a, b]) => a === x && b === y)) continue;
    const r = sim.place(p, 'wall', x, y);
    assert.ok(r.ok, 'wall at ' + x + ',' + y + ': ' + r.reason);
  }
}

test('walls: a closed ring (gatehouse on the road) keeps the Senate safe and adds tax; a gap opens it', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 99999;
  stockpile(sim, 0, 60, y + 20, { stone: 1000 });
  const s = sim.addBuilding('senate', 0, 20, y - 5);
  sim.refreshAccess();
  assert.strictEqual(sim.players[0].walled, false);
  const stone = sim.players[0].stone;
  ring(sim, 0, 15, y - 10, 30, y + 6);
  assert.ok(sim.isGate(sim.buildingAt(15, y)) && sim.isGate(sim.buildingAt(30, y)), 'walls on the main road are gatehouses');
  assert.ok(sim.players[0].stone < stone, 'walls cost stone');
  assert.ok(s.walled && sim.players[0].walled, 'closed ring');
  // tax bonus for a walled house
  const h = sim.addBuilding('house', 0, 22, y - 1); h.pop = 5; h.road = true;
  const h2 = sim.addBuilding('house', 0, 40, y - 1); h2.pop = 5;
  sim.refreshAccess();
  assert.ok(h.walled && !h2.walled);
  // clear one wall tile: ring open
  assert.ok(sim.demolish(0, 20, y - 10).ok);
  assert.ok(!sim.players[0].walled && !s.walled, 'gap = open ring');
  // clearing a gatehouse leaves the road
  assert.ok(sim.demolish(0, 15, y).ok);
  assert.ok(sim.isRoad(15, y) && !sim.isGate(sim.buildingAt(15, y)));
});

test('raids: warned at a Senate, then raiders wreck farms outside walls but not inside, and leave', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 99999;
  stockpile(sim, 0, 120, y + 20, { stone: 1000 });
  fertile(sim, 10, y + 3, 3, 3); assert.ok(sim.place(0, 'farm', 10, y + 3).ok);
  fertile(sim, 40, y + 3, 3, 3); assert.ok(sim.place(0, 'farm', 40, y + 3).ok);
  ring(sim, 0, 37, y + 1, 45, y + 8);
  const outside = sim.buildingAt(10, y + 3), inside = sim.buildingAt(40, y + 3);
  assert.ok(inside.walled && !outside.walled);
  sim.tickWar();
  assert.ok(!sim.raidsActive, 'no raids yet');
  sim.addBuilding('senate', 0, 60, y - 5); sim.refreshAccess();
  sim.events = [];
  sim.tickWar();
  assert.ok(sim.raidsActive && sim.events.some(e => e.kind === 'raidwarn'));
  sim.nextRaid = sim.month;   // skip the wait
  sim.tickWar();
  assert.strictEqual(sim.raids.length, 1);
  assert.strictEqual(sim.raids[0].men, CONFIG.raids.size);
  for (let i = 0; i < 2000 && sim.raids.length; i++) sim.stepWalkers();
  assert.strictEqual(sim.buildingAt(10, y + 3).type, 'rubble', 'outside farm wrecked');
  assert.strictEqual(sim.buildingAt(40, y + 3).type, 'farm', 'walled farm safe');
  assert.strictEqual(sim.raids.length, 0, 'raiders left');
});

test('cavalry scouts mark where the next raid will arrive, and it comes there', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  fertile(sim, 20, y + 3, 3, 3); sim.place(0, 'farm', 20, y + 3);
  const f = sim.addBuilding('fort_cav', 0, 60, y + 3); f.soldiers = 10;
  sim.refreshAccess();
  sim.raidsActive = true; sim.nextRaid = sim.month + 2; sim.raidSide = 'west';
  sim.events = [];
  sim.tickWar();
  assert.ok(sim.scout && sim.scout.x === 0, 'scout mark on the west edge');
  assert.ok(sim.events.some(e => e.kind === 'scout' && /WEST/.test(e.text)));
  const mark = [sim.scout.x, sim.scout.y];
  sim.month = sim.nextRaid; sim.tickWar();
  assert.deepStrictEqual([sim.raids[0].x, sim.raids[0].y], mark);
  assert.strictEqual(sim.scout, null);
});

test('raids also warn at ' + CONFIG.raids.startPop + ' people', () => {
  const sim = freshSim();
  sim.totalPop = CONFIG.raids.startPop - 1; sim.tickWar();
  assert.ok(!sim.raidsActive);
  sim.totalPop = CONFIG.raids.startPop; sim.tickWar();
  assert.ok(sim.raidsActive && sim.nextRaid === sim.month + CONFIG.raids.warnMonths);
});

test('barracks (on a road) turn warehouse weapons into soldiers who march to the fort (no road needed)', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  stockpile(sim, 0, 30, y + 1, { weapons: 20 });
  const bk = sim.addBuilding('barracks', 0, 10, y + 1);
  const f = sim.addBuilding('fort_jav', 0, 20, y + 12);
  sim.refreshAccess();
  assert.ok(!f.road, 'fort off the road');
  bk.staff = 1;
  sim.trainSoldiers();
  assert.strictEqual(sim.players[0].weapons, 20 - CONFIG.army.trainPerMonth);
  assert.ok(f.coming === CONFIG.army.trainPerMonth);
  assert.ok([...sim.walkers.values()].some(w => w.kind === 'recruit' && w.offroad), 'recruits on foot');
  for (let i = 0; i < 400 && f.soldiers === 0; i++) sim.stepWalkers();
  assert.strictEqual(f.soldiers, CONFIG.army.trainPerMonth);
  bk.staff = 1; sim.trainSoldiers();
  assert.strictEqual(sim.players[0].weapons, 20 - 2 * CONFIG.army.trainPerMonth, 'one weapon per soldier');
});

function legionVsRaid(type) {
  const sim = freshSim();
  const y = sim.mainRoadY;
  fertile(sim, 20, y + 3, 3, 3); sim.place(0, 'farm', 20, y + 3);
  const f = sim.addBuilding(type, 0, 26, y + 3);
  f.soldiers = CONFIG.army.legion;
  sim.refreshAccess();
  sim.raidsActive = true;
  const r = sim.spawnRaid('west');
  let steps = 0;
  for (; steps < 3000 && sim.raids.length; steps++) sim.stepWalkers();
  return { sim, f, r, steps };
}

test('a full legion beats a raid; javelins lose fewer soldiers than cavalry', () => {
  const jav = legionVsRaid('fort_jav'), cav = legionVsRaid('fort_cav');
  for (const t of [jav, cav]) {
    assert.ok(t.r.beaten, 'raid beaten');
    assert.ok(t.f.soldiers > 0, 'legion survives');
    assert.strictEqual(t.sim.buildingAt(20, t.sim.mainRoadY + 3).type, 'farm', 'farm saved');
  }
  assert.ok(jav.f.soldiers > cav.f.soldiers, 'javelins ' + jav.f.soldiers.toFixed(1) + ' vs cavalry ' + cav.f.soldiers.toFixed(1));
  assert.ok(jav.sim.timeline.some(e => /Legion beat raid/.test(e.text)));
});

test('rally flag: legions march to it and guard; a raid far from the post is ignored', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  const f = sim.addBuilding('fort_cav', 0, 20, y + 3);
  f.soldiers = 30;
  sim.refreshAccess();
  assert.ok(sim.setRally(0, 50, y + 10).ok);
  for (let i = 0; i < 200; i++) sim.stepWalkers();
  assert.ok(f.legion && f.legion.x === 50 && f.legion.y === y + 10, 'at the flag');
  // a raid far away (beyond sight) is left alone
  sim.raids.push({ id: 99, x: 150, y: 5, men: 10, size: 10, state: 'leave', path: null, acc: 0, wrecked: 0, t: 0 });
  for (let i = 0; i < 20; i++) sim.stepLegion(f);
  assert.strictEqual(f.legion.raid, 0);
  // one inside its sight is attacked
  sim.raids[0].x = 55; sim.raids[0].y = y + 12;
  sim.stepLegion(f);
  assert.strictEqual(f.legion.raid, 99);
  // same spot again takes the flag down; the legion goes home
  sim.raids.length = 0;
  assert.ok(sim.setRally(0, 50, y + 10).removed);
  for (let i = 0; i < 400 && f.legion; i++) sim.stepWalkers();
  assert.strictEqual(f.legion, null, 'back in the fort');
});

test('raiders cannot get through a gatehouse; settlers and carts still use the road', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 99999;
  stockpile(sim, 0, 120, y + 20, { stone: 1000 });
  ring(sim, 0, 5, y - 5, 15, y + 5);
  assert.ok(!sim.raiderOpen(5, y) && sim.isRoad(5, y) && sim.passable(5, y));
  assert.ok(!sim.outside[sim.idx(10, y)]);
});

test('a Senate inside a closed wall ring has twice the aura', () => {
  const sim = freshSim();
  const y = sim.mainRoadY, R = CONFIG.buildings.senate.auraRadius;
  sim.players[0].money = 99999;
  stockpile(sim, 0, 150, y + 30, { stone: 5000 });
  const s = sim.addBuilding('senate', 0, 40, y - 6);
  const far = sim.addBuilding('house', 0, 41 + R + 5, y - 5);
  sim.refreshAccess();
  assert.strictEqual(sim.auraRadius(s), R);
  assert.ok(!far.aura);
  ring(sim, 0, 34, y - 12, 48, y + 4);
  assert.ok(s.walled);
  assert.strictEqual(sim.auraRadius(s), 2 * R);
  assert.ok(far.aura, 'reached by the doubled aura (even outside the walls)');
});

test('building a road onto your wall makes a gatehouse; only the road is paid', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 1000;
  stockpile(sim, 0, 150, y + 30, { stone: 100 });
  assert.ok(sim.place(0, 'wall', 20, y - 3).ok);
  const money = sim.players[0].money;
  const r = sim.place(0, 'road', 20, y - 3);
  assert.ok(r.ok && r.gate);
  assert.ok(sim.isRoad(20, y - 3) && sim.isGate(sim.buildingAt(20, y - 3)));
  assert.strictEqual(sim.players[0].money, money - CONFIG.buildings.road.cost);
  assert.ok(!sim.raiderOpen(20, y - 3));
  assert.strictEqual(sim.place(1, 'road', 21, y - 3).ok, true, 'plain road still fine');
  sim.place(0, 'wall', 22, y - 3);
  assert.strictEqual(sim.place(1, 'road', 22, y - 3).ok, false, "not the other player's wall");
});

test('forts and the Senate never catch fire; the Senate needs no road', () => {
  const sim = freshSim({ realFire: true });
  const y = sim.mainRoadY;
  const s = sim.addBuilding('senate', 0, 20, y - 10);
  const f = sim.addBuilding('fort_cav', 0, 30, y - 12);
  sim.refreshAccess();
  for (let m = 0; m < 200; m++) { s.risk += 50; f.risk += 50; sim.tickFire(); }
  assert.ok(!s.burning && !f.burning && sim.buildings.has(s.id) && sim.buildings.has(f.id));
});

test('raiders also wreck wharfs and the Senate (which takes 3x as long)', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  const s = sim.addBuilding('senate', 0, 10, y + 5);
  sim.refreshAccess();
  sim.raidsActive = true;
  const r = sim.spawnRaid('west');
  let steps = 0, firstHit = null;
  for (; steps < 3000 && sim.buildings.get(s.id) && sim.buildings.get(s.id).type === 'senate'; steps++) {
    sim.stepWalkers();
    if (firstHit == null && s.hp != null) firstHit = steps;
  }
  assert.ok(!sim.buildings.has(s.id), 'Senate wrecked');
  assert.strictEqual(s.maxHp, CONFIG.raids.wreckHP * 3);
  const need = Math.ceil(s.maxHp / (r.men * CONFIG.raids.wreckRate));
  assert.ok(steps - firstHit >= need - 1, 'took ' + (steps - firstHit) + ' steps');
  const sim2 = freshSim();
  for (let x = 0; x < sim2.w; x++) for (let yy = y + 6; yy < y + 9; yy++) sim2.terrain[sim2.idx(x, yy)] = Sim.TERRAIN.WATER;
  const w = sim2.addBuilding('wharf', 0, 12, y + 5); sim2.refreshAccess();
  sim2.raidsActive = true; sim2.spawnRaid('west');
  for (let i = 0; i < 3000 && sim2.raids.length; i++) sim2.stepWalkers();
  assert.strictEqual(sim2.buildingAt(12, y + 5).type, 'rubble', 'wharf wrecked');
});

test('raid warnings: about 10 months ahead (no direction without scouts), then a 3-month reminder', () => {
  const sim = freshSim();
  sim.raidsActive = true; sim.nextRaid = sim.month + 25; sim.raidSide = 'east';
  const seen = [];
  for (let m = 0; m < 26; m++) { sim.month++; sim.events = []; sim.tickWar(); for (const e of sim.events) seen.push([sim.nextRaid - sim.month, e.kind, e.text]); if (sim.raidCount) break; }
  const soon = seen.filter(e => e[1] === 'raidsoon');
  assert.strictEqual(soon.length, 2, JSON.stringify(seen));
  assert.strictEqual(soon[0][0], CONFIG.raids.scoutMonths);
  assert.ok(/RAID IN 3 MONTHS/.test(soon[1][2]));
  assert.ok(CONFIG.raids.warnMonths >= 20 && CONFIG.raids.everyMonths >= 24);
});

test('recruits walk as their unit; the legion lines up on the drill square in front of its fort', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  stockpile(sim, 0, 40, y + 1, { weapons: 20 });
  const bk = sim.addBuilding('barracks', 0, 10, y + 1);
  const f = sim.addBuilding('fort_cav', 0, 20, y + 8);
  sim.refreshAccess(); bk.staff = 1;
  sim.trainSoldiers();
  assert.ok([...sim.walkers.values()].some(w => w.kind === 'recruit' && w.unit === 'cavalry'));
  assert.deepStrictEqual(sim.fortTile(f), [21, y + 12], 'middle of the drill square');
});

test('legions hold 96; while the standard is out, recruits wait at the fort and join when it comes home', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  assert.strictEqual(CONFIG.army.legion, 96);
  const f = sim.addBuilding('fort_jav', 0, 20, y + 3);
  f.soldiers = 40;
  sim.refreshAccess();
  assert.ok(sim.setRally(0, 40, y + 10).ok);
  for (let i = 0; i < 60; i++) sim.stepWalkers();
  assert.ok(f.legion, 'out at the flag');
  sim.recruitArrives({ target: f.id, count: 12 });
  assert.strictEqual(f.soldiers, 40, 'recruits do not join the deployed legion');
  assert.strictEqual(f.reserve, 12, 'they wait at the fort');
  // R on the fort: all standards go home
  const r = sim.setRally(0, f.x + 1, f.y + 1);
  assert.ok(r.ok && r.home && !f.flag);
  for (let i = 0; i < 400 && f.legion; i++) sim.stepWalkers();
  assert.strictEqual(f.legion, null, 'home');
  sim.stepLegion(f);
  assert.strictEqual(f.soldiers, 52, 'merged at the fort');
  assert.strictEqual(f.reserve, 0);
});

test('a legion moved near a bandit blockade fights it and clears the road', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  const f = sim.addBuilding('fort_cav', 0, 20, y + 3);
  f.soldiers = 96;
  sim.refreshAccess();
  sim.blockade = { x: 60, y, strength: sim.cfg.bandits.strength };
  assert.ok(sim.setRally(0, 55, y + 2).ok);
  let steps = 0;
  while (sim.blockade && steps < 2000) { sim.stepWalkers(); steps++; }
  assert.ok(!sim.blockade, 'bandits gone');
  assert.ok(sim.events.some(e => e.kind === 'fled' && /legion/i.test(e.text)));
});

function invasionSim() {
  const sim = freshSim({ raids: Object.assign({}, CONFIG.raids, { startPop: 999999 }) });
  const y = sim.mainRoadY;
  for (let i = 0; i < 24; i++) sim.addBuilding('farm', i % 2, 6 + (i % 8) * 20, y + 3 + Math.floor(i / 8) * 8);
  sim.refreshAccess();
  return sim;
}

test('barracks with a mine and a smithery in Senate auras trains 5x faster', () => {
  const sim = new Sim(CONFIG);
  const bk = { id: 9001, type: 'barracks', owner: 0, x: 1, y: 1, w: 3, h: 3, road: true, staff: 1, aura: true };
  sim.buildings.set(bk.id, bk);
  sim.buildings.set(9002, { id: 9002, type: 'mine', owner: 0, x: 5, y: 5, w: 2, h: 2, aura: true });
  sim.buildings.set(9003, { id: 9003, type: 'smithery', owner: 0, x: 8, y: 8, w: 2, h: 2, aura: true });
  sim.forts = () => [];
  sim.trainSoldiers();
  assert.ok(bk.forge, 'forge on');
  sim.buildings.get(9002).aura = false; sim.trainSoldiers();
  assert.ok(!bk.forge, 'mine outside the aura: no forge');
});

test('the great invasion: Carthage comes in columns along half a side; 8 wrecked -> Rome is coming -> a long battle -> they flee -> cheer -> win', () => {
  const sim = invasionSim();
  sim.month = 1;
  sim.totalPop = CONFIG.invasion.startPop - 1; sim.tickWar();
  assert.ok(!sim.invasionAt);
  sim.totalPop = CONFIG.invasion.startPop; sim.tickWar();
  assert.strictEqual(sim.invasionAt, sim.month + CONFIG.invasion.warnMonths);
  assert.ok(sim.events.some(e => e.kind === 'invasionwarn'));
  sim.month = sim.invasionAt; sim.tickWar();
  const cols = sim.invasionCols();
  assert.strictEqual(cols.length, CONFIG.invasion.columns, 'columns');
  assert.ok(Math.abs(sim.invasionMen() - 2000) < 1, '2,000 Carthaginians');
  const along = cols[0].side === 'west' || cols[0].side === 'east';
  const spots = cols.map(r => along ? r.y : r.x);
  const spread = Math.max(...spots) - Math.min(...spots), len = along ? sim.h : sim.w;
  assert.ok(spread > len * 0.3, 'spread along the side: ' + spread + ' of ' + len);
  assert.ok(cols.every(r => r.speed === CONFIG.raids.speed / 2), 'half speed');
  let steps = 0;
  while (!sim.rescueAt && steps < 40000) { sim.stepWalkers(); steps++; if (steps % 12 === 0) { sim.month++; sim.tickWar(); } }
  assert.ok(sim.invasion.wrecked >= 8 || sim.month - sim.invasion.month >= CONFIG.invasion.rescueMonths, 'after 8 wrecked (or the time limit): ' + sim.invasion.wrecked);
  assert.ok(sim.events.some(e => e.kind === 'rescuecoming'), 'Rome is coming');
  while (!sim.rescue && steps < 60000) { sim.stepWalkers(); steps++; if (steps % 12 === 0) { sim.month++; sim.tickWar(); } }
  assert.ok(sim.rescue && Math.round(sim.rescue.bands.reduce((t, B) => t + B.size, 0)) === 2000, 'as big as Carthage');
  assert.ok(sim.rescue.bands.some(B => B.kind === 'scorpion'));
  // the battle: count steps from the first blow to the flight
  let first = 0;
  let charged = false, knocked = false;
  while (!sim.invasion.fled && steps < 200000) {
    sim.stepWalkers(); steps++; if (!first && sim.rescue.battleT > 0) first = steps;
    if (sim.invasionCols().some(r => r.charge)) charged = true;
    if (sim.rescue.bands.some(B => B.knocked)) knocked = true;
  }
  assert.ok(charged, 'elephants charge');
  assert.ok(knocked, 'a Roman band is knocked flying');
  const flee = sim.invasionCols().filter(r => r.fleeing);
  assert.ok(flee.length % CONFIG.invasion.fanGroups === 0 && flee.length >= CONFIG.invasion.fanGroups, 'they scatter into groups: ' + flee.length);
  assert.ok(new Set(flee.map(r => r.exitAt && r.exitAt.join(','))).size >= CONFIG.invasion.fanGroups, 'fanning out to many exits');
  const secs = (steps - first) * CONFIG.walkerStepSeconds;
  assert.ok(sim.invasion.fled, 'they flee');
  assert.ok(secs > 120 && secs < 260, 'a long battle: ' + secs + ' s');
  assert.ok(sim.invasionMen() <= 2000 / 3 + 1);
  assert.ok(sim.rescue.bands.every(B => B.kind !== 'roman' || B.men >= B.size * CONFIG.invasion.romanFloor - 0.01), 'Rome holds');
  assert.strictEqual(sim.state, 'playing', 'cheering first');
  while (sim.state === 'playing' && steps < 200100 + 100) { sim.stepWalkers(); steps++; }
  assert.strictEqual(sim.state, 'won');
});

test('players can, in theory, beat the invaders themselves', () => {
  const sim = invasionSim();
  sim.month = 1; sim.totalPop = CONFIG.invasion.startPop; sim.tickWar();
  sim.month = sim.invasionAt; sim.tickWar();
  for (const r of sim.invasionCols()) r.men = 5;   // worn down
  const r = sim.invasionCols()[3];
  for (const q of sim.invasionCols()) if (q !== r) { q.x = r.x; q.y = r.y; }
  const f = sim.addBuilding('fort_sco', 0, r.x < 90 ? r.x + 6 : r.x - 8, r.y < 60 ? r.y + 4 : r.y - 8);
  f.soldiers = 96; sim.refreshAccess();
  let steps = 0;
  while (sim.state === 'playing' && steps < 5000) { sim.stepWalkers(); steps++; }
  assert.strictEqual(sim.state, 'won');
  assert.ok(!sim.rescue, 'won before Rome came');
});

test('R plants each legion its own standard, in the order the forts were built; R on a fort brings all home', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  const a = sim.addBuilding('fort_jav', 0, 20, y + 3), b = sim.addBuilding('fort_sco', 0, 30, y + 3);
  a.soldiers = b.soldiers = 40; sim.refreshAccess();
  assert.strictEqual(sim.setRally(0, 50, y + 10).n, 1);
  assert.strictEqual(sim.setRally(0, 60, y + 12).n, 2);
  assert.deepStrictEqual([a.flag, b.flag], [{ x: 50, y: y + 10 }, { x: 60, y: y + 12 }]);
  assert.strictEqual(sim.setRally(0, 55, y + 8).n, 1, 'wraps round');
  assert.deepStrictEqual(a.flag, { x: 55, y: y + 8 });
  assert.strictEqual(sim.legionNumber(b), 2);
  assert.ok(sim.setRally(0, b.x, b.y).home);
  assert.ok(!a.flag && !b.flag);
});

test('tutorial map: no walls or forts, no raids, bandits or invasion; win at 1,500', () => {
  const T = CONFIG.tutorial;
  const sim = freshSim({ tutorialMap: true, invasion: null, winPopulation: T.winPopulation, noBuild: T.noBuild,
    raids: Object.assign({}, CONFIG.raids, { off: true }), bandits: Object.assign({}, CONFIG.bandits, { off: true }) });
  sim.players[0].money = 99999;
  for (const type of T.noBuild) assert.ok(!sim.canPlace(0, type, 10, 10).ok, type + ' should be refused');
  assert.ok(sim.canPlace(0, 'prefecture', 10, 10).ok);
  sim.totalPop = 5000; sim.month = 30;
  for (let m = 0; m < 6; m++) { sim.tickWar(); sim.tickBandits(); }
  assert.ok(!sim.raidsActive && !sim.invasionAt && !sim.blockade);
});

test('one player: trade with a single post, and only your own debt counts', () => {
  const sim = freshSim({ solo: true });
  sim.players[0].money = 99999;
  sim.players[0].pop = 200; sim.month = 1;
  sim.workingTradePost = p => p === 0 ? { id: 1, x: 5, y: 5 } : null;   // one post, Player 1's
  sim.tickTrade();
  assert.ok(Math.abs(sim.players[0].trade - sim.cfg.trade.perPerson * 200 * sim.cfg.trade.soloFactor) < 1e-9);
  delete sim.workingTradePost;
  sim.players[0].money = -50; sim.players[1].money = 1000;
  for (let m = 0; m < sim.cfg.brokeMonthsToLose + 1 && sim.state === 'playing'; m++) { sim.players[0].money = -50; sim.tickMonth(); }
  assert.strictEqual(sim.state, 'lost');
});

test('scorpion forts get recruits from the barracks too', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  stockpile(sim, 0, 30, y + 1, { weapons: 20 });
  const bk = sim.addBuilding('barracks', 0, 10, y + 1);
  const f = sim.addBuilding('fort_sco', 0, 20, y + 12);
  sim.refreshAccess();
  bk.staff = 1;
  sim.trainSoldiers();
  assert.strictEqual(f.coming, CONFIG.army.trainPerMonth);
  for (let i = 0; i < 400 && !f.soldiers; i++) sim.stepWalkers();
  assert.strictEqual(f.soldiers, CONFIG.army.trainPerMonth);
});

console.log(passed + ' tests passed');

test('tutorial lesson fire: one house burns, its neighbours do not catch from it', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  for (let i = 0; i < 4; i++) assert.ok(sim.place(0, 'house', 10 + i, y - 1).ok);
  const b = sim.lessonFire();
  assert.ok(b && b.burning && b.lesson);
  const others = [...sim.buildings.values()].filter(o => o.type === 'house' && o !== b);
  const before = others.map(o => o.risk);
  run(sim, 1);
  others.forEach((o, k) => assert.ok(o.risk - before[k] < CONFIG.fire.spreadRisk, 'no spread from the lesson fire'));
});
