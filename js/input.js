// Keyboard, gamepad and touch, all reduced to the same few buttons.
(function () {
  const SH = window.SH;
  const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'turbo', ShiftRight: 'turbo', Space: 'shoot', KeyJ: 'shoot', KeyK: 'trick', KeyE: 'trick', KeyL: 'gb', KeyQ: 'gb', KeyZ: 'trick', KeyX: 'shoot', KeyC: 'gb', KeyV: 'gb', KeyI: 'gb' }, TRIO = { KeyC: 'pass', KeyL: 'pass' }; // with teammates, C and L pass
  const SONY = /054c|sony|playstation|dualsense|dualshock|\bps[345]\b/i, motor = g => g.vibrationActuator || (g.hapticActuators && g.hapticActuators[0]);
  // What is pressed on a controller, one bit a button, and one more for each stick pushed well over.
  const bits = g => { let m = 0; g.buttons.forEach((b, i) => { if (i < 17 && b.value > 0.4) m |= 1 << i; }); if (Math.hypot(g.axes[0] || 0, g.axes[1] || 0) > 0.55) m |= 1 << 17; if (g.mapping === 'standard' && Math.hypot(g.axes[2] || 0, g.axes[3] || 0) > 0.6) m |= 1 << 18; return m; };
  // Worn sticks do not come back to the middle: ignore the first quarter, then grow from nothing so a small push is a slow walk.
  const ease = (x, y) => { const m = Math.hypot(x, y); if (m < 0.24) return [0, 0]; const k = Math.min(1, (m - 0.24) / 0.71) / m; return [x * k, y * k]; };
  // With the right hand on the arrows, the left hand has Shift, Z, X and C. With the left hand on WASD, the right hand has J, K and L.
  class Input {
    constructor() {
      this.down = {}; this.tap = {}; this.pad = {}; this.touch = { x: 0, y: 0 }; this.menu = this.joy = () => {}; this.playing = false; this.kind = this.home = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.arrows = true;
      this.using = -1; this.seen = {}; this.bits = this.mute = this.scroll = 0; this.maker = 'xbox'; this.sprung = false; this.flung = [0, 0]; this.flick = null; this.way = ''; this.stuck = false; this.again = 0;
      addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { if (this.home === 'touch' || this.kind === 'pad') this.kind = 'touch'; } else if (this.kind === 'pad') this.kind = 'keys'; }, { capture: true, passive: true }); // a tap brings the thumb buttons back
      const key = e => (this.trio && TRIO[e.code]) || KEYS[e.code]; addEventListener('keydown', e => { const k = key(e); if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.menu('pause'); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; if (!this.playing && this.kind === 'pad') this.kind = 'keys'; if (e.code === 'KeyM' && !e.repeat) this.menu('mute'); if (!this.playing && /^Arrow|^Enter$/.test(e.code) && this.menu(e.code)) e.preventDefault(); if (!this.playing || !k) return; e.preventDefault(); this.kind = 'keys'; if (/up|down|left|right/.test(k)) this.arrows = e.code.startsWith('Arrow'); if (!e.repeat) { this.down[k] = true; this.tap[k] = true; } });
      addEventListener('keyup', e => { const k = key(e); if (k) this.down[k] = false; }); addEventListener('blur', () => { this.down = {}; this.menu('blur'); });
    }
    bind(root) { // on-screen stick and buttons
      root.addEventListener('contextmenu', e => e.preventDefault()); const zone = root.querySelector('.stick'), nub = root.querySelector('.nub'), base = root.querySelector('.base'); let id = null, ox = 0, oy = 0; const R = 56;
      zone.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; zone.setPointerCapture(id); [ox, oy] = SH.screen.at(e.clientX, e.clientY); base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('on'); this.kind = 'touch'; e.preventDefault(); });
      zone.addEventListener('pointermove', e => { if (e.pointerId !== id) return; let [x, y] = SH.screen.at(e.clientX, e.clientY); x -= ox; y -= oy; const d = Math.hypot(x, y); this.touch.turbo = d > R * 1.15; if (d > R) { x *= R / d; y *= R / d; } nub.style.transform = `translate(${x}px,${y}px)`; this.touch.x = x / R; this.touch.y = -y / R; });
      const end = e => { if (e.pointerId !== id) return; id = null; this.touch.x = this.touch.y = 0; this.touch.turbo = false; nub.style.transform = ''; base.classList.remove('on'); }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
      for (const b of root.querySelectorAll('[data-key]')) { const k = b.dataset.key; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); this.touch[k] = true; this.tap[k] = true; b.classList.add('on'); e.preventDefault(); }); const up = () => { this.touch[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); }
    }
    // The controller. Whichever one was pressed last is the one in use, so a spare lying around does no harm.
    poll() {
      const all = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(p => p && p.connected), t = performance.now(), seen = {}; let using = this.using;
      for (const p of all) { const m = bits(p), old = p.index in this.seen ? this.seen[p.index] : p.mapping === 'standard' ? 0 : m; seen[p.index] = m; if (m & ~old) { using = p.index; this.kind = 'pad'; } } this.seen = seen; if (using !== this.using) { this.using = using; this.bits = this.mute = 0; this.sprung = true; }
      const g = all.find(p => p.index === using); if (!g) { if (using >= 0) { this.using = -1; this.pad = {}; this.bits = this.mute = this.scroll = 0; if (this.kind === 'pad') { this.kind = this.home; this.joy('lost'); } } return; } // switched off, or its battery ran out
      this.maker = SONY.test(g.id) ? 'sony' : 'xbox'; this.mute &= seen[using]; const m = seen[using] & ~this.mute, hit = m & ~this.bits, b = i => !!(m & 1 << i), was = this.pad, A = g.axes; this.bits = m;
      let [x, y] = ease(A[0] || 0, -(A[1] || 0)); if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
      const P = this.pad = { x, y, turbo: b(5) || b(7), shoot: b(2), pass: b(0) && !!this.trio, trick: b(1) || (b(0) && !this.trio), gb: b(3) }; // alone there is nobody to pass to: A does tricks too
      const rx = A[2] || 0, ry = -(A[3] || 0), r = Math.hypot(rx, ry), right = g.mapping === 'standard'; this.scroll = !this.playing && right && r > 0.25 ? ry : 0;
      if (this.playing) {
        for (const k of ['shoot', 'trick', 'gb', 'pass']) if (P[k] && !was[k]) this.tap[k] = true;
        if (r < 0.35) this.sprung = true; if (right && r > 0.65 && (this.sprung || rx * this.flung[0] + ry * this.flung[1] < -0.3 * r)) { this.sprung = false; this.flung = [rx / r, ry / r]; this.flick = this.flung; this.tap.trick = true; } // a flick is a trick that way. Straight across to the other side counts as another one
        if (hit & 1 << 9) this.joy('pause'); return;
      }
      const X = b(14) ? -1 : b(15) ? 1 : A[0] || 0, Y = b(12) ? 1 : b(13) ? -1 : -(A[1] || 0), ax = Math.abs(X), ay = Math.abs(Y); let way = Math.max(ax, ay) < 0.5 ? '' : ax > ay * 1.3 ? (X < 0 ? 'left' : 'right') : ay > ax * 1.3 ? (Y > 0 ? 'up' : 'down') : this.way; if (this.stuck) { if (way) way = ''; else this.stuck = false; }
      if (way !== this.way) { this.way = way; this.again = t + 380; if (way) this.joy(way); } else if (way && t > this.again) { this.again = t + 110; this.joy(way, true); } // held: once, then a run of steps
      if (hit & 1 << 9) this.joy('start'); else if (hit & 1) this.joy('ok'); else if (hit & 2) this.joy('back'); else if (hit & 8) this.joy('other');
    }
    buzz(ms, strong, weak) { // where the browser and the controller can
      const g = this.using >= 0 && navigator.getGamepads()[this.using], v = g && motor(g); if (!v) return; try { const p = v.playEffect ? v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }) : v.pulse(strong, ms); if (p && p.catch) p.catch(() => {}); } catch (e) { /* not this one */ }
    }
    get buzzes() { const g = this.using >= 0 && navigator.getGamepads()[this.using]; return !!(g && motor(g)); }
    // One rule step's worth of buttons. fwd: which way is "up the screen".
    read(fwd) {
      const d = this.down, p = this.pad, t = this.touch, T = this.tap; let x = (d.right ? 1 : 0) - (d.left ? 1 : 0) + (p.x || 0) + t.x, y = (d.up ? 1 : 0) - (d.down ? 1 : 0) + (p.y || 0) + t.y; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      const o = { x: -fwd.z * x + fwd.x * y, z: fwd.x * x + fwd.z * y }; for (const k of ['turbo', 'shoot', 'trick', 'gb', 'pass']) o[k] = !!(d[k] || p[k] || t[k] || T[k]); const f = this.flick; if (f) o.flick = { x: -fwd.z * f[0] + fwd.x * f[1], z: fwd.x * f[0] + fwd.z * f[1] }; this.tap = {}; this.flick = null; return o;
    }
    // Between a menu and the game: whatever is still held down counts for nothing until it is let go.
    clear() { this.down = {}; this.tap = {}; this.pad = {}; this.flick = null; this.sprung = false; this.way = ''; this.stuck = true; this.mute = this.using in this.seen ? this.seen[this.using] : 0; this.bits = 0; Object.assign(this.touch, { x: 0, y: 0, shoot: false, trick: false, turbo: false, gb: false, pass: false }); }
  }
  SH.Input = Input;
})();
