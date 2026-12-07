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

function freshSim(overrides = {}) {
  const cfg = JSON.parse(JSON.stringify(CONFIG));
  Object.assign(cfg, overrides);
  const sim = new Sim(cfg);
  // Clear terrain so tests are not affected by the random map.
  sim.terrain.fill(Sim.TERRAIN.GRASS);
  return sim;
}

// A small city: a road along y=5, houses above it, a well, farm and market below.
function buildTown(sim, p = 0, ox = 2, houses = 10) {
  for (let x = ox; x < ox + 20; x++) assert.ok(sim.place(p, 'road', x, 5).ok);
  for (let i = 0; i < houses; i++) assert.ok(sim.place(p, 'house', ox + i, 4).ok);
  assert.ok(sim.place(p, 'well', ox + 2, 3).ok);
  assert.ok(sim.place(p, 'well', ox + 7, 3).ok);
  assert.ok(sim.place(p, 'farm', ox + 12, 6).ok);
  assert.ok(sim.place(p, 'farm', ox + 15, 6).ok);
  assert.ok(sim.place(p, 'market', ox + 4, 6).ok);
}

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  ok  ' + name); }

test('placing costs money and blocks the tiles', () => {
  const sim = freshSim();
  assert.ok(sim.place(0, 'farm', 1, 1).ok);
  assert.strictEqual(sim.players[0].money, CONFIG.startMoney - CONFIG.buildings.farm.cost);
  assert.strictEqual(sim.place(1, 'house', 2, 2).ok, false);
});

test('cannot build on water or with too little money', () => {
  const sim = freshSim();
  sim.terrain[sim.idx(5, 5)] = Sim.TERRAIN.WATER;
  assert.strictEqual(sim.canPlace(0, 'house', 5, 5).reason, 'Water');
  sim.players[0].money = 1;
  assert.strictEqual(sim.canPlace(0, 'farm', 10, 10).ok, false);
});

test('houses without a road stay empty', () => {
  const sim = freshSim();
  sim.place(0, 'house', 3, 3);
  for (let i = 0; i < 10; i++) sim.tickMonth();
  assert.strictEqual(sim.players[0].pop, 0);
});

test('settlers move in, houses upgrade to villas with water + food', () => {
  const sim = freshSim();
  buildTown(sim);
  for (let i = 0; i < 80; i++) sim.tickMonth();
  const houses = [...sim.buildings.values()].filter(b => b.type === 'house');
  assert.ok(houses.every(h => h.level === 2), 'all villas: ' + houses.map(h => h.level));
  assert.ok(sim.players[0].pop > 100, 'pop ' + sim.players[0].pop);
});

test('players have separate money and only use their own roads', () => {
  const sim = freshSim();
  sim.place(0, 'road', 5, 5);
  sim.place(1, 'house', 5, 4);
  for (let i = 0; i < 5; i++) sim.tickMonth();
  assert.strictEqual(sim.players[1].pop, 0);
  assert.notStrictEqual(sim.players[0].money, sim.players[1].money);
});

test('demolish only your own buildings', () => {
  const sim = freshSim();
  sim.place(0, 'house', 5, 5);
  assert.strictEqual(sim.demolish(1, 5, 5).ok, false);
  assert.strictEqual(sim.demolish(0, 5, 5).ok, true);
  assert.strictEqual(sim.buildingAt(5, 5), null);
});

test('win when combined population reaches the target', () => {
  const sim = freshSim({ winPopulation: 50 });
  buildTown(sim, 0, 2);
  for (let i = 0; i < 100 && sim.state === 'playing'; i++) sim.tickMonth();
  assert.strictEqual(sim.state, 'won');
});

test('lose when both players stay in debt', () => {
  const sim = freshSim();
  sim.players[0].money = -10; sim.players[1].money = -10;
  for (let i = 0; i < CONFIG.brokeMonthsToLose; i++) sim.tickMonth();
  assert.strictEqual(sim.state, 'lost');
});

test('unemployment lowers mood', () => {
  const sim = freshSim();
  for (let x = 0; x < 30; x++) sim.place(0, 'road', x, 5);
  for (let x = 0; x < 30; x++) sim.place(0, 'house', x, 4);
  let lowest = 100, reason = '';
  for (let i = 0; i < 40; i++) {
    sim.tickMonth();
    if (sim.players[0].mood < lowest) { lowest = sim.players[0].mood; reason = sim.players[0].moodReason; }
  }
  assert.ok(lowest < CONFIG.moodToArrive, 'mood ' + lowest);
  assert.ok(reason.includes('jobs'), reason);
});

console.log(passed + ' tests passed');
