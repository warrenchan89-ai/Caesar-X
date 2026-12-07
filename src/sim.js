// =====================================================================
//  CAESAR X - CITY SIMULATION (the rules of the game)
// ---------------------------------------------------------------------
//  This file knows nothing about drawing or keys. It only keeps track
//  of the map, buildings, people and money, and runs one "month" at a
//  time. game.js draws whatever this file says is true.
// =====================================================================

(function () {
  const GRASS = 0, WATER = 1, TREE = 2;

  // Small repeatable random number generator, so the same seed = same map.
  function makeRandom(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Tiles between two rectangles (0 = touching or overlapping).
  function rectGap(a, b) {
    const dx = Math.max(0, a.x - (b.x + b.w - 1), b.x - (a.x + a.w - 1));
    const dy = Math.max(0, a.y - (b.y + b.h - 1), b.y - (a.y + a.h - 1));
    return Math.max(dx, dy);
  }

  class Sim {
    constructor(config) {
      this.cfg = config;
      this.w = config.map.width;
      this.h = config.map.height;
      this.terrain = new Uint8Array(this.w * this.h);
      this.grid = new Int32Array(this.w * this.h).fill(-1); // building id on each tile
      this.buildings = new Map();
      this.nextId = 1;
      this.month = 0;
      this.state = 'playing'; // 'playing' | 'won' | 'lost'
      this.brokeMonths = 0;
      this.events = [];       // things game.js may want to animate
      this.players = config.players.map((p, i) => ({
        index: i,
        name: p.name,
        money: config.startMoney,
        tax: config.defaultTax,
        mood: config.mood.start,
        food: 0,
        pop: 0,
        workforce: 0,
        jobs: 0,
        employed: 0,
        fedShare: 0,
        income: 0,      // last month: tax + food sales - wages
        taxIncome: 0,
        foodSales: 0,
        wages: 0,
        moodReason: '',
      }));
      this.generateMap(config.map.seed);
    }

    // ------------------------------------------------ map
    idx(x, y) { return y * this.w + x; }
    inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
    terrainAt(x, y) { return this.terrain[this.idx(x, y)]; }
    buildingAt(x, y) {
      if (!this.inside(x, y)) return null;
      const id = this.grid[this.idx(x, y)];
      return id < 0 ? null : this.buildings.get(id);
    }

    generateMap(seed) {
      const rnd = makeRandom(seed);
      const { w, h } = this;
      // A river running top to bottom through the middle, with two fords.
      let rx = Math.floor(w / 2) + Math.floor(rnd() * 5) - 2;
      const fords = [Math.floor(h * 0.25 + rnd() * 3), Math.floor(h * 0.7 + rnd() * 3)];
      for (let y = 0; y < h; y++) {
        const r = rnd();
        if (r < 0.3) rx -= 1; else if (r > 0.7) rx += 1;
        rx = Math.max(Math.floor(w * 0.42), Math.min(Math.floor(w * 0.58), rx));
        if (fords.includes(y)) continue;
        for (let dx = 0; dx < 2; dx++) this.terrain[this.idx(rx + dx, y)] = WATER;
      }
      // A small lake on each side.
      for (const cx of [Math.floor(w * 0.2), Math.floor(w * 0.8)]) {
        const cy = rnd() < 0.5 ? Math.floor(h * 0.2) : Math.floor(h * 0.8);
        const rad = 2 + rnd() * 1.5;
        for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 4; x <= cx + 4; x++) {
          if (this.inside(x, y) && Math.hypot(x - cx, (y - cy) * 1.3) < rad) this.terrain[this.idx(x, y)] = WATER;
        }
      }
      // Patches of trees, kept away from the players' suggested start points.
      const starts = this.cfg.players.map(p => ({ x: p.startX, y: p.startY }));
      for (let f = 0; f < this.cfg.map.forests; f++) {
        const cx = Math.floor(rnd() * w), cy = Math.floor(rnd() * h);
        const rad = 2 + rnd() * 2.5;
        for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 5; x <= cx + 5; x++) {
          if (!this.inside(x, y) || this.terrain[this.idx(x, y)] !== GRASS) continue;
          if (starts.some(s => Math.abs(s.x - x) < 6 && Math.abs(s.y - y) < 6)) continue;
          if (Math.hypot(x - cx, y - cy) < rad && rnd() < 0.75) this.terrain[this.idx(x, y)] = TREE;
        }
      }
    }

    // ------------------------------------------------ building
    def(type) { return this.cfg.buildings[type]; }

    canPlace(player, type, x, y) {
      const d = this.def(type);
      if (!d) return { ok: false, reason: 'Unknown building' };
      for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) {
        const tx = x + i, ty = y + j;
        if (!this.inside(tx, ty)) return { ok: false, reason: 'Off the map' };
        const t = this.terrainAt(tx, ty);
        if (t === WATER) return { ok: false, reason: 'Water' };
        if (t === TREE) return { ok: false, reason: 'Trees' };
        if (this.grid[this.idx(tx, ty)] >= 0) return { ok: false, reason: 'Occupied' };
      }
      if (this.players[player].money < d.cost) return { ok: false, reason: 'Need ' + d.cost + ' denarii' };
      return { ok: true };
    }

    place(player, type, x, y) {
      const check = this.canPlace(player, type, x, y);
      if (!check.ok) return check;
      const d = this.def(type);
      const b = {
        id: this.nextId++, type, owner: player, x, y, w: d.w, h: d.h,
        level: 0, pop: 0, water: false, fed: false, served: false, road: false,
        workers: 0, staff: 0,
      };
      this.buildings.set(b.id, b);
      for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) this.grid[this.idx(x + i, y + j)] = b.id;
      this.players[player].money -= d.cost;
      this.refreshAccess();
      return { ok: true, building: b };
    }

    demolish(player, x, y) {
      const b = this.buildingAt(x, y);
      if (!b) return { ok: false, reason: 'Nothing here' };
      if (b.owner !== player) return { ok: false, reason: "Not your building" };
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) this.grid[this.idx(b.x + i, b.y + j)] = -1;
      this.buildings.delete(b.id);
      if (b.pop > 0) this.events.push({ kind: 'leave', player, x: b.x, y: b.y, count: b.pop });
      this.refreshAccess();
      this.updateTotals();
      return { ok: true, building: b };
    }

    // Does a road owned by the same player touch this building's edge?
    touchesRoad(b) {
      for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++) {
        const edge = (i === -1 || i === b.w) !== (j === -1 || j === b.h); // sides only, no corners
        if (!edge) continue;
        const n = this.buildingAt(b.x + i, b.y + j);
        if (n && n.type === 'road' && n.owner === b.owner) return true;
      }
      return false;
    }

    // Work out road, water and market cover for every building.
    refreshAccess() {
      const all = [...this.buildings.values()];
      for (const b of all) b.road = b.type === 'road' ? true : this.touchesRoad(b);
      const wells = all.filter(b => b.type === 'well');
      const markets = all.filter(b => b.type === 'market' && b.road && b.workers > 0);
      for (const b of all) {
        if (b.type !== 'house') continue;
        b.water = wells.some(wl => wl.owner === b.owner && rectGap(wl, b) <= this.def('well').radius);
        b.served = markets.some(m => m.owner === b.owner && rectGap(m, b) <= this.def('market').radius);
      }
    }

    // ------------------------------------------------ one month
    tickMonth() {
      if (this.state !== 'playing') return;
      this.month++;
      const cfg = this.cfg;
      for (const p of this.players) {
        const mine = [...this.buildings.values()].filter(b => b.owner === p.index);
        const houses = mine.filter(b => b.type === 'house');
        const jobsites = mine.filter(b => this.def(b.type).workers);

        // 1. Jobs: workers are shared out evenly, so every building with a
        //    road gets the same share of the staff it needs.
        this.refreshAccess();
        const pop = houses.reduce((s, b) => s + b.pop, 0);
        p.workforce = Math.floor(pop * cfg.workerShare);
        p.jobs = jobsites.filter(b => b.road).reduce((s, b) => s + this.def(b.type).workers, 0);
        const share = p.jobs > 0 ? Math.min(1, p.workforce / p.jobs) : 0;
        for (const b of jobsites) {
          b.staff = b.road ? share : 0;
          b.workers = this.def(b.type).workers * b.staff;
        }
        p.employed = Math.min(p.workforce, p.jobs);
        this.refreshAccess(); // markets may have gained or lost staff

        // 2. Farms grow food into the city store.
        for (const b of jobsites) if (b.type === 'farm') p.food += this.def('farm').foodPerMonth * b.staff;

        // 3. Houses near a working market eat from the store.
        let fedPeople = 0;
        for (const b of houses) {
          b.fed = false;
          if (!b.served || b.pop === 0) continue;
          const need = b.pop * cfg.foodPerPersonPerMonth;
          if (p.food >= need) { p.food -= need; b.fed = true; fedPeople += b.pop; }
        }
        p.fedShare = pop > 0 ? fedPeople / pop : 0;

        // 4. Spare food is sold automatically.
        p.foodSales = 0;
        if (p.food > cfg.foodReserve) {
          const sold = Math.floor(p.food - cfg.foodReserve);
          p.food -= sold;
          p.foodSales = sold * cfg.foodSellPrice;
        }

        // 5. Taxes in, wages out.
        p.taxIncome = 0;
        for (const b of houses) {
          if (!b.road || b.pop === 0) continue;
          p.taxIncome += b.pop * cfg.houseLevels[b.level].taxPerPerson * (p.tax / cfg.defaultTax);
        }
        p.wages = p.employed * cfg.wagePerWorker;
        p.income = p.taxIncome + p.foodSales - p.wages;
        p.money += p.income;

        // 6. Houses go up or down one level to match what they have.
        for (const b of houses) {
          let target = 0;
          if (b.road && b.water) target = 1;
          if (b.road && b.water && b.fed) target = 2;
          if (target > b.level) b.level++;
          else if (target < b.level) b.level--;
          const cap = b.road ? cfg.houseLevels[b.level].capacity : 0;
          if (b.pop > cap) {
            this.events.push({ kind: 'leave', player: p.index, x: b.x, y: b.y, count: b.pop - cap });
            b.pop = cap;
          }
        }

        // 7. Mood moves toward a target set by jobs, food and taxes.
        const m = cfg.mood;
        // Tiny villages are not punished: count at least graceWorkers workers.
        const unemployment = (p.workforce - p.employed) / Math.max(p.workforce, m.graceWorkers, 1);
        const jobsScore = m.jobsBonus - (m.jobsBonus + m.unemploymentPenalty) * unemployment;
        const foodScore = m.foodBonus * p.fedShare;
        const taxScore = (cfg.defaultTax - p.tax) * m.taxPerPoint;
        const target = Math.max(0, Math.min(100, m.base + jobsScore + foodScore + taxScore));
        p.mood += (target - p.mood) * m.changeSpeed;
        const worst = [
          [jobsScore - m.jobsBonus, 'needs jobs (build farms or markets)'],
          [foodScore - m.foodBonus, 'needs food (farm + market near houses)'],
          [taxScore, 'taxes too high'],
        ].sort((a, b) => a[0] - b[0])[0];
        p.moodReason = worst[0] < -2 ? worst[1] : 'happy';

        // 8. Settlers arrive or leave.
        const open = houses.filter(b => b.road && b.pop < cfg.houseLevels[b.level].capacity);
        if (p.mood >= cfg.moodToArrive && open.length) {
          let n = cfg.arrivalsBase + Math.floor((p.mood - cfg.moodToArrive) / cfg.arrivalsPerMoodPoints);
          for (const b of open) {
            if (n <= 0) break;
            const room = cfg.houseLevels[b.level].capacity - b.pop;
            const add = Math.min(room, n);
            b.pop += add; n -= add;
            this.events.push({ kind: 'arrive', player: p.index, x: b.x, y: b.y, count: add });
          }
        } else if (p.mood < cfg.moodToLeave) {
          let n = Math.ceil(pop * cfg.leaveShare);
          for (const b of [...houses].sort((a, c) => c.pop - a.pop)) {
            if (n <= 0) break;
            const out = Math.min(b.pop, n);
            if (out <= 0) continue;
            b.pop -= out; n -= out;
            this.events.push({ kind: 'leave', player: p.index, x: b.x, y: b.y, count: out });
          }
        }
      }
      this.updateTotals();

      // 9. Win or lose (both players share the result).
      if (this.totalPop >= this.cfg.winPopulation) this.state = 'won';
      if (this.players.every(p => p.money < 0)) this.brokeMonths++; else this.brokeMonths = 0;
      if (this.brokeMonths >= this.cfg.brokeMonthsToLose) this.state = 'lost';
    }

    updateTotals() {
      for (const p of this.players) p.pop = 0;
      for (const b of this.buildings.values()) if (b.type === 'house') this.players[b.owner].pop += b.pop;
      this.totalPop = this.players.reduce((s, p) => s + p.pop, 0);
    }

    setTax(player, value) {
      const p = this.players[player];
      p.tax = Math.max(this.cfg.minTax, Math.min(this.cfg.maxTax, value));
      return p.tax;
    }
  }

  Sim.TERRAIN = { GRASS, WATER, TREE };
  Sim.rectGap = rectGap;
  if (typeof module !== 'undefined') module.exports = Sim; else window.Sim = Sim;
})();
