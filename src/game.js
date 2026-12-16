// =====================================================================
//  CIVITAS: TWO HILLS OF ROME - SCREEN, DRAWING AND CONTROLS
// ---------------------------------------------------------------------
//  Uses Phaser (a free game library) to draw the map and read the
//  keyboard. All game rules live in sim.js; all numbers in config.js;
//  all pictures in assets/sprites.js (made by tools/make_sprites.py).
//
//  The map is a square grid turned slightly (20 degrees) and seen from
//  above at an angle. Map x runs right (a little down), map y runs down
//  (a little left), so W/up moves the cursor up the screen.
// =====================================================================

(function () {
  const CFG = window.CONFIG;
  const SPR = window.SPRITES;
  const T = window.SPRITE_TILE.size;                      // tile edge in pixels
  const ANG = window.SPRITE_TILE.angle * Math.PI / 180;   // how far the grid is turned
  const SQ = window.SPRITE_TILE.squash;                   // vertical squash of the ground
  const CA = Math.cos(ANG), SA = Math.sin(ANG);
  const MW = CFG.map.width, MH = CFG.map.height;

  const WIDTH = 1280;
  const TOP = 120;          // height of the top info bar
  const BOTTOM = 30;        // height of the bottom controls bar
  const VIEW_H = 720;       // height of the map view
  const HEIGHT = TOP + VIEW_H + BOTTOM;

  // World (map) size in pixels, with room above for tall buildings.
  const PAD = 160;
  const OX = MH * SA * T + PAD;
  const OY = PAD;
  const WORLD_W = (MW * CA + MH * SA) * T + PAD * 2;
  const WORLD_H = (MW * SA + MH * CA) * T * SQ + PAD * 2;

  // Screen position of a map point (x, y), where (x, y) is a tile's top corner.
  const iso = (x, y) => ({ x: OX + (x * CA - y * SA) * T, y: OY + (x * SA + y * CA) * T * SQ });
  // Drawing order: things nearer the bottom of the screen are drawn on top.
  const depthAt = (x, y) => 10 + (x * SA + y * CA) * 40;
  const isoC = (x, y, w = 1, h = 1) => iso(x + w / 2, y + h / 2);

  // Keys 1-8 pick TOOLS[0..7]; 9 and 0 step through their groups.
  const TOOLS = ['clear', 'road', 'house', 'farm', 'market', 'prefecture', 'well', 'warehouse', 'quarry', 'senate', 'wharf', 'smithery', 'mine', 'tradepost', 'port',
    'wall', 'barracks', 'fort_jav', 'fort_cav', 'fort_sco'];
  const SHORT = { house: 'House', road: 'Road', farm: 'Farm', market: 'Market', prefecture: 'Prefect', well: 'Well', clear: 'Clear', tradepost: 'Trade',
    quarry: 'Quarry', mine: 'Mine', warehouse: 'Store', senate: 'Senate', wharf: 'Wharf', smithery: 'Smithery', port: 'Port',
    wall: 'Wall', barracks: 'Barracks', fort_jav: 'Javelins', fort_cav: 'Cavalry', fort_sco: 'Scorpions' };
  // Pressing a key again steps through its group: 4 = farm / wharf, 9 = quarry / mine / smithery,
  // 0 = the one-of-a-kind buildings: Senate / trading post / the port.
  const GROUP4 = [TOOLS.indexOf('farm'), TOOLS.indexOf('wharf')];
  // 6 = defence: prefecture / wall (on a road: gatehouse) / barracks / javelin fort / cavalry fort.
  const GROUP6 = ['prefecture', 'wall', 'barracks', 'fort_jav', 'fort_cav', 'fort_sco'].map(t => TOOLS.indexOf(t));
  const ARMY_TOOLS = ['wall', 'barracks', 'fort_jav', 'fort_cav', 'fort_sco'];
  const FORT_TYPES = ['fort_jav', 'fort_cav', 'fort_sco'];
  const ROMAN_NUM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const GROUP9 = [TOOLS.indexOf('quarry'), TOOLS.indexOf('mine'), TOOLS.indexOf('smithery')];
  const GROUP0 = [TOOLS.indexOf('senate'), TOOLS.indexOf('tradepost'), TOOLS.indexOf('port')];
  const INDUSTRY = ['quarry', 'mine', 'warehouse', 'smithery'];
  const GOOD_COL = { stone: 0xe4ddd0, iron: 0xc0603a, tools: 0x9a6a3e, weapons: 0xb8322a, grain: 0xffd23f, fish: 0x7cc4f0 };
  const HOUSE_ART = ['tent', 'hovel', 'house', 'villa'];
  // Scorpion pictures by grid direction: e (+x) is scorpion0, the others scorpion_w0 / _s0 / _n0.
  const gridFace = d => !d || (Math.abs(d[0]) < 1e-6 && Math.abs(d[1]) < 1e-6) ? 'e'
    : Math.abs(d[0]) >= Math.abs(d[1]) ? (d[0] >= 0 ? 'e' : 'w') : (d[1] >= 0 ? 's' : 'n');
  const scoKey = (base, d, f) => { const fc = gridFace(d); return base + (fc === 'e' ? '' : '_' + fc) + f; };
  // Soldiers, elephants and carts are drawn on the grid in the same 4 facings.
  // A kind is drawn by grid facing only when the sprite set has its other facings (the pixel art has
  // side / up / down people, the V3 art 4 grid facings).
  const GRID_KINDS = new Set(['prefect', 'settler', 'firefighter', 'bandit', 'roman', 'scorpion', 'legion', 'rider', 'raider', 'carth', 'elephant', 'cart', 'caravan', 'baggage', 'stonecart', 'ironcart', 'fishcart', 'toolscart', 'weaponscart'].filter(k => SPR[k + '_w0']));
  // Shown bigger than drawn (Warren 2026-12-16): people at a legionary's size, carts filling the road, elephants 1.5x.
  const UNIT_SCALE = CFG.unitScale || {};
  const UNIT_KEY = /^([a-z]+?)(?:_[wsn])?[ud]?\d+$/;
  const unitScale = key => { const m = UNIT_KEY.exec(key); return (m && UNIT_SCALE[m[1]]) || 1; };
  const GRID_KEY = /^(prefect|settler|firefighter|bandit|roman|romanhit|scorpion|scorpionhit|legion|legionthrow|rider|riderhit|raider|raiderhit|carth|carthhit|elephant|elephanthit|cart|caravan|baggage|stonecart|ironcart|fishcart|toolscart|weaponscart)(\d)$/;
  // Pictures for the build bar.
  const ICON_ART = { clear: 'tree1', road: 'road10', house: 'house', wall: 'wall10' };
  const BAYS = [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]];   // warehouse bays (the gatehouse is 0,0)
  // Detailed summary: one graph page per thing, after the totals + timeline page.
  const SUMMARY_PAGES = [['people', 'People'], ['money', 'Denarii'], ['grain', 'Grain stored'], ['fish', 'Fish stored'],
    ['stone', 'Stone'], ['iron', 'Iron'], ['tools', 'Tools'], ['weapons', 'Weapons']];
  const FONT = '"Trebuchet MS", "Segoe UI", Arial, sans-serif';

  // Who presses what. event.code names, so it works on any keyboard layout.
  // On the turned grid: up = up (a little right), left = left (a little up), and so on.
  const CONTROLS = [
    {
      up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
      prev: ['KeyQ'], next: ['KeyE'], build: ['Space'],
      jumpOther: ['KeyZ'], jumpSenate: ['KeyX'],   // Z: to the other player · X: to the newest alert (again = older ones)
      rally: ['KeyR'],                             // plant / take down your legions' rally flag
      tools: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'],
      group: ['Digit9'], senate: ['Digit0'],
    },
    {
      up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
      prev: ['Comma', 'NumpadDivide'], next: ['Period', 'NumpadMultiply'], build: ['Enter', 'NumpadEnter'],
      jumpOther: ['BracketLeft', 'NumpadSubtract'], jumpSenate: ['BracketRight', 'NumpadAdd'],
      rally: ['Slash', 'Quote'],
      tools: ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5', 'Numpad6', 'Numpad7', 'Numpad8'],
      group: ['Numpad9'], senate: ['Numpad0', 'NumpadDecimal'],   // Numpad 0 = Senate / trade / port, like key 0 for player 1
    },
  ];

  const color = hex => Phaser.Display.Color.HexStringToColor(hex).color;
  const PCOL = CFG.players.map(p => color(p.color));
  // The population that brings the end: the invasion (full game) or the win (tutorial).
  const goalOf = cfg => cfg.invasion ? cfg.invasion.startPop : cfg.winPopulation;
  // Tutorial map: one step at a time. done(sim) says when a step is finished (either player counts).
  const own = (sim, type, ok) => [...sim.buildings.values()].some(b => b.type === type && b.owner >= 0 && !b.main && (!ok || ok(b)));
  // Tutorial map steps: picture, key, one line, and what "Good! Now we're going to ..." says next.
  const NEXT_TO_ROAD = 'This one must sit right next to a road.';
  const TUTORIAL = [
    { pic: 'road5', key: '2', next: 'build a road', text: 'Build a road off the main road. Hold Space to drag it along.', done: s => own(s, 'road') },
    { pic: 'tent', key: '3', next: 'mark out houses', text: 'Houses can be up to 2 tiles away from a road. Most other buildings must touch a road (wells don\'t need one).', done: s => own(s, 'house') },
    { pic: 'well', key: '7', next: 'build a well', text: 'Tents need water: build a well close by.', done: s => own(s, 'well') },
    { pic: 'farm', key: '4', next: 'plant a farm', text: 'Grow grain: a farm needs at least one square on fertile land (gold outline).', sub: NEXT_TO_ROAD, pic2: 'fertile_sample', pic2label: 'fertile land', hint: ['FERTILE', 'FERTILE LAND'], done: s => own(s, 'farm') },
    { pic: 'market', key: '5', next: 'build a market', text: 'Build markets near your houses: they hand out the farm\'s grain to houses close by road.', sub: NEXT_TO_ROAD, done: s => own(s, 'market') },
    { pic: 'prefecture', key: '6', next: 'build a prefecture', text: 'FIRE! A house is burning. Build a prefecture near it: prefects bring water from a well and put fires out.', fire: true, done: s => own(s, 'prefecture') },
    { pic: 'hovel', key: '', next: 'grow a Hovel', text: 'Wait: a tent with water and grain grows into a Hovel (II).', done: s => own(s, 'house', b => b.level >= 1) },
    { pic: 'warehouse', key: '8', next: 'build a store', text: 'Build a store (warehouse) near markets and farms: it keeps spare food and hands out goods needed nearby.', sub: 'Stores send goods to each other on fast carts, any distance.', done: s => own(s, 'warehouse') },
    { pic: 'wharf', key: '4 4', next: 'catch fish', text: 'Fish: a wharf on the shore. Houses (III) need grain AND fish.', done: s => own(s, 'wharf') },
    { pic: 'quarry', key: '9', next: 'dig for stone', text: 'A quarry touching grey rocks (in gold) gives stone for your Senate (and walls in the full game).', sub: 'Quarries and mines only work with a store (warehouse) within 5 road tiles.', pic2: 'rock0', pic2label: 'grey rocks', hint: ['ROCK', 'GREY ROCKS'], done: s => own(s, 'quarry') },
    { pic: 'mine', key: '9 9', next: 'dig for iron', text: 'An iron mine sits on rusty ore (in gold). Iron is the raw material for the smithery.', sub: 'It needs a store within 5 road tiles too: build one nearby.', pic2: 'ore0', pic2label: 'iron ore', hint: ['ORE', 'IRON ORE'], done: s => own(s, 'mine') },
    { pic: 'smithery', key: '9 9 9', next: 'build a smithery', text: 'A smithery turns iron into tools (farms grow 50% more) and weapons for soldiers.', sub: 'Build it within 10 road tiles of a store with iron.', done: s => own(s, 'smithery') },
    { pic: 'senate', key: '0', next: 'build your Senate', text: 'Your Senate, in the middle of town, boosts everything in its gold circle: tax, mood, house levels, farm and quarry output.', sub: 'Two players: let both Senates\' circles touch to LINK the cities, sharing prefects, water, markets and stores.', soloSub: '', done: s => own(s, 'senate') },
    { pic: 'tradepost', key: '0 0', next: 'start trading', text: 'A trading post near your store: traders ride the main road to both players\' posts and sell each one grain and fish.', sub: 'Markets near the post fetch that food for their houses. Once both cities have a post, both earn money every month (more the further apart).', solo: 'A trading post near your store: traders pay you, and sell it grain and fish.', soloSub: 'Markets near the post fetch that food for their houses.', done: s => own(s, 'tradepost') },
    { pic: 'port', key: '0 0 0', next: 'build the port', text: 'Optional: the port at the gold PORT SITE sells spare goods.', done: s => own(s, 'port') || s.totalPop >= 1200 },
  ];
  const LEGION_PER = 6;   // soldiers per figure drawn in a legion (16 figures = a full 96)
  const PHEX = CFG.players.map(p => p.color);
  const COLORS = { bar: 0x1d1a17, barLine: 0x3a332b, ink: '#f4ecdc', dim: '#b8ab92', gold: '#f2c14e', reach: 0xfff3a0 };

  // Unit gallery (title menu): what each page shows.
  const GALLERY_PAGES = ['People', 'Soldiers', 'Battles', 'Carts & horses'];
  const A = CFG.army, SIDE_ONLY = 'Front/back: side view (as in game)';
  const GALLERY_CARDS = {
    'People': [
      { name: 'Prefect', side: 'Your city', walk: 'prefect', grid: true, stats: 'Walks the roads · halves fire risk · slows raiders', scale: 3 },
      { name: 'Prefect with water', side: 'Your city', walk: 'firefighter', grid: true, stats: 'Fetches a bucket from a well and ends a fire', scale: 3 },
      { name: 'Settler', side: 'Your city', walk: 'settler', grid: true, stats: 'Walks in along the main road to a house', scale: 3 },
      { name: 'Prefects vs bandits', side: 'Your city', walk: 'prefect', grid: true, stats: 'Band together at a roadblock · weapons double their blows', scale: 3,
        acts: [{ label: 'fight', key: 'fighter', rate: 120 }, { label: 'dance', key: 'dance', hop: true }] },
      { name: 'Bandit', side: 'Enemy', walk: 'bandit', grid: true, stats: 'Blocks busy roads out in the wild · stops carts and traders', scale: 3 },
    ],
    'Soldiers': [
      { name: 'Javelin thrower', side: 'Your legion', walk: 'legion', grid: true, stats: 'Speed ' + A.javelin.speed + ' · range ' + A.javelin.range + ' · attack ' + A.javelin.attack + ' · pikes hurt x' + A.javelin.hurt, scale: 2,
        acts: [{ label: 'throw', key: 'legionthrow', rate: 120 }, { label: 'cheer', key: 'legioncheer', hop: true }] },
      { name: 'Cavalry', side: 'Your legion', walk: 'rider', grid: true, stats: 'Speed ' + A.cavalry.speed + ' · range ' + A.cavalry.range + ' · attack ' + A.cavalry.attack + ' · pikes hurt x' + A.cavalry.hurt, scale: 1.6, rate: 90,
        acts: [{ label: 'fight', key: 'riderhit' }] },
      { name: 'Scorpion', side: 'Your legion', walk: 'scorpion', grid: true, stats: 'Speed ' + A.scorpion.speed + ' · range ' + A.scorpion.range + ' · attack ' + A.scorpion.attack + ' · x' + A.scorpion.elephants + ' vs elephants', scale: 1,
        acts: [{ label: 'fire', key: 'scorpionhit', rate: 120 }] },
      { name: 'Legionary', side: 'Rome', walk: 'roman', grid: true, stats: 'Rome\'s rescue army · holds the line, never breaks', scale: 2,
        acts: [{ label: 'fight', key: 'romanhit' }, { label: 'cheer', key: 'legioncheer', hop: true }] },
      { name: 'Pikeman raider', side: 'Enemy', walk: 'raider', grid: true, stats: 'Raids of ' + CFG.raids.size + '-' + CFG.raids.maxSize + ' · wreck farms, warehouses, prefectures', scale: 2,
        acts: [{ label: 'fight', key: 'raiderhit' }] },
      { name: 'Carthaginian', side: 'Enemy', walk: 'carth', grid: true, stats: 'The great invasion: ' + (CFG.invasion ? CFG.invasion.men : 2000) + ' men in ' + (CFG.invasion ? CFG.invasion.columns : 7) + ' columns', scale: 2,
        acts: [{ label: 'fight', key: 'carthhit' }] },
      { name: 'War elephant', side: 'Enemy', walk: 'elephant', grid: true, stats: 'Leads each column · charges a band now and then, men fly', scale: 1, rate: 170,
        acts: [{ label: 'fight', key: 'elephanthit', rate: 170 }] },
    ],
    'Carts & horses': [
      { name: 'Farm & food cart (grain)', side: 'Your city', walk: 'cart', grid: true, rate: 90, stats: 'Farm to market, market to market, warehouse', scale: 1.7 },
      { name: 'Fish cart', side: 'Your city', walk: 'fishcart', grid: true, rate: 90, stats: 'Wharf to market or warehouse', scale: 1.7 },
      { name: 'Stone cart', side: 'Your city', walk: 'stonecart', grid: true, rate: 90, stats: 'Quarry to warehouse, warehouse to warehouse', scale: 1.7 },
      { name: 'Iron cart', side: 'Your city', walk: 'ironcart', grid: true, rate: 90, stats: 'Mine to warehouse, on to the smithery', scale: 1.7 },
      { name: 'Tools cart', side: 'Your city', walk: 'toolscart', grid: true, rate: 90, stats: 'Smithery to warehouse, on to farms', scale: 1.7 },
      { name: 'Weapons cart', side: 'Your city', walk: 'weaponscart', grid: true, rate: 90, stats: 'Smithery to warehouse, on to the barracks', scale: 1.7 },
      { name: 'Settlers\' baggage cart', side: 'Your city', walk: 'baggage', grid: true, rate: 90, stats: 'New families off the road, straight to a house', scale: 1.7 },
      { name: 'Trade caravan', side: 'Traders', walk: 'caravan', grid: true, rate: 90, stats: 'Rides the main road, stops at each trading post', scale: 1.7 },
      { name: 'Cavalry horse', side: 'Your legion', walk: 'rider', grid: true, rate: 90, stats: 'Fast · scouts mark where raids come in', scale: 1.4 },
      { name: 'Trading post horse & cart', side: 'Your city', walk: 'tradepost', stats: 'Part of the trading post building (stands still)', scale: 1, still: true, one: true },
    ],
  };
  const GALLERY_BATTLES = [
    { id: 'jav', name: 'Javelins vs pikemen', text: 'Volleys arc over and stick in the ground; pikemen flinch' },
    { id: 'cav', name: 'Cavalry vs raiders', text: 'Gallop in, fight hand to hand, wheel away' },
    { id: 'sco', name: 'Scorpion vs elephant', text: 'Bolt hits the ground: dust ring, smoke, scorch mark' },
    { id: 'ele', name: 'Elephant charge', text: 'Men knocked flying, then they get up and close ranks' },
    { id: 'ban', name: 'Prefects vs bandits', text: 'Fight at the roadblock, bandits run, prefects dance' },
    { id: 'flee', name: 'Carthage flees', text: 'They break and fan out toward their edge; the legion cheers' },
  ];

  // A little hash so tile pictures vary but never flicker.
  const pick = (x, y, n) => ((x * 73856093) ^ (y * 19349663)) >>> 0 % n;
  const vary = (x, y, n) => (((x * 7 + y * 13) ^ (x * y)) >>> 0) % n;

  class MainScene extends Phaser.Scene {
    constructor() { super('main'); }

    preload() {
      // Pictures are built into the page (no files to fetch), so this works offline too.
      this.load.imageLoadType = 'HTMLImageElement';
      for (const [key, s] of Object.entries(SPR)) this.load.image(key, s.src);
    }

    create() {
      this.mode = 'title'; // 'title' | 'play' | 'help' | 'end'
      this.speed = 1;
      this.paused = false;
      this.autoCam = true;
      this.held = new Set();
      this.fireFrame = 0;

      // Two cameras: one for the map (zooms and moves), one for the info bars (fixed).
      this.world = this.add.layer();
      this.ui = this.add.layer();
      this.cameras.main.setViewport(0, TOP, WIDTH, VIEW_H).setBackgroundColor('#20262a');
      // Player 2's half of the split screen (added before the info-bar camera so it draws underneath).
      this.camB = this.cameras.add(0, TOP, WIDTH, VIEW_H).setBackgroundColor('#20262a').setVisible(false);
      this.maskG = this.make.graphics({}, false);
      this.camB.setMask(this.maskG.createGeometryMask());
      this.uiCam = this.cameras.add(0, 0, WIDTH, HEIGHT);
      this.cameras.main.ignore(this.ui);
      this.camB.ignore(this.ui);
      this.uiCam.ignore(this.world);
      this.fitZoom = Math.min(WIDTH / WORLD_W, VIEW_H / WORLD_H);

      this.newGame();
      this.makeHud();
      this.makeOverlay();

      this.input.keyboard.on('keydown', e => this.onKeyDown(e));
      this.input.keyboard.on('keyup', e => this.held.delete(e.code));
      // Stop the browser scrolling the page with the arrow keys and space.
      this.input.keyboard.addCapture('UP,DOWN,LEFT,RIGHT,SPACE,ENTER');
      this.game.events.on('blur', () => this.held.clear());
      this.time.addEvent({ delay: 220, loop: true, callback: () => { this.fireFrame ^= 1; this.refreshFireFrames(); } });

      this.showOverlay('title');
      this.cameras.main.setZoom(this.fitZoom).centerOn(WORLD_W / 2, WORLD_H / 2);
    }

    w(obj) { this.world.add(obj); return obj; }

    newGame() {
      if (this.world) this.world.removeAll(true);
      // Pictures made on the fly belong to the old world: forget them so they are made again.
      this.harbourImg = this.harbourG = this.harbourLabel = this.shipImg = this.shipImgs = null;
      this.banditG = this.banditShow = this.lastFightSpots = null;
      this.fishG = this.flocks = null;
      this.warG = this.wallG = this.scoutLabel = this.fxLow = null; this.shots = []; this.impacts = []; this.shotNext = new Map();
      this.warG = this.wallG = this.scoutLabel = null; this.wallKey = ''; this.warImgs = new Map(); this.flagImgs = [];
      // Secret test mode (type CAESAR on the title screen) uses the old, easy fires.
      let cfg = this.testMode ? Object.assign({}, CFG, { fire: Object.assign({}, CFG.fire, CFG.testModeFire) }) : CFG;
      // RAIN cheat (title screen): fires start less often (they still destroy what they hit).
      if (this.rain) cfg = Object.assign({}, cfg, { fire: Object.assign({}, cfg.fire, { riskFactor: (cfg.fire.riskFactor || 1) * CFG.rainFireFactor }) });
      // Map 1 (title screen): the tutorial. No walls, army, bandits, raids or invasion; win at 1,500.
      if (this.mapKind === 'tutorial') {
        const T = CFG.tutorial;
        cfg = Object.assign({}, cfg, { tutorialMap: true, invasion: null, winPopulation: T.winPopulation, noBuild: T.noBuild,
          raids: Object.assign({}, CFG.raids, { off: true }), bandits: Object.assign({}, CFG.bandits, { off: true }) });
      }
      // One player (title screen P): only Player 1's city; both key sets move Player 1.
      if (this.solo) cfg = Object.assign({}, cfg, { solo: true });
      this.sim = new Sim(cfg);
      this.tutStep = 0; this.tutFireDone = false;
      window.caesarScene = this;   // handy for debugging in the browser console
      this.playSeconds = 0;
      this.peakMood = this.sim.players.map(p => p.mood);
      this.reachCache = [null, null];
      this.linkCache = [null, null];
      const st = this.sim.cursorStarts || CFG.players.map(p => ({ x: p.startX, y: p.startY }));
      this.cursors = CFG.players.map((p, i) => ({ x: st[i].x, y: st[i].y, tool: TOOLS.indexOf('house'), nextMove: 0, lastBuilt: null }));
      this.sprites = new Map();     // building id -> image
      this.walkerSprites = new Map(); // walker id -> image
      this.bayImages = new Map();     // warehouse id -> goods images in its bays
      this.boatImages = new Map();    // wharf id -> its fishing boat
      this.roadImages = [];
      this.roadVersionDrawn = -1;
      this.trees = new Map();       // tile index -> tree image

      this.drawTerrain();
      this.ownerG = this.w(this.add.graphics()).setDepth(3);
      this.reachG = this.w(this.add.graphics()).setDepth(4);
      this.markG = this.w(this.add.graphics()).setDepth(900000);
      this.topG = this.w(this.add.graphics()).setDepth(900001);
      // Every-well water areas, one set per player, so each shows only in that player's own view.
      this.wellG = [0, 1].map(() => this.w(this.add.graphics()).setDepth(4));
      this.wellTop = [0, 1].map(() => this.w(this.add.graphics()).setDepth(900001));
      this.ghosts = [0, 1].map(() => this.w(this.add.image(0, 0, 'tent')).setAlpha(0.6).setVisible(false).setDepth(800000));
      this.cursorTags = [0, 1].map(i => this.w(this.add.text(0, 0, 'P' + (i + 1), {
        fontFamily: FONT, fontSize: '22px', color: '#fff', backgroundColor: PHEX[i],
      }).setOrigin(0.5, 1).setPadding(5, 2, 5, 2).setDepth(900002)));
      if (this.solo) this.cursorTags[1].setVisible(false);
      this.redrawBuildings();
      this.camPts = null;
      this.drawMinimapTerrain();
    }

    // ------------------------------------------------------------ input
    onKeyDown(e) {
      const code = e.code;
      if (e.repeat && this.held.has(code)) return;
      this.held.add(code);

      if (code === 'KeyM') { this.toggleMusic(); return; }
      const UP = ['KeyW', 'ArrowUp'], DOWN = ['KeyS', 'ArrowDown'], PICK = ['Space', 'Enter', 'NumpadEnter'];

      if (this.mode === 'title') {
        // Cheats are typed letters (CAESAR, GOLD, RAIN). A letter that carries on a cheat word does not move the menu.
        let inCheat = false;
        if (/^Key[A-Z]$/.test(code)) {
          this.typed = ((this.typed || '') + code[3]).slice(-8);
          inCheat = ['CAESAR', 'GOLD', 'RAIN'].some(w => { for (let n = 2; n <= w.length; n++) if (this.typed.endsWith(w.slice(0, n))) return true; return false; });
          if (this.typed.endsWith('CAESAR')) {
            this.typed = '';
            this.testMode = !this.testMode;
            this.newGame();
            this.showOverlay('title', this.menuSel);
            this.toast(this.testMode ? 'Secret test mode ON: easy fires' : 'Test mode off');
            return;
          }
          // Typing GOLD gives both players endless money (on or off).
          if (this.typed.endsWith('GOLD')) {
            this.typed = '';
            this.midas = !this.midas;
            this.showOverlay('title', this.menuSel);
            this.toast(this.midas ? 'GOLD cheat ON: endless money' : 'Endless money off');
            return;
          }
          // Typing RAIN: low fire risk (on or off).
          if (this.typed.endsWith('RAIN')) {
            this.typed = '';
            this.rain = !this.rain;
            this.newGame();
            this.showOverlay('title', this.menuSel);
            this.toast(this.rain ? 'RAIN cheat ON: low fire risk' : 'Low fire risk off');
            return;
          }
        }
        if (inCheat) return;
        const items = this.menuItems(), it = items[this.menuSel];
        if (UP.includes(code)) this.menuSel = (this.menuSel + items.length - 1) % items.length;
        else if (DOWN.includes(code)) this.menuSel = (this.menuSel + 1) % items.length;
        else if (['KeyA', 'ArrowLeft'].includes(code) && it.side) { it.side(-1); return; }
        else if (['KeyD', 'ArrowRight'].includes(code) && it.side) { it.side(1); return; }
        else if (PICK.includes(code)) { it.act(); return; }
        else return;
        this.drawMenu();
        return;
      }
      if (this.mode === 'gallery') { this.galleryKey(code); return; }
      if (this.mode === 'inspect') {
        // Looking round the finished map: move the cursors and the camera, nothing else.
        if (code === 'Escape') { this.showOverlay('end'); return; }
        if (code === 'KeyC') { this.autoCam = !this.autoCam; return; }
        if (code === 'KeyV') { this.zoomOut = !this.zoomOut; return; }
        CONTROLS.forEach((c, i0) => {
          const i = this.solo ? 0 : i0;
          const dir = this.dirOf(c, code);
          if (dir) { this.moveCursor(i, dir[0], dir[1]); this.cursors[i].nextMove = this.time.now + 200; }
        });
        return;
      }
      if (this.mode === 'summary') {
        const pages = SUMMARY_PAGES.length + 1;
        if (['KeyA', 'ArrowLeft', 'KeyQ', 'Comma'].includes(code)) this.showSummary((this.summaryPage + pages - 1) % pages);
        else if (['KeyD', 'ArrowRight', 'KeyE', 'Period'].includes(code)) this.showSummary((this.summaryPage + 1) % pages);
        else if (['Escape', 'Backspace', ...PICK].includes(code)) this.showOverlay('end');
        return;
      }
      if (this.mode === 'help') {
        if (['KeyH', 'Escape', ...PICK].includes(code)) {
          if (this.helpFrom === 'title') this.showOverlay('title', this.titleSel);
          else if (this.helpFrom === 'menu') this.showOverlay('menu'); else this.startPlay();
        }
        return;
      }
      if (this.mode === 'menu' || this.mode === 'end') {
        const items = this.menuItems();
        if (UP.includes(code)) this.menuSel = (this.menuSel + items.length - 1) % items.length;
        else if (DOWN.includes(code)) this.menuSel = (this.menuSel + 1) % items.length;
        else if (PICK.includes(code)) { items[this.menuSel].act(); return; }
        else if (code === 'Escape') {
          if (this.confirming) { this.confirming = null; this.menuSel = 0; }
          else if (this.mode === 'menu') { this.startPlay(); return; }
        } else if (code === 'KeyR' && this.mode === 'end') { this.restart(); return; }
        this.drawMenu();
        return;
      }

      if (code === 'Escape') { this.showOverlay('menu'); return; }
      if (code === 'KeyH') { this.helpFrom = null; this.showOverlay('help'); return; }
      if (code === 'KeyP') { this.paused = !this.paused; return; }
      if (code === 'KeyF') { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1; return; }
      if (code === 'KeyC') { this.autoCam = !this.autoCam; return; }
      if (code === 'KeyV') { this.zoomOut = !this.zoomOut; this.toast(this.zoomOut ? 'Zoomed out (V)' : 'Zoomed in (V)'); return; }

      CONTROLS.forEach((c, i0) => {
        const i = this.solo ? 0 : i0;   // one player: either key set works
        const cur = this.cursors[i];
        const ti = c.tools.indexOf(code);
        if (ti === GROUP4[0] && GROUP4.includes(cur.tool)) cur.tool = GROUP4[(GROUP4.indexOf(cur.tool) + 1) % GROUP4.length];
        else if (ti === GROUP6[0] && GROUP6.includes(cur.tool)) cur.tool = GROUP6[(GROUP6.indexOf(cur.tool) + 1) % GROUP6.length];
        else if (ti >= 0) cur.tool = ti;
        if (c.senate.includes(code)) cur.tool = GROUP0[(GROUP0.indexOf(cur.tool) + 1) % GROUP0.length];   // 0 again = trading post, then port
        if (c.group.includes(code)) {
          const g = GROUP9.indexOf(cur.tool);
          cur.tool = GROUP9[(g + 1) % GROUP9.length];   // 9 again = next one in the group
        }
        if (c.prev.includes(code)) cur.tool = (cur.tool + TOOLS.length - 1) % TOOLS.length;
        if (c.next.includes(code)) cur.tool = (cur.tool + 1) % TOOLS.length;
        // Tutorial: skip the buildings this map doesn't have.
        const nb = this.sim.cfg.noBuild || [];
        for (let n = 0; n < TOOLS.length && nb.includes(TOOLS[cur.tool]); n++)
          cur.tool = GROUP6.includes(cur.tool) ? GROUP6[0] : (cur.tool + (c.prev.includes(code) ? TOOLS.length - 1 : 1)) % TOOLS.length;
        // The start-of-game House tool doesn't count: well areas show only once a player picks a tool.
        if (ti >= 0 || c.senate.includes(code) || c.group.includes(code) || c.prev.includes(code) || c.next.includes(code)) cur.picked = true;
        if (c.jumpOther.includes(code) && !this.solo) this.jumpTo(i, 'other');
        if (c.jumpSenate.includes(code)) this.jumpTo(i, 'alert');
        if (c.rally.includes(code)) {
          const r = this.sim.setRally(i, cur.x, cur.y);
          const has = this.sim.forts().some(f => f.owner === i);
          this.float(i, !r.ok ? r.reason : r.home ? 'Standards home: every legion returns to its fort' : r.removed ? 'Legion ' + ROMAN_NUM[r.n] + ' standard down: back to its fort' : 'Legion ' + ROMAN_NUM[r.n] + ' (' + SHORT[r.fort.type] + ') marches here - R again for the next', r.ok ? '#fff' : '#ff8a7a');
        }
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
      CONTROLS.forEach((c, i0) => {
        const i = this.solo ? 0 : i0;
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
      cur.x = Phaser.Math.Clamp(cur.x + dx, 0, MW - 1);
      cur.y = Phaser.Math.Clamp(cur.y + dy, 0, MH - 1);
      // Holding the build key while moving builds a line (great for roads).
      if (this.mode === 'play' && (this.isHeld(CONTROLS[i].build) || (this.solo && this.isHeld(CONTROLS[1].build)))) this.useTool(i, false);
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
        if (r.ok && r.tree) {
          const k = this.sim.idx(r.x, r.y);
          if (this.trees.has(k)) { this.trees.get(k).destroy(); this.trees.delete(k); }
          this.drawMinimapTerrain();
          this.float(i, '-' + CFG.treeClearCost, COLORS.gold);
        } else if (r.ok) this.float(i, 'Cleared', '#ddd');
      } else {
        r = this.sim.place(i, f.type, f.x, f.y);
        if (r.ok && r.gate) this.float(i, 'Gatehouse', '#fff');
        else if (r.ok) this.float(i, '-' + CFG.buildings[f.type].cost, COLORS.gold);
      }
      if (r.ok) this.redrawBuildings();
      else if (loud || /^(Need|Ordered|Stone)/.test(r.reason || '')) this.float(i, r.reason, '#ff8a7a');
    }

    // Jump the cursor to the other player's cursor, or to your Senate (no Senate yet: the middle of your city).
    jumpTo(i, where) {
      const cur = this.cursors[i];
      let x, y, label;
      if (where === 'other') { const o = this.cursors[1 - i]; x = o.x; y = o.y; label = 'To ' + CFG.players[1 - i].name; }
      else if (where === 'alert') {
        // Newest alert first; pressing again within 5 seconds steps to older ones.
        const list = (this.alerts || []).filter(a => a.player < 0 || a.player === i || a.shared);
        if (!list.length) { this.float(i, 'No alerts', '#ddd'); return; }
        const now = this.time.now;
        cur.alertK = now - (cur.alertAt || -1e9) < 5000 ? (cur.alertK + 1) % list.length : 0;
        cur.alertAt = now;
        const a = list[cur.alertK];
        x = a.x; y = a.y; label = a.label + ' (' + (cur.alertK + 1) + '/' + list.length + ')';
      }
      else {
        const s = this.sim.senateOf(i);
        if (s) { x = s.x + 1; y = s.y + 1; label = 'To your Senate'; }
        else {
          const mine = [...this.sim.buildings.values()].filter(b => b.owner === i && b.type !== 'road');
          if (!mine.length) { this.float(i, 'No Senate or buildings yet', '#ff8a7a'); return; }
          x = Math.round(mine.reduce((t, b) => t + b.x, 0) / mine.length);
          y = Math.round(mine.reduce((t, b) => t + b.y, 0) / mine.length);
          label = 'No Senate yet: to your city';
        }
      }
      cur.x = Math.max(0, Math.min(MW - 1, x)); cur.y = Math.max(0, Math.min(MH - 1, y));
      cur.lastBuilt = null;
      this.float(i, label, '#fff');
    }

    changeTax(i, delta) {
      const t = this.sim.setTax(i, this.sim.players[i].tax + delta);
      this.float(i, 'Tax ' + t + '%', '#fff');
    }

    // ------------------------------------------------------------ loop
    update(time, delta) {
      this.updateCamera(delta);
      if (this.midas && this.sim) this.sim.players.forEach(p => { p.money = Math.max(p.money, 99999); });
      if (this.mode === 'inspect') {
        this.handleHeldKeys(time);
        this.drawWalkers(); this.drawBoats(); this.drawPort(); this.drawBandits(); this.drawWar(); this.drawBirds(delta); this.drawCursors(); this.updateHud(); this.drawMinimapTop();
        return;
      }
      if (this.mode === 'gallery') { this.updateGallery(delta); return; }
      if (this.mode !== 'play') { this.drawWalkers(); return; }
      this.handleHeldKeys(time);
      if (!this.paused) {
        const dt = Math.min(0.25, delta / 1000) * this.speed;
        this.playSeconds += dt;
        const before = this.sim.buildings.size;
        const monthEnded = this.sim.advance(dt);
        this.playEvents();
        if (monthEnded || before !== this.sim.buildings.size) this.redrawBuildings();
        this.sim.players.forEach((p, i) => { this.peakMood[i] = Math.max(this.peakMood[i], p.mood); });
        if (this.sim.state !== 'playing') {
          this.showOverlay('end');
          if (this.sim.state === 'won' && window.CaesarMusic) CaesarMusic.fanfare();
        }
      }
      this.drawWalkers();
      if (this.sim) { this.drawBoats(); this.drawPort(); this.drawBandits(); this.drawWar(); }
      this.drawBirds(delta);
      this.drawCursors();
      this.updateHud();
      this.drawMinimapTop();
    }

    // Lego-style split screen. Each player has a camera at one fixed zoom.
    // When the two cursors are close, both cameras show the same view (it looks
    // like one screen). When they move apart, the screen splits along a line
    // at right angles to the line between the players, so each player's half
    // faces the other player. C switches to the whole map.
    updateCamera(delta) {
      const C = CFG.camera, camA = this.cameras.main, camB = this.camB;
      const k = 1 - Math.pow(1 - C.smoothing, delta / 16.7);
      const whole = !this.autoCam || (this.mode !== 'play' && this.mode !== 'inspect');
      const zoomTo = whole ? this.fitZoom : this.zoomOut ? (C.farZoom || 0.55) : C.zoom;
      const z = Math.abs(zoomTo - camA.zoom) < 0.001 ? zoomTo : camA.zoom + (zoomTo - camA.zoom) * k;
      camA.setZoom(z); camB.setZoom(z);
      if (whole) {
        this.camPts = null;
        camA.centerOn(WORLD_W / 2, WORLD_H / 2);
        camB.setVisible(false);
        this.split = false;
        this.dividerG.clear();
        return;
      }
      // Smoothed screen spots of the two cursors (world pixels).
      const target = this.cursors.map(c0 => { const c = this.solo ? this.cursors[0] : c0; const p = isoC(c.x, c.y); return { x: p.x, y: p.y - 20 }; });
      if (!this.camPts) this.camPts = target.map(p => ({ x: p.x, y: p.y }));
      this.camPts.forEach((p, i) => { p.x += (target[i].x - p.x) * k; p.y += (target[i].y - p.y) * k; });
      const [a, b] = this.camPts;
      const dx = (b.x - a.x) * z, dy = (b.y - a.y) * z;   // on-screen gap between the players
      const len = Math.hypot(dx, dy) || 1, nx = dx / len, ny = dy / len;
      // How far from the middle a player sits once split: the middle of their half.
      const R = 1 / Math.hypot(nx / (WIDTH / 4), ny / (VIEW_H / 4));
      this.split = len / 2 > R;
      if (!this.split) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        camA.centerOn(mx, my); camB.setVisible(false);
        this.dividerG.clear();
        return;
      }
      camA.centerOn(a.x + nx * R / z, a.y + ny * R / z);
      camB.centerOn(b.x - nx * R / z, b.y - ny * R / z).setVisible(true);
      // Player 2's camera only shows on their side of the line.
      const cx = WIDTH / 2, cy = TOP + VIEW_H / 2, L = 3000, tx = -ny, ty = nx;
      const m = this.maskG;
      m.clear(); m.fillStyle(0xffffff);
      m.fillPoints([
        { x: cx + tx * L, y: cy + ty * L }, { x: cx + tx * L + nx * L, y: cy + ty * L + ny * L },
        { x: cx - tx * L + nx * L, y: cy - ty * L + ny * L }, { x: cx - tx * L, y: cy - ty * L },
      ], true);
      const g = this.dividerG;
      g.clear();
      g.lineStyle(6, 0x1d1a17, 1); g.lineBetween(cx - tx * L, cy - ty * L, cx + tx * L, cy + ty * L);
      g.lineStyle(2, 0xf2c14e, 1); g.lineBetween(cx - tx * L, cy - ty * L, cx + tx * L, cy + ty * L);
    }

    // People leaving (grey dots) and fire alerts.
    // Remember where alerts happened, newest first (X / ] jump there).
    noteAlert(ev, label) {
      if (!ev || (!ev.x && !ev.y)) return;
      this.alerts = (this.alerts || []).filter(a => Math.abs(a.x - ev.x) + Math.abs(a.y - ev.y) > 2 || a.label !== label);
      this.alerts.unshift({ x: ev.x, y: ev.y, label, player: ev.player == null ? -1 : ev.player, shared: ['RAID', 'Scouts', 'Bandits', 'INVASION', 'Roman army'].includes(label) });
      this.alerts.length = Math.min(this.alerts.length, 5);
    }

    playEvents() {
      const ALERT = { invasion: 'INVASION', rescue: 'Roman army', rescuecoming: 'Roman army', fire: 'Fire', blockade: 'Bandits', raid: 'RAID', scout: 'Scouts', foodlow: 'Food low', legionlost: 'Legion lost', heatwave: 'Heat wave', cartlost: 'Cart lost' };
      for (const ev of this.sim.events.splice(0)) {
        const c = isoC(ev.x, ev.y);
        if (ALERT[ev.kind] && !(ev.kind === 'fire' && /destroyed|wrecked/i.test(ev.text || '') && !/Raiders|Invaders/.test(ev.text || ''))) this.noteAlert(ev, ev.kind === 'fire' && /Raiders|Invaders/.test(ev.text || '') ? 'Raid damage' : ALERT[ev.kind]);
        if (ev.kind === 'raidsoon' && ev.located) this.noteAlert(ev, 'Scouts');
        if (ev.kind === 'fire') { this.floatAt(c.x, c.y - 70, ev.text, '#ff9a3c'); continue; }
        if (ev.kind === 'foodlow') { this.floatAt(c.x, c.y - 70, ev.text, '#ffd23f', 16); this.toast(CFG.players[ev.player].name + ': ' + ev.text); continue; }
        if (ev.kind === 'saved') { this.floatAt(c.x, c.y - 70, ev.text, '#7cc4f0'); continue; }
        if (ev.kind === 'sold') { this.floatAt(c.x, c.y - 80, '+' + ev.count, COLORS.gold, 18); continue; }
        if (ev.kind === 'bought') { this.floatAt(c.x, c.y - 80, ev.text, '#e4ddd0', 14); continue; }
        if (ev.kind === 'blockade') { this.floatAt(c.x, c.y - 60, 'BANDITS!', '#ff6a5a', 20); this.toast(ev.text + '  (X / ])', 10000, '#2a2430ee', 'banditicon'); continue; }
        if (ev.kind === 'banditsactive') { this.toast(ev.text, 10000, '#2a2430ee', 'banditicon'); continue; }
        if (ev.kind === 'heatwave') { this.floatAt(c.x, c.y - 70, 'HEAT WAVE!', '#ff9a3c', 22); this.toast(ev.text, 6000, '#a8431add'); continue; }
        if (ev.kind === 'invasionwarn') { this.toast(ev.text, 12000, '#7a1410ee', 'raidicon'); continue; }
        if (ev.kind === 'invasion') { this.floatAt(c.x, c.y - 40, 'INVASION!', '#ff6a5a', 30); this.toast(ev.text + '  (X / ])', 12000, '#7a1410ee', 'raidicon'); continue; }
        if (ev.kind === 'rescuecoming') { this.floatAt(c.x, c.y - 40, "ROME'S ARMY COMES HERE", COLORS.gold, 24); this.toast(ev.text + '  (X / ])', 12000, '#6a4a10ee', 'eagleicon'); continue; }
        if (ev.kind === 'invasionfled') { this.floatAt(c.x, c.y - 60, 'CARTHAGE FLEES!', COLORS.gold, 30); this.toast(ev.text, 8000, '#6a4a10ee', 'eagleicon'); continue; }
        if (ev.kind === 'rescue') { this.floatAt(c.x, c.y - 40, 'ROME IS HERE!', COLORS.gold, 28); this.toast(ev.text + '  (X / ])', 10000, '#6a4a10ee', 'eagleicon'); continue; }
        if (ev.kind === 'invasionbeaten') { this.floatAt(c.x, c.y - 60, 'VICTORY!', COLORS.gold, 30); this.toast(ev.text, 6000, '#6a4a10ee'); continue; }
        if (ev.kind === 'raidwarn') { this.toast(ev.text, 10000, '#7a1410ee', 'raidicon'); continue; }
        if (ev.kind === 'raidsoon') { this.toast(ev.text + (ev.located ? '  (X / ])' : ''), 10000, '#7a1410ee', 'raidicon'); continue; }
        if (ev.kind === 'scout') { this.floatAt(c.x, c.y - 40, 'RAID COMING HERE', '#ff6a5a', 22); this.toast(ev.text + '  (X / ])', 10000, '#7a1410ee', 'raidicon'); continue; }
        if (ev.kind === 'raid') { this.floatAt(c.x, c.y - 40, 'RAIDERS!', '#ff6a5a', 24); this.toast(ev.text + '  (X / ])', 10000, '#7a1410ee', 'raidicon'); continue; }
        if (ev.kind === 'raidbeaten') { this.floatAt(c.x, c.y - 60, 'VICTORY!', COLORS.gold, 24); this.toast(ev.text, 4500, '#6a4a10dd'); continue; }
        if (ev.kind === 'raidleft') { this.toast(ev.text, 3000); continue; }
        if (ev.kind === 'legionout') { this.floatAt(c.x, c.y - 70, ev.text, '#ffd23f', 16); continue; }
        if (ev.kind === 'legionlost') { this.floatAt(c.x, c.y - 70, ev.text, '#ff6a5a', 20); this.toast(CFG.players[ev.player].name + ': ' + ev.text, 4000, '#7a1410dd'); continue; }
        if (ev.kind === 'recruits') { this.floatAt(c.x, c.y - 60, '+' + ev.count + ' soldiers', '#ffd23f', 16); continue; }
        if (ev.kind === 'cartlost') { this.floatAt(c.x, c.y - 40, ev.text, '#ff6a5a', 16); continue; }
        if (ev.kind === 'walled' || ev.kind === 'unwalled') { this.floatAt(c.x, c.y - 90, ev.text, ev.kind === 'walled' ? '#9be07a' : '#ffb347', 16); continue; }
        if (ev.kind === 'fled') { this.floatAt(c.x, c.y - 60, 'Bandits fled!', COLORS.gold, 20); this.toast(ev.text, 4000); continue; }
        if (ev.kind === 'linked' || ev.kind === 'unlinked') {
          for (let k = 0; k < 2; k++) { const s = this.sim.senateOf(k); if (s) { const sc = isoC(s.x, s.y, s.w, s.h); this.floatAt(sc.x, sc.y - 90, ev.text, '#ffd23f', 16); } }
          continue;
        }
        // Settlers (green) or a family moving house (light blue) arriving at a home.
        if (ev.kind === 'arrive') { this.floatAt(c.x, c.y - 50, '+' + ev.count, ev.moving ? '#9fd8ff' : '#9be07a', 18); continue; }
        if (ev.kind !== 'leave' || this.leavers > 40) continue;
        const edge = ev.x < MW / 2 ? iso(-2, ev.y + 0.5) : iso(MW + 2, ev.y + 0.5);
        const dot = this.w(this.add.image(c.x, c.y, 'settler0')).setOrigin(0.5, 0.9).setTint(0x888888).setDepth(700000);
        this.leavers = (this.leavers || 0) + 1;
        this.tweens.add({
          targets: dot, x: edge.x, y: edge.y, alpha: 0.2, duration: 3500 / this.speed,
          onComplete: () => { dot.destroy(); this.leavers--; },
        });
      }
    }

    // ------------------------------------------------------------ drawing
    place(img, key, x, y) {
      const s = SPR[key];
      const p = iso(x, y);
      img.setTexture(key).setPosition(p.x, p.y).setOrigin(s.ax / img.width, s.ay / img.height).setScale(unitScale(key));
      return img;
    }

    // Grass, soil, water, rock and the main road never change, so they are drawn once.
    drawTerrain() {
      const sim = this.sim;
      // 1) The ground is painted pixel by pixel (src/terrain.js) at half size and shown
      //    at 2x, in several smaller pictures because some graphics cards can't hold
      //    one picture as big as the whole map.
      const g = TerrainPainter.paint(sim, { T, CA, SA, SQ, OX, OY, width: WORLD_W, height: WORLD_H, rocks: false });
      const CH = 1024;
      this.groundKeys = this.groundKeys || [];
      for (const k of this.groundKeys) if (this.textures.exists(k)) this.textures.remove(k);
      this.groundKeys = [];
      for (let cy = 0; cy < g.h; cy += CH) for (let cx = 0; cx < g.w; cx += CH) {
        const w = Math.min(CH + 2, g.w - cx), h = Math.min(CH + 2, g.h - cy);   // +2 px overlap: no seams
        const key = 'ground_' + cx + '_' + cy;
        const tex = this.textures.createCanvas(key, w, h);
        const img = tex.context.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          const from = ((cy + y) * g.w + cx) * 4;
          img.data.set(g.data.subarray(from, from + w * 4), y * w * 4);
        }
        tex.context.putImageData(img, 0, 0);
        tex.refresh();
        tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
        this.groundKeys.push(key);
        this.w(this.add.image(cx * 2, cy * 2, key).setOrigin(0).setScale(2).setDepth(0));
      }
      // A sample of fertile land, cut from the painted ground, for the tutorial's farm step.
      this.makeFertileSample(g);
      // 2) The main road's paving and the stone bridge sit on top of the ground.
      const bridges = [];
      for (let x = 0; x < MW; x++) {
        const y = sim.mainRoadY, i = sim.idx(x, y);
        if (sim.bridge[i]) {
          // Stone ship bridge: ramps at both ends, high arches in between.
          const l = x > 0 && sim.bridge[i - 1], r = x < MW - 1 && sim.bridge[i + 1];
          bridges.push([x, !l ? 'bridge_up' : !r ? 'bridge_dn' : 'bridge_mid']);
        } else {
          this.place(this.w(this.add.image(0, 0, 'pave0')), 'pave' + this.roadMask(x, y, n => n && n.main), x, y).setDepth(1);
        }
      }
      for (const [x, key] of bridges) this.place(this.w(this.add.image(0, 0, key)), key, x, sim.mainRoadY).setDepth(1.5);
      // Rocks stand up like trees, but can never be cleared.
      const { TREE, ROCK } = Sim.TERRAIN;
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        if (sim.terrainAt(x, y) !== ROCK) continue;
        this.place(this.w(this.add.image(0, 0, 'rock0')), 'rock' + vary(x, y, 3), x, y).setDepth(depthAt(x, y) + 4);
      }
      // Fish shoals: ripples and fish under the water (two frames, swapped in update).
      this.shoalImages = [];
      for (const i of sim.shoals || []) {
        const x = i % MW, y = (i / MW) | 0;
        this.shoalImages.push(this.place(this.w(this.add.image(0, 0, 'shoal0')), 'shoal0', x, y).setDepth(1.2));
      }
      // Birds: a few gulls wander over the map; their small shadows fall on the ground.
      this.birds = [];
      for (let k = 0; k < (CFG.birds || 0); k++) {
        const b = { x: Math.random() * MW, y: Math.random() * MH, a: Math.random() * Math.PI * 2, h: 70 + Math.random() * 60,
          speed: 0.9 + Math.random() * 0.7, turn: 0, phase: Math.random() * 10 };
        b.img = this.w(this.add.image(0, 0, 'bird0')).setDepth(950000);
        b.shadow = this.w(this.add.image(0, 0, 'birdshadow')).setDepth(2.5);
        this.birds.push(b);
      }
      // Trees stand up, so they are sorted with the buildings.
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        if (sim.terrainAt(x, y) !== TREE) continue;
        const img = this.w(this.add.image(0, 0, 'tree0'));
        this.trees.set(sim.idx(x, y), img);
        this.place(img, 'tree' + vary(x, y, 4), x, y).setDepth(depthAt(x, y) + 4);
      }
    }

    // How far a walker at map point (x, y) is lifted by the bridge deck (ramps at the ends).
    bridgeLift(x, y) {
      const sim = this.sim;
      if (Math.round(y) !== sim.mainRoadY) return 0;
      const s = x + 0.5, tx = Math.floor(s);
      if (!sim.inside(tx, sim.mainRoadY) || !sim.bridge[sim.idx(tx, sim.mainRoadY)]) return 0;
      const lift = SPR.bridge_mid.lift || 0, i = sim.idx(tx, sim.mainRoadY), u = s - tx;
      const l = sim.bridge[i - 1], r = sim.bridge[i + 1];
      const lo = lift * 1.5 / 14;
      if (!l && r) return lo + (lift - lo) * u;
      if (l && !r) return lift - (lift - lo) * u;
      return lift;
    }

    // Which sides of a road tile join another road (1 back, 2 right, 4 front, 8 left).
    roadMask(x, y, ok) {
      const sim = this.sim;
      const at = (nx, ny) => sim.inside(nx, ny) ? sim.buildingAt(nx, ny) : null;
      return (ok(at(x, y - 1)) ? 1 : 0) | (ok(at(x + 1, y)) ? 2 : 0) | (ok(at(x, y + 1)) ? 4 : 0) | (ok(at(x - 1, y)) ? 8 : 0);
    }

    artFor(b) {
      let base;
      if (b.type === 'house') base = b.pop === 0 && b.level === 0 ? 'plot' : HOUSE_ART[b.level];
      else if (b.type === 'rubble') return 'rubble' + Math.min(3, b.w);
      else if (b.type === 'well') return b.kind === 'luxury' ? 'fountain_lux' : b.kind === 'fountain' ? 'fountain' : 'well';
      else if (b.type === 'farm' && b.tools > 0) base = 'farm_tools';
      else if (b.type === 'wall') return 'wall' + this.roadMask(b.x, b.y, n => n && (n.type === 'wall' || this.sim.isGate(n)));
      else base = b.type;
      if (b.burning) return (base === 'plot' ? 'tent' : base) + '_fire' + this.fireFrame;
      return base;
    }

    redrawBuildings() {
      const sim = this.sim;
      // Roads: redraw only when the road network changed.
      const roadKey = sim.roadVersion + ':' + sim.buildings.size + ':' + sim.pavedCount + ':' + [...sim.buildings.values()].filter(b => sim.isGate(b)).length;
      if (this.roadVersionDrawn !== roadKey) {
        this.roadVersionDrawn = roadKey;
        this.roadImages.forEach(r => r.destroy());
        this.roadImages = [];
        for (const b of sim.buildings.values()) {
          // Gatehouses: two towers over the road, facing the way the road runs.
          if (sim.isGate(b)) {
            const along = this.roadMask(b.x, b.y, n => n && n.type === 'road') & 10;
            const gi = this.w(this.add.image(0, 0, 'gate_x'));
            this.place(gi, along ? 'gate_x' : 'gate_y', b.x, b.y).setDepth(depthAt(b.x, b.y) + 5);
            this.roadImages.push(gi);
          }
          if (b.type !== 'road' || b.main) continue;
          const img = this.w(this.add.image(0, 0, 'road0'));
          // Dirt track joined to its neighbours; pebbled paving inside the Senate aura.
          const m = this.roadMask(b.x, b.y, n => n && n.type === 'road');
          this.place(img, (b.paved ? 'pave' : 'road') + m, b.x, b.y).setDepth(2);
          if (!b.road) img.setTint(0xff9090);
          this.roadImages.push(img);
        }
      }
      // Buildings: one picture each, kept in step with the simulation.
      const seen = new Set();
      for (const b of sim.buildings.values()) {
        if (b.type === 'road') continue;
        seen.add(b.id);
        let img = this.sprites.get(b.id);
        if (!img) { img = this.w(this.add.image(0, 0, 'plot')); this.sprites.set(b.id, img); }
        const key = this.artFor(b);
        if (img.texture.key !== key || img.x === 0) this.place(img, key, b.x, b.y);
        // Forts: depth from the fort block at the back, so the legion on the drill square in front shows.
        const fort = FORT_TYPES.includes(b.type);
        img.setDepth(fort ? depthAt(b.x + b.w - 1, b.y + 2) + 5 : depthAt(b.x + b.w - 1, b.y + b.h - 1) + 5);
        if (b.type === 'warehouse') this.drawBays(b, img.depth);
      }
      for (const [id, img] of this.sprites) if (!seen.has(id)) { img.destroy(); this.sprites.delete(id); }
      for (const [id, imgs] of this.bayImages) if (!seen.has(id)) { imgs.forEach(i => i.destroy()); this.bayImages.delete(id); }
      this.drawMarks();
      this.drawMinimapMarks();
    }

    // Goods stacked in a warehouse's 8 bays: each bay holds one kind of good, 1-4 stacks.
    drawBays(b, depth) {
      if (!this.bayImages) this.bayImages = new Map();
      let imgs = this.bayImages.get(b.id);
      if (!imgs) { imgs = BAYS.map(() => this.w(this.add.image(0, 0, 'good_grain1')).setVisible(false)); this.bayImages.set(b.id, imgs); }
      const per = CFG.buildings.warehouse.capacity / BAYS.length;
      const fill = [];
      for (const g of Sim.GOODS) {
        let left = b.burning ? 0 : b.goods[g];
        while (left > 0 && fill.length < BAYS.length) {
          const amt = Math.min(per, left);
          fill.push(g + Math.max(1, Math.min(4, Math.ceil(amt / per * 4))));
          left -= amt;
        }
      }
      BAYS.forEach(([bi, bj], k) => {
        const img = imgs[k];
        if (!fill[k]) { img.setVisible(false); return; }
        this.place(img, 'good_' + fill[k], b.x + bi, b.y + bj).setVisible(true).setDepth(depth + 0.1 + (bi + bj) * 0.01);
      });
    }

    // Each working wharf's fishing boat sails out to open water and back.
    // Gulls glide about, turning gently and flapping now and then.
    drawBirds(delta) {
      if (!this.birds) return;
      const dt = Math.min(0.1, delta / 1000) * (this.paused ? 0 : 1);
      for (const b of this.birds) {
        b.turn += (Math.random() - 0.5) * 0.6 * dt;
        b.turn = Math.max(-0.5, Math.min(0.5, b.turn * 0.99));
        b.a += b.turn * dt;
        b.x += Math.cos(b.a) * b.speed * dt; b.y += Math.sin(b.a) * b.speed * dt;
        // turn back toward the map when near an edge
        if (b.x < 2 || b.y < 2 || b.x > MW - 2 || b.y > MH - 2) {
          const want = Math.atan2(MH / 2 - b.y, MW / 2 - b.x);
          b.a += Math.sign(Math.sin(want - b.a)) * 1.2 * dt;
        }
        b.phase += dt;
        const p = iso(b.x, b.y);
        const flap = Math.sin(b.phase * 9) > 0.3 && (b.phase % 6) < 2.5;   // flap in bursts, glide in between
        const key = flap ? 'bird' + (Math.floor(b.phase * 8) % 3) : 'bird1';
        const sb = SPR[key], ss = SPR.birdshadow;
        b.img.setTexture(key).setOrigin(sb.ax / b.img.width, sb.ay / b.img.height).setPosition(p.x, p.y - b.h);
        b.img.setFlipX(Math.cos(b.a) * CA - Math.sin(b.a) * SA < 0);
        b.shadow.setOrigin(ss.ax / b.shadow.width, ss.ay / b.shadow.height).setPosition(p.x + b.h * 0.35, p.y);
      }
      if (this.shoalImages) {
        const f = Math.floor(this.time.now / 700) % 2;
        if (f !== this.shoalFrame) { this.shoalFrame = f; this.shoalImages.forEach(im => im.setTexture('shoal' + f)); }
      }
      this.drawFlocks(dt);
      this.drawFishJumps(dt);
    }

    // Now and then a small flock flies straight across the whole map in a V and off the edge.
    drawFlocks(dt) {
      if (!this.flocks) { this.flocks = []; this.nextFlock = 6; }
      this.nextFlock -= dt;
      if (this.nextFlock <= 0) {
        this.nextFlock = (CFG.flockEverySeconds || 30) * (0.6 + Math.random() * 0.8);
        const a = Math.random() * Math.PI * 2, cx = MW / 2, cy = MH / 2, R = Math.hypot(MW, MH) / 2 + 6;
        const sx = cx - Math.cos(a) * R, sy = cy - Math.sin(a) * R, n = 4 + Math.floor(Math.random() * 3);
        const members = [];
        for (let k = 0; k < n; k++) {
          // V shape: a leader, then pairs trailing back on each side.
          const row = Math.ceil(k / 2), side = k % 2 ? 1 : -1;
          const back = row * 1.4, out = row * 1.1 * side;
          const m = { x: sx - Math.cos(a) * back - Math.sin(a) * out, y: sy - Math.sin(a) * back + Math.cos(a) * out, phase: Math.random() * 3 };
          m.img = this.w(this.add.image(0, 0, 'bird0')).setDepth(950001);
          m.shadow = this.w(this.add.image(0, 0, 'birdshadow')).setDepth(2.5);
          members.push(m);
        }
        this.flocks.push({ a, speed: 3.2, h: 150, members, left: 2 * R + 10 });
      }
      for (const fl of this.flocks) {
        fl.left -= fl.speed * dt;
        for (const m of fl.members) {
          m.x += Math.cos(fl.a) * fl.speed * dt; m.y += Math.sin(fl.a) * fl.speed * dt; m.phase += dt;
          const p = iso(m.x, m.y), key = 'bird' + (Math.floor(m.phase * 7) % 3);
          const sb = SPR[key], ss = SPR.birdshadow;
          m.img.setTexture(key).setOrigin(sb.ax / m.img.width, sb.ay / m.img.height).setPosition(p.x, p.y - fl.h);
          m.img.setFlipX(Math.cos(fl.a) * CA - Math.sin(fl.a) * SA < 0);
          m.shadow.setOrigin(ss.ax / m.shadow.width, ss.ay / m.shadow.height).setPosition(p.x + fl.h * 0.35, p.y);
        }
        if (fl.left <= 0) fl.members.forEach(m => { m.img.destroy(); m.shadow.destroy(); });
      }
      this.flocks = this.flocks.filter(fl => fl.left > 0);
    }

    // Fish leap out of the water in a little arc and drop back with a splash:
    // mostly at the fish shoals, sometimes anywhere on the river and lakes.
    drawFishJumps(dt) {
      const sim = this.sim;
      if (!sim) return;
      if (!this.fishG) {
        this.fishG = this.w(this.add.graphics()).setDepth(3);
        this.jumps = []; this.nextJump = 1;
        this.waterTiles = [];
        for (let i = 0; i < MW * MH; i++) if (sim.terrain[i] === Sim.TERRAIN.WATER && !sim.bridge[i] && sim.grid[i] < 0) this.waterTiles.push(i);
      }
      this.nextJump -= dt;
      if (this.nextJump <= 0) {
        this.nextJump = (CFG.fishJumpSeconds || 1.2) * (0.5 + Math.random());
        const shoals = sim.shoals || [];
        const pool = shoals.length && Math.random() < 0.7 ? shoals : this.waterTiles;
        if (pool.length) {
          const i = pool[Math.floor(Math.random() * pool.length)];
          const a = Math.random() * Math.PI * 2;
          this.jumps.push({ x: i % MW + 0.2 + Math.random() * 0.6, y: ((i / MW) | 0) + 0.2 + Math.random() * 0.6, dx: Math.cos(a) * 0.5, dy: Math.sin(a) * 0.5, t: 0 });
        }
      }
      const g = this.fishG;
      g.clear();
      for (const j of this.jumps) {
        j.t += dt / 0.9;
        const start = iso(j.x, j.y), end = iso(j.x + j.dx, j.y + j.dy);
        const ring = (p, age) => { if (age < 0 || age > 0.35) return; const r = 2 + age * 18; g.lineStyle(1.5, 0xe8f6ff, 1 - age / 0.35); g.strokeEllipse(p.x, p.y, r * 2, r); };
        ring(start, j.t);
        if (j.t < 0.7) {
          const u = j.t / 0.7, x = start.x + (end.x - start.x) * u, y = start.y + (end.y - start.y) * u - Math.sin(u * Math.PI) * 16;
          const tilt = Math.cos(u * Math.PI) * 0.9 * (end.x >= start.x ? -1 : 1);
          g.fillStyle(0xcfe3ee, 1);
          g.fillTriangle(x - 4 * Math.cos(tilt), y - 4 * Math.sin(tilt), x + 4 * Math.cos(tilt), y + 4 * Math.sin(tilt), x + 1.5 * Math.sin(tilt), y - 1.5 * Math.cos(tilt));
          g.fillStyle(0x8fb3c6, 1);
          g.fillTriangle(x - 4 * Math.cos(tilt), y - 4 * Math.sin(tilt), x + 4 * Math.cos(tilt), y + 4 * Math.sin(tilt), x - 1.5 * Math.sin(tilt), y + 1.5 * Math.cos(tilt));
        }
        ring(end, j.t - 0.7);
      }
      this.jumps = this.jumps.filter(j => j.t < 1.1);
    }

    drawBoats() {
      if (!this.boatImages) this.boatImages = new Map();
      const seen = new Set();
      const s = (this.sim.stepCount + Math.min(1, this.sim.stepClock / CFG.walkerStepSeconds)) / 3;
      for (const b of this.sim.buildings.values()) {
        if (b.type !== 'wharf' || !b.boatPath || b.boatPath.length < 2 || b.burning) continue;
        seen.add(b.id);
        let img = this.boatImages.get(b.id);
        if (!img) { img = this.w(this.add.image(0, 0, 'boat0')); this.boatImages.set(b.id, img); }
        const n = b.boatPath.length - 1;
        const t = (s + b.id * 1.7) % (2 * n), out = t < n, u = out ? t : 2 * n - t;
        const k = Math.min(n - 1, Math.floor(u)), f = u - k;
        const [x0, y0] = b.boatPath[k], [x1, y1] = b.boatPath[k + 1];
        const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f;
        const frame = Math.floor(this.time.now / 160 + b.id) % 4;
        this.place(img, 'boat' + frame, x, y).setDepth(depthAt(x, y) + 6);
        // Face the way it sails (the sprite faces right).
        const dx = (out ? 1 : -1) * ((x1 - x0) - (y1 - y0));
        if (dx) img.setFlipX(dx < 0);
        img.setVisible(b.staff > 0);
      }
      for (const [id, img] of this.boatImages) if (!seen.has(id)) { img.destroy(); this.boatImages.delete(id); }
    }

    // The harbour site's anchor sign (until a port is built), and the merchant ship:
    // it sails in from the map edge, moors at the port for a while, and sails out again.
    drawPort() {
      const sim = this.sim, hb = sim.harbour;
      if (!hb) return;
      const port = [...sim.buildings.values()].find(b => b.type === 'port');
      if (!this.harbourG) {
        this.harbourG = this.w(this.add.graphics()).setDepth(800001);
        const c = isoC(hb.x, hb.y, hb.w, hb.h);
        this.harbourLabel = this.w(this.add.text(c.x, c.y - 70, '\u2693 PORT SITE', {
          fontFamily: FONT, fontSize: '22px', fontStyle: 'bold', color: '#ffe08a', backgroundColor: '#1d3a5acc',
        }).setOrigin(0.5, 1).setPadding(8, 3, 8, 3).setDepth(800002));
      }
      const g = this.harbourG;
      g.clear();
      if (!port) {
        if (!this.harbourImg) this.harbourImg = this.w(this.add.image(0, 0, 'harbour'));
        this.place(this.harbourImg, 'harbour', hb.x, hb.y).setDepth(depthAt(hb.x + 2, hb.y + 2) + 4).setVisible(true);
        // A pulsing gold outline of the whole 3x3 site, a label and a pointer, so it is easy to spot.
        const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 300);
        g.fillStyle(0xffd23f, 0.12 + 0.12 * pulse); g.fillPoints(this.diamondPts(hb.x, hb.y, hb.w, hb.h), true);
        g.lineStyle(4 + 2 * pulse, 0xffd23f, 0.6 + 0.4 * pulse); g.strokePoints(this.diamondPts(hb.x, hb.y, hb.w, hb.h), true);
        const c = isoC(hb.x, hb.y, hb.w, hb.h), bob = 6 * pulse;
        this.harbourLabel.setVisible(true).setY(c.y - 70 - bob);
        g.fillStyle(0xffe08a, 1); g.fillTriangle(c.x - 10, c.y - 66 - bob, c.x + 10, c.y - 66 - bob, c.x, c.y - 50 - bob);
      } else {
        if (this.harbourImg) this.harbourImg.setVisible(false);
        this.harbourLabel.setVisible(false);
      }
      // Several merchant ships take turns: sail in from the map edge, moor, sail out.
      const count = CFG.portTrade.ships || 3;
      if (!this.shipImgs) this.shipImgs = Array.from({ length: count }, () => this.w(this.add.image(0, 0, 'ship0')).setVisible(false));
      const path = sim.harbourShipPath, img = this.sprites.get(port ? port.id : -1);
      const working = port && port.road && !port.burning && port.staff > 0 && path && path.length > 1;
      let docked = false;
      this.shipImgs.forEach((ship, k) => {
        if (!working) { ship.setVisible(false); return; }
        const n = path.length - 1, dock = CFG.portTrade.dockSteps || 36, T = 2 * n + dock + 6;
        const s = (sim.stepCount + Math.min(1, sim.stepClock / CFG.walkerStepSeconds)) / 2;
        const t = (s + k * T / count) % T;
        if (t < n || (t >= n + dock && t < 2 * n + dock)) {
          const inbound = t < n, u = inbound ? t : 2 * n + dock - t;
          const i = Math.min(n - 1, Math.floor(u)), f = u - i;
          const [x0, y0] = path[i], [x1, y1] = path[i + 1];
          // Ships leaving keep to one side of the channel so they pass the ones coming in.
          const side = inbound ? 0 : Math.min(0.8, (n - u) / 4);
          const x = x0 + (x1 - x0) * f + (y1 - y0) * side, y = y0 + (y1 - y0) * f - (x1 - x0) * side;
          this.place(ship, 'ship' + (Math.floor(this.time.now / 200 + k) % 4), x, y).setDepth(depthAt(x, y) + 6).setVisible(true);
          const dx = (inbound ? 1 : -1) * ((x1 - x0) - (y1 - y0));
          if (dx) ship.setFlipX(dx < 0);
        } else {
          ship.setVisible(false);
          if (t >= n && t < n + dock) docked = true;
        }
      });
      if (img && !port.burning) {
        const key = docked ? 'port_ship' : 'port';
        if (img.texture.key !== key) this.place(img, key, port.x, port.y);
      }
    }

    // A bandit blockade: barricade, a few bandits waving clubs, and a strength bar.
    // When they are beaten the bandits run off and the barricade is torn down.
    // Free ground around a blockade where the fight spills over: road or empty land
    // (no buildings, water, trees or rock) within 2 tiles, nearest first.
    fightSpots(bx, by) {
      const sim = this.sim, T = Sim.TERRAIN, out = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const x = bx + dx, y = by + dy;
        if ((!dx && !dy) || !sim.inside(x, y)) continue;
        const b = sim.buildingAt(x, y), t = sim.terrainAt(x, y);
        if (b && b.type !== 'road') continue;
        if (!b && (t === T.WATER || t === T.TREE || t === T.ROCK)) continue;
        out.push({ x, y, d: Math.hypot(dx, dy) + ((dx * 7 + dy * 13) & 3) * 0.05 });
      }
      out.sort((a, b) => a.d - b.d);
      return out.length ? out.slice(0, 6) : [{ x: bx, y: by }];
    }

    // A bandit blockade: barricade, dark-hooded thieves scuffling with the prefects on the
    // free tiles around it, and a strength bar. Beaten: a puff of smoke, the barricade is
    // gone, the bandits run off the edge of the map, and the prefects dance.
    drawBandits() {
      const bl = this.sim.blockade;
      if (!this.banditG) this.banditG = this.w(this.add.graphics()).setDepth(800000);
      const g = this.banditG;
      g.clear();
      if (bl && !this.banditShow) {
        const imgs = [this.w(this.add.image(0, 0, 'blockade'))];
        for (let k = 0; k < (CFG.bandits.shown || 4); k++) imgs.push(this.w(this.add.image(0, 0, 'bandit0')));
        this.banditShow = { x: bl.x, y: bl.y, imgs, spots: this.fightSpots(bl.x, bl.y) };
        this.lastFightSpots = this.banditShow.spots;
      }
      const show = this.banditShow;
      if (!show) return;
      if (!bl || bl.x !== show.x || bl.y !== show.y) {
        this.banditShow = null;
        const [bar, ...men] = show.imgs;
        this.smokePuff(show.x + 0.5, show.y + 0.5);
        this.tweens.add({ targets: bar, alpha: 0, scaleX: 0.6, scaleY: 0.3, duration: 350, delay: 150, onComplete: () => bar.destroy() });
        // Run for the nearest side edge of the map, all the way off it.
        const away = show.x < MW / 2 ? -1 : 1;
        men.forEach((m, k) => {
          const sx = m.getData('mx'), sy = m.getData('my');
          const ex = away < 0 ? -3 : MW + 3, ey = Math.max(0, Math.min(MH - 1, sy + (k - 1.5) * 3));
          const to = iso(ex, ey), tiles = Math.hypot(ex - sx, ey - sy);
          m.setFlipX(false).setTint(0xffffff);
          const run = { t: 0 };
          this.tweens.add({
            targets: run, t: 1, duration: tiles * 90 / this.speed, delay: k * 140,
            onUpdate: () => {
              const x = sx + (ex - sx) * run.t, y = sy + (ey - sy) * run.t;
              const bw = away < 0 && SPR.bandit_w0;
              this.place(m, (bw ? 'bandit_w' : 'bandit') + (Math.floor(this.time.now / 70 + k) % 4), x, y).setDepth(depthAt(x, y) + 7).setFlipX(away < 0 && !bw);
              m.setAlpha(run.t > 0.9 ? (1 - run.t) * 10 : 1);
            },
            onComplete: () => m.destroy(),
          });
        });
        return;
      }
      const [bar, ...men] = show.imgs;
      this.place(bar, 'blockade', bl.x, bl.y).setDepth(depthAt(bl.x, bl.y) + 6.5);
      const hit = this.sim.stepCount - (bl.hit || -99) < 3;
      const now = this.time.now;
      men.forEach((m, k) => {
        // Each thief holds a spot, sidestepping and lunging at the prefect there.
        const sp = show.spots[k % show.spots.length];
        const sway = Math.sin(now / 420 + k * 1.7) * 0.15, lunge = Math.max(0, Math.sin(now / 130 + k)) * 0.1;
        const x = sp.x + 0.5 + 0.28 - lunge + sway * 0.4, y = sp.y + 0.5 + sway;
        m.setData('mx', x).setData('my', y);
        this.place(m, (SPR.bandit_w0 ? 'bandit_w' : 'bandit') + (Math.floor(now / 150 + k) % 4), x, y).setDepth(depthAt(x, y) + 7).setFlipX(!SPR.bandit_w0);
        m.setTint(hit && k === Math.floor(now / 100) % men.length ? 0xff9a9a : 0xffffff);
      });
      // Strength bar above the barricade (red), and clash sparks over the scuffle when blows land.
      const c = isoC(bl.x, bl.y), top = c.y - 70, frac = Math.max(0, bl.strength) / CFG.bandits.strength;
      g.fillStyle(0x000000, 0.65); g.fillRect(c.x - 31, top - 1, 62, 9);
      g.fillStyle(0xd23a2a); g.fillRect(c.x - 30, top, 60 * frac, 7);
      if (hit) {
        g.fillStyle(0xfff1a8, 0.9);
        const sp = show.spots[Math.floor(now / 160) % show.spots.length], sc = isoC(sp.x, sp.y);
        const sx = sc.x + Math.sin(now / 40) * 6, sy = sc.y - 28;
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.fillTriangle(sx, sy, sx + Math.cos(a) * 12, sy + Math.sin(a) * 12, sx + Math.cos(a + 0.4) * 5, sy + Math.sin(a + 0.4) * 5); }
      }
    }

    // A grey puff of smoke: a few soft circles swelling and fading.
    smokePuff(x, y) {
      const c = iso(x, y);
      for (let k = 0; k < 9; k++) {
        const a = k / 9 * Math.PI * 2, r = 8 + Math.random() * 10;
        const puff = this.w(this.add.circle(c.x + Math.cos(a) * 6, c.y - 14 + Math.sin(a) * 4, r, k % 2 ? 0xd8d4cc : 0xa8a49c, 0.9)).setDepth(800003);
        this.tweens.add({
          targets: puff, x: c.x + Math.cos(a) * (26 + Math.random() * 14), y: c.y - 30 + Math.sin(a) * 14 - Math.random() * 16,
          scale: 2.2, alpha: 0, duration: 1100 + Math.random() * 500, ease: 'Cubic.easeOut', onComplete: () => puff.destroy(),
        });
      }
    }

    refreshFireFrames() {
      if (!this.sim) return;
      for (const b of this.sim.buildings.values()) {
        if (!b.burning) continue;
        const img = this.sprites.get(b.id);
        if (img) this.place(img, this.artFor(b), b.x, b.y);
      }
    }

    // The Senate aura: a circle on the ground (an oval on screen).
    auraPts(r, toScreen) {
      const R = r.r || CFG.buildings.senate.auraRadius, cx = r.x + r.w / 2, cy = r.y + r.h / 2, pts = [];
      for (let k = 0; k < 64; k++) {
        const a = k / 64 * Math.PI * 2;
        pts.push(toScreen(cx + Math.cos(a) * R, cy + Math.sin(a) * R));
      }
      return pts;
    }

    drawAura(g, r, col, fill, line) {
      const pts = this.auraPts(r, iso);
      g.fillStyle(col, fill); g.fillPoints(pts, true);
      g.lineStyle(8, 0x1d1a17, line * 0.55); g.strokePoints(pts, true);   // dark edge so it stands out on grass
      g.lineStyle(5, col, Math.min(1, line + 0.2)); g.strokePoints(pts, true);
      g.lineStyle(2, 0xf2c14e, Math.min(1, line + 0.2)); g.strokePoints(pts, true);
    }

    // A square area (well water): tinted fill, faint tile grid, then a dark-edged bright outline.
    drawArea(g, top, x, y, w, h, col, fill) {
      g.fillStyle(col, fill); g.fillPoints(this.diamondPts(x, y, w, h), true);
      g.lineStyle(1, col, 0.35);
      for (let k = 1; k < w; k++) g.lineBetween(iso(x + k, y).x, iso(x + k, y).y, iso(x + k, y + h).x, iso(x + k, y + h).y);
      for (let k = 1; k < h; k++) g.lineBetween(iso(x, y + k).x, iso(x, y + k).y, iso(x + w, y + k).x, iso(x + w, y + k).y);
      top.lineStyle(6, 0x1d1a17, 0.55); top.strokePoints(this.diamondPts(x, y, w, h), true);
      top.lineStyle(3, col, 1); top.strokePoints(this.diamondPts(x, y, w, h), true);
    }

    drawWellAreas(rg, top) {
      const d = CFG.buildings.well;
      for (const w of this.sim.buildings.values()) {
        if (w.type !== 'well' || w.burning) continue;
        const wr = w.radius || d.radius;
        this.drawArea(rg, top, w.x - wr, w.y - wr, w.w + 2 * wr, w.h + 2 * wr, 0x4fb3ff, 0.14);
      }
    }

    diamondPts(x, y, w = 1, h = 1, inset = 0) {
      return [iso(x + inset, y + inset), iso(x + w - inset, y + inset), iso(x + w - inset, y + h - inset), iso(x + inset, y + h - inset)];
    }

    // Owner outlines on the ground, plus little signs above buildings.
    drawMarks() {
      const g = this.ownerG, m = this.markG;
      g.clear(); m.clear();
      for (const b of this.sim.buildings.values()) {
        if (b.type === 'senate' && !b.burning) this.drawAura(g, Object.assign({}, b, { r: this.sim.auraRadius(b) }), this.sim.linked ? 0xffd23f : PCOL[b.owner], 0.07, 0.55);   // gold = linked
      }
      for (const b of this.sim.buildings.values()) {
        if (b.type === 'road' || b.owner < 0) continue;
        if (b.type === 'wall') continue;   // walls: no frame or badges (too noisy along a ring)
        g.lineStyle(3, PCOL[b.owner], 0.75);
        g.strokePoints(this.diamondPts(b.x, b.y, b.w, b.h, 0.04), true);
        const c = isoC(b.x, b.y, b.w, b.h);
        const top = c.y - 34 - 22 * Math.max(b.w, b.h);
        if (b.type === 'house' && (b.water || b.fed || b.hasFish)) {
          const dot = (x, col) => { m.fillStyle(col); m.fillCircle(x, top, 5); m.lineStyle(1, 0x000000, 0.6); m.strokeCircle(x, top, 5); };
          if (b.water) dot(c.x - 12, 0x4fb3ff);
          if (b.fed) dot(c.x, 0xffd23f);
          if (b.hasFish) dot(c.x + 12, 0xff9a6a);
        }
        if (b.aura && b.type !== 'house' && b.type !== 'rubble') {
          // Gold laurel badge: this building gets the Senate bonus.
          const bx = c.x + 18, by = top - 4;
          m.fillStyle(0x7a1410); m.fillCircle(bx, by, 7);
          m.lineStyle(2, 0xe8b923, 1); m.strokeCircle(bx, by, 7);
          m.fillStyle(0xe8b923); m.fillTriangle(bx - 2, by - 4, bx - 2, by + 4, bx + 4, by);
        }
        if (!b.road && !['well', 'rubble', 'wall', 'fort_jav', 'fort_cav', 'fort_sco', 'senate'].includes(b.type)) {
          m.fillStyle(0xe02020); m.fillCircle(c.x, top - 14, 9);
          m.fillStyle(0xffffff); m.fillRect(c.x - 1.5, top - 20, 3, 8); m.fillRect(c.x - 1.5, top - 10, 3, 3);
        }
        if (b.risk > 60 && !b.burning) {
          m.fillStyle(0xff8c1a); m.fillTriangle(c.x + 14, top - 6, c.x + 19, top - 18, c.x + 24, top - 6);
        }
        if (b.type === 'warehouse') {
          const cap = CFG.buildings.warehouse.capacity;
          m.fillStyle(0x000000, 0.6); m.fillRect(c.x - 30, top + 6, 60, 8);
          let x0 = c.x - 29;
          for (const gd of Sim.GOODS) {
            const wdt = 58 * b.goods[gd] / cap;
            if (wdt > 0) { m.fillStyle(GOOD_COL[gd]); m.fillRect(x0, top + 7, wdt, 6); x0 += wdt; }
          }
        }
        if (b.type === 'market') {
          const full = Math.min(1, b.stock / (CFG.marketReserve * 1.5)), fish = Math.min(1, b.fish / (CFG.marketReserve * 1.5));
          m.fillStyle(0x000000, 0.6); m.fillRect(c.x - 30, top + 6, 60, 12);
          if (full > 0) { m.fillStyle(0xffd23f); m.fillRect(c.x - 29, top + 7, 58 * full, 5); }
          if (fish > 0) { m.fillStyle(0x7cc4f0); m.fillRect(c.x - 29, top + 12, 58 * fish, 5); }
        }
      }
    }


    // ------------------------------------------------------------ walls and the army
    // While a wall / barracks / fort tool is picked: shade what raiders can't reach (green),
    // and outline each player's walled Senate. Redrawn only when the walls change.
    drawWallArea(i) {
      const sim = this.sim;
      if (!this.wallG) this.wallG = this.w(this.add.graphics()).setDepth(4);
      this.wallShownAt = this.time.now;
      const key = sim.roadVersion + ':' + sim.buildings.size;
      if (this.wallKey === key) { this.wallG.setVisible(true); return; }
      this.wallKey = key;
      const g = this.wallG;
      g.clear();
      g.fillStyle(0x7dff7d, 0.16);
      const { WATER, TREE, ROCK } = Sim.TERRAIN;
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const k = sim.idx(x, y), t = sim.terrain[k];
        if (sim.outside[k] || t === WATER || t === TREE || t === ROCK) continue;
        const b = sim.buildingAt(x, y);
        if (b && b.type === 'wall') continue;
        this.fillTile(g, k);
      }
      g.setVisible(true);
    }

    // Raiders, legions, rally flags and the scouts' warning marker.
    // A cavalry legion charging into a band throws men back (rag dolls, up to 1.5 tiles), now and then while it fights.
    cavKnock(id, r, fighting, now) {
      const sim = this.sim;
      const o = sim.forts().find(f => f.legion && f.legion.raid === r.id && CFG.buildings[f.type].unit === 'cavalry'
        && f.legion.fighting && sim.stepCount - f.legion.fighting < 4);
      this.knocks = this.knocks || new Map();
      let k = this.knocks.get(id);
      const dur = 1800 / Math.max(0.25, this.speed || 1);
      if (o && (!k || now - k.t0 > dur + 1500)) { k = { t0: now, dir: [r.x - o.legion.x, r.y - o.legion.y], dist: 1.5 }; this.knocks.set(id, k); }
      if (!k) return null;
      const p = (now - k.t0) / dur;
      return p < 1 ? { p, dir: k.dir, dist: k.dist } : null;
    }

    drawWar() {
      const sim = this.sim;
      if (!sim || !sim.raids) return;
      if (this.wallG && this.time.now - (this.wallShownAt || 0) > 50) this.wallG.setVisible(false);
      if (!this.warG) this.warG = this.w(this.add.graphics()).setDepth(900000);
      const g = this.warG;
      g.clear();
      const now = this.time.now, k = Math.min(1, (this.game.loop.delta || 16) / 1000 * 3 * Math.max(1, this.speed));
      const seen = new Set();
      // One band of figures for a group (a raid or a legion) at tile (x, y).
      const band = (id, n, x, y, kind, fighting, faceLeft, size, form, cheering) => {
        seen.add(id);
        let w = this.warImgs.get(id);
        if (!w) { w = { imgs: [], x, y }; this.warImgs.set(id, w); }
        const moving = Math.hypot(x - w.x, y - w.y) > 0.02;
        // Grid-drawn units face one of the four grid directions: at their target, else the way they move;
        // fighting without a target point, toward the enemy's side; standing still at first, toward us.
        if (GRID_KINDS.has(kind)) {
          const aim = form && form.aim;
          if (aim) w.face = [aim.x - x, aim.y - y];
          else if (moving) w.face = [x - w.x, y - w.y];
          else if (fighting) w.face = [faceLeft ? -1 : 1, 0];
          else if (!w.face) w.face = [0, 1];
        }
        if (form && form.snap) { w.x = x; w.y = y; }
        else if (form && form.glide) {
          // Columns that move a little every step glide at an even pace from one step to the next (no stutter).
          if (w.tx !== x || w.ty !== y) { w.fx = w.x; w.fy = w.y; w.tx = x; w.ty = y; w.t0 = now; }
          const dur = CFG.walkerStepSeconds * 1000 / Math.max(0.25, this.speed || 1);
          const t = this.paused ? 0 : Math.min(1, (now - w.t0) / dur);
          w.x = w.fx + (x - w.fx) * t; w.y = w.fy + (y - w.fy) * t;
        } else { w.x += (x - w.x) * k; w.y += (y - w.y) * k; }
        if (Math.hypot(x - w.x, y - w.y) > 6) { w.x = x; w.y = y; w.fx = x; w.fy = y; }
        while (w.imgs.length < n) w.imgs.push(this.w(this.add.image(0, 0, kind + '0')));
        while (w.imgs.length > n) w.imgs.pop().destroy();
        // Legions keep a 4-wide formation (like on their drill square); raiders a loose mob.
        const cols = form ? (form.cols || 4) : Math.ceil(Math.sqrt(n)), rows = form ? Math.ceil(Math.max(n, size || 16) / (form.cols || 4)) : cols;
        // Fighting bands open their ranks and stand back from the enemy a little, so the two sides overlap less.
        const spread = fighting ? 1.35 : 1;
        const sx = (form ? form.sx : 0.55) * spread, sy = (form ? form.sy : 0.55) * spread;
        const back = fighting && !(form && form.aim) ? (faceLeft ? 0.45 : -0.45) : 0;
        w.imgs.forEach((img, m) => {
          const ox = (m % cols - (cols - 1) / 2) * sx, oy = (Math.floor(m / cols) - (rows - 1) / 2) * sy + (form ? 0 : (m % 2) * 0.15);
          let fx = w.x + ox + back, fy = w.y + oy, ang = 0, hop = 0;
          if (form && form.loose) { fx += Math.sin(m * 2.3) * 0.5; fy += Math.cos(m * 1.7) * 0.4; }
          // Knocked flying by a charge (Warren 2026-12-16): like rag dolls, two in three men are thrown back in a fan,
          // up to 3 tiles from an elephant or 1.5 from cavalry, tumbling through the air; they lie a moment, then walk back.
          const K = form && form.knock;
          if (K && K.p < 1 && m % 3 !== 2) {
            const p = K.p, fly = Math.min(1, p / 0.3), e = 1 - (1 - fly) * (1 - fly);
            const out = p < 0.75 ? e : 1 - (p - 0.75) / 0.25;
            const a = Math.atan2(K.dir[1], K.dir[0]) + (((m * 0.618) % 1) - 0.5) * 1.7;
            const dist = K.dist * (0.55 + 0.45 * ((m * 0.37) % 1));
            fx += Math.cos(a) * dist * out; fy += Math.sin(a) * dist * out;
            hop = p < 0.3 ? Math.sin(Math.PI * fly) * 10 * (1 + K.dist) : 0;
            ang = p < 0.3 ? fly * (m % 2 ? 540 : -540) : p < 0.75 ? (m % 2 ? 90 : -90) : 0;
          }
          const anim = (moving || fighting || cheering) && !this.paused;
          const f = anim ? Math.floor(now / (fighting ? 110 : 150) + m * 1.7) % 4 : 0;
          const base = fighting ? (kind === 'legion' ? 'legionthrow' : kind + 'hit') : kind;
          const grid = GRID_KINDS.has(kind);
          const key = grid ? scoKey(base, w.face, f) : base + f;
          this.place(img, key, fx, fy);
          if (hop) img.y -= hop;
          img.setFlipX(grid ? false : faceLeft).setDepth(depthAt(fx, fy) + 7).setAngle(ang);
        });
        // strength bar
        const c = isoC(w.x, w.y);
        const top = c.top = c.y - 30 - cols * 8;
        g.fillStyle(0x000000, 0.65); g.fillRect(c.x - 26, top, 52, 7);
        g.fillStyle(kind === 'raider' || kind === 'carth' || kind === 'elephant' ? 0xe0503a : 0xffd23f, 1); g.fillRect(c.x - 25, top + 1, 50 * Math.max(0, Math.min(1, n / Math.max(1, size))), 5);
        return c;
      };
      for (const r of sim.raids) {
        const n = r.invasion ? Sim.figures(r.men, r.size / 16, 16) : Sim.figures(r.men);
        if (!n) continue;
        const near = sim.forts().map(f => f.legion).find(L => L && Math.hypot(L.x - r.x, L.y - r.y) < 4);
        const fighting = !r.fleeing && (r.melee || r.state === 'wreck' || (r.hit && sim.stepCount - r.hit < 4));
        const w = this.warImgs.get('r' + r.id);
        const left = near && !r.fleeing ? near.x < r.x : w ? r.x < w.x - 0.01 : r.x > MW / 2;
        const kn = this.cavKnock('r' + r.id, r, fighting, now);
        if (!r.invasion) { band('r' + r.id, n, r.x, r.y, 'raider', fighting, left, Sim.figures(r.size), kn ? { sx: 0.55, sy: 0.55, cols: Math.ceil(Math.sqrt(n)), knock: kn } : undefined); continue; }
        // A Carthaginian column: spearmen in a block, war elephants out in front.
        // Fleeing: the ranks break and the men scatter.
        const c = band('r' + r.id, n, r.x, r.y, 'carth', fighting, left, 16, r.fleeing ? { sx: 0.95, sy: 0.85, cols: 4, loose: true, glide: true } : { sx: 0.62, sy: 0.55, cols: 4, glide: true, knock: kn });
        const el = Math.ceil((r.elephants || 0) * r.men / r.size);
        if (el > 0) {
          // Elephant charge: out to the Roman band and back again.
          let ex = r.x + (left ? -1.6 : 1.6), ey = r.y + 0.3, charging = false, eLeft = left;
          const B = r.charge && sim.rescue && sim.rescue.bands.find(b => b.id === r.charge.target);
          if (B) {
            const p = Math.min(1, (sim.stepCount - r.charge.start + Math.min(1, sim.stepClock / CFG.walkerStepSeconds)) / CFG.invasion.chargeSteps);
            const d = p < 0.5 ? p * 2 : 2 - p * 2;
            ex += (B.x - ex) * d * 0.95; ey += (B.y - ey) * d * 0.95; charging = p < 0.5; eLeft = p < 0.5 ? B.x < r.x : B.x > r.x;
          }
          band('e' + r.id, el, ex, ey, 'elephant', fighting || charging, eLeft, r.elephants, { sx: 1.6, sy: 1.4, cols: 2, snap: !!B, glide: !B });
        }
      }
      // Rome's army: legionary cohorts and scorpion batteries; they cheer when Carthage flees.
      if (sim.rescue) for (const B of sim.rescue.bands) {
        if (B.men <= 0.5) continue;
        const sco = B.kind === 'scorpion';
        const cheering = !!sim.rescue.cheerUntil;
        const tgt = sim.raids.find(r => r.id === B.target);
        const fighting = !cheering && !!(B.fighting && sim.stepCount - B.fighting < 4);
        const n = sco ? Sim.figures(B.men, B.size / 3, 3) : Sim.figures(B.men, B.size / 16, 16);
        const kind = cheering && !sco ? 'legioncheer' : sco ? 'scorpion' : 'roman';
        const kp = B.knocked != null ? (sim.stepCount - B.knocked + Math.min(1, sim.stepClock / CFG.walkerStepSeconds)) / 16 : 1;
        const ch = kp < 1 && sim.raids.find(r => r.charge && r.charge.target === B.id) || tgt;
        const knock = kp < 1 ? { p: kp, dist: 3, dir: ch ? [B.x - ch.x, B.y - ch.y] : [1, 0] } : null;
        const c = band(B.id, n, B.x, B.y, kind, fighting, tgt ? tgt.x < B.x : false, sco ? 3 : 16, sco ? { sx: 1.6, sy: 1.2, cols: 3, aim: fighting && tgt ? tgt : null } : { sx: 0.7, sy: 0.62, cols: 4, knock }, cheering);
        g.fillStyle(0xffd23f, 1); g.fillCircle(c.x - 32, c.top + 3, 5);
        if (sco && fighting && tgt) this.volley(B.id, 'bolt', B, tgt, 3);
      }
      for (const f of sim.forts()) {
        const L = f.legion;
        const unit = CFG.buildings[f.type].unit, cav = unit === 'cavalry', sco = unit === 'scorpion';
        const form = sco ? { sx: 1.4, sy: 1.1, cols: 2 } : cav ? { sx: 0.72, sy: 0.6 } : { sx: 0.55, sy: 0.5 };
        const per = sco ? LEGION_PER * 4 : LEGION_PER, most = sco ? 4 : 16;
        const ukind = sco ? 'scorpion' : cav ? 'rider' : 'legion';
        if (!L) {
          // At home: lined up in ranks on the drill square, one figure per 3 soldiers, so you can count them.
          const n = Sim.figures(f.soldiers, per, most);
          if (!n) continue;
          const [hx, hy] = sim.fortTile(f);
          band('f' + f.id, n, hx, hy, ukind, false, false, most, form);
          continue;
        }
        // Standard out: new soldiers wait on the drill square until it comes home.
        if (f.reserve) { const [hx, hy] = sim.fortTile(f); band('fr' + f.id, Sim.figures(f.reserve, per, most), hx, hy, ukind, false, false, most, form); }
        const kind = ukind;
        const raid = sim.raids.find(r => r.id === L.raid);
        const fighting = !!(L.fighting && sim.stepCount - L.fighting < 4);
        const w = this.warImgs.get('f' + f.id);
        const left = raid ? raid.x < L.x : w ? L.x < w.x - 0.01 : false;
        const c = band('f' + f.id, Sim.figures(f.soldiers, per, most), L.x, L.y, kind, fighting, left, most, sco && fighting && raid ? Object.assign({}, form, { aim: raid }) : form);
        if (fighting && raid && !cav) this.volley('f' + f.id, sco ? 'bolt' : 'javelin', L, raid, sco ? 2 : 4);
        g.fillStyle(PCOL[f.owner], 1); g.fillCircle(c.x - 32, c.top + 3, 5);
      }
      for (const [id, w] of this.warImgs) if (!seen.has(id)) { w.imgs.forEach(i => i.destroy()); this.warImgs.delete(id); }
      this.drawShots(g, now);
      // Buildings being wrecked: a red damage bar and flying splinters.
      for (const b of sim.buildings.values()) {
        if (!b.raided || sim.stepCount - b.raided > 6 || b.hp == null) continue;
        const c = isoC(b.x, b.y, b.w, b.h), top = c.y - 50 - 14 * b.h;
        g.fillStyle(0x000000, 0.7); g.fillRect(c.x - 31, top, 62, 9);
        g.fillStyle(0xe0503a, 1); g.fillRect(c.x - 30, top + 1, 60 * Math.max(0, b.hp) / (b.maxHp || CFG.raids.wreckHP), 7);
        for (let m = 0; m < 5; m++) {
          const a = now / 90 + m * 1.3, rr = (now / 6 + m * 37) % 30;
          g.fillStyle(m % 2 ? 0x8b5a3a : 0xffd23f, 1); g.fillRect(c.x + Math.cos(a) * rr, c.y - 10 + Math.sin(a) * rr * 0.5 - rr * 0.6, 3, 3);
        }
      }
      // Each legion's standard: flag, player-coloured ring, its number (I, II...) and the sight circle.
      const flags = sim.forts().filter(f => f.flag);
      this.flagTexts = this.flagTexts || [];
      flags.forEach((f, k) => {
        let img = this.flagImgs[k];
        if (!img) img = this.flagImgs[k] = this.w(this.add.image(0, 0, 'rally'));
        this.place(img, 'rally', f.flag.x, f.flag.y).setVisible(true).setDepth(depthAt(f.flag.x, f.flag.y) + 6);
        const c = isoC(f.flag.x, f.flag.y);
        g.lineStyle(3, PCOL[f.owner], 0.9); g.strokeEllipse(c.x, c.y, 34, 16);
        g.lineStyle(1.5, PCOL[f.owner], 0.35); g.strokePoints(this.auraPts({ x: f.flag.x, y: f.flag.y, w: 1, h: 1, r: CFG.army.sight }, iso), true);
        let t = this.flagTexts[k];
        if (!t) t = this.flagTexts[k] = this.w(this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '15px', color: '#fff', fontStyle: 'bold', backgroundColor: '#00000099' }).setOrigin(0.5, 1).setPadding(3, 0, 3, 0));
        t.setText(ROMAN_NUM[sim.legionNumber(f)]).setColor(f.owner ? '#9fd0ff' : '#ff9a8a').setPosition(c.x, c.y - 74).setDepth(depthAt(f.flag.x, f.flag.y) + 7).setVisible(true);
      });
      for (let k = flags.length; k < this.flagImgs.length; k++) { if (this.flagImgs[k]) this.flagImgs[k].setVisible(false); if (this.flagTexts[k]) this.flagTexts[k].setVisible(false); }
      // Scouts' warning: a big pulsing red ring and arrow where the next raid will walk in.
      const sc = sim.scout;
      if (sc) {
        const c = isoC(sc.x, sc.y), pulse = 0.5 + 0.5 * Math.sin(now / 200);
        g.lineStyle(6, 0xff3a2a, 0.5 + 0.5 * pulse); g.strokeCircle(c.x, c.y, 50 + 14 * pulse);
        g.lineStyle(3, 0xffffff, 0.7); g.strokeCircle(c.x, c.y, 34);
        if (!this.scoutLabel) this.scoutLabel = this.w(this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '22px', color: '#fff', backgroundColor: '#7a1410', fontStyle: 'bold' }).setOrigin(0.5, 1).setPadding(8, 3, 8, 3).setDepth(900003));
        const left = Math.max(0, sc.month - sim.month);
        this.scoutLabel.setText('RAID IN ' + left + (left === 1 ? ' MONTH' : ' MONTHS')).setPosition(c.x, c.y - 70).setVisible(true);
      } else if (this.scoutLabel) this.scoutLabel.setVisible(false);
    }


    // Walkers glide between road tiles.
    drawWalkers() {
      const t = Math.min(1, this.sim.stepClock / CFG.walkerStepSeconds);
      const seen = new Set();
      for (const wk of this.sim.walkers.values()) {
        seen.add(wk.id);
        const kind = wk.kind === 'migrant' ? (wk.offroad ? 'baggage' : 'settler') : wk.kind === 'cart' && wk.good && wk.good !== 'grain' ? wk.good + 'cart'
          : wk.kind === 'firefighter' ? (wk.water ? 'firefighter' : 'prefect')
          : wk.kind === 'fighter' ? (wk.stage === 'fight' ? 'fighter' : wk.stage === 'cheer' ? 'dance' : 'prefect')
          : wk.kind === 'recruit' ? (wk.unit === 'cavalry' ? 'rider' : wk.unit === 'scorpion' ? 'scorpion' : 'legion') : wk.kind;   // recruits already wear their unit's kit
        const still = kind === 'fighter' || kind === 'dance';   // fighting and dancing: no walking, no front/back pictures
        // Walk cycle: 4 frames, faster for carts. Standing still shows frame 0.
        const moving = wk.x !== wk.px || wk.y !== wk.py;
        const rate = wk.kind === 'cart' || kind === 'caravan' || kind === 'baggage' || wk.kind === 'firefighter' ? 90 : 140;
        const frame = (moving || still) && !this.paused ? Math.floor(this.time.now / rate * Math.min(2, this.speed) + wk.id) % 4 : 0;
        // Which way it faces: map y runs up/down the screen (back or front view),
        // map x runs sideways (side view, flipped when going left).
        const mx = wk.x - wk.px, my = wk.y - wk.py;
        if (my !== 0) wk.facing = my < 0 ? 'u' : 'd';
        else if (mx !== 0) wk.facing = mx < 0 ? 'l' : 'r';
        const face = wk.facing || 'r';
        const grid = GRID_KINDS.has(kind);
        if (grid && (mx || my)) wk.gface = [mx, my];
        const key = grid ? scoKey(kind, wk.gface, frame)
          : kind + (!still && wk.kind !== 'recruit' && (face === 'u' || face === 'd') ? face : '') + frame;
        let img = this.walkerSprites.get(wk.id);
        if (!img) { img = this.w(this.add.image(0, 0, key)); this.walkerSprites.set(wk.id, img); }
        // Slow walkers (people on foot) spread one tile over several steps.
        const tt = wk.slow ? Math.min(1, ((wk.glide || 0) + t) * wk.slow) : t;
        let x = wk.px + (wk.x - wk.px) * tt, y = wk.py + (wk.y - wk.py) * tt;
        let hop = 0;
        if (still) {
          // The fight spills over the free tiles round the blockade: each prefect squares
          // up to a thief on one of them, lunging; after the win they dance there, hopping.
          const spots = this.lastFightSpots || [{ x: wk.x, y: wk.y }];
          const sp = spots[wk.id % spots.length];
          const sway = Math.sin(this.time.now / 420 + wk.id * 1.3) * 0.15;
          const lunge = kind === 'fighter' ? Math.max(0, Math.sin(this.time.now / 120 + wk.id)) * 0.12 : 0;
          x = sp.x + 0.5 - 0.28 + lunge + sway * 0.4; y = sp.y + 0.5 + sway;
          wk.facing = 'r';
          if (kind === 'dance') { hop = Math.abs(Math.sin(this.time.now / 140 + wk.id)) * 5; wk.facing = Math.floor(this.time.now / 500 + wk.id) % 2 ? 'l' : 'r'; }
        }
        this.place(img, key, x, y);
        img.y -= hop;
        img.y -= this.bridgeLift(x, y);
        img.setFlipX(grid ? false : wk.kind === 'recruit' ? (wk.facing === 'l' || wk.facing === 'u') : (wk.facing || 'r') === 'l');
        img.setDepth(depthAt(x, y) + 7);
      }
      for (const [id, img] of this.walkerSprites) if (!seen.has(id)) { img.destroy(); this.walkerSprites.delete(id); }
    }

    // What the selected building would reach, following the roads.
    reachFor(i, f) {
      if (!['house', 'market', 'prefecture', 'farm', 'wharf', 'well', 'tradepost', 'senate', ...INDUSTRY].includes(f.type)) return null;
      const key = [f.type, f.x, f.y, this.sim.roadVersion, this.sim.buildings.size].join(',');
      const c = this.reachCache[i];
      if (c && c.key === key) return c.reach;
      const reach = this.sim.previewReach(i, f.type, f.x, f.y);
      this.reachCache[i] = { key, reach };
      return reach;
    }

    makeFertileSample(g) {
      const sim = this.sim, F = Sim.TERRAIN.FERTILE;
      let best = null;
      for (let y = 2; y < MH - 2 && !best; y++) for (let x = 2; x < MW - 2; x++) {
        let all = true;
        for (let dy = -2; dy <= 2 && all; dy++) for (let dx = -2; dx <= 2; dx++) if (sim.terrainAt(x + dx, y + dy) !== F) { all = false; break; }
        if (all) { best = { x, y }; break; }
      }
      if (this.textures.exists('fertile_sample')) this.textures.remove('fertile_sample');
      if (!best) return;
      const c = iso(best.x + 0.5, best.y + 0.5), W = 44, H = 30;
      const x0 = Math.round(c.x / 2 - W / 2), y0 = Math.round(c.y / 2 - H / 2);
      const tex = this.textures.createCanvas('fertile_sample', W, H);
      const img = tex.context.createImageData(W, H);
      for (let y = 0; y < H; y++) img.data.set(g.data.subarray(((y0 + y) * g.w + x0) * 4, ((y0 + y) * g.w + x0 + W) * 4), y * W * 4);
      tex.context.putImageData(img, 0, 0); tex.refresh(); tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }

    fillTile(g, idx) {
      g.fillPoints(this.diamondPts(idx % MW, Math.floor(idx / MW), 1, 1, 0.06), true);
    }

    drawCursors() {
      const g = this.topG, rg = this.reachG;
      g.clear(); rg.clear();
      this.wellG.forEach(x => x.clear()); this.wellTop.forEach(x => x.clear());
      // Split screen: P1's well areas only in P1's half, P2's only in P2's half.
      const hide = [this.split ? this.camB.id : 0, this.split ? this.cameras.main.id : 0];
      [0, 1].forEach(i => { this.wellG[i].cameraFilter = hide[i]; this.wellTop[i].cameraFilter = hide[i]; });
      if (this.mode === 'title') return;
      this.cursors.forEach((cur, i) => {
        if (this.solo && i === 1) { this.ghosts[1].setVisible(false); return; }
        const f = this.footprint(i);
        const col = PCOL[i];
        const d = CFG.buildings[f.type];
        const reach = this.reachFor(i, f);
        // Ground-level preview: well square, gold-dotted supply roads, walker roads.
        if (f.type === 'senate') this.drawAura(rg, f, col, 0.16, 0.9);
        if (ARMY_TOOLS.includes(f.type)) this.drawWallArea(i);
        if (FORT_TYPES.includes(f.type)) {
          // Sight: raiders coming this close to the fort get attacked.
          const R = CFG.army.sight;
          const c0 = { x: f.x + f.w / 2, y: f.y + f.h / 2 };
          this.drawAura(rg, { x: c0.x - 0.5, y: c0.y - 0.5, w: 1, h: 1, r: R }, col, 0.08, 0.7);
        }
        // Well tool and House tool: every existing well's water area (light blue) so the gaps show.
        if ((f.type === 'well' || f.type === 'house') && cur.picked) this.drawWellAreas(this.wellG[i], this.wellTop[i]);
        if (f.type === 'well') {
          const r = reach && reach.radius || d.radius;
          this.drawArea(rg, g, f.x - r, f.y - r, f.w + 2 * r, f.h + 2 * r, col, 0.22);
        }
        if (reach && reach.linkRoads) {
          rg.fillStyle(0xffffff, 0.18);
          for (const idx of reach.linkRoads.keys()) this.fillTile(rg, idx);
        }
        if (['farm', 'wharf', 'market'].includes(f.type)) this.drawSupplyNetwork(rg, g, i, true);
        if (INDUSTRY.includes(f.type)) this.drawGoodsNetwork(g, i);
        if (reach) {
          rg.fillStyle(col, 0.4);
          for (const idx of reach.roads.keys()) this.fillTile(rg, idx);
          for (const id of reach.buildings) {
            const b = this.sim.buildings.get(id);
            if (!b) continue;
            g.fillStyle(COLORS.reach, 0.3); g.fillPoints(this.diamondPts(b.x, b.y, b.w, b.h), true);
            g.lineStyle(3, COLORS.reach, 0.95); g.strokePoints(this.diamondPts(b.x, b.y, b.w, b.h), true);
          }
        }
        if (reach && reach.links) {
          const a = isoC(f.x, f.y, f.w, f.h);
          for (const id of reach.links) {
            const b = this.sim.buildings.get(id);
            if (!b) continue;
            const c = isoC(b.x, b.y, b.w, b.h);
            const lc = b.type === 'farm' ? 0x9be07a : b.type === 'wharf' ? GOOD_COL.fish : b.type === 'tradepost' || b.type === 'warehouse' ? 0xffffff
              : b.type === 'quarry' ? GOOD_COL.stone : b.type === 'mine' ? GOOD_COL.iron : b.type === 'smithery' ? GOOD_COL.tools : 0xffd23f;
            g.lineStyle(5, lc, 0.95);
            g.lineBetween(a.x, a.y, c.x, c.y);
            g.lineStyle(3, 0xffffff, 0.9); g.strokeCircle(c.x, c.y, 12);
          }
        }
        // The building itself, see-through: green if it fits, red if not.
        const ghost = this.ghosts[i];
        if (f.type === 'clear') {
          ghost.setVisible(false);
          const b = this.sim.buildingAt(cur.x, cur.y);
          const c = isoC(cur.x, cur.y);
          const tree = !b && this.sim.terrainAt(cur.x, cur.y) === Sim.TERRAIN.TREE;
          g.lineStyle(5, (b && b.owner === i) || tree ? 0xff5050 : 0x777777, 1);
          g.lineBetween(c.x - 14, c.y - 9, c.x + 14, c.y + 9); g.lineBetween(c.x + 14, c.y - 9, c.x - 14, c.y + 9);
        } else {
          const ok = this.sim.canPlace(i, f.type, f.x, f.y).ok;
          const onRoad = f.type === 'wall' && this.sim.isRoad(f.x, f.y);
          const key = f.type === 'house' ? 'tent' : f.type === 'road' ? 'road10' : f.type === 'wall' ? (onRoad ? 'gate_x' : 'wall0') : f.type;
          this.place(ghost, key, f.x, f.y).setVisible(true).setTint(ok ? 0xb0ffb0 : 0xff8080)
            .setDepth(depthAt(f.x + f.w - 1, f.y + f.h - 1) + 8);
          g.fillStyle(ok ? 0x7dff7d : 0xff4d4d, 0.25);
          g.fillPoints(this.diamondPts(f.x, f.y, f.w, f.h), true);
        }
        // Player-coloured frame that gently pulses.
        const pulse = 0.65 + 0.35 * Math.sin(this.time.now / 180 + i * 2);
        g.lineStyle(5, col, pulse); g.strokePoints(this.diamondPts(f.x, f.y, f.w, f.h), true);
        g.lineStyle(2, 0xffffff, pulse); g.strokePoints(this.diamondPts(f.x - 0.12, f.y - 0.12, f.w + 0.24, f.h + 0.24), true);
        const top = iso(f.x, f.y);
        this.cursorTags[i].setPosition(top.x, top.y - 70);
      });
    }

    // The player's food links: farm -> market (green), market <-> market (gold),
    // and gold dots on roads within cart range of their markets.
    drawSupplyNetwork(ground, lines, i, showArea) {
      const key = this.sim.roadVersion + ',' + this.sim.buildings.size;
      if (!this.linkCache[i] || this.linkCache[i].key !== key) {
        this.linkCache[i] = { key, links: this.sim.supplyLinks(i), area: this.sim.supplyArea(i) };
      }
      if (showArea) {
        ground.fillStyle(0xffd23f, 0.9);
        for (const idx of this.linkCache[i].area.keys()) {
          const c = isoC(idx % MW, Math.floor(idx / MW));
          ground.fillEllipse(c.x, c.y, 10, 7);
        }
      }
      for (const l of this.linkCache[i].links) {
        const a = this.sim.buildings.get(l.from), b = this.sim.buildings.get(l.to);
        if (!a || !b) continue;
        const p = isoC(a.x, a.y, a.w, a.h), q = isoC(b.x, b.y, b.w, b.h);
        lines.lineStyle(4, l.food === 'fish' ? GOOD_COL.fish : l.kind === 'farm' ? 0x9be07a : 0xffd23f, 0.65);
        lines.lineBetween(p.x, p.y, q.x, q.y);
      }
    }

    // Quarry/mine -> warehouse links: pale lines for stone, rusty lines for iron.
    drawGoodsNetwork(lines, i) {
      const key = this.sim.roadVersion + ',' + this.sim.buildings.size;
      if (!this.goodsCache) this.goodsCache = [null, null];
      if (!this.goodsCache[i] || this.goodsCache[i].key !== key) this.goodsCache[i] = { key, links: this.sim.goodsLinks(i) };
      for (const l of this.goodsCache[i].links) {
        const a = this.sim.buildings.get(l.from), b = this.sim.buildings.get(l.to);
        if (!a || !b) continue;
        const p = isoC(a.x, a.y, a.w, a.h), q = isoC(b.x, b.y, b.w, b.h);
        lines.lineStyle(4, GOOD_COL[l.kind], 0.7);
        lines.lineBetween(p.x, p.y, q.x, q.y);
      }
    }

    // ------------------------------------------------------------ minimap (shared, bottom right corner)
    // In the corner rather than the middle, so it never covers a player in a top/bottom split.
    makeMinimap() {
      const MS = 240 / WORLD_W;
      const mw = Math.round(WORLD_W * MS), mh = Math.round(WORLD_H * MS);
      const x0 = Math.round((WIDTH - mw) / 2), y0 = TOP + VIEW_H - mh - 8;   // bottom middle
      this.mini = { MS, mw, mh, x0, y0 };
      const bg = this.u(this.add.graphics());
      bg.fillStyle(0x1d1a17, 0.6); bg.fillRoundedRect(x0 - 5, y0 - 5, mw + 10, mh + 10, 6);
      bg.lineStyle(2, 0x3a332b); bg.strokeRoundedRect(x0 - 5, y0 - 5, mw + 10, mh + 10, 6);
      if (!this.textures.exists('minimap')) this.textures.createCanvas('minimap', mw, mh);
      this.miniImg = this.u(this.add.image(x0, y0, 'minimap').setOrigin(0).setAlpha(0.85));
      this.miniG = this.u(this.add.graphics());      // buildings (redrawn when they change)
      this.miniTopG = this.u(this.add.graphics());   // cursors and view boxes (every frame)
      this.drawMinimapTerrain();
      this.drawMinimapMarks();
    }

    miniPt(x, y) { const p = iso(x, y), M = this.mini; return { x: M.x0 + p.x * M.MS, y: M.y0 + p.y * M.MS }; }

    drawMinimapTerrain() {
      if (!this.mini) return;
      const { WATER, TREE, FERTILE, ROCK, ORE } = Sim.TERRAIN;
      const COL = { [WATER]: '#4a8fc4', [TREE]: '#3f7d4a', [FERTILE]: '#6f7a3a', [ROCK]: '#b9b3a8', [ORE]: '#9c5a3a' };
      const tex = this.textures.get('minimap'), ctx = tex.getContext(), M = this.mini;
      ctx.clearRect(0, 0, M.mw, M.mh);
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const b = this.sim.buildingAt(x, y);
        ctx.fillStyle = b && b.main ? '#d8d0bc' : COL[this.sim.terrainAt(x, y)] || '#93a65a';
        const q = [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)];
        ctx.beginPath();
        q.forEach((p, k) => { const px = p.x * M.MS, py = p.y * M.MS; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.6; ctx.stroke();   // no hairline gaps
      }
      tex.refresh();
    }

    drawMinimapMarks() {
      if (!this.mini) return;
      const g = this.miniG;
      g.clear();
      for (const b of this.sim.buildings.values()) {
        if (b.main) continue;
        const col = b.type === 'road' ? (this.sim.isGate(b) ? 0xf4f1ea : 0xe0c890) : b.type === 'wall' ? 0xf4f1ea : b.owner >= 0 ? PCOL[b.owner] : 0xffffff;
        g.fillStyle(col, 1); g.lineStyle(1.2, col, 1);
        const pts = [this.miniPt(b.x, b.y), this.miniPt(b.x + b.w, b.y), this.miniPt(b.x + b.w, b.y + b.h), this.miniPt(b.x, b.y + b.h)];
        g.strokePoints(pts, true);   // a thin edge so even one house shows up
        g.fillPoints(pts, true);
        if (b.type === 'senate') { g.lineStyle(1.5, col, 0.9); g.strokePoints(this.auraPts(Object.assign({}, b, { r: this.sim.auraRadius(b) }), (x, y) => this.miniPt(x, y)), true); }
      }
    }

    drawMinimapTop() {
      if (!this.mini) return;
      const g = this.miniTopG, M = this.mini;
      g.clear();
      const box = (cam, col) => {
        const v = cam.worldView;
        const x1 = Math.max(M.x0, M.x0 + v.x * M.MS), y1 = Math.max(M.y0, M.y0 + v.y * M.MS);
        const x2 = Math.min(M.x0 + M.mw, M.x0 + (v.x + v.width) * M.MS), y2 = Math.min(M.y0 + M.mh, M.y0 + (v.y + v.height) * M.MS);
        if (x2 > x1 && y2 > y1) { g.lineStyle(2, col, 1); g.strokeRect(x1, y1, x2 - x1, y2 - y1); }
      };
      if ((this.mode === 'play' || this.mode === 'inspect') && this.autoCam) {
        if (this.split) { box(this.cameras.main, PCOL[0]); box(this.camB, PCOL[1]); }
        else box(this.cameras.main, 0xffffff);
      }
      // The port site, until the port is built: a pulsing gold ring on the minimap.
      const hb = this.sim && this.sim.harbour;
      if (hb && ![...this.sim.buildings.values()].some(b => b.type === 'port')) {
        const p = this.miniPt(hb.x + 1.5, hb.y + 1.5), r = 4 + 2 * Math.sin(this.time.now / 300);
        g.lineStyle(2, 0xffd23f, 1); g.strokeCircle(p.x, p.y, r + 2);
        g.fillStyle(0x1d3a5a, 1); g.fillCircle(p.x, p.y, 3);
      }
      // Raids (red) and legions (gold) on the minimap; the scouts' warning as a big pulsing arrow.
      if (this.sim && this.sim.raids) {
        const t = this.time.now;
        for (const r of this.sim.raids) {
          const p = this.miniPt(r.x + 0.5, r.y + 0.5), on = Math.floor(t / 250) % 2;
          g.fillStyle(on ? 0xff2a1a : 0x7a1410, 1); g.fillCircle(p.x, p.y, 4.5);
          g.lineStyle(1.5, 0xffffff, 1); g.strokeCircle(p.x, p.y, 4.5);
        }
        for (const f of this.sim.forts()) {
          const L = f.legion; if (!L) continue;
          const p = this.miniPt(L.x + 0.5, L.y + 0.5);
          g.fillStyle(0xffd23f, 1); g.fillRect(p.x - 3, p.y - 3, 6, 6); g.lineStyle(1, PCOL[f.owner], 1); g.strokeRect(p.x - 3, p.y - 3, 6, 6);
        }
        for (const f of this.sim.forts()) {
          if (!f.flag) continue;
          const p = this.miniPt(f.flag.x + 0.5, f.flag.y + 0.5);
          g.lineStyle(1.5, PCOL[f.owner], 1); g.lineBetween(p.x, p.y, p.x, p.y - 9);
          g.fillStyle(0xb8322a, 1); g.fillRect(p.x, p.y - 9, 5, 4);
        }
        // Carthage's columns (red) and Rome's bands (gold).
        if (this.sim.rescue) for (const B of this.sim.rescue.bands) {
          if (B.men <= 0.5) continue;
          const p = this.miniPt(B.x + 0.5, B.y + 0.5);
          g.fillStyle(0xffd23f, 1); g.fillRect(p.x - 3, p.y - 3, 6, 6); g.lineStyle(1, 0xffffff, 1); g.strokeRect(p.x - 3, p.y - 3, 6, 6);
        }
        const rf = !this.sim.rescue && this.sim.rescueFrom;
        if (rf) {
          const p = this.miniPt(rf.x + 0.5, rf.y + 0.5), pulse = 0.5 + 0.5 * Math.sin(t / 180);
          g.lineStyle(3, 0xffd23f, 1); g.strokeCircle(p.x, p.y, 7 + 5 * pulse);
        }
        const sc = this.sim.scout;
        if (sc) {
          const p = this.miniPt(sc.x + 0.5, sc.y + 0.5), M = this.mini;
          const px = Math.max(M.x0 + 4, Math.min(M.x0 + M.mw - 4, p.x)), py = Math.max(M.y0 + 4, Math.min(M.y0 + M.mh - 4, p.y));
          const pulse = 0.5 + 0.5 * Math.sin(t / 180);
          g.lineStyle(3, 0xff2a1a, 1); g.strokeCircle(px, py, 8 + 6 * pulse);
          g.fillStyle(0xff2a1a, 1); g.fillCircle(px, py, 4);
          // an arrow pointing in from the edge toward the map's middle
          const cx = M.x0 + M.mw / 2, cy = M.y0 + M.mh / 2, a = Math.atan2(cy - py, cx - px);
          const ax = px + Math.cos(a) * (18 + 4 * pulse), ay = py + Math.sin(a) * (18 + 4 * pulse);
          g.fillStyle(0xff2a1a, 1);
          g.fillTriangle(ax + Math.cos(a) * 9, ay + Math.sin(a) * 9, ax + Math.cos(a + 2.4) * 7, ay + Math.sin(a + 2.4) * 7, ax + Math.cos(a - 2.4) * 7, ay + Math.sin(a - 2.4) * 7);
          g.lineStyle(3, 0xff2a1a, 1); g.lineBetween(px, py, ax, ay);
        }
      }
      this.cursors.forEach((c, i) => {
        if (this.solo && i === 1) return;
        const p = this.miniPt(c.x + 0.5, c.y + 0.5);
        g.fillStyle(0x000000); g.fillCircle(p.x, p.y, 4.5);
        g.fillStyle(PCOL[i]); g.fillCircle(p.x, p.y, 3.2);
      });
    }

    // ------------------------------------------------------------ HUD (fixed on screen)
    u(obj) { this.ui.add(obj); return obj; }

    makeHud() {
      const g = this.u(this.add.graphics());
      g.fillStyle(COLORS.bar); g.fillRect(0, 0, WIDTH, TOP);
      g.fillRect(0, TOP + VIEW_H, WIDTH, BOTTOM);
      g.lineStyle(2, COLORS.barLine); g.lineBetween(0, TOP - 1, WIDTH, TOP - 1);
      g.lineBetween(0, TOP + VIEW_H + 1, WIDTH, TOP + VIEW_H + 1);
      g.lineStyle(1, COLORS.barLine); g.lineBetween(460, 8, 460, TOP - 8); g.lineBetween(820, 8, 820, TOP - 8);

      const txt = (x, y, s, size, col, origin = 0) =>
        this.u(this.add.text(x, y, s, { fontFamily: FONT, fontSize: size + 'px', color: col }).setOrigin(origin, 0));

      this.panels = [0, 1].map(i => {
        const x = i === 0 ? 14 : 834;
        return {
          title: txt(x, 8, CFG.players[i].name.toUpperCase(), 15, PHEX[i]).setFontStyle('bold'),
          money: txt(x + 92, 8, '', 15, COLORS.gold),
          people: txt(x, 31, '', 14, COLORS.ink),
          mood: txt(x + 110, 31, '', 14, COLORS.ink),
          stats: txt(x, 51, '', 13, COLORS.dim),
          // Job shares roll up one at a time; goods slide past like a ticker.
          pct: this.masked(txt(x + 100, 51, '', 13, '#ffb347'), x + 100, 50, 110, 18),
          goods: this.masked(txt(x + 215, 51, '', 13, COLORS.dim), x + 215, 50, 225, 18),
          // A small faded picture of each building sits behind its key and name.
          icons: TOOLS.slice(0, 10).map(() => this.u(this.add.image(x, 80, 'grass0').setAlpha(0))),
          tools: TOOLS.slice(0, 10).map(() => txt(x, 73, '', 10, COLORS.dim).setPadding(1, 3, 1, 3).setStroke('#1d1712', 2)),
          info: txt(x, 99, '', 12, COLORS.dim),
          fire: this.makeFireBadge(i),
          bandit: this.makeAlertBadge(i, 'banditicon', 'BANDITS!', 1, '#2a2430cc'),
          raid: this.makeAlertBadge(i, 'raidicon', 'RAID!', 2, '#7a1410cc'),
          rescue: this.makeAlertBadge(i, 'eagleicon', 'ROME!', 3, '#6a4a10cc'),
        };
      });

      this.center = {
        month: txt(640, 10, '', 13, COLORS.dim, 0.5),
        pop: txt(640, 32, '', 19, COLORS.ink, 0.5).setFontStyle('bold'),
        status: txt(640, 92, '', 12, COLORS.dim, 0.5),
      };
      this.progressG = this.u(this.add.graphics());
      // One player: Player 2's panel is greyed out.
      this.soloCover = this.u(this.add.rectangle(834 - 14, 0, WIDTH - 820, TOP - 2, 0x1d1712, 0.82).setOrigin(0, 0)).setVisible(false);
      this.soloText = txt(1050, TOP / 2 - 10, '1 PLAYER GAME', 16, '#8a7f70', 0.5).setFontStyle('bold').setVisible(false);
      // Tutorial map: the step box just above the minimap (picture, key, one line, step dots).
      this.makeTutorialBox();
      // The gold line between the two halves of a split screen (clipped to the map view).
      this.dividerG = this.u(this.add.graphics());
      const clip = this.make.graphics({}, false);
      clip.fillStyle(0xffffff); clip.fillRect(0, TOP, WIDTH, VIEW_H);
      this.dividerG.setMask(clip.createGeometryMask());
      this.makeMinimap();

      txt(WIDTH / 2, TOP + VIEW_H + 7,
        'P1: WASD · Q/E 0-9 tool · Space build (hold: drag) · Z to P2 · X alerts · R flag     ' +
        'P2: arrows · ,/. Num0-9 · Enter build · [ to P1 · ] alerts · / flag     ' +
        'Esc menu · H help · P pause · F speed · V zoom out · C whole map · M music', 12, COLORS.dim, 0.5);
    }

    // Show a text only inside a box (for the scrolling readouts).
    masked(t, x, y, w, h) {
      const m = this.make.graphics({}, false);
      m.fillStyle(0xffffff); m.fillRect(x, y, w, h);
      t.setMask(m.createGeometryMask());
      t.box = { x, y, w, h };
      return t;
    }

    // A fire alarm for each player, just under the top bar on their side: a flame
    // badge with how many of their buildings burn and an arrow toward the nearest one.
    makeFireBadge(i) {
      if (!this.textures.exists('fireicon')) {
        const g = this.make.graphics({}, false);
        g.fillStyle(0x7a1410); g.fillCircle(20, 20, 20);
        g.fillStyle(0xd23a1c); g.fillCircle(20, 20, 17);
        g.fillStyle(0xff8a1e); g.fillTriangle(20, 3, 9, 25, 31, 25); g.fillCircle(20, 26, 11);
        g.fillStyle(0xffd23f); g.fillTriangle(20, 13, 14, 28, 26, 28); g.fillCircle(20, 29, 6);
        g.generateTexture('fireicon', 40, 40); g.destroy();
      }
      const x = i === 0 ? 34 : WIDTH - 34, y = TOP + 34;
      const icon = this.add.image(0, 0, 'fireicon');
      const label = this.add.text(i === 0 ? 26 : -26, 0, 'FIRE!', {
        fontFamily: FONT, fontSize: '18px', color: '#fff', fontStyle: 'bold', backgroundColor: '#7a1410cc',
      }).setOrigin(i === 0 ? 0 : 1, 0.5).setPadding(6, 2, 6, 2);
      const arrow = this.add.triangle(0, 0, 0, -6, 14, 0, 0, 6, 0xffd23f).setOrigin(0, 0.5);
      return this.u(this.add.container(x, y, [arrow, icon, label]).setDepth(9).setVisible(false));
    }

    // Logos for bandit and raid alerts, drawn once.
    makeAlertIcons() {
      if (!this.textures.exists('banditicon')) {
        const g = this.make.graphics({}, false);
        g.fillStyle(0x0e0d11); g.fillCircle(20, 20, 20);
        g.fillStyle(0x3a3440); g.fillCircle(20, 20, 17);
        g.fillStyle(0x0e0d11); g.fillTriangle(20, 4, 7, 34, 33, 34);         // pointed hood
        g.fillStyle(0x17151b); g.fillCircle(20, 22, 9);
        g.fillStyle(0xe9b98f); g.fillRect(13, 19, 14, 4);                    // eye slit
        g.fillStyle(0xffffff); g.fillRect(15, 20, 3, 2); g.fillRect(22, 20, 3, 2);
        g.fillStyle(0xcfd6da); g.fillTriangle(30, 8, 33, 11, 24, 18);        // dagger
        g.generateTexture('banditicon', 40, 40); g.destroy();
      }
      if (!this.textures.exists('eagleicon')) {
        // Rome is coming: a gold eagle with spread wings on purple-red.
        const g = this.make.graphics({}, false);
        g.fillStyle(0x6a4a10); g.fillCircle(20, 20, 20);
        g.fillStyle(0x8f2620); g.fillCircle(20, 20, 17);
        g.fillStyle(0xffd23f);
        g.fillTriangle(20, 14, 3, 9, 8, 22); g.fillTriangle(20, 14, 37, 9, 32, 22);   // wings
        g.fillTriangle(5, 12, 9, 25, 14, 18); g.fillTriangle(35, 12, 31, 25, 26, 18);
        g.fillEllipse(20, 21, 9, 15);                                                  // body
        g.fillCircle(20, 11, 4); g.fillTriangle(22, 10, 26, 12, 22, 13);               // head + beak
        g.fillTriangle(15, 28, 25, 28, 20, 35);                                         // tail
        g.fillStyle(0x8f2620); g.fillRect(14, 30, 12, 2);                              // the perch
        g.generateTexture('eagleicon', 40, 40); g.destroy();
      }
      if (!this.textures.exists('raidicon')) {
        const g = this.make.graphics({}, false);
        g.fillStyle(0x7a1410); g.fillCircle(20, 20, 20);
        g.lineStyle(3, 0x8a6a3a, 1); g.lineBetween(6, 6, 34, 34); g.lineBetween(34, 6, 6, 34);   // crossed pikes
        g.fillStyle(0xdfe6ea); g.fillTriangle(4, 4, 11, 6, 6, 11); g.fillTriangle(36, 4, 29, 6, 34, 11);
        g.fillStyle(0xd23a1c); g.fillCircle(20, 21, 10);                      // round shield
        g.lineStyle(2, 0xffd23f, 1); g.strokeCircle(20, 21, 10);
        g.fillStyle(0xffd23f); g.fillCircle(20, 21, 3);
        g.generateTexture('raidicon', 40, 40); g.destroy();
      }
    }

    makeAlertBadge(i, tex, text, slot, bg) {
      this.makeAlertIcons();
      const x = i === 0 ? 34 : WIDTH - 34, y = TOP + 34 + slot * 50;
      const icon = this.add.image(0, 0, tex);
      const label = this.add.text(i === 0 ? 26 : -26, 0, text, {
        fontFamily: FONT, fontSize: '18px', color: '#fff', fontStyle: 'bold', backgroundColor: bg,
      }).setOrigin(i === 0 ? 0 : 1, 0.5).setPadding(6, 2, 6, 2);
      const arrow = this.add.triangle(0, 0, 0, -6, 14, 0, 0, 6, 0xffd23f).setOrigin(0, 0.5);
      return this.u(this.add.container(x, y, [arrow, icon, label]).setDepth(9).setVisible(false));
    }

    // Point a badge's arrow from the player's cursor to the nearest of the spots (map tiles).
    aimBadge(badge, i, spots, text, key) {
      const show = spots.length > 0 && this.mode === 'play';
      badge.setVisible(show);
      this.badgeSeen = this.badgeSeen || {};
      const k = key + i;
      if (!show) { this.badgeSeen[k] = 0; return; }
      const cur = this.cursors[i], c = isoC(cur.x, cur.y);
      let near = null, nd = Infinity;
      for (const sp of spots) { const p = isoC(sp.x, sp.y, sp.w || 1, sp.h || 1), d = Math.hypot(p.x - c.x, p.y - c.y); if (d < nd) { nd = d; near = p; } }
      const [arrow, icon, label] = badge.list;
      label.setText(text);
      arrow.setRotation(Math.atan2(near.y - c.y, near.x - c.x));
      arrow.setPosition(Math.cos(arrow.rotation) * 22, Math.sin(arrow.rotation) * 22);
      arrow.setVisible(nd > 60);
      if (spots.length > (this.badgeSeen[k] || 0)) this.tweens.add({ targets: icon, scale: { from: 1.8, to: 1 }, duration: 400, ease: 'Back.easeOut' });
      this.badgeSeen[k] = spots.length;
      badge.setAlpha(0.75 + 0.25 * Math.sin(this.time.now / 160));
    }

    updateFireBadges() {
      const sim0 = this.sim;
      this.panels.forEach((P, i) => {
        if (!P.bandit) return;
        const bl = sim0.blockade;
        this.aimBadge(P.bandit, i, bl ? [bl] : [], 'BANDITS!', 'b');
        const raids = (sim0.raids || []).map(r => ({ x: r.x, y: r.y }));
        const sc = sim0.scout;
        const spots = raids.length ? raids : sc ? [sc] : [];
        this.aimBadge(P.raid, i, spots, raids.length ? (sim0.invasion && !sim0.invasionDone ? (sim0.invasion.fled ? 'CARTHAGE FLEES' : 'CARTHAGE! ' + Math.round(sim0.invasionMen())) : 'RAID!' + (raids.length > 1 ? ' x' + raids.length : '')) : 'RAID IN ' + Math.max(0, sc ? sc.month - sim0.month : 0), 'r');
        // Rome is coming (then: here) - where its army marches in, then where it fights.
        const R = sim0.rescue, rf = sim0.rescueFrom;
        const rs = R ? R.bands.filter(B => B.men > 0.5) : rf && !sim0.invasionDone ? [rf] : [];
        const romans = R ? Math.round(R.bands.reduce((t2, B) => t2 + B.men, 0)) : 0;
        this.aimBadge(P.rescue, i, sim0.invasionDone ? [] : rs, R ? (R.cheerUntil ? 'VICTORY!' : 'ROME ' + romans) : 'ROME IN ' + Math.max(0, (sim0.rescueAt || 0) - sim0.month), 'e');
      });
      const sim = this.sim;
      this.panels.forEach((P, i) => {
        const fires = [...sim.buildings.values()].filter(b => b.burning && b.owner === i);
        const badge = P.fire;
        badge.setVisible(fires.length > 0 && this.mode === 'play');
        if (!fires.length) { this.fireSeen = this.fireSeen || [0, 0]; this.fireSeen[i] = 0; return; }
        const cur = this.cursors[i], c = isoC(cur.x, cur.y);
        let near = null, nd = Infinity;
        for (const b of fires) { const p = isoC(b.x, b.y, b.w, b.h), d = Math.hypot(p.x - c.x, p.y - c.y); if (d < nd) { nd = d; near = p; } }
        const [arrow, icon, label] = badge.list;
        label.setText('FIRE!' + (fires.length > 1 ? ' x' + fires.length : ''));
        arrow.setRotation(Math.atan2(near.y - c.y, near.x - c.x)).setX(0).setY(0);
        arrow.setPosition(Math.cos(arrow.rotation) * 22, Math.sin(arrow.rotation) * 22);
        arrow.setVisible(nd > 60);
        // Pop in when a new fire starts, then pulse.
        this.fireSeen = this.fireSeen || [0, 0];
        if (fires.length > this.fireSeen[i]) {
          this.tweens.add({ targets: icon, scale: { from: 1.8, to: 1 }, duration: 400, ease: 'Back.easeOut' });
        }
        this.fireSeen[i] = fires.length;
        badge.setAlpha(0.75 + 0.25 * Math.sin(this.time.now / 160));
      });
    }

    updateHud() {
      const sim = this.sim;
      this.updateFireBadges();
      // Music follows the city that is furthest along: tents/hovels, any House, a Senate.
      if (window.CaesarMusic) {
        let st = 0;
        for (const b of sim.buildings.values()) {
          if (b.type === 'senate') { st = 2; break; }
          if (b.type === 'house' && b.level >= 2 && b.pop > 0) st = 1;
        }
        CaesarMusic.setStage(st);
      }
      sim.players.forEach((p, i) => {
        const P = this.panels[i];
        const sign = p.income >= 0 ? '+' : '';
        P.money.setText((this.midas ? '\u221e' : Math.floor(p.money)) + ' denarii (' + sign + p.income.toFixed(1) + ')');
        P.money.setColor(p.money < 0 ? '#ff6b5e' : COLORS.gold);
        P.people.setText('People ' + p.pop);
        const happy = p.mood >= CFG.moodToArrive;
        P.mood.setText('Mood ' + Math.round(p.mood) + (p.moodReason === 'happy' ? '  (happy)' : '  - ' + p.moodReason));
        P.mood.setColor(happy ? '#9be07a' : p.mood < CFG.moodToLeave ? '#ff6b5e' : '#ffb347');
        const ts = p.tierShare || [], pct = v => v == null ? '-' : Math.round(v * 100) + '%';
        P.stats.setText('Jobs ' + p.employed + '/' + p.jobs);
        // Share of jobs filled, by group: one at a time, rolling up from below every 2.2 s.
        const now = this.time.now;
        const shares = ts.some(v => v != null && v < 0.99)
          ? [['food', ts[0]], ['prefects', ts[1]], ['other', ts[2]]].filter(([, v]) => v != null).map(([k, v]) => k + ' ' + pct(v))
          : ['all jobs filled'];
        const k = Math.floor(now / 2200) % shares.length, since = now % 2200;
        P.pct.setText(shares[k]).setColor(shares.length > 1 ? '#ffb347' : COLORS.dim);
        P.pct.setY(P.pct.box.y + 1 + (since < 300 ? 16 * (1 - since / 300) : 0));
        // Goods: a ticker sliding left, so it reads left to right.
        const goods = 'Food ' + Math.floor(p.food) + '  ·  Fish ' + Math.round(p.fishShare * 100) + '%' +
          (p.trade > 0 ? '  ·  Trade +' + p.trade.toFixed(1) : '') + (p.port ? '  ·  Port ' + (p.port > 0 ? '+' : '') + Math.round(p.port) : '') +
          '  ·  Stone ' + Math.floor(p.stone) + '  ·  Iron ' + Math.floor(p.iron) + '  ·  Tools ' + Math.floor(p.tools) + '  ·  Arms ' + Math.floor(p.weapons) +
          '  ·  Soldiers ' + Math.round(sim.forts().filter(f => f.owner === i).reduce((t, f) => t + f.soldiers, 0)) + '        ';
        P.goods.setText(goods);
        const one = P.goods.width;
        P.goods.setText(goods + goods);
        P.goods.setX(P.goods.box.x - (now * 0.035) % Math.max(1, one));
        const cur = this.cursors[i];
        let tx = P.title.x;
        P.tools.forEach((t, k) => {
          // Slot 4 shows farm or wharf, slot 9 whichever of quarry / mine / smithery is picked,
          // slot 10 (key 0) the Senate or the trading post.
          const group = k === 3 ? GROUP4 : k === 5 ? GROUP6 : k === 8 ? GROUP9 : k === 9 ? GROUP0 : null;
          const inGroup = !!group && group.includes(cur.tool);
          const type = inGroup ? TOOLS[cur.tool] : group ? TOOLS[group[0]] : TOOLS[k];
          const sel = inGroup || (!group && k === cur.tool);
          const label = k === 8 && !inGroup ? 'Industry' : SHORT[type];
          t.setText((k === 9 ? 0 : k + 1) + ' ' + label);
          t.setBackgroundColor(sel ? PHEX[i] + '66' : 'transparent').setColor(sel ? '#fff' : '#d8cdb8');
          t.setX(tx);
          const ic = P.icons[k], key = ICON_ART[type] || type;
          if (this.textures.exists(key)) {
            if (ic.texture.key !== key) ic.setTexture(key);
            const sc = Math.min(30 / ic.height, (t.width + 6) / ic.width);
            ic.setScale(sc).setPosition(tx + t.width / 2, t.y + t.height / 2).setAlpha(sel ? 1 : 0.5);
          } else ic.setAlpha(0);
          tx += t.width;
        });
        // The picked building's price leads the info line.
        const bd = CFG.buildings[TOOLS[cur.tool]];
        const price = bd ? 'Cost ' + bd.cost + (bd.stone ? ' + ' + bd.stone + ' stone' : '') + '  ·  ' : '';
        // A house shows whether this spot has water and a market before you build.
        let homeNote = '';
        if (TOOLS[cur.tool] === 'senate' && bd.popShare && sim.players[i].pop > 0) {
          const share = sim.auraPopShare(i, this.footprint(i));
          homeNote = 'People in its area ' + Math.round(share * 100) + '% / ' + Math.round(bd.popShare * 100) + '%' + (share < bd.popShare ? ' (too few)' : '') + '  ·  ';
        }
        if (TOOLS[cur.tool] === 'house') {
          const r = this.reachFor(i, this.footprint(i));
          if (r) homeNote = (r.water ? 'WATER yes' : 'NO WATER') + '  ·  ' + (r.market !== null ? 'MARKET ' + r.market + ' tiles' : 'NO MARKET') +
            (r.onRoad ? '' : '  ·  NO ROAD') + '  ·  ';
        }
        this.fitText(P.info, price + homeNote + this.describe(i), 440);
      });
      this.center.month.setText('Month ' + sim.month + '   ·   ' + this.clock(this.playSeconds));
      const GOAL_POP = goalOf(sim.cfg);
      this.center.pop.setText('Population ' + sim.totalPop + (sim.endless ? '  (victory!)' : sim.cfg.invasion && sim.invasionAt ? '  ·  INVASION' : ' / ' + GOAL_POP + (sim.cfg.invasion ? ' (invasion)' : '')));
      const g = this.progressG;
      g.clear();
      g.fillStyle(0x3a332b); g.fillRoundedRect(490, 62, 300, 14, 6);
      const p1 = Math.min(1, sim.players[0].pop / GOAL_POP);
      const p2 = Math.min(1 - p1, sim.players[1].pop / GOAL_POP);
      g.fillStyle(PCOL[0]); g.fillRect(492, 64, 296 * p1, 10);
      g.fillStyle(PCOL[1]); g.fillRect(492 + 296 * p1, 64, 296 * p2, 10);
      const status = [];
      if (this.paused) status.push('PAUSED (P)');
      if (this.speed > 1) status.push('Speed x' + this.speed + ' (F)');
      if (!this.autoCam) status.push('Camera: whole map (C)');
      const fires = [...sim.buildings.values()].filter(b => b.burning).length;
      if (fires) status.push(fires + ' fire' + (fires > 1 ? 's' : '') + ' burning!');
      if (sim.brokeMonths > 0) status.push('Both in debt! ' + (CFG.brokeMonthsToLose - sim.brokeMonths) + ' months to ruin');
      if (this.testMode) status.push('Test mode');
      if (this.midas) status.push('Endless money');
      if (this.rain) status.push('Low fire risk');
      if (sim.invasion && !sim.invasionDone) status.unshift('CARTHAGE ' + Math.round(sim.invasionMen()) + (sim.rescue ? '  vs  ROME ' + Math.round(sim.rescue.bands.reduce((t, B) => t + B.men, 0)) : sim.rescueAt ? ' · Rome arrives in ~' + Math.max(0, sim.rescueAt - sim.month) + ' months' : ' · wrecked ' + sim.invasion.wrecked + '/' + CFG.invasion.rescueAfter + ' (then Rome comes)'));
      else if (sim.invasionAt && !sim.invasionDone) status.unshift('Great army arrives in ~' + Math.max(0, sim.invasionAt - sim.month) + ' months' + (sim.scout ? ' from the ' + sim.scout.side.toUpperCase() : ''));
      if (!sim.invasion && sim.raids && sim.raids.length) status.unshift(sim.raids.length > 1 ? sim.raids.length + ' RAIDS!' : 'RAIDERS ATTACKING!');
      else if (sim.raidsActive && !sim.invasion) status.push('Next raid ~' + Math.max(0, sim.nextRaid - sim.month) + ' months' + (sim.scout ? ' from the ' + sim.scout.side.toUpperCase() : ''));
      sim.players.forEach((pl, k) => { if (pl.walled) status.push('P' + (k + 1) + ' WALLED'); });
      if (sim.linked) status.unshift('LINKED CITIES: shared prefects, water, markets, goods');
      else if (sim.senateOf(0) && sim.senateOf(1)) status.unshift('Separate cities: far trade pays more');
      if (this.mode === 'inspect') status.unshift('Inspecting the map (Esc back)');
      this.center.status.setText(status.join('   ·   ') || (sim.cfg.tutorialMap ? 'Tutorial map: grow ' + (sim.cfg.solo ? 'your city' : 'both cities') + ' to ' + goalOf(sim.cfg) + ' people' : sim.cfg.solo ? 'One player: grow your city (WASD or arrows)' : 'Grow both cities together'));
      this.updateTutorial();
      const solo = !!this.solo && this.mode !== 'title';
      this.soloCover.setVisible(solo); this.soloText.setVisible(solo);
      if (solo) ['fire', 'bandit', 'raid', 'rescue'].forEach(k => this.panels[1][k] && this.panels[1][k].setVisible(false));
      this.center.status.setColor(fires || sim.brokeMonths > 0 || (sim.raids && sim.raids.length) ? '#ff6b5e' : sim.linked ? '#ffd23f' : COLORS.dim);
    }

    makeTutorialBox() {
      const W = 640, H = 104, cx = WIDTH / 2, by = TOP + VIEW_H - 150;
      const box = this.u(this.add.container(cx, by - H / 2)).setDepth(9).setVisible(false);
      const bg = this.add.graphics();
      const pic = this.add.image(-W / 2 + 56, 6, 'tent');
      const badge = this.add.graphics();
      const keyT = this.add.text(-W / 2 + 56, H / 2 - 16, '', { fontFamily: FONT, fontSize: '15px', color: '#2a1f12', fontStyle: 'bold' }).setOrigin(0.5);
      const tick = this.add.text(-W / 2 + 56, 4, '✔', { fontFamily: FONT, fontSize: '56px', color: '#7dff6a', stroke: '#173d0c', strokeThickness: 6 }).setOrigin(0.5).setVisible(false);
      const head = this.add.text(-W / 2 + 116, -H / 2 + 10, '', { fontFamily: FONT, fontSize: '12px', color: '#c9a95a', fontStyle: 'bold' });
      const dots = this.add.graphics();
      const text = this.add.text(-W / 2 + 116, -H / 2 + 30, '', { fontFamily: FONT, fontSize: '16px', color: '#ffe9a8', fontStyle: 'bold', wordWrap: { width: W - 132 }, lineSpacing: 2 });
      const sub = this.add.text(-W / 2 + 116, H / 2 - 24, '', { fontFamily: FONT, fontSize: '13px', color: '#ffb347', fontStyle: 'bold' });
      const pic2 = this.add.image(W / 2 - 52, 0, 'tent').setVisible(false);
      const pic2L = this.add.text(W / 2 - 52, H / 2 - 11, '', { fontFamily: FONT, fontSize: '11px', color: '#c9e08a', fontStyle: 'bold' }).setOrigin(0.5);
      box.add([bg, pic, tick, badge, keyT, head, dots, text, sub, pic2, pic2L]);
      this.tutBox = { box, bg, pic, badge, keyT, tick, head, dots, text, sub, pic2, pic2L, W, H, H0: H, by, cx, shown: -1, ackUntil: 0 };
    }

    // Draws the box: gold normally, green while it says "Good!".
    paintTutorialBox(k, good) {
      const T = this.tutBox, W = T.W, H = T.H, n = TUTORIAL.length;
      T.bg.clear();
      const top = -T.H0 / 2;   // the box grows downward when the text needs more lines
      T.bg.fillStyle(good ? 0x1f4a14 : 0x2a1f12, 0.94).fillRoundedRect(-W / 2, top, W, H, 10);
      T.bg.lineStyle(3, good ? 0x7dff6a : 0xf2c14e, 1).strokeRoundedRect(-W / 2, top, W, H, 10);
      // The picture sits on a little patch of grass.
      T.bg.fillStyle(good ? 0x2f6a1e : 0x56682f, 1).fillRoundedRect(-W / 2 + 10, top + 10, 92, T.H0 - 20, 8);
      T.dots.clear();
      for (let i = 0; i < n; i++) {
        const done = i < k, cur = i === k;
        T.dots.fillStyle(done ? 0x7dff6a : cur ? 0xf2c14e : 0x5a4a32, 1).fillCircle(W / 2 - 16 - (n - 1 - i) * 14, -T.H0 / 2 + 16, cur ? 5 : 4);
      }
    }

    showTutorialStep(k) {
      const T = this.tutBox, sim = this.sim, n = TUTORIAL.length;
      const st = TUTORIAL[k];
      T.shown = k; T.tick.setVisible(false);
      this.paintTutorialBox(k, false);
      const pic = st ? st.pic : 'house';
      T.pic.setTexture(SPR[pic] ? pic : 'tent').setVisible(true).setAlpha(1);
      T.pic.setScale(Math.min(2.2, 84 / T.pic.width, 80 / T.pic.height));
      T.badge.clear(); T.keyT.setText('');
      if (st && st.key) {
        T.keyT.setText('KEY ' + st.key);
        const bw = T.keyT.width + 14;
        T.badge.fillStyle(0xf2c14e, 1).fillRoundedRect(T.keyT.x - bw / 2, T.keyT.y - 11, bw, 22, 5);
        T.badge.lineStyle(2, 0x2a1f12, 1).strokeRoundedRect(T.keyT.x - bw / 2, T.keyT.y - 11, bw, 22, 5);
      }
      T.head.setText(st ? 'STEP ' + (k + 1) + ' OF ' + n : 'LAST STEP');
      // A second picture (the farm step shows what fertile land looks like).
      const p2 = st && st.pic2 && this.textures.exists(st.pic2);
      T.pic2.setVisible(!!p2); T.pic2L.setText(p2 ? st.pic2label : '');
      T.text.setWordWrapWidth(T.W - 132 - (p2 ? 96 : 0));
      if (p2) {
        T.pic2.setTexture(st.pic2).setScale(Math.min(1.8, 78 / this.textures.get(st.pic2).getSourceImage().width, 52 / this.textures.get(st.pic2).getSourceImage().height));
        
        T.bg.lineStyle(2, 0xc9e08a, 1).strokeRoundedRect(T.pic2.x - 41, T.pic2.y - 28, 82, 56, 4);
      }
      T.text.setText(st ? (sim.cfg.solo && st.solo ? st.solo : st.text) : this.tutGoalText());
      T.sub.setText(st ? ((sim.cfg.solo && st.soloSub !== undefined ? st.soloSub : st.sub) || '') : '');
      // Lay out: the second line goes under the main text; the box grows to fit both.
      T.sub.setWordWrapWidth(T.W - 132 - (p2 ? 96 : 0)).setY(T.text.y + T.text.height + 4);
      const need = Math.max(T.H0, (T.sub.text ? T.sub.y + T.sub.height : T.text.y + T.text.height) + 12 + T.H0 / 2);
      if (need !== T.H) {
        T.H = need; T.box.y = T.by - (T.H - T.H0 / 2);
        this.paintTutorialBox(k, false);
        if (p2) T.bg.lineStyle(2, 0xc9e08a, 1).strokeRoundedRect(T.pic2.x - 41, T.pic2.y - 28, 82, 56, 4);
      }
      // Slide in from the right.
      T.box.x = T.cx + 60; T.box.alpha = 0;
      this.tweens.add({ targets: T.box, x: T.cx, alpha: 1, duration: 350, ease: 'Cubic.out' });
    }

    // Farm / quarry steps: a pulsing gold patch on the nearest fertile land or grey rocks, with a label.
    drawTerrainHint(hint) {
      const on = !!hint;
      if (!this.tutG || !this.tutG.scene) {
        this.tutG = this.w(this.add.graphics()).setDepth(800000);   // over rocks and trees, so the patch always shows
        this.tutLabel = this.w(this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '15px', color: '#fff6c0', fontStyle: 'bold', backgroundColor: '#3d4a14cc' })
          .setOrigin(0.5, 1).setPadding(6, 2, 6, 2).setDepth(900002));
      }
      const g = this.tutG; g.clear(); this.tutLabel.setVisible(false);
      if (!on) return;
      const sim = this.sim, c = this.cursors[0], F = Sim.TERRAIN[hint[0]];
      this.tutLabel.setText(hint[1]);
      // The patch nearest your cursor (anywhere on the map), found once per cursor spot.
      const key = hint[0] + c.x + ',' + c.y;
      if (this.fertileKey !== key) {
        this.fertileKey = key;
        let best = null;
        for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
          if (sim.terrainAt(x, y) !== F) continue;
          const dd = Math.abs(x - c.x) + Math.abs(y - c.y);
          if (!best || dd < best.d) best = { x, y, d: dd };
        }
        const patch = [];
        if (best) {
          const seen = new Set([best.x + best.y * MW]), q = [best];
          while (q.length && patch.length < 400) {
            const t = q.shift(); patch.push(t);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const x = t.x + dx, y = t.y + dy, i = x + y * MW;
              if (x < 0 || y < 0 || x >= MW || y >= MH || seen.has(i) || sim.terrainAt(x, y) !== F) continue;
              seen.add(i); q.push({ x, y });
            }
          }
        }
        this.fertilePatch = { best, patch };
      }
      const { best, patch } = this.fertilePatch;
      const a = 0.2 + 0.15 * Math.sin(this.time.now / 260);
      g.fillStyle(0xffd23f, a);
      for (const t of patch) g.fillPoints(this.diamondPts(t.x, t.y, 1, 1, 0.06), true);
      if (best) { const p = isoC(best.x, best.y); this.tutLabel.setPosition(p.x, p.y - 14).setVisible(true); }
    }

    tutGoalText() {
      const sim = this.sim;
      return 'Grow ' + (sim.cfg.solo ? 'your city' : 'both cities') + ' to ' + goalOf(sim.cfg) + ' people' + (sim.cfg.solo ? '' : ' together') + ' (now ' + sim.totalPop + ').';
    }

    // Tutorial map: show the first step not done yet. When one is done: a green "Good!" with a tick
    // and what comes next, for about 3 seconds, then the next step slides in.
    updateTutorial() {
      const sim = this.sim, on = !!sim.cfg.tutorialMap && this.mode === 'play', T = this.tutBox;
      T.box.setVisible(on);
      if (!on) { T.shown = -1; return; }
      let k = this.tutStep || 0;
      while (k < TUTORIAL.length && TUTORIAL[k].done(sim)) k++;
      const now = this.time.now;
      if (k > (this.tutStep || 0)) {
        this.tutStep = k;
        T.ackUntil = now + 3000;
        this.paintTutorialBox(k, true);
        T.pic.setAlpha(0.45); T.tick.setVisible(true).setScale(0.3);
        this.tweens.add({ targets: T.tick, scale: 1, duration: 300, ease: 'Back.out' });
        T.badge.clear(); T.keyT.setText(''); T.sub.setText(''); T.pic2.setVisible(false); T.pic2L.setText('');
        T.head.setText('STEP DONE');
        T.text.setText('Good! Now we\'re going to ' + (k < TUTORIAL.length ? TUTORIAL[k].next : 'grow to ' + goalOf(sim.cfg) + ' people') + '…');
        this.tweens.add({ targets: T.box, scale: 1.06, yoyo: true, duration: 140 });
        return;
      }
      this.drawTerrainHint(TUTORIAL[k] && now >= T.ackUntil ? TUTORIAL[k].hint : null);
      if (now < T.ackUntil) return;
      if (T.shown !== k) {
        this.showTutorialStep(k);
        // Prefecture step: a house catches fire, so there's something to put out.
        if (TUTORIAL[k] && TUTORIAL[k].fire && !this.tutFireDone) { this.tutFireDone = true; sim.lessonFire(); }
      }
      else if (k >= TUTORIAL.length) { const g = this.tutGoalText(); if (T.text.text !== g) T.text.setText(g); }
    }

    // ---- Missiles: javelins arc over and stick in the ground; scorpion bolts fly flat and hit
    // with a burst of dust and smoke and leave a scorch mark (Warren 2026-12-13).
    volley(id, kind, from, to, n) {
      const now = this.time.now;
      if (this.paused || now < (this.shotNext.get(id) || 0)) return;
      const gap = (kind === 'bolt' ? 900 : 600) / Math.max(1, this.speed);
      this.shotNext.set(id, now + gap * (0.8 + Math.random() * 0.4));
      const a = isoC(from.x, from.y), b = isoC(to.x, to.y);
      for (let m = 0; m < n; m++) {
        const sx = a.x + (Math.random() - 0.5) * 40, sy = a.y - (kind === 'bolt' ? 26 : 20) + (Math.random() - 0.5) * 14;
        const tx = b.x + (Math.random() - 0.5) * 50, ty = b.y + (Math.random() - 0.5) * 22;
        const dist = Math.hypot(tx - sx, ty - sy);
        this.shots.push({ kind, sx, sy, tx, ty, t0: now + m * 90, dur: (kind === 'bolt' ? 0.9 : 2.2) * dist / Math.max(1, this.speed) + 120,
          arc: kind === 'bolt' ? dist * 0.06 : dist * 0.35 });
      }
      if (this.shots.length > 400) this.shots.splice(0, this.shots.length - 400);
    }

    drawShots(g, now) {
      if (!this.fxLow) this.fxLow = this.w(this.add.graphics()).setDepth(5);   // scorch marks lie on the ground
      const lo = this.fxLow; lo.clear();
      const keep = [];
      for (const s of this.shots) {
        const t = (now - s.t0) / s.dur;
        if (t < 0) { keep.push(s); continue; }
        if (t >= 1) {
          if (s.kind === 'bolt') this.impacts.push({ x: s.tx, y: s.ty, t0: now, seed: Math.random() * 1000 });
          else this.impacts.push({ x: s.tx, y: s.ty, t0: now, stuck: true, ang: Math.atan2(s.ty - s.sy, s.tx - s.sx) });
          continue;
        }
        keep.push(s);
        const pos = u => ({ x: s.sx + (s.tx - s.sx) * u, y: s.sy + (s.ty - s.sy) * u - s.arc * 4 * u * (1 - u) });
        const p = pos(t), q = pos(Math.min(1, t + 0.03));
        const ang = Math.atan2(q.y - p.y, q.x - p.x), L = s.kind === 'bolt' ? 26 : 22;
        const bx = p.x - Math.cos(ang) * L, by = p.y - Math.sin(ang) * L;
        if (s.kind === 'bolt') {
          g.lineStyle(5, 0x3a2418, 1); g.lineBetween(bx, by, p.x, p.y);
          g.lineStyle(3, 0x8a5a32, 1); g.lineBetween(bx, by, p.x, p.y);
          g.fillStyle(0xdfe6ea, 1);
          g.fillTriangle(p.x + Math.cos(ang) * 7, p.y + Math.sin(ang) * 7, p.x - Math.sin(ang) * 3.5, p.y + Math.cos(ang) * 3.5, p.x + Math.sin(ang) * 3.5, p.y - Math.cos(ang) * 3.5);
        } else {
          g.lineStyle(2.5, 0x8a6a3a, 1); g.lineBetween(bx, by, p.x, p.y);
          g.lineStyle(2.5, 0xdfe6ea, 1); g.lineBetween(p.x, p.y, p.x + Math.cos(ang) * 4, p.y + Math.sin(ang) * 4);
        }
      }
      this.shots = keep;
      const live = [];
      for (const m of this.impacts) {
        const age = (now - m.t0) / 1000 * Math.max(1, this.speed);
        if (m.stuck) {                       // a javelin stuck in the ground, fading after a while
          if (age > 2.5) continue; live.push(m);
          const a = 1 - Math.max(0, age - 1.8) / 0.7, ang = Math.min(Math.max(m.ang, 0.6), 2.5);
          g.lineStyle(2.5, 0x8a6a3a, a); g.lineBetween(m.x, m.y, m.x - Math.cos(ang) * 16, m.y - Math.sin(ang) * 16);
          continue;
        }
        if (age > 3.5) continue; live.push(m);
        // scorch mark on the ground
        lo.fillStyle(0x3a2c1c, 0.45 * (1 - age / 3.5)); lo.fillEllipse(m.x, m.y, 30, 11);
        if (age < 0.5) {                    // flying dust
          for (let k = 0; k < 10; k++) {
            const an = Math.PI + (k / 9) * Math.PI, v = 6 + 30 * age + (k * 7 + m.seed) % 9;
            g.fillStyle(0x7a5c3a, 1 - age * 2); g.fillRect(m.x + Math.cos(an) * v, m.y + Math.sin(an) * v * 0.6, 3, 3);
          }
        }
        if (age < 2.6) {                    // smoke rising and spreading, then fading
          for (let k = 0; k < 6; k++) {
            const r = 6 + k % 3 * 2 + age * 6, gx = m.x + Math.sin(m.seed + k * 2.1) * (8 + age * 6), gy = m.y - 6 - age * 16 - k * 3;
            const c = 0xb8b0a2 - (k % 2) * 0x101010;
            g.fillStyle(c, Math.max(0, 0.75 - age * 0.29)); g.fillCircle(gx, gy, r);
          }
        }
      }
      this.impacts = live.slice(-200);
    }

    // Set a one-line text, cutting it short with … so it stays inside its panel.
    // ------------------------------------------------------------ unit gallery (title menu)
    // Four pages: people, soldiers, battles (scripted little fights on loop), and carts & horses.
    // ←/→ page · Space pause · F half speed · Esc back to the title.
    showGallery(page) {
      this.mode = 'gallery';
      this.overlay.setVisible(false);
      if (!this.gal) {
        const box = this.u(this.add.container(0, 0)).setDepth(30);
        const bg = this.add.graphics(), spr = this.add.container(0, 0), fx = this.add.graphics(), labels = this.add.container(0, 0);
        box.add([bg, labels, spr, fx]);
        this.gal = { box, bg, spr, fx, labels, pool: [], n: 0, t: 0, paused: false, half: false };
      }
      const G = this.gal;
      G.box.setVisible(true);
      G.page = (page + GALLERY_PAGES.length) % GALLERY_PAGES.length;
      G.labels.removeAll(true);
      G.bg.clear();
      G.bg.fillStyle(0x15110d, 1).fillRect(0, 0, WIDTH, HEIGHT);
      const label = (x, y, s, size, col, ox = 0, bold = false) => {
        const t = this.add.text(x, y, s, { fontFamily: FONT, fontSize: size + 'px', color: col }).setOrigin(ox, 0);
        if (bold) t.setFontStyle('bold');
        G.labels.add(t); return t;
      };
      label(WIDTH / 2, 14, 'UNIT GALLERY', 34, COLORS.gold, 0.5, true).setFontFamily('Georgia, serif');
      // Page tabs.
      let tx = WIDTH / 2 - GALLERY_PAGES.reduce((a, p) => a + p.length * 9 + 40, 0) / 2;
      GALLERY_PAGES.forEach((p, k) => {
        const t = label(tx, 60, p, 17, k === G.page ? '#fff' : COLORS.dim, 0, k === G.page);
        if (k === G.page) { G.bg.fillStyle(0x7d1a14, 1).fillRoundedRect(tx - 10, 56, t.width + 20, 28, 6); }
        tx += t.width + 40;
      });
      G.help = label(WIDTH / 2, HEIGHT - 28, '', 14, COLORS.dim, 0.5);
      G.cells = [];
      const name = GALLERY_PAGES[G.page];
      if (name === 'Battles') this.layoutBattles(label);
      else this.layoutCards(label, GALLERY_CARDS[name]);
      this.galHelp();
    }

    galHelp() {
      const G = this.gal;
      G.help.setText('←/→ or A/D page  ·  Space ' + (G.paused ? 'play' : 'pause') + '  ·  F ' + (G.half ? 'full speed' : 'half speed') + '  ·  Esc back to the title' +
        (G.paused ? '     [PAUSED]' : '') + (G.half ? '     [HALF SPEED]' : ''));
    }

    galleryKey(code) {
      const G = this.gal;
      if (['Escape', 'Backspace'].includes(code)) { G.box.setVisible(false); this.showOverlay('title', this.titleSel || 0); return; }
      if (['KeyA', 'ArrowLeft', 'KeyQ'].includes(code)) this.showGallery(G.page - 1);
      else if (['KeyD', 'ArrowRight', 'KeyE'].includes(code)) this.showGallery(G.page + 1);
      else if (code === 'Space') { G.paused = !G.paused; this.galHelp(); }
      else if (code === 'KeyF') { G.half = !G.half; this.galHelp(); }
    }

    // A card per unit: name, side, numbers, then a row of little stages (4 facings, then its actions).
    layoutCards(label, cards) {
      const G = this.gal;
      const cols = 3, rows = Math.ceil(cards.length / cols);
      const top = 100, cw = 412, ch = Math.min(250, (HEIGHT - top - 40) / rows - 8);
      cards.forEach((c, k) => {
        const x = 12 + (k % cols) * (cw + 10), y = top + Math.floor(k / cols) * (ch + 8);
        G.bg.fillStyle(0x2a2119, 1).fillRoundedRect(x, y, cw, ch, 8);
        G.bg.lineStyle(1, 0x4a3d2e, 1).strokeRoundedRect(x, y, cw, ch, 8);
        label(x + 12, y + 8, c.name, 17, COLORS.gold, 0, true);
        label(x + cw - 12, y + 10, c.side, 13, c.side === 'Enemy' ? '#ff8a7a' : c.side === 'Rome' ? '#ffd23f' : '#9fd3ff', 1, true);
        label(x + 12, y + 32, c.stats, 12, COLORS.dim);
        const panes = this.galPanes(c);
        const pw = (cw - 16) / panes.length, py = y + 54, ph = ch - 54 - 24;
        panes.forEach((p, j) => {
          const px = x + 8 + j * pw;
          // A patch of grass for each stage.
          G.bg.fillStyle(p.action ? 0x4a5a2a : 0x56682f, 1).fillRoundedRect(px + 3, py, pw - 6, ph, 6);
          G.bg.fillStyle(0x000000, 0.18).fillEllipse(px + pw / 2, py + ph - 16, Math.min(pw - 14, 70), 12);
          label(px + pw / 2, py + ph + 3, p.label, 12, p.action ? '#ffb347' : COLORS.ink, 0.5);
          G.cells.push(Object.assign({ cx: px + pw / 2, cy: py + ph - 16, maxH: ph - 10, maxW: pw - 10, scale: c.scale || 2 }, p));
        });
      });
    }

    // Which stages a card gets: → ← ↑ ↓, then fight / cheer / fire.
    galPanes(c) {
      const out = [];
      if (c.one) return [{ label: 'stands still', key: c.walk, still: true, rate: 999 }];
      if (c.grid && !SPR[c.walk + '_w0']) c = Object.assign({}, c, { grid: false, ud: !!SPR[c.walk + 'u0'] });
      if (c.grid) {
        // Scorpions are built on the map's grid: 4 real facings.
        [['→', ''], ['←', '_w'], ['↓', '_s'], ['↑', '_n']].forEach(([l, s]) => out.push({ label: l, key: c.walk + s, rate: c.rate || 160 }));
      } else {
        out.push({ label: '→', key: c.walk, rate: c.rate || 140 });
        out.push({ label: '←', key: c.walk, flip: true, rate: c.rate || 140 });
        out.push({ label: c.ud ? '↑' : '↑ (side)', key: c.ud ? c.walk + 'u' : c.walk, flip: !c.ud, rate: c.rate || 140 });
        out.push({ label: c.ud ? '↓' : '↓ (side)', key: c.ud ? c.walk + 'd' : c.walk, rate: c.rate || 140 });
      }
      for (const a of c.acts || []) out.push(Object.assign({ action: true, rate: 140 }, a));
      if (c.still) out.forEach(p => { p.still = true; });
      return out;
    }

    // The little fights: each one is a short script that loops.
    layoutBattles(label) {
      const G = this.gal;
      const top = 100, cw = 412, ch = (HEIGHT - top - 40) / 2 - 8;
      GALLERY_BATTLES.forEach((b, k) => {
        const x = 12 + (k % 3) * (cw + 10), y = top + Math.floor(k / 3) * (ch + 8);
        G.bg.fillStyle(0x2a2119, 1).fillRoundedRect(x, y, cw, ch, 8);
        G.bg.fillStyle(0x56682f, 1).fillRoundedRect(x + 8, y + 52, cw - 16, ch - 60, 6);
        // A few darker tufts so it reads as ground.
        for (let i = 0; i < 40; i++) {
          const h = (i * 97 + k * 31) % 1000 / 1000, v = (i * 61 + k * 17) % 1000 / 1000;
          G.bg.fillStyle(i % 3 ? 0x4d5e29 : 0x627437, 1).fillRect(x + 14 + h * (cw - 30), y + 60 + v * (ch - 76), 4, 2);
        }
        label(x + 12, y + 8, b.name, 17, COLORS.gold, 0, true);
        label(x + 12, y + 30, b.text, 12, COLORS.dim);
        G.cells.push({ battle: b.id, cx: x + cw / 2, cy: y + 52 + (ch - 60) * 0.62, x0: x + 8, x1: x + cw - 8, y0: y + 52, y1: y + ch - 8 });
      });
    }

    // One picture from the pool. (x, y) is where the feet of the first frame stand; every frame
    // is pinned at the same anchor as in the game, so wide frames (a throw, a flying bolt) don't jump.
    galSpr(key, x, y, sc = 2, flip = false, ang = 0, alpha = 1) {
      const G = this.gal;
      // Grid-drawn units face the other way with their own picture, not a mirror.
      let gm = flip && GRID_KEY.exec(key);
      if (gm && !SPR[gm[1] + '_w' + gm[2]]) gm = null;
      if (gm) { key = gm[1] + '_w' + gm[2]; flip = false; }
      const s = SPR[key];
      if (!s) return null;
      const refKey = SPR[key.replace(/\d+$/, '0')] ? key.replace(/\d+$/, '0') : key, r = SPR[refKey];
      const rw = this.textures.get(refKey).getSourceImage().width, rh = this.textures.get(refKey).getSourceImage().height;
      let img = G.pool[G.n];
      if (!img) { img = this.add.image(0, 0, key); G.spr.add(img); G.pool.push(img); }
      G.n++;
      img.setTexture(key).setScale(sc * unitScale(key)).setFlipX(flip).setAngle(ang).setAlpha(alpha).setVisible(true);
      const w = img.width, h = img.height;
      const ox = flip ? 1 - s.ax / w : s.ax / w;
      const dx = (rw / 2 - r.ax) * sc * (flip ? -1 : 1), dy = (rh - r.ay) * sc;
      img.setOrigin(ox, s.ay / h).setPosition(Math.round(x - dx), Math.round(y - dy));
      img.feetY = y;
      return img;
    }

    updateGallery(delta) {
      const G = this.gal;
      if (!G || this.mode !== 'gallery') return;
      if (!G.paused) G.t += delta / 1000 * (G.half ? 0.5 : 1);
      G.n = 0; G.fx.clear();
      const ms = G.t * 1000;
      for (const c of G.cells) {
        if (c.battle) { this.galBattle(c, G.t); continue; }
        const f = Math.floor(ms / c.rate) % 4;
        const key = c.still ? c.key : c.key + f;
        if (!SPR[key]) continue;
        // Fit the picture in its stage.
        if (!c.sc) {
          const ref = this.textures.get(c.still ? c.key : c.key + 0).getSourceImage();
          c.sc = Math.min(c.scale, c.maxH / ref.height, c.maxW / ref.width);
        }
        const img = this.galSpr(key, c.cx, c.cy + 4, c.sc, !!c.flip);
        if (c.hop) img.y -= Math.abs(Math.sin(ms / 140)) * 6;
      }
      for (let i = G.n; i < G.pool.length; i++) G.pool[i].setVisible(false);
      G.spr.list.sort((a, b) => (a.feetY || a.y) - (b.feetY || b.y));
    }

    // A javelin or bolt in flight (or stuck in the ground).
    galMissile(kind, x, y, ang, alpha = 1) {
      const g = this.gal.fx, L = kind === 'bolt' ? 22 : 18, c = Math.cos(ang), s = Math.sin(ang);
      if (kind === 'bolt') {
        g.lineStyle(3, 0x4a2e16, alpha).lineBetween(x - c * L, y - s * L, x, y);
        g.fillStyle(0x9aa3ad, alpha).fillTriangle(x + c * 6, y + s * 6, x - s * 3, y + c * 3, x + s * 3, y - c * 3);
        g.lineStyle(2, 0x2a2420, alpha).lineBetween(x - c * L, y - s * L, x - c * (L - 5), y - s * (L - 5));
      } else {
        g.lineStyle(2, 0x8a5a2a, alpha).lineBetween(x - c * L, y - s * L, x, y);
        g.lineStyle(2, 0xcfd6dc, alpha).lineBetween(x - c * 4, y - s * 4, x + c * 2, y + s * 2);
      }
    }

    // A bolt hitting the ground: a scorch mark, a ring of dust and smoke drifting up.
    galImpact(x, y, age) {
      const g = this.gal.fx;
      if (age < 0 || age > 1.8) return;
      g.fillStyle(0x2a1d12, 0.5 * (1 - age / 1.8)).fillEllipse(x, y, 26, 9);
      if (age < 0.4) { const r = 6 + age * 60; g.lineStyle(3, 0xd8c39a, 1 - age / 0.4).strokeEllipse(x, y, r * 2, r * 0.7); }
      for (let i = 0; i < 5; i++) {
        const a = age - i * 0.06; if (a < 0) continue;
        const r = 5 + a * 10, rise = a * 26;
        g.fillStyle(i % 2 ? 0x8e8b86 : 0xb4ada2, Math.max(0, 0.7 - a / 1.8 * 0.7)).fillCircle(x + (i - 2) * 6 + a * 6, y - 4 - rise, r);
      }
    }

    galBattle(c, t) {
      const ms = t * 1000, f4 = r => Math.floor(ms / r) % 4;
      const L = { jav: 3, cav: 6, sco: 3, ele: 5, ban: 7, flee: 6 }[c.battle];
      const u = t % L, loop = Math.floor(t / L);
      const cx = c.cx, cy = c.cy;
      const block = (n, cols, x0, y0, dx = 22, dy = 16) => Array.from({ length: n }, (_, i) => ({ x: x0 + (i % cols) * dx - Math.floor(i / cols) * 8, y: y0 + Math.floor(i / cols) * dy - (i % cols) * 3 }));
      if (c.battle === 'jav') {
        // Javelin men throw in volleys; the pikemen flinch when the javelins land.
        const men = block(6, 2, cx - 150, cy - 30), foe = block(6, 2, cx + 90, cy - 30);
        const throwing = u < 0.5;
        men.forEach((m, i) => this.galSpr(throwing ? 'legionthrow' + Math.min(3, Math.floor(u / 0.125)) : 'legion' + 0, m.x, m.y, 1.6));
        const fly = 0.9, p = (u - 0.3) / fly;
        foe.forEach((m, i) => this.galSpr((p >= 1 && u < 1.9 ? 'raiderhit' : 'raider') + f4(150), m.x + (p >= 1 && u < 1.9 ? Math.sin(ms / 60 + i) * 2 : 0), m.y, 1.6, true));
        men.forEach((m, i) => {
          const tg = foe[i], sx = m.x + 10, sy = m.y - 46, tx = tg.x - 6 + (i % 3) * 6, ty = tg.y - 4;
          if (p >= 0 && p < 1) {
            const x = sx + (tx - sx) * p, y = sy + (ty - sy) * p - Math.sin(p * Math.PI) * 60;
            const vx = tx - sx, vy = (ty - sy) - Math.cos(p * Math.PI) * Math.PI * 60;
            this.galMissile('javelin', x, y, Math.atan2(vy, vx));
          } else if (p >= 1) this.galMissile('javelin', tx, ty, 1.1, Math.max(0, 1 - (u - 0.3 - fly) / 1.5));
        });
      } else if (c.battle === 'cav') {
        // Cavalry gallop in, fight hand to hand, then wheel away.
        const foe = block(6, 2, cx + 60, cy - 30);
        const ride = u < 1.5 ? u / 1.5 : u < 5 ? 1 : 1 - (u - 5);
        const melee = u >= 1.5 && u < 5;
        block(4, 2, cx - 170 + ride * 160, cy - 26, 30, 18).forEach((m, i) =>
          this.galSpr((melee ? 'riderhit' : 'rider') + f4(melee ? 150 : 90), m.x + (melee ? Math.sin(ms / 90 + i) * 3 : 0), m.y, 1.3, u >= 5));
        foe.forEach((m, i) => this.galSpr((melee ? 'raiderhit' : 'raider') + f4(150), m.x, m.y, 1.6, true));
      } else if (c.battle === 'sco') {
        // The scorpion shoots; the bolt slams into the ground by the elephant with dust and smoke.
        const firing = u < 0.45;
        this.galSpr((firing ? 'scorpionhit' : 'scorpion') + (firing ? Math.min(3, Math.floor(u / 0.11)) : 0), cx - 120, cy + 10, 1);
        const ex = cx + 120 - ((t % 12) / 12) * 70;
        const hit = u > 0.9 && u < 1.8;
        this.galSpr((hit ? 'elephanthit' : 'elephant') + f4(170), ex, cy + 6, 0.9, true);
        const sx = cx - 80, sy = cy - 34, tx = ex - 30, ty = cy + 4, p = (u - 0.35) / 0.55;
        if (p >= 0 && p < 1) this.galMissile('bolt', sx + (tx - sx) * p, sy + (ty - sy) * p - Math.sin(p * Math.PI) * 14, Math.atan2(ty - sy, tx - sx));
        this.galImpact(tx, ty, u - 0.9);
        if (u > 0.9) this.galMissile('bolt', tx, ty - 2, 0.35, Math.max(0, 1 - (u - 0.9) / 2));
      } else if (c.battle === 'ele') {
        // The elephant charges the legionaries, throws men aside, backs off; they get up and close ranks.
        const men = block(6, 2, cx + 70, cy - 30);
        const run = u < 1 ? 0 : u < 1.8 ? (u - 1) / 0.8 : u < 3 ? 1 - (u - 1.8) / 1.2 : 0;
        this.galSpr('elephant' + f4(u > 1 && u < 1.8 ? 80 : 170), cx - 150 + run * 190, cy + 4, 0.9, u > 1.8 && u < 3);
        const k = u < 1.8 ? 0 : u < 3.2 ? 1 : u < 4.2 ? 1 - (u - 3.2) : 0;   // knocked -> back up
        men.forEach((m, i) => {
          const thrown = i % 2 === 0 && k > 0;
          const off = thrown ? k * (20 + i * 4) : 0;
          this.galSpr(thrown ? 'romanhit' + (i % 4) : (u > 1.8 && u < 4.2 ? 'romanhit' : 'roman') + f4(150), m.x + off, m.y - (thrown ? Math.sin(Math.min(1, (u - 1.8) / 0.4) * Math.PI) * 18 * (u < 2.2 ? 1 : 0) : 0), 1.6, true, thrown ? (i % 4 ? 80 : -80) * k : 0);
        });
        if (u > 1.7 && u < 2.3) this.galImpact(cx + 50, cy + 2, (u - 1.7) * 0.8);
      } else if (c.battle === 'ban') {
        // Prefects fight the bandits at their roadblock; the bandits run off, the prefects dance, the barricade comes down.
        const fight = u < 4;
        this.galSpr('blockade', cx + 10, cy + 6, 1.4, false, 0, u < 4.5 ? 1 : Math.max(0, 1 - (u - 4.5)));
        block(3, 1, cx - 80, cy - 20, 0, 22).forEach((m, i) => {
          const lunge = fight ? Math.max(0, Math.sin(ms / 120 + i)) * 8 : 0;
          const img = this.galSpr(fight ? 'fighter' + f4(120) : 'dance' + f4(140), m.x + lunge, m.y, 2.2, !fight && Math.floor(ms / 500 + i) % 2 === 1);
          if (!fight && img) img.y -= Math.abs(Math.sin(ms / 140 + i)) * 6;
        });
        block(3, 1, cx + 70, cy - 20, 0, 22).forEach((m, i) => {
          const run = fight ? 0 : (u - 4) * 90;
          if (m.x + run < c.x1 - 10) this.galSpr('bandit' + f4(fight ? 120 : 80), m.x + run, m.y, 2.2, fight);
        });
      } else if (c.battle === 'flee') {
        // Carthage breaks: the men scatter and fan out toward their edge while the legion cheers.
        block(4, 2, cx - 160, cy - 20).forEach((m, i) => {
          const img = this.galSpr('legioncheer' + f4(160), m.x, m.y, 1.4);
          if (img) img.y -= Math.abs(Math.sin(ms / 160 + i)) * 4;
        });
        for (let i = 0; i < 9; i++) {
          const a = (i - 4) * 0.17, run = Math.max(0, u - 0.6) * (70 + (i % 3) * 18);
          const x = cx - 20 + (i % 3) * 18 + Math.cos(a) * run, y = cy - 30 + Math.floor(i / 3) * 16 + Math.sin(a) * run;
          if (x < c.x1 - 12 && y > c.y0 + 30 && y < c.y1 - 2) this.galSpr((u < 0.6 ? 'carthhit' : 'carth') + f4(u < 0.6 ? 150 : 90), x, y, 1.3, false);
        }
      }
      void loop;
    }

    fitText(t, msg, max) {
      if (t.text === msg || (t.fitFrom === msg)) return;
      t.fitFrom = msg;
      t.setText(msg);
      if (t.width <= max) return;
      let lo = 0, hi = msg.length;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; t.setText(msg.slice(0, mid) + '…'); if (t.width <= max) lo = mid; else hi = mid - 1; }
      t.setText(msg.slice(0, lo) + '…');
    }

    // What is under the player's cursor, in plain words.
    describe(i) {
      const cur = this.cursors[i];
      const b = this.sim.buildingAt(cur.x, cur.y);
      const tool = TOOLS[cur.tool];
      if (!b) {
        const t = this.sim.terrainAt(cur.x, cur.y);
        const hb = this.sim.harbour;
        if (hb && cur.x >= hb.x && cur.y >= hb.y && cur.x < hb.x + hb.w && cur.y < hb.y + hb.h) return 'Harbour site: the only place for the port (key 0, press 3 times)';
        if (t === Sim.TERRAIN.WATER) return tool === 'wharf' ? 'Water - a wharf must be part water, part land' : 'Water - cannot build here';
        if (t === Sim.TERRAIN.TREE) return 'Trees - use Clear (1) to chop them down for ' + CFG.treeClearCost;
        if (t === Sim.TERRAIN.ROCK) return 'Rocks - cannot be built on. Build a quarry (9) touching them';
        const soil = t === Sim.TERRAIN.FERTILE ? 'Fertile soil.  ' : t === Sim.TERRAIN.ORE ? 'Iron ore.  ' : '';
        const hints = {
          house: 'House: needs a road within 2 tiles that joins the main road',
          road: 'Road: must join the main road, or nothing on it works (pink = not joined)',
          farm: 'Farm: at least one square on fertile land. Next to a gold-dotted road = its carts reach a market (4 again = wharf)',
          market: 'Market: feeds the yellow houses (nearest market by road). Gold dots = linked markets',
          prefecture: 'Prefecture: prefect walks the shaded roads, stopping fires nearby',
          well: 'Well: water for houses in the square (tents need it). Near water = fountain, in Senate aura = luxury',
          clear: 'Clear: remove one of your own buildings, rubble, or trees (' + CFG.treeClearCost + ' each)',
          tradepost: 'Trading post: within ' + CFG.buildings.tradepost.warehouseRange + ' road tiles of your warehouse. Earns money once both cities have one',
          quarry: 'Quarry: must touch grey rocks. Works only within 5 road tiles of your warehouse (stone goes only there)',
          mine: 'Iron mine: must stand on rusty ore. Works only within 5 road tiles of your warehouse (iron goes only there)',
          wall: 'Wall: ' + CFG.buildings.wall.cost + ' + ' + CFG.buildings.wall.stone + ' stone a tile; on a road = free gatehouse. Green = raiders can\'t reach (forest, rock, water count). Ring your Senate: safe + ' + Math.round(CFG.wallTax * 100) + '% tax',
          barracks: 'Barracks: needs a road. Turns warehouse weapons into soldiers (1 each), who march to your forts',
          fort_jav: 'Javelin fort: no road needed. Holds a legion of ' + CFG.army.legion + ': slow, throws from afar, pikes hurt it less. R / slash = plant the next legion\'s standard',
          fort_cav: 'Cavalry fort: no road needed. Fast legion, hurt more by pikes; its scouts mark where the next raid comes in',
          fort_sco: 'Scorpion fort: no road needed. Bolt-throwers on wheels: shoot from 6 tiles, very slow, weak up close, +50% vs elephants',
          warehouse: 'Warehouse: stores all goods + spare food; markets fetch food from it. White lines = who can reach it',
          wharf: 'Fishing wharf: part water, part land. Its boat sails to the nearest fish shoal - closer = more fish (4 again = farm)',
          smithery: 'Smithery: works only within 10 road tiles of a warehouse. Iron becomes tools (farms within 10 of a warehouse +50%) or weapons',
          senate: 'Senate: one each, never moves. Gold circle = bonus area (x2 inside a closed wall ring). No road needed, never burns - but raiders attack it',
          port: 'Port: one on the whole map, only on the harbour site (anchor sign). Both cities sell spare goods there; it orders stone when a build is short',
        };
        return soil + hints[tool];
      }
      const bl = this.sim.blockade;
      if (bl && Math.abs(cur.x - bl.x) <= 1 && Math.abs(cur.y - bl.y) <= 1) return 'Bandit blockade: strength ' + Math.max(0, Math.round(bl.strength)) + '. Carts and traders are stuck. Prefects within ' + CFG.bandits.crewRange + ' road tiles come to fight' + (bl.noPrefects ? '  -  NO PREFECTURE IN REACH!' : '');
      if (b.owner === Sim.PUBLIC) return 'Main road - settlers arrive along it from both edges of the map';
      const whose = b.owner === i ? '' : ' (' + CFG.players[b.owner].name + ')';
      const noRoad = b.road ? '' : '  -  NOT JOINED TO MAIN ROAD!';
      const fire = b.burning ? '  -  ON FIRE!' : b.risk > 0 ? '  ·  fire risk ' + Math.round(b.risk) + '%' : '';
      if (b.type === 'rubble') return 'Rubble' + whose + ' - burnt down. Use Clear to remove it';
      if (this.sim.isGate(b)) return 'Gatehouse (' + CFG.players[b.gate].name + ') - your people and carts pass, raiders do not. Clear removes the gate, keeps the road';
      if (b.type === 'road') return 'Road' + whose + noRoad;
      if (b.type === 'wall') return 'Wall' + whose + (this.sim.players[b.owner].walled ? '  ·  your Senate is WALLED IN (safe from raids, +' + Math.round(CFG.wallTax * 100) + '% tax)' : '  ·  ring round your Senate not closed yet');
      if (FORT_TYPES.includes(b.type)) {
        const L = b.legion, raid = L && this.sim.raids.find(r => r.id === L.raid);
        const fl = b.flag;
        return CFG.buildings[b.type].name + ' ' + ROMAN_NUM[this.sim.legionNumber(b)] + whose + '  ·  soldiers ' + Math.round(b.soldiers) + '/' + CFG.army.legion + (b.coming ? ' (+' + b.coming + ' coming)' : '') + (b.reserve ? ' (+' + b.reserve + ' waiting for the standard)' : '') +
          '  ·  ' + (raid ? 'FIGHTING RAIDERS' : L ? (fl ? 'guarding the rally flag' : 'marching home') : b.soldiers < CFG.army.minSoldiers ? 'needs ' + CFG.army.minSoldiers + ' soldiers to march (barracks + weapons)' : fl ? 'off to the rally flag' : 'guarding the fort') + fire;
      }
      if (b.type === 'house') {
        const L = CFG.houseLevels[b.level];
        let need;
        if (!b.road) need = 'needs a road joined to the main road';
        else if (!b.water) need = 'NO WATER: build a well or settlers won\'t come' + (b.pop ? ' (people are leaving)' : '');
        else if (!b.fed && !b.hasFish) need = 'needs grain or fish (market by road) to grow';
        else if (!b.fed) need = 'needs grain too (farm + market) to grow';
        else if (!b.hasFish) need = 'needs fish too (wharf + market) to grow';
        else if (!b.aura) need = 'a villa needs your Senate aura';
        else need = 'top level!';
        const mkt = b.marketDist != null ? ' (market ' + b.marketDist + ' tiles)' : b.road ? ' (no market in reach)' : '';
        return L.name + whose + ' ' + b.pop + '/' + L.capacity + ' · water ' + (b.water ? 'yes' : 'no') +
          ' · grain ' + (b.fed ? 'yes' : 'no') + ' · fish ' + (b.hasFish ? 'yes' : 'no') + mkt + this.pantry(b) + ' · ' + need + fire;
      }
      const d = CFG.buildings[b.type];
      let extra = '';
      if (d.food) extra = b.noMarket ? '  ·  NO MARKET OR WAREHOUSE IN REACH' : '  ·  ' + d.food + ' ' + Math.floor(b.stock) + (b.toStore ? ' (to warehouse)' : '');
      if (b.type === 'wharf') extra += b.noShoal ? '  ·  NO FISH SHOAL IN REACH' : '  ·  shoal ' + b.shoalDist + ' tiles out (' + Math.round(this.sim.fishFactor(b) * 100) + '% catch)';
      if (b.type === 'farm') extra += b.tools > 0 ? '  ·  tools (' + b.tools + ' months)' : '  ·  no tools (needs a warehouse with tools within 10 road tiles)';
      if (b.type === 'market') extra = '  ·  grain ' + Math.floor(b.stock) + '  ·  fish ' + Math.floor(b.fish);
      if (b.type === 'smithery') extra = b.noIron ? '  ·  NO IRON IN REACH' : b.noStore ? '  ·  NO WAREHOUSE ROOM' : '  ·  iron ' + Math.floor(b.iron) + '  ·  made ' + Math.floor(b.stock);
      if (b.type === 'well') extra = '  ·  ' + (b.kind === 'luxury' ? 'luxury fountain' : b.kind === 'fountain' ? 'fountain' : 'well') + ', reach ' + b.radius;
      if (d.makes) extra = b.noStore ? '  ·  NO WAREHOUSE IN REACH (or all full)' : '  ·  ' + d.makes + ' waiting ' + Math.floor(b.stock);
      if (b.idle) extra = '  ·  IDLE: NO WAREHOUSE WITHIN ' + d.warehouseRange + ' ROAD TILES';
      if (b.type === 'warehouse') extra = '  ·  ' + Sim.GOODS.filter(g => b.goods[g] > 0).map(g => g + ' ' + Math.floor(b.goods[g])).join(', ') + '  ·  ' +
        Math.max(0, Math.floor(this.sim.storeRoom(b))) + ' free';
      if (b.type === 'tradepost') {
        const pl = this.sim.players[b.owner];
        extra = !this.sim.nearWarehouse(b) ? '  ·  NO WAREHOUSE IN REACH'
          : pl.trade > 0 ? '  ·  trade +' + pl.trade.toFixed(1) + '/month'
          : '  ·  waiting for the other city\'s trading post';
        extra += '  ·  food from traders: grain ' + Math.floor(b.goods.grain) + ', fish ' + Math.floor(b.goods.fish);
      }
      if (b.type === 'port') {
        const t = CFG.portTrade;
        extra = '  ·  ships buy ' + Object.keys(t.sell).map(g => g + ' ' + t.sell[g]).join(', ') + '  ·  sell stone ' + t.buy.stone + ', iron ' + t.buy.iron + '  ·  both cities may use it';
      }
      if (b.type === 'senate') extra = '  ·  aura ' + this.sim.auraRadius(b) + ' tiles: +tax, +mood, instant house levels, +50% farms/quarries/mines' + (b.walled ? '  ·  WALLED: aura x2' : '  ·  close a wall ring round it: aura x2');
      if (b.type === 'barracks') extra = b.noFort ? '  ·  NO FORT WITH ROOM (key 6: javelin / cavalry fort)' : b.noWeapons ? '  ·  NO WEAPONS IN YOUR WAREHOUSES (smithery)' : '  ·  training soldiers';
      if (['farm', 'warehouse', 'prefecture'].includes(b.type) && this.sim.raidsActive) extra += b.walled ? '  ·  walled: safe from raids' : '';
      if (b.raided && this.sim.stepCount - b.raided < 8) extra += '  ·  UNDER ATTACK!';
      if (b.aura) extra += '  ·  in Senate aura';
      const workers = d.workers ? '  ·  workers ' + Math.round(b.workers) + '/' + d.workers +
        (b.road && !b.burning && b.staff < 0.99 ? ' (SHORT OF WORKERS)' : '') : '';
      return d.name + whose + workers + extra + noRoad + fire;
    }

    // How many months of spare food a house has stored.
    pantry(b) {
      const need = b.pop * CFG.foodPerPersonPerMonth;
      if (need <= 0) return '';
      return ' · store ' + (b.food / need).toFixed(1) + ' months';
    }

    clock(s) {
      const m = Math.floor(s / 60), sec = Math.floor(s % 60);
      return m + ':' + String(sec).padStart(2, '0');
    }

    float(i, msg, col) {
      const f = this.footprint(i);
      const p = iso(f.x, f.y);
      this.floatAt(p.x, p.y - 80, msg, col);
    }

    floatAt(x, y, msg, col, size = 24) {
      const t = this.w(this.add.text(x, y, msg, {
        fontFamily: FONT, fontSize: size + 'px', color: col, stroke: '#000', strokeThickness: 5,
      }).setOrigin(0.5, 1).setDepth(900003));
      this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 1400, onComplete: () => t.destroy() });
    }

    // ------------------------------------------------------------ overlays
    makeOverlay() {
      this.overlay = this.u(this.add.container(0, 0));
      const shade = this.add.rectangle(0, 0, WIDTH, HEIGHT, 0x120f0c, 0.85).setOrigin(0);
      this.ovTitle = this.add.text(WIDTH / 2, 40, '', { fontFamily: 'Georgia, serif', fontSize: '56px', color: '#f2c14e' }).setOrigin(0.5, 0);
      this.ovSub = this.add.text(WIDTH / 2, 110, '', { fontFamily: FONT, fontSize: '20px', color: COLORS.ink, align: 'center' }).setOrigin(0.5, 0);
      this.ovBody = this.add.text(WIDTH / 2, 150, '', {
        fontFamily: FONT, fontSize: '14px', color: COLORS.ink, align: 'left', lineSpacing: 1,
      }).setOrigin(0.5, 0);
      this.ovKey = this.add.text(WIDTH / 2, HEIGHT - 55, '', { fontFamily: FONT, fontSize: '20px', color: '#fff' }).setOrigin(0.5, 0);
      this.laurel = this.add.graphics();
      // Title screen: a red ribbon under the big name.
      this.ovRibbon = this.add.text(WIDTH / 2, 0, '', { fontFamily: 'Georgia, serif', fontSize: '28px', color: '#fbeed2', fontStyle: 'bold' }).setOrigin(0.5, 0.5);
      this.menuTexts = [0, 1, 2, 3, 4, 5].map(() => this.add.text(WIDTH / 2, 0, '', {
        fontFamily: 'Georgia, serif', fontSize: '30px', color: COLORS.ink,
      }).setOrigin(0.5, 0));
      const col = (x, origin, color) => this.add.text(x, 0, '', {
        fontFamily: FONT, fontSize: '19px', color, align: origin === 1 ? 'right' : 'center', lineSpacing: 10,
      }).setOrigin(origin, 0);
      this.statCols = [col(WIDTH / 2 - 60, 1, COLORS.dim), col(WIDTH / 2 + 60, 0.5, PHEX[0]), col(WIDTH / 2 + 250, 0.5, PHEX[1])];
      this.sumG = this.add.graphics();
      this.sumTexts = Array.from({ length: 90 }, () => this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '15px', color: COLORS.ink }));
      this.overlay.add([shade, this.laurel, this.ovRibbon, this.ovTitle, this.ovSub, this.ovBody, this.ovKey, ...this.menuTexts, ...this.statCols, this.sumG, ...this.sumTexts]);
      this.toastText = this.u(this.add.text(WIDTH / 2, TOP + 20, '', {
        fontFamily: FONT, fontSize: '20px', color: '#fff', backgroundColor: '#000000aa',
      }).setOrigin(0.5, 0).setPadding(10, 4, 10, 4).setDepth(10).setVisible(false));
      this.tweens.add({ targets: this.ovKey, alpha: 0.35, yoyo: true, repeat: -1, duration: 700 });
    }

    // The how-to text shrinks to fit between the title and the key line.
    fitHowTo(text, top) {
      this.ovBody.setScale(1).setY(top).setText(text);
      const room = HEIGHT - 62 - top;
      if (this.ovBody.height > room) this.ovBody.setScale(room / this.ovBody.height);
    }

    showOverlay(kind, sel = 0) {
      this.mode = kind;
      this.overlay.setVisible(true);
      this.clearSummary();
      const howTo =
        (this.sim && this.sim.cfg.tutorialMap ? 'GOAL      TUTORIAL MAP: follow the gold step box. Grow both cities to ' + this.sim.cfg.winPopulation + ' people. No walls, army, bandits or raids here.\n'
          : CFG.invasion ? 'GOAL      At ' + CFG.invasion.startPop + ' people a great army of ' + CFG.invasion.men + ' invaders comes. Beat it (or hold on until Rome\'s army does) to win.\n'
          : 'GOAL      Grow both cities to ' + CFG.winPopulation + ' people in total. You win or lose together.\n') +
        '               You lose if BOTH players stay in debt for ' + CFG.brokeMonthsToLose + ' months.\n\n' +
        'ROADS     The stone main road crosses the map. Settlers walk in along it.\n' +
        '               Your roads must join it, or nothing on them works (pink road = not joined).\n\n' +
        'GROW      Houses within 2 tiles of a road fill with settlers when mood is 50+ - but only with water.\n' +
        '               Tent = road + well · Hovel = + grain or fish · House = + grain and fish · Villa = + inside your Senate aura.\n' +
        '               Wells near a river or lake are fountains (reach 3), in the Senate aura luxury fountains (4).\n' +
        '               Farms (at least one square on fertile land) and fishing wharfs (key 4 again; on the shore) cart food to markets.\n' +
        '               If a market runs short, the houses closest to it eat first.\n' +
        '               Workers go to food (farms, wharfs, markets) first, then prefectures, then the rest.\n' +
        '               A house drops a level only after 2 months short; its extra family moves to a house with room.\n\n' +
        'FIRE        Buildings slowly heat up (orange flame sign). Prefects walking past halve the risk. Half the risk until a city has ' + CFG.fire.earlyPop + ' people.\n' +
        '               A building that catches fire is lost. A prefect who brings water from a well ends the\n' +
        '               fire at once, before it spreads to the neighbours. Clear the rubble and rebuild.\n\n' +
        'SENATE    Key 0. One each, costs money + stone; build it where at least half your people live. Inside its gold circle:\n' +
        '               more tax and mood, houses level up at once, farms/quarries/mines make 50% more.\n\n' +
        'FOOD       Markets store food and cart it on to linked markets (gold lines). Farms with no market near\n' +
        '               cart to the nearest warehouse; warehouses send food on to the ones near hungry markets (3 months' + "'" + ' stock).\n\n' +
        'TRADE     Key 0 again: one trading post each, near your warehouse. Traders ride the main road to both posts,\n' +
        '               selling food your markets can fetch. Both posts = money, more the further apart. If both Senate areas touch, LINKED:\n' +
        '               prefects, water, markets and warehouse goods are shared, and you may clear the\n' +
        '               buildings of the other city inside the areas (never the Senate). Money stays separate.\n\n' +
        'PORT        Key 0 three times: one port on the map, only on the harbour site (gold PORT SITE marker). Either city' + "'" + 's warehouses\n' +
        '               cart spare goods to it to sell. Warehouses send goods to each other on fast carts, any distance. Build without enough stone and the port orders it; smitheries get iron when short.\n\n' +
        'BANDITS   Once both cities have ' + CFG.bandits.startPop + ' people, bandits now and then block a busy road out in the wild (far from\n' +
        '               Hovels, outside Senate areas). Carts and traders stop. Prefects from both cities band together - weapons double their blows.\n\n' +
        'WALLS      Key 6 again (6 cycles prefecture, wall, barracks, javelin, cavalry and scorpion forts). Walls cost stone; on a road a wall is a free\n' +
        '               gatehouse. Forest, rock and water count as wall. Close a ring round your Senate: safe from raids, +' + Math.round(CFG.wallTax * 100) + '% tax inside.\n\n' +
        'RAIDS       At ' + CFG.raids.startPop + ' people (or the first Senate) barbarians are sighted; ' + CFG.raids.warnMonths + ' months later pikemen raid farms, warehouses\n' +
        '               and prefectures outside walls. Prefects slow them. A Barracks (road) turns weapons into soldiers for your forts (no road).\n' +
        '               Javelins: slow, throw from afar, hurt less. Cavalry: fast, hurt more; their scouts mark where the next raid comes in.\n' +
        '               Legions (' + CFG.army.legion + ' each) guard their fort - or your rally flag (P1 R, P2 /) - and attack raiders or bandits within ' + CFG.army.sight + ' tiles.\n' +
        '               R on a fort brings every standard home. New soldiers wait at the fort and join only when the legion is back.\n\n' +
        'GOODS     Quarries (touching grey rocks) and iron mines (on rusty ore) cart to your nearest warehouse.\n' +
        '               A smithery turns iron into tools (farms +50%) and weapons. Warehouses keep spare food too.\n' +
        '               Key 8 is the warehouse. Key 9 picks quarry, mine or smithery (press again for the next).\n\n' +
        'PLAYER 1   W A S D move · Q/E or 0-9 pick · Space build · Z jump to the other player · X jump to the newest alert (again: older) · R rally flag\n' +
        'PLAYER 2   Arrows move the same way · , . or Numpad 0-9 pick (like 0-9) · Enter or Numpad Enter build · [ or Numpad - jump to the other player · ] or Numpad + newest alert · / rally flag\n' +
        'BOTH         Hold build while moving to draw roads · Esc menu · H help · P pause · F speed · V zoom out · C whole map · M music';
      this.laurel.clear();
      this.ovRibbon.setText('');
      this.ovTitle.setFontSize(56).setY(40).setStroke('#000', 0).setFontStyle('normal');
      this.statCols.forEach(t => t.setText(''));
      this.menuTexts.forEach(t => t.setText(''));
      this.ovBody.setText('').setScale(1).setY(150);
      if (kind === 'title') {
        // Big CIVITAS, the subtitle on a red ribbon, then a short menu.
        this.ovTitle.setText('CIVITAS').setFontSize(124).setY(28).setFontStyle('bold').setStroke('#3a2410', 8);
        this.drawRibbon(WIDTH / 2, 196, 'TWO HILLS OF ROME');
        const cheats = [this.testMode && 'CAESAR: easy fires', this.midas && 'GOLD: endless money', this.rain && 'RAIN: low fire risk'].filter(Boolean);
        this.ovSub.setY(226).setText(cheats.length ? '[' + cheats.join('   ·   ') + ']' : '');
        this.ovKey.setText('W/S or ↑/↓ choose  ·  A/D or ←/→ change  ·  Space or Enter pick');
        this.menuSel = sel; this.confirming = null;
        this.drawMenu();
      } else if (kind === 'help') {
        this.ovSub.setY(110);
        this.ovTitle.setText('How to play');
        this.ovSub.setText('');
        this.fitHowTo(howTo, 120);
        this.ovKey.setText(this.helpFrom ? 'Esc to go back' + (this.helpFrom === 'title' ? ' to the title' : ' to the menu') : 'Press H to carry on');
      } else if (kind === 'menu') {
        this.ovSub.setY(110);
        this.ovTitle.setText('Paused');
        this.ovSub.setText('Month ' + this.sim.month + '  ·  ' + this.sim.totalPop + ' / ' + goalOf(this.sim.cfg) + ' people');
        this.ovKey.setText('W/S or ↑/↓ choose  ·  Space or Enter pick  ·  Esc back to the game');
        this.menuSel = 0; this.confirming = null;
        this.drawMenu();
      } else {
        const won = this.sim.state === 'won';
        this.ovTitle.setText(won ? 'VICTORY' : 'DEFEAT');
        if (won) this.drawLaurel();
        this.ovSub.setY(132);
        this.ovSub.setText(won
          ? (this.sim.invasionDone ? 'The invaders are beaten! Rome salutes you, governors: ' + this.sim.totalPop + ' people, ' + this.clock(this.playSeconds) + ' (' + this.sim.month + ' months).'
            : 'Rome salutes you, governors! Your cities reached ' + this.sim.totalPop + ' people in ' + this.clock(this.playSeconds) + ' (' + this.sim.month + ' months).')
          : 'Both treasuries ran dry. The cities fell into ruin after ' + this.sim.month + ' months.');
        this.drawStats();
        this.ovKey.setText('W/S or ↑/↓ choose  ·  Space or Enter pick  ·  R play again');
        this.menuSel = 0; this.confirming = null;
        this.drawMenu();
      }
    }

    // ------------------------------------------------------------ menus
    menuItems() {
      if (this.confirming) return [
        { label: this.confirming.question, header: true, act: () => {} },
        { label: 'Yes', act: () => { const f = this.confirming.yes; this.confirming = null; f(); } },
        { label: 'No', act: () => { this.confirming = null; this.menuSel = 0; this.drawMenu(); } },
      ].filter(x => !x.header);
      const music = 'Music: ' + (window.CaesarMusic && CaesarMusic.enabled ? 'On' : 'Off');
      if (this.mode === 'title') {
        // Toggles only change the setting; the new world is built once, on Start (building it here lagged ~1.5 s a press).
        const players = d => { this.solo = !this.solo; this.worldStale = true; this.showOverlay('title', 1); };
        const map = d => { this.mapKind = this.mapKind === 'tutorial' ? 'full' : 'tutorial'; this.worldStale = true; this.showOverlay('title', 2); };
        const tut = this.mapKind === 'tutorial';
        return [
          { label: 'Start game', act: () => { window.CaesarMusic && CaesarMusic.start(); this.startPlay(); } },
          { label: 'Players:  ' + (this.solo ? '1' : '2'), side: players, act: players },
          { label: 'Map:  ' + (tut ? 'Tutorial' : 'Full game'), side: map, act: map },
          { label: 'How to play', act: () => { this.titleSel = 3; this.helpFrom = 'title'; this.showOverlay('help'); } },
          { label: 'Unit gallery', act: () => { this.titleSel = 4; this.showGallery(0); } },
          { label: music, act: () => { this.toggleMusic(); this.drawMenu(); } },
        ];
      }
      if (this.mode === 'end') return [
        ...(this.sim.state === 'won' ? [{ label: 'Keep playing', act: () => this.keepPlaying() }] : []),
        { label: 'Detailed summary', act: () => this.showSummary(0) },
        { label: 'Inspect the map', act: () => this.inspect() },
        { label: 'Play again', act: () => this.restart() },
        { label: music, act: () => { this.toggleMusic(); this.drawMenu(); } },
        { label: 'Exit to title screen', act: () => this.exitToTitle() },
      ];
      return [
        { label: 'Resume', act: () => this.startPlay() },
        { label: music, act: () => { this.toggleMusic(); this.drawMenu(); } },
        { label: 'How to play', act: () => { this.helpFrom = 'menu'; this.showOverlay('help'); } },
        { label: 'Restart', act: () => this.ask('Start a new game? This city will be lost.', () => this.restart()) },
        { label: 'Exit to title screen', act: () => this.ask('Leave this game? It will be lost.', () => this.exitToTitle()) },
      ];
    }

    ask(question, yes) {
      this.confirming = { question, yes };
      this.menuSel = 1;   // 'No' is the safe default
      this.drawMenu();
    }

    drawMenu() {
      const items = this.menuItems();
      const title = this.mode === 'title';
      const y0 = this.mode === 'end' ? 430 : title ? 300 : 250;
      const step = this.mode === 'end' ? 48 : title ? 64 : 56;
      this.menuTexts.forEach(t => t.setText(''));
      let row = 0;
      if (this.confirming) {
        this.menuTexts[0].setText(this.confirming.question).setY(y0).setColor(COLORS.gold).setFontSize(26);
        row = 1;
      }
      items.forEach((it, k) => {
        const sel = k === this.menuSel;
        const label = it.side && sel ? '◀   ' + it.label + '   ▶' : it.label;
        this.menuTexts[row + k].setText(sel && !it.side ? '▶  ' + label + '  ◀' : label)
          .setY(y0 + (row + k) * step).setColor(sel ? '#fff' : COLORS.dim).setFontSize(sel ? 32 : 28);
      });
    }

    toggleMusic() {
      if (!window.CaesarMusic) return;
      CaesarMusic.start();
      const on = CaesarMusic.toggle();
      this.toast('Music ' + (on ? 'on' : 'off') + '  (M)');
    }

    // A message across the top of the play area (both players see it). Warnings stay longer, in red.
    toast(msg, hold = 1200, bg = '#000000aa', icon = null) {
      this.toastText.setText(msg).setVisible(true).setAlpha(1).setBackgroundColor(bg);
      this.tweens.killTweensOf(this.toastText);
      this.tweens.add({ targets: this.toastText, alpha: 0, delay: hold, duration: 500, onComplete: () => this.toastText.setVisible(false) });
      // An alert logo at the banner's left end.
      if (!this.toastIcon) this.toastIcon = this.u(this.add.image(0, 0, 'fireicon').setDepth(11).setVisible(false));
      this.tweens.killTweensOf(this.toastIcon);
      if (icon && this.textures.exists(icon)) {
        this.toastIcon.setTexture(icon).setPosition(this.toastText.x - this.toastText.width / 2 - 22, this.toastText.y + this.toastText.height / 2).setVisible(true).setAlpha(1).setScale(1.6);
        this.tweens.add({ targets: this.toastIcon, scale: 1, duration: 400, ease: 'Back.easeOut' });
        this.tweens.add({ targets: this.toastIcon, alpha: 0, delay: hold, duration: 500, onComplete: () => this.toastIcon.setVisible(false) });
      } else this.toastIcon.setVisible(false);
    }

    restart() { this.worldStale = false; this.newGame(); this.startPlay(); }

    // After the game ends: hide the end screen and let both players look round the city.
    // After a win: carry on building the same cities (no more victory screens).
    keepPlaying() {
      this.sim.state = 'playing';
      this.sim.endless = true;
      this.startPlay();
      this.toast('Playing on - your cities keep growing', 3000);
    }

    inspect() {
      this.mode = 'inspect';
      this.overlay.setVisible(false);
      this.held.clear();
      this.cursors.forEach(c => { c.tool = 0; });
      this.toast('Inspecting the map  ·  move with WASD / arrows  ·  C whole map  ·  Esc back');
    }

    clearSummary() {
      if (!this.sumG) return;
      this.sumG.clear();
      this.sumTexts.forEach(t => t.setText('').setVisible(false));
    }

    // A text from the summary pool.
    sumText(k, x, y, text, opts = {}) {
      const t = this.sumTexts[k];
      t.setText(text).setPosition(x, y).setVisible(true).setOrigin(opts.ox || 0, opts.oy || 0)
        .setFontSize(opts.size || 15).setColor(opts.color || COLORS.ink).setFontFamily(opts.serif ? 'Georgia, serif' : FONT);
      return k + 1;
    }

    // Page 0: totals for each governor and the timeline. Pages 1+: a graph over the months.
    showSummary(page) {
      this.mode = 'summary';
      this.summaryPage = page;
      this.overlay.setVisible(true);
      this.laurel.clear();
      this.ovRibbon.setText('');
      this.ovTitle.setFontSize(56).setY(40).setStroke('#000', 0).setFontStyle('normal');
      this.statCols.forEach(t => t.setText(''));
      this.menuTexts.forEach(t => t.setText(''));
      this.ovBody.setText('');
      this.clearSummary();
      const sim = this.sim, g = this.sumG, pages = SUMMARY_PAGES.length + 1;
      this.ovTitle.setText('Detailed summary');
      this.ovSub.setY(110).setText(page === 0 ? 'Totals and timeline' : SUMMARY_PAGES[page - 1][1] + ' over time');
      this.ovKey.setText('← / → (A/D) page ' + (page + 1) + ' of ' + pages + '   ·   Esc or Space back');
      let k = 0;
      if (page === 0) {
        const P = sim.players, st = i => P[i].stats;
        const rows = [
          ['Most people', i => st(i).peakPop], ['Grain grown', i => st(i).made.grain], ['Fish caught', i => st(i).made.fish],
          ['Stone dug', i => st(i).made.stone], ['Iron dug', i => st(i).made.iron], ['Tools made', i => st(i).made.tools],
          ['Weapons made', i => st(i).made.weapons], ['Taxes collected', i => st(i).earned.tax], ['Trade + food sold', i => st(i).earned.trade],
          ['Port sales', i => st(i).earned.port], ['Wages paid', i => st(i).earned.wages], ['Buildings built', i => st(i).built],
          ['Roads laid', i => st(i).roads], ['Lost to fire', i => st(i).burnt],
          ['Soldiers trained', i => st(i).trained || 0], ['Lost to raiders', i => st(i).raided || 0],
        ];
        const x0 = 110, y0 = 160;
        g.fillStyle(0x15120f, 0.92); g.fillRect(x0 - 30, y0 - 20, 1100, 470);
        k = this.sumText(k, x0 + 230, y0, CFG.players[0].name, { ox: 0.5, color: PHEX[0], size: 17 });
        k = this.sumText(k, x0 + 360, y0, CFG.players[1].name, { ox: 0.5, color: PHEX[1], size: 17 });
        rows.forEach(([label, f], r) => {
          const y = y0 + 30 + r * 24;
          if (r % 2 === 0) { g.fillStyle(0xffffff, 0.04); g.fillRect(x0 - 10, y - 3, 450, 23); }
          k = this.sumText(k, x0, y, label, { color: COLORS.dim });
          k = this.sumText(k, x0 + 230, y, String(Math.round(f(0))), { ox: 0.5 });
          k = this.sumText(k, x0 + 360, y, String(Math.round(f(1))), { ox: 0.5 });
        });
        k = this.sumText(k, x0, y0 + 30 + rows.length * 24 + 8, 'Bandits driven off: ' + (sim.banditsBeaten || 0) + '   ·   Raids beaten: ' + (sim.raidsBeaten || 0) + '   ·   Months played: ' + sim.month, { color: COLORS.gold });
        // Timeline on the right.
        const tx = 640, tl = sim.timeline || [];
        k = this.sumText(k, tx, y0, 'Timeline', { color: COLORS.gold, size: 17 });
        g.lineStyle(2, 0x6a5d48, 1); g.lineBetween(tx + 8, y0 + 32, tx + 8, y0 + 32 + Math.max(1, Math.min(tl.length, 18)) * 24 - 10);
        const shown = tl.length > 18 ? tl.slice(0, 17).concat([{ month: tl[tl.length - 1].month, player: -1, text: '... and ' + (tl.length - 17) + ' more' }]) : tl;
        shown.forEach((e, r) => {
          const y = y0 + 30 + r * 24, col = e.player >= 0 ? PCOL[e.player] : 0xf2c14e;
          g.fillStyle(col, 1); g.fillCircle(tx + 8, y + 9, 5);
          k = this.sumText(k, tx + 22, y, 'Month ' + e.month, { color: COLORS.dim, size: 14 });
          k = this.sumText(k, tx + 110, y, e.text, { size: 15, color: e.player >= 0 ? PHEX[e.player] : COLORS.ink });
        });
        if (!tl.length) k = this.sumText(k, tx + 22, y0 + 30, 'Nothing yet', { color: COLORS.dim });
        return;
      }
      // A line graph: one line per governor, months along the bottom.
      const [key] = SUMMARY_PAGES[page - 1], hist = sim.history || [];
      const gx = 160, gy = 170, gw = 960, gh = 440;
      g.fillStyle(0x15120f, 0.92); g.fillRect(gx - 70, gy - 20, gw + 200, gh + 80);
      g.fillStyle(0xffffff, 0.04); g.fillRect(gx, gy, gw, gh);
      const vals = hist.flatMap(h => h.players.map(p => p[key]));
      let lo = Math.min(0, ...vals, 0), hi = Math.max(1, ...vals);
      const nice = v => { const m = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))); return Math.ceil(v / m) * m; };
      hi = nice(hi); if (lo < 0) lo = -nice(-lo);
      const X = i => gx + (hist.length > 1 ? i / (hist.length - 1) : 0.5) * gw, Y = v => gy + gh - (v - lo) / (hi - lo) * gh;
      for (let t = 0; t <= 4; t++) {
        const v = lo + (hi - lo) * t / 4, y = Y(v);
        g.lineStyle(1, 0xffffff, t === 0 ? 0.35 : 0.1); g.lineBetween(gx, y, gx + gw, y);
        k = this.sumText(k, gx - 10, y, String(Math.round(v)), { ox: 1, oy: 0.5, color: COLORS.dim, size: 13 });
      }
      if (lo < 0) { g.lineStyle(1.5, 0xffffff, 0.4); g.lineBetween(gx, Y(0), gx + gw, Y(0)); }
      // Timeline moments as faint markers, so you can see what happened when.
      for (const e of sim.timeline || []) {
        const i = hist.findIndex(h => h.month >= e.month);
        if (i < 0) continue;
        g.lineStyle(1, e.player >= 0 ? PCOL[e.player] : 0xf2c14e, 0.25); g.lineBetween(X(i), gy, X(i), gy + gh);
      }
      if (hist.length) {
        for (let pl = 0; pl < 2; pl++) {
          g.lineStyle(3, PCOL[pl], 1);
          g.beginPath();
          hist.forEach((h, i) => { if (i === 0) g.moveTo(X(i), Y(h.players[pl][key])); else g.lineTo(X(i), Y(h.players[pl][key])); });
          g.strokePath();
          const last = hist[hist.length - 1].players[pl][key];
          g.fillStyle(PCOL[pl], 1); g.fillCircle(X(hist.length - 1), Y(last), 5);
          k = this.sumText(k, X(hist.length - 1) + 10, Y(last) + (pl ? 10 : -10), CFG.players[pl].name + ' ' + last, { oy: 0.5, color: PHEX[pl], size: 14 });
        }
        const months = hist.map(h => h.month), steps = 6;
        for (let t = 0; t <= steps; t++) {
          const i = Math.round((hist.length - 1) * t / steps);
          k = this.sumText(k, X(i), gy + gh + 8, 'M' + months[i], { ox: 0.5, color: COLORS.dim, size: 13 });
        }
      } else k = this.sumText(k, gx + gw / 2, gy + gh / 2, 'No months played yet', { ox: 0.5, color: COLORS.dim });
      k = this.sumText(k, gx + gw / 2, gy + gh + 32, 'Months', { ox: 0.5, color: COLORS.dim, size: 13 });
    }

    exitToTitle() {
      this.newGame();
      this.showOverlay('title');
    }

    // The end-of-game table: one column per governor.
    drawStats() {
      const rows = ['', 'People', 'Tents / hovels / houses', 'Denarii', 'Best mood', 'Food in markets', 'Buildings'];
      const cols = this.sim.players.map((p, i) => {
        const mine = [...this.sim.buildings.values()].filter(b => b.owner === i);
        const homes = [0, 1, 2].map(l => mine.filter(b => b.type === 'house' && b.level === l && b.pop > 0).length);
        return [p.name, p.pop, homes.join(' / '), Math.floor(p.money), Math.round(this.peakMood[i]), Math.floor(p.food),
          mine.filter(b => b.type !== 'road' && b.type !== 'rubble').length];
      });
      const y = 190;
      this.statCols[0].setY(y).setText(rows.join('\n'));
      this.statCols[1].setY(y).setText(cols[0].join('\n'));
      this.statCols[2].setY(y).setText(cols[1].join('\n'));
    }

    // Two gold laurel branches around the title.
    // A red cloth ribbon with folded swallow-tail ends, and its words on it.
    drawRibbon(cx, cy, text) {
      const g = this.laurel;
      this.ovRibbon.setText(text).setPosition(cx, cy);
      const hw = this.ovRibbon.width / 2 + 46, h = 46, tail = 62;
      for (const sd of [-1, 1]) {
        // The tails sit lower and behind, with a dark fold where they meet the band.
        const x0 = cx + sd * (hw - 18), x1 = cx + sd * (hw + tail);
        g.fillStyle(0x7d1a14, 1);
        g.fillPoints([{ x: x0, y: cy - h / 2 + 12 }, { x: x1, y: cy - h / 2 + 12 }, { x: x1 - sd * 20, y: cy + 12 }, { x: x1, y: cy + h / 2 + 12 }, { x: x0, y: cy + h / 2 + 12 }], true);
        g.fillStyle(0x4e0f0b, 1);
        g.fillTriangle(cx + sd * (hw - 18), cy + h / 2, cx + sd * hw, cy + h / 2, cx + sd * (hw - 18), cy + h / 2 + 12);
      }
      g.fillStyle(0xa82a1e, 1);
      g.fillRect(cx - hw, cy - h / 2, hw * 2, h);
      g.fillStyle(0xc8432f, 1);
      g.fillRect(cx - hw, cy - h / 2, hw * 2, 7);
      g.lineStyle(2, 0xf2c14e, 1);
      g.lineBetween(cx - hw + 8, cy - h / 2 + 11, cx + hw - 8, cy - h / 2 + 11);
      g.lineBetween(cx - hw + 8, cy + h / 2 - 7, cx + hw - 8, cy + h / 2 - 7);
    }

    drawLaurel() {
      const g = this.laurel;
      const cx = WIDTH / 2, cy = 70;
      for (const side of [-1, 1]) {
        g.lineStyle(3, 0x9c7a2a, 1);
        // The branch curves from below the title, out and up beside it.
        const pts = [];
        for (let k = 0; k <= 10; k++) {
          const t = k / 10;
          pts.push({ x: cx + side * (60 + 190 * t), y: cy + 40 - 75 * t * t });
        }
        g.strokePoints(pts);
        pts.forEach((p, k) => {
          if (k === 0) return;
          const q = pts[k - 1];
          const ang = Math.atan2(p.y - q.y, p.x - q.x);
          for (const flip of [-1, 1]) {
            const la = ang + flip * 0.9;
            const L = 20 - k * 0.6, W = 6;
            const tip = { x: p.x + Math.cos(la) * L, y: p.y + Math.sin(la) * L };
            const mid = { x: p.x + Math.cos(la) * L / 2, y: p.y + Math.sin(la) * L / 2 };
            const nx = -Math.sin(la) * W / 2, ny = Math.cos(la) * W / 2;
            g.fillStyle(flip > 0 ? 0xf2c14e : 0xd9a63a, 1);
            g.fillPoints([p, { x: mid.x + nx, y: mid.y + ny }, tip, { x: mid.x - nx, y: mid.y - ny }], true);
          }
        });
      }
    }

    startPlay() {
      if (this.worldStale) { this.worldStale = false; this.newGame(); }   // settings changed on the title screen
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
