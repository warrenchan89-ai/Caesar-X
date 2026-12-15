// =====================================================================
//  CIVITAS: TWO HILLS OF ROME - GROUND PAINTER
// ---------------------------------------------------------------------
//  Paints the whole map's ground once, pixel by pixel, so terrain blends
//  naturally instead of showing square tiles:
//    - sandy, pebbly shorelines with rocks just under the water
//    - fertile land as grass with wheat tufts that fade into the grass
//    - low rock outcrops with cliff sides and a short shadow
//    - rusty iron ore patches
//  It paints at "native" pixel size (half the screen size); the game
//  shows it at 2x so it matches the pixel-art sprites.
//  No Phaser here, so it can be tested in node.
// =====================================================================

(function () {
  const S = 8;            // field samples per tile
  const FINE = 20;        // rock column samples per tile (dense, so no holes)

  // Cheap repeatable random numbers from two whole numbers.
  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + (s || 0) * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  // Smooth value noise: cell = size of a blob in samples. Returns -0.5..0.5.
  function vnoise(x, y, cell, seed) {
    const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy);
    let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
    return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty - 0.5;
  }
  // Box blur (repeated = smooth) on a w x h float grid, radius r samples.
  function blur(a, w, h, r, passes) {
    const tmp = new Float32Array(a.length);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < h; y++) {           // rows
        let sum = 0; const row = y * w;
        for (let x = -r; x <= r; x++) sum += a[row + Math.min(w - 1, Math.max(0, x))];
        for (let x = 0; x < w; x++) {
          tmp[row + x] = sum / (2 * r + 1);
          sum += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
        }
      }
      for (let x = 0; x < w; x++) {           // columns
        let sum = 0;
        for (let y = -r; y <= r; y++) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (let y = 0; y < h; y++) {
          a[y * w + x] = sum / (2 * r + 1);
          sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
        }
      }
    }
    return a;
  }
  const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const C = {
    grass: ['#93a65a', '#86994f', '#a3b56a', '#8c9f55'].map(rgb),
    fertBase: rgb('#7f9a45'),
    wheat: ['#d6cf7a', '#c8c06a', '#e4dc9a', '#b9b25c', '#a9b25a'].map(rgb),
    sand: ['#cdbd8c', '#bfae7c', '#d9cb9c'].map(rgb),
    peb: ['#8f8a80', '#a9a397', '#6f6b63', '#c2bcae'].map(rgb),
    deep: rgb('#3f7fb8'), mid: rgb('#4a8fc4'), shal: rgb('#6fb2d6'), foam: rgb('#a8d4e2'),
    gravel: rgb('#b9b09a'),
    ore: rgb('#8f8a55'), oreSpeck: ['#6a3a2c', '#a0502e', '#3e2a26', '#7d6a44'].map(rgb),
    rockTop: ['#b3a794', '#a49884', '#bdb29f', '#9c8f7a'].map(rgb),
    cliff: rgb('#958874'), cliffD: rgb('#6c6152'), cliffL: rgb('#b3a690'),
  };

  /**
   * sim: the simulation (terrain, bridge, w, h, idx).
   * geo: { T, CA, SA, SQ, OX, OY, width, height } in SCREEN pixels (the painter halves them).
   * Returns { w, h, data } : native-size RGBA pixels (alpha 0 outside the map).
   */
  function paint(sim, geo) {
    const { WATER, FERTILE, ROCK, ORE } = sim.constructor.TERRAIN || window.Sim.TERRAIN;
    const MW = sim.w, MH = sim.h, FW = MW * S, FH = MH * S;
    const T = geo.T / 2, OX = geo.OX / 2, OY = geo.OY / 2, CA = geo.CA, SA = geo.SA, SQ = geo.SQ;
    const W = Math.ceil(geo.width / 2), H = Math.ceil(geo.height / 2);

    // Tiles within 2 of each kind (the wobbly edges only appear near the real thing).
    const near = kind => {
      const out = new Uint8Array(MW * MH);
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
        const i = sim.idx(x, y), t = sim.terrain[i];
        if (t !== kind && !(kind === WATER && sim.bridge[i])) continue;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < MW && ny < MH) out[sim.idx(nx, ny)] = 1;
        }
      }
      return out;
    };
    const nW = near(WATER), nF = near(FERTILE), nR = near(ROCK), nO = near(ORE);
    // --- fields on the sample grid
    const wat = new Float32Array(FW * FH), fer = new Float32Array(FW * FH), rk = new Float32Array(FW * FH), ore = new Float32Array(FW * FH);
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
      const i = sim.idx(Math.floor(x / S), Math.floor(y / S)), t = sim.terrain[i], k = y * FW + x;
      const isW = t === WATER || sim.bridge[i];
      wat[k] = (isW ? 1 : 0) + (nW[i] ? vnoise(x, y, S / 3, 11) * 0.9 + vnoise(x, y, 1, 12) * 0.3 : -0.3);
      fer[k] = (t === FERTILE ? 1 : 0) + (nF[i] ? vnoise(x, y, S * 0.42, 13) * 1.2 : -0.3);
      rk[k] = (t === ROCK ? 1 : 0) + (nR[i] ? vnoise(x, y, S / 4, 14) * 0.8 : -0.3);
      ore[k] = (t === ORE ? 1 : 0) + (nO[i] ? vnoise(x, y, S / 3, 15) * 0.8 : -0.3);
    }
    blur(wat, FW, FH, 2, 3); blur(fer, FW, FH, 3, 3); blur(rk, FW, FH, 2, 3); blur(ore, FW, FH, 2, 3);
    // Rock height (in native pixels): low crags on the outcrops.
    const height = new Float32Array(FW * FH);
    let anyRock = false;
    for (let k = 0; k < FW * FH; k++) {
      const base = Math.min(1, Math.max(0, (rk[k] - 0.38) * 3));
      if (base <= 0) continue;
      const x = k % FW, y = (k / FW) | 0;
      const bump = Math.min(1.6, Math.max(0, vnoise(x, y, S * 0.3, 16) * 3.2 + vnoise(x, y, S * 0.12, 19) * 1.6 + 0.6));
      const h = Math.pow(base, 0.6) * (5 + 4 * bump + vnoise(x, y, 1.5, 17) * 3);
      if (h >= 0.6 && geo.rocks !== false) { height[k] = h; anyRock = true; }
    }
    const field = (f, u, v) => {   // bilinear lookup at map point (u, v)
      const fx = Math.min(FW - 1.001, Math.max(0, u * S - 0.5)), fy = Math.min(FH - 1.001, Math.max(0, v * S - 0.5));
      const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, k = iy * FW + ix;
      return (f[k] * (1 - tx) + f[k + 1] * tx) * (1 - ty) + (f[k + FW] * (1 - tx) + f[k + FW + 1] * tx) * ty;
    };
    // Shore pebbles: little clumps.
    const pebble = (x, y) => hash(Math.floor(x / 2), Math.floor(y / 2), 21) < 0.05;
    const pick = (arr, r) => arr[Math.min(arr.length - 1, (r * arr.length) | 0)];
    const shadowed = (sx, sy) => {
      const h0 = height[sy * FW + sx];
      for (let k = 1; k < 14; k++) {
        const u = sx - k, v = sy - Math.round(k * 0.45);
        if (u < 0 || v < 0) break;
        if (height[v * FW + u] - h0 > k * 1.26) return true;
      }
      return false;
    };

    const data = new Uint8ClampedArray(W * H * 4);
    const col = [0, 0, 0];
    const set = (r, g, b) => { col[0] = r; col[1] = g; col[2] = b; };
    const mixIn = (c, t) => { col[0] += (c[0] - col[0]) * t; col[1] += (c[1] - col[1]) * t; col[2] += (c[2] - col[2]) * t; };

    // --- 1) ground: each screen pixel looks up its map point
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const a = (px + 0.5 - OX) / T, b = (py + 0.5 - OY) / (T * SQ);
        const u = a * CA + b * SA, v = -a * SA + b * CA;
        if (u < 0 || v < 0 || u >= MW || v >= MH) continue;
        const r1 = hash(px, py, 1), r2 = hash(px, py, 2), r3 = hash(px, py, 3);
        const w = field(wat, u, v);
        const sx = Math.min(FW - 1, (u * S) | 0), sy = Math.min(FH - 1, (v * S) | 0);
        if (w > 0.5) {
          const t = Math.min(1, (w - 0.5) / 0.35);
          if (pebble(px, py) && w < 0.58) { const c = pick(C.peb, r2); set(c[0] * .9, c[1] * .9, c[2] * .9); }
          else {
            set(...C.shal); mixIn(C.mid, t);
            if (w > 0.85) mixIn(C.deep, Math.min(1, (w - 0.85) * 4));
            if (r1 < 0.05) { col[0] += 18; col[1] += 18; col[2] += 18; }
            if (w < 0.53 && r3 < 0.6) set(...C.foam);
          }
        } else {
          set(...(r1 < 0.35 ? pick(C.grass, r2) : C.grass[0]));
          const f = Math.min(1, Math.max(0, (field(fer, u, v) - 0.2) * 2.2));
          if (f > 0) { mixIn(C.fertBase, f * 0.7); if (r3 < f * 0.4) set(...pick(C.wheat, r2)); }
          const o = Math.min(1, Math.max(0, (ore[sy * FW + sx] - 0.3) * 3));
          if (o > 0) { mixIn(C.ore, o * 0.85); if (r3 < o * 0.25) set(...pick(C.oreSpeck, r2)); }
          const rr = geo.rocks === false ? 0 : rk[sy * FW + sx];
          if (rr > 0.2) { const t = Math.min(1, (rr - 0.2) * 3); mixIn(C.gravel, t * 0.7); if (r3 < t * 0.3) set(...pick(C.peb, r2)); }
          if (w > 0.13) {
            const t = Math.min(1, (w - 0.13) / 0.18);
            mixIn(pick(C.sand, r2), t);
            if (pebble(px, py) && w > 0.22) set(...pick(C.peb, r1));
            else if (r3 < t * 0.12) set(...pick(C.peb, r1));
          }
          if (anyRock && rr > 0.02 && height[sy * FW + sx] <= 0 && shadowed(sx, sy)) {
            col[0] = col[0] * 0.66 + 6; col[1] = col[1] * 0.66 + 6; col[2] = col[2] * 0.66 + 16;
          }
        }
        const o4 = (py * W + px) * 4;
        data[o4] = col[0]; data[o4 + 1] = col[1]; data[o4 + 2] = col[2]; data[o4 + 3] = 255;
      }
    }

    // --- 2) rock outcrops: thin columns, back to front
    if (anyRock) {
      const cols = [];
      for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {
        // only tiles at or next to rock
        let near = false;
        for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
          const x = tx + dx, y = ty + dy;
          if (x >= 0 && y >= 0 && x < MW && y < MH && sim.terrain[sim.idx(x, y)] === ROCK) { near = true; break; }
        }
        if (!near) continue;
        for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) {
          const u = tx + (i + 0.5) / FINE, v = ty + (j + 0.5) / FINE;
          const h = field(height, u, v);
          if (h < 0.6) continue;
          cols.push([u * SA + v * CA, u, v, h]);
        }
      }
      cols.sort((p, q) => p[0] - q[0]);
      for (const [, u, v, h] of cols) {
        const x = OX + (u * CA - v * SA) * T, y = OY + (u * SA + v * CA) * T * SQ;
        const xi = x | 0, yi = y | 0, top = Math.round(h * 1.05);
        // light from the upper left: slope toward +u and +v
        const e = 1.5 / S;
        const dx = field(height, u + e, v) - field(height, u - e, v), dy = field(height, u, v + e) - field(height, u, v - e);
        const L = Math.min(1.25, Math.max(0.62, 1 - dx * 0.16 - dy * 0.1));
        const fu = Math.floor(u * FINE), fv = Math.floor(v * FINE);
        const crack = Math.abs(vnoise(fu, fv, 2.5, 18)) > 0.3;
        for (let z = 0; z <= top; z++) {
          const yy = yi - z;
          if (yy < 0 || yy >= H) continue;
          let c, m;
          if (z >= top - 1) { c = C.rockTop[(fu * 7 + fv * 3) & 3]; m = L * (crack ? 0.72 : 1); }
          else {
            c = L > 1.05 ? C.cliffL : L > 0.9 ? C.cliff : C.cliffD;
            m = (0.8 + 0.2 * z / Math.max(1, top)) * (((z + Math.floor(u * 2.5)) % 4 === 0) ? 0.84 : 1) * (crack ? 0.8 : 1);
          }
          for (const xx of [xi, xi + 1]) {
            if (xx < 0 || xx >= W) continue;
            const o4 = (yy * W + xx) * 4;
            data[o4] = c[0] * m; data[o4 + 1] = c[1] * m; data[o4 + 2] = c[2] * m; data[o4 + 3] = 255;
          }
        }
      }
    }
    return { w: W, h: H, data };
  }

  const api = { paint, hash, vnoise };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.TerrainPainter = api;
})();
