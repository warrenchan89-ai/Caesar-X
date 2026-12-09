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
const { GRASS, FERTILE, TREE, ROCK, ORE } = Sim.TERRAIN;

function freshSim(overrides = {}) {
  const cfg = JSON.parse(JSON.stringify(CONFIG));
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

test('farms only go on fertile soil', () => {
  const sim = freshSim();
  assert.strictEqual(sim.canPlace(0, 'farm', 2, 2).reason, 'Farms need fertile soil');
  fertile(sim, 2, 2, 3, 3);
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
  run(sim, 1.2);
  assert.ok([...sim.walkers.values()].some(w => w.kind === 'migrant'), 'a settler group is walking');
  run(sim, 6);
  assert.ok(sim.players[0].pop > 0);
});

test('houses fed by the nearest market become villas', () => {
  const sim = freshSim();
  buildTown(sim);
  run(sim, 60);
  const houses = [...sim.buildings.values()].filter(b => b.type === 'house');
  assert.ok(houses.every(h => h.level === 2), 'all villas: ' + houses.map(h => h.level));
  assert.ok(sim.players[0].pop > 150, 'pop ' + sim.players[0].pop);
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

test('win when combined population reaches the target', () => {
  const sim = freshSim({ winPopulation: 50 });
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
  run(sim, 12);
  assert.ok(sim.players[0].trade > 0 && sim.players[1].trade > 0, 'trade ' + sim.players[0].trade);
  assert.ok(sim.tradeRoute.factor < 1);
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
  h.pop = 10; h.level = 2; h.water = true;
  h.food = 10 * CONFIG.foodPerPersonPerMonth * CONFIG.houseFoodMonths;   // full pantry, no market at all
  run(sim, 1);
  assert.ok(h.fed, 'ate from the pantry');
  assert.strictEqual(h.level, 2);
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
  assert.strictEqual(sim.place(0, 'quarry', 20, y + 1).ok, false);
  assert.strictEqual(sim.place(0, 'house', 10, y + 3).ok, false);
  assert.strictEqual(sim.demolish(0, 10, y + 3).ok, false);
  assert.ok(sim.place(0, 'quarry', 8, y + 2).ok, 'touches the rock on its right');
  assert.strictEqual(sim.place(0, 'mine', 30, y + 1).ok, false);
  sim.terrain[sim.idx(31, y + 2)] = ORE;
  assert.ok(sim.place(0, 'mine', 30, y + 1).ok);
});

test('quarry and mine carts fill a warehouse by road; totals show in the player', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.players[0].money = 10000;
  workers(sim, 0, 40);
  sim.terrain[sim.idx(6, y + 2)] = ROCK;
  assert.ok(sim.place(0, 'quarry', 4, y + 1).ok);
  sim.terrain[sim.idx(10, y + 1)] = ORE;
  assert.ok(sim.place(0, 'mine', 10, y + 1).ok);
  run(sim, 3);
  assert.strictEqual(sim.players[0].stone, 0, 'no warehouse yet: nothing stored');
  const q = sim.buildingAt(4, y + 1);
  assert.ok(q.noStore);
  assert.ok(sim.place(0, 'warehouse', 24, y + 1).ok);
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
  assert.ok(sim.place(0, 'quarry', 4, y + 1).ok);
  assert.ok(sim.place(0, 'warehouse', 10, y + 1).ok);
  assert.ok(sim.place(0, 'warehouse', 30, y + 1).ok);
  const near = sim.buildingAt(10, y + 1), far = sim.buildingAt(30, y + 1);
  near.goods.iron = CONFIG.buildings.warehouse.capacity;
  run(sim, 4);
  assert.strictEqual(near.goods.stone, 0);
  assert.ok(far.goods.stone > 0);
});

test('a warehouse out of cart range gets nothing', () => {
  const sim = freshSim();
  const y = sim.mainRoadY;
  sim.cfg.buildings.quarry.cartRange = 10;
  sim.players[0].money = 10000;
  workers(sim, 0, 60);
  sim.terrain[sim.idx(6, y + 2)] = ROCK;
  assert.ok(sim.place(0, 'quarry', 4, y + 1).ok);
  assert.ok(sim.place(0, 'warehouse', 30, y + 1).ok);
  run(sim, 4);
  assert.strictEqual(sim.players[0].stone, 0);
  const preview = sim.previewReach(0, 'quarry', 4, y + 3);
  assert.ok(preview);
});

console.log(passed + ' tests passed');
