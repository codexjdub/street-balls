// Keyboard, gamepad and touch, all reduced to the same few buttons.
(function () {
  const SH = window.SH;
  const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'turbo', ShiftRight: 'turbo', Space: 'shoot', KeyJ: 'shoot', KeyK: 'trick', KeyE: 'trick', KeyL: 'gb', KeyQ: 'gb', KeyZ: 'trick', KeyX: 'shoot', KeyC: 'gb', KeyV: 'gb', KeyI: 'gb' }, TRIO = { KeyC: 'pass', KeyL: 'pass' }; // with teammates, C and L pass
  // With the right hand on the arrows, the left hand has Shift, Z, X and C. With the left hand on WASD, the right hand has J, K and L.
  class Input {
    constructor() {
      this.down = {}; this.tap = {}; this.pad = {}; this.touch = { x: 0, y: 0 }; this.menu = () => {}; this.playing = false; this.kind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.arrows = true;
      const key = e => (this.trio && TRIO[e.code]) || KEYS[e.code]; addEventListener('keydown', e => { const k = key(e); if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.menu('pause'); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyM' && !e.repeat) this.menu('mute'); if (!this.playing && /^Arrow|^Enter$/.test(e.code) && this.menu(e.code)) e.preventDefault(); if (!this.playing || !k) return; e.preventDefault(); this.kind = 'keys'; if (/up|down|left|right/.test(k)) this.arrows = e.code.startsWith('Arrow'); if (!e.repeat) { this.down[k] = true; this.tap[k] = true; } });
      addEventListener('keyup', e => { const k = key(e); if (k) this.down[k] = false; }); addEventListener('blur', () => { this.down = {}; this.menu('blur'); });
    }
    bind(root) { // on-screen stick and buttons
      root.addEventListener('contextmenu', e => e.preventDefault()); const zone = root.querySelector('.stick'), nub = root.querySelector('.nub'), base = root.querySelector('.base'); let id = null, ox = 0, oy = 0; const R = 56;
      zone.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; zone.setPointerCapture(id); [ox, oy] = SH.screen.at(e.clientX, e.clientY); base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.classList.add('on'); this.kind = 'touch'; e.preventDefault(); });
      zone.addEventListener('pointermove', e => { if (e.pointerId !== id) return; let [x, y] = SH.screen.at(e.clientX, e.clientY); x -= ox; y -= oy; const d = Math.hypot(x, y); this.touch.turbo = d > R * 1.15; if (d > R) { x *= R / d; y *= R / d; } nub.style.transform = `translate(${x}px,${y}px)`; this.touch.x = x / R; this.touch.y = -y / R; });
      const end = e => { if (e.pointerId !== id) return; id = null; this.touch.x = this.touch.y = 0; this.touch.turbo = false; nub.style.transform = ''; base.classList.remove('on'); }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
      for (const b of root.querySelectorAll('[data-key]')) { const k = b.dataset.key; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); this.touch[k] = true; this.tap[k] = true; b.classList.add('on'); e.preventDefault(); }); const up = () => { this.touch[k] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); }
    }
    poll() {
      const g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(p => p && p.connected), was = this.pad, P = this.pad = {}; if (!g) return; const b = i => !!(g.buttons[i] && g.buttons[i].value > 0.4); let x = g.axes[0] || 0, y = -(g.axes[1] || 0); if (Math.hypot(x, y) < 0.22) x = y = 0; if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
      Object.assign(P, { x, y, turbo: b(5) || b(7), shoot: b(2) || (b(1) && !this.trio), pass: b(1) && !!this.trio, trick: b(0), gb: b(3), start: b(9) }); for (const k of ['shoot', 'trick', 'gb', 'pass']) if (P[k] && !was[k]) this.tap[k] = true; if (x || y || P.shoot || P.trick) this.kind = 'pad'; if (P.start && !was.start) this.menu('pause'); if (P.trick && !was.trick) this.menu('ok'); if (!this.playing && Math.abs(y) > 0.5 && !(Math.abs(was.y) > 0.5)) this.menu(y > 0 ? 'prev' : 'next'); if (!this.playing && Math.abs(x) > 0.5 && !(Math.abs(was.x) > 0.5)) this.menu(x < 0 ? 'prev' : 'next');
    }
    // One rule step's worth of buttons. fwd: which way is "up the screen".
    read(fwd) {
      const d = this.down, p = this.pad, t = this.touch, T = this.tap; let x = (d.right ? 1 : 0) - (d.left ? 1 : 0) + (p.x || 0) + t.x, y = (d.up ? 1 : 0) - (d.down ? 1 : 0) + (p.y || 0) + t.y; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      const o = { x: -fwd.z * x + fwd.x * y, z: fwd.x * x + fwd.z * y }; for (const k of ['turbo', 'shoot', 'trick', 'gb', 'pass']) o[k] = !!(d[k] || p[k] || t[k] || T[k]); this.tap = {}; return o;
    }
    clear() { this.down = {}; this.tap = {}; Object.assign(this.touch, { x: 0, y: 0, shoot: false, trick: false, turbo: false, gb: false, pass: false }); }
  }
  SH.Input = Input;
})();
