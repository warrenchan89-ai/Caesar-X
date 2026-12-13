// =====================================================================
//  CIVITAS: TWO HILLS OF ROME - MUSIC
// ---------------------------------------------------------------------
//  Original background music, played by the browser while you play. The
//  tunes are written here; the instruments are short recordings of real
//  harp, flute, strings, brass, choir and timpani (assets/music-samples.js,
//  FluidR3_GM soundfont, CC BY 3.0), pitched to each note. Until those load
//  (or if they are missing) simple synth sounds stand in. There are three tracks, and the music moves up
//  as the cities grow (whichever city is furthest along):
//
//    0  Village   - only tents and hovels: solo lyre and soft hand drum,
//                   slow and pastoral
//    1  City      - any House: flute melody over light strings and lyre,
//                   medium tempo
//    2  Imperial  - a Senate is built: brass fanfare, marching snare and
//                   timpani
//
//  A new track starts at the end of the current phrase and fades in.
//
//  Use:  CaesarMusic.start()        (after a key press - browsers need one)
//        CaesarMusic.toggle()       music on/off (remembered next time)
//        CaesarMusic.setStage(n)    0, 1 or 2 (see above)
//        CaesarMusic.fanfare()      short victory tune
// =====================================================================

(function () {
  const CFG = (window.CONFIG && window.CONFIG.music) || {};
  const VOLUME = CFG.volume != null ? CFG.volume : 0.22;

  const freq = m => 440 * Math.pow(2, (m - 69) / 12);

  let ctx = null, master = null, musicBus = null, noiseBuf = null, verb = null;
  let enabled = true, started = false, timer = null;
  let nextTime = 0, stage = 0, playing = -1, bus = null, phrase = 0, pass = 0;
  try { enabled = localStorage.getItem('caesarx.music') !== 'off'; } catch (e) { /* storage blocked: default on */ }

  function setup() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = enabled ? VOLUME : 0; musicBus.connect(master);
    // A small hall: a few echoes, darkened.
    verb = ctx.createGain(); verb.gain.value = 1;
    const wet = ctx.createGain(); wet.gain.value = 0.18; wet.connect(musicBus);
    [0.067, 0.113, 0.171, 0.239].forEach((d, k) => {
      const dl = ctx.createDelay(); dl.delayTime.value = d;
      const fb = ctx.createGain(); fb.gain.value = 0.45 - k * 0.05;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      verb.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet);
    });
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    samplesReady = loadSamples();
    return true;
  }

  // ---------------------------------------------------------- recorded samples
  // SAMPLES[name] = [{ note, buffer }, ...] once decoded (each scaled to peak 1).
  const SAMPLES = {};
  let samplesReady = Promise.resolve();
  function loadSamples() {
    const src = window.CAESAR_SAMPLES;
    if (!src) return Promise.resolve();
    const jobs = [];
    for (const [name, notes] of Object.entries(src)) {
      for (const [note, b64] of Object.entries(notes)) {
        const bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const done = buf => {
          let peak = 0;
          const ch = buf.getChannelData(0);
          for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
          if (peak > 0) for (let i = 0; i < ch.length; i++) ch[i] /= peak;
          (SAMPLES[name] = SAMPLES[name] || []).push({ note: +note, buffer: buf });
        };
        jobs.push(new Promise(res => {
          const pr = ctx.decodeAudioData(bytes.buffer, buf => { done(buf); res(); }, () => res());
          if (pr && pr.catch) pr.catch(() => res());
        }));
      }
    }
    return Promise.all(jobs);
  }
  const has = name => SAMPLES[name] && SAMPLES[name].length > 0;

  // Play a recorded note, pitched from the nearest sample. Long notes on
  // held instruments loop the steady middle of the recording.
  function sample(name, t, midi, vol, len, { attack = 0.005, release = 0.25, hold = false, out = bus } = {}) {
    let best = null;
    for (const s of SAMPLES[name]) if (!best || Math.abs(s.note - midi) < Math.abs(best.note - midi)) best = s;
    const src = ctx.createBufferSource();
    src.buffer = best.buffer;
    src.playbackRate.value = Math.pow(2, (midi - best.note) / 12);
    const dur = best.buffer.duration / src.playbackRate.value;
    if (hold && len > dur - 0.5) { src.loop = true; src.loopStart = 0.9; src.loopEnd = 2.3; }
    const g = ctx.createGain();
    const end = hold ? len : Math.min(len, dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + Math.max(attack, end - 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t + end + release);
    src.connect(g); g.connect(out);
    src.start(t); src.stop(t + end + release + 0.05);
  }

  // Each track plays into its own bus, so a new one can fade in over the old.
  function newBus(fadeIn) {
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(fadeIn ? 0.0001 : 1, t);
    if (fadeIn) g.gain.exponentialRampToValueAtTime(1, t + 3);
    g.connect(musicBus); g.connect(verb);
    return g;
  }

  const env = (g, t, a, peak, hold, rel) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    if (hold > a) g.gain.setValueAtTime(peak, t + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(hold, a) + rel);
  };
  const osc = (type, f, t, end, out, amp = 1) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const a = ctx.createGain(); a.gain.value = amp;
    o.connect(a); a.connect(out); o.start(t); o.stop(end);
    return o;
  };
  const noise = (t, len, out) => {
    const n = ctx.createBufferSource(); n.buffer = noiseBuf;
    n.connect(out); n.start(t, Math.random() * 0.4); n.stop(t + len);
  };

  // ---------------------------------------------------------- instruments
  // Plucked lyre: bright attack that mellows as it rings.
  function lyre(t, midi, vol, len) {
    if (has('harp')) return sample('harp', t, midi, vol * 1.1, Math.max(len, 1.5), { release: 0.6 });
    const f = freq(midi);
    const g = ctx.createGain(); env(g, t, 0.006, vol, 0, len);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(f * 8, 9000), t); lp.frequency.exponentialRampToValueAtTime(f * 1.6, t + len * 0.5);
    lp.connect(g); g.connect(bus);
    osc('triangle', f, t, t + len + 0.05, lp, 1);
    osc('sine', f * 2, t, t + len + 0.05, lp, 0.3);
    osc('triangle', f * 1.004, t, t + len + 0.05, lp, 0.45);
  }

  // Flute: sine with a little breath and a gentle vibrato that grows.
  function flute(t, midi, len, vol = 0.16) {
    if (has('flute')) return sample('flute', t, midi, vol * 1.6, len, { attack: 0.04, release: 0.2, hold: true });
    const f = freq(midi);
    const g = ctx.createGain(); env(g, t, 0.06, vol, len * 0.85, 0.12);
    g.connect(bus);
    const o = osc('sine', f, t, t + len + 0.2, g, 1);
    osc('sine', f * 2, t, t + len + 0.2, g, 0.12);
    const vib = ctx.createOscillator(); vib.frequency.value = 5.4;
    const vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(len, 0.6));
    vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + len + 0.2);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 3;
    const bg = ctx.createGain(); env(bg, t, 0.03, vol * 0.25, 0.08, 0.15);
    bp.connect(bg); bg.connect(bus); noise(t, 0.3, bp);
  }

  // Reed pipe (aulos) for the village track's second pass.
  function pipe(t, midi, len, vol = 0.07) {
    if (has('pipe')) return sample('pipe', t, midi, vol * 2.5, len, { attack: 0.05, release: 0.2, hold: true });
    const f = freq(midi);
    const g = ctx.createGain(); env(g, t, 0.08, vol, len * 0.85, 0.15);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 2.2; lp.Q.value = 1.5;
    lp.connect(g); g.connect(bus);
    const o = osc('sawtooth', f, t, t + len + 0.2, lp);
    const vib = ctx.createOscillator(); vib.frequency.value = 5;
    const vg = ctx.createGain(); vg.gain.value = f * 0.007; vib.connect(vg); vg.connect(o.frequency);
    vib.start(t); vib.stop(t + len + 0.2);
  }

  // Strings: a soft, slowly swelling chord of detuned saws.
  function strings(t, notes, len, vol = 0.05) {
    if (has('strings')) {
      for (const m of notes) sample('strings', t, m, vol * 2.2, len, { attack: Math.min(0.6, len * 0.25), release: 0.8, hold: true });
      return;
    }
    const g = ctx.createGain(); env(g, t, len * 0.35, vol, len * 0.8, len * 0.4);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    lp.connect(g); g.connect(bus);
    for (const m of notes) for (const d of [0.997, 1.003]) osc('sawtooth', freq(m) * d, t, t + len * 1.25, lp, 0.5);
  }

  // Brass: saw with a filter that opens on the attack, a slight swell.
  function brass(t, midi, len, vol = 0.12) {
    const kind = midi < 60 ? 'horn' : 'trumpet';
    if (has(kind)) return sample(kind, t, midi, vol * 1.8, len, { attack: 0.02, release: 0.18, hold: true });
    const f = freq(midi);
    const g = ctx.createGain(); env(g, t, 0.04, vol, Math.max(0.05, len - 0.06), 0.1);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(f * 4.5, t + 0.08);
    lp.frequency.linearRampToValueAtTime(f * 3, t + len);
    lp.connect(g); g.connect(bus);
    osc('sawtooth', f, t, t + len + 0.15, lp, 1);
    osc('sawtooth', f * 1.005, t, t + len + 0.15, lp, 0.6);
  }

  // Low plucked bass.
  function bass(t, midi, len, vol = 0.22) {
    if (has('bass')) return sample('bass', t, midi, vol * 1.4, len, { release: 0.2 });
    const f = freq(midi);
    const g = ctx.createGain(); env(g, t, 0.01, vol, 0, len);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f * 4;
    lp.connect(g); g.connect(bus);
    osc('triangle', f, t, t + len + 0.05, lp);
    osc('sine', f / 2, t, t + len + 0.05, g, 0.5);
  }

  // Hand / frame drum: 2 = deep "dum", 1 = light "tek".
  function handDrum(t, kind, vol = 1) {
    const deep = kind === 2;
    if (deep && has('taiko')) return sample('taiko', t, 50, 0.3 * vol, 0.6, { release: 0.2 });
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = deep ? 160 : 1100; bp.Q.value = deep ? 1 : 2.5;
    const g = ctx.createGain(); env(g, t, 0.002, (deep ? 0.32 : 0.12) * vol, 0, deep ? 0.3 : 0.08);
    bp.connect(g); g.connect(bus); noise(t, 0.35, bp);
    if (deep) {
      const og = ctx.createGain(); env(og, t, 0.003, 0.35 * vol, 0, 0.28); og.connect(bus);
      const o = osc('sine', 120, t, t + 0.35, og);
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(65, t + 0.25);
    }
  }

  // Tambourine shake.
  function tamb(t, vol = 0.05) {
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
    const g = ctx.createGain(); env(g, t, 0.002, vol, 0, 0.12);
    hp.connect(g); g.connect(bus); noise(t, 0.15, hp);
  }

  // Marching snare: rattle + body.
  function snare(t, vol = 0.12) {
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
    const g = ctx.createGain(); env(g, t, 0.002, vol, 0, 0.13);
    hp.connect(g); g.connect(bus); noise(t, 0.2, hp);
    const og = ctx.createGain(); env(og, t, 0.002, vol * 0.6, 0, 0.07); og.connect(bus);
    const o = osc('triangle', 210, t, t + 0.1, og);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.07);
  }

  // Timpani: tuned boom with a soft skin noise.
  function timpani(t, midi, vol = 0.4) {
    if (has('timpani')) return sample('timpani', t, midi, vol * 0.9, 1.6, { release: 0.5 });
    const f = freq(midi);
    const g = ctx.createGain(); env(g, t, 0.004, vol, 0, 1.4); g.connect(bus);
    const o = osc('sine', f * 1.15, t, t + 1.5, g, 1);
    o.frequency.setValueAtTime(f * 1.15, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    osc('sine', f * 1.5, t, t + 0.6, g, 0.25);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
    const ng = ctx.createGain(); env(ng, t, 0.002, vol * 0.5, 0, 0.2);
    lp.connect(ng); ng.connect(bus); noise(t, 0.25, lp);
  }

  // Cymbal crash: long bright shimmer.
  function cymbal(t, vol = 0.07) {
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 5000;
    const g = ctx.createGain(); env(g, t, 0.003, vol, 0, 2.2);
    hp.connect(g); g.connect(bus);
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    n.connect(hp); n.start(t); n.stop(t + 2.4);
  }

  // Choir: "ah" voices - detuned saws through two vowel formants, slow swell.
  function choir(t, notes, len, vol = 0.05) {
    if (has('choir')) {
      for (const m of notes) sample('choir', t, m, vol * 2.4, len, { attack: Math.min(0.7, len * 0.25), release: 0.8, hold: true });
      return;
    }
    const g = ctx.createGain(); env(g, t, len * 0.3, vol, len * 0.85, len * 0.3);
    g.connect(bus);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 750; f1.Q.value = 4;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1150; f2.Q.value = 5;
    f1.connect(g); f2.connect(g);
    for (const m of notes) for (const d of [0.995, 1, 1.006]) {
      const o = osc('sawtooth', freq(m) * d, t, t + len * 1.2, f1, 0.6);
      o.connect(f2);
    }
  }

  // ---------------------------------------------------------- the tracks
  // A phrase = 4 bars of 4 beats. mel = [[semitones above the key note, beats], ...]
  // (null = rest). chords = one per bar: [root in semitones, 'maj' | 'min'].
  const TRIAD = { maj: [0, 4, 7], min: [0, 3, 7] };

  const TRACKS = [
    // 0. Village: D Dorian, slow, solo lyre over a drone, soft hand drum.
    {
      name: 'Village', bpm: 72, key: 62,
      phrases: [
        { mel: [[7, 1.5], [5, .5], [3, 1], [2, 1], [0, 1], [2, 1], [3, 2], [5, 1.5], [3, .5], [2, 1], [0, 1], [-2, 1], [0, 1], [2, 2]],
          chords: [[0, 'min'], [3, 'maj'], [-2, 'maj'], [-5, 'min']] },
        { mel: [[7, 1.5], [9, .5], [10, 1], [9, 1], [7, 1], [5, 1], [3, 2], [2, 1], [3, .5], [2, .5], [0, 1], [-2, 1], [0, 4]],
          chords: [[0, 'min'], [-2, 'maj'], [-5, 'min'], [0, 'min']] },
        { mel: [[12, 2], [10, 1], [9, 1], [7, 2], [5, 1], [7, 1], [9, 1], [10, 1], [12, 1], [9, 1], [7, 4]],
          chords: [[3, 'maj'], [-2, 'maj'], [5, 'maj'], [-5, 'min']] },
        { mel: [[12, 1], [14, 1], [15, 1], [14, 1], [12, 2], [10, 2], [9, 1], [7, 1], [5, 1], [3, 1], [2, 2], [0, 2]],
          chords: [[3, 'maj'], [-2, 'maj'], [5, 'maj'], [0, 'min']] },
      ],
      play(t, ph, bar, chord, B, pass) {
        const [r, q] = chord, root = this.key + r;
        // Drone and a rolled chord on the lyre.
        if (bar === 0) strings(t, [this.key - 24, this.key - 17], 16 * B, 0.03);
        TRIAD[q].forEach((n, k) => lyre(t + k * 0.05, root - 12 + n, 0.16, 2.6));
        // Gentle arpeggio on the off-beats.
        [[1, 7], [2, 12], [3, 7]].forEach(([b, n]) => lyre(t + b * B, root - 12 + n, 0.08, 1.2));
        // Soft hand drum: dum . tek . dum dum tek .
        [[0, 2], [1, 1], [2, 2], [2.5, 2], [3, 1]].forEach(([b, k]) => handDrum(t + b * B, k, ph === 0 && pass === 0 ? 0.5 : 0.8));
      },
      lead(t, midi, len, ph, pass) {
        lyre(t, midi, 0.32, Math.max(1.2, len * 1.6));
        if (pass % 2 === 1 && ph >= 2) pipe(t, midi - 12, len);
      },
    },
    // 1. City: D major, flute over light strings and lyre.
    {
      name: 'City', bpm: 96, key: 62,
      phrases: [
        { mel: [[7, 1], [9, .5], [11, .5], [12, 1.5], [11, .5], [9, 1], [7, 1], [5, 2], [4, 1], [5, .5], [7, .5], [9, 1], [7, 1], [2, 1], [4, 1], [0, 2]],
          chords: [[0, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj']] },
        { mel: [[7, 1], [9, .5], [11, .5], [12, 1], [14, 1], [16, 1.5], [14, .5], [12, 2], [11, 1], [9, 1], [7, 1], [11, 1], [12, 4]],
          chords: [[0, 'maj'], [-3, 'min'], [7, 'maj'], [0, 'maj']] },
        { mel: [[14, 1.5], [12, .5], [11, 1], [9, 1], [7, 2], [9, 2], [11, 1], [12, 1], [14, 1], [11, 1], [9, 4]],
          chords: [[5, 'maj'], [0, 'maj'], [7, 'maj'], [7, 'maj']] },
        { mel: [[14, 1], [16, 1], [17, 1], [16, 1], [14, 2], [12, 2], [11, 1], [9, 1], [7, 1], [4, 1], [2, 1], [4, 1], [0, 2]],
          chords: [[5, 'maj'], [-3, 'min'], [7, 'maj'], [0, 'maj']] },
      ],
      play(t, ph, bar, chord, B, pass) {
        const [r, q] = chord, root = this.key + r;
        strings(t, TRIAD[q].map(n => root - 12 + n), 4 * B, 0.035);
        bass(t, root - 24, 2 * B); bass(t + 2 * B, root - 24 + 7, 2 * B, 0.16);
        // Lyre arpeggio in eighths.
        [0, 7, 12, 16, 12, 7, 12, 7].forEach((n, k) => lyre(t + k * B / 2, root - 12 + (q === 'min' && n === 16 ? 15 : n), 0.07, 0.9));
        handDrum(t, 2, 0.6); handDrum(t + 2 * B, 2, 0.5);
        for (let k = 1; k < 8; k += 2) tamb(t + k * B / 2, 0.035);
      },
      lead(t, midi, len) { flute(t, midi + 12, len); },
    },
    // 2. Imperial: D mixolydian march, brass fanfare, snare and timpani.
    {
      name: 'Imperial', bpm: 80, key: 62,
      phrases: [
        { mel: [[0, .75], [0, .25], [7, 1], [7, .75], [9, .25], [7, 1], [12, 1.5], [10, .5], [9, 1], [7, 1], [5, .75], [5, .25], [9, 1], [7, .75], [5, .25], [4, 1], [2, 2], [0, 2]],
          chords: [[0, 'maj'], [5, 'maj'], [5, 'maj'], [7, 'maj']] },
        { mel: [[0, .75], [0, .25], [7, 1], [12, 1.5], [14, .5], [16, 2], [14, 1], [12, 1], [10, 1], [9, 1], [7, 1], [9, 1], [12, 4]],
          chords: [[0, 'maj'], [-3, 'min'], [-2, 'maj'], [0, 'maj']] },
        { mel: [[12, 1], [12, .5], [14, .5], [16, 1], [12, 1], [14, 1], [12, 1], [10, 2], [9, 1], [10, .5], [12, .5], [14, 1], [9, 1], [7, 4]],
          chords: [[0, 'maj'], [-2, 'maj'], [7, 'maj'], [0, 'maj']] },
        { mel: [[0, .75], [0, .25], [7, 1], [12, 1.5], [14, .5], [16, 2], [14, 1], [12, 1], [10, 1], [9, 1], [7, 1], [9, 1], [12, 4]],
          chords: [[0, 'maj'], [-3, 'min'], [-2, 'maj'], [0, 'maj']] },
      ],
      play(t, ph, bar, chord, B, pass) {
        const [r, q] = chord, root = this.key + r, tri = TRIAD[q].map(n => root - 12 + n);
        // Full strings (low octave too) and a choir on the big phrases.
        strings(t, [root - 24, ...tri, root], 4 * B, 0.045);
        if (ph >= 1) choir(t, tri.map(n => n + 12), 4 * B, ph === 2 ? 0.06 : 0.04);
        // Low brass on the beat: root, fifth - heavier on 1.
        [0, 1, 2, 3].forEach(b => brass(t + b * B, root - 24 + (b % 2 ? 7 : 0), B * 0.75, b === 0 ? 0.1 : 0.07));
        // Big timpani on 1 and 3, a long roll into the end of each phrase.
        timpani(t, this.key - 24 + (r === 7 ? 7 : 0), 0.55); timpani(t + 2 * B, this.key - 17, 0.4);
        if (bar === 3) for (let k = 0; k < 16; k++) timpani(t + 2 * B + k * B / 8, this.key - 24, 0.06 + k * 0.02);
        // Cymbal crash at the start of each phrase.
        if (bar === 0) cymbal(t, ph === 2 ? 0.09 : 0.06);
        // Marching snare (16ths): x..x x.x. x..x xxxx
        const pat = [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1];
        pat.forEach((on, k) => { if (on) snare(t + k * B / 4, k % 4 === 0 ? 0.12 : 0.07); });
      },
      // A brass section: trumpets on the tune, horns an octave down, and a
      // harmony line on the nearest chord note below the tune.
      lead(t, midi, len, ph, pass, chord) {
        brass(t, midi, len, 0.12);
        brass(t, midi - 12, len, 0.07);
        if (chord) {
          const [r, q] = chord, tones = [];
          for (let o = -2; o <= 2; o++) for (const n of TRIAD[q]) tones.push(this.key + r + n + 12 * o);
          const below = tones.filter(n => n <= midi - 3).sort((a, b) => b - a)[0];
          if (below) brass(t, below, len, 0.07);
        }
        if (len >= 2) brass(t, midi + 12, len, 0.03);   // a high trumpet on long notes
      },
    },
  ];

  // Schedule one phrase (4 bars) of the playing track. Returns its length in seconds.
  function schedulePhrase(t0) {
    if (playing !== stage) {
      playing = stage; phrase = 0; pass = 0;
      bus = newBus(started && nextTime > 0.5);
    }
    const tr = TRACKS[playing], B = 60 / tr.bpm;
    const ph = tr.phrases[phrase];
    ph.chords.forEach((c, bar) => tr.play(t0 + bar * 4 * B, phrase, bar, c, B, pass));
    let beat = 0;
    for (const [n, len] of ph.mel) {
      if (n !== null) tr.lead(t0 + beat * B, tr.key + n, len * B, phrase, pass, ph.chords[Math.min(3, Math.floor(beat / 4))]);
      beat += len;
    }
    phrase = (phrase + 1) % tr.phrases.length;
    if (phrase === 0) pass++;
    return 16 * B;
  }

  function tick() {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + 1.2) nextTime += schedulePhrase(nextTime);
  }

  // ---------------------------------------------------------- public
  window.CaesarMusic = {
    TRACK_NAMES: TRACKS.map(t => t.name),
    get enabled() { return enabled; },
    get stage() { return stage; },
    get samplesLoaded() { return Object.values(SAMPLES).reduce((t, l) => t + l.length, 0); },
    start() {
      if (!setup()) return;
      if (ctx.state === 'suspended') ctx.resume();
      if (started) return;
      started = true;
      // Wait (up to 4 s) for the recorded instruments, then begin.
      const begin = () => {
        if (timer) return;
        nextTime = ctx.currentTime + 0.2;
        tick();
        timer = setInterval(tick, 300);
      };
      Promise.race([samplesReady, new Promise(res => setTimeout(res, 4000))]).then(begin);
    },
    // 0 village, 1 city, 2 imperial. The change happens at the end of the phrase.
    // now = true: switch at once (music preview).
    setStage(n, now) {
      n = Math.max(0, Math.min(TRACKS.length - 1, n | 0));
      if (n === stage && !now) return;
      stage = n;
      if (now && ctx && timer) {
        if (bus) { const old = bus; old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3); setTimeout(() => old.disconnect(), 3000); }
        playing = -1;
        nextTime = ctx.currentTime + 0.15;
        tick();
      }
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
      const keep = bus;
      bus = ctx.createGain(); bus.gain.value = enabled ? 1.6 : 0.7; bus.connect(master);
      const D = 62;
      [[0, D - 5, 0.25], [0.25, D - 5, 0.25], [0.5, D, 0.5], [1.0, D + 4, 0.25], [1.25, D + 7, 0.75],
        [2.0, D + 5, 0.25], [2.25, D + 4, 0.25], [2.5, D + 7, 1.6]].forEach(([at, m, len]) => brass(t + at, m, len, 0.2));
      [D - 12, D - 5, D + 4].forEach(m => brass(t + 2.5, m, 1.6, 0.12));
      timpani(t + 2.5, D - 24, 0.5);
      for (let k = 0; k < 6; k++) snare(t + 2.5 + k * 0.12, 0.1);
      bus = keep;
    },
  };
})();
