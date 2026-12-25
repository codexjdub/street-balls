// Everything you see in 3D: players, ball, crowd, cameras, particles, slow motion.
(function () {
  const SH = window.SH, T = THREE, C = SH.config, { clamp, lerp, smooth, wrap } = SH.math, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), damp = (r, dt) => 1 - Math.exp(-r * dt);

  // Film-like contrast plus the warm, slightly saturated grade, at no extra cost.
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = pow( clamp( ACESFilmicToneMapping( color ), 0., 1. ), vec3( .4545 ) ); float l = dot( c, vec3( .299, .587, .114 ) );
    c = mix( vec3( l ), c, 1.1 ) * mix( vec3( .985, 1., 1.03 ), vec3( 1.045, 1.005, .93 ), smoothstep( .1, .85, l ) ); return pow( clamp( ( c - .5 ) * 1.03 + .5, 0., 1. ), vec3( 2.2 ) ); }`);

  // Soft puffs (dust) or bright sparks, drawn as one batch of points.
  class Particles {
    constructor(scene, n, bright) {
      this.n = n; this.i = 0; this.P = new Float32Array(n * 3); this.D = new Float32Array(n * 2); this.K = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.size = new Float32Array(n); this.bright = bright;
      const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.P, 3)); g.setAttribute('d', new T.BufferAttribute(this.D, 2)); g.setAttribute('k', new T.BufferAttribute(this.K, 3));
      this.m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: bright ? T.AdditiveBlending : T.NormalBlending, uniforms: { h: { value: 900 } }, vertexShader: 'attribute vec2 d;attribute vec3 k;varying float a;varying vec3 c;uniform float h;void main(){a=d.y;c=k;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=d.x*h/max(.1,-p.z);}', fragmentShader: `varying float a;varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;float s=${bright ? 'pow(max(0.,1.-r),1.6)' : 'smoothstep(1.,.2,r)'};if(a*s<.004)discard;gl_FragColor=vec4(c,a*s);}` })); this.m.frustumCulled = false; scene.add(this.m);
    }
    add(x, y, z, vx, vy, vz, size, life, color) { const i = this.i = (this.i + 1) % this.n; this.P.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.size[i] = size; this.life[i] = this.max[i] = life; this.K.set(color, i * 3); }
    update(dt) { const { P, v, D, life } = this; let any = false; for (let i = 0; i < this.n; i++) { if (life[i] <= 0) { D[i * 2 + 1] = 0; continue; } any = true; life[i] -= dt; const k = Math.max(0, life[i] / this.max[i]), o = i * 3, drag = 1 - (this.bright ? 1.2 : 2.6) * dt; v[o + 1] -= (this.bright ? 6 : 0.3) * dt; for (let j = 0; j < 3; j++) { v[o + j] *= drag; P[o + j] += v[o + j] * dt; } if (P[o + 1] < 0.02) { P[o + 1] = 0.02; v[o + 1] *= -0.4; } D[i * 2] = this.bright ? this.size[i] * k : this.size[i] * (1.7 - 0.7 * k); D[i * 2 + 1] = this.bright ? Math.min(1, k * 1.6) : k * k * 0.5; } this.m.visible = any; if (any) for (const a of ['position', 'd', 'k']) this.g.attributes[a].needsUpdate = true; }
  }

  class Stage {
    constructor(canvas, { low = false } = {}) {
      this.low = low; const R = this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.CustomToneMapping; R.toneMappingExposure = SH.LOOK.exposure;
      this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(40, 1, 0.1, 400); this.W = SH.buildWorld(this.scene, R, low); this.scene.add(this.W.ball);
      this.bodies = { tempo: new SH.Body(SH.models.tempo), brick: new SH.Body(SH.models.brick) }; for (const k in this.bodies) this.scene.add(this.bodies[k].group);
      const spots = [[-5.6, -3.75], [-4.45, -4.15], [-2.1, -4.1], [-6.9, -4.2], [1.75, -4.1], [2.85, -3.85], [5.1, -4.05], [6.4, -3.75]]; this.fans = SH.models.crowd.map((m, i) => { if (low && [2, 4, 6].includes(i)) return null; const b = new SH.Body(m); this.scene.add(b.group); return new SH.Fan(b, spots[i][0], spots[i][1], i); }).filter(Boolean);
      this.dust = new Particles(this.scene, 160, false); this.sparks = new Particles(this.scene, 260, true); this.decals();
      this.mode = 'menu'; this.focus = V(0, 0, 6); this.pos = V(0, 2.6, 13); this.look = V(0, 1.5, 3); this.fwd = { x: 0, z: -1 }; this.fov = 40; this.shake = 0; this.kick = 0; this.time = 0; this.timeScale = 1; this.slow = 0; this.slowTo = 1; this.stop = 0; this.off = V(); this.drawn = V(); this.rimA = 0; this.rimV = 0; this.q = new T.Quaternion(); this.tmp = V(); this.tmp2 = V(); this.scale = 1; this.ms = 16; this.cut = true;
      const d = this.W.sunDir.clone().normalize(), r = V().crossVectors(V(0, 1, 0), d).normalize(); this.sunR = r; this.sunU = V().crossVectors(d, r); this.sunD = d; this.resize(); addEventListener('resize', () => this.resize());
    }
    resize() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.low ? 1.5 : 2) * this.scale); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; const b = this.renderer.getDrawingBufferSize(new T.Vector2()); this.dust.m.material.uniforms.h.value = this.sparks.m.material.uniforms.h.value = b.y * 1.35; }

    // Paint on the ground: a ring under your player, and the arc when the ball must go back.
    decals() {
      const ring = SH.paint.canvas(256, 256, x => { x.strokeStyle = '#fff'; x.lineCap = 'round'; for (let i = 0; i < 9; i++) { x.globalAlpha = 0.55; x.lineWidth = 5 + 5 * SH.paint.rnd(); x.beginPath(); const a = SH.paint.rnd() * 6; x.arc(128 + SH.paint.rand(-4, 4), 128 + SH.paint.rand(-4, 4), 98 + SH.paint.rand(-6, 6), a, a + SH.paint.rand(3, 6)); x.stroke(); } }), t = new T.CanvasTexture(ring);
      this.ring = new T.Mesh(new T.PlaneGeometry(1.15, 1.15), new T.MeshBasicMaterial({ map: t, color: '#ffd23c', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.012;
      this.arc = new T.Mesh(new T.RingGeometry(6.42, 6.58, 90, 1, Math.PI, Math.PI), new T.MeshBasicMaterial({ color: '#ffd23c', transparent: true, depthWrite: false })); this.arc.rotation.x = -Math.PI / 2; this.arc.position.y = 0.014; this.arc.visible = false; this.scene.add(this.ring, this.arc);
    }

    // Start showing a game. human: index of your player, or -1 for a demo.
    show(game, human) {
      this.game = game; this.human = human; this.anim = game.p.map(p => new SH.Animator(this.bodies[p.id], p)); this.view = Object.create(game); this.view.p = game.p.map(p => Object.create(p)); this.view.ball = Object.create(game.ball); this.anim.forEach((a, i) => { a.p = this.view.p[i]; }); this.before = null; this.wasHeld = null; this.timeScale = 1; this.slow = this.stop = 0; this.snap();
    }
    keep() { const g = this.game, b = g.ball; this.before = { p: g.p.map(p => [p.x, p.y, p.z, p.face, p.spin]), b: [b.x, b.y, b.z] }; }
    snap() { this.before = null; this.cut = true; this.anim.forEach(a => a.snap()); this.off.set(0, 0, 0); }
    podium() { this.mode = 'podium'; this.snap(); } // winner up front, loser behind
    slowmo(to, secs) { this.slowTo = this.ease(to); this.slow = secs * C.show.slow; }
    ease(to) { return Math.max(0.12, 1 - (1 - to) * C.show.slow); }

    on(e) {
      const g = this.game, p = e.who >= 0 ? g.p[e.who] : null, dust = [0.72, 0.66, 0.58];
      if (e.type === 'land') { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; this.dust.add(p.x, 0.06, p.z, Math.cos(a) * 0.9, 0.25, Math.sin(a) * 0.9, 0.28, 0.6, dust); } }
      if (e.type === 'trick' && e.kind !== 'dome') for (let i = 0; i < 4; i++) this.dust.add(p.x, 0.05, p.z, Math.random() - 0.5, 0.2, Math.random() - 0.5, 0.24, 0.5, dust);
      if (e.type === 'ankles') { this.kick = 5; this.slowmo(e.hard ? 0.4 : 0.6, e.hard ? 0.55 : 0.3); for (let i = 0; i < 10; i++) this.dust.add(g.other(p).x, 0.08, g.other(p).z, (Math.random() - 0.5) * 2, 0.4, (Math.random() - 0.5) * 2, 0.4, 0.9, dust); this.cheer(e.hard ? 'shock' : 'up', 2.2); }
      if (e.type === 'dunkStart') { this.air = this.airSide(p, g.other(p), e.who); this.mode = this.human < 0 ? this.mode : 'air'; }
      if (e.type === 'contact') { this.shake = 0.5; this.slowmo(0.3, 0.45); }
      if (e.type === 'block') { this.stop = 0.06 * C.show.impact; this.shake = 0.45; this.kick = 4; this.burst(e.x, e.y, e.z, 14, [1, 0.95, 0.8]); this.cheer('shock', 2); }
      if (e.type === 'steal') { this.kick = 3; this.cheer('up', 1.2); }
      if (e.type === 'score') { g.scorer = this.view.scorer = e.who; this.W.net.kick(e.kind === 'dunk' ? 9 : 5); this.cheer('up', 3); if (e.kind === 'dunk') { this.stop = 0.07 * C.show.impact; this.shake = 0.7 + 0.25 * (e.level || 0); this.rimV = 5; this.slowmo(0.45, 0.35); this.burst(0, 3, 0, 20, [1, 0.8, 0.5]); } if (e.gb) this.burst(0, 3, 0, 90, [1, 0.62, 0.12]); }
      if (e.type === 'rim') { this.rimV += e.v * 0.25; this.W.net.kick(1); }
      if (e.type === 'gamebreaker') { this.kick = 4; this.slowmo(0.35, 0.5); this.burst(p.x, 1.1, p.z, 70, [1, 0.62, 0.12]); this.cheer('up', 3); }
      if (e.type === 'fence') this.shake = Math.max(this.shake, 0.08); if (e.type === 'swap') { this.mode = this.human < 0 ? this.mode : 'play'; this.snap(); }
    }
    // Shoot the dunk from whichever side the defender is not blocking.
    airSide(p, d, who) {
      const z = Math.max(4.4, p.z + 0.9), base = p.x >= 0 ? -1 : 1, room = s => { const cx = s * 1.75 + p.x * 0.25, tx = p.x * 0.4, tz = p.z * 0.5, ux = tx - cx, uz = tz - z, k = clamp(((d.x - cx) * ux + (d.z - z) * uz) / (ux * ux + uz * uz), 0, 1); return Math.min(1.3, Math.hypot(d.x - cx - ux * k, d.z - z - uz * k)) + (s === base ? 0.25 : 0); };
      return { side: room(base) >= room(-base) ? base : -base, z, who };
    }
    cheer(kind, secs) { for (const f of this.fans) f.cheer(kind, secs); }
    burst(x, y, z, n, c) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s = 1.5 + Math.random() * 4, r = Math.sqrt(1 - u * u); this.sparks.add(x, y, z, Math.cos(a) * r * s, u * s + 1, Math.sin(a) * r * s, 0.07 + Math.random() * 0.09, 0.4 + Math.random() * 0.6, c); } }

    // Speed of game time for this frame, from hit-stops and slow motion.
    pace(dt) { if (this.stop > 0) { this.stop -= dt; return 0; } this.slow = Math.max(0, this.slow - dt); let to = this.slow > 0 ? this.slowTo : 1; const p = this.mode === 'air' && this.game.p[this.air.who]; if (p && p.state === 'dunk' && p.t / p.act.time > 0.3) to = Math.min(to, this.ease(this.air.who === this.human ? 0.5 : 0.62)); this.timeScale += (to - this.timeScale) * damp(to < this.timeScale ? 22 : 7, dt); return this.timeScale; }

    // k: how far we are between the last two rule steps.
    render(dt, k, gdt) {
      const g = this.game, v = this.view, b = g.ball, B = this.before; this.time += dt; k = B ? k : 1;
      g.p.forEach((p, i) => { const o = v.p[i], q = B && B.p[i]; if (!q) Object.assign(o, { x: p.x, y: p.y, z: p.z, face: p.face, spin: p.spin }); else { o.x = lerp(q[0], p.x, k); o.y = lerp(q[1], p.y, k); o.z = lerp(q[2], p.z, k); o.face = q[3] + wrap(p.face - q[3]) * k; o.spin = Math.abs(p.spin - q[4]) > 3 ? p.spin : lerp(q[4], p.spin, k); } });
      { // the rules let bodies overlap around a dunk; draw the defender beside the dunker instead of inside
        const i = g.p.findIndex(p => p.state === 'dunk' || p.state === 'hang'), S = this.side = this.side || [[0, 0], [0, 0]];
        S.forEach((s, j) => { let x = 0, z = 0; if (i >= 0 && j !== i) { const a = v.p[i], b = v.p[j]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz), need = 0.88 - d; if (need > 0) { if (d < 0.05) { dx = -this.air.side; dz = 0.4; } const n = Math.hypot(dx, dz); x = dx / n * need; z = dz / n * need; } } const r = damp(16, gdt); s[0] += (x - s[0]) * r; s[1] += (z - s[1]) * r; v.p[j].x += s[0]; v.p[j].z += s[1]; });
      }
      if (this.mode === 'podium') { const w = v.p[g.winner], o = v.p[1 - g.winner]; Object.assign(w, { x: 0, y: 0, z: 4.6, face: 0.1, spin: 0 }); Object.assign(o, { x: 1.45, y: 0, z: 3.3, face: -0.35, spin: 0 }); }
      const vb = v.ball; if (B) { vb.x = lerp(B.b[0], b.x, k); vb.y = lerp(B.b[1], b.y, k); vb.z = lerp(B.b[2], b.z, k); } else { vb.x = b.x; vb.y = b.y; vb.z = b.z; }
      { const i = b.mode === 'held' ? b.owner : 0; this.anim[i].update(v, gdt, this.time); this.anim[1 - i].update(v, gdt, this.time); } // the owner first: it places the ball

      // The ball follows the hand while gripped and eases back to its true path on release.
      const own = b.mode === 'held' ? this.anim[b.owner] : null, grip = own && own.gripped, at = this.tmp.copy(grip ? own.held : this.tmp2.set(vb.x, vb.y, vb.z)); const key = grip ? 1 : own ? 0 : 2; if (key !== this.wasGrip) { if (!this.cut && !(this.wasGrip === 2 && !key)) this.off.copy(this.drawn).sub(at); if (this.off.length() > 0.9) this.off.set(0, 0, 0); this.wasGrip = key; }
      this.off.multiplyScalar(Math.exp(-13 * gdt)); const last = this.tmp2.copy(this.drawn); this.drawn.copy(at).add(this.off); const ball = this.W.ball; ball.position.copy(this.drawn); const mv = last.sub(this.drawn).negate(), dist = Math.hypot(mv.x, mv.z); if (!this.cut && dist > 0.0005 && dist < 1) { this.q.setFromAxisAngle(V(mv.z / dist, 0, -mv.x / dist), (b.mode === 'flight' ? -0.55 : 1) * dist / C.ballR * 0.7); ball.quaternion.premultiply(this.q); }
      if (own && g.p[b.owner].gb) for (let i = 0; i < 2; i++) this.sparks.add(ball.position.x, ball.position.y, ball.position.z, (Math.random() - 0.5) * 0.8, Math.random() * 1.2, (Math.random() - 0.5) * 0.8, 0.1, 0.45, [1, 0.55, 0.1]); if (b.shot && b.shot.gb) for (let i = 0; i < 3; i++) this.sparks.add(ball.position.x, ball.position.y, ball.position.z, (Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5, 0.14, 0.6, [1, 0.5, 0.08]);
      g.p.forEach(p => { const u = this.bodies[p.id].glow.value, w = p.gb ? 0.9 + 0.4 * Math.sin(this.time * 9) : 0; u.lerp(this.tmp2.set(w, w * 0.5, w * 0.08), damp(8, dt)); });

      for (const f of this.fans) f.update(dt, ball.position); this.dust.update(gdt || dt * 0.05); this.sparks.update(gdt || dt * 0.05); this.W.net.update(Math.min(0.02, gdt), ball.position);
      const hang = g.p.some(p => p.state === 'hang' && p.t < C.dunk.hang); this.rimV += ((hang ? 0.085 : 0) - this.rimA) * 260 * dt - this.rimV * 9 * dt; this.rimA = clamp(this.rimA + this.rimV * dt * (hang ? 1 : 0.35), -0.1, 0.16); this.W.rim.rotation.x = this.rimA;
      const me = v.p[this.human]; this.ring.visible = !!me && this.mode !== 'air'; if (me) { this.ring.position.x = me.x; this.ring.position.z = me.z; this.ring.rotation.z += dt * 0.5; this.ring.scale.setScalar(1 - Math.min(0.4, me.y * 0.3)); this.ring.material.opacity = 0.85 - me.y * 0.4; }
      this.arc.visible = g.needClear && g.phase === 'live' && g.ball.owner === this.human; if (this.arc.visible) this.arc.material.opacity = 0.55 + 0.35 * Math.sin(this.time * 8);
      this.camera(dt, v); const f = this.focus, tx = 22 / this.W.sun.shadow.mapSize.x, c = this.tmp.set(f.x * 0.25, 0, clamp(f.z - 1.5, 0.5, 6.5)), a = Math.round(c.dot(this.sunR) / tx) * tx - c.dot(this.sunR), u = Math.round(c.dot(this.sunU) / tx) * tx - c.dot(this.sunU); c.addScaledVector(this.sunR, a).addScaledVector(this.sunU, u); this.W.sun.target.position.copy(c); this.W.sun.position.copy(c).addScaledVector(this.sunD, 24);
      this.renderer.render(this.scene, this.cam); this.cut = false;
    }

    camera(dt, g) {
      const b = g.ball, own = b.mode === 'held' ? g.p[b.owner] : null, oth = own && g.other(own), cam = this.cam, tall = cam.aspect < 1, t = this.tmp, l = this.tmp2; let fov = 40, rate = 5;
      t.set(own ? lerp(own.x, oth.x, 0.15) : clamp(b.x, -7, 7), 0, own ? lerp(own.z, oth.z, 0.25) : clamp(b.z, 0, 10)); this.focus.lerp(t, this.cut ? 1 : damp(own ? 6 : 2.6, dt)); const f = this.focus, near = smooth(6, 1, f.z);
      const play = t.set(f.x * 0.93, lerp(2.5, 2.35, near), f.z + (tall ? 7 : 5) / C.show.near), aim = l.set(f.x * 0.72, lerp(1.35, 1.85, near) - Math.max(0, C.show.near - 1) * 3.4, f.z - 3.4); { const dx = aim.x - play.x, dz = aim.z - play.z, n = Math.hypot(dx, dz); this.fwd.x = dx / n; this.fwd.z = dz / n; }
      if (this.mode === 'menu') { const w = Math.sin(this.time * 0.13); play.set(w * 4.6 + f.x * 0.4, 1.35, f.z + 4.9); aim.set(f.x, 1.35, f.z - 1); fov = 38; rate = 1.6; }
      else if (this.mode === 'air') { const a = this.air, p = g.p[a.who], k = p.state === 'dunk' ? p.t / p.act.time : 1; play.set(a.side * 1.75 + p.x * 0.25, lerp(1.4, 0.95, k), a.z); aim.set(lerp(p.x, 0, 0.4 * k), Math.max(lerp(1.35, 1.9, k), 1.3 + p.y * 0.95), lerp(p.z, 0, 0.6)); fov = 47; rate = 9; if (p.state !== 'dunk' && p.state !== 'hang' && g.phase !== 'scored') this.mode = 'play'; }
      if (this.mode !== 'menu' && g.phase === 'scored' && g.scorer !== undefined && g.phaseT > (this.mode === 'air' ? 1.05 : 0.75)) { const p = g.p[g.scorer], d = g.other(p), s = d.z > p.z - 0.4 && Math.abs(d.x - p.x) < 2.5 && d.x > p.x ? -1.5 : 1.5; play.set(p.x + s, 1.35, p.z + (tall ? 5 : 3.9)); aim.set(p.x, 1.5, p.z); fov = 38; rate = 5; }
      if (this.mode !== 'menu' && g.phase === 'over') { const p = g.p[g.winner]; play.set(p.x + (this.mode === 'podium' ? 0 : this.pos.x < p.x ? -1.3 : 1.3) + Math.sin(this.time * 0.3) * 0.6, 1.3, p.z + (tall ? 5.2 : 4)); aim.set(p.x + 0.2, tall ? 0.75 : 1.25, p.z); fov = 36; rate = 2.5; }
      const k = this.cut ? 1 : damp(rate, dt); this.pos.lerp(play, k); this.look.lerp(aim, k); this.kick *= Math.exp(-5 * dt); this.shake *= Math.exp(-6 * dt); if (tall) fov += 14; this.fov += (fov - this.fov) * k;
      const s = this.shake * 0.11 * C.show.impact, q = this.time * 47; cam.position.set(this.pos.x + Math.sin(q) * s, Math.max(0.3, this.pos.y + Math.sin(q * 1.3 + 1) * s), this.pos.z + Math.sin(q * 0.8 + 2) * s); cam.up.set(this.mode === 'air' ? 0.05 * this.air.side : 0, 1, 0); cam.lookAt(this.look); cam.fov = this.fov - this.kick * C.show.impact;
      if ((this.mode === 'menu' || this.mode === 'podium') && !tall) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.17, 0, innerWidth, innerHeight); else if (cam.view) cam.clearViewOffset(); cam.updateProjectionMatrix();
    }
    // Screen position of a player's head, for the shot meter.
    head(i) { const v = this.anim[i].body.joint('head', this.tmp).project(this.cam); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight, v.z < 1]; }
    // Drop resolution when frames take too long, so play stays smooth.
    tune(ms) { this.ms += (Math.min(ms, 100) - this.ms) * 0.06; this.slowFor = this.ms > 21 ? (this.slowFor || 0) + ms : 0; if (this.slowFor < 900 || this.plain) return; this.slowFor = 0; if (this.scale > 0.5) { this.scale *= this.ms > 45 ? 0.7 : 0.84; this.ms = 16; this.resize(); } else { this.plain = true; for (const f of this.fans) f.body.group.traverse(o => { o.castShadow = false; }); } }
  }
  SH.Stage = Stage;
})();
