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
    constructor(canvas, { low = false, court } = {}) { this.beside = this.lean = 1; this.phone = matchMedia('(pointer: coarse)').matches;
      this.low = low; const R = this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.CustomToneMapping;
      this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(40, 1, 0.1, 400); this.W = SH.buildWorld(this.scene, R, low, court); this.scene.add(this.W.ball);
      this.bodies = {}; this.recruit(['tempo', 'breeze']);
      const spots = [[-5.6, -3.75], [-4.45, -4.15], [-2.1, -4.1], [-6.9, -4.2], [1.75, -4.1], [2.85, -3.85], [5.1, -4.05], [6.4, -3.75]]; this.fans = SH.models.crowd.map((m, i) => { if (!m) return null; const b = new SH.Body(m); b.edge.value = 0; this.scene.add(b.group); return new SH.Fan(b, spots[i][0], spots[i][1], i); }).filter(Boolean);
      this.dust = new Particles(this.scene, 160, false); this.sparks = new Particles(this.scene, 260, true); this.decals();
      this.mode = 'menu'; this.focus = V(0, 0, 6); this.pos = V(0, 2.6, 13); this.look = V(0, 1.5, 3); this.fwd = { x: 0, z: -1 }; this.fov = 40; this.shake = 0; this.kick = 0; this.time = 0; this.timeScale = 1; this.slow = 0; this.slowTo = 1; this.stop = 0; this.off = V(); this.drawn = V(); this.rimA = 0; this.rimV = 0; this.q = new T.Quaternion(); this.tmp = V(); this.tmp2 = V(); this.scale = 1; this.level = 0; this.ms = 16; this.limit = 21; this.wait = 8000; this.sure = this.slowFor = this.calmFor = 0; this.cut = true;
      this.face(); this.resize(); addEventListener('resize', () => { this.resize(); if (this.view) { this.cam.updateProjectionMatrix(); this.renderer.render(this.scene, this.cam); } }); // resizing wipes the picture, and a paused game would not draw a new one
    }
    // Which way the light falls, for the shadows.
    face() { const d = this.W.sunDir.clone().normalize(), r = V().crossVectors(V(0, 1, 0), d).normalize(); this.sunR = r; this.sunU = V().crossVectors(d, r); this.sunD = d; }
    get court() { return this.W.id; }
    // Everybody moves to another court.
    async move(id) { if (id === this.W.id) return; this.W.move(id); this.face(); await this.warm(); }
    // Bring players on to the court. The others arrive when a three-on-three is picked.
    recruit(ids) { for (const k of ids) if (!this.bodies[k]) { const b = this.bodies[k] = new SH.Body(SH.models[k]); b.size = SH.STATS[k].size; b.group.visible = false; this.scene.add(b.group); } }
    // Build the graphics programs together, off to the side, instead of one by one in the first picture.
    async warm() { await SH.pictures(this.renderer); try { await Promise.race([this.renderer.compileAsync(this.scene, this.cam), new Promise(ok => setTimeout(ok, 6000))]); } catch (e) { /* the first picture builds them */ } }
    resize() { const w = SH.screen.w, h = SH.screen.h; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.low ? 1.5 : 2) * this.scale); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; const b = this.renderer.getDrawingBufferSize(new T.Vector2()); this.dust.m.material.uniforms.h.value = this.sparks.m.material.uniforms.h.value = b.y * 1.35; }

    // Paint on the ground: a blue ring under everyone on your side, the biggest under your player, and the arc when the ball must go back.
    decals() {
      const mine = new T.CanvasTexture(SH.paint.canvas(256, 256, x => { x.beginPath(); x.arc(128, 128, 100, 0, 7); x.fillStyle = 'rgba(255,255,255,0.28)'; x.fill(); x.strokeStyle = '#000'; x.lineWidth = 34; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 20; x.stroke(); }));
      const ring = SH.paint.canvas(256, 256, x => { x.strokeStyle = '#fff'; x.lineCap = 'round'; for (let i = 0; i < 9; i++) { x.globalAlpha = 0.55; x.lineWidth = 5 + 5 * SH.paint.rnd(); x.beginPath(); const a = SH.paint.rnd() * 6; x.arc(128 + SH.paint.rand(-4, 4), 128 + SH.paint.rand(-4, 4), 98 + SH.paint.rand(-6, 6), a, a + SH.paint.rand(3, 6)); x.stroke(); } }), t = new T.CanvasTexture(ring);
      const paint = (map, color, y) => { const m = new T.Mesh(this.disc = this.disc || new T.PlaneGeometry(1.15, 1.15), new T.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: map !== mine, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.visible = false; this.scene.add(m); return m; }; this.rings = [0, 1, 2].map(i => paint(mine, '#2f8bff', 0.011 + i * 0.0005));
      this.arc = new T.Mesh(new T.RingGeometry(6.42, 6.58, 90, 1, Math.PI, Math.PI), new T.MeshBasicMaterial({ color: '#ffd23c', transparent: true, depthWrite: false })); this.arc.rotation.x = -Math.PI / 2; this.arc.position.y = 0.014; this.arc.visible = false; this.scene.add(this.arc);
      // Soft dark patches where shoes meet the ground, so that everybody stands on the court instead of over it.
      const soft = new T.CanvasTexture(SH.paint.canvas(64, 64, x => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }));
      this.under = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: soft, color: '#17100c', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 18); this.under.frustumCulled = false; this.underM = new T.Matrix4(); this.scene.add(this.under);
      // Three on three: a ring under whoever would get the pass, and a dotted line to them.
      this.mark = paint(t, '#ffffff', 0.013); this.mark.scale.setScalar(1.22); this.dots = new T.InstancedMesh(new T.SphereGeometry(0.045, 10, 8), new T.MeshBasicMaterial({ color: '#ffd23c', transparent: true, opacity: 0.95 }), 24); this.dots.frustumCulled = false; this.dotM = new T.Matrix4(); this.dots.visible = false; this.scene.add(this.dots);
      this.coin = new T.Mesh(new T.CylinderGeometry(0.044, 0.044, 0.012, 20), ['#8a5a12', '#ffcf4d', '#e09a1c'].map(color => new T.MeshBasicMaterial({ color }))); this.coin.visible = false; this.scene.add(this.coin); // the one Dime flips
    }

    // Start showing a game. human: index of your player, or -1 for a demo.
    show(game, human) {
      this.game = game; this.human = human; for (const k in this.bodies) this.bodies[k].group.visible = game.p.some(p => p.id === k); this.side = null; this.anim = game.p.map(p => new SH.Animator(this.bodies[p.id], p)); this.view = Object.create(game); this.view.p = game.p.map(p => Object.create(p)); this.view.ball = Object.create(game.ball); this.anim.forEach((a, i) => { a.p = this.view.p[i]; }); this.before = null; this.wasHeld = null; this.timeScale = 1; this.slow = this.stop = 0; this.snap();
    }
    keep() { const g = this.game, b = g.ball; this.before = { p: g.p.map(p => [p.x, p.y, p.z, p.face, p.spin]), b: [b.x, b.y, b.z] }; }
    snap() { this.before = null; this.cut = true; this.anim.forEach(a => a.snap()); this.off.set(0, 0, 0); }
    // Everybody who plays stood on the court, for picking: you on the left, them on the right, one or three a side.
    lineup(ids) {
      const g = new SH.Game({ players: ids, target: 99 }); g.phase = 'live'; g.posing = true; g.update = () => {}; g.has = () => false; g.ball.mode = 'loose'; g.ball.owner = -1; g.p.forEach(p => p.place(0, 3.35, p.team ? (g.trio ? -0.16 : -0.2) : (g.trio ? 0.16 : 0.2))); this.mode = 'versus'; this.show(g, -1); this.pos.set(0, 1.75, 10.2); this.pair(0, SH.screen.h); return g;
    }
    // Your street-run crew, you first. The first two stand up front, or after the final you alone, and the others behind them.
    crew(ids, won) {
      const g = this.lineup(ids.slice(0, 2)), P = g.p[0].constructor; ids.slice(2).forEach((k, i) => g.p.push(new P(i + 2, k, g.p[0].side))); g.crew = won ? 'won' : 'on'; this.show(g, -1); this.pair(0, SH.screen.h); return g;
    }
    // The gold ball, or the everyday one.
    gild(on) { const b = this.W.ball; this.plain = this.plain || b.material; if (on) this.gold = this.gold || this.W.goldBall(); b.material = on ? this.gold : this.plain; }
    // Where they stand, and how many pixels make a meter, so that they fill the space from top to bottom (in pixels) on any screen. at: how far each is from the middle of the picture.
    pair(top, bottom) {
      const { w, h } = SH.screen, tall = w < h, g = this.game, fit = (high, wide) => Math.max(20, Math.min((bottom - top) / high, w / 2 / wide)); let px, x;
      if (g.crew) { const won = g.crew === 'won', many = tall && g.p.length > 5, back = tall ? many ? [[-1.42, 2.6], [1.42, 2.6], [-0.3, 1.5], [0.32, 1.6]] : [[-1.05, 2.5], [1.05, 2.5], [0, 2.2]] : [[-1.55, 2.9], [1.55, 2.9], [-2.45, 2.6], [2.45, 2.6]], front = won ? [[0, 4], ...(tall ? [[-0.72, 3.1], [0.72, 3.1]] : [[-1.05, 3.4], [1.05, 3.4]])] : [[many ? -0.68 : -0.52, 3.6], [many ? 0.68 : 0.52, 3.6], ...back]; px = fit(2.3, tall ? many ? 1.62 : 1.3 : 2.9); x = 0; g.p.forEach((p, i) => { [p.x, p.z] = front[i]; p.face = -0.1 * p.x; }); }
      else if (g.trio) { // the first pick up front, the other two behind on either side
        const wide = tall ? 1.46 : 3.2; px = fit(2.24, wide); const spare = Math.max(0, w / 2 / px - wide), gap = tall ? 0.34 + Math.min(0.36, spare * 0.3) : 0.8, z = tall ? 2.6 : 3.1, spots = [[tall ? 0 : 0.14, 3.6], [-gap, z], [gap, z]]; x = tall ? 0.72 + Math.min(0.6, spare * 0.45) : 1.95 + Math.min(0.4, spare * 0.5); g.p.forEach((p, i) => { const [a, z] = spots[i % 3], s = p.team ? 1 : -1; p.x = s * (x - a); p.z = z; });
      } else { px = fit(2.16, tall ? 1.16 : 1.56); x = tall ? clamp(w / 4 / px, 0.6, 1.5) : 1; g.p.forEach((p, i) => { p.x = i ? x : -x; }); }
      const t = g.p.find(p => p.id === 'tempo'); if (t) { const k = this.bodies.tempo.size || 1, a = t.face + 0.22, u = -0.36 * k, v = 0.05 * k; Object.assign(g.ball, { x: t.x + u * Math.cos(a) + v * Math.sin(a), y: 1.06 * k, z: t.z - u * Math.sin(a) + v * Math.cos(a) }); } /* on Tempo's hip */ else Object.assign(g.ball, { x: 0, y: C.ballR, z: 3.7 }); // or on the ground, between them
      return this.duel = { x, bottom, px, at: g.p.map(p => p.x * px * 6.65 / (10 - p.z)) };
    }
    // Where a spot on the court is on the screen.
    spot(x, y, z) { const v = this.tmp.set(x, y, z).project(this.cam); return [(v.x * 0.5 + 0.5) * SH.screen.w, (0.5 - v.y * 0.5) * SH.screen.h, v.z < 1]; }
    podium() { this.mode = 'podium'; this.snap(); } // winner up front, loser behind
    slowmo(to, secs) { this.slowTo = this.ease(to); this.slow = secs * C.show.slow; }
    ease(to) { return Math.max(0.12, 1 - (1 - to) * C.show.slow); }

    on(e) {
      const g = this.game, p = e.who >= 0 ? g.p[e.who] : null, dust = [0.72, 0.66, 0.58]; if (e.type === 'steal' && e.pass) this.burst(g.ball.x, g.ball.y, g.ball.z, 8, [1, 0.95, 0.8]);
      if (e.type === 'land') { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; this.dust.add(p.x, 0.06, p.z, Math.cos(a) * 0.9, 0.25, Math.sin(a) * 0.9, 0.28, 0.6, dust); } }
      if (e.type === 'trick' && e.kind !== 'dome') for (let i = 0; i < 4; i++) this.dust.add(p.x, 0.05, p.z, Math.random() - 0.5, 0.2, Math.random() - 0.5, 0.24, 0.5, dust);
      if (e.type === 'ankles') { this.kick = 5; this.slowmo(e.hard ? 0.4 : 0.6, e.hard ? 0.55 : 0.3); for (let i = 0; i < 10; i++) this.dust.add(g.other(p).x, 0.08, g.other(p).z, (Math.random() - 0.5) * 2, 0.4, (Math.random() - 0.5) * 2, 0.4, 0.9, dust); this.cheer(e.hard ? 'shock' : 'up', 2.2); }
      if (e.type === 'dunkStart') { this.air = this.airSide(p, g.p.filter(q => q !== p), e.who); this.mode = this.human < 0 ? this.mode : 'air'; }
      if (e.type === 'contact') { this.shake = 0.5; this.slowmo(0.3, 0.45); }
      if (e.type === 'block') { this.stop = 0.06 * C.show.impact; this.shake = 0.45; this.kick = 4; this.burst(e.x, e.y, e.z, 14, [1, 0.95, 0.8]); this.cheer('shock', 2); }
      if (e.type === 'pass' && e.lob) this.cheer('shock', 1.4); if (e.type === 'catch' && e.oop) { this.stop = 0.03; this.burst(g.ball.x, g.ball.y, g.ball.z, 10, [1, 0.9, 0.5]); } if (e.type === 'rebound' && e.putback) this.burst(g.ball.x, g.ball.y, g.ball.z, 8, [1, 0.9, 0.5]);
      if (e.type === 'board' && e.toss) { this.burst(e.x, e.y, e.z, 10, [1, 0.9, 0.5]); this.cheer('shock', 1.2); }
      if (e.type === 'steal') { this.kick = 3; this.cheer('up', 1.2); }
      if (e.type === 'score') { g.scorer = this.view.scorer = e.who; this.W.net.kick(e.kind === 'dunk' ? 9 : 5); this.cheer('up', 3); if (e.kind === 'dunk') { this.stop = 0.07 * C.show.impact; this.shake = 0.7 + 0.25 * (e.level || 0) + (e.oop ? 0.3 : 0); this.rimV = 5; this.slowmo(0.45, 0.35); this.burst(0, 3, 0, 20, [1, 0.8, 0.5]); } if (e.gb) this.burst(0, 3, 0, 90, [1, 0.62, 0.12]); }
      if (e.type === 'rim') { this.rimV += e.v * 0.25; this.W.net.kick(1); }
      if (e.type === 'gamebreaker') { this.kick = 4; this.slowmo(0.35, 0.5); this.burst(p.x, 1.1, p.z, 70, [1, 0.62, 0.12]); this.cheer('up', 3); }
      if (e.type === 'fence') this.shake = Math.max(this.shake, 0.08); if (e.type === 'swap') { this.mode = this.human < 0 ? this.mode : 'play'; this.snap(); }
    }
    // Shoot the dunk from whichever side the defender is not blocking.
    airSide(p, others, who) {
      const z = Math.max(4.4, p.z + 0.9), base = p.x >= 0 ? -1 : 1, room = s => { const cx = s * 1.75 + p.x * 0.25, tx = p.x * 0.4, tz = p.z * 0.5, ux = tx - cx, uz = tz - z; let r = 1.3; for (const d of others) for (const t of others.length > 1 ? [0, 0.35, 0.7] : [0]) { const X = d.x + d.vx * t, Z = d.z + d.vz * t, k = clamp(((X - cx) * ux + (Z - z) * uz) / (ux * ux + uz * uz), 0, 1); r = Math.min(r, Math.hypot(X - cx - ux * k, Z - z - uz * k)); } return r + (s === base ? 0.25 : 0); };
      if (others.length > 1) { let best = null, top = -1; for (const s of [base, -base, base * 1.6, -base * 1.6, base * 0.5]) { const r = room(s) - (Math.abs(s) === 1 ? 0 : 0.12); if (r > top) { top = r; best = s; } } return { side: best, z, who }; }
      return { side: room(base) >= room(-base) ? base : -base, z, who };
    }
    cheer(kind, secs) { for (const f of this.fans) f.cheer(kind, secs); }
    burst(x, y, z, n, c) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random() * 2 - 1, s = 1.5 + Math.random() * 4, r = Math.sqrt(1 - u * u); this.sparks.add(x, y, z, Math.cos(a) * r * s, u * s + 1, Math.sin(a) * r * s, 0.07 + Math.random() * 0.09, 0.4 + Math.random() * 0.6, c); } }

    // Speed of game time for this frame, from hit-stops and slow motion.
    pace(dt) { if (this.stop > 0) { this.stop -= dt; return 0; } this.slow = Math.max(0, this.slow - dt); let to = this.slow > 0 ? this.slowTo : 1; const p = this.mode === 'air' && this.game.p[this.air.who]; if (p && p.state === 'dunk' && p.t / p.act.time > 0.3) to = Math.min(to, this.ease(this.air.who === this.human ? 0.5 : 0.62)); this.timeScale += (to - this.timeScale) * damp(to < this.timeScale ? 22 : 7, dt); return this.timeScale; }

    // k: how far we are between the last two rule steps.
    render(dt, k, gdt) {
      if (this.stale) { this.stale = false; this.resize(); }
      const g = this.game, v = this.view, b = g.ball, B = this.before; this.time += dt; k = B ? k : 1;
      g.p.forEach((p, i) => { const o = v.p[i], q = B && B.p[i]; if (!q) Object.assign(o, { x: p.x, y: p.y, z: p.z, face: p.face, spin: p.spin }); else { o.x = lerp(q[0], p.x, k); o.y = lerp(q[1], p.y, k); o.z = lerp(q[2], p.z, k); const over = Math.abs(p.spin - q[4]) > 3; o.face = over ? p.face : q[3] + wrap(p.face - q[3]) * k; o.spin = over ? p.spin : lerp(q[4], p.spin, k); } });
      { // the rules let bodies overlap around a dunk; draw the defender beside the dunker instead of inside
        const i = g.p.findIndex(p => p.state === 'dunk' || p.state === 'hang'), S = this.side = this.side || g.p.map(() => [0, 0]);
        S.forEach((s, j) => { let x = 0, z = 0; if (i >= 0 && j !== i) { const a = v.p[i], b = v.p[j]; let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz), need = 0.88 - d; if (need > 0) { if (d < 0.05) { dx = -this.air.side; dz = 0.4; } const n = Math.hypot(dx, dz); x = dx / n * need; z = dz / n * need; } } const r = damp(16, gdt); s[0] += (x - s[0]) * r; s[1] += (z - s[1]) * r; v.p[j].x += s[0]; v.p[j].z += s[1]; });
      }
      if (this.mode === 'podium') { const w = v.p[g.winner]; Object.assign(w, { x: 0, y: 0, z: 4.6, face: 0.1, spin: 0 });
        if (g.trio) { v.p.filter(p => p !== w && p.team === w.team).forEach((p, i) => Object.assign(p, { x: i ? 1.05 : -1.05, y: 0, z: 4.15, face: i ? -0.1 : 0.25, spin: 0 })); v.p.filter(p => p.team !== w.team).forEach((p, i) => Object.assign(p, { x: 1.9 + i * 0.95, y: 0, z: 2.7 - i * 0.35, face: -0.35, spin: 0 })); }
        else Object.assign(v.p[1 - g.winner], { x: 1.45, y: 0, z: 3.3, face: -0.35, spin: 0 }); }
      const vb = v.ball; if (B) { vb.x = lerp(B.b[0], b.x, k); vb.y = lerp(B.b[1], b.y, k); vb.z = lerp(B.b[2], b.z, k); } else { vb.x = b.x; vb.y = b.y; vb.z = b.z; }
      v.final = this.mode === 'podium'; v.lens = g.phase === 'scored' && g.scorer !== undefined ? this.seat(v) : this.cam.position; // celebrations play to the camera, or to where it is going
      { const i = b.mode === 'held' ? b.owner : 0; this.anim[i].update(v, gdt, this.time); this.anim.forEach((a, j) => { if (j !== i) a.update(v, gdt, this.time); }); } // the owner first: it places the ball
      { const a = this.anim.find(a => a.coin), c = this.coin; c.visible = !!a; if (a) { c.position.copy(a.coin); c.rotation.x = this.time * 27; } }

      // The ball follows the hand while gripped and eases back to its true path on release.
      const own = b.mode === 'held' ? this.anim[b.owner] : null, grip = own && own.gripped, at = this.tmp.copy(grip ? own.held : this.tmp2.set(vb.x, vb.y, vb.z)); const key = grip ? 1 : own ? 0 : 2; if (key !== this.wasGrip) { if (!this.cut && !(this.wasGrip === 2 && !key)) this.off.copy(this.drawn).sub(at); if (this.off.length() > 0.9) this.off.set(0, 0, 0); this.wasGrip = key; }
      this.off.multiplyScalar(Math.exp(-13 * gdt)); const last = this.tmp2.copy(this.drawn); this.drawn.copy(at).add(this.off); const ball = this.W.ball; ball.position.copy(this.drawn); const mv = last.sub(this.drawn).negate(), dist = Math.hypot(mv.x, mv.z); if (!this.cut && dist > 0.0005 && dist < 1) { this.q.setFromAxisAngle(V(mv.z / dist, 0, -mv.x / dist), (b.mode === 'flight' ? -0.55 : 1) * dist / C.ballR * 0.7); ball.quaternion.premultiply(this.q); }
      if (own && g.p[b.owner].gb) for (let i = 0; i < 2; i++) this.sparks.add(ball.position.x, ball.position.y, ball.position.z, (Math.random() - 0.5) * 0.8, Math.random() * 1.2, (Math.random() - 0.5) * 0.8, 0.1, 0.45, [1, 0.55, 0.1]); if (b.shot && b.shot.gb) for (let i = 0; i < 3; i++) this.sparks.add(ball.position.x, ball.position.y, ball.position.z, (Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5, 0.14, 0.6, [1, 0.5, 0.08]);
      g.p.forEach(p => { const u = this.bodies[p.id].glow.value, w = p.gb ? 0.9 + 0.4 * Math.sin(this.time * 9) : 0; u.lerp(this.tmp2.set(w, w * 0.5, w * 0.08), damp(8, dt)); });

      for (const f of this.fans) f.update(dt, ball.position); this.dust.update(gdt || dt * 0.05); this.sparks.update(gdt || dt * 0.05); this.W.net.update(Math.min(0.02, gdt), ball.position);
      const hang = g.p.some(p => p.state === 'hang' && p.t < p.act.hold); this.rimV += ((hang ? 0.085 : 0) - this.rimA) * 260 * dt - this.rimV * 9 * dt; this.rimA = clamp(this.rimA + this.rimV * dt * (hang ? 1 : 0.35), -0.1, 0.16); this.W.rim.rotation.x = this.rimA;
      { const me = v.p[this.human], on = me && this.mode !== 'air' && this.mode !== 'podium' && g.phase !== 'over'; let n = 0; if (on) for (const p of v.p) if (p.team === me.team) { const r = this.rings[n++], big = !g.trio ? 1.05 : p.i === this.human ? 1.25 : 0.92; r.size = this.cut ? big : r.size + (big - r.size) * damp(14, dt); r.position.x = p.x; r.position.z = p.z; r.scale.setScalar(r.size * (1 - Math.min(0.4, p.y * 0.3))); r.material.opacity = 0.95 - p.y * 0.4; } this.rings.forEach((r, i) => { r.visible = i < n; }); }
      if (g.trio) this.aim(g, v, dt); else this.mark.visible = this.dots.visible = false;
      this.arc.visible = g.needClear && g.phase === 'live' && g.ball.owner === this.human; if (this.arc.visible) this.arc.material.opacity = 0.55 + 0.35 * Math.sin(this.time * 8);
      this.camera(dt, v); if (g.trio) { const c = this.cam.position, far = this.mode === 'play' ? 0.8 : 1.3; v.p.forEach((p, i) => { this.bodies[p.id].group.visible = this.mode === 'versus' || this.mode === 'podium' || i === this.human && this.mode === 'play' || Math.hypot(p.x - c.x, p.z - c.z) > far || c.y > p.y + 2.3; }); } // nobody walks through the lens
      const f = this.focus, tx = 22 / this.W.sun.shadow.mapSize.x, c = this.tmp.set(f.x * 0.25, 0, clamp(f.z - 1.5, 0.5, 6.5)), a = Math.round(c.dot(this.sunR) / tx) * tx - c.dot(this.sunR), u = Math.round(c.dot(this.sunU) / tx) * tx - c.dot(this.sunU); c.addScaledVector(this.sunR, a).addScaledVector(this.sunU, u); this.W.sun.target.position.copy(c); this.W.sun.position.copy(c).addScaledVector(this.sunD, 24);
      { let n = 0; const put = (x, y, z, w) => { const k = w * clamp(1 - y * 1.1, 0, 1); if (k > 0.02) this.under.setMatrixAt(n++, this.underM.makeScale(k, 1, k).setPosition(x, 0.008, z)); }; for (const p of v.p) { const B = this.bodies[p.id]; if (!B.group.visible) continue; const l = B.joint('footL', this.tmp), x = l.x, y = l.y, z = l.z, r = B.joint('footR', this.tmp2); this.tread(p, 0, y); this.tread(p, 1, r.y); put(x, y - 0.1, z, 0.52); put(r.x, r.y - 0.1, r.z, 0.52); put((x + r.x) / 2, Math.min(y, r.y) - 0.1, (z + r.z) / 2, 1.25); } this.under.count = n; this.under.instanceMatrix.needsUpdate = true; }
      this.renderer.render(this.scene, this.cam); this.cut = false;
    }

    // Somebody running puts a foot down: say so, for the sound of it. foot: 0 left, 1 right; y: how high its ankle is.
    tread(p, foot, y) { const u = this.treads = this.treads || {}, k = p.i * 2 + foot, up = u[k] || 0, n = Math.hypot(p.vx, p.vz); if (y > 0.17) u[k] = 1; else if (up && y < 0.135) { u[k] = 0; if (this.onStep && n > 2 && p.y < 0.05) this.onStep(p.i, Math.min(1.2, n / 6), p.x); } }

    aim(g, v, dt) {
      const me = this.human >= 0 && g.p[this.human], q = me && g.phase === 'live' && this.mode === 'play' && g.has(me) && me.state === 'move' && g.p[me.aim]; this.mark.visible = this.dots.visible = !!q; if (!q) { this.aimed = null; return; }
      const to = v.p[q.i], m = this.mark.position, k = this.aimed === q || !this.aimed ? 1 : damp(20, dt); if (this.aimed && this.aimed !== q) { m.x += (to.x - m.x) * k; m.z += (to.z - m.z) * k; if (Math.hypot(to.x - m.x, to.z - m.z) < 0.25) this.aimed = q; } else { this.aimed = q; m.x = to.x; m.z = to.z; } this.mark.rotation.z -= dt * 0.7;
      const a = this.drawn, d = Math.hypot(m.x - a.x, m.z - a.z), n = Math.min(24, Math.max(3, Math.round(d / 0.36))), lift = 0.5 + d * 0.06; for (let i = 0; i < 24; i++) { const u = (i + 0.9) / (n + 0.6), s = i < n ? 1 : 0; this.dotM.makeScale(s, s, s).setPosition(lerp(a.x, m.x, u), lerp(Math.max(a.y, 0.9), 1.2, u) + lift * 4 * u * (1 - u) * 0.5, lerp(a.z, m.z, u)); this.dots.setMatrixAt(i, this.dotM); } this.dots.instanceMatrix.needsUpdate = true;
    }

    camera(dt, g) {
      const b = g.ball, own = b.mode === 'held' ? g.p[b.owner] : null, oth = own && g.other(own), cam = this.cam, tall = cam.aspect < 1, t = this.tmp, l = this.tmp2; let fov = 40, rate = 5;
      if (g.trio) t.set(clamp(own ? own.x : b.x, -7, 7), 0, clamp(own ? own.z : b.z, 0, 10.5)); else t.set(own ? lerp(own.x, oth.x, 0.15) : clamp(b.x, -7, 7), 0, own ? lerp(own.z, oth.z, 0.25) : clamp(b.z, 0, 10)); this.focus.lerp(t, this.cut ? 1 : damp(own ? (g.trio ? 4.2 : 6) : g.trio ? 3.4 : 2.6, dt)); const f = this.focus, near = smooth(6, 1, f.z);
      const play = t.set(f.x * 0.93, lerp(2.5, 2.35, near), f.z + (tall ? 7 : 5) / C.show.near), aim = l.set(f.x * 0.72, lerp(1.35, 1.85, near) - Math.max(0, C.show.near - 1) * 3.4, f.z - 3.4); if (g.trio) { const z = tall ? Math.max(f.z + 7.4, 11.4) : Math.max(f.z + 4.7, 8.9); play.set(f.x * 0.6, lerp(3.05, 2.85, near), z); aim.set(f.x * 0.42, lerp(1.2, 1.45, near), z - 9.7); fov = tall ? 50 : this.phone ? 50 : 46; } /* behind the ball, but never so close that teammates outside end up behind the camera */ { const dx = aim.x - play.x, dz = aim.z - play.z, n = Math.hypot(dx, dz); this.fwd.x = dx / n; this.fwd.z = dz / n; }
      // One on one the camera stands a little higher and off to one side, so that whoever has the ball does not hide the other. It only changes sides once they are clearly past each other.
      if (!g.trio && this.mode !== 'menu') { if (own && (oth.x - own.x) * this.beside < -1.1) this.beside = -this.beside; this.lean += (this.beside - this.lean) * (this.cut ? 1 : damp(1.2, dt)); play.x = clamp(play.x + (tall ? 1.25 : 1.5) * this.lean, -7, 7); play.y += tall ? 0.75 : 0.6; }
      // A phone on its side is far wider than any other screen. Seeing that much more to the left and right would stretch whoever is near the edge, so step back and zoom in instead: no wider a view than on a television.
      const wide = clamp(cam.aspect / 1.85, 1, 1.4); if (wide > 1) { play.sub(aim).multiplyScalar(wide).add(aim); fov = Math.atan(Math.tan(fov * Math.PI / 360) / wide) * 360 / Math.PI; }
      if (this.mode === 'versus') { play.set(0, 1.15, 10); aim.set(0, 1.15, 0); fov = Math.atan(SH.screen.h / this.duel.px / 2 / 6.65) * 360 / Math.PI - (tall ? 14 : 0); rate = 60; }
      else if (this.mode === 'menu') { const w = Math.sin(this.time * 0.13); play.set(w * 4.6 + f.x * 0.4, 1.35, f.z + 4.9); aim.set(f.x, 1.35, f.z - 1); fov = 38; rate = 1.6; }
      else if (this.mode === 'air') { const a = this.air, p = g.p[a.who], k = p.state === 'dunk' ? p.t / p.act.time : 1; play.set(a.side * 1.75 + p.x * 0.25, lerp(1.4, 0.95, k), a.z); aim.set(lerp(p.x, 0, 0.4 * k), Math.max(lerp(1.35, 1.9, k), 1.3 + p.y * 0.95), lerp(p.z, 0, 0.6)); fov = 47; rate = 9; if (p.state !== 'dunk' && p.state !== 'hang' && g.phase !== 'scored') this.mode = 'play'; }
      if (this.mode !== 'menu' && g.phase === 'scored' && g.scorer !== undefined && g.phaseT > (this.mode === 'air' ? 1.05 : C.phase.bow + 0.1)) { const p = g.p[g.scorer], at = this.seat(g); play.set(at.x, 1.35, at.z); aim.set(p.x, 1.5, p.z); fov = 38; rate = 5; }
      if (this.mode !== 'menu' && g.phase === 'over') { const p = g.p[g.winner]; play.set(p.x + (this.mode === 'podium' ? 0 : this.pos.x < p.x ? -1.3 : 1.3) + Math.sin(this.time * 0.3) * 0.6, 1.3, p.z + (tall ? 5.2 : g.trio && SH.screen.h > 470 ? 5 : 4)); aim.set(p.x + 0.2, tall ? 0.75 : 1.25, p.z); fov = 36; rate = 2.5; }
      const k = this.cut ? 1 : damp(rate, dt); this.pos.lerp(play, k); this.look.lerp(aim, k);
      // One on one: step back, and sideways on a narrow screen, just far enough to keep the ball and the shoes of whoever matters in the picture.
      const dx = this.look.x - this.pos.x, dz = this.look.z - this.pos.z, n = Math.hypot(dx, dz) || 1, fx = dx / n, fz = dz / n, up = this.fov * Math.PI / 360, off = this.room = this.room || [0, 0, 0, 0]; let back = 0, slide = 0;
      if (!g.trio && this.mode === 'play' && (g.phase === 'live' || g.phase === 'check')) { const edge = this.pos.y / Math.tan(Math.atan2(this.pos.y - this.look.y, n) + up); for (const s of [this.human >= 0 && g.p[this.human], own, b]) if (s) { const x = s.x - this.pos.x, z = s.z - this.pos.z, far = x * fx + z * fz, side = z * fx - x * fz, room = Math.max(0.3, Math.tan(up) * cam.aspect * Math.max(far, edge) - (s === b ? 0.5 : 0.6)); back = Math.max(back, edge + 0.55 - far); slide = clamp(slide, side - room, side + room); } back = Math.min(back, 3.2); }
      [back, slide].forEach((v, i) => { const w = 8.5, y = off[i] - v, u = (off[i + 2] + w * y) * dt, e = Math.exp(-w * dt); off[i] = this.cut ? v : v + (y + u) * e; off[i + 2] = this.cut ? 0 : (off[i + 2] - w * u) * e; }); const ox = fx * off[0] + fz * off[1], oz = fz * off[0] - fx * off[1];
      this.kick *= Math.exp(-5 * dt); this.shake *= Math.exp(-6 * dt); if (tall) fov += 14; this.fov += (fov - this.fov) * k;
      const s = this.shake * 0.11 * C.show.impact, q = this.time * 47; cam.position.set(this.pos.x - ox + Math.sin(q) * s, Math.max(0.3, this.pos.y + Math.sin(q * 1.3 + 1) * s), this.pos.z - oz + Math.sin(q * 0.8 + 2) * s); cam.up.set(this.mode === 'air' ? 0.05 * this.air.side : 0, 1, 0); cam.lookAt(this.tmp.set(this.look.x - ox, this.look.y, this.look.z - oz)); cam.fov = this.fov - this.kick * C.show.impact;
      if (this.mode === 'versus') cam.setViewOffset(SH.screen.w, SH.screen.h, 0, SH.screen.h / 2 + 1.15 * this.duel.px - this.duel.bottom, SH.screen.w, SH.screen.h); /* feet right above the names or the faces */ else if ((this.mode === 'menu' || this.mode === 'podium') && !tall) cam.setViewOffset(SH.screen.w, SH.screen.h, -SH.screen.w * (this.mode !== 'menu' ? 0.17 : SH.screen.h < 470 ? (SH.screen.w < 760 ? 0.3 : 0.26) : clamp(860 / SH.screen.w - 0.46, 0.17, 0.33)), 0, SH.screen.w, SH.screen.h); else { const to = g.trio && this.phone && !tall && this.mode === 'play' && g.phase !== 'over' ? 1 : 0, n = this.nudge = this.cut ? to : (this.nudge || 0) + (to - (this.nudge || 0)) * k; if (n > 0.01) cam.setViewOffset(SH.screen.w, SH.screen.h, SH.screen.w * 0.045 * n, SH.screen.h * 0.03 * n, SH.screen.w, SH.screen.h); /* clear of the thumb buttons */ else if (cam.view) cam.clearViewOffset(); } cam.updateProjectionMatrix();
    }
    // Where the camera watches somebody from who has just scored.
    seat(g) { const p = g.p[g.scorer], d = g.other(p), s = g.trio ? this.clearest(g, p) : d.z > p.z - 0.4 && Math.abs(d.x - p.x) < 2.5 && d.x > p.x ? -1.5 : 1.5; return { x: p.x + s, z: p.z + (this.cam.aspect < 1 ? 5 : 3.9) }; }
    // After a basket with a crowd around: the side with nobody standing in front of the scorer. Chosen once.
    clearest(g, p) {
      if (this.shotOf === g.p[p.i].tally.points + g.time - g.phaseT) return this.shotX; this.shotOf = g.p[p.i].tally.points + g.time - g.phaseT; let best = 1.5, top = -9; for (const s of [1.5, -1.5, 2.8, -2.8, 0.2]) { let r = 1.2; for (const d of g.p) if (d.i !== p.i) { const k = clamp(((d.x - p.x) * s + (d.z - p.z) * 3.9) / (s * s + 15.2), 0, 1); r = Math.min(r, Math.hypot(d.x - p.x - s * k, d.z - p.z - 3.9 * k)); } r -= Math.abs(s) * 0.03; if (r > top) { top = r; best = s; } } return this.shotX = best;
    }
    // Screen position of a player's head, for the shot meter.
    head(i) { const v = this.anim[i].body.joint('head', this.tmp).project(this.cam); return [(v.x * 0.5 + 0.5) * SH.screen.w, (0.5 - v.y * 0.5) * SH.screen.h, v.z < 1]; }
    // Keeps play smooth. When pictures come too slowly they are drawn less sharply, a step at a time, and last of all the crowd loses its shadows.
    // Low power mode holds a phone at 30 a second however little there is to draw, so first try the lowest sharpness for a moment. If that is no faster, put it back.
    // Once things have run well for a while, step back up. Every step up that does not hold makes the next one wait twice as long.
    tune(ms) {
      ms = Math.min(ms, 100); this.ms += (ms - this.ms) * 0.06; this.sure -= ms; const t = this.trial;
      if (t) { if ((t.t += ms) < 250) return; t.sum += ms; t.n++; if (t.t < 950) return; const now = t.sum / t.n, helps = now < t.ms * 0.87; this.trial = null; this.ms = now; if (helps) this.sure = 15000; else this.limit = Math.max(21, now * 1.26); return this.sharpen(t.level + (helps ? 1 : 0)); }
      this.slowFor = this.ms > this.limit ? this.slowFor + ms : 0; this.calmFor = this.ms < this.limit * 0.86 ? this.calmFor + ms : 0;
      if (this.slowFor > 900 && this.level < 5) {
        this.slowFor = 0; if (this.climbed) { this.climbed = false; this.wait *= 2; }
        if (this.sure < 0 && this.level < 4) { this.trial = { t: 0, sum: 0, n: 0, ms: this.ms, level: this.level }; this.sharpen(4); } else { this.sharpen(this.level + (this.ms > 45 ? 2 : 1)); this.ms = 16; }
      } else if (this.calmFor > this.wait && this.level) { this.calmFor = 0; this.climbed = true; this.sure = 15000; this.sharpen(this.level - 1); }
    }
    sharpen(level) {
      this.level = clamp(level, 0, 5); const scale = [1, 0.84, 0.71, 0.59, 0.5, 0.5][this.level], plain = this.level > 4; if (scale !== this.scale) { this.scale = scale; this.stale = true; }
      if (plain && !this.shy) { this.shy = []; for (const f of this.fans) f.body.group.traverse(o => { if (o.castShadow) { o.castShadow = false; this.shy.push(o); } }); } else if (!plain && this.shy) { for (const o of this.shy) o.castShadow = true; this.shy = null; }
    }
  }
  SH.Stage = Stage;
})();
