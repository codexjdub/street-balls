// All sound is made from scratch: no recordings, nothing to license.
(function () {
  const SH = window.SH;
  class Sound {
    constructor() {
      this.on = true; this.music = true; this.held = false;
      // Safari starts sound when a finger lifts, not when it lands, and stops it for a phone call or another app. So any tap or key brings it back, unless the game is paused.
      const wake = () => { if (!this.held && (!this.ctx || this.ctx.state !== 'running')) this.start(); }; for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) { this.ctx.suspend(); this.session(false); } else if (!this.held) this.start(); });
    }
    // iPhones and iPads hush web pages while silent mode is on. Asking to be treated like a video player keeps the game audible. With the sound turned off in the game it steps aside again, so your own music can play.
    session(loud = this.on) {
      const s = navigator.audioSession; if (s) { try { s.type = this.on ? 'playback' : 'ambient'; } catch (e) { /* not allowed here */ } return; }
      if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return;
      if (!this.still) { // older ones cannot be asked, but a silent recording on repeat does the same
        const n = 4000, b = new Uint8Array(44 + n).fill(128), v = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < 4; i++) b[o + i] = t.charCodeAt(i); }; w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
        const a = this.still = document.createElement('audio'); a.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); a.loop = true; a.setAttribute('playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny');
      }
      if (!loud) this.still.pause(); else if (this.still.paused) { const p = this.still.play(); if (p) p.catch(() => {}); }
    }
    resume() { const p = this.ctx.resume(); if (p) p.catch(() => {}); } // refused until the next tap: nothing to do about it here
    start() { // browsers only allow sound after a tap or key press
      this.session(); if (this.ctx) { this.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.ctx = new A(); this.out = c.createGain(); this.out.gain.value = this.on ? 0.8 : 0; const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; this.out.connect(lim).connect(c.destination); this.fx = c.createGain(); this.fx.connect(this.out);
      this.beat = c.createGain(); this.beat.gain.value = this.music ? 0.34 : 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 55; this.beat.connect(lp).connect(hp).connect(this.out);
      const n = c.sampleRate * 2, b = this.noiseBuf = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.bed(); this.step = 0; this.next = c.currentTime + 0.1; this.timer = setInterval(() => this.sequence(), 60);
    }
    mute(m) { this.on = !m; this.session(); if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }
    setMusic(m) { this.music = m; if (this.ctx) this.beat.gain.setTargetAtTime(m ? 0.34 : 0, this.ctx.currentTime, 0.05); }
    duck(secs) { if (!this.ctx || !this.music) return; const g = this.beat.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0.1, t, 0.02); g.setTargetAtTime(0.34, t + secs, 0.3); }
    pause(p) { this.held = p; if (!this.ctx) return; if (p) { this.ctx.suspend(); this.session(false); } else { this.session(); this.resume(); } }

    env(v, a, d, t, to) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to || this.fx); return g; }
    tone(f0, f1, d, v, type = 'sine', t = 0, to, a = 0.002) { if (!this.ctx) return; t += this.ctx.currentTime; const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(this.env(v, a, d, t, to)); o.start(t); o.stop(t + a + d + 0.05); }
    noise(type, f, q, d, v, t = 0, to, a = 0.002, f1) { if (!this.ctx) return; t += this.ctx.currentTime; const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(); s.buffer = this.noiseBuf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); if (f1) b.frequency.exponentialRampToValueAtTime(f1, t + a + d); b.Q.value = q; s.connect(b).connect(this.env(v, a, d, t, to)); s.start(t, Math.random()); s.stop(t + a + d + 0.05); }

    dribble(v = 1) { this.tone(150, 62, 0.11, 0.55 * v); this.noise('bandpass', 900, 0.8, 0.035, 0.22 * v); }
    clang(v) { for (const [f, g] of [[412, 1], [987, 0.6], [1630, 0.45], [2540, 0.25]]) this.tone(f, f * 0.995, 0.35 + g * 0.3, 0.11 * v * g, 'sine'); this.noise('bandpass', 2200, 1, 0.05, 0.2 * v); }
    chain(v = 1) { for (let i = 0; i < 9; i++) { const f = 2600 + Math.random() * 3600; this.tone(f, f * 0.98, 0.05 + Math.random() * 0.08, 0.05 * v, 'triangle', i * 0.022 + Math.random() * 0.02); } this.noise('highpass', 3800, 0.6, 0.24, 0.17 * v); }
    slap(v = 1) { this.noise('bandpass', 1500, 0.7, 0.05, 0.75 * v); this.tone(260, 90, 0.08, 0.4 * v); }
    boom() { this.tone(120, 34, 0.55, 1); this.noise('lowpass', 500, 0.5, 0.22, 0.7); this.clang(1.5); this.chain(1.2); }
    squeak() { const f = 1500 + Math.random() * 900; this.tone(f, f * 1.35, 0.055, 0.05, 'sawtooth'); this.tone(f * 1.4, f * 1.1, 0.045, 0.035, 'square', 0.05); }
    // A crowd is many slightly different voices saying the same vowel.
    crowd(kind, v = 1) {
      if (!this.ctx) return; const c = this.ctx, t = c.currentTime, d = kind === 'ooh' ? 1.3 : 1.9, up = kind === 'ooh' ? 0.86 : 1.16, F = kind === 'ooh' ? [[430, 7], [900, 9]] : [[760, 5], [1250, 7], [2600, 8]], bus = c.createGain(); bus.gain.setValueAtTime(0.0001, t); bus.gain.linearRampToValueAtTime(0.2 * v, t + 0.12); bus.gain.setValueAtTime(0.2 * v, t + d * 0.35); bus.gain.exponentialRampToValueAtTime(0.0001, t + d);
      for (const [f, q] of F) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q * 0.5; bus.connect(b).connect(this.fx); }
      for (let i = 0; i < 16; i++) { const o = c.createOscillator(), f = (i % 3 ? 150 : 270) * (0.8 + Math.random() * 0.5), s = Math.random() * 0.16; o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t + s); o.frequency.linearRampToValueAtTime(f * up * (0.96 + Math.random() * 0.1), t + d); const g = c.createGain(); g.gain.value = 0.5; o.connect(g).connect(bus); o.start(t + s); o.stop(t + d); } this.noise('bandpass', 1500, 0.5, d * 0.8, 0.09 * v, 0, null, 0.15);
      if (kind !== 'ooh') for (let i = 0; i < 22; i++) this.noise('bandpass', 1100 + Math.random() * 900, 1.2, 0.03, 0.07 * v * Math.random(), 0.2 + Math.random() * d);
    }
    bed() { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.noiseBuf; s.loop = true; b.type = 'bandpass'; b.frequency.value = 480; b.Q.value = 0.5; g.gain.value = 0.05; l.frequency.value = 0.17; lg.gain.value = 0.02; l.connect(lg).connect(g.gain); s.connect(b).connect(g).connect(this.fx); s.start(); l.start(); }
    spray(d = 0.4) { this.noise('highpass', 4200, 0.7, d, 0.16, 0, null, 0.04); }
    click() { this.noise('bandpass', 2600, 2, 0.02, 0.3); this.tone(420, 300, 0.04, 0.12, 'square'); }

    // Boom-bap from the boombox, 92 beats a minute, four-bar loop.
    sequence() {
      const c = this.ctx; if (c.state !== 'running') return; const s16 = 60 / 92 / 4; if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
      while (this.next < c.currentTime + 0.16) {
        const i = this.step % 64, k = i % 16, bar = i >> 4, t = this.next - c.currentTime + (k % 2 ? s16 * 0.2 : 0), B = this.beat;
        if ([0, 7, 10].includes(k) || (bar === 3 && k === 13)) { this.tone(128, 42, 0.24, 0.95, 'sine', t, B); this.noise('lowpass', 1400, 0.5, 0.02, 0.3, t, B); }
        if (k === 4 || k === 12 || (bar === 3 && k === 15)) { this.noise('bandpass', 1900, 0.6, 0.15, 0.6, t, B); this.tone(215, 150, 0.1, 0.4, 'triangle', t, B); }
        if (k % 2 === 0) this.noise('highpass', 7600, 0.7, k === 14 ? 0.12 : 0.03, k % 4 ? 0.13 : 0.2, t, B);
        const bass = [[0, 43.65], [3, 43.65], [7, 51.91], [10, 58.27], [14, 38.89]], alt = [[0, 34.65], [6, 34.65], [8, 38.89], [11, 41.2]]; for (const [q, f] of bar % 2 ? alt : bass) if (q === k) this.tone(f * 2, f * 2, 0.26, 0.42, 'triangle', t, B, 0.008);
        if (k === 0 || (k === 6 && bar % 2 === 0) || (k === 11 && bar === 3)) for (const f of [[174.6, 207.7, 261.6, 311.1], [138.6, 174.6, 207.7, 261.6], [174.6, 207.7, 261.6, 349.2], [155.6, 196, 233.1, 277.2]][bar]) { this.tone(f, f, 0.5, 0.055, 'triangle', t, B, 0.012); this.tone(f * 2.003, f * 2.003, 0.3, 0.018, 'sine', t, B, 0.01); }
        this.next += s16; this.step++;
      }
    }

    event(e, mine) {
      const T = e.type; if (!this.ctx || this.ctx.state !== 'running') return; // or they would pile up and all go off at once later
     
      if (T === 'dribble') this.dribble(0.75); else if (T === 'bounce') this.dribble(Math.min(1.1, e.v / 7)); else if (T === 'rim') this.clang(Math.min(1.2, e.v / 5)); else if (T === 'board') { this.tone(190, 120, 0.16, 0.5); this.noise('bandpass', 420, 1, 0.09, 0.5); } else if (T === 'fence') { this.chain(0.7); this.noise('bandpass', 700, 0.6, 0.18, 0.25); }
      else if (T === 'trick') { this.squeak(); if (e.combo > 2) this.crowd('ooh', 0.45); } else if (T === 'dome') { this.slap(0.7); this.crowd('ooh', 1); } else if (T === 'ankles') { this.squeak(); this.noise('lowpass', 400, 0.6, 0.18, 0.6, 0.12); this.crowd('ooh', 1.3); this.duck(1); }
      else if (T === 'jump' || T === 'dunkStart') { this.squeak(); this.noise('bandpass', 500, 0.7, 0.1, 0.18, 0, null, 0.03); if (T === 'dunkStart') this.noise('bandpass', 300, 0.8, 0.5, 0.2, 0, null, 0.3, 1200); } else if (T === 'land') this.tone(110, 50, 0.09, 0.4);
      else if (T === 'pass' && e.lob) { this.noise('bandpass', 500, 0.8, 0.7, 0.26, 0, null, 0.2, 1500); this.crowd('ooh', 0.55); } else if (T === 'sweet' && mine) this.tone(1320, 1320, 0.12, 0.08, 'sine'); else if (T === 'fumble') { this.slap(0.5); this.crowd('ooh', 0.7); } else if (T === 'catch' && e.oop) this.slap(0.8);
      else if (T === 'pass') this.noise('bandpass', 900, 0.8, 0.14, 0.16, 0, null, 0.03); else if (T === 'catch') this.slap(0.32); else if (T === 'switch') this.click();
      else if (T === 'steal') { this.slap(0.8); this.crowd('ooh', 0.6); } else if (T === 'block') { this.slap(1.3); this.crowd('ooh', 1.2); this.duck(0.8); } else if (T === 'contact') { this.tone(90, 40, 0.2, 0.8); this.slap(0.6); } else if (T === 'clank') { this.clang(1.4); this.crowd('ooh', 0.8); } else if (T === 'bump') this.tone(100, 60, 0.07, 0.3);
      else if (T === 'score') { if (e.kind === 'dunk') this.boom(); else this.chain(1.1); this.crowd('yeah', e.kind === 'dunk' || e.gb ? 1.4 : 0.9); if (e.gb) { this.tone(70, 30, 1.2, 1); this.noise('lowpass', 900, 0.5, 0.9, 0.5); this.duck(1.4); } }
      else if (T === 'meterFull' && mine) for (let i = 0; i < 4; i++) this.tone([392, 523, 659, 784][i], [392, 523, 659, 784][i], 0.16, 0.12, 'square', i * 0.07); else if (T === 'gamebreaker') { this.tone(60, 480, 0.6, 0.3, 'sawtooth', 0, null, 0.05); this.spray(0.7); this.tone(80, 36, 0.8, 1, 'sine', 0.5); this.duck(1.2); this.crowd('yeah', 1); }
      else if (T === 'shot' && e.grade === 'perfect' && mine) this.tone(1320, 1320, 0.12, 0.08, 'sine'); else if (T === 'needClear' && mine) this.tone(180, 140, 0.12, 0.2, 'square'); else if (T === 'over') this.crowd('yeah', 1.5);
    }
  }
  SH.Sound = Sound;
})();
