// The court and everything around it. All of it is drawn in code at load:
// textures are painted on canvases, buildings and props are simple solids.
// This file has the tools and today's block at noon. The other courts are in js/courts.js.
(function () {
  const SH = window.SH, T = THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rand = (a, b) => a + (b - a) * rnd();

  // ------------------------------------------------------------- canvas kit
  // What one court painted, so that it can be let go when the next one comes: phones only have room for so many canvases. share() keeps one for all courts.
  const drawn = new Set(), worn = []; let painting = false; const share = c => { drawn.delete(c); return c; };
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); if (painting) drawn.add(c); c.width = Math.ceil(w); c.height = Math.ceil(h); if (f) f(c.getContext('2d', { willReadFrequently: false }), c.width, c.height); return c; };
  const texture = (c, rx, ry, srgb = true) => { const t = new T.CanvasTexture(c); if (painting) worn.push(t); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); } return t; };
  // Tiling noise, as grey.
  const tile = (n, octaves, contrast) => canvas(n, n, x => {
    const im = x.createImageData(n, n), a = new Float32Array(n * n);
    for (const [p, w] of octaves) { const g = Array.from({ length: p * p }, rnd); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n * p, v = j / n * p, a0 = u | 0, b0 = v | 0; let s = u - a0, t = v - b0; s = s * s * (3 - 2 * s); t = t * t * (3 - 2 * t); const q = (c, d) => g[(d % p) * p + c % p]; a[j * n + i] += w * ((q(a0, b0) * (1 - s) + q(a0 + 1, b0) * s) * (1 - t) + (q(a0, b0 + 1) * (1 - s) + q(a0 + 1, b0 + 1) * s) * t); } }
    for (let i = 0; i < n * n; i++) { const v = Math.max(0, Math.min(255, ((a[i] - 0.5) * contrast + 0.5) * 255)); im.data.set([v, v, v, 255], i * 4); } x.putImageData(im, 0, 0);
  });
  let cloudT, grit, wearT, patchT;
  const kit = () => { if (cloudT) return; cloudT = tile(512, [[4, 0.5], [9, 0.27], [20, 0.15], [45, 0.08]], 2.6); grit = tile(512, [[256, 0.6], [128, 0.4]], 1.9); wearT = tile(512, [[6, 0.3], [14, 0.25], [40, 0.2], [110, 0.25]], 5.2); patchT = tile(512, [[4, 0.34], [9, 0.28], [23, 0.2], [70, 0.18]], 2.5); };
  const over = (x, c, w, h, s, mode, alpha) => { x.save(); x.globalCompositeOperation = mode; x.globalAlpha = alpha; x.scale(s, s); x.fillStyle = x.createPattern(c, 'repeat'); x.fillRect(0, 0, w / s, h / s); x.restore(); };
  const wearAway = (layer, c, s, amount = 1) => { const w = layer.width, h = layer.height, x = layer.getContext('2d'), m = canvas(w, h, y => { y.scale(s, s); y.fillStyle = y.createPattern(c, 'repeat'); y.fillRect(0, 0, w / s, h / s); }), a = x.getImageData(0, 0, w, h), b = m.getContext('2d').getImageData(0, 0, w, h).data; for (let i = 3; i < a.data.length; i += 4) a.data[i] *= 1 - amount * (1 - b[i - 3] / 255); x.putImageData(a, 0, 0); };
  const tag = (x, t, X, Y, s, c, r = 0) => { x.save(); x.translate(X, Y); x.rotate(r); x.font = `${s}px "Sedgwick Ave Display"`; x.fillStyle = c; x.fillText(t, 0, 0); x.restore(); };

  // A bubble-letter graffiti piece.
  function piece(x, word, cx, cy, size, P, fit = 0) {
    const font = '"Bowlby One"', ch = [...word]; x.save(); if (fit) { x.font = `100px ${font}`; size = fit / (x.measureText(word).width * 0.86) * 100; }
    x.translate(cx, cy); x.lineJoin = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${size}px ${font}`;
    const ws = ch.map(c => x.measureText(c).width * 0.86), tot = ws.reduce((a, b) => a + b); let u = -tot / 2;
    const L = ch.map((c, i) => { const o = { c, x: u + ws[i] / 2, y: Math.sin(i * 1.9 + 0.6) * size * 0.07, r: Math.sin(i * 2.7 + 1) * 0.13, sx: 1 + 0.12 * Math.sin(i * 1.3), sy: 1.12 + 0.14 * Math.cos(i * 2.2) }; u += ws[i]; return o; });
    const each = f => L.forEach(l => { x.save(); x.translate(l.x, l.y); x.rotate(l.r); x.scale(l.sx, l.sy); f(l); x.restore(); }), outline = (c, w) => each(l => { x.strokeStyle = c; x.lineWidth = size * w; x.strokeText(l.c, 0, 0); });
    if (P.cloud) { x.fillStyle = P.cloud; for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283; x.beginPath(); x.arc(Math.cos(a) * tot * 0.54, Math.sin(a) * size * 0.56, size * rand(0.2, 0.34), 0, 7); x.fill(); } x.fillRect(-tot * 0.52, -size * 0.5, tot * 1.04, size); x.fillStyle = P.cloud2; for (let i = 0; i < 22; i++) { x.beginPath(); x.arc(rand(-tot * 0.55, tot * 0.55), rand(-size * 0.62, size * 0.62), size * rand(0.03, 0.1), 0, 7); x.fill(); } }
    for (let d = size * 0.17; d > 0; d -= 2) { x.save(); x.translate(-d * 0.8, d); outline(P.deep, 0.15); x.restore(); }
    outline(P.halo, 0.2); outline(P.ink, 0.115);
    each(l => { const g = x.createLinearGradient(0, -size * 0.42, 0, size * 0.42); P.fill.forEach((c, i) => g.addColorStop(i / (P.fill.length - 1), c)); x.fillStyle = x.strokeStyle = g; x.lineWidth = size * 0.03; x.strokeText(l.c, 0, 0); x.fillText(l.c, 0, 0); });
    const shine = canvas(tot * 1.3, size * 1.8, y => { y.translate(tot * 0.65, size * 0.9); y.textAlign = 'center'; y.textBaseline = 'middle'; y.font = x.font; L.forEach(l => { y.save(); y.translate(l.x, l.y); y.rotate(l.r); y.scale(l.sx, l.sy); y.fillStyle = '#fff'; y.fillText(l.c, 0, 0); y.globalCompositeOperation = 'destination-out'; y.fillText(l.c, size * 0.022, size * 0.032); y.restore(); }); });
    x.globalAlpha = 0.85; x.drawImage(shine, -tot * 0.65, -size * 0.9); x.globalAlpha = 1; x.strokeStyle = P.deep; x.lineCap = 'round';
    for (let i = 0; i < 16; i++) { const X = rand(-tot * 0.5, tot * 0.45), Y = size * rand(0.42, 0.6); x.lineWidth = rand(0.02, 0.045) * size; x.beginPath(); x.moveTo(X, Y); x.lineTo(X, Y + size * rand(0.1, 0.42)); x.stroke(); }
    x.fillStyle = '#fff'; for (const [a, b, s] of [[-0.47, -0.55, 0.12], [0.43, -0.5, 0.15], [0.5, 0.35, 0.09]]) { x.save(); x.translate(a * tot, b * size); x.scale(s * size, s * size); x.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 0.22 : 1, t = i * Math.PI / 4; x.lineTo(Math.cos(t) * r, Math.sin(t) * r); } x.fill(); x.restore(); }
    x.restore();
  }
  SH.paint = { canvas, piece, tag, rnd, rand };

  // ------------------------------------------------------------- solids
  const cache = new Map(), std = (color, rough = 0.9, metal = 0) => { const k = [color, rough, metal].join(); if (!cache.has(k)) cache.set(k, new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal })); return cache.get(k); };
  const add = (G, geo, mat, x = 0, y = 0, z = 0, o = {}) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz; m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false; G.add(m); return m; };
  const slab = (G, w, h, d, mat, x, y, z, o) => add(G, new T.BoxGeometry(w, h, d), mat, x, y, z, o);
  const tube = (G, a, b, r, mat, r2 = r) => { const d = b.clone().sub(a), m = add(G, new T.CylinderGeometry(r2, r, d.length(), 12), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m; };
  // Collapse everything that never moves into one mesh per material.
  function merge(root) {
    root.updateMatrixWorld(true); const bins = new Map(), keep = [];
    root.traverse(o => { if (!o.isMesh) return; if (o.isInstancedMesh || o.userData.keep) { keep.push(o); return; } const k = o.material.uuid + o.castShadow + o.receiveShadow; if (!bins.has(k)) bins.set(k, []); bins.get(k).push(o); });
    const G = new T.Group();
    for (const list of bins.values()) {
      let nv = 0, ni = 0; for (const m of list) { nv += m.geometry.attributes.position.count; ni += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni), v = V(), n3 = new T.Matrix3(); let a = 0, b = 0;
      for (const m of list) { const g = m.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; n3.getNormalMatrix(m.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(P, (a + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize().toArray(N, (a + i) * 3); if (u) { U[(a + i) * 2] = u.getX(i); U[(a + i) * 2 + 1] = u.getY(i); } } const c = g.index ? g.index.count : p.count; for (let i = 0; i < c; i++) I[b + i] = a + (g.index ? g.index.getX(i) : i); a += p.count; b += c; g.dispose(); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(new T.BufferAttribute(I, 1)); const m = new T.Mesh(g, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; G.add(m);
    }
    for (const o of keep) { o.matrixWorld.decompose(o.position, o.quaternion, o.scale); G.add(o); }
    return G;
  }

  // ------------------------------------------------------------- blacktop
  // Paint goes where shoes go: under the hoop, along the arc, at the line. Everywhere else it holds.
  function scuff(layer, busy, f, wear = 0.88) {
    const w = layer.width, h = layer.height, x = layer.getContext('2d'), read = (t, s) => canvas(w, h, y => { y.scale(s, s); y.fillStyle = y.createPattern(t, 'repeat'); y.fillRect(0, 0, w / s, h / s); }).getContext('2d').getImageData(0, 0, w, h).data, a = read(patchT, 3.1 * f), g = read(grit, 1), q = 256, b = canvas(q, q, y => { y.fillStyle = '#000'; y.fillRect(0, 0, q, q); y.globalCompositeOperation = 'lighter'; busy(y, q); }).getContext('2d').getImageData(0, 0, q, q).data, im = x.getImageData(0, 0, w, h), d = im.data;
    for (let j = 0; j < h; j++) { const v = (j * q / h | 0) * q; for (let i = 0; i < w; i++) { const o = (j * w + i) * 4, n = a[o] / 255 + b[(v + (i * q / w | 0)) * 4] / 255 * 0.34 + (g[o] / 255 - 0.5) * 0.22, u = Math.max(0, Math.min(1, (n - 0.77) / 0.2)); d[o + 3] *= (1 - wear * u) * (0.93 + 0.07 * g[o] / 255); } } x.putImageData(im, 0, 0);
  }
  function ground(P, N) {
    const W = 20, k = N / W, X = v => (v + W / 2) * k, Z = v => (v + 5) * k, f = N / 3072;
    const c = canvas(N, N, x => {
      x.fillStyle = P.asphalt; x.fillRect(0, 0, N, N); over(x, cloudT, N, N, 3 * f, 'soft-light', 0.5); over(x, grit, N, N, 1, 'overlay', 0.2);
      for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '20,18,18' : '120,112,102'},${rand(0.08, 0.2)})`; x.beginPath(); x.ellipse(rand(0, N), rand(0, N), rand(30, 150) * f, rand(20, 90) * f, rand(0, 3), 0, 7); x.fill(); }
      const paint = canvas(N, N, y => {
        if (P.strip) { /* along the end line */ y.fillStyle = P.strip; y.fillRect(X(-7.6), Z(-2.35), 15.2 * k, 0.8 * k); }
        y.save(); y.beginPath(); y.rect(X(-7.6), Z(-1.6), 15.2 * k, 18 * k); y.clip(); y.fillStyle = P.out; y.fillRect(0, 0, N, N); const disc = (a, b, r) => { y.beginPath(); y.arc(X(a), Z(b), r * k, 0, 7); };
        y.fillStyle = P.in; disc(0, 0, 6.5); y.fill(); /* trap: a key that gets wider towards the hoop, by how much, with a half circle of its own colour */ const trap = () => { y.beginPath(); y.moveTo(X(-P.trap), Z(-1.55)); y.lineTo(X(P.trap), Z(-1.55)); y.lineTo(X(2.1), Z(4.3)); y.lineTo(X(-2.1), Z(4.3)); y.closePath(); }; if (P.trap) { y.fillStyle = P.round; disc(0, 4.3, 1.8); y.fill(); y.fillStyle = P.key; trap(); y.fill(); } else { y.fillStyle = P.key; y.fillRect(X(-2.45), Z(-1.6), 4.9 * k, 5.9 * k); disc(0, 4.3, 1.8); y.fill(); }
        y.strokeStyle = P.line; y.lineWidth = 0.075 * k; if (P.trap) { trap(); y.stroke(); } else y.strokeRect(X(-2.45), Z(-1.55), 4.9 * k, 5.85 * k); for (const q of [[0, 4.3, 1.8], [0, 0, 6.5], [0, 0, 1.25]]) { if (P.trap && q[2] < 6) { y.beginPath(); y.arc(X(0), Z(q[1]), q[2] * k, 0, Math.PI); } else disc(...q); y.stroke(); } y.strokeRect(X(-7.5), Z(-1.55), 15 * k, 16 * k);
        y.globalAlpha = 0.92; y.translate(X(0), Z(9.6)); y.scale(1, 0.92); piece(y, 'HOOPS', 0, 0, 0, P.word, 5.6 * k); y.restore();
      });
      { const y = paint.getContext('2d'); y.globalCompositeOperation = 'source-atop'; y.save(); y.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 90; i++) { const X0 = rand(0, N), Y0 = rand(0, N), L = rand(60, 260) * f, r = rand(0, 3.1); y.strokeStyle = `rgba(${rnd() < 0.5 ? '255,244,224' : '30,22,18'},${rand(0.03, 0.08)})`; y.lineWidth = rand(8, 40) * f; y.beginPath(); y.moveTo(X0, Y0); y.lineTo(X0 + Math.cos(r) * L, Y0 + Math.sin(r) * L); y.stroke(); } y.restore(); }
      scuff(paint, (y, q) => { const spot = (a, b, r, k) => { const X1 = (a + W / 2) / W * q, Y1 = (b + 5) / W * q, R1 = r / W * q, g = y.createRadialGradient(X1, Y1, 0, X1, Y1, R1); g.addColorStop(0, `rgba(255,255,255,${k})`); g.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = g; y.fillRect(0, 0, q, q); }; spot(0, 0.9, 2.6, 0.95); spot(0, 4.3, 1.7, 0.6); spot(0, 6.9, 2.4, 0.7); spot(-5, 4.2, 1.8, 0.5); spot(5, 4.2, 1.8, 0.5); spot(0, 9.6, 2.6, 0.35); }, f, P.clean); x.drawImage(paint, 0, 0);
      // A few long cracks that branch, with the paint chipped off along them.
      x.lineCap = x.lineJoin = 'round'; const crack = (a, b, d, len, wide) => { const pts = [[a, b]]; for (let q = 0; q < len; q++) { d += rand(-0.55, 0.55); a += Math.cos(d) * 20 * f; b += Math.sin(d) * 20 * f; pts.push([a, b]); if (wide > 1.6 && rnd() < 0.05) crack(a, b, d + rand(0.6, 1.2) * (rnd() < 0.5 ? -1 : 1), len * 0.4 | 0, wide * 0.6); } for (const [c, w] of [['rgba(141,133,122,0.55)', 3.4], ['rgba(20,16,14,0.9)', 1.25]]) { x.strokeStyle = c; for (let q = 1; q < pts.length; q++) { x.lineWidth = Math.max(0.8, wide * f * w * (1 - q / pts.length * 0.7) * (w > 1 ? rand(0.3, 1.2) : 1)); x.beginPath(); x.moveTo(...pts[q - 1]); x.lineTo(...pts[q]); x.stroke(); } } };
      for (const [a, b, d, n] of [[-7.4, 7.2, 0.3, 44], [7.3, 3.1, 2.7, 40], [-3.2, -1.4, 1.2, 26], [3.4, 12.6, -2.2, 34], [-6.6, 12.9, -0.4, 26], [6.9, 9.4, 3.4, 22]]) crack(X(a), Z(b), d, n, 3.4);
      over(x, cloudT, N, N, 1.7 * f, 'multiply', 0.13); over(x, grit, N, N, 1, 'overlay', 0.13); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(25,22,22,${rand(0.2, 0.45)})`; x.beginPath(); x.arc(rand(0, N), rand(0, N), rand(2, 4.5) * f, 0, 7); x.fill(); }
    });
    if (P.pool) { const x = c.getContext('2d'), g = x.createRadialGradient(X(0), Z(4.5), 4 * k, X(0), Z(4.5), 12 * k); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#c4c4d0'); g.addColorStop(1, '#4a4c66'); x.globalCompositeOperation = 'multiply'; x.fillStyle = g; x.fillRect(0, 0, N, N); } // the floodlights reach this far
    const G = new T.Group(); add(G, new T.PlaneGeometry(W, W), new T.MeshStandardMaterial({ map: texture(c), roughness: 0.86, bumpMap: texture(grit, 30, 30, false), bumpScale: 0.6, envMapIntensity: 0.7 }), 0, 0, W / 2 - 5, { rx: -Math.PI / 2, cast: false });
    { const [w, d, z] = P.around || [120, 80, -10]; add(G, new T.PlaneGeometry(w, d), std(P.side, 0.95), 0, -0.015, z, { rx: -Math.PI / 2, cast: false }); } return G;
  }

  const bricks = (w, h, base, mortar, bw, bh) => canvas(w, h, x => { x.fillStyle = mortar; x.fillRect(0, 0, w, h); const c = new T.Color(base); for (let r = 0; r * bh < h; r++) for (let q = -1; q * bw < w; q++) { const k = c.clone().offsetHSL(rand(-0.012, 0.012), rand(-0.08, 0.06), rand(-0.05, 0.045) + (rnd() < 0.06 ? -0.09 : 0)); x.fillStyle = '#' + k.getHexString(); x.fillRect(q * bw + (r % 2) * bw / 2 + 1, r * bh + 1, bw - 2, bh - 2); } over(x, cloudT, w, h, 2.4, 'soft-light', 0.7); over(x, grit, w, h, 1, 'overlay', 0.3); });
  const courses = (w, h, bw, bh) => canvas(w, h, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.strokeStyle = '#000'; x.lineWidth = 2; for (let r = 0; r * bh < h; r++) { x.beginPath(); x.moveTo(0, r * bh); x.lineTo(w, r * bh); x.stroke(); for (let q = 0; q * bw < w + bw; q++) { const X = q * bw + (r % 2) * bw / 2; x.beginPath(); x.moveTo(X, r * bh); x.lineTo(X, r * bh + bh); x.stroke(); } } });

  function mural(o) {
    const px = 110, w = o.w * px, h = o.h * px, b = bricks(w, h, o.brick, o.mortar, 26, 10), x = b.getContext('2d'), p = canvas(w, h, y => o.paint(y, w, h, px)); wearAway(p, wearT, 3.2, 0.42); x.drawImage(p, 0, 0);
    x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.2; x.drawImage(courses(w, h, 26, 10), 0, 0); x.restore(); const g = x.createLinearGradient(0, h * 0.7, 0, h); g.addColorStop(0, '#0000'); g.addColorStop(1, '#2a1a1260'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const G = new T.Group(); add(G, new T.PlaneGeometry(o.w, o.h), new T.MeshStandardMaterial({ map: texture(b), bumpMap: texture(courses(w >> 1, h >> 1, 13, 5), 0, 0, false), bumpScale: 1.2, roughness: 0.92, color: o.calm || '#fff' }), 0, o.h / 2, 0); slab(G, o.w + 0.3, 0.28, 0.7, std(o.cap), 0, o.h + 0.12, -0.2); slab(G, o.w, o.h, 0.5, std(o.brick), 0, o.h / 2, -0.27); return G;
  }

  function tenement(o) {
    const px = 60, w = o.w * px, h = o.h * px, b = bricks(w, h, o.brick, o.mortar, 18, 7), x = b.getContext('2d'), cw = o.cw * px, fh = 3.1 * px, cols = Math.floor(w / cw), mx = (w - cols * cw) / 2;
    const night = o.lit && canvas(w, h, q => { q.fillStyle = '#000'; q.fillRect(0, 0, w, h); }), L = night && night.getContext('2d'); // lit: how many of the windows have a light on
    for (let r = 0; r * fh < h - fh * 0.6; r++) for (let c = 0; c < cols; c++) {
      const X = mx + c * cw + cw * 0.24, Y = h - (r + 1) * fh + fh * 0.12, W = cw * 0.52, H = fh * 0.6; x.fillStyle = o.stone; x.fillRect(X - 8, Y - 17, W + 16, 17); x.fillRect(X - 8, Y + H, W + 16, 10); x.fillStyle = '#0007'; x.fillRect(X - 8, Y + H + 10, W + 16, 6);
      const g = x.createLinearGradient(X, Y, X + W * 0.6, Y + H), l = rnd(); g.addColorStop(0, l < 0.3 ? o.sky1 : '#2a3138'); g.addColorStop(0.5, '#1b2026'); g.addColorStop(1, l < 0.55 ? o.sky1 : '#12161a'); x.fillStyle = g; x.fillRect(X, Y, W, H);
      if (rnd() < 0.45) { x.fillStyle = ['#d8ccb0', '#b9a88a', '#8c9aa6'][rnd() * 3 | 0]; x.fillRect(X, Y, W, H * rand(0.2, 0.6)); } x.fillStyle = '#0009'; x.fillRect(X, Y, W, 6); x.strokeStyle = o.frame; x.lineWidth = 5; x.strokeRect(X, Y, W, H); x.beginPath(); x.moveTo(X, Y + H * 0.5); x.lineTo(X + W, Y + H * 0.5); x.stroke();
      if (L && rnd() < o.lit) { const q = L.createLinearGradient(0, Y, 0, Y + H); q.addColorStop(0, ['#ffd58a', '#ffb763', '#fff0c8', '#a9d4ff', '#ff9a5c'][rnd() * 5 | 0]); q.addColorStop(1, '#5a3a1c'); L.fillStyle = q; L.fillRect(X + 3, Y + 3, W - 6, H - 6); L.fillStyle = '#000'; L.fillRect(X, Y + H * 0.5 - 2, W, 5); if (rnd() < 0.4) { L.fillStyle = '#0009'; L.fillRect(X, Y, W, H * rand(0.2, 0.55)); } }
      if (rnd() < 0.18) { x.fillStyle = '#9a9c98'; x.fillRect(X + 7, Y + H * 0.62, W - 14, H * 0.38); x.fillStyle = '#5d605e'; for (let i = 0; i < 6; i++) x.fillRect(X + 10, Y + H * 0.66 + i * 7, W - 20, 3); }
    }
    over(x, cloudT, w, h, 3, 'soft-light', 0.5); const G = new T.Group(), d = o.d || 8, zf = d / 2; slab(G, o.w, o.h, d - 0.04, std(o.brick), 0, o.h / 2, 0); add(G, new T.PlaneGeometry(o.w, o.h), new T.MeshStandardMaterial(Object.assign({ map: texture(b), roughness: 0.9 }, night && { emissive: '#ffffff', emissiveMap: texture(night), emissiveIntensity: 1.5 })), 0, o.h / 2, zf, { cast: false });
    for (const [y, h2, e] of [[o.h, 0.5, 0.55], [o.h - 0.6, 0.18, 0.25]]) slab(G, o.w + e, h2, e * 2, std(o.cornice), 0, y, zf - 0.1);
    const I = std('#2b2422'); for (const e of o.escape || []) for (let f = 1; f * 3.1 < o.h - 1; f++) { const y = f * 3.1 + 0.25; slab(G, 3.4, 0.07, 1, I, e, y, zf + 0.5); for (const q of [0.45, 0.9]) slab(G, 3.4, 0.035, 0.035, I, e, y + q, zf + 1); for (let i = 0; i <= 17; i++) slab(G, 0.024, 0.9, 0.024, I, e - 1.7 + i * 0.2, y + 0.45, zf + 1); const s = f % 2 ? 1 : -1; slab(G, 0.05, 3.9, 0.3, I, e + 0.2 * s, y - 1.55, zf + 0.55, { rz: 0.72 * s }); slab(G, 0.05, 3.9, 0.03, I, e + 0.5 * s, y - 1.35, zf + 0.8, { rz: 0.72 * s }); }
    return G;
  }

  let linkMap;
  function fence(x0, x1, h, col) {
    linkMap = linkMap || share(canvas(128, 128, x => { x.lineWidth = 11; x.strokeStyle = '#cfd2d2'; x.beginPath(); x.moveTo(-8, -8); x.lineTo(136, 136); x.moveTo(136, -8); x.lineTo(-8, 136); x.stroke(); x.lineWidth = 3; x.strokeStyle = '#7c8080'; x.beginPath(); x.moveTo(-4, -12); x.lineTo(140, 132); x.moveTo(140, -4); x.lineTo(-4, 140); x.stroke(); }));
    const G = new T.Group(), M = std(col, 0.42, 0.75), w = x1 - x0; add(G, new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: texture(linkMap, w / 0.13, h / 0.13), alphaTest: 0.36, side: T.DoubleSide, metalness: 0.5, roughness: 0.5, color: col, alphaToCoverage: true }), (x0 + x1) / 2, h / 2, 0);
    for (let x = x0; x <= x1 + 0.1; x += 3) add(G, new T.CylinderGeometry(0.045, 0.045, h + 0.1, 10), M, x, h / 2, 0); for (const y of [0.06, h * 0.5, h]) add(G, new T.CylinderGeometry(0.028, 0.028, w, 8), M, (x0 + x1) / 2, y, 0, { rz: Math.PI / 2 }); return G;
  }

  let leafMap;
  function tree(h, leaf, dens) {
    leafMap = leafMap || texture(share(canvas(128, 128, x => { for (let i = 0; i < 9; i++) { x.save(); x.translate(rand(30, 98), rand(30, 98)); x.rotate(rand(0, 6.3)); x.fillStyle = ['#fff', '#dfe8c8', '#c2d0a4'][i % 3]; x.beginPath(); x.ellipse(0, 0, 24, 10, 0, 0, 7); x.fill(); x.restore(); } })));
    const G = new T.Group(), bark = std('#5a4a3c', 1), ends = [];
    const grow = (p, d, l, r, n) => { const e = p.clone().addScaledVector(d, l); tube(G, p, e, r, bark, r * 0.68); if (n < 2) ends.push(e); if (n) for (let i = 0; i < 3; i++) grow(e, d.clone().add(V(rand(-0.75, 0.75), rand(-0.15, 0.45), rand(-0.75, 0.75))).normalize(), l * 0.72, r * 0.62, n - 1); }; grow(V(), V(0.04, 1, 0).normalize(), h * 0.36, 0.17, 3);
    const N = ends.length * dens, lm = new T.InstancedMesh(new T.PlaneGeometry(0.42, 0.42), new T.MeshStandardMaterial({ map: leafMap, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.75, color: leaf }), N), q = new T.Object3D(), col = new T.Color();
    for (let i = 0; i < N; i++) { q.position.copy(ends[i % ends.length]).add(V(rand(-1, 1), rand(-0.7, 0.8), rand(-1, 1)).multiplyScalar(0.95)); q.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6)); q.scale.setScalar(rand(0.7, 1.35)); q.updateMatrix(); lm.setMatrixAt(i, q.matrix); lm.setColorAt(i, col.setHSL(rand(0.19, 0.27), rand(0.4, 0.62), rand(0.42, 0.75))); }
    lm.castShadow = lm.receiveShadow = true; G.add(lm); return G;
  }

  // ------------------------------------------------------------- hoop
  function hoop(P) {
    const G = new T.Group(), pole = std(P.pole, 0.5, 0.5), rimM = std(P.rim, 0.42, 0.45); if (P.frame) { /* a stand of steel bars instead of a pole */ const B = (a, b, r = 0.035) => tube(G, V(...a), V(...b), r, pole); for (const s of [-1, 1]) { B([0.62 * s, 0, -1.55], [0.55 * s, 3.1, -1.35], 0.05); B([0.62 * s, 0, -2.5], [0.55 * s, 3.1, -1.95], 0.05); for (const [y, z0, z1] of [[0.12, -1.55, -2.48], [1.25, -1.47, -2.28], [2.2, -1.41, -2.1], [3.1, -1.35, -1.95]]) B([0.6 * s, y, z0], [0.6 * s, y, z1]); B([0.6 * s, 0.12, -2.48], [0.58 * s, 1.25, -1.47]); B([0.58 * s, 1.25, -2.28], [0.56 * s, 2.2, -1.41]); B([0.55 * s, 3.1, -1.95], [0.5 * s, 3.1, -0.46]); B([0.55 * s, 2.2, -1.41], [0.5 * s, 3.05, -0.46]); B([0.55 * s, 3.1, -1.35], [0.5 * s, 3.85, -0.46]); } for (const y of [0.12, 1.25, 2.2, 3.1]) for (const z of [-1.55 + y * 0.065, -2.5 + y * 0.178]) B([-0.6, y, z], [0.6, y, z]); for (const [a, b] of [[0.12, 1.25], [1.25, 2.2]]) { B([-0.6, a, -2.5 + a * 0.178], [0.6, b, -2.5 + b * 0.178]); B([0.6, a, -2.5 + a * 0.178], [-0.6, b, -2.5 + b * 0.178]); } } else { tube(G, V(0, 0, -1.9), V(0, 2.7, -1.9), 0.1, pole); add(G, new T.TubeGeometry(new T.CatmullRomCurve3([V(0, 2.6, -1.9), V(0, 3.1, -1.85), V(0, 3.42, -1.5), V(0, 3.5, -1.0), V(0, 3.5, -0.45)]), 24, 0.1, 12), pole); tube(G, V(0, 2.7, -1.88), V(0, 3.12, -0.46), 0.045, pole); }
    const bw = 1.84, bh = 1.16, sh = new T.Shape(); sh.moveTo(-bw / 2, -bh / 2); sh.lineTo(bw / 2, -bh / 2); if (P.frame) { sh.lineTo(bw / 2, bh * 0.52); sh.lineTo(-bw / 2, bh * 0.52); } else { sh.lineTo(bw / 2, bh * 0.12); sh.absarc(0, -bh * 0.42, bw * 0.625, 0.62, Math.PI - 0.62, false); } sh.lineTo(-bw / 2, -bh / 2);
    const face = canvas(1024, 768, (x, w, h) => { x.fillStyle = P.board; x.fillRect(0, 0, w, h); over(x, cloudT, w, h, 1.6, 'soft-light', 0.6); x.strokeStyle = P.mark; x.lineWidth = 20; x.strokeRect(w / 2 - 170, h / 2 + 10, 340, 262); x.globalAlpha = 0.8; for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(110,60,30,${rand(0.05, 0.35)})`; x.fillRect(rand(0, w), rand(0, h), rand(2, 5), rand(8, 70)); } x.globalAlpha = 1; if (P.frame) { x.lineWidth = 34; x.strokeRect(512 - 0.92 * 512, 768 * (0.56 - 0.603 / 1.5), 1.84 * 512, 768 * 1.183 / 1.5); } if (P.says) tag(x, P.says[0], 90, h - 120, 120, '#1b1b22', -0.12); if (P.says) tag(x, P.says[1], 585, 262, 112, P.mark, 0.08); });
    const t = texture(face); t.repeat.set(1 / 2.0, 1 / 1.5); t.offset.set(0.5, 0.44); const board = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 30 }), [new T.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.15 }), std(P.mark, 0.6, 0.4)]); board.position.set(0, 3.42, -0.44); board.castShadow = board.receiveShadow = true;
    const rim = new T.Group(); add(rim, new T.TorusGeometry(0.232, 0.0125, 10, 48), rimM, 0, 0, 0.4, { rx: Math.PI / 2 }); add(rim, new T.TorusGeometry(0.236, 0.008, 8, 48), rimM, 0, -0.03, 0.4, { rx: Math.PI / 2 }); for (const s of [-1, 1]) tube(rim, V(0.13 * s, -0.08, 0), V(0.12 * s, -0.01, 0.21), 0.012, rimM); slab(rim, 0.34, 0.16, 0.03, rimM, 0, -0.03, 0.01);
    const R = merge(rim), out = merge(G); R.position.set(0, 3.05, -0.4); out.add(board, R); return { group: out, rim: R };
  }

  // Chain net: a ring of hanging points that the ball pushes around.
  class Net {
    constructor(scene) {
      const K = this.K = 7, N = this.N = 12; this.p = []; this.links = []; this.o = new T.Object3D(); this.q = V(); this.d = V(); this.x = V(1, 0, 0); this.still = 0;
      for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { const r = [0.228, 0.205, 0.178, 0.155, 0.14, 0.136, 0.15][k], a = (i + (k % 2) * 0.5) / N * Math.PI * 2, home = V(Math.cos(a) * r, 3.03 - k / (K - 1) * 0.5, Math.sin(a) * r); this.p.push({ home, p: home.clone(), o: home.clone() }); }
      for (let k = 0; k < K - 1; k++) for (let i = 0; i < N; i++) for (const j of k % 2 ? [0, 1] : [0, -1]) { const a = k * N + i, b = (k + 1) * N + (i + j + N) % N, L = this.p[a].home.distanceTo(this.p[b].home); this.links.push([a, b, L, Math.max(3, Math.round(L / 0.0168))]); }
      const n = this.links.reduce((t, l) => t + l[3], 0); this.mesh = new T.InstancedMesh(new T.TorusGeometry(0.0105, 0.0032, ...(SH.lite ? [3, 6] : [5, 8])), std('#d9d8d2', 0.28, 0.95), n); this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh); this.lay();
    }
    lay() { let n = 0; const { o, q, d } = this; for (const [a, b, , c] of this.links) { const A = this.p[a].p, B = this.p[b].p; d.copy(B).sub(A).normalize(); for (let s = 0; s < c; s++) { o.position.copy(q.copy(A).lerp(B, (s + 0.5) / c)); o.quaternion.setFromUnitVectors(this.x, d); o.rotateX(s % 2 * 1.57); o.scale.set(1.15, 0.8, 1); o.updateMatrix(); this.mesh.setMatrixAt(n++, o.matrix); } } this.mesh.instanceMatrix.needsUpdate = true; }
    kick(v) { this.still = 0; this.p.forEach((q, i) => { const k = Math.floor(i / this.N) / this.K; q.o.y -= v * k * 0.02; q.o.x -= q.home.x * v * k * 0.05; q.o.z -= q.home.z * v * k * 0.05; }); }
    update(dt, ball) {
      const near = Math.hypot(ball.x, ball.z) < 0.5 && ball.y > 2.3 && ball.y < 3.4; if (near) this.still = 0; if ((this.still += dt) > 2.5) return;
      for (let i = this.N; i < this.p.length; i++) { const q = this.p[i], v = this.d.copy(q.p).sub(q.o).multiplyScalar(0.965); q.o.copy(q.p); q.p.add(v); q.p.y -= 9.8 * dt * dt * 0.6; q.p.lerp(q.home, 0.02); if (near) { const e = this.q.copy(q.p).sub(ball), l = e.length(), r = SH.config.ballR + 0.012; if (l < r) q.p.addScaledVector(e, (r - l) / (l || 1)); } }
      for (let s = 0; s < 3; s++) for (const [a, b, L] of this.links) { const A = this.p[a].p, B = this.p[b].p, e = this.d.copy(B).sub(A), l = e.length() || 1e-6, k = (l - L) / l; if (l < L * 0.55 || l > L) { if (a < this.N) B.addScaledVector(e, -k); else { A.addScaledVector(e, k * 0.5); B.addScaledVector(e, -k * 0.5); } } }
      this.lay();
    }
  }

  const skin = (rubber, seam, glow = 0) => { const c = canvas(1024, 512, x => { x.fillStyle = rubber; x.fillRect(0, 0, 1024, 512); over(x, grit, 1024, 512, 1, 'overlay', 0.55); over(x, cloudT, 1024, 512, 1, 'soft-light', 0.5); x.strokeStyle = seam; x.lineWidth = 11; x.beginPath(); x.moveTo(0, 256); x.lineTo(1024, 256); for (const u of [0, 256, 512, 768, 1024]) { x.moveTo(u, 0); x.lineTo(u, 512); } x.stroke(); for (const u of [128, 640]) for (const s of [0, 256]) { x.beginPath(); x.ellipse(u + s, 256, 78, 170, 0, 0, 7); x.stroke(); } }), map = texture(c), m = new T.MeshStandardMaterial({ map, roughness: 0.62, bumpMap: texture(grit, 5, 3, false), bumpScale: 1.4 }); if (glow) Object.assign(m, { metalness: 0.5, roughness: 0.3, emissive: new T.Color('#fff'), emissiveMap: map, emissiveIntensity: glow }); return m; };
  const goldBall = () => skin('#ffbe1c', '#4a2c00', 0.32); // the prize for winning a street run
  function basketball(r) { const m = new T.Mesh(new T.SphereGeometry(r, 32, 24), skin('#c4561c', '#16100d')); m.castShadow = m.receiveShadow = true; return m; }

  function boombox() {
    const G = new T.Group(), b = (w, h, d, x, y, z, c, m = 0.3, r = 0.4) => slab(G, w, h, d, std(c, r, m), x, y, z); b(0.78, 0.4, 0.2, 0, 0.2, 0, '#b9bbbc', 0.8, 0.32); b(0.74, 0.36, 0.02, 0, 0.2, 0.1, '#1d1e21');
    for (const s of [-1, 1]) { for (const [r, z, c] of [[0.135, 0.02, '#c9cbcc'], [0.118, 0.03, '#101113'], [0.05, 0.045, '#3a3c40']]) add(G, new T.CylinderGeometry(r, r, z, 24), std(c, 0.35, 0.6), s * 0.235, 0.17, 0.105 + z / 2, { rx: 1.57 }); b(0.14, 0.05, 0.02, s * 0.235, 0.34, 0.112, '#8f9294', 0.8, 0.3); }
    b(0.17, 0.11, 0.02, 0, 0.14, 0.115, '#6d7073', 0.7, 0.3); b(0.17, 0.05, 0.02, 0, 0.3, 0.115, '#d2552c'); for (let i = 0; i < 5; i++) b(0.026, 0.022, 0.02, -0.068 + i * 0.034, 0.235, 0.118, '#d8dadb', 0.8, 0.3); const h = add(G, new T.TorusGeometry(0.3, 0.014, 8, 24, Math.PI), std('#c9cbcc', 0.3, 0.9), 0, 0.4, 0); h.scale.y = 0.45; return G;
  }
  function crate(c) { const G = new T.Group(), m = std(c, 0.6), b = (...a) => slab(G, a[0], a[1], a[2], m, a[3], a[4], a[5]), s = 0.36, h = 0.3; for (const [X, Z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b(0.035, h, 0.035, X * s / 2, h / 2, Z * s / 2); for (const y of [0.02, 0.11, 0.2, 0.285]) for (const q of [-1, 1]) { b(s, 0.032, 0.02, 0, y, q * s / 2); b(0.02, 0.032, s, q * s / 2, y, 0); } for (let i = -2; i <= 2; i++) for (const q of [-1, 1]) { b(0.018, h, 0.018, i * 0.07, h / 2, q * s / 2); b(0.018, h, 0.018, q * s / 2, h / 2, i * 0.07); } b(s, 0.02, s, 0, 0.01, 0); return G; }
  function tank(c, c2) { const G = new T.Group(), cy = (a, b, h, y, k) => add(G, new T.CylinderGeometry(a, b, h, 24), std(k, 0.95), 0, y, 0); cy(1.3, 1.3, 2.2, 3, c); for (const y of [2.1, 2.7, 3.3, 3.9]) cy(1.32, 1.32, 0.05, y, c2); cy(0.03, 1.45, 1, 4.6, c2); for (const [a, b] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) slab(G, 0.14, 2, 0.14, std(c2, 0.95), a, 1, b); return G; }
  const sky = P => canvas(2048, 1024, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); P.sky.forEach(([a, c]) => g.addColorStop(a, c)); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < (P.stars || 0); i++) { const q = rand(0.6, 1.8); x.fillStyle = `rgba(255,255,255,${rand(0.15, 0.8)})`; x.fillRect(rand(0, w), rand(0, h * 0.7), q, q); } const puff = P.puff || '#ffffff'; for (let i = 0; i < P.clouds; i++) { const cx = rand(0, w), cy = rand(h * 0.04, h * 0.6), s = rand(60, 190); for (let k = 0; k < 26; k++) { const X = cx + rand(-1, 1) * s * 1.7, Y = cy + rand(-0.5, 0.25) * s * 0.5 * (1 - Math.abs((X - cx) / (s * 1.8))), r = rand(0.12, 0.36) * s, q = x.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, puff + '55'); q.addColorStop(1, puff + '00'); x.fillStyle = q; x.fillRect(X - r, Y - r, 2 * r, 2 * r); } } });

  // ------------------------------------------------------------- the block
  // Every court: its name on the menu, its light and colours, and build(S, root, low), which puts up what stands around it.
  // What goes into S is merged into a few big pieces; root is for what has to stay as it is.
  const noon = { name: 'Block',
    sun: [-3.6, 8, 8.2], sunColor: '#ffeccb', sunPower: 4.4, sky: [[0, '#3f78b4'], [0.45, '#86b2d4'], [0.75, '#d6e0dc'], [1, '#e9e2cf']], clouds: 9, haze: '#cfd6d2', near: 22, far: 120, exposure: 1.12,
    ground: { asphalt: '#8d857a', out: '#5f877a', in: '#b3654f', key: '#d9b063', line: '#e6dfd0', side: '#8d857a', word: { deep: '#1b3a36', halo: '#efe9db', ink: '#17302c', fill: ['#efe9db', '#d9a33a', '#a5493a'] } }, hoop: { pole: '#3c4348', board: '#cfcabb', mark: '#a8322a', rim: '#c8401f', says: ['Eastside', 'kings'] }, build: block,
  };
  const warm = { cloud: '#f3ead6', cloud2: '#f3ead6', deep: '#1b2f6b', halo: '#ffffff', ink: '#15131c', fill: ['#ffe14a', '#ff8a2b', '#e2283a'] }, cool = { cloud: '#1e6f73', cloud2: '#7fd0c4', deep: '#5b1330', halo: '#f7f2e6', ink: '#15131c', fill: ['#ffffff', '#7fd4e8', '#2a62c4'] };

  function block(S, root, low) {
    const P = noon; const wall = mural({ calm: '#a9a3a6', w: 26, h: 4.7, brick: '#8a4a36', mortar: '#a08c7a', cap: '#9a917f', paint: (x, w, h, px) => {
      x.fillStyle = '#c98a34'; x.fillRect(0, h * 0.12, w, h * 0.88); x.fillStyle = '#27605f'; x.beginPath(); x.moveTo(0, h * 0.55); for (let i = 0; i <= 40; i++) x.lineTo(w * i / 40, h * (0.62 + 0.14 * Math.sin(i * 0.55))); x.lineTo(w, h); x.lineTo(0, h); x.fill(); x.fillStyle = '#b23a2c'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(w * (i + 0.5) / 9, h * (0.35 + 0.12 * Math.sin(i * 2)), px * 0.5, 0, 7); x.fill(); }
      piece(x, 'STREET', w * 0.5 - px * 4.7, h * 0.45, 0, warm, px * 7); piece(x, 'HOOPS', w * 0.5 + px * 4.6, h * 0.45, 0, cool, px * 5.8); piece(x, 'BREEZE', w * 0.93, h * 0.5, 0, warm, px * 3); piece(x, 'TEMPO', w * 0.085, h * 0.5, 0, cool, px * 3.4);
      tag(x, 'one time', w * 0.5 - px * 0.75, h * 0.3, h * 0.13, '#f6efe0', -0.12); tag(x, 'king of the court', w * 0.5 + px * 2.2, h * 0.9, h * 0.12, '#f6efe0', -0.04); tag(x, 'Breeze 44', w * 0.03, h * 0.92, h * 0.15, '#f6efe0', -0.08); tag(x, 'one love', w * 0.93, h * 0.9, h * 0.13, '#ffe14a', -0.1);
    } }); wall.position.z = -6.4; S.add(wall);
    const FX = 8.35, back = fence(-FX, FX, 3.6, '#b9bdbc'); back.position.z = -4.7; S.add(back); for (const s of [-1, 1]) { const f = fence(-4.7, 16.3, 3.6, '#b9bdbc'); f.rotation.y = -Math.PI / 2; f.position.x = FX * s; S.add(f); }
    const base = { mortar: '#8f7d6c', stone: '#b9ab93', sky1: P.sky[1][1], frame: '#3a332d', cornice: '#6b5a48' }, house = (o, x, z, r = 0) => { const t = tenement(Object.assign({}, base, o)); t.position.set(x, 0, z); t.rotation.y = r; S.add(t); };
    house({ w: 12, h: 13.4, cw: 2.4, brick: '#93513b', escape: [-2.4, 2.6] }, -12.5, -16); house({ w: 9, h: 10.2, cw: 2.2, brick: '#b09068', cornice: '#5a6a5e', escape: [1] }, -1.6, -19); house({ w: 12, h: 15.5, cw: 2.4, brick: '#7c4636', escape: [-3] }, 11.5, -17); house({ w: 14, h: 21, cw: 2.8, brick: '#8c7a68' }, -24, -34);
    house({ w: 26, h: 12.4, cw: 2.4, brick: '#9a5a42', escape: [-6, 4] }, 19, 1, -Math.PI / 2); house({ w: 16, h: 17, cw: 2.6, brick: '#a88a68', escape: [2] }, 27, -20, -0.5); house({ w: 26, h: 11.4, cw: 2.4, brick: '#a87a58', escape: [-5, 5] }, -19, 1, Math.PI / 2); house({ w: 12, h: 24, cw: 2.6, brick: '#9a8672' }, 3, -48); house({ w: 12, h: 20, cw: 2.6, brick: '#a07860' }, 21, -40);
    const t1 = tank('#7d5a40', '#4b372a'); t1.position.set(-13.6, 13.6, -16); t1.scale.setScalar(0.95); const t2 = tank('#6f5746', '#43342a'); t2.position.set(-3.4, 10.4, -19); t2.scale.setScalar(0.8); S.add(t1, t2);
    for (const [x, z, h, d] of [[-8.6, -8, 7.6, 24], [7.4, -8.2, 8.2, 26], [11.6, 2, 6.6, 18], [-11.4, 4.5, 7, 18]]) { const t = tree(h, '#a9c46a', low ? d >> 1 : d); t.position.set(x, 0, z); S.add(t); }
  }

  // Take down the court that stands there and put up another one.
  function raise(W, id) {
    const { scene, renderer, low } = W, P = COURTS[id]; if (W.root) strike(W); kit(); seed = 11; painting = true; const root = W.root = new T.Group(), skyMap = texture(sky(P)), dome = new T.Mesh(new T.SphereGeometry(150, 32, 20, 0, Math.PI * 2, 0, 1.72), new T.MeshBasicMaterial({ map: skyMap, side: T.BackSide, fog: false })); dome.renderOrder = 2; root.add(dome); /* last, so only what shows gets painted */ scene.fog = new T.Fog(P.haze, P.near, P.far);
    { const es = new T.Scene(), g = new T.Mesh(new T.CircleGeometry(140, 24), new T.MeshBasicMaterial({ color: new T.Color(P.ground.asphalt).multiplyScalar(0.95) })), s = new T.Mesh(new T.SphereGeometry(9, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(P.sunColor).multiplyScalar(9) })); g.rotation.x = -1.57; g.position.y = -1.5; s.position.set(...P.sun).normalize().multiplyScalar(100); es.add(dome.clone(), g, s); const pm = new T.PMREMGenerator(renderer); W.env = pm.fromScene(es, 0.02); scene.environment = W.env.texture; pm.dispose(); }
    const sun = new T.DirectionalLight(P.sunColor, P.sunPower); sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 8.5, bottom: -8, near: 1, far: 50 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.024; sun.shadow.radius = 2; root.add(sun, sun.target, new T.HemisphereLight(P.sky[2][1], ...(P.bounce || [P.ground.in, 1.12])));
    const floor = ground(P.ground, low ? 2048 : 3072); floor.traverse(o => { o.renderOrder = 1; }); root.add(floor);

    const S = new T.Group(); P.build(S, root, low);
    const bx = boombox(); bx.position.set(3.95, 0.3, -4.1); bx.rotation.y = -0.35; const c1 = crate('#2f5fa8'); c1.position.set(3.95, 0, -4.15); c1.rotation.y = 0.2; const c2 = crate('#b5392c'); c2.position.set(-3.25, 0, -4.2); c2.rotation.y = 0.5; S.add(bx, c1, c2);
    root.add(merge(S)); const h = hoop(P.hoop); root.add(h.group); scene.add(root); painting = false;
    { const used = new Set(worn.map(t => t.image)); for (const c of drawn) if (!used.has(c)) { c.width = c.height = 0; drawn.delete(c); } } // sketches
    renderer.toneMappingExposure = P.exposure; return Object.assign(W, { id, sun, rim: h.rim, sunDir: V(...P.sun) });
  }
  function strike(W) {
    W.scene.remove(W.root); W.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); }); W.sun.dispose(); W.env.dispose(); for (const t of worn) t.dispose(); worn.length = 0; for (const c of drawn) c.width = c.height = 0; drawn.clear(); W.root = null;
  }

  const COURTS = SH.COURTS = { block: noon };
  SH.kit = { V, rnd, rand, canvas, texture, share, over, clouds: () => cloudT, piece, tag, std, add, slab, tube, mural, tenement, fence, tree, tank, warm, cool };
  SH.buildWorld = function (scene, renderer, low, id) {
    const W = raise({ scene, renderer, low }, COURTS[id] ? id : 'block'); return Object.assign(W, { net: new Net(scene), ball: basketball(SH.config.ballR), goldBall, move: to => raise(W, to) });
  };
})();
