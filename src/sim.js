// =====================================================================
//  CIVITAS: TWO HILLS OF ROME - CITY SIMULATION (the rules of the game)
// ---------------------------------------------------------------------
//  This file knows nothing about drawing or keys. It keeps track of the
//  map, roads, buildings, walkers, people and money. Time moves in two
//  beats:
//    - walker steps (fast): walkers move one road tile at a time
//    - months (slow): food, taxes, fire risk, mood and settlers
//  game.js draws whatever this file says is true.
// =====================================================================

(function () {
  const GRASS = 0, WATER = 1, TREE = 2, FERTILE = 3, ROCK = 4, ORE = 5;
  const GOODS = ['grain', 'fish', 'stone', 'iron', 'tools', 'weapons'];   // what warehouses store
  const FOODS = ['grain', 'fish'];
  // Where a market keeps each food, and what it has on the way.
  const STOCK = { grain: 'stock', fish: 'fish' }, TRANSIT = { grain: 'inTransit', fish: 'fishTransit' };
  const PUBLIC = -1; // owner of the main road
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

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
      this.rnd = makeRandom(config.map.seed * 977 + 13);
      this.terrain = new Uint8Array(this.w * this.h);
      this.bridge = new Uint8Array(this.w * this.h);      // main road over water
      this.grid = new Int32Array(this.w * this.h).fill(-1); // building id on each tile
      this.connected = new Uint8Array(this.w * this.h);   // road tile joined to the main road
      this.buildings = new Map();
      this.walkers = new Map();
      this.nextId = 1;
      this.month = 0;
      this.stepCount = 0;
      this.stepClock = 0;
      this.monthClock = 0;
      this.state = 'playing'; // 'playing' | 'won' | 'lost'
      this.brokeMonths = 0;
      this.events = [];       // things game.js may want to animate or announce
      this.players = config.players.map((p, i) => ({
        index: i, name: p.name, money: config.startMoney, tax: config.defaultTax,
        mood: config.mood.start, food: 0, pop: 0, workforce: 0, jobs: 0, employed: 0,
        fedShare: 0, income: 0, taxIncome: 0, foodSales: 0, wages: 0, trade: 0, moodReason: '',
        stone: 0, iron: 0, grain: 0, fish: 0, tools: 0, weapons: 0, fishShare: 0,
      }));
      this.mainRoadY = Math.floor(this.h / 2);
      this.generateMap(config.map.seed);
      this.layMainRoad();
      this.placeCursorStarts();
      this.placeShoals();
      this.placeHarbour();
      this.roadUse = new Float32Array(this.w * this.h);   // recent cart/trader traffic on each road tile
      this.blockade = null;                               // bandits' road block { x, y, strength }
      this.banditsActive = false;
      this.nextBandit = 0;
      if (this.initWar) this.initWar();   // walls, raids and the army (war.js)
      this.refreshAccess();
      this.totalPop = 0;
      // For the detailed summary: totals, a month-by-month history and a timeline.
      for (const p of this.players) {
        p.stats = { made: { grain: 0, fish: 0, stone: 0, iron: 0, tools: 0, weapons: 0 },
          earned: { tax: 0, trade: 0, port: 0, wages: 0 }, built: 0, roads: 0, burnt: 0, peakPop: 0, bestLevel: -1 };
      }
      this.history = [];
      this.timeline = [];
      this.noted = {};
    }

    tally(p, good, n) { if (p.stats && n > 0) p.stats.made[good] += n; }

    // Once a month: what each city holds, for the graphs, plus first-time moments for the timeline.
    recordHistory() {
      const markets = [...this.buildings.values()].filter(b => b.type === 'market');
      const levels = ['Tent', 'Hovel', 'House', 'Villa'];
      const once = (key, player, text) => { if (!this.noted[key]) { this.noted[key] = true; this.timeline.push({ month: this.month, player, text }); } };
      const snap = { month: this.month, players: [] };
      for (const p of this.players) {
        const mine = markets.filter(m => m.owner === p.index);
        snap.players.push({
          people: p.pop, money: Math.round(p.money),
          grain: Math.round(p.grain + mine.reduce((t, m) => t + m.stock, 0)),
          fish: Math.round(p.fish + mine.reduce((t, m) => t + m.fish, 0)),
          stone: Math.round(p.stone), iron: Math.round(p.iron), tools: Math.round(p.tools), weapons: Math.round(p.weapons),
        });
        p.stats.peakPop = Math.max(p.stats.peakPop, p.pop);
        const name = this.cfg.players[p.index].name;
        let best = -1;
        for (const b of this.buildings.values()) if (b.type === 'house' && b.owner === p.index && b.pop > 0) best = Math.max(best, b.level);
        for (let l = Math.max(1, p.stats.bestLevel + 1); l <= best; l++) once('lvl' + p.index + l, p.index, name + "'s first " + levels[l]);
        p.stats.bestLevel = Math.max(p.stats.bestLevel, best);
        if (this.senateOf(p.index)) once('senate' + p.index, p.index, name + ' built the Senate');
        if (p.heatWave) once('heat' + p.index, p.index, 'Heat wave in ' + name + "'s city");
        for (const n of [100, 500, 1000]) if (p.pop >= n) once('pop' + p.index + n, p.index, name + ' reached ' + n + ' people');
      }
      if (this.linked) once('linked', -1, 'Cities linked');
      const port = [...this.buildings.values()].find(b => b.type === 'port');
      if (port) once('port', port.owner, this.cfg.players[port.owner].name + ' built the port');
      if (this.banditsActive) once('bandits', -1, 'Bandits appeared');
      this.history.push(snap);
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
    isRoad(x, y) { const b = this.buildingAt(x, y); return !!b && b.type === 'road'; }
    def(type) { return this.cfg.buildings[type]; }

    generateMap(seed) {
      const rnd = makeRandom(seed);
      const { w, h } = this;
      const blob = (cx, cy, rad, kind, chance, keepOut) => {
        for (let y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++) {
          for (let x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
            if (!this.inside(x, y) || this.terrain[this.idx(x, y)] !== GRASS) continue;
            if (keepOut && keepOut(x, y)) continue;
            if (Math.hypot(x - cx, y - cy) < rad && rnd() < chance) this.terrain[this.idx(x, y)] = kind;
          }
        }
      };
      // A river running top to bottom through the middle, unbroken from edge to edge
      // (the main road's bridge is the way across).
      let rx = Math.floor(w / 2) + Math.floor(rnd() * 5) - 2;
      rnd(); rnd();   // (two numbers used to go to fords: kept so the rest of the map stays the same)
      for (let y = 0; y < h; y++) {
        const r = rnd();
        if (r < 0.3) rx -= 1; else if (r > 0.7) rx += 1;
        rx = Math.max(Math.floor(w * 0.44), Math.min(Math.floor(w * 0.54), rx));
        // Width wanders between riverWidth and riverWidth + 1 tiles.
        const rw = (this.cfg.map.riverWidth || 2) + (rnd() < 0.5 ? 1 : 0);
        for (let dx = 0; dx < rw; dx++) if (this.inside(rx + dx, y)) this.terrain[this.idx(rx + dx, y)] = WATER;
      }
      // A small lake on each side.
      for (const cx of [Math.floor(w * 0.2), Math.floor(w * 0.8)]) {
        const cy = rnd() < 0.5 ? Math.floor(h * 0.18) : Math.floor(h * 0.82);
        blob(cx, cy, 3.5 + rnd() * 2, WATER, 1);
      }
      // Fertile soil (farms only grow here). Each side has one fertile valley (plenty of
      // farmland in one place) plus a few small specks scattered about.
      const M = this.cfg.map;
      const offRoad = (x, y) => Math.abs(y - this.mainRoadY) < 1;
      const sideX = (side, pad) => side === 0 ? pad + rnd() * (w * 0.4 - 2 * pad) : w * 0.6 + pad + rnd() * (w * 0.4 - 2 * pad);
      // Distance (in tiles) from every tile to the nearest water, so food land can sit by it.
      const wdist = new Int16Array(w * h).fill(9999);
      const wq = [];
      for (let i = 0; i < w * h; i++) if (this.terrain[i] === WATER) { wdist[i] = 0; wq.push(i); }
      for (let q = 0; q < wq.length; q++) {
        const i = wq[q], x = i % w, y = (i / w) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const ni = ny * w + nx;
          if (wdist[ni] > wdist[i] + 1) { wdist[ni] = wdist[i] + 1; wq.push(ni); }
        }
      }
      const onSide = (side, x) => side === 0 ? x < w * 0.42 : x > w * 0.58;
      // A random land tile on a side, a few tiles from water (or anywhere if none).
      const byWater = (side, lo, hi) => {
        for (let tries = 0; tries < 400; tries++) {
          const x = Math.floor(sideX(side, 3)), y = Math.floor(3 + rnd() * (h - 6));
          const d = wdist[y * w + x];
          if (onSide(side, x) && d >= lo && d <= hi && Math.abs(y - this.mainRoadY) > 3) return [x, y];
        }
        return [sideX(side, 8), h * 0.25];
      };
      this.valleys = [];
      for (let side = 0; side < 2; side++) {
        const [vx, vy] = byWater(side, 4, 7);
        this.valleys.push({ x: vx, y: vy });
        for (let k = 0; k < (M.valleyPatches || 6); k++) {
          const a = rnd() * Math.PI * 2, r = rnd() * (M.valleyRadius || 8);
          blob(vx + Math.cos(a) * r, vy + Math.sin(a) * r * 0.8, 2.6 + rnd() * 2, FERTILE, 0.95, (x, y) => offRoad(x, y) || this.terrain[y * w + x] === WATER);
        }
        for (let k = 0; k < (M.fertileSpecks || 4); k++) {
          const [sx, sy] = k % 3 === 2 ? [sideX(side, 3), 3 + rnd() * (h - 6)] : byWater(side, 1, 4);
          blob(sx, sy, 1 + rnd() * 0.8, FERTILE, 0.9, (x, y) => offRoad(x, y) || this.terrain[y * w + x] === WATER);
        }
      }
      const starts = this.cfg.players.map(p => ({ x: p.startX, y: p.startY }));
      // Rock outcrops (quarries) and iron ore (mines): each side has a stone region and
      // an iron region, far from the fertile valleys, the start points and each other.
      const keep = M.resourceKeepOut || 0, gap = M.resourceValleyGap || 0, apart = M.stoneIronGap || 0;
      const blocked = (x, y) => Math.abs(y - this.mainRoadY) < 2 ||
        starts.some(s => Math.hypot(s.x - x, s.y - y) < keep) ||
        this.valleys.some(v => Math.hypot(v.x - x, v.y - y) < gap);
      this.resourceSpots = [];
      const region = (side, other) => {
        let best = null, bestScore = -1;
        for (let tries = 0; tries < 300; tries++) {
          const cx = side === 0 ? 6 + rnd() * (w * 0.42 - 12) : w * 0.58 + 6 + rnd() * (w * 0.42 - 12);
          const cy = 6 + rnd() * (h - 12);
          if (blocked(cx, cy)) continue;
          const dOther = other ? Math.hypot(other[0] - cx, other[1] - cy) : 999;
          if (dOther >= apart) return [cx, cy];
          if (dOther > bestScore) { bestScore = dOther; best = [cx, cy]; }
        }
        return best || [side === 0 ? 6 : w - 7, 6];
      };
      for (let side = 0; side < 2; side++) {
        const stone = region(side, null), iron = region(side, stone);
        this.resourceSpots.push({ kind: 'stone', x: stone[0], y: stone[1] }, { kind: 'iron', x: iron[0], y: iron[1] });
        for (let k = 0; k < (M.rockOutcrops || 0); k++) {
          const a = rnd() * Math.PI * 2, r = 2 + rnd() * 7;
          blob(stone[0] + Math.cos(a) * r, stone[1] + Math.sin(a) * r, 1.6 + rnd() * 1.4, ROCK, 0.9, blocked);
        }
        for (let k = 0; k < (M.orePatches || 0); k++) {
          const a = rnd() * Math.PI * 2, r = 1 + rnd() * 6;
          blob(iron[0] + Math.cos(a) * r, iron[1] + Math.sin(a) * r, 1.8 + rnd() * 1.0, ORE, 0.85, blocked);
        }
        // A little farmland near the iron, so a mining town can feed itself.
        this.ironFood = this.ironFood || [];
        for (let k = 0; k < (M.ironFarmPatches || 0); k++) {
          const a = rnd() * Math.PI * 2, r = (M.ironFarmDist || 9) + rnd() * 2;
          const fx = Math.max(4, Math.min(w - 5, iron[0] + Math.cos(a) * r)), fy = Math.max(4, Math.min(h - 5, iron[1] + Math.sin(a) * r));
          this.ironFood.push({ x: fx, y: fy });
          blob(fx, fy, 2.6 + rnd(), FERTILE, 0.95, (x, y) => offRoad(x, y));
        }
      }
      // Patches of trees, kept away from the players' suggested start points.
      for (let f = 0; f < this.cfg.map.forests; f++) {
        blob(Math.floor(rnd() * w), Math.floor(rnd() * h), 2 + rnd() * 2.5, TREE, 0.75,
          (x, y) => starts.some(s => Math.abs(s.x - x) < 6 && Math.abs(s.y - y) < 6));
      }
    }

    // Both players start side by side, one each side of the main road's bridge.
    placeCursorStarts() {
      const y = this.mainRoadY;
      let lo = -1, hi = -1;
      for (let x = 0; x < this.w; x++) if (this.bridge[this.idx(x, y)]) { if (lo < 0) lo = x; hi = x; }
      if (lo < 0) { lo = Math.floor(this.w / 2); hi = lo; }
      const gap = this.cfg.startGap || 5;
      this.cursorStarts = [{ x: lo - gap, y }, { x: hi + gap, y }];
    }

    // The main road runs across the whole map. Settlers arrive along it.
    layMainRoad() {
      const y = this.mainRoadY;
      for (let x = 0; x < this.w; x++) {
        const i = this.idx(x, y);
        if (this.terrain[i] === WATER) this.bridge[i] = 1;
        this.terrain[i] = GRASS;
        const b = this.addBuilding('road', PUBLIC, x, y);
        b.main = true;
      }
    }

    // ------------------------------------------------ building
    canPlace(player, type, x, y) {
      const d = this.def(type);
      if (!d) return { ok: false, reason: 'Unknown building' };
      if (this.cfg.noBuild && this.cfg.noBuild.includes(type)) return { ok: false, reason: 'Not on the tutorial map' };
      // A road built onto your wall turns that wall into a gatehouse (only the road is paid).
      if (type === 'road' && this.inside(x, y)) {
        const wl = this.buildingAt(x, y);
        if (wl && wl.type === 'wall') {
          if (!this.ally(wl.owner, player)) return { ok: false, reason: 'Not your wall' };
          if (this.players[player].money < d.cost) return { ok: false, reason: 'Need ' + d.cost + ' denarii' };
          return { ok: true, wallToGate: wl };
        }
      }
      // A wall on a road becomes a free gatehouse (your people pass, raiders don't).
      if (type === 'wall' && this.isRoad(x, y)) {
        const r = this.buildingAt(x, y);
        if (this.isGate(r)) return { ok: false, reason: 'Already a gatehouse' };
        if (this.bridge[this.idx(x, y)]) return { ok: false, reason: 'No gatehouse on a bridge' };
        if (r.owner !== player && r.owner !== PUBLIC) return { ok: false, reason: 'Not your road' };
        return { ok: true, gate: true };
      }
      for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) {
        const tx = x + i, ty = y + j;
        if (!this.inside(tx, ty)) return { ok: false, reason: 'Off the map' };
        const t = this.terrainAt(tx, ty);
        if (t === WATER && !d.needsShore && !d.needsHarbour) return { ok: false, reason: 'Water' };
        const hb = this.harbour;
        if (hb && type !== 'port' && tx >= hb.x && ty >= hb.y && tx < hb.x + hb.w && ty < hb.y + hb.h) return { ok: false, reason: 'Harbour site: kept for the port' };
        if (t === TREE) return { ok: false, reason: 'Trees' };
        if (t === ROCK) return { ok: false, reason: 'Rocks' };
        const b = this.buildingAt(tx, ty);
        if (b) return { ok: false, reason: b.type === 'rubble' ? 'Rubble - clear it first' : 'Occupied' };
      }
      if (d.needsHarbour) {
        if (!this.harbour || x !== this.harbour.x || y !== this.harbour.y) return { ok: false, reason: 'The port goes on the gold PORT SITE' };
        if ([...this.buildings.values()].some(b => b.type === 'port')) return { ok: false, reason: 'Only one port on the map' };
      }
      if (d.needsShore) {
        let wet = 0;
        for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) if (this.terrainAt(x + i, y + j) === WATER) wet++;
        if (!wet || wet > d.w * d.h - 2) return { ok: false, reason: 'Wharfs sit on the shore: part water, part land' };
      }
      if (d.needsRock && !this.sideTiles({ x, y, w: d.w, h: d.h }).some(([tx, ty]) => this.terrainAt(tx, ty) === ROCK)) {
        return { ok: false, reason: 'Quarries must touch grey rocks' };
      }
      // Farms: at least one square must be on fertile land (Warren 2026-12-14).
      if (d.needsFertile && !this.footprintHas(x, y, d.w, d.h, FERTILE)) return { ok: false, reason: 'Farms need at least one square on fertile land' };
      if (d.needsOre && !this.footprintHas(x, y, d.w, d.h, ORE)) {
        return { ok: false, reason: 'Mines must stand on iron ore' };
      }
      if (d.warehouseRange && type === 'tradepost' && !this.nearWarehouse({ x, y, w: d.w, h: d.h, owner: player }, d.warehouseRange)) {
        return { ok: false, reason: 'Must be within ' + d.warehouseRange + ' road tiles of your warehouse' };
      }
      if (type === 'senate' && this.senateOf(player)) return { ok: false, reason: 'Only one Senate each' };
      if (type === 'tradepost' && [...this.buildings.values()].some(b => b.type === 'tradepost' && b.owner === player)) {
        return { ok: false, reason: 'Only one trading post each' };
      }
      // The Senate goes where your people live: at least popShare of them inside its aura.
      if (type === 'senate' && d.popShare && this.players[player].pop > 0) {
        const share = this.auraPopShare(player, { x, y, w: d.w, h: d.h });
        if (share < d.popShare) return { ok: false, reason: 'Only ' + Math.round(share * 100) + '% of your people live in its area (need ' + Math.round(d.popShare * 100) + '%)' };
      }
      if (this.players[player].money < d.cost) return { ok: false, reason: 'Need ' + d.cost + ' denarii' };
      if (d.stone && this.goodsFor(player, 'stone') < d.stone) return { ok: false, reason: 'Need ' + d.stone + ' stone (in your warehouses)' };
      return { ok: true };
    }

    footprintHas(x, y, w, h, kind) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.terrainAt(x + i, y + j) === kind) return true;
      return false;
    }

    // Linked cities: once both Senates' auras touch, the two cities share prefects,
    // water, markets and warehouse goods (money and armies stay apart).
    ally(a, b) { return a === b || (this.linked && a >= 0 && b >= 0); }

    // Stone, iron etc. a player can spend: their own, plus the partner's when linked.
    goodsFor(player, good) {
      return this.players.reduce((t, p) => t + (this.ally(player, p.index) ? p[good] : 0), 0);
    }

    senateOf(player) {
      for (const b of this.buildings.values()) if (b.type === 'senate' && b.owner === player) return b;
      return null;
    }

    // Take goods out of a player's warehouses, fullest first.
    spendGoods(player, good, n) {
      const stores = [...this.buildings.values()].filter(b => b.type === 'warehouse' && this.ally(b.owner, player))
        .sort((a, c) => (c.owner === player) - (a.owner === player) || c.goods[good] - a.goods[good]);   // own first
      for (const s of stores) {
        const take = Math.min(n, s.goods[good]);
        s.goods[good] -= take; n -= take;
        if (n <= 0) break;
      }
      this.updateTotals();
    }

    // Share of a player's people living inside the aura a Senate would have at this spot.
    auraPopShare(player, r) {
      let inside = 0, all = 0;
      for (const b of this.buildings.values()) {
        if (b.type !== 'house' || b.owner !== player) continue;
        all += b.pop;
        if (this.inAuraOf(r, b)) inside += b.pop;
      }
      return all > 0 ? inside / all : 0;
    }

    // Is a rectangle inside a Senate's aura? (its middle within auraRadius of the Senate's middle)
    inAuraOf(s, r) {
      const R = this.auraRadius(s);
      return Math.hypot(r.x + r.w / 2 - (s.x + s.w / 2), r.y + r.h / 2 - (s.y + s.h / 2)) <= R;
    }

    // A Senate inside a closed wall ring reaches twice as far.
    auraRadius(s) {
      const d = this.def('senate');
      return d.auraRadius * (s && s.type === 'senate' && s.walled ? (d.walledAuraFactor || 1) : 1);
    }

    // Mark every building that sits inside its owner's working Senate aura.
    refreshAura() {
      const senates = new Map();
      let paved = 0;
      for (const b of this.buildings.values()) if (b.type === 'senate' && !b.burning) senates.set(b.owner, b);   // the Senate needs no road
      // Linked when the two working Senates' auras touch.
      const sa = senates.get(0), sb = senates.get(1);
      const wasLinked = this.linked;
      this.linked = !!(sa && sb && Math.hypot(sa.x + sa.w / 2 - sb.x - sb.w / 2, sa.y + sa.h / 2 - sb.y - sb.h / 2) <= this.auraRadius(sa) + this.auraRadius(sb));
      if (this.linked !== !!wasLinked && wasLinked !== undefined) {
        this.events.push({ kind: this.linked ? 'linked' : 'unlinked', player: -1, x: 0, y: 0,
          text: this.linked ? 'The two cities are LINKED: shared prefects, water, markets and goods' : 'The cities are no longer linked' });
      }
      // Linked cities: either Senate's aura counts for every building.
      const auraFor = b => this.linked ? [sa, sb].filter(s => s && s !== b) : [senates.get(b.owner)].filter(s => s && s !== b);
      for (const b of this.buildings.values()) {
        const inside = auraFor(b).some(s => this.inAuraOf(s, b));
        b.aura = inside && b.type !== 'road';
        // Roads inside the aura are paved like the main road (looks only).
        if (b.type === 'road' && !b.main) { b.paved = inside; if (b.paved) paved++; }
      }
      this.pavedCount = paved;
    }

    // Is one of this owner's warehouses within road distance (default: the trading post's)?
    nearWarehouse(r, range) {
      return this.marketsInRange(r, r.owner, range || this.def('tradepost').warehouseRange, 0, 'warehouse').markets.size > 0;
    }

    // Is one of this owner's markets right beside the rectangle?
    nextToMarket(r) {
      return this.sideTiles(r).some(([x, y]) => {
        const b = this.buildingAt(x, y);
        return b && b.type === 'market' && b.owner === r.owner;
      });
    }

    addBuilding(type, owner, x, y, w, h) {
      const d = this.def(type) || { w: w || 1, h: h || 1 };
      const b = {
        id: this.nextId++, type, owner, x, y, w: w || d.w, h: h || d.h,
        level: 0, pop: 0, incoming: 0, water: false, fed: false, food: 0,
        road: false, workers: 0, staff: 0, risk: 0, burning: 0,
        stock: 0, inTransit: 0, noMarket: false, walkerId: 0, cooldown: 0,
      };
      if (type === 'warehouse' || type === 'tradepost') { b.goods = {}; for (const g of GOODS) b.goods[g] = 0; }
      if (type === 'market') { b.fish = 0; b.fishTransit = 0; }
      if (type === 'house') { b.fishFood = 0; b.dry = 0; b.lacking = 0; }
      if (type === 'fort_jav' || type === 'fort_cav' || type === 'fort_sco') { b.soldiers = 0; b.coming = 0; b.legion = null; }
      if (type === 'smithery') { b.iron = 0; b.work = 0; b.made = { tools: 0, weapons: 0 }; }
      if (type === 'farm') b.tools = 0;
      if (type === 'wharf') b.boatPath = this.boatPath(b);
      this.buildings.set(b.id, b);
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) this.grid[this.idx(x + i, y + j)] = b.id;
      return b;
    }

    removeBuilding(b) {
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) this.grid[this.idx(b.x + i, b.y + j)] = -1;
      this.buildings.delete(b.id);
    }

    place(player, type, x, y) {
      const check = this.canPlace(player, type, x, y);
      if (!check.ok) {
        // Short of stone only: order the rest from the port.
        const d = this.def(type);
        if (d && d.stone && /stone/.test(check.reason || '')) {
          const n = this.orderFromPort(player, 'stone', d.stone - this.goodsFor(player, 'stone'));
          if (n > 0) return { ok: false, reason: 'Ordered ' + n + ' stone at the port - place again when it arrives', ordered: n };
          if (n < 0) return { ok: false, reason: 'Stone is on its way from the port (' + (-n) + ')' };
        }
        return check;
      }
      if (check.wallToGate) {
        const wl = check.wallToGate;
        this.removeBuilding(wl);
        const r = this.addBuilding('road', player, x, y);
        r.gate = wl.owner;
        this.players[player].money -= this.def('road').cost;
        if (this.players[player].stats) this.players[player].stats.roads++;
        this.refreshAccess();
        return { ok: true, building: r, gate: true };
      }
      if (check.gate) {
        const r = this.buildingAt(x, y);
        r.gate = player;
        this.refreshAccess();
        return { ok: true, building: r, gate: true };
      }
      const b = this.addBuilding(type, player, x, y);
      b.risk = this.rnd() * 20; // so fires don't all start at once
      const st = this.players[player].stats;
      if (st) { if (type === 'road') st.roads++; else st.built++; }
      this.players[player].money -= this.def(type).cost;
      if (this.def(type).stone) this.spendGoods(player, 'stone', this.def(type).stone);
      this.refreshAccess();
      return { ok: true, building: b };
    }

    demolish(player, x, y) {
      const b = this.buildingAt(x, y);
      if (!b && this.inside(x, y) && this.terrainAt(x, y) === TREE) return this.clearTree(player, x, y);
      if (!b && this.inside(x, y) && this.terrainAt(x, y) === ROCK) return { ok: false, reason: 'Rocks cannot be cleared' };
      if (!b) return { ok: false, reason: 'Nothing here' };
      // Clearing a gatehouse leaves the road.
      if (this.isGate && this.isGate(b) && (b.gate === player || this.ally(b.gate, player))) {
        b.gate = null; this.refreshAccess();
        return { ok: true, building: b, gate: true };
      }
      if (b.owner === PUBLIC) return { ok: false, reason: 'The main road stays' };
      if (b.owner !== player) {
        // Linked cities may clear each other's buildings inside the Senate auras.
        const inAura = this.linked && [0, 1].some(k => { const s = this.senateOf(k); return s && s !== b && this.inAuraOf(s, b); });
        if (!inAura || b.type === 'senate') return { ok: false, reason: this.linked ? 'Not your building (only inside the auras)' : 'Not your building' };
      }
      this.removeBuilding(b);
      if (b.pop > 0) this.events.push({ kind: 'leave', player, x: b.x, y: b.y, count: b.pop });
      this.refreshAccess();
      this.updateTotals();
      return { ok: true, building: b };
    }

    // Chop down the trees on one tile (costs a little money). The ground left behind is grass.
    clearTree(player, x, y) {
      const cost = this.cfg.treeClearCost;
      if (this.players[player].money < cost) return { ok: false, reason: 'Need ' + cost + ' denarii' };
      this.players[player].money -= cost;
      this.terrain[this.idx(x, y)] = GRASS;
      return { ok: true, tree: true, x, y };
    }

    // ------------------------------------------------ roads
    // Tiles touching a building's sides (not corners).
    sideTiles(b) {
      const out = [];
      for (let i = 0; i < b.w; i++) { out.push([b.x + i, b.y - 1], [b.x + i, b.y + b.h]); }
      for (let j = 0; j < b.h; j++) { out.push([b.x - 1, b.y + j], [b.x + b.w, b.y + j]); }
      return out.filter(([x, y]) => this.inside(x, y));
    }

    // Connected road tiles a building can use: where its walkers start and end.
    // Houses can use a road up to houseRoadReach tiles away (like Caesar 3);
    // other buildings need the road right beside them.
    accessTiles(b) {
      if (b.type !== 'house') return this.sideTiles(b).filter(([x, y]) => this.isRoad(x, y) && this.connected[this.idx(x, y)]);
      const r = this.cfg.houseRoadReach, out = [];
      for (let y = b.y - r; y < b.y + b.h + r; y++) for (let x = b.x - r; x < b.x + b.w + r; x++) {
        if (this.inside(x, y) && this.isRoad(x, y) && this.connected[this.idx(x, y)]) out.push([x, y]);
      }
      return out;
    }

    // Which roads join up with the main road, and which buildings touch them.
    refreshAccess() {
      this.connected.fill(0);
      const queue = [];
      for (let x = 0; x < this.w; x++) { const i = this.idx(x, this.mainRoadY); this.connected[i] = 1; queue.push(i); }
      while (queue.length) {
        const i = queue.pop();
        const x = i % this.w, y = (i / this.w) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (!this.inside(nx, ny)) continue;
          const ni = this.idx(nx, ny);
          if (!this.connected[ni] && this.isRoad(nx, ny)) { this.connected[ni] = 1; queue.push(ni); }
        }
      }
      for (const b of this.buildings.values()) {
        if (b.type === 'road') { b.road = !!this.connected[this.idx(b.x, b.y)]; continue; }
        b.road = this.accessTiles(b).length > 0;
      }
      this.roadVersion = (this.roadVersion || 0) + 1;
      if (this.refreshWalls) this.refreshWalls();
      this.refreshAura();
      this.refreshWater();
    }

    // A well near a river or lake is a fountain (reaches further). Inside its
    // owner's Senate aura it becomes a luxury fountain (reaches further still).
    wellKind(r, owner) {
      const d = this.def('well');
      const ss = this.linked ? [this.senateOf(0), this.senateOf(1)] : [this.senateOf(owner)];
      if (ss.some(s => s && s.road && !s.burning && this.inAuraOf(s, r))) return { kind: 'luxury', radius: d.luxuryRadius };
      const n = d.waterNear;
      for (let y = r.y - n; y < r.y + r.h + n; y++) for (let x = r.x - n; x < r.x + r.w + n; x++) {
        if (this.inside(x, y) && this.terrainAt(x, y) === WATER && !this.bridge[this.idx(x, y)]) return { kind: 'fountain', radius: d.fountainRadius };
      }
      return { kind: 'well', radius: d.radius };
    }

    // Wells water both cities' houses from the start (cfg.wellsShared); otherwise only linked cities share.
    wellFor(wl, player) { return this.cfg.wellsShared || this.ally(wl.owner, player); }

    refreshWater() {
      const wells = [...this.buildings.values()].filter(b => b.type === 'well');
      for (const wl of wells) { const k = this.wellKind(wl, wl.owner); wl.kind = k.kind; wl.radius = k.radius; }
      for (const b of this.buildings.values()) {
        if (b.type === 'house') b.water = wells.some(wl => this.wellFor(wl, b.owner) && rectGap(wl, b) <= wl.radius);
      }
    }

    // Water tiles a wharf's fishing boat sails along: out from the wharf to open water and back.
    // Fish shoals: open-water tiles (not next to land) where the fish are.
    placeShoals() {
      this.shoals = new Set();
      const n = this.cfg.map.fishShoals || 0;
      const open = [];
      for (let y = 1; y < this.h - 1; y++) for (let x = 1; x < this.w - 1; x++) {
        if (Math.abs(y - this.mainRoadY) < 3) continue;
        const wet = (xx, yy) => this.terrainAt(xx, yy) === WATER;
        if (wet(x, y) && DIRS.every(([dx, dy]) => wet(x + dx, y + dy))) open.push(this.idx(x, y));
      }
      let rnd = this.cfg.map.seed * 9301 + 49297;
      const next = () => { rnd = (rnd * 9301 + 49297) % 233280; return rnd / 233280; };
      for (let k = 0; k < n && open.length; k++) {
        const i = open.splice(Math.floor(next() * open.length), 1)[0];
        // keep shoals apart
        if ([...this.shoals].some(j => Math.abs(j % this.w - i % this.w) + Math.abs(((j / this.w) | 0) - ((i / this.w) | 0)) < 8)) { k--; continue; }
        this.shoals.add(i);
      }
    }

    // The one harbour site: a 3x3 spot with land at the back (y) and deep water at the
    // front (y+2), on the river or a lake, away from the main road, nearest the map's middle.
    // The river has no natural cove, so dig one: a small bay off the river's west bank,
    // south of the main road, with dry land behind it for the port.
    carveHarbourBay() {
      const y0 = Math.min(this.h - 8, this.mainRoadY + 16);
      let rx = -1;
      for (let x = Math.floor(this.w * 0.3); x < this.w; x++) if (this.terrainAt(x, y0 + 2) === WATER) { rx = x; break; }
      if (rx < 6) return;
      const x0 = rx - 4;
      for (let x = x0 - 1; x <= x0 + 3; x++) for (let y = y0 - 1; y <= y0 + 1; y++) {
        if (this.inside(x, y) && this.terrainAt(x, y) !== WATER) this.terrain[this.idx(x, y)] = GRASS;
      }
      for (let x = x0; x < rx; x++) for (const y of [y0 + 2, y0 + 3]) this.terrain[this.idx(x, y)] = WATER;
    }

    placeHarbour() {
      this.carveHarbourBay();
      const W = (x, y) => this.inside(x, y) && this.terrainAt(x, y) === WATER;
      const ok = (x, y) => this.inside(x, y) && [GRASS, FERTILE].includes(this.terrainAt(x, y));
      // Water that ships can reach from the edge of the map.
      const sea = new Uint8Array(this.w * this.h), queue = [];
      for (let x = 0; x < this.w; x++) for (const y of [0, this.h - 1]) if (W(x, y)) { sea[this.idx(x, y)] = 1; queue.push(this.idx(x, y)); }
      for (let y = 0; y < this.h; y++) for (const x of [0, this.w - 1]) if (W(x, y) && !sea[this.idx(x, y)]) { sea[this.idx(x, y)] = 1; queue.push(this.idx(x, y)); }
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q], x = i % this.w, y = (i / this.w) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (!this.inside(nx, ny)) continue;
          const ni = this.idx(nx, ny);
          if (sea[ni] || !(this.terrain[ni] === WATER || this.bridge[ni])) continue;
          sea[ni] = 1; queue.push(ni);
        }
      }
      let best = null;
      for (let y = 2; y < this.h - 5; y++) for (let x = 2; x < this.w - 5; x++) {
        if (Math.abs(y - this.mainRoadY) < 8) continue;
        if (![0, 1, 2].every(i => ok(x + i, y))) continue;                  // land row
        if (![0, 1, 2].every(i => W(x + i, y + 2) && W(x + i, y + 3))) continue;   // deep water in front
        let wet = 0;
        for (let i = 0; i < 3; i++) if (W(x + i, y + 1)) wet++; else if (!ok(x + i, y + 1)) wet = 9;
        if (wet > 3) continue;
        const score = Math.abs(x + 1.5 - this.w / 2) + Math.abs(y - this.mainRoadY - 16) * 0.5 + (sea[this.idx(x + 1, y + 3)] ? 0 : 1000);
        if (!best || score < best.score) best = { x, y, score };
      }
      this.harbour = best ? { x: best.x, y: best.y, w: 3, h: 3 } : null;
      if (this.harbour) this.harbourShipPath = this.waterPathToEdge(this.harbour);
    }

    // A ship's way in: from a water tile at the map edge to the harbour's water (by BFS).
    waterPathToEdge(r) {
      const wet = i => this.terrain[i] === WATER || this.bridge[i];
      const start = [];
      for (let j = 0; j < r.h + 1; j++) for (let i = 0; i < r.w; i++) {
        if (this.inside(r.x + i, r.y + j) && this.terrain[this.idx(r.x + i, r.y + j)] === WATER) start.push(this.idx(r.x + i, r.y + j));
      }
      const prev = new Map(start.map(i => [i, -1]));
      const queue = start.slice();
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q], x = i % this.w, y = (i / this.w) | 0;
        if (x === 0 || y === 0 || x === this.w - 1 || y === this.h - 1) {
          const path = [];
          for (let c = i; c !== -1; c = prev.get(c)) path.push([c % this.w, (c / this.w) | 0]);
          return path;   // from the edge to the harbour
        }
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (!this.inside(nx, ny)) continue;
          const ni = this.idx(nx, ny);
          if (!wet(ni) || prev.has(ni)) continue;
          prev.set(ni, i); queue.push(ni);
        }
      }
      return null;
    }

    // A fishing boat's trip: from the wharf's water to the nearest fish shoal
    // (boats pass under the stone bridge). Sets b.shoalDist (Infinity = none).
    boatPath(b) {
      const wet = i => this.terrain[i] === WATER || this.bridge[i];
      const start = [];
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
        if (this.inside(b.x + i, b.y + j) && wet(this.idx(b.x + i, b.y + j))) start.push(this.idx(b.x + i, b.y + j));
      }
      const prev = new Map(start.map(i => [i, -1]));
      const queue = start.slice();
      let found = -1, far = start[0];
      const depth = new Map(start.map(i => [i, 0]));
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q], dd = depth.get(i);
        if (this.shoals && this.shoals.has(i)) { found = i; break; }
        if (dd <= 8 && dd > depth.get(far)) far = i;
        if (dd >= 80) continue;
        const x = i % this.w, y = (i / this.w) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (!this.inside(nx, ny)) continue;
          const ni = this.idx(nx, ny);
          if (!wet(ni) || prev.has(ni)) continue;
          prev.set(ni, i); depth.set(ni, dd + 1); queue.push(ni);
        }
      }
      b.shoalDist = found >= 0 ? depth.get(found) : Infinity;
      const end = found >= 0 ? found : far;
      const path = [];
      for (let c = end; c !== undefined && c !== -1; c = prev.get(c)) path.push([c % this.w, (c / this.w) | 0]);
      return path.reverse();
    }

    // How much of a full catch a wharf gets: all of it with a shoal close by,
    // less the further its boat has to sail, nothing with no shoal in reach.
    fishFactor(b) {
      const near = this.def('wharf').shoalNear || 8;
      if (!isFinite(b.shoalDist)) return 0;
      return Math.max(0.25, Math.min(1, near / Math.max(1, b.shoalDist)));
    }

    // Walking distance along roads from start tiles, up to maxDist.
    // Returns a Map of tile index -> distance.
    roadDistances(starts, maxDist) {
      const dist = new Map();
      const queue = [];
      for (const [x, y] of starts) {
        const i = this.idx(x, y);
        if (!dist.has(i)) { dist.set(i, 0); queue.push(i); }
      }
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q], d = dist.get(i);
        if (d >= maxDist) continue;
        const x = i % this.w, y = (i / this.w) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = x + dx, ny = y + dy;
          if (!this.inside(nx, ny) || !this.isRoad(nx, ny)) continue;
          const ni = this.idx(nx, ny);
          if (!dist.has(ni)) { dist.set(ni, d + 1); queue.push(ni); }
        }
      }
      return dist;
    }

    // Shortest road path from (x, y) to any of the goal tiles. Returns [[x,y],...] or null.
    // Open ground a horse cart can cross: not water (bridges are fine), forest or rock,
    // and no building except roads. (Settlers and families moving house travel this way.)
    passable(x, y) {
      if (!this.inside(x, y)) return false;
      const i = this.idx(x, y), t = this.terrain[i];
      if ((t === WATER && !this.bridge[i]) || t === TREE || t === ROCK) return false;
      const b = this.buildingAt(x, y);
      return !b || b.type === 'road';
    }

    // Shortest way over open ground to any tile of a building (its own tiles are allowed).
    // A house walled in by other buildings (its road up to houseRoadReach tiles away)
    // is reached by driving to that road instead: the family walks the last bit.
    landPath(x, y, b) {
      const goal = new Set();
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) goal.add(this.idx(b.x + i, b.y + j));
      const path = this.landPathTo(x, y, goal);
      if (path || b.type !== 'house') return path;
      const reach = this.cfg.houseRoadReach || 0, near = new Set();
      for (let j = -reach; j < b.h + reach; j++) for (let i = -reach; i < b.w + reach; i++) {
        if (this.inside(b.x + i, b.y + j) && this.isRoad(b.x + i, b.y + j)) near.add(this.idx(b.x + i, b.y + j));
      }
      return near.size ? this.landPathTo(x, y, near) : null;
    }

    landPathTo(x, y, goal) {
      const start = this.idx(x, y);
      const prev = new Map([[start, -1]]);
      const queue = [start];
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q];
        if (goal.has(i)) {
          const path = [];
          for (let c = i; c !== start; c = prev.get(c)) path.push([c % this.w, (c / this.w) | 0]);
          return path.reverse();
        }
        const cx = i % this.w, cy = (i / this.w) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = cx + dx, ny = cy + dy;
          if (!this.inside(nx, ny)) continue;
          const ni = this.idx(nx, ny);
          if (prev.has(ni) || !(goal.has(ni) || this.passable(nx, ny))) continue;
          prev.set(ni, i); queue.push(ni);
        }
      }
      return null;
    }

    roadPath(x, y, goals) {
      const goalSet = new Set(goals.map(([gx, gy]) => this.idx(gx, gy)));
      const start = this.idx(x, y);
      const prev = new Map([[start, -1]]);
      const queue = [start];
      for (let q = 0; q < queue.length; q++) {
        const i = queue[q];
        if (goalSet.has(i)) {
          const path = [];
          for (let c = i; c !== start; c = prev.get(c)) path.push([c % this.w, (c / this.w) | 0]);
          return path.reverse();
        }
        const cx = i % this.w, cy = (i / this.w) | 0;
        for (const [dx, dy] of DIRS) {
          const nx = cx + dx, ny = cy + dy;
          if (!this.inside(nx, ny) || !this.isRoad(nx, ny)) continue;
          const ni = this.idx(nx, ny);
          if (!prev.has(ni)) { prev.set(ni, i); queue.push(ni); }
        }
      }
      return null;
    }

    // Buildings within service range of a set of road tiles.
    buildingsNearRoads(tiles, owner, filter) {
      const range = this.cfg.walkerServiceRange;
      const out = new Set();
      for (const i of tiles) {
        const x = i % this.w, y = (i / this.w) | 0;
        for (let dy = -range; dy <= range; dy++) for (let dx = -range; dx <= range; dx++) {
          const b = this.buildingAt(x + dx, y + dy);
          if (b && b.owner === owner && b.type !== 'road' && (!filter || filter(b))) out.add(b.id);
        }
      }
      return out;
    }

    // Markets this rectangle can send carts to (road distance <= range).
    // Returns a Map of market id -> road distance.
    marketsInRange(r, owner, range, exceptId, type = 'market') {
      const starts = this.sideTiles(r).filter(([x, y]) => this.isRoad(x, y) && this.connected[this.idx(x, y)]);
      const roads = this.roadDistances(starts, range);
      const out = new Map();
      for (const m of this.buildings.values()) {
        if (m.type !== type || !this.ally(m.owner, owner) || m.id === exceptId || !m.road) continue;
        let best = Infinity;
        for (const [x, y] of this.accessTiles(m)) { const d = roads.get(this.idx(x, y)); if (d !== undefined && d < best) best = d; }
        if (best <= range) out.set(m.id, best);
      }
      return { roads, markets: out };
    }

    // Road tiles within cart range of this player's markets: where a new
    // farm or market could be built and still be linked (for drawing).
    supplyArea(owner) {
      const range = this.def('market').linkRange;
      const starts = [];
      for (const m of this.buildings.values()) if (m.type === 'market' && m.owner === owner && m.road) starts.push(...this.accessTiles(m));
      return this.roadDistances(starts, range);
    }

    // All market-to-market and farm-to-market links for one player (for drawing).
    supplyLinks(owner) {
      const links = [];
      const seen = new Set();
      for (const b of this.buildings.values()) {
        const bd = this.def(b.type);
        if (b.owner !== owner || !b.road || (b.type !== 'market' && !(bd && bd.food))) continue;
        const range = bd.food ? bd.cartRange : this.def('market').linkRange;
        for (const id of this.marketsInRange(b, owner, range, b.id).markets.keys()) {
          const key = bd.food ? 'f' + b.id + '-' + id : Math.min(b.id, id) + '-' + Math.max(b.id, id);
          if (seen.has(key)) continue;
          seen.add(key);
          links.push({ from: b.id, to: id, kind: bd.food ? 'farm' : 'market', food: bd.food });
        }
      }
      return links;
    }

    // Quarry/mine -> warehouse links for one player (for drawing).
    goodsLinks(owner) {
      const links = [];
      for (const b of this.buildings.values()) {
        const d = this.def(b.type);
        if (b.owner !== owner || !b.road || !d || !(d.makes || d.crafts)) continue;
        for (const id of this.marketsInRange(b, owner, d.cartRange, b.id, 'warehouse').markets.keys()) {
          links.push({ from: b.id, to: id, kind: d.makes || 'tools' });
        }
      }
      return links;
    }

    // What a building WOULD reach if placed here (for the placement preview).
    // For walkers this is the most they could ever reach in one trip.
    previewReach(player, type, x, y) {
      const d = this.def(type);
      if (!d) return null;
      const fake = { x, y, w: d.w, h: d.h };
      if (type === 'well') {
        const k = this.wellKind(fake, player);
        const houses = new Set();
        for (const b of this.buildings.values()) {
          if (b.type === 'house' && (b.owner === player || this.cfg.wellsShared) && rectGap(b, fake) <= k.radius) houses.add(b.id);
        }
        return { roads: new Map(), buildings: houses, radius: k.radius, kind: k.kind };
      }
      if (type === 'house') {
        // Where a new home here would get its water (wells/fountains that reach it)
        // and its food (the nearest market by road, families walk up to serveRange).
        const wells = new Set();
        for (const b of this.buildings.values()) {
          if (b.type === 'well' && this.wellFor(b, player) && !b.burning && rectGap(b, fake) <= (b.radius || this.def('well').radius)) wells.add(b.id);
        }
        const r = this.cfg.houseRoadReach, starts = [];
        for (let yy = y - r; yy < y + d.h + r; yy++) for (let xx = x - r; xx < x + d.w + r; xx++) {
          if (this.inside(xx, yy) && this.isRoad(xx, yy) && this.connected[this.idx(xx, yy)]) starts.push([xx, yy]);
        }
        const md = this.def('market'), roads = this.roadDistances(starts, md.serveRange);
        let market = null, marketDist = Infinity;
        for (const m of this.buildings.values()) {
          if (m.type !== 'market' || !this.ally(m.owner, player) || !m.road || m.burning) continue;
          for (const [ax, ay] of this.accessTiles(m)) {
            const dd = roads.get(this.idx(ax, ay));
            if (dd !== undefined && dd < marketDist) { marketDist = dd; market = m; }
          }
        }
        return { roads: new Map(), linkRoads: market ? roads : new Map(), buildings: wells, links: new Set(market ? [market.id] : []),
          water: wells.size > 0, onRoad: starts.length > 0, market: market ? marketDist : null };
      }
      if (type === 'senate') {
        // Everything of yours that would sit inside the aura.
        const buildings = new Set();
        for (const b of this.buildings.values()) {
          if (b.owner === player && b.type !== 'road' && b.type !== 'rubble' && this.inAuraOf(fake, b)) buildings.add(b.id);
        }
        return { roads: new Map(), buildings };
      }
      if (d.makes || d.crafts || type === 'warehouse') {
        const starts = this.sideTiles(fake).filter(([tx, ty]) => this.isRoad(tx, ty) && this.connected[this.idx(tx, ty)]);
        if (d.makes || d.crafts) {
          const r = this.marketsInRange(Object.assign({ owner: player }, fake), player, d.cartRange, 0, 'warehouse');
          return { roads: new Map(), linkRoads: r.roads, buildings: new Set(), links: new Set(r.markets.keys()) };
        }
        // A warehouse links to every quarry and mine whose carts could reach it.
        let far = 0;
        for (const t of Object.values(this.cfg.buildings)) if (t.makes || t.crafts || t.food) far = Math.max(far, t.cartRange);
        const roads = this.roadDistances(starts, far);
        const links = new Set();
        for (const p of this.buildings.values()) {
          const pd = this.def(p.type);
          if (!pd || !(pd.makes || pd.crafts) || p.owner !== player || !p.road) continue;
          if (this.accessTiles(p).some(([tx, ty]) => { const dd = roads.get(this.idx(tx, ty)); return dd !== undefined && dd <= pd.cartRange; })) links.add(p.id);
        }
        return { roads: new Map(), linkRoads: roads, buildings: new Set(), links };
      }
      if (type === 'tradepost') {
        const r = this.marketsInRange(Object.assign({ owner: player }, fake), player, d.warehouseRange, 0, 'warehouse');
        const partners = new Set([...this.buildings.values()].filter(b => b.type === 'tradepost' && b.owner !== player).map(b => b.id));
        return { roads: r.roads, buildings: new Set(r.markets.keys()), links: partners };
      }
      const range = d.walker ? d.walkerRange : d.food ? d.cartRange : type === 'market' ? d.serveRange : 0;
      if (!range) return null;
      const starts = this.sideTiles(fake).filter(([tx, ty]) => this.isRoad(tx, ty) && this.connected[this.idx(tx, ty)]);
      const roads = this.roadDistances(starts, range);
      const fakeOwned = Object.assign({ owner: player }, fake);
      if (d.food) {
        const r = this.marketsInRange(fakeOwned, player, d.cartRange);
        return { roads: new Map(), linkRoads: r.roads, buildings: new Set(), links: new Set(r.markets.keys()) };
      }
      if (type !== 'market') {
        return { roads, buildings: this.buildingsNearRoads(roads.keys(), player, b => b.type !== 'rubble') };
      }
      // Houses that could walk to this market along the roads.
      const buildings = new Set();
      for (const h of this.buildings.values()) {
        if (h.type === 'house' && h.owner === player && this.accessTiles(h).some(([tx, ty]) => roads.has(this.idx(tx, ty)))) buildings.add(h.id);
      }
      // A market also links to other markets and farms within cart range.
      const r = this.marketsInRange(fakeOwned, player, d.linkRange);
      const links = new Set(r.markets.keys());
      for (const f of this.buildings.values()) {
        const fd = this.def(f.type);
        if (!fd || !fd.food || f.owner !== player || !f.road) continue;
        if (this.accessTiles(f).some(([tx, ty]) => { const dd = r.roads.get(this.idx(tx, ty)); return dd !== undefined && dd <= fd.cartRange; })) links.add(f.id);
      }
      return { roads, buildings, linkRoads: r.roads, links };
    }

    // ------------------------------------------------ time
    // Called by game.js with the seconds that passed. Returns true when a month ended.
    advance(seconds) {
      if (this.state !== 'playing') return false;
      let monthEnded = false;
      this.stepClock += seconds;
      while (this.stepClock >= this.cfg.walkerStepSeconds) {
        this.stepClock -= this.cfg.walkerStepSeconds;
        this.stepWalkers();
      }
      this.monthClock += seconds;
      if (this.monthClock >= this.cfg.secondsPerMonth) {
        this.monthClock -= this.cfg.secondsPerMonth;
        this.tickMonth();
        monthEnded = true;
      }
      return monthEnded;
    }

    // ------------------------------------------------ walkers
    spawnWalker(kind, owner, home, x, y, extra) {
      const wk = Object.assign({
        id: this.nextId++, kind, owner, home: home ? home.id : 0, x, y, px: x, py: y,
        visited: new Set([this.idx(x, y)]), dist: 0, returning: false, path: null,
      }, extra || {});
      this.walkers.set(wk.id, wk);
      if (home && kind === 'prefect') home.walkerId = wk.id;
      this.serviceAround(wk);
      return wk;
    }

    stepWalkers() {
      this.stepCount++;
      // Working buildings send out a new roaming walker when theirs is home.
      for (const b of this.buildings.values()) {
        const d = this.def(b.type);
        if (!d || !d.walker || !b.road || b.staff <= 0 || b.burning) continue;
        if (b.walkerId && this.walkers.has(b.walkerId)) continue;
        if (b.cooldown > 0) { b.cooldown--; continue; }
        const tiles = this.accessTiles(b);
        const [sx, sy] = tiles[Math.floor(this.rnd() * tiles.length)];
        this.spawnWalker(d.walker, b.owner, b, sx, sy, { maxDist: d.walkerRange });
      }
      for (const wk of [...this.walkers.values()]) {
        const home = this.buildings.get(wk.home);
        if (wk.kind !== 'migrant' && wk.kind !== 'caravan' && (!home || home.type === 'rubble')) { this.walkers.delete(wk.id); continue; }
        if (wk.kind === 'fighter' && !wk.path) { this.tickFighter(wk, home); continue; }
        const speed = wk.kind === 'migrant' ? this.cfg.migrantSpeed
          : wk.kind === 'caravan' ? (this.cfg.caravanSpeed || 2)
          : wk.kind === 'firefighter' || wk.kind === 'fighter' ? this.cfg.fire.crewSpeed
          : wk.kind === 'cart' ? (typeof wk.fast === 'number' ? wk.fast : wk.fast ? 2 : 1)
          : (this.cfg.peopleSpeed || 1);
        if (speed < 1) {
          // Slow walkers move one tile every few steps; px/py stay at the tile they
          // left so the picture can glide the whole way (wk.glide = steps into the move).
          wk.acc = (wk.acc || 0) + speed;
          if (wk.acc < 1 - 1e-9) { wk.glide = (wk.glide || 0) + 1; continue; }
          wk.acc -= 1; wk.glide = 0; wk.slow = speed;
          wk.px = wk.x; wk.py = wk.y;
          this.moveWalker(wk, home);
          continue;
        }
        wk.slow = 0;
        wk.px = wk.x; wk.py = wk.y;
        for (let m = 0; m < speed && this.walkers.has(wk.id); m++) this.moveWalker(wk, home);
      }
      if (this.stepWar) this.stepWar();
    }

    moveWalker(wk, home) {
      // Walkers with a route (carts, settlers, walkers going home).
      if (wk.path) {
        // Bandits: carts and traders stop in front of a blockade.
        const bl = this.blockade, nx0 = wk.path[0];
        if (bl && nx0 && (wk.kind === 'cart' || wk.kind === 'caravan') && nx0[0] === bl.x && nx0[1] === bl.y) { wk.stuck = true; return; }
        wk.stuck = false;
        const next = wk.path.shift();
        const ok = next && (wk.offroad ? (this.passable(next[0], next[1]) || wk.path.length === 0) : this.isRoad(next[0], next[1]));
        if (ok) {
          wk.x = next[0]; wk.y = next[1]; this.serviceAround(wk);
          if (wk.kind === 'cart' || wk.kind === 'caravan') this.roadUse[this.idx(wk.x, wk.y)] += 1;
        }
        else if (next) { wk.path = null; wk.lost = (wk.lost || 0) + 1; } // road was removed: re-plan
        if (wk.path && wk.path.length === 0) this.arrive(wk, home);
        else if (!wk.path) this.replan(wk, home);
        return;
      }
      // Roaming: pick a road at random, preferring roads not walked yet this trip.
      const options = DIRS.map(([dx, dy]) => [wk.x + dx, wk.y + dy])
        .filter(([x, y]) => this.inside(x, y) && this.isRoad(x, y));
      if (!options.length) { this.arrive(wk, home); return; }
      const fresh = options.filter(([x, y]) => !wk.visited.has(this.idx(x, y)));
      const notBack = options.filter(([x, y]) => x !== wk.lastX || y !== wk.lastY);
      const pool = fresh.length ? fresh : notBack.length ? notBack : options;
      const [nx, ny] = pool[Math.floor(this.rnd() * pool.length)];
      wk.lastX = wk.x; wk.lastY = wk.y;
      wk.x = nx; wk.y = ny;
      wk.visited.add(this.idx(nx, ny));
      wk.dist++;
      this.serviceAround(wk);
      if (wk.dist >= wk.maxDist) {
        wk.returning = true;
        this.replan(wk, home);
      }
    }

    replan(wk, home) {
      let goals = [];
      if (wk.kind === 'firefighter') {
        const t = this.buildings.get(wk.target);
        if (wk.stage === 'well') goals = [wk.wellTile];
        else if (t) goals = this.accessTiles(t);
      } else if (wk.offroad) {
        const t = this.buildings.get(wk.target);
        wk.path = t && (wk.lost || 0) < 5 ? this.landPath(wk.x, wk.y, t) : null;
        if (!wk.path) this.arrive(wk, home, true);
        else if (wk.path.length === 0) this.arrive(wk, home);
        return;
      } else if (wk.kind === 'caravan' && wk.leaving) {
        goals = [[wk.exitX, this.mainRoadY]];
      } else if (wk.kind === 'migrant' || wk.kind === 'cart' || wk.kind === 'caravan' || wk.kind === 'recruit') {
        const t = this.buildings.get(wk.target);
        if (t) goals = this.accessTiles(t);
      } else if (home) goals = this.accessTiles(home);
      wk.path = goals.length && (wk.lost || 0) < 5 ? this.roadPath(wk.x, wk.y, goals) : null;
      if (!wk.path) this.arrive(wk, home, true);
      else if (wk.path.length === 0) this.arrive(wk, home);
    }

    arrive(wk, home, failed) {
      this.walkers.delete(wk.id);
      if (wk.kind === 'migrant') {
        const h = this.buildings.get(wk.target);
        if (h && h.type === 'house') {
          h.incoming = Math.max(0, h.incoming - wk.count);
          if (!failed) {
            const room = this.cfg.houseLevels[h.level].capacity - h.pop;
            const moved = Math.max(0, Math.min(room, wk.count));
            h.pop += moved;
            if (moved > 0) this.events.push({ kind: 'arrive', player: wk.owner, x: h.x, y: h.y, count: moved, moving: !!wk.moving });
            this.updateTotals();
          }
        }
      } else if (wk.kind === 'recruit') {
        if (failed) { const f = this.buildings.get(wk.target); if (f && f.soldiers !== undefined) { f.coming = Math.max(0, f.coming - wk.count); f.soldiers = Math.min(this.cfg.army.legion, f.soldiers + wk.count); } }
        else this.recruitArrives(wk);
      } else if (wk.kind === 'firefighter') {
        const t = this.buildings.get(wk.target);
        if (failed || !t || !t.burning) { if (t && t.crew === wk.id) t.crew = 0; return; }
        if (wk.stage === 'well') {
          // Bucket filled: now run to the fire.
          wk.stage = 'fire'; wk.water = true;
          wk.path = this.roadPath(wk.x, wk.y, this.accessTiles(t));
          if (!wk.path) { t.crew = 0; return; }
          this.walkers.set(wk.id, wk);
          if (wk.path.length === 0) this.arrive(wk, home);
          return;
        }
        if (this.cfg.fire.saves) {
          t.burning = 0; t.risk = 0; t.crew = 0;
          this.events.push({ kind: 'saved', player: t.owner, x: t.x, y: t.y, text: 'A prefect put out the fire!' });
        } else {
          // The building is lost, but the fire is out before it spreads.
          this.burnDown(t, 'A prefect put the fire out - it did not spread');
        }
      } else if (wk.kind === 'caravan') {
        // A trader: sell food at this post, go on to the next one, then leave the map.
        // (Trade money is paid monthly.)
        if (wk.leaving) return;
        const post = this.buildings.get(wk.target);
        if (!failed && post && post.type === 'tradepost') this.traderSells(post);
        const next = [];
        while (wk.stops && wk.stops.length) {
          const nb = this.buildings.get(wk.stops.shift());
          if (nb) next.push([nb.id, this.accessTiles(nb)]);
        }
        next.push([-1, [[wk.exitX, this.mainRoadY]]]);
        for (const [id, goals] of next) {
          const path = this.roadPath(wk.x, wk.y, goals);
          if (!path) continue;
          wk.target = id; wk.path = path; wk.leaving = id === -1;
          wk.stops = next.slice(next.findIndex(n => n[0] === id) + 1).filter(n => n[0] !== -1).map(n => n[0]);
          this.walkers.set(wk.id, wk);
          if (path.length === 0) this.arrive(wk, null);
          return;
        }
      } else if (wk.kind === 'fighter') {
        if (wk.stage === 'go' && !failed && this.blockade) {
          wk.stage = 'fight'; wk.t = 0; wk.path = null;
          this.walkers.set(wk.id, wk);
          return;
        }
        if (wk.stage === 'go' && home) {
          // Too late (the bandits have gone) or no way through: back home.
          const path = this.roadPath(wk.x, wk.y, this.accessTiles(home));
          if (path && path.length) { wk.stage = 'home'; wk.path = path; this.walkers.set(wk.id, wk); return; }
        }
        if (home) { home.walkerId = 0; home.fighting = false; home.cooldown = this.cfg.walkerRestSteps; }
      } else if (wk.kind === 'cart') {
        const m = this.buildings.get(wk.target);
        if (m && m.type === 'port') {
          if (!failed) this.portSells(wk, m);
          else if (home && home.goods) home.goods[wk.good] += wk.load;   // no way to the port: the goods go back
          return;
        }
        const food = wk.good === 'fish' ? 'fish' : 'grain';
        if (m && m.type === 'market') {
          m[TRANSIT[food]] = Math.max(0, m[TRANSIT[food]] - wk.load);
          if (!failed) m[STOCK[food]] += wk.load;
        }
        if (m && m.type === 'warehouse') {
          m.inTransit = Math.max(0, m.inTransit - wk.load);
          if (!failed && wk.good) { m.goods[wk.good] += wk.load; this.updateTotals(); }
        }
      } else if (home) {
        home.walkerId = 0;
        home.cooldown = this.cfg.walkerRestSteps;
      }
    }

    // Prefects serve buildings near the road they walk.
    serviceAround(wk) {
      if (wk.kind !== 'prefect') return;
      const range = this.cfg.walkerServiceRange;
      const seen = new Set();
      for (let dy = -range; dy <= range; dy++) for (let dx = -range; dx <= range; dx++) {
        const b = this.buildingAt(wk.x + dx, wk.y + dy);
        if (!b || seen.has(b.id) || !this.ally(b.owner, wk.owner)) continue;
        seen.add(b.id);
        if (!b.burning) b.risk *= this.cfg.fire.prefectCut;   // putting out a fire needs water from a well (see sendFireCrew)
      }
    }

    // ------------------------------------------------ fire
    burnDown(b, why) {
      const st = this.players[b.owner] && this.players[b.owner].stats;
      if (st) st.burnt++;
      if (b.pop > 0) this.events.push({ kind: 'leave', player: b.owner, x: b.x, y: b.y, count: b.pop });
      this.events.push({ kind: 'fire', player: b.owner, x: b.x, y: b.y, text: why || 'A fire destroyed a building' });
      const { owner, x, y, w, h } = b;
      this.removeBuilding(b);
      this.addBuilding('rubble', owner, x, y, w, h);
      this.refreshAccess();
      this.updateTotals();
    }

    // A fire calls the best prefecture: a prefect runs to a well, fills a bucket,
    // then runs to the fire and puts it out. No well or prefecture in reach = it burns.
    sendFireCrew(b) {
      if (b.crew && this.walkers.has(b.crew)) return true;
      const cfg = this.cfg, R = cfg.fire.crewRange, reach = cfg.walkerServiceRange;
      const fireGoals = this.accessTiles(b);
      if (!fireGoals.length) return false;
      const toFire = this.roadDistances(fireGoals, R);
      // Road tiles a prefect can fill a bucket from: within reach of one of the owner's wells.
      const wellTiles = new Set();
      for (const w of this.buildings.values()) {
        if (w.type !== 'well' || !this.wellFor(w, b.owner)) continue;
        for (let y = w.y - reach; y <= w.y + reach; y++) for (let x = w.x - reach; x <= w.x + reach; x++) {
          const i = this.inside(x, y) ? this.idx(x, y) : -1;
          if (i >= 0 && toFire.has(i)) wellTiles.add(i);
        }
      }
      if (!wellTiles.size) return false;
      let best = null;
      for (const p of this.buildings.values()) {
        if (p.type !== 'prefecture' || !this.ally(p.owner, b.owner) || !p.road || p.burning || p.staff <= 0 || p.fighting) continue;
        const fromP = this.roadDistances(this.accessTiles(p), R);
        for (const i of wellTiles) {
          const d1 = fromP.get(i);
          if (d1 === undefined) continue;
          const total = d1 + toFire.get(i);
          if (!best || total < best.total) best = { p, i, total };
        }
      }
      if (!best) return false;
      const tx = best.i % this.w, ty = (best.i / this.w) | 0;
      const back = this.roadPath(tx, ty, this.accessTiles(best.p));   // well tile -> prefecture
      if (!back) return false;
      const start = back.length ? back[back.length - 1] : [tx, ty];
      const path = back.slice(0, -1).reverse().concat([[tx, ty]]);
      if (!back.length) path.length = 0;
      const wk = this.spawnWalker('firefighter', b.owner, best.p, start[0], start[1],
        { path, target: b.id, stage: 'well', wellTile: [tx, ty], water: false });
      b.crew = wk.id;
      if (path.length === 0) this.arrive(wk, best.p);
      return true;
    }

    tickFire() {
      const cfg = this.cfg;
      // Heat wave: once a city reaches earlyPop people its half fire risk ends (told once).
      for (const p of this.players) {
        if (cfg.fire.earlyPop && !p.heatWave && p.pop >= cfg.fire.earlyPop) {
          p.heatWave = true;
          const at = [...this.buildings.values()].find(b => b.type === 'house' && b.owner === p.index) || { x: 0, y: this.mainRoadY };
          this.events.push({ kind: 'heatwave', player: p.index, x: at.x, y: at.y,
            text: 'HEAT WAVE in ' + this.cfg.players[p.index].name + '\'s city! Fire risk doubles - keep prefects walking' });
        }
      }
      for (const b of [...this.buildings.values()]) {
        if (!this.buildings.has(b.id)) continue;
        const d = this.def(b.type);
        if (b.burning) {
          this.sendFireCrew(b);
          b.burning--;
          // Fire makes the neighbours more likely to catch (not the tutorial's lesson fire).
          if (!b.lesson) for (const n of this.neighbours(b)) if (n.type !== 'road' && n.type !== 'rubble') n.risk += cfg.fire.spreadRisk;
          if (b.burning <= 0) this.burnDown(b);
          continue;
        }
        if (!d || !d.fireRate) continue;
        const levelBoost = b.type === 'house' ? cfg.houseLevels[b.level].fireRateFactor : 1;
        // Young cities (under earlyPop people) catch fire at half the rate.
        const owner = this.players[b.owner];
        const early = owner && cfg.fire.earlyPop && owner.pop < cfg.fire.earlyPop ? (cfg.fire.earlyFactor || 1) : 1;
        b.risk += d.fireRate * (cfg.fire.riskFactor || 1) * levelBoost * early * (0.5 + this.rnd());
        if (b.risk >= 100) {
          b.burning = cfg.fire.burnMonths;
          const coming = this.sendFireCrew(b);
          this.events.push({ kind: 'fire', player: b.owner, x: b.x, y: b.y,
            text: coming ? 'Fire! A prefect is fetching water' : 'Fire! No prefect can bring water - it will spread' });
        }
      }
    }

    // Tutorial: set one random lived-in house alight so the players learn what a prefecture is for.
    lessonFire() {
      const houses = [...this.buildings.values()].filter(b => b.type === 'house' && b.owner >= 0 && !b.burning);
      if (!houses.length) return null;
      const lived = houses.filter(b => b.pop > 0);
      const pool = lived.length ? lived : houses;
      const b = pool[Math.floor(this.rnd() * pool.length)];
      b.burning = this.cfg.fire.burnMonths + 1; b.lesson = true;
      this.events.push({ kind: 'fire', player: b.owner, x: b.x, y: b.y, text: 'Fire! Build a prefecture: its prefects bring water from a well and put the fire out' });
      return b;
    }

    neighbours(b) {
      const out = new Set();
      for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++) {
        const n = this.buildingAt(b.x + i, b.y + j);
        if (n && n.id !== b.id) out.add(n);
      }
      return out;
    }

    // ------------------------------------------------ one month
    tickMonth() {
      if (this.state !== 'playing') return;
      this.month++;
      const cfg = this.cfg;
      this.tickFire();
      this.refreshAccess();
      this.tickTrade();
      this.tickBandits();
      if (this.tickWar) this.tickWar();
      for (const p of this.players) {
        const mine = [...this.buildings.values()].filter(b => b.owner === p.index);
        const houses = mine.filter(b => b.type === 'house');
        const jobsites = mine.filter(b => (this.def(b.type) || {}).workers);

        // 1. Jobs: workers are shared out evenly between working buildings.
        const pop = houses.reduce((s, b) => s + b.pop, 0);
        p.workforce = Math.floor(pop * cfg.workerShare);
        // Workers fill the job tiers in order (food first, then prefectures, then
        // the rest). Inside a tier they are shared out evenly.
        // Quarries, mines and smitheries with no warehouse in reach sit idle (no workers).
        for (const b of jobsites) {
          const d = this.def(b.type);
          b.idle = !!(d.warehouseRange && b.type !== 'tradepost' && b.road && !this.nearWarehouse(b, d.warehouseRange));
        }
        const open = jobsites.filter(b => b.road && !b.burning && !b.idle);
        p.jobs = open.reduce((s, b) => s + this.def(b.type).workers, 0);
        const tiers = cfg.jobPriority || [];
        const tierOf = b => { const k = tiers.findIndex(t => t.includes(b.type)); return k < 0 ? tiers.length : k; };
        // Every building first gets a small base share (so prefects still walk and
        // nothing stops dead), then the rest go by priority.
        const base = p.jobs > 0 ? Math.min(cfg.jobBaseShare || 0, p.workforce / p.jobs) : 0;
        let left = p.workforce - p.jobs * base;
        p.tierShare = [];
        for (let t = 0; t <= tiers.length; t++) {
          const inTier = open.filter(b => tierOf(b) === t);
          const need = inTier.reduce((s, b) => s + this.def(b.type).workers, 0) * (1 - base);
          const share = need > 0 ? Math.min(1, left / need) : 1;
          left -= need * share;
          const staff = base + (1 - base) * share;
          p.tierShare[t] = need > 0 ? staff : null;
          for (const b of inTier) b.staff = staff;
        }
        for (const b of jobsites) {
          if (!b.road || b.burning || b.idle) b.staff = 0;
          b.workers = this.def(b.type).workers * b.staff;
        }
        p.employed = Math.min(p.workforce, p.jobs);

        // 2. Farms grow grain and wharfs catch fish; a cart takes each load to
        //    the nearest market by road. A farm with tools grows more.
        const shared = this.linked ? [...this.buildings.values()].filter(b => b.owner >= 0) : mine;   // linked: both cities' markets/warehouses
        const markets = shared.filter(b => b.type === 'market' && b.road && !b.burning);
        const stores = shared.filter(b => b.type === 'warehouse' && b.road && !b.burning);
        const marketGoals = markets.flatMap(m => this.accessTiles(m));
        const fd = this.def('farm');
        for (const f of jobsites) {
          const d = this.def(f.type);
          if (!d.food) continue;
          if (f.type === 'farm') {
            // Tools wear out; a farm takes a new set from your warehouses when its old set is gone.
            if (f.tools > 0) f.tools--;
            // Tools come only from a warehouse within toolsRange road tiles.
            if (f.tools <= 0 && f.staff > 0 && f.road) {
              const src = this.nearestStore(f, fd.toolsRange || 999, st => st.goods.tools >= 1);
              if (src) { src.goods.tools -= 1; f.tools = fd.toolsMonths; this.updateTotals(); }
            }
          }
          const toolBoost = f.tools > 0 ? 1 + fd.toolsBonus : 1;
          const catchF = f.type === 'wharf' ? this.fishFactor(f) : 1;
          f.noShoal = f.type === 'wharf' && catchF === 0;
          const grown = d.foodPerMonth * f.staff * this.auraBoost(f) * toolBoost * catchF;
          this.tally(p, d.food, Math.min(grown, d.cartLoad * 3 - f.stock));
          f.stock = Math.min(d.cartLoad * 3, f.stock + grown);
          f.noMarket = false; f.toStore = false;
          if (!f.road || f.burning) continue;
          let best = null;
          for (const [sx, sy] of this.accessTiles(f)) {
            const path = marketGoals.length ? this.roadPath(sx, sy, marketGoals) : null;
            if (path && path.length <= d.cartRange && (!best || path.length < best.path.length)) best = { sx, sy, path };
          }
          if (!best) {
            // No market close enough: carts take each load to the nearest warehouse with room (any distance).
            f.noMarket = true;
            while (f.stock >= d.cartLoad) {
              const open = stores.filter(s => this.storeRoom(s) >= d.cartLoad);
              const goals = open.flatMap(s => this.accessTiles(s));
              let wb = null;
              for (const [sx, sy] of this.accessTiles(f)) {
                const path = goals.length ? this.roadPath(sx, sy, goals) : null;
                if (path && (!wb || path.length < wb.path.length)) wb = { sx, sy, path };
              }
              if (!wb) break;
              const end = wb.path.length ? wb.path[wb.path.length - 1] : [wb.sx, wb.sy];
              const store = open.find(s => this.accessTiles(s).some(([x, y]) => x === end[0] && y === end[1]));
              f.noMarket = false; f.toStore = true;
              f.stock -= d.cartLoad;
              store.inTransit += d.cartLoad;
              const cart = this.spawnWalker('cart', p.index, f, wb.sx, wb.sy, { path: wb.path.slice(), target: store.id, load: d.cartLoad, good: d.food, fast: f.aura });
              if (wb.path.length === 0) this.arrive(cart, f);
            }
            continue;
          }
          // A cart leaves for every full load, so several can be on the road at once.
          const end = best.path.length ? best.path[best.path.length - 1] : [best.sx, best.sy];
          const target = markets.find(m => this.accessTiles(m).some(([x, y]) => x === end[0] && y === end[1]));
          while (f.stock >= d.cartLoad) {
            f.stock -= d.cartLoad;
            target[TRANSIT[d.food]] += d.cartLoad;
            const cart = this.spawnWalker('cart', p.index, f, best.sx, best.sy, { path: best.path.slice(), target: target.id, load: d.cartLoad, good: d.food, fast: f.aura });
            if (best.path.length === 0) this.arrive(cart, f);
          }
        }

        // 2a. Quarries and mines dig stone and iron; a cart takes each load to
        //     the nearest warehouse (by road) that still has room.
        const shipGoods = (q, d, good, amount) => {
          // Returns how much was sent.
          let sent = 0;
          while (amount - sent >= d.cartLoad) {
            const open = stores.filter(s => this.storeRoom(s) >= d.cartLoad);
            const goals = open.flatMap(s => this.accessTiles(s));
            let best = null;
            for (const [sx, sy] of this.accessTiles(q)) {
              const path = goals.length ? this.roadPath(sx, sy, goals) : null;
              if (path && path.length <= d.cartRange && (!best || path.length < best.path.length)) best = { sx, sy, path };
            }
            if (!best) { q.noStore = true; break; }
            const end = best.path.length ? best.path[best.path.length - 1] : [best.sx, best.sy];
            const target = open.find(s => this.accessTiles(s).some(([x, y]) => x === end[0] && y === end[1]));
            sent += d.cartLoad;
            target.inTransit += d.cartLoad;
            const cart = this.spawnWalker('cart', p.index, q, best.sx, best.sy, { path: best.path.slice(), target: target.id, load: d.cartLoad, good, fast: q.aura });
            if (best.path.length === 0) this.arrive(cart, q);
          }
          return sent;
        };
        for (const q of jobsites) {
          const d = this.def(q.type);
          if (!d.makes) continue;
          const dug = d.perMonth * q.staff * this.auraBoost(q);
          this.tally(p, d.makes, Math.min(dug, d.cartLoad * 3 - q.stock));
          q.stock = Math.min(d.cartLoad * 3, q.stock + dug);
          q.noStore = false;
          if (!q.road || q.burning) continue;
          q.stock -= shipGoods(q, d, d.makes, q.stock);
        }

        // 2b. Smitheries turn iron (fetched from a warehouse in reach) into tools,
        //     until every farm has a set, and weapons after that.
        for (const sm of jobsites) {
          if (sm.type !== 'smithery') continue;
          const d = this.def('smithery');
          sm.noStore = false; sm.noIron = false;
          if (!sm.road || sm.burning) continue;
          if (sm.iron < d.perMonth * 2 && sm.staff > 0) {
            const src = this.nearestStore(sm, d.cartRange, s => s.goods.iron >= 1);
            if (src) {
              const take = Math.min(src.goods.iron, d.perMonth * 3 - sm.iron);
              src.goods.iron -= take; sm.iron += take; this.updateTotals();
            } else if (sm.iron < 1) sm.noIron = true;
          }
          sm.work += d.perMonth * sm.staff * this.auraBoost(sm);
          const farms = mine.filter(b => b.type === 'farm');
          while (sm.work >= 1 && sm.iron >= 1) {
            sm.work -= 1; sm.iron -= 1;
            const toolsWanted = farms.filter(f => f.tools <= 1).length - p.tools - sm.made.tools;
            const made = toolsWanted > 0 ? 'tools' : 'weapons';
            sm.made[made]++; this.tally(p, made, 1);
          }
          sm.work = Math.min(sm.work, d.perMonth);
          for (const g of ['tools', 'weapons']) sm.made[g] -= shipGoods(sm, d, g, sm.made[g]);
          sm.stock = sm.made.tools + sm.made.weapons;
        }

        // 2d. Warehouses share goods with each other (any distance, by road).
        //     Iron goes first to warehouses near a smithery, tools to those near
        //     farms; a nearly full warehouse sends goods on to an emptier one.
        const served = this.servedPop(mine);
        this.shareGoods(p.index, mine, shared, served);
        this.portTrade(p, mine);

        // 2c. Markets work as granaries: a full market carts food on to a
        //     linked market that has less, so food can travel along a chain.
        const md = this.def('market');
        const links = new Map(markets.map(mk => [mk.id, this.marketsInRange(mk, p.index, md.linkRange, mk.id).markets]));
        for (const food of FOODS) {
          const sk = STOCK[food], tk = TRANSIT[food];
          // Food counts as already there once a cart is on its way. A market keeps
          // sending carts (up to chainCartsPerMonth) until the linked one has caught up.
          const level = o => o[sk] + o[tk];
          for (const mk of markets) {
            if (mk.staff <= 0) continue;
            for (let n = 0; n < md.chainCartsPerMonth; n++) {
              if (mk[sk] < cfg.marketShareAbove) break;
              let target = null;
              for (const id of links.get(mk.id).keys()) {
                const o = this.buildings.get(id);
                if (o && (!target || level(o) < level(target))) target = o;
              }
              if (!target) break;
              const load = Math.min(md.chainCartLoad, Math.floor((mk[sk] - level(target)) / 2));
              if (load < md.cartLoad) break;
              if (!this.sendCart(p.index, mk, target, load, food)) break;
              mk[sk] -= load;
              target[tk] += load;
            }
          }
          // A market running low fetches food: first from a trading post in reach
          // (food bought from traders), then from a warehouse. It aims for two
          // months of what its houses eat (at least marketReserve).
          const per = food === 'fish' ? cfg.fishPerPersonPerMonth : cfg.foodPerPersonPerMonth;
          for (const mk of markets) {
            if (mk.staff <= 0 || mk.owner !== p.index) continue;
            const aim = Math.max(cfg.marketReserve, Math.ceil(2 * per * (served.get(mk.id) || 0)));
            for (let n = 0; n < md.chainCartsPerMonth && level(mk) < aim / 2; n++) {
              const has = s => s.goods[food] >= md.cartLoad;
              // Nearby first (trading post, then warehouse); failing that, any warehouse the roads reach.
              const src = this.nearestStore(mk, md.linkRange, has, 'tradepost') || this.nearestStore(mk, md.linkRange, has) ||
                this.nearestStore(mk, md.fetchRange || 999, has);
              if (!src) break;
              const load = Math.min(md.chainCartLoad, Math.floor(src.goods[food]), aim - level(mk));
              if (load < md.cartLoad || !this.sendCart(p.index, src, mk, load, food)) break;
              src.goods[food] -= load;
              mk[tk] += load;
            }
          }
        }

        // 3. Each family walks to its nearest working market by road (within
        //    serveRange). When a market runs short, the closest houses eat first.
        const serveRange = md.serveRange;
        const working = markets.filter(mk => mk.staff > 0);
        const reach = working.map(mk => ({ mk, dist: this.roadDistances(this.accessTiles(mk), serveRange) }));
        const queues = new Map(working.map(mk => [mk.id, []]));
        for (const b of houses) {
          b.fed = false; b.hasFish = false; b.marketDist = null; b.marketId = 0;
          if (!b.road) continue;
          let best = null;
          for (const r of reach) {
            for (const [x, y] of this.accessTiles(b)) {
              const d = r.dist.get(this.idx(x, y));
              if (d !== undefined && (!best || d < best.d)) best = { mk: r.mk, d };
            }
          }
          if (!best) continue;
          b.marketDist = best.d; b.marketId = best.mk.id;
          queues.get(best.mk.id).push(b);
        }
        // Closest houses first: everyone gets this month's meal, then the
        // houses top up their pantry (houseFoodMonths of spare food).
        const EAT = { grain: ['stock', 'food', cfg.foodPerPersonPerMonth], fish: ['fish', 'fishFood', cfg.fishPerPersonPerMonth] };
        for (const mk of working) {
          const q = queues.get(mk.id).sort((a, c) => a.marketDist - c.marketDist);
          for (const food of FOODS) {
            const [mkey, hkey, per] = EAT[food];
            for (const months of [1, 1 + cfg.houseFoodMonths]) {
              for (const b of q) {
                const want = b.pop * per * months - b[hkey];
                const give = Math.min(Math.max(0, want), mk[mkey]);
                b[hkey] += give; mk[mkey] -= give;
              }
            }
          }
        }
        // Families eat. A house only goes hungry once its pantry is empty.
        let fedPeople = 0, fishPeople = 0;
        for (const b of houses) {
          const need = b.pop * cfg.foodPerPersonPerMonth;
          if (b.pop > 0 && b.food >= need - 1e-9) { b.food = Math.max(0, b.food - need); b.fed = true; fedPeople += b.pop; }
          const fneed = b.pop * cfg.fishPerPersonPerMonth;
          if (b.pop > 0 && b.fishFood >= fneed - 1e-9) { b.fishFood = Math.max(0, b.fishFood - fneed); b.hasFish = true; fishPeople += b.pop; }
        }
        p.fedShare = pop > 0 ? fedPeople / pop : 0;
        p.fishShare = pop > 0 ? fishPeople / pop : 0;

        // 4. Spare food goes to a warehouse in reach (or is sold if none has room),
        //    but only once every market connected to this one (through any chain
        //    of links) is full. Until then it is shared.
        p.foodSales = 0;
        p.food = 0;
        const group = new Map();   // market id -> id of its connected network
        for (const m of markets) {
          if (group.has(m.id)) continue;
          const todo = [m.id];
          group.set(m.id, m.id);
          while (todo.length) {
            for (const id of (links.get(todo.pop()) || new Map()).keys()) {
              if (!group.has(id)) { group.set(id, m.id); todo.push(id); }
            }
          }
        }
        for (const food of FOODS) {
          const sk = STOCK[food], tk = TRANSIT[food];
          const hungryGroup = new Set();
          for (const m of markets) if (m[sk] + m[tk] < cfg.marketReserve) hungryGroup.add(group.get(m.id));
          for (const m of mine.filter(b => b.type === 'market')) {
            const hungry = group.has(m.id) && hungryGroup.has(group.get(m.id));
            if (m[sk] > cfg.marketReserve && !hungry) {
              let spare = Math.floor(m[sk] - cfg.marketReserve);
              // Spare food goes to a warehouse (several carts if needed); only what
              // no warehouse can take is sold.
              for (let n = 0; n < md.chainCartsPerMonth && spare > 0 && m.road && !m.burning; n++) {
                const store = this.nearestStore(m, md.linkRange, st => this.storeRoom(st) >= Math.min(spare, md.cartLoad));
                if (!store) break;
                const load = Math.min(spare, md.chainCartLoad, this.storeRoom(store));
                if (!this.sendCart(p.index, m, store, load, food)) break;
                store.inTransit += load; m[sk] -= load; spare -= load;
              }
              if (spare > 0 && m[sk] > cfg.marketReserve) {
                m[sk] -= spare;
                p.foodSales += spare * cfg.foodSellPrice;
              }
            }
            p.food += m[sk];
          }
        }

        // 4b. Warn when stored food (markets + warehouses + trading post) lasts under foodWarnMonths.
        const use = pop * cfg.foodPerPersonPerMonth;
        const holders = mine.filter(b => b.type === 'warehouse' || b.type === 'tradepost');
        if (holders.some(b => b.type === 'warehouse') && pop >= 50) {
          const stored = mine.filter(b => b.type === 'market').reduce((t, m) => t + m.stock + m.inTransit, 0) +
            holders.reduce((t, b) => t + b.goods.grain, 0);
          p.foodMonths = use > 0 ? stored / use : 99;
          if (p.foodMonths < (cfg.foodWarnMonths || 1) && this.month - (p.foodWarnAt || -99) >= 6) {
            p.foodWarnAt = this.month;
            const at = holders.find(b => b.type === 'warehouse');
            this.events.push({ kind: 'foodlow', player: p.index, x: at.x, y: at.y, text: 'Food running low: under ' + (cfg.foodWarnMonths || 1) + ' month stored' });
          }
        } else p.foodMonths = null;

        // 5. Taxes in, wages out.
        p.taxIncome = 0;
        for (const b of houses) {
          if (!b.road || b.pop === 0) continue;
          p.taxIncome += b.pop * cfg.houseLevels[b.level].taxPerPerson * (p.tax / cfg.defaultTax) *
            (b.aura ? 1 + this.def('senate').auraTax : 1) *
            (b.walled && p.walled ? 1 + (cfg.wallTax || 0) : 1);   // inside a closed wall ring round your Senate
        }
        p.wages = p.employed * cfg.wagePerWorker;
        p.port = (p.portMonth || 0) - (p.portBuys || 0);   // already paid as carts arrive / loads are bought
        p.portMonth = 0; p.portBuys = 0;
        p.income = p.taxIncome + p.foodSales + p.trade - p.wages;
        const e = p.stats.earned;
        e.tax += p.taxIncome; e.trade += p.trade + p.foodSales; e.wages += p.wages;
        p.money += p.income;

        // 6. Houses go up or down one level to match what they have:
        //    Tent = water (a well) · Hovel = + grain · House = + fish · Villa = + inside the Senate aura.
        for (const b of houses) {
          // No water: nobody new comes, and after a short grace people leave one a month.
          if (b.water) b.dry = 0;
          else if (b.pop > 0 && ++b.dry > cfg.noWaterGraceMonths) {
            b.pop--;
            this.rehouse(p.index, b, 1);
          }
          let target = 0;
          if (b.water && (b.fed || b.hasFish)) target = 1;   // Hovel: grain OR fish
          if (b.water && b.fed && b.hasFish) target = 2;
          if (target === 2 && b.aura) target = 3;
          // Inside the Senate's aura a house jumps straight to the level its needs allow.
          // A house only drops a level after missing a need for downgradeGraceMonths in a row.
          if (target >= b.level) b.lacking = 0;
          if (target > b.level) b.level = b.aura ? target : b.level + 1;
          else if (target < b.level && ++b.lacking >= cfg.downgradeGraceMonths) { b.level--; b.lacking = 0; }
          const cap = b.road ? cfg.houseLevels[b.level].capacity : 0;
          if (b.pop > cap) {
            this.rehouse(p.index, b, b.pop - cap);
            b.pop = cap;
          }
        }

        // 7. Mood moves toward a target set by jobs, food and taxes.
        const m = cfg.mood;
        const unemployment = (p.workforce - p.employed) / Math.max(p.workforce, m.graceWorkers, 1);
        const jobsScore = m.jobsBonus - (m.jobsBonus + m.unemploymentPenalty) * unemployment;
        const foodScore = m.foodBonus * p.fedShare;
        const taxScore = (cfg.defaultTax - p.tax) * m.taxPerPoint;
        const auraPeople = houses.filter(b => b.aura).reduce((s, b) => s + b.pop, 0);
        const senateScore = pop > 0 ? this.def('senate').auraMood * auraPeople / pop : 0;
        const target = Math.max(0, Math.min(100, m.base + jobsScore + foodScore + taxScore + senateScore));
        p.mood += (target - p.mood) * m.changeSpeed;
        const worst = [
          [jobsScore - m.jobsBonus, 'needs jobs (farms, markets, prefectures)'],
          [foodScore - m.foodBonus, 'needs food (farm + market)'],
          [houses.length && !houses.some(b => b.water) ? -50 : 0, 'needs wells (no water = no settlers)'],
          [taxScore, 'taxes too high'],
        ].sort((a, b) => a[0] - b[0])[0];
        p.moodReason = worst[0] < -2 ? worst[1] : 'happy';

        // 8. Settlers walk in along the main road, or people leave.
        //    More free homes = more settlers (a share of the free space each month),
        //    and empty lots are filled first.
        const roomIn = b => cfg.houseLevels[b.level].capacity - b.pop - b.incoming;
        const homes = houses.filter(b => b.road && b.water && roomIn(b) > 0)
          .sort((a, c) => ((a.pop + a.incoming) > 0) - ((c.pop + c.incoming) > 0) || roomIn(c) - roomIn(a));
        if (p.mood >= cfg.moodToArrive && homes.length) {
          const free = homes.reduce((s, b) => s + roomIn(b), 0);
          let n = Math.max(cfg.arrivalsBase, Math.ceil(free * cfg.arrivalShare)) +
            Math.floor((p.mood - cfg.moodToArrive) / cfg.arrivalsPerMoodPoints);
          for (const b of homes) {
            while (n > 0 && roomIn(b) > 0) {
              const group = Math.min(roomIn(b), n, cfg.migrantGroup);
              if (!this.sendSettlers(p.index, b, group)) break;
              n -= group;
            }
            if (n <= 0) break;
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
      this.recordHistory();
      // With the great invasion on, the game is won by beating the invaders (see war.js).
      if (!this.endless && !cfg.invasion && this.totalPop >= cfg.winPopulation) {
        this.state = 'won';   // endless = playing on after winning
        this.timeline.push({ month: this.month, player: -1, text: 'Goal reached: ' + this.totalPop + ' people' });
      }
      const payers = this.cfg.solo ? [this.players[0]] : this.players;   // one player: only your money counts
      if (payers.every(p => p.money < 0)) this.brokeMonths++; else this.brokeMonths = 0;
      if (this.brokeMonths >= cfg.brokeMonthsToLose) this.state = 'lost';
    }

    // Trading posts: when BOTH cities have a working one, each city earns
    // money every month. More people = more trade; far apart = a bit less.
    workingTradePost(player) {
      return [...this.buildings.values()].find(b => b.type === 'tradepost' && b.owner === player &&
        b.road && !b.burning && b.staff > 0 && this.nearWarehouse(b)) || null;
    }

    tickTrade() {
      const t = this.cfg.trade;
      const posts = this.players.map(p => this.workingTradePost(p.index));
      for (const p of this.players) p.trade = 0;
      this.tradeRoute = null;
      this.sendTrader(posts.filter(Boolean));
      // One player: your post trades with the passing caravans and far-off cities on its own.
      if (this.cfg.solo) {
        if (!posts[0]) return;
        const f = t.soloFactor || 1.5;
        this.players[0].trade = t.perPerson * this.players[0].pop * f;
        this.tradeRoute = { dist: 0, factor: f };
        return;
      }
      if (!posts[0] || !posts[1]) return;
      const path = this.roadPath(...this.accessTiles(posts[0])[0], this.accessTiles(posts[1]));
      const dist = path ? path.length : this.w + this.h;
      // A bandit blockade on the road between the posts stops the trade.
      if (path && this.blockade && path.some(([x, y]) => x === this.blockade.x && y === this.blockade.y)) {
        this.tradeRoute = { dist, factor: 0, blocked: true };
        return;
      }
      // Separate cities: the further apart, the more the trade is worth (linked: no bonus).
      const factor = this.linked ? 1 : Math.min(t.maxDistanceFactor || 2, 1 + dist * (t.distanceBonusPerTile || 0));
      const value = t.perPerson * (this.players[0].pop + this.players[1].pop) * factor;
      for (const p of this.players) p.trade = value;
      this.tradeRoute = { dist, factor };
    }

    // Every traderEveryMonths a trader caravan comes in at one end of the main road,
    // calls at each working trading post (nearest first) and leaves at the other end.
    sendTrader(posts) {
      const t = this.cfg.trade;
      if (!posts.length || this.month % (t.traderEveryMonths || 4) !== 0) return;
      if ([...this.walkers.values()].some(w => w.kind === 'caravan')) return;
      const fromLeft = (this.traderTrips = (this.traderTrips || 0) + 1) % 2 === 1;
      const startX = fromLeft ? 0 : this.w - 1, y = this.mainRoadY;
      const stops = posts.slice().sort((a, b) => fromLeft ? a.x - b.x : b.x - a.x).map(b => b.id);
      const first = this.buildings.get(stops[0]);
      const path = this.roadPath(startX, y, this.accessTiles(first));
      if (!path) return;
      const wk = this.spawnWalker('caravan', 0, null, startX, y, { path, target: stops[0], stops: stops.slice(1), exitX: this.w - 1 - startX });
      if (path.length === 0) this.arrive(wk, null);
    }

    // A trader sells food to a trading post (you pay traderFoodPrice each); markets fetch it like from a warehouse.
    traderSells(post) {
      const t = this.cfg.trade, p = this.players[post.owner];
      for (const [good, amount] of [['grain', t.traderGrain || 0], ['fish', t.traderFish || 0]]) {
        const room = (t.postFoodCap || 60) - post.goods.grain - post.goods.fish;
        const n = Math.max(0, Math.min(amount, room, Math.floor(Math.max(0, p.money) / t.traderFoodPrice)));
        if (n <= 0) continue;
        post.goods[good] += n;
        p.money -= n * t.traderFoodPrice;
      }
    }

    // ------------------------------------------------ port
    workingPort() {
      return [...this.buildings.values()].find(b => b.type === 'port' && b.road && !b.burning && b.staff > 0) || null;
    }

    // Each month a city with warehouses carts its spare goods (above what each
    // warehouse keeps) to the port, where ships buy them. Either player may use the
    // port, whoever built it. When a city runs short of stone (or iron, if it has a
    // smithery) a ship's load is bought and carted from the port to a warehouse.
    portTrade(p, mine) {
      const port = this.workingPort();
      p.portSales = p.portSales || 0;
      if (!port) return;
      const t = this.cfg.portTrade;
      const stores = mine.filter(b => b.type === 'warehouse' && b.road && !b.burning);
      let carts = 0;
      for (const good of Object.keys(t.sell)) {
        for (const s of stores.slice().sort((a, c) => c.goods[good] - a.goods[good])) {
          while (carts < t.cartsPerMonth) {
            const load = Math.min(t.cartLoad, Math.floor(s.goods[good] - (t.keep[good] || 0)));
            if (load < Math.min(t.cartLoad, 10)) break;
            s.goods[good] -= load;
            if (!this.sendCart(p.index, s, port, load, good, this.def('warehouse').shareSpeed || 2)) { s.goods[good] += load; break; }
            carts++;
          }
        }
      }
      // Buying: one load of each good a month at most.
      const hasSmithery = mine.some(b => b.type === 'smithery');
      for (const good of Object.keys(t.buy)) {
        if (t.autoBuy && !t.autoBuy.includes(good)) continue;   // stone is only ordered when a build needs it (orderFromPort)
        if (good === 'iron' && !hasSmithery) continue;
        const coming = [...this.walkers.values()].some(w => w.kind === 'cart' && w.good === good && w.owner === p.index && w.home === port.id);
        if (coming || p[good] >= t.buyBelow[good]) continue;
        const cost = t.buyLoad * t.buy[good];
        if (p.money < cost) continue;
        const store = stores.filter(s => this.storeRoom(s) >= t.buyLoad)
          .map(s => ({ s, d: Math.abs(s.x - port.x) + Math.abs(s.y - port.y) })).sort((a, c) => a.d - c.d)[0];
        if (!store) continue;
        store.s.inTransit += t.buyLoad;
        if (!this.sendCart(p.index, port, store.s, t.buyLoad, good, this.def('warehouse').shareSpeed || 2)) { store.s.inTransit -= t.buyLoad; continue; }
        p.money -= cost;
        p.portBuys = (p.portBuys || 0) + cost;
        this.events.push({ kind: 'bought', player: p.index, x: port.x, y: port.y, text: 'Bought ' + t.buyLoad + ' ' + good + ' at the port (-' + cost + ')' });
      }
    }

    // You tried to build something without enough stone: the port orders just what is
    // missing (if there is a working port, a warehouse with room and the money).
    // Returns the amount ordered, or 0.
    orderFromPort(player, good, short) {
      const port = this.workingPort(), t = this.cfg.portTrade, p = this.players[player];
      if (!port || short <= 0 || !t.buy[good]) return 0;
      const coming = [...this.walkers.values()].filter(w => w.kind === 'cart' && w.good === good && w.owner === player && w.home === port.id)
        .reduce((n, w) => n + w.load, 0);
      const need = Math.ceil(short - coming);
      if (need <= 0) return -coming;   // already on its way
      const cost = need * t.buy[good];
      if (p.money < cost) return 0;
      const stores = [...this.buildings.values()].filter(b => b.type === 'warehouse' && b.owner === player && b.road && !b.burning && this.storeRoom(b) >= need)
        .sort((a, c) => Math.abs(a.x - port.x) + Math.abs(a.y - port.y) - Math.abs(c.x - port.x) - Math.abs(c.y - port.y));
      if (!stores.length) return 0;
      stores[0].inTransit += need;
      if (!this.sendCart(player, port, stores[0], need, good, this.def('warehouse').shareSpeed || 2)) { stores[0].inTransit -= need; return 0; }
      p.money -= cost;
      p.portBuys = (p.portBuys || 0) + cost;
      this.events.push({ kind: 'bought', player, x: port.x, y: port.y, text: 'Ordered ' + need + ' ' + good + ' at the port (-' + cost + ')' });
      return need;
    }

    // A cart reached the port: the ship pays for the goods.
    portSells(wk, port) {
      const t = this.cfg.portTrade, p = this.players[wk.owner];
      const value = Math.round(wk.load * (t.sell[wk.good] || 0));
      p.money += value;
      p.portMonth = (p.portMonth || 0) + value;
      if (p.stats) p.stats.earned.port += value;
      this.events.push({ kind: 'sold', player: wk.owner, x: port.x, y: port.y, count: value, text: 'Sold ' + wk.load + ' ' + wk.good + ' at the port (+' + value + ')' });
    }

    // ------------------------------------------------ bandits
    // Bandits block a busy road out in the wilderness: at least wildDistance tiles
    // from any Hovel or better (tents don't count) and outside every Senate area,
    // at the wild spot nearest a city.
    banditSpot() {
      const c = this.cfg.bandits;
      const towns = [...this.buildings.values()].filter(b => b.type === 'house' && b.level >= 1 && b.pop > 0);
      if (!towns.length) return null;
      const senates = [...this.buildings.values()].filter(b => b.type === 'senate' && !b.burning);
      let best = null;
      for (const b of this.buildings.values()) {
        if (b.type !== 'road' || !b.road) continue;
        const i = this.idx(b.x, b.y);
        if (this.roadUse[i] < c.minUse || this.bridge[i] || b.x < 3 || b.x > this.w - 4) continue;
        let d = Infinity;
        for (const h of towns) d = Math.min(d, Math.hypot(b.x - (h.x + h.w / 2), b.y - (h.y + h.h / 2)));
        if (d < c.wildDistance) continue;
        if (senates.some(s => this.inAuraOf(s, b))) continue;
        if (b.walled) continue;   // no blockades inside a closed wall ring
        if (!best || d < best.d || (d === best.d && this.roadUse[i] > best.use)) best = { x: b.x, y: b.y, d, use: this.roadUse[i] };
      }
      return best;
    }

    tickBandits() {
      const c = this.cfg.bandits;
      if (!c || c.off) return;   // off on the tutorial map
      for (let i = 0; i < this.roadUse.length; i++) if (this.roadUse[i]) this.roadUse[i] *= 0.85;
      if (this.blockade) {
        const bl = this.blockade;
        const fighting = [...this.walkers.values()].some(w => w.kind === 'fighter' && w.stage === 'fight');
        if (!fighting) bl.strength = Math.min(c.strength, bl.strength + (c.regen || 0));
        this.sendFighters();
        return;
      }
      if (!this.banditsActive) {
        if (this.totalPop < (c.startPop || 0)) return;
        this.banditsActive = true;
        this.nextBandit = this.month + (c.firstDelay || 0);
        this.events.push({ kind: 'banditsactive', player: 0, x: 0, y: this.mainRoadY,
          text: 'BANDITS roam the wilds! Busy roads far from town may be blocked - build prefectures' });
      }
      if (this.month < this.nextBandit) return;
      const spot = this.banditSpot();
      if (!spot) return;
      this.nextBandit = this.month + Math.round(c.everyMonths * (0.6 + 0.8 * this.rnd()));
      this.blockade = { x: spot.x, y: spot.y, strength: c.strength, since: this.month };
      const near = this.nearestOwner(spot.x, spot.y);
      this.events.push({ kind: 'blockade', player: near, x: spot.x, y: spot.y, text: 'Bandits are blocking a road! Carts and traders are stuck' });
      this.sendFighters();
    }

    // The player whose houses are nearest a tile.
    nearestOwner(x, y) {
      let best = null;
      for (const b of this.buildings.values()) {
        if (b.type !== 'house' || b.owner < 0) continue;
        const d = Math.hypot(b.x - x, b.y - y);
        if (!best || d < best.d) best = { d, o: b.owner };
      }
      return best ? best.o : 0;
    }

    // Prefects from the nearest prefectures (either city) band together to fight.
    sendFighters() {
      const bl = this.blockade, c = this.cfg.bandits;
      if (!bl) return;
      const have = [...this.walkers.values()].filter(w => w.kind === 'fighter' && w.stage !== 'home').length;
      let need = c.crew - have;
      if (need <= 0) return;
      const dist = this.roadDistances([[bl.x, bl.y]], c.crewRange);
      const prefs = [];
      for (const p of this.buildings.values()) {
        if (p.type !== 'prefecture' || !p.road || p.burning || p.staff <= 0 || p.fighting) continue;
        let d = Infinity, at = null;
        for (const [x, y] of this.accessTiles(p)) {
          const v = dist.get(this.idx(x, y));
          if (v !== undefined && v < d) { d = v; at = [x, y]; }
        }
        if (at) prefs.push({ p, d, at });
      }
      prefs.sort((a, b) => a.d - b.d);
      bl.noPrefects = prefs.length === 0 && have === 0;
      for (const { p, at } of prefs) {
        if (need <= 0) break;
        const path = this.roadPath(at[0], at[1], [[bl.x, bl.y]]);
        if (!path) continue;
        if (p.walkerId) this.walkers.delete(p.walkerId);
        const armed = this.goodsFor(p.owner, 'weapons') >= 1;
        if (armed) this.spendGoods(p.owner, 'weapons', 1);
        const wk = this.spawnWalker('fighter', p.owner, p, at[0], at[1], { path, stage: 'go', armed, t: 0 });
        p.walkerId = wk.id; p.fighting = true;
        need--;
        if (path.length === 0) this.arrive(wk, p);
      }
    }

    // The bandits flee (beaten by prefects or a legion): prefects at the blockade cheer.
    clearBlockade(owner, text) {
      const bl = this.blockade;
      if (!bl) return;
      this.blockade = null;
      this.banditsBeaten = (this.banditsBeaten || 0) + 1;
      this.timeline.push({ month: this.month, player: -1, text: (/legion/i.test(text) ? 'Legion' : 'Prefects') + ' drove off bandits (' + this.banditsBeaten + ')' });
      this.events.push({ kind: 'fled', player: owner, x: bl.x, y: bl.y, text });
      for (const f of this.walkers.values()) if (f.kind === 'fighter' && f.stage === 'fight') { f.stage = 'cheer'; f.t = 0; }
    }

    // A fighter at the blockade: every few steps the band lands blows; when the
    // strength is gone the bandits flee, the prefects cheer and tear it down, then go home.
    tickFighter(wk, home) {
      const c = this.cfg.bandits, bl = this.blockade;
      wk.t = (wk.t || 0) + 1;
      if (wk.stage === 'fight') {
        if (!bl) { wk.stage = 'cheer'; wk.t = 0; return; }
        if (wk.t % c.fightEverySteps === 0) {
          bl.strength -= c.blow * (wk.armed ? c.weaponBonus : 1);
          bl.hit = this.stepCount;
          if (bl.strength <= 0) this.clearBlockade(wk.owner, 'The prefects drove the bandits off! The road is open');
        }
        return;
      }
      if (wk.stage === 'cheer' && wk.t >= (c.cheerSteps || 12)) {
        wk.stage = 'home';
        wk.path = home ? this.roadPath(wk.x, wk.y, this.accessTiles(home)) : null;
        if (!wk.path || wk.path.length === 0) this.arrive(wk, home);
      }
    }

    // People who lose their home walk to another of the player's houses with room
    // (empty lots first, then the roomiest). If there is none they leave the city.
    rehouse(player, from, count) {
      const cfg = this.cfg;
      const roomIn = b => cfg.houseLevels[b.level].capacity - b.pop - b.incoming;
      const homes = [...this.buildings.values()].filter(b => b.type === 'house' && b.owner === player && b !== from &&
        b.road && b.water && roomIn(b) > 0)
        .sort((a, c) => ((a.pop + a.incoming) > 0) - ((c.pop + c.incoming) > 0) || roomIn(c) - roomIn(a));
      // They load a baggage cart and drive over open ground from their old home.
      const starts = [[from.x, from.y]];
      for (const h of homes) {
        if (count <= 0) break;
        const path = this.landPath(starts[0][0], starts[0][1], h);
        if (!path) continue;
        const n = Math.min(count, roomIn(h));
        h.incoming += n; count -= n;
        const wk = this.spawnWalker('migrant', player, null, starts[0][0], starts[0][1], { path, target: h.id, count: n, moving: true, offroad: true });
        if (path.length === 0) this.arrive(wk, null);
      }
      if (count > 0) this.events.push({ kind: 'leave', player, x: from.x, y: from.y, count });
    }

    // A group of settlers rides in on a horse-drawn baggage cart from the nearest end
    // of the main road, taking the shortest way over open ground (not through
    // buildings, forest, rock or water; bridges and fords are fine).
    sendSettlers(player, house, count) {
      if (count <= 0) return false;
      let best = null;
      for (const x of [0, this.w - 1]) {
        const path = this.landPath(x, this.mainRoadY, house);
        if (path && (!best || path.length < best.path.length)) best = { x, path };
      }
      if (!best) return false;
      house.incoming += count;
      const wk = this.spawnWalker('migrant', player, null, best.x, this.mainRoadY, { path: best.path, target: house.id, count, offroad: true });
      if (best.path.length === 0) this.arrive(wk, null);
      return true;
    }

    // People each market fed last month (houses remember their market).
    servedPop(mine) {
      const out = new Map();
      for (const b of mine) if (b.type === 'house' && b.marketId) out.set(b.marketId, (out.get(b.marketId) || 0) + b.pop);
      return out;
    }

    shareGoods(owner, mine, shared, served) {
      const wd = this.def('warehouse');
      const stores = (shared || mine).filter(b => b.type === 'warehouse' && b.road && !b.burning);
      if (stores.length < 2) return;
      // What each warehouse wants, and what is already on its way to it.
      const want = new Map(stores.map(s => [s.id, { iron: 0, tools: 0, weapons: 0, grain: 0, fish: 0 }]));
      // A warehouse near a market wants foodMonths of food for the houses that market feeds.
      const md = this.def('market'), cfg = this.cfg;
      for (const mk of mine.filter(b => b.type === 'market' && b.road && !b.burning)) {
        const people = (served && served.get(mk.id)) || 0;
        if (!people) continue;
        const near = this.nearestStore(mk, md.linkRange, () => true);
        if (!near || !want.has(near.id)) continue;
        want.get(near.id).grain += wd.foodMonths * people * cfg.foodPerPersonPerMonth;
        want.get(near.id).fish += wd.foodMonths * people * cfg.fishPerPersonPerMonth;
      }
      for (const sm of mine.filter(b => b.type === 'smithery' && b.road && !b.burning)) {
        const near = this.nearestStore(sm, this.def('smithery').cartRange, () => true);
        if (near) want.get(near.id).iron += wd.wantIron;
      }
      const fd = this.def('farm');
      for (const f of mine.filter(b => b.type === 'farm' && b.road && !b.burning)) {
        const near = this.nearestStore(f, fd.toolsRange || 999, () => true);
        if (near) want.get(near.id).tools += wd.wantToolsPerFarm;
      }
      for (const bk of mine.filter(b => b.type === 'barracks' && b.road && !b.burning)) {   // army round
        const near = this.nearestStore(bk, (this.def('barracks') || {}).warehouseRange || 10, () => true);
        if (near) want.get(near.id).weapons += 20;
      }
      const coming = new Map();
      for (const wk of this.walkers.values()) {
        if (wk.kind !== 'cart' || !wk.good) continue;
        const key = wk.target + ':' + wk.good;
        coming.set(key, (coming.get(key) || 0) + wk.load);
      }
      const sent = new Map();
      const canSend = s => (sent.get(s.id) || 0) < wd.shareCarts;
      const ship = (from, to, good, load) => {
        if (load <= 0 || !canSend(from) || this.storeRoom(to) < load) return false;
        from.goods[good] -= load; to.inTransit += load;
        if (!this.sendCart(owner, from, to, load, good, wd.shareSpeed || 2)) { from.goods[good] += load; to.inTransit -= load; return false; }   // warehouse carts run fast
        sent.set(from.id, (sent.get(from.id) || 0) + 1);
        coming.set(to.id + ':' + good, (coming.get(to.id + ':' + good) || 0) + load);
        return true;
      };
      // 1) Wanted goods: from the warehouse with the most to spare.
      for (const good of ['grain', 'fish', 'iron', 'tools', 'weapons']) {
        for (const s of stores) {
          // Long roads: keep sending until the stock is there, with up to two stocks' worth on the road.
          const w = want.get(s.id)[good], onRoad = coming.get(s.id + ':' + good) || 0;
          let need = Math.floor(Math.min(w - s.goods[good], 2 * w - onRoad));
          while (need > 0) {
            const spare = t => t.goods[good] - want.get(t.id)[good];
            const src = stores.filter(t => t !== s && spare(t) >= 1 && canSend(t)).sort((a, c) => spare(c) - spare(a))[0];
            if (!src) break;
            const load = Math.min(wd.shareLoad, need, Math.floor(spare(src)));
            if (!ship(src, s, good, load)) break;
            need -= load;
          }
        }
      }
      // 2) A nearly full warehouse sends its biggest pile on to the emptiest one.
      for (const s of stores) {
        const used = GOODS.reduce((t, g) => t + s.goods[g], 0);
        if (used < wd.capacity * wd.fullShare) continue;
        const good = GOODS.filter(g => s.goods[g] - (want.get(s.id)[g] || 0) >= wd.shareLoad)
          .sort((a, c) => s.goods[c] - s.goods[a])[0];
        if (!good) continue;
        const dest = stores.filter(t => t !== s).sort((a, c) => this.storeRoom(c) - this.storeRoom(a))[0];
        if (dest && this.storeRoom(dest) > wd.capacity * (1 - wd.fullShare)) ship(s, dest, good, wd.shareLoad);
      }
    }

    auraBoost(b) { return b.aura ? 1 + this.def('senate').auraOutput : 1; }

    // Space left in a warehouse, counting carts already on their way.
    storeRoom(s) {
      return this.def('warehouse').capacity - GOODS.reduce((t, g) => t + s.goods[g], 0) - s.inTransit;
    }

    // Send a cart along the roads from one building to another. Returns the cart, or null.
    sendCart(owner, from, to, load, good, fast) {
      let best = null;
      const goals = this.accessTiles(to);
      for (const [sx, sy] of this.accessTiles(from)) {
        const path = this.roadPath(sx, sy, goals);
        if (path && (!best || path.length < best.path.length)) best = { sx, sy, path };
      }
      if (!best) return null;
      const cart = this.spawnWalker('cart', owner, from, best.sx, best.sy, { path: best.path, target: to.id, load, good, fast });
      if (best.path.length === 0) this.arrive(cart, from);
      return cart;
    }

    // The nearest of this owner's warehouses within road range that passes a test.
    nearestStore(b, range, test, type = 'warehouse') {
      const r = this.marketsInRange(b, b.owner, range, b.id, type);
      let best = null;
      for (const [id, dd] of r.markets) {
        const s = this.buildings.get(id);
        if (s && !s.burning && test(s) && (!best || dd < best.d)) best = { s, d: dd };
      }
      return best ? best.s : null;
    }

    updateTotals() {
      for (const p of this.players) { p.pop = 0; for (const g of GOODS) p[g] = 0; }
      for (const b of this.buildings.values()) {
        if (b.type === 'house') this.players[b.owner].pop += b.pop;
        if (b.type === 'warehouse') for (const g of GOODS) this.players[b.owner][g] += b.goods[g];
      }
      this.totalPop = this.players.reduce((s, p) => s + p.pop, 0);
    }

    setTax(player, value) {
      const p = this.players[player];
      p.tax = Math.max(this.cfg.minTax, Math.min(this.cfg.maxTax, value));
      return p.tax;
    }
  }

  Sim.TERRAIN = { GRASS, WATER, TREE, FERTILE, ROCK, ORE };
  Sim.GOODS = GOODS;
  Sim.FOODS = FOODS;
  Sim.PUBLIC = PUBLIC;
  Sim.rectGap = rectGap;
  if (typeof module !== 'undefined') module.exports = Sim; else window.Sim = Sim;
})();
