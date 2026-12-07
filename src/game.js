// =====================================================================
//  CAESAR X - SCREEN, DRAWING AND CONTROLS
// ---------------------------------------------------------------------
//  Uses Phaser (a free game library) to draw the map and read the
//  keyboard. All game rules live in sim.js; all numbers in config.js.
// =====================================================================

(function () {
  const CFG = window.CONFIG;
  const T = CFG.map.tileSize;
  const MAP_W = CFG.map.width * T;
  const MAP_H = CFG.map.height * T;
  const TOP = 120;          // height of the top info bar
  const BOTTOM = 30;        // height of the bottom controls bar
  const WIDTH = MAP_W;
  const HEIGHT = TOP + MAP_H + BOTTOM;

  const TOOLS = ['house', 'road', 'farm', 'market', 'well', 'clear'];
  const TOOL_NAMES = { clear: 'Clear' };
  const FONT = '"Trebuchet MS", "Segoe UI", Arial, sans-serif';

  // Who presses what. event.code names, so it works on any keyboard layout.
  const CONTROLS = [
    {
      up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
      prev: ['KeyQ'], next: ['KeyE'], build: ['Space'],
      taxDown: ['KeyZ'], taxUp: ['KeyX'],
      tools: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'],
    },
    {
      up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
      prev: ['Comma', 'Numpad7'], next: ['Period', 'Numpad9'], build: ['Enter', 'NumpadEnter', 'Numpad0'],
      taxDown: ['BracketLeft', 'NumpadSubtract'], taxUp: ['BracketRight', 'NumpadAdd'],
      tools: ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6'],
    },
  ];

  const color = hex => Phaser.Display.Color.HexStringToColor(hex).color;
  const PCOL = CFG.players.map(p => color(p.color));
  const PHEX = CFG.players.map(p => p.color);

  const COLORS = {
    grass: [0x7da653, 0x79a24f, 0x82aa58, 0x7ba351],
    water: 0x3f7fb3, waterEdge: 0x5c98c6,
    tree: 0x2f6b2f, treeDark: 0x24552a, trunk: 0x5a4127,
    road: 0xcbb48c, roadEdge: 0xa8916b,
    tent: 0xe6d2a0, tentDark: 0xb89c62,
    hutWall: 0xb07d4f, hutRoof: 0x7a5032,
    villaWall: 0xf3ead8, villaRoof: 0xc0532f,
    field: 0xd9c25a, fieldLine: 0xb69d3a, fieldIdle: 0xa9a27a,
    stone: 0x9a968e, stoneDark: 0x6d6a64,
    bar: 0x1d1a17, barLine: 0x3a332b, ink: '#f4ecdc', dim: '#b8ab92', gold: '#f2c14e',
  };

  class MainScene extends Phaser.Scene {
    constructor() { super('main'); }

    create() {
      this.mode = 'title'; // 'title' | 'play' | 'help' | 'end'
      this.speed = 1;
      this.paused = false;
      this.held = new Set();
      this.newGame();

      this.terrainG = this.add.graphics();
      this.buildG = this.add.graphics();
      this.cursorG = this.add.graphics();
      this.walkers = this.add.layer();
      this.drawTerrain();
      this.makeHud();
      this.makeOverlay();

      this.input.keyboard.on('keydown', e => this.onKeyDown(e));
      this.input.keyboard.on('keyup', e => this.held.delete(e.code));
      // Stop the browser scrolling the page with the arrow keys and space.
      this.input.keyboard.addCapture('UP,DOWN,LEFT,RIGHT,SPACE,ENTER');
      this.game.events.on('blur', () => this.held.clear());

      this.showOverlay('title');
      this.redrawBuildings();
    }

    newGame() {
      this.sim = new Sim(CFG);
      this.monthClock = 0;
      this.playSeconds = 0;
      this.cursors = CFG.players.map((p, i) => ({
        x: p.startX, y: p.startY, tool: 0, nextMove: 0, lastBuilt: null,
      }));
      if (this.walkers) this.walkers.removeAll(true);
    }

    // ------------------------------------------------------------ input
    onKeyDown(e) {
      const code = e.code;
      if (e.repeat && this.held.has(code)) return;
      this.held.add(code);

      if (this.mode === 'title') {
        if (['Space', 'Enter', 'NumpadEnter'].includes(code)) this.startPlay();
        return;
      }
      if (this.mode === 'help') {
        if (['KeyH', 'Escape', 'Space', 'Enter', 'NumpadEnter'].includes(code)) this.startPlay();
        return;
      }
      if (this.mode === 'end') {
        if (code === 'KeyR') { this.newGame(); this.drawTerrain(); this.startPlay(); }
        return;
      }

      if (code === 'KeyH') { this.showOverlay('help'); return; }
      if (code === 'KeyP') { this.paused = !this.paused; return; }
      if (code === 'KeyF') { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1; return; }

      CONTROLS.forEach((c, i) => {
        const cur = this.cursors[i];
        const ti = c.tools.indexOf(code);
        if (ti >= 0) cur.tool = ti;
        if (c.prev.includes(code)) cur.tool = (cur.tool + TOOLS.length - 1) % TOOLS.length;
        if (c.next.includes(code)) cur.tool = (cur.tool + 1) % TOOLS.length;
        if (c.taxDown.includes(code)) this.changeTax(i, -1);
        if (c.taxUp.includes(code)) this.changeTax(i, +1);
        if (c.build.includes(code)) { cur.lastBuilt = null; this.useTool(i, true); }
        const dir = this.dirOf(c, code);
        if (dir) { this.moveCursor(i, dir[0], dir[1]); cur.nextMove = this.time.now + 200; }
      });
    }

    dirOf(c, code) {
      if (c.up.includes(code)) return [0, -1];
      if (c.down.includes(code)) return [0, 1];
      if (c.left.includes(code)) return [-1, 0];
      if (c.right.includes(code)) return [1, 0];
      return null;
    }

    isHeld(codes) { return codes.some(k => this.held.has(k)); }

    // Holding a direction keeps the cursor moving.
    handleHeldKeys(now) {
      CONTROLS.forEach((c, i) => {
        const cur = this.cursors[i];
        const dx = (this.isHeld(c.right) ? 1 : 0) - (this.isHeld(c.left) ? 1 : 0);
        const dy = (this.isHeld(c.down) ? 1 : 0) - (this.isHeld(c.up) ? 1 : 0);
        if ((dx || dy) && now >= cur.nextMove) {
          this.moveCursor(i, dx, dy);
          cur.nextMove = now + 65;
        }
      });
    }

    moveCursor(i, dx, dy) {
      const cur = this.cursors[i];
      cur.x = Phaser.Math.Clamp(cur.x + dx, 0, CFG.map.width - 1);
      cur.y = Phaser.Math.Clamp(cur.y + dy, 0, CFG.map.height - 1);
      // Holding the build key while moving builds a line (great for roads).
      if (this.isHeld(CONTROLS[i].build)) this.useTool(i, false);
    }

    footprint(i) {
      const cur = this.cursors[i];
      const type = TOOLS[cur.tool];
      const d = CFG.buildings[type] || { w: 1, h: 1 };
      return { type, x: cur.x - Math.floor((d.w - 1) / 2), y: cur.y - Math.floor((d.h - 1) / 2), w: d.w, h: d.h };
    }

    useTool(i, loud) {
      const f = this.footprint(i);
      const key = f.x + ',' + f.y;
      if (!loud && this.cursors[i].lastBuilt === key) return;
      this.cursors[i].lastBuilt = key;
      let r;
      if (f.type === 'clear') {
        r = this.sim.demolish(i, this.cursors[i].x, this.cursors[i].y);
        if (r.ok) this.float(i, 'Cleared', '#ddd');
      } else {
        r = this.sim.place(i, f.type, f.x, f.y);
        if (r.ok) this.float(i, '-' + CFG.buildings[f.type].cost, COLORS.gold);
      }
      if (r.ok) this.redrawBuildings();
      else if (loud || (r.reason || '').startsWith('Need')) this.float(i, r.reason, '#ff8a7a');
    }

    changeTax(i, delta) {
      const t = this.sim.setTax(i, this.sim.players[i].tax + delta);
      this.float(i, 'Tax ' + t + '%', '#fff');
    }

    // ------------------------------------------------------------ loop
    update(time, delta) {
      if (this.mode !== 'play') { this.drawCursors(); return; }
      this.handleHeldKeys(time);
      if (!this.paused) {
        const dt = (delta / 1000) * this.speed;
        this.playSeconds += dt;
        this.monthClock += dt;
        if (this.monthClock >= CFG.secondsPerMonth) {
          this.monthClock -= CFG.secondsPerMonth;
          this.sim.tickMonth();
          this.playEvents();
          this.redrawBuildings();
          if (this.sim.state !== 'playing') this.showOverlay('end');
        }
      }
      this.drawCursors();
      this.updateHud();
    }

    // Little dots walking in (settlers) or out (leavers).
    playEvents() {
      for (const ev of this.sim.events.splice(0)) {
        if (this.walkers.length > 120) continue;
        const hx = ev.x * T + T / 2, hy = TOP + ev.y * T + T / 2;
        const edges = [[0, hy], [MAP_W, hy], [hx, TOP], [hx, TOP + MAP_H]];
        const e = edges.sort((a, b) => Phaser.Math.Distance.Between(a[0], a[1], hx, hy) - Phaser.Math.Distance.Between(b[0], b[1], hx, hy))[0];
        const arrive = ev.kind === 'arrive';
        const dot = this.add.circle(arrive ? e[0] : hx, arrive ? e[1] : hy, 3, arrive ? PCOL[ev.player] : 0x555555);
        dot.setStrokeStyle(1, 0xffffff, 0.8);
        this.walkers.add(dot);
        const dist = Phaser.Math.Distance.Between(e[0], e[1], hx, hy);
        this.tweens.add({
          targets: dot, x: arrive ? hx : e[0], y: arrive ? hy : e[1],
          duration: Math.min(4000, 400 + dist * 6) / this.speed,
          onComplete: () => dot.destroy(),
        });
      }
    }

    // ------------------------------------------------------------ drawing
    drawTerrain() {
      const g = this.terrainG;
      g.clear();
      const { GRASS, WATER, TREE } = Sim.TERRAIN;
      for (let y = 0; y < CFG.map.height; y++) for (let x = 0; x < CFG.map.width; x++) {
        const px = x * T, py = TOP + y * T;
        const t = this.sim.terrainAt(x, y);
        g.fillStyle(COLORS.grass[(x * 7 + y * 13) % 4]);
        g.fillRect(px, py, T, T);
        if (t === WATER) {
          g.fillStyle(COLORS.water); g.fillRect(px, py, T, T);
          if ((x + y * 3) % 5 === 0) { g.fillStyle(COLORS.waterEdge); g.fillRect(px + 4, py + 8, 8, 2); }
        } else if (t === TREE) {
          g.fillStyle(COLORS.trunk); g.fillRect(px + T / 2 - 1, py + T * 0.6, 3, T * 0.35);
          g.fillStyle(COLORS.treeDark); g.fillCircle(px + T / 2 + 1, py + T * 0.45 + 1, T * 0.38);
          g.fillStyle(COLORS.tree); g.fillCircle(px + T / 2, py + T * 0.42, T * 0.36);
        }
      }
    }

    redrawBuildings() {
      const g = this.buildG;
      g.clear();
      for (const b of this.sim.buildings.values()) {
        const px = b.x * T, py = TOP + b.y * T, pw = b.w * T, ph = b.h * T;
        const own = PCOL[b.owner];
        if (b.type === 'road') {
          g.fillStyle(COLORS.roadEdge); g.fillRect(px, py, T, T);
          g.fillStyle(COLORS.road); g.fillRect(px + 1, py + 1, T - 2, T - 2);
          g.fillStyle(own, 0.55); g.fillRect(px + T / 2 - 2, py + T / 2 - 2, 4, 4);
          continue;
        }
        if (b.type === 'house') this.drawHouse(g, b, px, py);
        if (b.type === 'farm') {
          g.fillStyle(b.staff > 0 ? COLORS.field : COLORS.fieldIdle); g.fillRect(px + 1, py + 1, pw - 2, ph - 2);
          g.fillStyle(COLORS.fieldLine);
          for (let r = 1; r < b.h * 3; r++) g.fillRect(px + 3, py + r * (ph / (b.h * 3)), pw - 6, 1.5);
          g.fillStyle(0x8a5a35); g.fillRect(px + 3, py + 3, 10, 8); // farmhouse
          g.fillStyle(0x5e3b22); g.fillTriangle(px + 2, py + 4, px + 8, py - 1, px + 14, py + 4);
        }
        if (b.type === 'market') {
          g.fillStyle(0xe8dcc0); g.fillRect(px + 2, py + 2, pw - 4, ph - 4);
          for (let s = 0; s < 6; s++) {
            g.fillStyle(s % 2 ? 0xffffff : own);
            g.fillRect(px + 2 + s * ((pw - 4) / 6), py + 2, (pw - 4) / 6, ph * 0.38);
          }
          g.fillStyle(0xc49a3a); g.fillCircle(px + pw * 0.35, py + ph * 0.7, 4);
          g.fillStyle(0x7fae4a); g.fillCircle(px + pw * 0.65, py + ph * 0.7, 4);
        }
        if (b.type === 'well') {
          g.fillStyle(COLORS.stoneDark); g.fillCircle(px + T / 2, py + T / 2, T * 0.42);
          g.fillStyle(COLORS.stone); g.fillCircle(px + T / 2, py + T / 2, T * 0.36);
          g.fillStyle(COLORS.water); g.fillCircle(px + T / 2, py + T / 2, T * 0.2);
        }
        // Owner outline on everything except roads.
        g.lineStyle(2, own, 0.9); g.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
        // Red warning corner when the building has no road next to it.
        if (!b.road) { g.fillStyle(0xe02020); g.fillTriangle(px + pw - 9, py + 1, px + pw - 1, py + 1, px + pw - 1, py + 9); }
      }
    }

    drawHouse(g, b, px, py) {
      if (b.pop === 0 && b.level === 0) {
        // Empty plot waiting for settlers.
        g.fillStyle(0xcdbb90, 0.7); g.fillRect(px + 4, py + 4, T - 8, T - 8);
      } else if (b.level === 0) {
        g.fillStyle(COLORS.tentDark); g.fillTriangle(px + 2, py + T - 3, px + T / 2, py + 3, px + T - 2, py + T - 3);
        g.fillStyle(COLORS.tent); g.fillTriangle(px + 4, py + T - 3, px + T / 2, py + 5, px + T - 4, py + T - 3);
      } else if (b.level === 1) {
        g.fillStyle(COLORS.hutWall); g.fillRect(px + 3, py + 7, T - 6, T - 9);
        g.fillStyle(COLORS.hutRoof); g.fillRect(px + 2, py + 3, T - 4, 6);
      } else {
        g.fillStyle(COLORS.villaWall); g.fillRect(px + 2, py + 8, T - 4, T - 10);
        g.fillStyle(COLORS.villaRoof); g.fillTriangle(px + 1, py + 9, px + T / 2, py + 1, px + T - 1, py + 9);
        g.fillStyle(0x6b4a2e); g.fillRect(px + T / 2 - 2, py + T - 7, 4, 5);
      }
      // Little needs dots: blue = has water, yellow = fed.
      if (b.water) { g.fillStyle(0x4fb3ff); g.fillCircle(px + 4, py + 4, 2.2); }
      if (b.fed) { g.fillStyle(0xffd23f); g.fillCircle(px + 9, py + 4, 2.2); }
    }

    drawCursors() {
      const g = this.cursorG;
      g.clear();
      if (this.mode === 'title') return;
      this.cursors.forEach((cur, i) => {
        const f = this.footprint(i);
        const px = f.x * T, py = TOP + f.y * T;
        const col = PCOL[i];
        // Reach of wells and markets.
        const radius = f.type === 'well' || f.type === 'market' ? CFG.buildings[f.type].radius : 0;
        if (radius) {
          g.fillStyle(col, 0.12);
          g.fillRect(px - radius * T, py - radius * T, (f.w + radius * 2) * T, (f.h + radius * 2) * T);
        }
        if (f.type === 'clear') {
          const b = this.sim.buildingAt(cur.x, cur.y);
          const ok = b && b.owner === i;
          g.lineStyle(3, ok ? 0xff5050 : 0x777777, 1);
          g.lineBetween(cur.x * T + 4, TOP + cur.y * T + 4, cur.x * T + T - 4, TOP + cur.y * T + T - 4);
          g.lineBetween(cur.x * T + T - 4, TOP + cur.y * T + 4, cur.x * T + 4, TOP + cur.y * T + T - 4);
        } else {
          const ok = this.sim.canPlace(i, f.type, f.x, f.y).ok;
          g.fillStyle(ok ? 0x7dff7d : 0xff4d4d, 0.35);
          g.fillRect(px, py, f.w * T, f.h * T);
        }
        // Player-coloured frame that gently pulses.
        const pulse = 0.65 + 0.35 * Math.sin(this.time.now / 180 + i * 2);
        g.lineStyle(3, col, pulse);
        g.strokeRect(px - 2, py - 2, f.w * T + 4, f.h * T + 4);
        g.lineStyle(1, 0xffffff, pulse);
        g.strokeRect(px - 4, py - 4, f.w * T + 8, f.h * T + 8);
        this.cursorTags[i].setPosition(px + (f.w * T) / 2, py - 6);
      });
    }

    // ------------------------------------------------------------ HUD
    makeHud() {
      const g = this.add.graphics();
      g.fillStyle(COLORS.bar); g.fillRect(0, 0, WIDTH, TOP);
      g.fillRect(0, TOP + MAP_H, WIDTH, BOTTOM);
      g.lineStyle(2, COLORS.barLine); g.lineBetween(0, TOP - 1, WIDTH, TOP - 1);
      g.lineBetween(0, TOP + MAP_H + 1, WIDTH, TOP + MAP_H + 1);
      g.lineStyle(1, COLORS.barLine); g.lineBetween(460, 8, 460, TOP - 8); g.lineBetween(820, 8, 820, TOP - 8);

      const txt = (x, y, s, size, col, origin = 0) =>
        this.add.text(x, y, s, { fontFamily: FONT, fontSize: size + 'px', color: col }).setOrigin(origin, 0);

      this.panels = [0, 1].map(i => {
        const x = i === 0 ? 14 : 834;
        const p = {
          title: txt(x, 8, CFG.players[i].name.toUpperCase(), 15, PHEX[i]).setFontStyle('bold'),
          money: txt(x + 92, 8, '', 15, COLORS.gold),
          people: txt(x, 31, '', 14, COLORS.ink),
          mood: txt(x + 110, 31, '', 14, COLORS.ink),
          stats: txt(x, 51, '', 13, COLORS.dim),
          tools: TOOLS.map(() => txt(x, 73, '', 12, COLORS.dim).setPadding(4, 2, 4, 2)),
          info: txt(x, 99, '', 12, COLORS.dim),
        };
        return p;
      });

      this.center = {
        month: txt(640, 10, '', 13, COLORS.dim, 0.5),
        pop: txt(640, 32, '', 19, COLORS.ink, 0.5).setFontStyle('bold'),
        status: txt(640, 92, '', 12, COLORS.dim, 0.5),
      };
      this.progressG = this.add.graphics();

      txt(WIDTH / 2, TOP + MAP_H + 7,
        'P1: WASD move · Q/E or 1-6 tool · Space build (hold to drag) · Z/X tax      ' +
        'P2: Arrows move · ,/. or Num1-6 tool · Enter/Num0 build · [ ] or Num-/+ tax      ' +
        'H help · P pause · F speed', 12, COLORS.dim, 0.5);

      this.cursorTags = [0, 1].map(i => this.add.text(0, 0, 'P' + (i + 1), {
        fontFamily: FONT, fontSize: '12px', color: '#fff', backgroundColor: PHEX[i],
      }).setOrigin(0.5, 1).setPadding(3, 1, 3, 1).setDepth(5));
    }

    updateHud() {
      const sim = this.sim;
      sim.players.forEach((p, i) => {
        const P = this.panels[i];
        const sign = p.income >= 0 ? '+' : '';
        P.money.setText(Math.floor(p.money) + ' denarii  (' + sign + p.income.toFixed(1) + '/month)   Tax ' + p.tax + '%');
        P.money.setColor(p.money < 0 ? '#ff6b5e' : COLORS.gold);
        P.people.setText('People ' + p.pop);
        const happy = p.mood >= CFG.moodToArrive;
        P.mood.setText('Mood ' + Math.round(p.mood) + (p.moodReason === 'happy' ? '  (happy)' : '  - ' + p.moodReason));
        P.mood.setColor(happy ? '#9be07a' : p.mood < CFG.moodToLeave ? '#ff6b5e' : '#ffb347');
        P.stats.setText('Jobs filled ' + p.employed + ' of ' + p.jobs + '   ·   Workers ' + p.workforce +
          '   ·   Food in store ' + Math.floor(p.food));
        const cur = this.cursors[i];
        let tx = P.title.x;
        P.tools.forEach((t, k) => {
          const type = TOOLS[k];
          const name = TOOL_NAMES[type] || CFG.buildings[type].name;
          const cost = CFG.buildings[type] ? ' ' + CFG.buildings[type].cost : '';
          t.setText((k + 1) + ' ' + name + cost);
          const sel = k === cur.tool;
          t.setBackgroundColor(sel ? PHEX[i] : 'transparent').setColor(sel ? '#fff' : COLORS.dim);
          t.setX(tx); tx += t.width + 3;
        });
        P.info.setText(this.describe(i));
      });
      this.center.month.setText('Month ' + sim.month + '   ·   ' + this.clock(this.playSeconds));
      this.center.pop.setText('Population ' + sim.totalPop + ' / ' + CFG.winPopulation);
      const g = this.progressG;
      g.clear();
      g.fillStyle(0x3a332b); g.fillRoundedRect(490, 62, 300, 14, 6);
      const share = Math.min(1, sim.totalPop / CFG.winPopulation);
      const p1 = sim.players[0].pop / CFG.winPopulation, p2 = sim.players[1].pop / CFG.winPopulation;
      if (share > 0) {
        g.fillStyle(PCOL[0]); g.fillRect(492, 64, 296 * Math.min(p1, 1), 10);
        g.fillStyle(PCOL[1]); g.fillRect(492 + 296 * Math.min(p1, 1), 64, 296 * Math.min(p2, 1 - Math.min(p1, 1)), 10);
      }
      let status = [];
      if (this.paused) status.push('PAUSED (P)');
      if (this.speed > 1) status.push('Speed x' + this.speed + ' (F)');
      if (sim.brokeMonths > 0) status.push('Both in debt! ' + (CFG.brokeMonthsToLose - sim.brokeMonths) + ' months to ruin');
      this.center.status.setText(status.join('   ·   ') || 'Grow both cities together');
      this.center.status.setColor(sim.brokeMonths > 0 ? '#ff6b5e' : COLORS.dim);
    }

    // What is under the player's cursor, in plain words.
    describe(i) {
      const cur = this.cursors[i];
      const b = this.sim.buildingAt(cur.x, cur.y);
      if (!b) {
        const t = this.sim.terrainAt(cur.x, cur.y);
        if (t === Sim.TERRAIN.WATER) return 'Water - cannot build here';
        if (t === Sim.TERRAIN.TREE) return 'Trees - cannot build here';
        const tool = TOOLS[cur.tool];
        const hints = {
          house: 'House: needs a road next to it. Settlers move in when mood is 50+',
          road: 'Road: houses, farms and markets must touch one of YOUR roads',
          farm: 'Farm: grows food. Needs a road and workers',
          market: 'Market: feeds houses in the shaded area. Needs road + workers',
          well: 'Well: gives water to houses in the shaded area',
          clear: 'Clear: remove one of your own buildings',
        };
        return hints[tool];
      }
      const whose = b.owner === i ? '' : ' (' + CFG.players[b.owner].name + ')';
      const noRoad = b.road ? '' : '  -  NO ROAD!';
      if (b.type === 'house') {
        const L = CFG.houseLevels[b.level];
        let need = '';
        if (!b.road) need = 'needs a road';
        else if (!b.water) need = 'needs water (well) to grow';
        else if (!b.fed) need = b.level === 2 ? 'needs food to stay a villa' : 'needs food (market) to grow';
        else need = 'top level!';
        return L.name + whose + '  ' + b.pop + '/' + L.capacity + ' people  ·  water ' + (b.water ? 'yes' : 'no') +
          ' · food ' + (b.fed ? 'yes' : 'no') + '  ·  ' + need;
      }
      if (b.type === 'farm' || b.type === 'market') {
        const d = CFG.buildings[b.type];
        return d.name + whose + '  ·  workers ' + Math.round(b.workers) + '/' + d.workers + noRoad;
      }
      return CFG.buildings[b.type].name + whose + noRoad;
    }

    clock(s) {
      const m = Math.floor(s / 60), sec = Math.floor(s % 60);
      return m + ':' + String(sec).padStart(2, '0');
    }

    float(i, msg, col) {
      const cur = this.cursors[i];
      const t = this.add.text(cur.x * T + T / 2, TOP + cur.y * T - 14, msg, {
        fontFamily: FONT, fontSize: '13px', color: col, stroke: '#000', strokeThickness: 3,
      }).setOrigin(0.5, 1).setDepth(10);
      this.tweens.add({ targets: t, y: t.y - 22, alpha: 0, duration: 1100, onComplete: () => t.destroy() });
    }

    // ------------------------------------------------------------ overlays
    makeOverlay() {
      this.overlay = this.add.container(0, 0).setDepth(20);
      const shade = this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x120f0c, 0.82).setOrigin(0);
      this.ovTitle = this.add.text(WIDTH / 2, 120, '', { fontFamily: 'Georgia, serif', fontSize: '64px', color: '#f2c14e' }).setOrigin(0.5, 0);
      this.ovSub = this.add.text(WIDTH / 2, 200, '', { fontFamily: FONT, fontSize: '20px', color: COLORS.ink, align: 'center' }).setOrigin(0.5, 0);
      this.ovBody = this.add.text(WIDTH / 2, 290, '', {
        fontFamily: FONT, fontSize: '16px', color: COLORS.ink, align: 'left', lineSpacing: 6,
      }).setOrigin(0.5, 0);
      this.ovKey = this.add.text(WIDTH / 2, HEIGHT - 90, '', { fontFamily: FONT, fontSize: '20px', color: '#fff' }).setOrigin(0.5, 0);
      this.overlay.add([shade, this.ovTitle, this.ovSub, this.ovBody, this.ovKey]);
      this.tweens.add({ targets: this.ovKey, alpha: 0.35, yoyo: true, repeat: -1, duration: 700 });
    }

    showOverlay(kind) {
      this.mode = kind === 'end' ? 'end' : kind;
      this.overlay.setVisible(true);
      const howTo =
        'GOAL   Grow both cities to ' + CFG.winPopulation + ' people in total. You win or lose together.\n' +
        '            You lose if BOTH players stay in debt for ' + CFG.brokeMonthsToLose + ' months.\n\n' +
        'HOW     1. Pick a spot and lay a road.   2. Put houses next to it.   3. Settlers walk in.\n' +
        '            4. Farms and markets give jobs.   5. Wells (water) turn tents into huts.\n' +
        '            6. Markets (food) turn huts into villas.   Low tax = happier people, less money.\n\n' +
        'PLAYER 1        WASD move  ·  Q / E or 1-6 pick building  ·  Space build  ·  Z / X tax\n' +
        'PLAYER 2        Arrows move  ·  , / . or Numpad 1-6 pick  ·  Enter or Numpad 0 build  ·  [ / ] or Numpad - / + tax\n' +
        'BOTH              Hold build while moving to draw roads  ·  H help  ·  P pause  ·  F speed';
      if (kind === 'title') {
        this.ovTitle.setText('CAESAR X');
        this.ovSub.setText('Two governors. One map. Build Rome together.');
        this.ovBody.setText(howTo);
        this.ovKey.setText('Click the game once, then press Space or Enter to start');
      } else if (kind === 'help') {
        this.ovTitle.setText('Paused');
        this.ovSub.setText('');
        this.ovBody.setText(howTo);
        this.ovKey.setText('Press H to carry on');
      } else {
        const won = this.sim.state === 'won';
        this.ovTitle.setText(won ? 'VICTORY' : 'DEFEAT');
        this.ovSub.setText(won
          ? 'Your cities reached ' + this.sim.totalPop + ' people in ' + this.clock(this.playSeconds) + ' (' + this.sim.month + ' months).'
          : 'Both treasuries ran dry. The cities fell into ruin after ' + this.sim.month + ' months.');
        this.ovBody.setText(this.sim.players.map(p => p.name + ':  ' + p.pop + ' people,  ' + Math.floor(p.money) + ' denarii').join('\n'));
        this.ovKey.setText('Press R to play again');
      }
    }

    startPlay() {
      this.mode = 'play';
      this.overlay.setVisible(false);
      this.held.clear();
      this.redrawBuildings();
    }
  }

  window.addEventListener('load', () => {
    new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      width: WIDTH,
      height: HEIGHT,
      backgroundColor: '#1d1a17',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [MainScene],
    });
  });
})();
