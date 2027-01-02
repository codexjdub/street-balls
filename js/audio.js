// The sounds. Most are made here while you play. People, chains, slaps and footsteps are short recordings from assets/sounds.js.
// Everything has to work on a phone, which cannot play anything low: whatever thumps also has a note higher up.
(function () {
  const SH = window.SH;
  const RING = [[318, 0.9, 0.5], [326, 0.5, 0.45], [742, 0.9, 0.42], [1187, 0.7, 0.32], [1822, 0.5, 0.22], [2650, 0.38, 0.14], [3920, 0.24, 0.08]], PUSH = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3.2)), TOP = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 512 - 1, a = Math.abs(x); return a < 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25)); }); // the rim: note, loudness, seconds. TOP: loud peaks bend instead of crackling
  const SONG = ['verse', 'verse', 'lift', 'verse', 'drums', 'horns', 'horns', 'lift'], CHORDS = { // the bass note, then four above it
    verse: [[43.65, 349.2, 415.3, 523.3, 622.3], [34.65, 277.2, 349.2, 415.3, 523.3], [38.89, 311.1, 392, 466.2, 554.4], [43.65, 349.2, 415.3, 523.3, 698.5]], lift: [[34.65, 277.2, 349.2, 415.3, 523.3], [38.89, 311.1, 392, 466.2, 587.3], [43.65, 349.2, 415.3, 523.3, 622.3], [43.65, 349.2, 415.3, 523.3, 622.3]],
  };
  class Sound {
    constructor() {
      this.on = true; this.music = true; this.held = false;
      // Safari starts sound when a finger lifts, not when it lands, and stops it for a phone call or another app. So any tap or key brings it back, unless the game is paused.
      const wake = () => { if (!this.held && (!this.ctx || this.ctx.state !== 'running')) this.start(); }; for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else if (!this.held) this.start(); });
    }
    resume() { const p = this.ctx.resume(); if (p) p.catch(() => {}); } // refused until the next tap: nothing to do about it here
    start() { // browsers only allow sound after a tap or key press
      if (this.ctx) { this.resume(); return; } if (navigator.audioSession) { try { navigator.audioSession.type = 'ambient'; } catch (e) { /* not allowed here */ } } // a game, not a music player: quiet in silent mode, no icon beside the camera, and your own music keeps playing
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A(); this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0; const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; const top = c.createWaveShaper(); top.curve = TOP; this.out.connect(lim).connect(top).connect(c.destination); this.fx = c.createGain(); this.fx.connect(this.out);
      this.beat = c.createGain(); this.beat.gain.value = this.music ? 0.34 : 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 55; this.beat.connect(lp).connect(hp).connect(this.out);
      const n = c.sampleRate * 2, b = this.noiseBuf = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.step = 0; this.next = c.currentTime + 0.1; this.timer = setInterval(() => this.sequence(), 60); this.walls(); this.load();
    }
    mute(m) { this.on = !m; if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }
    setMusic(m) { this.music = m; if (!this.ctx) return; const g = this.beat.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(m ? 0.34 : 0, t, 0.05); } // cancel first, or the end of a duck would bring it back
    duck(secs) { if (!this.ctx || !this.music) return; const g = this.beat.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0.1, t, 0.02); g.setTargetAtTime(0.34, t + secs, 0.3); }
    pause(p) { this.held = p; if (!this.ctx) return; if (p) this.ctx.suspend(); else this.resume(); }

    // The recordings come as text, so that the game also opens straight from a folder. Until they are ready play() stays quiet.
    load() { this.buf = {}; for (const k in SH.SOUNDS || {}) { const p = this.ctx.decodeAudioData(Uint8Array.from(atob(SH.SOUNDS[k]), c => c.charCodeAt(0)).buffer, b => { this.buf[k] = b; }, () => {}); if (p) p.catch(() => {}); } }
    // Brick on three sides: two clear slaps back, then a short tail.
    walls() {
      const c = this.ctx, R = c.sampleRate, n = R * 0.45 | 0, b = c.createBuffer(2, n, R), hit = R * 0.002 | 0; for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = R * 0.02 | 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / R * 10) * 0.35 * (1 - i / n); for (const [t, g] of [[0.061 + ch * 0.007, 1], [0.118 - ch * 0.009, 0.6], [0.19 + ch * 0.011, 0.35]]) for (let i = 0; i < hit; i++) d[(t * R | 0) + i] += (Math.random() * 2 - 1) * g * (1 - i / hit); }
      const v = c.createConvolver(), g = c.createGain(), lp = c.createBiquadFilter(); v.buffer = b; g.gain.value = 0.11; lp.type = 'lowpass'; lp.frequency.value = 3800; this.fx.connect(g).connect(v).connect(lp).connect(this.out); this.at = this.fx;
    }
    // Where on the court the next sounds come from: left or right of the middle, in metres. Nothing: the middle.
    spot(x) { if (!x || !this.ctx.createStereoPanner) { this.at = this.fx; return; } const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-0.65, Math.min(0.65, x / 9)); p.connect(this.fx); this.at = p; }

    env(v, a, d, t, to) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to || this.at); return g; }
    // A recording. a: fade in, hold: how long at full, d: fade out, from: where in it to start, type and f: a filter.
    play(k, v = 1, { t = 0, rate = 1, a = 0.002, hold = 9, d = 0.1, from = 0, type, f, to } = {}) {
      const c = this.ctx, b = this.buf && this.buf[k]; if (!b) return; const s = c.createBufferSource(), g = c.createGain(), T = t + c.currentTime, on = T + Math.max(a, Math.min(hold, (b.duration - from) / rate - d)); s.buffer = b; s.playbackRate.value = rate; let n = s; if (type) { const q = c.createBiquadFilter(); q.type = type; q.frequency.value = f; q.Q.value = type === 'bandpass' ? 1.1 : 0.7; n = s.connect(q); }
      g.gain.setValueAtTime(0.0001, T); g.gain.linearRampToValueAtTime(v, T + a); g.gain.setValueAtTime(v, on); g.gain.exponentialRampToValueAtTime(0.0001, on + d); n.connect(g).connect(to || this.at); s.start(T, from); s.stop(on + d + 0.05);
    }
    tone(f0, f1, d, v, type = 'sine', t = 0, to, a = 0.002) { if (!this.ctx) return; t += this.ctx.currentTime; const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(this.env(v, a, d, t, to)); o.start(t); o.stop(t + a + d + 0.05); }
    noise(type, f, q, d, v, t = 0, to, a = 0.002, f1) { if (!this.ctx) return; t += this.ctx.currentTime; const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(); s.buffer = this.noiseBuf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + a + d); b.Q.value = q; s.connect(b).connect(this.env(v, a, d, t, to)); s.start(t, Math.random()); s.stop(t + a + d + 0.05); }

    // Leather on concrete: a thump, the hollow note of the ball itself and the slap of its skin. No two alike.
    dribble(v = 1) { const r = 0.95 + Math.random() * 0.1; this.tone(178 * r, 72, 0.1, 0.62 * v); this.tone(432 * r, 372 * r, 0.075, 0.3 * v); this.tone(905 * r, 860 * r, 0.032, 0.07 * v); this.noise('bandpass', 1250 * r, 0.7, 0.022, 0.36 * v); this.noise('lowpass', 420, 0.6, 0.05, 0.22 * v); }
    // An iron ring rings on several notes that clash, the high ones dying first.
    clang(v) { const r = 0.97 + Math.random() * 0.06; for (const [f, g, d] of RING) this.tone(f * r, f * r * 0.997, d, 0.1 * v * g * (0.7 + Math.random() * 0.6)); this.noise('bandpass', 2600, 0.9, 0.022, 0.3 * v); this.tone(120, 80, 0.07, 0.3 * v); this.play('chain3', 0.1 * v, { t: 0.03, rate: 1.1 }); }
    chain(v = 1) { const r = 0.94 + Math.random() * 0.14; this.noise('bandpass', 2400, 0.7, 0.12, 0.13 * v, 0, null, 0.03, 5200); this.play(Math.random() < 0.5 ? 'chain1' : 'chain3', 0.62 * v, { rate: r, t: 0.02 }); this.play('chain2', 0.3 * v, { rate: r * 1.08, t: 0.1, d: 0.3, hold: 0.25 }); }
    slap(v = 1) { this.play('slap', 0.5 * v, { rate: 0.95 + Math.random() * 0.12, hold: 0.07 }); this.tone(240, 95, 0.07, 0.35 * v); this.noise('bandpass', 1700, 0.7, 0.02, 0.35 * v); }
    // A dunk: the thump, the iron, the board shaking on its bolts, the chains. The thump is pushed until it also comes through on a phone.
    boom() {
      const c = this.ctx, g = c.createGain(), push = c.createWaveShaper(); push.curve = PUSH; g.gain.value = 0.55; push.connect(g).connect(this.at); this.tone(190, 46, 0.42, 1, 'sine', 0, push); this.noise('lowpass', 900, 0.6, 0.07, 0.8); this.noise('bandpass', 300, 0.7, 0.2, 0.5); this.clang(1.9);
      for (let i = 0; i < 6; i++) { const t = 0.07 + i * 0.047; this.noise('bandpass', 620 + 90 * (i % 2), 2, 0.03, 0.34 * Math.pow(0.72, i), t); this.tone(205, 190, 0.04, 0.16 * Math.pow(0.7, i), 'triangle', t); } this.chain(1.5); this.play('chain2', 0.45, { t: 0.22, rate: 0.85 });
    }
    // Rubber catching and letting go very fast.
    squeak() {
      const c = this.ctx, f = 1500 + Math.random() * 1000, n = Math.random() < 0.4 ? 2 : 1; for (let j = 0; j < n; j++) { const t = c.currentTime + j * 0.075, o = c.createOscillator(), w = c.createOscillator(), g = c.createGain(), b = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.86, t); o.frequency.exponentialRampToValueAtTime(f * 1.22, t + 0.045); o.frequency.exponentialRampToValueAtTime(f * 1.05, t + 0.08); w.frequency.value = 145; g.gain.value = f * 0.045; w.connect(g).connect(o.frequency); b.type = 'bandpass'; b.frequency.value = f * 1.9; b.Q.value = 1.6; o.connect(b).connect(this.env(0.075, 0.008, 0.06, t)); for (const x of [o, w]) { x.start(t); x.stop(t + 0.12); } } this.noise('bandpass', 1900, 0.8, 0.05, 0.05);
    }
    // A shoe coming down. v: how hard, x: where.
    foot(v, x) { if (!this.ctx || this.ctx.state !== 'running') return; this.spot(x); this.play('foot' + (Math.random() * 5 | 0), 0.36 * v, { rate: 1.05 + Math.random() * 0.25 }); this.noise('bandpass', 1700 + Math.random() * 900, 0.8, 0.03, 0.2 * v); this.at = this.fx; }
    whistle(t, v) { const c = this.ctx, T = c.currentTime + t, o = c.createOscillator(), f = 1900 + Math.random() * 500; o.frequency.setValueAtTime(f, T); o.frequency.linearRampToValueAtTime(f * 1.45, T + 0.12); o.frequency.linearRampToValueAtTime(f * 1.5, T + 0.24); o.frequency.exponentialRampToValueAtTime(f * 0.9, T + 0.5); o.connect(this.env(0.045 * v, 0.03, 0.5, T)); o.start(T); o.stop(T + 0.6); }
    // Real people, shaped. ooh: they draw breath. aww: let down. yeah: they go off, clapping and whistling.
    crowd(kind, v = 1) {
      const k = Math.random() < 0.5 ? 'roar1' : 'roar2', from = Math.random() * 0.5, here = this.at; this.at = this.fx; // all round, not from one spot
      if (kind === 'ooh') { this.play(k, 0.5 * v, { a: 0.14, hold: 0.45, d: 0.55, type: 'bandpass', f: 620, rate: 0.96, from }); this.play(k, 0.3 * v, { a: 0.16, hold: 0.4, d: 0.5, type: 'lowpass', f: 1100, rate: 0.9, from: from + 0.9 }); this.voices([[430, 3.2, 1], [850, 4, 0.55]], 1.02, 0.78, 0.15, v * 0.5); }
      else if (kind === 'aww') { this.play(k, 0.36 * v, { a: 0.12, hold: 0.4, d: 0.8, type: 'bandpass', f: 560, rate: 0.84, from }); this.voices([[620, 2.7, 1], [1020, 3.6, 0.5]], 1.25, 0.66, 0.1, v * 0.55); }
      else {
        this.play(k, 0.62 * v, { a: 0.07, hold: 1.1, d: 1.1, from }); this.play(k, 0.3 * v, { a: 0.1, hold: 0.9, d: 1, rate: 1.12, from: from + 0.8, type: 'highpass', f: 500 }); this.play('claps', 0.34 * v, { a: 0.35, hold: 1.1, d: 1.2, from: Math.random() * 1.2, type: 'highpass', f: 500 });
        for (let i = 0; i < 7 * v; i++) { this.spot((Math.random() - 0.5) * 14); this.play(Math.random() < 0.5 ? 'clap1' : 'clap2', 0.16 * Math.random() * v, { t: 0.25 + Math.random() * 1.5, rate: 0.9 + Math.random() * 0.25 }); } this.at = this.fx; if (v > 1) { this.whistle(0.35, v); this.whistle(0.95, v * 0.7); }
      }
      this.at = here;
    }
    // A few voices under the recording give it the right vowel. F: the notes of that vowel, end: how far the pitch falls.
    voices(F, d, end, a, v) {
      const c = this.ctx, t = c.currentTime, bus = this.env(0.2 * v, a, d, t); bus.disconnect(); for (const [f, q, g] of F) { const b = c.createBiquadFilter(), m = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; m.gain.value = g * 2; bus.connect(b).connect(m).connect(this.at); }
      for (let i = 0; i < 8; i++) { const o = c.createOscillator(), g = c.createGain(), f = (i % 4 ? 125 : 225) * (0.82 + Math.random() * 0.45), s = t + Math.random() * 0.22; o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.04, s); o.frequency.linearRampToValueAtTime(f * (1.08 + Math.random() * 0.08), s + 0.18); o.frequency.exponentialRampToValueAtTime(f * end, t + d + a); g.gain.value = 0.4 + Math.random() * 0.3; o.connect(g).connect(bus); o.start(s); o.stop(t + d + a); }
    }
    // The last thing you hear of a game: horns going up, or going down.
    riff(won) {
      const c = this.ctx, N = won ? [[0, 349.2], [0.16, 349.2], [0.32, 415.3], [0.56, 523.3]] : [[0, 311.1], [0.24, 293.7], [0.48, 261.6], [0.78, 207.7]]; N.forEach(([at, f], i) => {
        const last = i === N.length - 1, d = last ? 0.9 : 0.15, T = c.currentTime + at; for (const m of won ? [1, 1.498, 2] : [1, 1.19]) for (const u of [0.996, 1.004]) { const o = c.createOscillator(), b = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * m * u, T); if (last && !won) o.frequency.linearRampToValueAtTime(f * m * u * 0.94, T + d); b.type = 'lowpass'; b.frequency.setValueAtTime(700, T); b.frequency.linearRampToValueAtTime(won ? 3600 : 1700, T + 0.05); b.frequency.exponentialRampToValueAtTime(900, T + d); o.connect(b).connect(this.env(0.075, 0.012, d, T)); o.start(T); o.stop(T + d + 0.1); }
        if (won) { this.tone(140, 48, 0.16, 0.6, 'sine', at); this.noise('bandpass', 1900, 0.6, 0.09, 0.28, at); }
      }); this.duck(2);
    }
    spray(d = 0.4) { this.noise('highpass', 4200, 0.7, d, 0.16, 0, null, 0.04); }
    click() { this.noise('bandpass', 2600, 2, 0.02, 0.3); this.tone(420, 300, 0.04, 0.12, 'square'); }

    // Boom-bap from the boombox, 92 beats a minute. Eight parts of four bars, about a minute and a half before it comes round again.
    sequence() {
      const c = this.ctx; if (c.state !== 'running') return; const s16 = 60 / 92 / 4; if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
      while (this.next < c.currentTime + 0.16) { if (this.music) this.bar(this.step >> 4, this.step % 16, this.next - c.currentTime + (this.step % 2 ? s16 * 0.24 : 0)); this.next += s16; this.step++; }
    }
    // i: which bar, k: which sixteenth of it, t: how soon.
    bar(i, k, t) {
      const B = this.beat, part = SONG[(i >> 2) % SONG.length], q = i % 4, drums = part === 'drums', horns = part === 'horns', lift = part === 'lift', fill = q === 3;
      const kick = v => { this.tone(150, 47, 0.2, 0.9 * v, 'sine', t, B); this.tone(320, 90, 0.03, 0.3 * v, 'triangle', t, B); this.noise('lowpass', 1800, 0.5, 0.014, 0.3 * v, t, B); }, hat = (v, d) => this.noise('highpass', 8200, 0.8, d, v * (0.8 + Math.random() * 0.4), t, B);
      const snare = v => { this.noise('bandpass', 2100, 0.5, 0.13, 0.55 * v, t, B); this.noise('highpass', 5200, 0.6, 0.07, 0.2 * v, t, B); this.tone(228, 168, 0.08, 0.42 * v, 'triangle', t, B); if (v > 0.6) this.play('clap2', 0.3 * v, { t, to: B }); };
      if ((q % 2 ? [0, 3, 10] : [0, 7, 10]).includes(k) || (fill && k === 13)) kick(k === 7 || k === 3 ? 0.75 : 1); if (k === 4 || k === 12) snare(1); if ((k === 9 && q % 2) || (k === 15 && q === 1)) snare(0.24); if (fill && k >= 14) snare(0.5 + (k - 14) * 0.25);
      if (k % 2 === 0) hat(k % 4 ? 0.2 : 0.12, k === 14 && q % 2 ? 0.16 : 0.032); else if (horns || Math.random() < 0.18) hat(0.07, 0.02); if (drums && k % 4 === 2) this.play('foot1', 0.3, { t, rate: 1.7, to: B });
      const C = CHORDS[lift ? 'lift' : 'verse'][q], low = C[0] * 2, bass = (m, d) => { this.tone(low * m, low * m * 0.995, d, 0.42, 'triangle', t, B, 0.008); this.tone(low * 2 * m, low * 2 * m, d * 0.6, 0.11, 'sine', t, B, 0.008); }; if (!drums || q > 1) { if (k === 0) bass(1, 0.34); if (k === 3) bass(1, 0.14); if (k === 7) bass(1.5, 0.18); if (k === 10) bass(1.782, 0.16); if (k === 14) bass(q % 2 ? 0.891 : 1.189, 0.2); }
      if (!drums && (k === 0 || (k === 6 && q % 2 === 0) || (k === 11 && fill))) for (let n = 1; n < 5; n++) { const f = C[n], u = t + n * 0.006; this.tone(f / 2, f / 2, k ? 0.3 : 0.7, 0.06, 'sine', u, B, 0.006); this.tone(f, f, 0.22, 0.03, 'sine', u, B, 0.004); this.tone(f * 2.005, f * 2, 0.05, 0.022, 'sine', u, B); } // an electric piano
      if (horns && (k === 2 || k === 3 || (k === 10 && q % 2))) for (const f of [C[2], C[4]]) { const d = k === 3 ? 0.22 : 0.08; this.tone(f, f * 1.002, d, 0.03, 'sawtooth', t, B, 0.01); this.tone(f * 1.006, f, d, 0.022, 'sawtooth', t, B, 0.01); }
      if (lift && k % 8 === 4) { const f = C[1 + (q + k / 4) % 4] * 2; this.tone(f, f, 0.3, 0.035, 'triangle', t, B, 0.005); } if (fill && (k === 12 || k === 14) && (i >> 2) % 2) this.noise('bandpass', k === 12 ? 900 : 2600, 2.5, 0.09, 0.3, t, B, 0.02, k === 12 ? 2800 : 800); // a scratch
    }

    // mine: it was your side. x: where on the court.
    event(e, mine, x) {
      const T = e.type; if (!this.ctx || this.ctx.state !== 'running') return; /* or they would pile up and all go off at once later */ this.spot(x);
     
      if (T === 'dribble') this.dribble(0.75); else if (T === 'bounce') this.dribble(Math.min(1.1, e.v / 7)); else if (T === 'rim') this.clang(Math.min(1.2, e.v / 5)); else if (T === 'board') { this.tone(190, 120, 0.16, 0.5); this.noise('bandpass', 420, 1, 0.09, 0.5); } else if (T === 'fence') { this.chain(0.7); this.noise('bandpass', 700, 0.6, 0.18, 0.25); }
      else if (T === 'trick') { this.squeak(); if (e.combo > 2) this.crowd('ooh', 0.45); } else if (T === 'dome') { this.slap(0.7); this.crowd('ooh', 1); } else if (T === 'ankles') { this.squeak(); this.noise('lowpass', 400, 0.6, 0.18, 0.6, 0.12); this.crowd('ooh', 1.3); this.duck(1); }
      else if (T === 'euro' || T === 'step') this.squeak(); else if (T === 'dunkUp') { this.noise('bandpass', 380, 0.8, 0.34, 0.16, 0, null, 0.12, 1300); this.crowd('ooh', 0.4 + 0.2 * e.level); }
      else if (T === 'jump' || T === 'dunkStart') { this.squeak(); this.noise('bandpass', 500, 0.7, 0.1, 0.18, 0, null, 0.03); if (T === 'dunkStart') this.noise('bandpass', 300, 0.8, 0.5, 0.2, 0, null, 0.3, 1200); } else if (T === 'land') this.tone(110, 50, 0.09, 0.4);
      else if (T === 'pass' && e.lob) { this.noise('bandpass', 500, 0.8, 0.7, 0.26, 0, null, 0.2, 1500); this.crowd('ooh', 0.55); } else if (T === 'sweet' && mine) this.tone(1320, 1320, 0.12, 0.08, 'sine'); else if (T === 'fumble') { this.slap(0.5); this.crowd('ooh', 0.7); } else if (T === 'catch' && e.oop) this.slap(0.8);
      else if (T === 'pass' || T === 'toss') this.noise('bandpass', 900, 0.8, 0.14, 0.16, 0, null, 0.03); else if (T === 'catch') this.slap(0.32); else if (T === 'switch') this.click();
      else if (T === 'steal') { this.slap(0.8); this.crowd('ooh', 0.6); } else if (T === 'block') { this.slap(1.3); this.crowd('ooh', 1.2); this.duck(0.8); } else if (T === 'contact') { this.tone(90, 40, 0.2, 0.8); this.slap(0.6); } else if (T === 'clank') { this.clang(1.4); this.crowd('ooh', 0.8); } else if (T === 'bump') this.tone(100, 60, 0.07, 0.3);
      else if (T === 'score') { if (e.kind === 'dunk') this.boom(); else this.chain(1.1); this.crowd(mine ? 'yeah' : 'aww', e.kind === 'dunk' || e.gb ? mine ? 1.4 : 1.1 : 0.9); if (e.gb) { this.tone(140, 45, 1, 0.9); this.noise('lowpass', 900, 0.5, 0.9, 0.5); this.duck(1.4); } }
      else if (T === 'meterFull' && mine) for (let i = 0; i < 4; i++) this.tone([392, 523, 659, 784][i], [392, 523, 659, 784][i], 0.16, 0.12, 'square', i * 0.07); else if (T === 'gamebreaker') { this.tone(60, 480, 0.6, 0.3, 'sawtooth', 0, null, 0.05); this.spray(0.7); this.tone(80, 36, 0.8, 1, 'sine', 0.5); this.duck(1.2); this.crowd('yeah', 1); }
      else if (T === 'shot' && e.grade === 'perfect' && mine) this.tone(1320, 1320, 0.12, 0.08, 'sine'); else if (T === 'needClear' && mine) this.tone(180, 140, 0.12, 0.2, 'square'); else if (T === 'over') { this.riff(mine); this.crowd(mine ? 'yeah' : 'aww', mine ? 1.5 : 1); } this.at = this.fx;
    }
  }
  SH.Sound = Sound;
})();
