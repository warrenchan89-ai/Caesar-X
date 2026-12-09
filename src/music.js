// =====================================================================
//  CAESAR X - MUSIC
// ---------------------------------------------------------------------
//  Original background music, made by the browser while you play (no
//  music files). A plucked lyre plays melodies in an old-world scale over
//  a soft drone and a frame drum. Each verse is made up fresh from the
//  scale, so it never repeats exactly.
//
//  Use:  CaesarMusic.start()     (after a key press - browsers need one)
//        CaesarMusic.toggle()    music on/off (remembered next time)
//        CaesarMusic.fanfare()   short victory tune
// =====================================================================

(function () {
  const CFG = (window.CONFIG && window.CONFIG.music) || {};
  const VOLUME = CFG.volume != null ? CFG.volume : 0.22;
  const BPM = CFG.tempo || 76;
  const BEAT = 60 / BPM;

  // D Dorian with a lowered 2nd now and then gives an "ancient" flavour.
  const ROOT = 62; // D4 (MIDI note number)
  const SCALE = [0, 2, 3, 5, 7, 9, 10];
  const ALT2 = 1;  // E flat
  // Each verse walks a slow bass line under the melody (scale degrees).
  const PROGRESSIONS = [[0, 0, 6, 0], [0, 5, 6, 4], [0, 3, 4, 0], [0, 6, 5, 4]];
  // Frame drum pattern over 8 half-beats: 2 = deep DUM, 1 = light tek, 0 = rest.
  const DRUMS = [[2, 0, 1, 0, 2, 2, 1, 0], [2, 0, 0, 1, 2, 0, 1, 1], [2, 0, 1, 1, 2, 0, 1, 0]];

  const freq = m => 440 * Math.pow(2, (m - 69) / 12);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

  let ctx = null, master = null, musicBus = null, noiseBuf = null;
  let enabled = true, started = false, timer = null;
  let nextTime = 0, verse = 0;
  try { enabled = localStorage.getItem('caesarx.music') !== 'off'; } catch (e) { /* storage blocked: default on */ }

  function setup() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = enabled ? VOLUME : 0; musicBus.connect(master);
    // A touch of room echo.
    const delay = ctx.createDelay(); delay.delayTime.value = BEAT * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.25;
    const wet = ctx.createGain(); wet.gain.value = 0.22;
    musicBus.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return true;
  }

  // ---------------------------------------------------------- instruments
  function lyre(t, midi, vol = 0.5, len = 1.6, out = musicBus) {
    const f = freq(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + len * 0.6);
    lp.connect(g); g.connect(out);
    [['triangle', 1, 1], ['sine', 2, 0.35], ['triangle', 1.003, 0.5]].forEach(([type, mul, amp]) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * mul;
      const a = ctx.createGain(); a.gain.value = amp;
      o.connect(a); a.connect(lp); o.start(t); o.stop(t + len + 0.05);
    });
  }

  function aulos(t, midi, len, vol = 0.12) {
    // A breathy reed pipe for long notes now and then.
    const f = freq(midi);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const vib = ctx.createOscillator(); vib.frequency.value = 5.2;
    const vg = ctx.createGain(); vg.gain.value = f * 0.008; vib.connect(vg); vg.connect(o.frequency);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 2.5; lp.Q.value = 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.15);
    g.gain.setValueAtTime(vol, t + len - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(lp); lp.connect(g); g.connect(musicBus);
    o.start(t); vib.start(t); o.stop(t + len + 0.05); vib.stop(t + len + 0.05);
  }

  function drone(t, midi, len) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.6);
    g.gain.setValueAtTime(0.09, t + len - 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.3);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    lp.connect(g); g.connect(musicBus);
    [midi - 24, midi - 17].forEach((m, k) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq(m) * (k ? 1.002 : 1);
      o.connect(lp); o.start(t); o.stop(t + len + 0.4);
    });
  }

  function drum(t, kind) {
    const deep = kind === 2;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = deep ? 140 : 900; bp.Q.value = deep ? 1.2 : 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(deep ? 0.5 : 0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (deep ? 0.35 : 0.09));
    n.connect(bp); bp.connect(g); g.connect(musicBus);
    n.start(t); n.stop(t + 0.4);
    if (deep) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.25);
      const og = ctx.createGain(); og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(og); og.connect(musicBus); o.start(t); o.stop(t + 0.35);
    }
  }

  // ---------------------------------------------------------- composing
  const noteOf = (deg, octave = 0) => {
    const d = ((deg % 7) + 7) % 7, o = Math.floor(deg / 7) + octave;
    const step = d === 1 && rnd() < 0.25 ? ALT2 : SCALE[d];
    return ROOT + step + 12 * o;
  };

  // One verse = 4 bars of 4 beats. Returns its length in seconds.
  function scheduleVerse(t0) {
    const prog = PROGRESSIONS[verse % PROGRESSIONS.length];
    const quiet = verse % 4 === 3;          // every 4th verse: just lyre and drone
    const pipe = verse % 3 === 1;           // sometimes the reed pipe joins in
    const drums = DRUMS[Math.floor(verse / 2) % DRUMS.length];
    let deg = prog[0] + 7;                  // melody starts an octave above the bass note
    for (let bar = 0; bar < 4; bar++) {
      const tb = t0 + bar * 4 * BEAT;
      const root = prog[bar];
      drone(tb, noteOf(root), 4 * BEAT);
      // Plucked chord on the downbeat (root + fifth).
      lyre(tb, noteOf(root, -1), 0.28, 2.4); lyre(tb + 0.02, noteOf(root + 4, -1), 0.2, 2.2);
      if (!quiet) for (let k = 0; k < 8; k++) if (drums[k]) drum(tb + k * BEAT / 2, drums[k]);
      // Melody: a gentle random walk in the scale, landing on the bar's root.
      let beat = 0;
      while (beat < 4) {
        const len = beat === 0 && rnd() < 0.3 ? 1.5 : rnd() < 0.55 ? 0.5 : 1;
        const last = beat + len >= 4;
        if (last) deg = root + 7 + (rnd() < 0.5 ? 0 : 2);
        else deg += [-2, -1, -1, 1, 1, 2, 0][Math.floor(rnd() * 7)];
        deg = Math.max(root + 3, Math.min(root + 12, deg));
        if (rnd() > 0.12 || beat === 0) lyre(tb + beat * BEAT, noteOf(deg), 0.42, len * BEAT * 2.2);
        beat += Math.min(len, 4 - beat);
      }
      if (pipe && bar % 2 === 1) aulos(tb, noteOf(root + 7), 4 * BEAT * 0.95);
    }
    verse++;
    return 16 * BEAT;
  }

  function tick() {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + 1.5) nextTime += scheduleVerse(nextTime);
  }

  // ---------------------------------------------------------- public
  window.CaesarMusic = {
    get enabled() { return enabled; },
    start() {
      if (!setup()) return;
      if (ctx.state === 'suspended') ctx.resume();
      if (started) return;
      started = true;
      nextTime = ctx.currentTime + 0.2;
      tick();
      timer = setInterval(tick, 400);
    },
    toggle() { this.setEnabled(!enabled); return enabled; },
    setEnabled(on) {
      enabled = on;
      try { localStorage.setItem('caesarx.music', on ? 'on' : 'off'); } catch (e) { /* ignore */ }
      if (musicBus) musicBus.gain.setTargetAtTime(on ? VOLUME : 0, ctx.currentTime, 0.3);
    },
    // A short brassy victory tune (plays even with music off, but quietly).
    fanfare() {
      if (!setup()) return;
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime + 0.1;
      const bus = ctx.createGain(); bus.gain.value = enabled ? 0.35 : 0.15; bus.connect(master);
      const horn = (at, midi, len) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq(midi);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(freq(midi) * 1.5, at); lp.frequency.linearRampToValueAtTime(freq(midi) * 4, at + 0.12);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.5, at + 0.05);
        g.gain.setValueAtTime(0.5, at + len - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        o.connect(lp); lp.connect(g); g.connect(bus); o.start(at); o.stop(at + len + 0.05);
      };
      const D = ROOT;
      [[0, D - 5, 0.25], [0.25, D - 5, 0.25], [0.5, D, 0.5], [1.0, D + 4, 0.25], [1.25, D + 7, 0.75],
        [2.0, D + 5, 0.25], [2.25, D + 4, 0.25], [2.5, D + 7, 1.6]].forEach(([at, m, len]) => horn(t + at, m, len));
      [D - 12, D - 5, D + 4].forEach(m => horn(t + 2.5, m, 1.6));
      for (let k = 0; k < 6; k++) drum(t + 2.5 + k * 0.12, k === 0 ? 2 : 1);
    },
  };
})();
