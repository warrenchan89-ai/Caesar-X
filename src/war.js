// =====================================================================
//  CIVITAS: TWO HILLS OF ROME - WALLS, RAIDS AND THE ARMY (more rules for sim.js)
// ---------------------------------------------------------------------
//  Walls: raiders walk in from the map edge. Walls, gatehouses (a wall
//  placed on a road), forest, rock and water stop them. Anything they
//  cannot reach from the edge is "walled" - safe from raids, and houses
//  inside a ring round their own Senate pay a little more tax.
//
//  Raids: once the cities grow (or a Senate goes up) a warning comes;
//  months later bands of barbarian pikemen walk in, wreck farms,
//  warehouses and prefectures, then leave. Prefects slow them down.
//
//  Army: a Barracks turns warehouse weapons into soldiers (one weapon
//  each) and sends them to forts. Each fort holds one legion. A legion
//  guards its post - the player's rally flag (R / slash key), or its fort
//  when there is no flag - and attacks any raid that comes within sight.
//    Javelins: slow, throw from a distance, hurt less by pikes.
//    Cavalry:  fast, fight close, hurt more by pikes; their scouts
//              tell you early where the next raid comes from.
// =====================================================================

(function () {
  const Sim = typeof module !== 'undefined' ? require('./sim.js') : window.Sim;
  const { WATER, TREE, ROCK } = Sim.TERRAIN;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const TARGETS = ['farm', 'warehouse', 'prefecture', 'wharf', 'senate'];
  const FORTS = ['fort_jav', 'fort_cav'];
  const SIDES = ['west', 'east', 'north', 'south'];
  const P = Sim.prototype;
  const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

  P.initWar = function () {
    this.outside = new Uint8Array(this.w * this.h);   // 1 = raiders can walk here from the map edge
    this.raids = [];
    this.raidsActive = false;
    this.nextRaid = 0;
    this.raidCount = 0;
    this.raidSide = null;
    this.scouted = false;
    this.scout = null;
    this.raidsBeaten = 0;
    this.nextRaidId = 1;
    this.invasionAt = 0;        // month the great invasion arrives (0 = not announced yet)
    this.invasion = null;       // the invading army (also in this.raids)
    this.rescue = null;         // the friendly Roman army that comes to help
    this.invasionDone = false;
  };

  // What a band will wreck: raids go for farms, warehouses, prefectures, wharfs and the Senate;
  // the great invasion wrecks any building outside the walls.
  P.raidWants = function (r, b) {
    if (!b || b.walled) return false;
    if (r && r.invasion) return b.owner >= 0 && !['road', 'wall', 'rubble'].includes(b.type);
    return TARGETS.includes(b.type);
  };

  P.isGate = function (b) { return !!b && b.type === 'road' && b.gate != null && b.gate >= 0; };

  // Raiders can't cross water (bridges are fine), forest, rock, walls or gatehouses.
  P.raiderOpen = function (x, y) {
    if (!this.inside(x, y)) return false;
    const i = this.idx(x, y), t = this.terrain[i];
    if ((t === WATER && !this.bridge[i]) || t === TREE || t === ROCK) return false;
    const b = this.buildingAt(x, y);
    return !(b && (b.type === 'wall' || this.isGate(b)));
  };

  // Soldiers go through their gatehouses, but not over walls.
  P.armyOpen = function (x, y) {
    if (!this.inside(x, y)) return false;
    const i = this.idx(x, y), t = this.terrain[i];
    if ((t === WATER && !this.bridge[i]) || t === TREE || t === ROCK) return false;
    const b = this.buildingAt(x, y);
    return !(b && b.type === 'wall');
  };

  // Which tiles raiders can reach from the map edge; mark walled buildings and cities.
  P.refreshWalls = function () {
    if (!this.outside) return;
    const out = this.outside, q = [];
    out.fill(0);
    const push = (x, y) => { const i = this.idx(x, y); if (!out[i] && this.raiderOpen(x, y)) { out[i] = 1; q.push(i); } };
    for (let x = 0; x < this.w; x++) { push(x, 0); push(x, this.h - 1); }
    for (let y = 0; y < this.h; y++) { push(0, y); push(this.w - 1, y); }
    for (let k = 0; k < q.length; k++) {
      const i = q[k], x = i % this.w, y = (i / this.w) | 0;
      for (const [dx, dy] of DIRS) if (this.inside(x + dx, y + dy)) push(x + dx, y + dy);
    }
    for (const b of this.buildings.values()) b.walled = b.type !== 'wall' && this.isSafe(b);
    for (const p of this.players) {
      const s = this.senateOf(p.index);
      const was = p.walled;
      p.walled = !!(s && s.walled);
      if (was !== undefined && was !== p.walled) {
        this.events.push({ kind: p.walled ? 'walled' : 'unwalled', player: p.index, x: s ? s.x : 0, y: s ? s.y : 0,
          text: p.walled ? this.cfg.players[p.index].name + "'s walls are CLOSED: safe from raids, +tax" : this.cfg.players[p.index].name + "'s wall ring is open" });
      }
    }
  };

  P.isSafe = function (r) {
    for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) if (this.outside[this.idx(r.x + i, r.y + j)]) return false;
    return true;
  };

  // Breadth-first search over tiles where open(x, y) is true, from (x, y) until done(x, y).
  // Returns the path [[x, y], ...] (not including the start), or null.
  P.searchPath = function (x, y, open, done, limit) {
    const start = this.idx(x, y);
    const prev = new Map([[start, -1]]);
    const queue = [start];
    for (let q = 0; q < queue.length && q < (limit || 1e9); q++) {
      const i = queue[q], cx = i % this.w, cy = (i / this.w) | 0;
      if (done(cx, cy)) {
        const path = [];
        for (let c = i; c !== start; c = prev.get(c)) path.push([c % this.w, (c / this.w) | 0]);
        return path.reverse();
      }
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.inside(nx, ny)) continue;
        const ni = this.idx(nx, ny);
        if (prev.has(ni) || !open(nx, ny)) continue;
        prev.set(ni, i); queue.push(ni);
      }
    }
    return null;
  };

  P.legionOf = function (f) { return f.legion || null; };
  P.forts = function () { return [...this.buildings.values()].filter(b => FORTS.includes(b.type)); };
  P.unitOf = function (f) { return this.cfg.army[this.def(f.type).unit]; };

  // ------------------------------------------------ once a month
  P.tickWar = function () {
    const c = this.cfg.raids;
    if (!c || !this.raids) return;
    this.trainSoldiers();
    this.tickInvasion();
    if (this.invasion) return;   // the great invasion is here: no ordinary raids any more
    if (!this.raidsActive) {
      const senate = [...this.buildings.values()].some(b => b.type === 'senate');
      if (this.totalPop < c.startPop && !senate) return;
      this.raidsActive = true;
      this.nextRaid = this.month + c.warnMonths;
      this.timeline.push({ month: this.month, player: -1, text: 'Barbarians sighted' });
      this.events.push({ kind: 'raidwarn', player: -1, x: 0, y: this.mainRoadY,
        text: 'BARBARIANS sighted! Raids begin in about ' + c.warnMonths + ' months - build a Barracks and a fort (key 6)' });
    }
    if (!this.raidSide) this.raidSide = SIDES[Math.floor(this.rnd() * SIDES.length)];
    // Cavalry scouts see the next raid coming.
    const scouts = this.forts().some(f => f.type === 'fort_cav' && f.soldiers >= 1 && !f.burning);
    const left = this.nextRaid - this.month;
    // Without scouts: a warning (no direction) some months ahead, then a last reminder.
    if (!scouts && !this.warned && left <= c.scoutMonths && left > c.finalWarnMonths) {
      this.warned = true;
      this.events.push({ kind: 'raidsoon', player: -1, x: 0, y: 0, text: 'Raiders expected in about ' + left + ' months (a cavalry fort' + "'" + 's scouts would show where)' });
    }
    if (!this.finalWarned && left <= c.finalWarnMonths && left > 0) {
      this.finalWarned = true;
      const sc = this.scout;
      this.events.push({ kind: 'raidsoon', player: -1, x: sc ? sc.x : 0, y: sc ? sc.y : 0, located: !!sc,
        text: 'RAID IN ' + left + ' MONTHS' + (sc ? ' from the ' + sc.side.toUpperCase() : '') + ' - get your legions ready' });
    }
    if (scouts && !this.scouted && left <= c.scoutMonths && left > 0) {
      this.scouted = true;
      const at = this.raidEntry(this.raidSide);
      if (at) this.scout = { side: this.raidSide, x: at[0], y: at[1], month: this.nextRaid };   // marked on the map and minimap
      this.events.push({ kind: 'scout', player: -1, x: at ? at[0] : 0, y: at ? at[1] : 0, side: this.raidSide,
        text: 'SCOUTS: raiders will come from the ' + this.raidSide.toUpperCase() + ' in ' + left + (left === 1 ? ' month' : ' months') });
    }
    if (this.month >= this.nextRaid) {
      this.spawnRaid(this.raidSide);
      this.nextRaid = this.month + Math.max(2, Math.round(c.everyMonths * (0.8 + 0.4 * this.rnd())));
      this.raidSide = null;
      this.scouted = this.warned = this.finalWarned = false;
    }
  };

  // Barracks: one weapon from a warehouse makes one soldier, who walks to a fort with room.
  P.trainSoldiers = function () {
    const a = this.cfg.army;
    const forts = this.forts();
    for (const f of forts) f.coming = 0;   // recount recruits on the way
    for (const wk of this.walkers.values()) if (wk.kind === 'recruit') { const f = this.buildings.get(wk.target); if (f) f.coming += wk.count; }
    for (const bk of this.buildings.values()) {
      if (bk.type !== 'barracks' || !bk.road || bk.burning || !(bk.staff > 0)) continue;
      const forts = this.forts().filter(f => f.owner === bk.owner && !f.burning)
        .map(f => ({ f, room: a.legion - f.soldiers - (f.reserve || 0) - f.coming }))
        .filter(o => o.room > 0)
        .sort((u, v) => u.f.soldiers + (u.f.reserve || 0) + u.f.coming - (v.f.soldiers + (v.f.reserve || 0) + v.f.coming));
      if (!forts.length) { bk.noFort = true; continue; }
      bk.noFort = false;
      let can = Math.floor(a.trainPerMonth * bk.staff * (bk.aura ? 1.5 : 1));
      const weapons = Math.floor(this.goodsFor(bk.owner, 'weapons'));
      bk.noWeapons = weapons < 1;
      can = Math.min(can, weapons);
      for (const { f, room } of forts) {
        const n = Math.min(can, room);
        if (n <= 0) continue;
        can -= n;
        this.spendGoods(bk.owner, 'weapons', n);
        this.players[bk.owner].stats.trained = (this.players[bk.owner].stats.trained || 0) + n;
        // Forts need no road: recruits march over open ground (like Caesar 3), then wait inside.
        const from = this.accessTiles(bk);
        const path = from.length ? this.landPath(from[0][0], from[0][1], f) : null;
        if (path && path.length) {
          f.coming += n;
          this.spawnWalker('recruit', bk.owner, bk, from[0][0], from[0][1], { path, target: f.id, count: n, offroad: true, unit: this.def(f.type).unit });
        } else if (f.legion) f.reserve = (f.reserve || 0) + n; else f.soldiers += n;
      }
    }
  };

  // Recruits reach their fort (or the fort is gone: they are lost).
  P.recruitArrives = function (wk) {
    const f = this.buildings.get(wk.target);
    if (!f || !FORTS.includes(f.type)) return;
    f.coming = Math.max(0, f.coming - wk.count);
    // The legion is out with its standard: new soldiers wait at the fort until it comes home.
    if (f.legion) f.reserve = Math.min(this.cfg.army.legion, (f.reserve || 0) + wk.count);
    else f.soldiers = Math.min(this.cfg.army.legion, f.soldiers + wk.count);
    this.events.push({ kind: 'recruits', player: f.owner, x: f.x, y: f.y, count: wk.count });
  };

  // A new raid walks in at the chosen side, at the edge tile nearest the things it wants to wreck.
  P.raidEntry = function (side, invasion) {
    const targets = [...this.buildings.values()].filter(b => this.raidWants(invasion ? { invasion: true } : null, b));
    if (!targets.length) return null;
    const cx = targets.reduce((t, b) => t + b.x, 0) / targets.length, cy = targets.reduce((t, b) => t + b.y, 0) / targets.length;
    const edge = [];
    if (side === 'west' || side === 'east') { const x = side === 'west' ? 0 : this.w - 1; for (let y = 0; y < this.h; y++) edge.push([x, y]); }
    else { const y = side === 'north' ? 0 : this.h - 1; for (let x = 0; x < this.w; x++) edge.push([x, y]); }
    const open = edge.filter(([x, y]) => this.outside[this.idx(x, y)]);
    if (!open.length) return null;
    open.sort((u, v) => Math.hypot(u[0] - cx, u[1] - cy) - Math.hypot(v[0] - cx, v[1] - cy));
    return open[0];
  };

  // A new raid walks in at the chosen side, at the edge tile nearest the things it wants to wreck
  // (where the scouts said, if they saw it coming).
  P.spawnRaid = function (side) {
    const c = this.cfg.raids;
    this.raidCount++;
    const sc = this.scout;
    this.scout = null;
    const at = sc && sc.side === side && this.outside[this.idx(sc.x, sc.y)] ? [sc.x, sc.y] : this.raidEntry(side);
    if (!at) return null;
    const [x, y] = at;
    const men = Math.min(c.maxSize, c.size + c.growth * (this.raidCount - 1));
    const r = { id: this.nextRaidId++, x, y, men, size: men, side, state: 'go', target: 0, path: null, acc: 0, wrecked: 0, t: 0 };
    this.raids.push(r);
    this.timeline.push({ month: this.month, player: -1, text: 'Raid ' + this.raidCount + ': ' + men + ' pikemen from the ' + side });
    this.events.push({ kind: 'raid', player: this.nearestOwner(x, y), x, y, side,
      text: 'RAID! ' + men + ' barbarian pikemen attack from the ' + side.toUpperCase() });
    return r;
  };

  // ------------------------------------------------ every walker step
  P.stepWar = function () {
    if (!this.raids) return;
    for (const r of this.raids) this.stepRaid(r);
    for (const f of this.forts()) this.stepLegion(f);
    if (this.rescue) this.stepRescue();
    this.fight();
    const before = this.raids.length;
    for (const r of this.raids) {
      if (r.men > 0.5 || r.beaten) continue;
      if (r.invasion) {
        r.beaten = true;
        this.winInvasion(this.rescue ? 'The Roman army destroyed the invaders!' : 'YOUR LEGIONS DESTROYED THE INVADERS!', r);
        continue;
      }
      r.beaten = true;
      this.raidsBeaten++;
      const who = this.forts().filter(f => f.legion && f.legion.raid === r.id).map(f => f.owner);
      const owner = who.length ? who[0] : this.nearestOwner(r.x, r.y);
      for (const o of new Set(who)) this.players[o].stats.raidsBeaten = (this.players[o].stats.raidsBeaten || 0) + 1;
      this.timeline.push({ month: this.month, player: owner, text: 'Legion beat raid ' + this.raidsBeaten });
      this.events.push({ kind: 'raidbeaten', player: owner, x: r.x, y: r.y, text: 'VICTORY! The legion destroyed the raiders' });
    }
    if (this.rescue && this.rescue.done && (!this.invasion || this.invasion.gone || this.invasion.beaten)) this.rescue = null;
    this.raids = this.raids.filter(r => !r.beaten && !r.gone);
    if (this.raids.length < before) for (const f of this.forts()) if (f.legion && !this.raids.some(r => r.id === f.legion.raid)) f.legion.raid = 0;
  };

  P.stepRaid = function (r) {
    const c = this.cfg.raids;
    r.t++;
    // A legion right beside them: they stand and fight (see fight()).
    const near = this.forts().map(f => f.legion).filter(l => l && l.men > 0);
    const melee = near.find(l => cheb(l.x, l.y, r.x, r.y) <= 1);
    r.melee = !!melee && !r.fleeing;
    if (r.melee) return;
    if (r.invasion && !r.fleeing && this.rescue && cheb(this.rescue.x, this.rescue.y, r.x, r.y) <= 1) { r.melee = true; return; }
    // Carts and traders caught by the raiders are lost.
    for (const wk of [...this.walkers.values()]) {
      if ((wk.kind === 'cart' || wk.kind === 'caravan') && cheb(wk.x, wk.y, r.x, r.y) <= 1) {
        this.walkers.delete(wk.id);
        const t = this.buildings.get(wk.target);
        if (t && wk.kind === 'cart' && t.inTransit !== undefined && wk.good === 'grain') t.inTransit = Math.max(0, t.inTransit - (wk.load || 0));
        if (this.stepCount - (this.cartLostAt || -99) > 40) {
          this.cartLostAt = this.stepCount;
          this.events.push({ kind: 'cartlost', player: wk.owner, x: wk.x, y: wk.y, text: 'Raiders seized a cart' });
        }
      }
    }
    // Wrecking a building.
    if (r.state === 'wreck') {
      const b = this.buildings.get(r.target);
      if (!this.raidWants(r, b)) { r.state = 'go'; r.target = 0; r.path = null; return; }
      if (b.hp == null) b.hp = b.maxHp = c.wreckHP * (this.def(b.type).wreckFactor || 1);   // the Senate takes longer
      b.hp -= r.invasion ? this.cfg.invasion.wreckPerStep : r.men * c.wreckRate;
      b.raided = this.stepCount;
      if (b.hp <= 0) {
        r.wrecked++;
        const st = this.players[b.owner] && this.players[b.owner].stats;
        if (st) st.raided = (st.raided || 0) + 1;
        this.burnDown(b, (r.invasion ? 'Invaders' : 'Raiders') + ' wrecked a ' + (this.def(b.type).name || b.type).toLowerCase());
        if (st) st.burnt--;   // counted as raided, not burnt
        r.state = !r.invasion && r.wrecked >= c.wreckMax ? 'leave' : 'go';
        if (r.invasion && r.wrecked >= this.cfg.invasion.rescueAfter) this.sendRescue();
        r.target = 0; r.path = null;
      }
      return;
    }
    // A javelin legion nearby: they charge it.
    const close = near.find(l => cheb(l.x, l.y, r.x, r.y) <= c.chargeRange);
    if (close && r.state !== 'leave' && !r.fleeing) {
      r.charging = true;
      r.path = this.searchPath(r.x, r.y, (x, y) => this.raiderOpen(x, y) || this.armyOpen(x, y), (x, y) => cheb(x, y, close.x, close.y) <= 1, 400);
    } else if (r.charging) { r.charging = false; r.path = null; }
    if (!r.path) this.planRaid(r);
    if (!r.path) return;
    // Prefects nearby get in their way.
    let speed = r.speed || c.speed;
    const slowed = [...this.walkers.values()].some(w => (w.kind === 'prefect' || w.kind === 'firefighter' || w.kind === 'fighter') && cheb(w.x, w.y, r.x, r.y) <= c.slowRange);
    if (slowed) speed *= c.prefectSlow;
    r.slowed = slowed;
    r.acc += speed;
    while (r.acc >= 1 && r.path) {
      r.acc -= 1;
      const next = r.path.shift();
      if (!next) { r.path = null; break; }
      if (!this.raiderOpen(next[0], next[1]) && !r.charging) { r.path = null; break; }   // a wall went up: find another way
      r.x = next[0]; r.y = next[1];
      if (r.path.length === 0) {
        r.path = null;
        if (r.charging) break;
        if (r.state === 'leave') { r.gone = true; if (!r.invasion) this.events.push({ kind: 'raidleft', player: -1, x: r.x, y: r.y, text: 'The raiders left the map' }); }
        else if (r.target) r.state = 'wreck';
        break;
      }
    }
  };

  // Pick the nearest farm, warehouse or prefecture they can reach; or head off the map.
  P.planRaid = function (r) {
    const c = this.cfg.raids;
    if (r.state === 'go' && (r.invasion || r.wrecked < c.wreckMax)) {
      let found = null;
      const path = this.searchPath(r.x, r.y, (x, y) => this.raiderOpen(x, y), (x, y) => {
        for (const [dx, dy] of DIRS) {
          const b = this.buildingAt(x + dx, y + dy);
          if (this.raidWants(r, b)) { found = b; return true; }
        }
        const b = this.buildingAt(x, y);
        if (this.raidWants(r, b)) { found = b; return true; }
        return false;
      });
      if (path && found) {
        r.target = found.id;
        if (path.length === 0) { r.state = 'wreck'; return; }
        r.path = path;
        return;
      }
    }
    if (r.invasion && !r.fleeing) {
      // Nothing left in reach (all walled in): they camp where they are; help comes in time.
      r.path = null; r.state = 'go'; r.target = 0; return;
    }
    r.state = 'leave'; r.target = 0;
    r.path = this.searchPath(r.x, r.y, (x, y) => this.raiderOpen(x, y), (x, y) => x === 0 || y === 0 || x === this.w - 1 || y === this.h - 1);
    if (!r.path || r.path.length === 0) { r.gone = true; r.path = null; }
  };

  // ------------------------------------------------ legions
  // A legion guards its post: the player's rally flag if there is one, else its fort.
  // Raiders that come within sight of the post (or the legion) are attacked; a raid
  // that runs too far from the post is let go, and the legion goes back.
  P.stepLegion = function (f) {
    const a = this.cfg.army, u = this.unitOf(f);
    if (f.burning) return;
    // Home (inside the fort): soldiers who waited there join the legion.
    if (!f.legion && f.reserve) { f.soldiers = Math.min(a.legion, f.soldiers + f.reserve); f.reserve = 0; }
    const flag = this.players[f.owner].rally;
    const post = flag ? [flag.x, flag.y] : this.fortTile(f);
    let L = f.legion;
    const raids = this.raids.filter(r => r.men > 0.5);
    const seen = (x, y) => raids.filter(r => Math.hypot(r.x - x, r.y - y) <= a.sight)
      .sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
    if (!L) {
      if (f.soldiers < a.minSoldiers) return;
      const home = this.fortTile(f);
      const spot = seen(home[0], home[1]);
      const bl = this.blockade && Math.hypot(this.blockade.x - home[0], this.blockade.y - home[1]) <= a.sight;
      if (!flag && !spot && !bl) return;
      L = f.legion = { x: home[0], y: home[1], raid: 0, path: null, acc: 0, t: 0, owner: f.owner, unit: this.def(f.type).unit, state: 'march' };
      this.events.push({ kind: 'legionout', player: f.owner, x: f.x, y: f.y,
        text: this.def(f.type).name.replace(' fort', '') + (spot ? ' legion attacks the raiders!' : !flag ? ' legion marches on the bandits!' : ' legion marches to the flag') });
    }
    L.men = f.soldiers;
    L.t++;
    // Who to fight: the raid it is on (unless it ran too far), else any raid in sight.
    let raid = raids.find(r => r.id === L.raid);
    if (raid && Math.hypot(raid.x - post[0], raid.y - post[1]) > a.sight * a.chaseFactor) raid = null;
    if (!raid) raid = seen(L.x, L.y) || seen(post[0], post[1]);
    if (raid) {
      if (L.raid !== raid.id) { L.raid = raid.id; L.path = null; }
      L.state = 'attack';
      const d = cheb(L.x, L.y, raid.x, raid.y);
      L.inRange = d <= u.range;
      if (L.inRange) { L.path = null; return; }   // in reach: fight() does the rest
      if (!L.path || L.t % 6 === 0) {
        L.path = this.searchPath(L.x, L.y, (x, y) => this.armyOpen(x, y), (x, y) => cheb(x, y, raid.x, raid.y) <= u.range);
      }
      this.moveLegion(L, u.speed);
      return;
    }
    // Bandits blocking a road near the post or the legion: march over and fight them.
    const bl = this.blockade;
    L.raid = 0; L.inRange = false;
    if (bl && (Math.hypot(bl.x - L.x, bl.y - L.y) <= a.sight || Math.hypot(bl.x - post[0], bl.y - post[1]) <= a.sight)) {
      L.state = 'bandits';
      if (cheb(L.x, L.y, bl.x, bl.y) <= 1) {
        L.path = null;
        if (this.stepCount % (this.cfg.bandits.fightEverySteps || 6) === 0) {
          bl.strength -= f.soldiers * a.banditHit;
          bl.hit = this.stepCount; L.fighting = this.stepCount; bl.legion = this.stepCount;
          if (bl.strength <= 0) this.clearBlockade(f.owner, 'The legion crushed the bandits! The road is open');
        }
        return;
      }
      if (!L.path || L.goal !== 'b' + bl.x + ',' + bl.y || L.t % 6 === 0) {
        L.goal = 'b' + bl.x + ',' + bl.y;
        L.path = this.searchPath(L.x, L.y, (x, y) => this.armyOpen(x, y), (x, y) => cheb(x, y, bl.x, bl.y) <= 1);
      }
      if (L.path) { this.moveLegion(L, u.speed); return; }
    }
    if (L.x === post[0] && L.y === post[1]) {
      L.state = 'guard'; L.path = null;
      if (!flag) f.legion = null;   // home: back inside the fort
      return;
    }
    if (L.state !== 'march' || !L.path || L.goal !== post[0] + ',' + post[1]) {
      L.state = 'march'; L.goal = post[0] + ',' + post[1];
      L.path = this.searchPath(L.x, L.y, (x, y) => this.armyOpen(x, y) || (x === post[0] && y === post[1]), (x, y) => x === post[0] && y === post[1]);
      if (!L.path) { L.state = 'guard'; if (!flag) f.legion = null; return; }
    }
    this.moveLegion(L, u.speed);
  };

  // Rally flag: the player's legions march to it and guard it. Same spot again = take it down.
  P.setRally = function (player, x, y) {
    const p = this.players[player];
    if (p.rally && p.rally.x === x && p.rally.y === y) { p.rally = null; return { ok: true, removed: true }; }
    // On one of your forts (or its drill square): every standard goes home to its fort.
    const fort = this.forts().find(f => f.owner === player && x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h);
    if (fort) { const had = !!p.rally; p.rally = null; return { ok: true, removed: true, home: true, had }; }
    if (!this.armyOpen(x, y)) return { ok: false, reason: 'Legions cannot stand there' };
    p.rally = { x, y };
    return { ok: true };
  };

  P.moveLegion = function (L, speed) {
    L.acc += speed;
    while (L.acc >= 1 && L.path) {
      L.acc -= 1;
      const next = L.path.shift();
      if (!next) { L.path = null; break; }
      L.x = next[0]; L.y = next[1];
      if (!L.path.length) { L.path = null; break; }
    }
    if (!L.path) L.acc = 0;
  };

  // The legion's place at home: the middle of the drill square in front of the fort.
  P.fortTile = function (f) { return [f.x + 1, f.y + Math.min(f.h - 2, 4)]; };

  // Every few steps legions in reach land their blows, and raiders hit back
  // at any legion right beside them (pikes hurt cavalry more than javelins).
  P.fight = function () {
    const c = this.cfg.raids, a = this.cfg.army;
    if (this.stepCount % c.fightEverySteps) return;
    for (const r of this.raids) {
      if (r.men <= 0.5) continue;
      const attackers = this.forts().filter(f => f.legion && f.soldiers > 0);
      let hurt = 0;
      const melee = [];
      for (const f of attackers) {
        const L = f.legion, u = this.unitOf(f), d = cheb(L.x, L.y, r.x, r.y);
        if (d > u.range) continue;
        hurt += f.soldiers * c.hit * (u.attack || 1) * (f.aura ? 1.25 : 1);
        L.fighting = this.stepCount;
        if (d <= 1) melee.push(f);
      }
      const R = this.rescue;
      if (r.invasion && R && !R.done && cheb(R.x, R.y, r.x, r.y) <= 1) {
        // The Roman army: far stronger, and it always wins.
        hurt += R.men * c.hit * this.cfg.invasion.rescueAttack;
        R.men = Math.max(R.size * 0.6, R.men - Math.min(r.men, this.cfg.invasion.front) * c.hit * 0.5);
        R.fighting = this.stepCount;
      }
      if (!hurt && !melee.length) continue;
      r.hit = this.stepCount;
      const blow = (r.invasion ? Math.min(r.men, this.cfg.invasion.front) : r.men) * c.hit;
      r.men = Math.max(0, r.men - hurt);
      if (r.invasion && !r.fleeing && R && R.fighting === this.stepCount && r.men > 0.5 && r.men < r.size * this.cfg.invasion.fleeAt) {
        // Beaten by the Roman army: the survivors run for the map edge.
        r.fleeing = true; r.state = 'leave'; r.melee = false; r.path = null; r.speed = this.cfg.invasion.fleeSpeed; r.target = 0;
        this.planRaid(r);
        this.winInvasion('The invaders FLEE! Rome is saved', r);
      }
      for (const f of melee) {
        f.soldiers = Math.max(0, f.soldiers - blow * this.unitOf(f).hurt / melee.length);
        const st = this.players[f.owner].stats;
        if (f.soldiers < 0.5) {
          f.soldiers = 0; f.legion = null;
          this.events.push({ kind: 'legionlost', player: f.owner, x: f.x, y: f.y, text: 'A legion was wiped out!' });
          if (st) st.lostLegions = (st.lostLegions || 0) + 1;
        }
      }
    }
  };

  // ------------------------------------------------ the great invasion (the end of the game)
  // At invasion.startPop people a huge army is sighted; months later it marches in and
  // wrecks any building outside the walls. Legions can fight it (in theory it can be beaten).
  // Once it has wrecked rescueAfter buildings (or camped long enough) a stronger Roman army
  // marches in, beats it, and it flees. Beating the invaders (either way) wins the game.
  P.tickInvasion = function () {
    const v = this.cfg.invasion;
    if (!v || this.invasionDone) return;
    if (!this.invasionAt) {
      if (this.totalPop < v.startPop) return;
      this.invasionAt = this.month + v.warnMonths;
      this.invasionSide = SIDES[Math.floor(this.rnd() * SIDES.length)];
      this.scout = null;
      this.timeline.push({ month: this.month, player: -1, text: 'A great army is coming' });
      this.events.push({ kind: 'invasionwarn', player: -1, x: 0, y: 0,
        text: 'A GREAT ARMY of ' + v.men.toLocaleString() + ' invaders marches on you! It arrives in about ' + v.warnMonths + ' months' });
      return;
    }
    const left = this.invasionAt - this.month;
    if (!this.invasion && left > 0) {
      const scouts = this.forts().some(f => f.type === 'fort_cav' && f.soldiers >= 1 && !f.burning);
      if (scouts && !this.scout) {
        const at = this.raidEntry(this.invasionSide, true);
        if (at) {
          this.scout = { side: this.invasionSide, x: at[0], y: at[1], month: this.invasionAt };
          this.events.push({ kind: 'scout', player: -1, x: at[0], y: at[1], side: this.invasionSide,
            text: 'SCOUTS: the great army will come from the ' + this.invasionSide.toUpperCase() + ' in ' + left + (left === 1 ? ' month' : ' months') });
        }
      }
      return;
    }
    if (!this.invasion) {
      const sc = this.scout;
      this.scout = null;
      const at = (sc && this.outside[this.idx(sc.x, sc.y)] ? [sc.x, sc.y] : null) || this.raidEntry(this.invasionSide, true) ||
        (this.invasionSide === 'east' ? [this.w - 1, this.mainRoadY] : [0, this.mainRoadY]);
      const r = { id: this.nextRaidId++, x: at[0], y: at[1], men: v.men, size: v.men, side: this.invasionSide, state: 'go', target: 0, path: null,
        acc: 0, wrecked: 0, t: 0, invasion: true, speed: v.speed, month: this.month };
      this.invasion = r;
      this.raids.push(r);
      this.timeline.push({ month: this.month, player: -1, text: 'INVASION: ' + v.men + ' invaders from the ' + this.invasionSide });
      this.events.push({ kind: 'invasion', player: this.nearestOwner(r.x, r.y), x: r.x, y: r.y, side: this.invasionSide,
        text: 'INVASION! ' + v.men.toLocaleString() + ' invaders attack from the ' + this.invasionSide.toUpperCase() });
      return;
    }
    // They camped behind walls with nothing to wreck: help comes anyway.
    if (!this.rescue && this.month - this.invasion.month >= v.rescueMonths) this.sendRescue();
  };

  // The friendly Roman army marches in from the map edge nearest the invaders.
  P.sendRescue = function () {
    const v = this.cfg.invasion, r = this.invasion;
    if (this.rescue || !r || r.beaten || r.gone) return;
    const path = this.searchPath(r.x, r.y, (x, y) => this.armyOpen(x, y), (x, y) => (x === 0 || y === 0 || x === this.w - 1 || y === this.h - 1) && cheb(x, y, r.x, r.y) > 6);
    const at = path && path.length ? path[path.length - 1] : (r.x < this.w / 2 ? [0, this.mainRoadY] : [this.w - 1, this.mainRoadY]);
    this.rescue = { x: at[0], y: at[1], men: v.rescueMen, size: v.rescueMen, path: null, acc: 0, t: 0 };
    this.timeline.push({ month: this.month, player: -1, text: 'The Roman army arrives' });
    this.events.push({ kind: 'rescue', player: -1, x: at[0], y: at[1], text: 'THE ROMAN ARMY ARRIVES! ' + v.rescueMen.toLocaleString() + ' legionaries march on the invaders' });
  };

  P.stepRescue = function () {
    const R = this.rescue, r = this.invasion, v = this.cfg.invasion;
    R.t++;
    if (!r || r.beaten || r.gone || r.fleeing) {
      R.done = true;
      return;
    }
    if (cheb(R.x, R.y, r.x, r.y) <= 1) { R.path = null; return; }   // fighting: see fight()
    if (!R.path || R.t % 6 === 0) R.path = this.searchPath(R.x, R.y, (x, y) => this.armyOpen(x, y) || this.raiderOpen(x, y), (x, y) => cheb(x, y, r.x, r.y) <= 1);
    if (!R.path) { R.x = r.x + (r.x > 0 ? -1 : 1); R.y = r.y; return; }   // can't find a way: they get there anyway
    this.moveLegion(R, v.rescueSpeed);
  };

  P.winInvasion = function (text, r) {
    if (this.invasionDone) return;
    this.invasionDone = true;
    this.timeline.push({ month: this.month, player: -1, text: 'The invaders are beaten' });
    this.events.push({ kind: 'invasionbeaten', player: -1, x: r.x, y: r.y, text });
    if (!this.endless) this.state = 'won';
  };

  // Soldiers drawn for a band of n men (looks only).
  Sim.figures = (n, per = 3, max = 12) => n <= 0 ? 0 : Math.max(1, Math.min(max, Math.ceil(n / per)));
  Sim.SIDES = SIDES;
  Sim.FORTS = FORTS;
})();
