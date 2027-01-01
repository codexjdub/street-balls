// What everybody does after a basket: a celebration of their own, their own way to take it when the other side
// scores, and what team mates do for the one who scored. Each is a pose for a moment q, in seconds from the start.
(function () {
  const SH = window.SH, { sin, cos, abs, max, min, PI, floor } = Math, { lerp, smooth, clamp } = SH.math, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), TOE = 0.15;
  // A hand: where the wrist is [out, up, ahead] from the hips, where the elbow points, where the palm faces, where the fingers point, how far they curl and how far they spread. With 'head' at the end it is measured from the middle of the head, and goes along when that turns.
  const HANG = [[0.255, -0.13, 0.05], [0.35, 0, -1], [-0.95, 0, -0.25], [-0.08, -1, 0.15], 0.55, 0.3], HIP = [[0.25, 0.07, -0.02], [1, 0, -0.6], [-0.5, -0.6, -0.4], [-0.5, -0.45, 0.7], 0.4, 0.3];
  const blend = (a, b, k) => a.map((v, i) => typeof v === 'number' ? lerp(v, b[i], k) : mix(v, b[i], k)), stand = (x, z, x2 = x, z2 = 0) => [{ x, z }, { x: x2, z: z2 }];
  // A pose. x, y, z: the hips from standing. hip: [left one up, left one ahead]. lean, bow: the chest to the left, ahead. tilt: left shoulder up. twist: the chest to the left. turn, nod, roll: the head.
  // feet, left then right: x out, z ahead, y off the ground, tip: heel up (toes up when negative), way: turned out. yaw: the whole body to the left, from facing the camera. walk: metres ahead.
  const win = {
    // Air drums, with a big cymbal hit.
    tempo(q) {
      const b = q * 12, l = max(0, sin(b)), r = max(0, -sin(b)), u = q % 2.6, c = smooth(0.95, 1.1, u) * (1 - smooth(1.35, 1.6, u)), hit = smooth(1.13, 1.22, u);
      const stick = k => [mix([0.17, 0.13 + 0.29 * k, 0.42], [0.42, 0.78 - 0.37 * hit, 0.36], c), [0.7, -1, -0.5], [-0.75, -0.6, 0.15], [0, 0.12 - 0.1 * k, 0.1], 1.35];
      return { y: -0.04 - 0.03 * abs(sin(b)), bow: 0.09, lean: 0.03 * sin(b / 2), nod: -0.06 - 0.1 * abs(sin(b)) + 0.2 * c * (1 - hit), turn: 0.12 * sin(b / 4), L: stick(l), R: stick(r), feet: [{ x: 0.2, z: 0.04 }, { x: 0.2, z: 0.04, tip: -0.3 * max(0, sin(b)) }] };
    },
    // An airplane, banking one way and the other.
    sky(q) {
      const t = sin(q * 2.4), wing = s => [[0.74, 0.42 - 0.27 * t * s, -0.02], [0.3, -0.2, -1], [0, -1, 0.05], [1, -0.36 * t * s, 0], 0.05, 0.2];
      return { x: 0.05 * t, y: -0.07 - 0.03 * abs(t), bow: 0.12, lean: -0.12 * t, tilt: -0.34 * t, turn: 0.25 * t, nod: 0.05, roll: -0.12 * t, L: wing(1), R: wing(-1), feet: stand(0.2, 0.1, 0.2, -0.08) };
    },
    // Antlers, thumbs at the temples, and a hoof that paws the ground.
    moose(q) {
      const t = sin(q * 5.2), k = max(0, sin(q * 7.8)), antler = [[0.25, 0.14, 0.04], [1, -0.6, 0.1], [0, 0, 1], [0.3, 0.95, 0], 0.12 + 0.1 * sin(q * 9), 1.4, 'head'];
      return { y: -0.07 - 0.02 * k, bow: 0.17, lean: 0.04 * t, twist: 0.16 * t, along: true, turn: 0.24 * t, nod: -0.13 - 0.08 * k, roll: 0.12 * t, L: antler, R: antler, feet: [{ x: 0.2, z: 0.06 }, { x: 0.2, z: 0.1 - 0.26 * k, y: 0.05 * sin(PI * k) }] };
    },
    // Yoga: the mountain, arms up from the sides until the palms meet, then a turn from the waist to one side and the other.
    wonder(q, last) {
      const u = last ? q % 7.4 : min(q, 4.2), up = smooth(0, 0.55, u), a = lerp(-1.4, PI / 2, up), e = smooth(0.6, 1, up), down = smooth(4.4, 5.2, u), rest = smooth(6.6, 7.3, u), twist = 0.95 * (smooth(0.65, 1.05, u) - 2 * smooth(1.9, 2.6, u) + smooth(3.5, 4.1, u));
      let h = [[lerp(0.19, 0.035, e) + 0.64 * cos(a), 0.5 + 0.65 * sin(a), 0.05], [0.9, 0, -0.4], [-sin(a), cos(a), 0.3 * (1 - e)], [cos(a) - 0.04 * e, sin(a), 0], lerp(0.3, 0.02, up), 0.12]; h = blend(h, [[0.035, 0.34, 0.2], [1, -0.35, -0.1], [-1, 0, 0], [0, 1, 0.12], 0.02, 0.1], down); h[0][2] += 0.24 * sin(PI * down); h[1][1] -= 1.2 * sin(PI * down); /* down in front, clear of the face */ h = blend(h, HANG, rest);
      return { y: 0.03 - 0.004 * down * (1 + sin(q * 1.7)), bow: -0.01, twist, hip: [0, -0.32 * twist], turn: 1.15 * twist, nod: 0.12 * up * (1 - down), along: true, L: h, R: h, feet: stand(0.085, 0) };
    },
    // Flips a coin, watches it, catches it and slaps it on the back of the other hand.
    dime(q) {
      const u = (q * 1.3) % 2.8, f = smooth(0.25, 0.38, u), air = (u - 0.38) / 0.8, c = smooth(1.12, 1.2, u), s = smooth(1.35, 1.52, u) * (1 - smooth(2.5, 2.75, u)), y = 0.24 + 0.1 * f * (1 - smooth(0.45, 0.7, u)) + 0.14 * smooth(0.95, 1.15, u) * (1 - smooth(1.18, 1.35, u));
      return { y: -0.02 - 0.03 * f * (1 - clamp(air, 0, 1)), lean: 0.02, turn: -0.2 * (1 - s), nod: 0.4 * smooth(0.35, 0.6, u) * (1 - smooth(0.85, 1.1, u)) - 0.16 * s - 0.04, coin: air > 0 && air < 1 ? air : -1, feet: stand(0.12, 0, 0.17, 0.12),
        L: blend(HANG, [[0.1, 0.25, 0.37], [0.9, -0.8, -0.3], [-0.1, -0.95, 0.1], [-0.9, 0.05, 0.3], 1.1, 0.1], smooth(1.15, 1.42, u) * (1 - smooth(2.5, 2.75, u))), R: [mix([0.2, y, 0.4], [0.1, 0.315, 0.4], s), [0.7, -0.7, -0.3], mix([-0.15, 0.95, 0], [0, -1, -0.1], s), mix([-0.15, 0.1, 1], [-0.9, -0.1, 0.25], s), lerp(lerp(0.5, 0.25, f), lerp(1.3, 0.25, s), c), lerp(0.35, 0.1, s)] };
    },
    // Reaches up and makes it rain.
    rain(q) {
      const u = q % 2, d = smooth(0.35, 1.6, u) * (1 - smooth(1.72, 2, u)), way = 0.03 * sin(q * PI), hand = s => { const w = sin(q * 7 + s); return [[lerp(0.3, 0.24, d) + 0.04 * w, lerp(1.06, 0.26, d), lerp(0.24, 0.46, d)], [lerp(0.9, 0.55, d), -0.9, -0.3], [-0.1, -0.6, 0.8], [0.12 * w, lerp(0.8, 0.12, d) + 0.18 * sin(q * 17 + s * 2), 0.7], 0.22 + 0.2 * sin(q * 17 + s * 2), 0.9]; };
      return { x: way, y: -0.02 - 0.07 * d, bow: 0.1 * d - 0.03, lean: way, nod: lerp(0.2, -0.08, d), L: hand(0), R: hand(1.6), feet: stand(0.16, 0.02, 0.16, 0.02) };
    },
    // A catwalk towards the camera, a turn away, and a look and a finger back at it. On the last screen four steps and a stop; after a basket two quick ones, or none when somebody is in the way (room: 0).
    breeze(q, last, room = 1) {
      const n = last ? 4 : 2 * room, T = last ? 0.46 : 0.36, D = last ? 0.5 : 0.36, walk = n * T, k = min(n - 1, floor(q / T)), s = min(1, q / T - k), end = n ? smooth(walk, walk + (last ? 0.4 : 0.25), q) : 1, body = (min(q / T, n) - 0.5) * D, ahead = n ? lerp(body, (n - 0.5) * D + 0.17, end) : 0;
      const c = max(0, q - walk - (last ? 0.6 : n ? -0.12 : 0.1)) % (last ? 7.5 : 99), back = last ? 1 : 0, turn = smooth(0, last ? 0.6 : 0.42, c) * (1 - back * smooth(3.4, 4, c)), look = smooth(0.22, 0.6, c) * (1 - back * smooth(3.1, 3.6, c)), point = smooth(last ? 0.5 : 0.3, last ? 0.8 : 0.52, c) * (1 - back * smooth(3, 3.35, c)), stop = end * (1 - turn);
      const step = i => { // one foot after the other on a single line, heel up behind; the last one closes beside the other
        if (!n) return i ? { x: 0.12, z: -0.03 } : { x: 0.1, z: 0.12 }; let x = 0.035, z, y = 0, tip; if (k % 2 === i) { z = k * D; tip = 0.6 * smooth(0.6, 1, s); } else { z = lerp((k - 1) * D, (k + 1) * D, smooth(0, 1, s)); y = 0.07 * sin(PI * s); x += 0.05 * sin(PI * s); tip = lerp(0.6, -0.12, smooth(0, 0.8, s)); }
        const front = i !== (n - 1) % 2; return { x: lerp(x, front ? 0.1 : 0.12, end), z: lerp(z - ahead, front ? 0.12 : -0.03, end), y: lerp(y, 0, end) + (front ? 0 : 0.05 * sin(PI * end)), tip: lerp(tip, 0, end) }; };
      const feet = [step(0), step(1)], lead = (feet[0].z - feet[1].z) * (1 - end), sway = n ? (k % 2 ? -1 : 1) * sin(PI * s) * (1 - end) : 0; for (const i of [0, 1]) { feet[i].y = (feet[i].y || 0) + 0.05 * max(0, sin(PI * (turn * 2 - i))); feet[i].way = 0.12; }
      return { yaw: 2.25 * turn, walk: ahead + (last ? -(n - 0.5) * D - 0.17 : n ? 0.5 * D : 0), x: 0.04 * sway + 0.045 * stop - 0.03 * turn, y: lerp(0.018 * abs(sway), 0.026, end), bow: -0.03, lean: -0.02 * sway - 0.03 * stop, tilt: -0.05 * sway - 0.06 * stop, hip: [0.15 * sway + 0.13 * stop, 0.35 * lead], twist: -0.2 * lead - 0.75 * point, look, point, nod: 0.05, feet,
        L: HIP, R: blend([[0.28, -0.1, 0.03 + 0.42 * lead], [0.3, 0, -1], [-0.95, 0, -0.2], [0.05, -1, 0.35 + 0.8 * lead], 0.4, 0.3], HIP, max(stop, last ? 0 : end * (1 - turn))) };
    },
    // You can't see me: a hand waved past the eyes, and down again.
    ghost(q, last) {
      const u = last ? q % 4.4 : min(q, 4), k = smooth(0, 0.2, u) * (1 - smooth(2.3, 2.75, u)), f = sin(u * 10.5) * smooth(0, 0.2, u), yes = sin((u - 2.6) * 7) * smooth(2.6, 2.8, u) * (1 - smooth(3.3, 3.5, u));
      return { x: 0.01 * f * k, y: -0.03, bow: 0.08 - 0.03 * (1 - k), lean: -0.015, turn: 0.04 * f * k, nod: 0.02 - 0.12 * max(0, yes), L: HANG, R: [[0.03 - 0.12 * f, -0.075, 0.2], [0.55, -1, 0.15], [0.1 * f, 0.08, -1], [-0.12 - 0.4 * f, 0.95, 0], 0.12, 0.8, 'head'], from: HANG, there: k, feet: stand(0.17, 0.1, 0.15, -0.04) };
    },
    // A hand to the ear, for one side of the crowd and then the other.
    echo(q) {
      const u = (q % 3.2) / 3.2, k = smooth(0.4, 0.54, u) * (1 - smooth(0.86, 1, u)), s = lerp(-1, 1, k), ear = [[0.135, -0.1 + 0.008 * sin(q * 8), 0.02], [0.8, -1, 0.5], [-0.35, 0, 0.93], [-0.05, 1, -0.02], 0.3, 0.06, 'head'], rest = HIP;
      return { x: 0.03 * s, y: -0.03, bow: 0.09, lean: 0.13 * s, tilt: -0.1 * s, turn: -0.55 * s, nod: 0.02, roll: 0.1 * s, L: ear, R: ear, rest, part: [k, 1 - k], feet: stand(0.18, 0.05 * (1 - k), 0.18, 0.05 * k) };
    },
  };
  const lose = {
    // Throws the drumsticks down.
    tempo(q) {
      const u = q % 5, up = smooth(0, 0.3, u) * (1 - smooth(0.4, 0.58, u)), dn = smooth(0.43, 0.6, u), low = dn * (1 - smooth(1, 1.5, u)), no = sin((u - 1.1) * 7) * smooth(1.1, 1.4, u) * (1 - smooth(2.8, 3.2, u)), gone = 1 - smooth(4.2, 5, u);
      const h = blend(blend(HANG, [[0.3, 0.72, 0.28], [0.9, -0.2, -0.4], [-0.3, -0.1, 0.95], [0, 0.85, 0.3], 1.35, 0.1], up), [[0.36, -0.08, 0.3], [0.8, 0, -0.8], [-0.3, -0.8, -0.2], [0.3, -0.75, 0.6], 0.12, 0.9], low);
      return { y: -0.02 - 0.07 * dn * (1 - smooth(0.8, 1.2, u)), bow: 0.04 + 0.16 * dn * gone * (1 - 0.4 * smooth(1, 1.6, u)), turn: 0.3 * no, nod: 0.12 * up - 0.32 * dn * gone, L: h, R: h, feet: [{ x: 0.16, z: 0.04 }, { x: 0.16, z: 0, y: 0.12 * up }] };
    },
    // Hands on the head, and a look at the sky.
    sky(q) { const t = sin(q * 1.9), h = [[0.115, 0.13, -0.03], [1, 0.12, 0.05], [-0.45, -0.85, 0.1], [-0.85, 0.25, -0.15], 0.25, 0.4, 'head']; return { x: 0.02 * t, y: -0.02, bow: -0.05, lean: 0.02 * t, turn: 0.25 * t, nod: 0.34, L: h, R: h, feet: stand(0.17, 0.05, 0.15, -0.03) }; },
    // Out of breath, hands on the knees.
    moose(q) { const b = 0.5 + 0.5 * sin(q * 4.6), u = q % 3.6, up = smooth(1.5, 1.9, u) * (1 - smooth(2.9, 3.4, u)), h = [[0.2, -0.32, 0.3], [0.9, 0.3, -0.5], [-0.15, -0.75, -0.6], [-0.25, -0.75, 0.6], 0.35, 0.5]; return { y: -0.13, z: -0.17, bow: 0.98 - 0.07 * b, turn: 0.1 * sin(q * 1.5), nod: -0.95 + 0.85 * up, bent: true, L: h, R: h, feet: stand(0.23, 0.06, 0.23, 0.06) }; },
    // A fist into the palm: next one.
    wonder(q) {
      const u = q % 1.6, k = smooth(0.1, 0.4, u) * (1 - smooth(0.42, 0.52, u)), hit = smooth(0.5, 0.53, u) * (1 - smooth(0.6, 0.9, u));
      return { y: -0.03 - 0.02 * hit, bow: 0.08 + 0.02 * hit, lean: 0.02, tilt: 0.03 * k, turn: -0.08, nod: -0.08 - 0.1 * hit, L: [[0.13 - 0.015 * hit, 0.26, 0.33 + 0.01 * hit], [0.8, -0.9, -0.3], [-0.95, 0.1, -0.1], [-0.15, 0.8, 0.5], 0.35, 0.25], R: [[lerp(0.04, 0.26, k), lerp(0.335, 0.36, k), lerp(0.36, 0.26, k)], [0.9, -0.8, -0.3], [-0.1, -0.9, 0.1], [0, 0, 0], 1.5, 0.1], feet: stand(0.19, 0.06, 0.18, -0.04) };
    },
    // A big shrug.
    dime(q) { const u = q % 4.2, k = smooth(0.1, 0.4, u) * (1 - smooth(2.7, 3.2, u)), h = blend(HANG, [[0.4, 0.2 + 0.02 * sin(q * 5), 0.24], [0.35, -1, -0.4], [0, 0.95, 0.25], [0.75, 0, 0.6], 0.22, 0.6], k); return { y: -0.02, bow: 0.02, lean: 0.02 * k, turn: 0.2 * sin(u * 6.5) * k, nod: 0.03, roll: 0.16 * k, L: h, R: h, feet: stand(0.15, 0.08, 0.15, -0.02) }; },
    // Hands on the hips, the head down and shaking.
    rain(q) { return { x: -0.03, y: -0.01, bow: 0.15 + 0.01 * sin(q * 2), lean: 0.03, hip: [-0.05, 0], turn: 0.3 * sin(q * 3.4), nod: -0.78, L: HIP, R: HIP, feet: stand(0.19, 0.1, 0.13, -0.02) }; },
    // Arms folded, looks away and taps a foot.
    breeze(q) {
      const u = q % 4.4, look = smooth(0.2, 0.55, u) * (1 - smooth(3, 3.5, u));
      return { x: -0.045, y: -0.005, bow: -0.02, lean: 0.04, hip: [-0.11, 0], tilt: 0.04, turn: lerp(0.1, 0.75, look), nod: 0.16 * look, roll: -0.08 * look, L: [[-0.13, 0.25, 0.18], [1, -0.7, 0.25], [0, 0.1, -1], [-1, 0.15, -0.25], 0.5, 0.2], R: [[-0.11, 0.31, 0.24], [1, -0.7, 0.25], [0, 0, -1], [-1, 0.1, -0.3], 0.5, 0.2], feet: [{ x: 0.17, z: 0.16, way: 0.5, tip: -0.38 * max(0, sin(q * 9)) }, { x: 0.09, z: -0.02, way: 0.2 }] };
    },
    // Hides behind a hand, and wipes it down the face.
    ghost(q) { const u = q % 4.6, k = smooth(0.05, 0.4, u) * (1 - smooth(3.2, 3.8, u)), d = smooth(1.3, 2.6, u); return { y: -0.02, bow: 0.1 + 0.06 * k, lean: -0.02, turn: 0.08 * sin(u * 6) * k, nod: -0.05 - 0.38 * k, L: HIP, R: [[-0.02, -0.075 - 0.07 * d, 0.15], [0.55, -1, 0.2], [0.08, 0.05, -1], [0.16, 0.95, -0.12], 0.16, 0.45, 'head'], from: HANG, there: k, feet: stand(0.17, 0.08, 0.15, -0.04) }; },
    // Covers both ears.
    echo(q) { const t = sin(q * 7) * (0.65 + 0.35 * sin(q * 1.3)), h = [[0.128, -0.06, 0.065], [0.75, -1, 0.6], [-1, 0, 0], [-0.08, 0.92, -0.38], 0.14, 0.25, 'head']; return { y: -0.05, bow: 0.12, lean: 0.015 * t, turn: 0.22 * t, nod: -0.2, L: h, R: h, feet: stand(0.13, 0.04, 0.13, 0.04) }; },
  };
  // Team mates of the scorer: one claps in front of the chest, the next over the head.
  function mate(q, i) {
    const high = i % 3 === 1, b = q * (high ? 9.5 : 11) + i, open = max(0, sin(b)), hop = abs(sin(b / 2)), w = 0.055 + 0.13 * open, h = high ? [[w, 1.09 - 0.04 * open, 0.14], [1, 0, -0.1], [-1, 0, 0.1], [-0.1 + 0.25 * open, 0.95, 0.15], 0.08, 0.3] : [[w, 0.33, 0.41], [0.35, -1, -0.25], [-1, 0.1, 0], [-0.05 + 0.3 * open, 0.5, 0.75], 0.14, 0.25];
    return { y: -0.02 - 0.035 * hop, bow: 0.06, lean: 0.02 * sin(b / 2), L: h, R: h, feet: stand(0.17, 0.05, 0.16, -0.03) };
  }

  const v = (x, y, z) => new THREE.Vector3(x, y, z), R = SH.rig, O = R && R.OFF, put = (t, k, x, y, z) => { const o = O[k]; t[o] = x; t[o + 1] = y; t[o + 2] = z; };
  // The body, the head and the legs of a pose. a: the animator, at: which way the camera is, from the way they face.
  function body(a, A, at) {
    const t = a.tgt, { lean = 0, bow = 0, tilt = 0, twist = 0, roll = 0, look = 0 } = A, turn = lerp(A.turn || 0, clamp(at, -1.85, 1.85), look), nod = A.nod || 0, c = cos(turn), s = sin(turn);
    put(t, 'pel', A.x || 0, 1.05 + (A.y || 0), A.z || 0); put(t, 'hip', 1, ...(A.hip || [0, 0])); put(t, 'neck', lean, 0.56, 0.015 + bow); put(t, 'sho', cos(twist), tilt, -sin(twist)); put(t, 'hd', s, nod, c); put(t, 'hu', lean + 0.3 * tilt + roll * c - nod * s, 1, -roll * s - nod * c);
    ['L', 'R'].forEach((q, i) => { const g = i ? -1 : 1, { x, z, y = 0, tip = 0, way = 0.38 } = A.feet[i]; put(t, `l${q}p`, g * 0.3, 0, 1); put(t, `l${q}d`, g * sin(way) * cos(tip), -sin(tip), cos(way) * cos(tip)); a.ankle(t, q, [g * (x + sin(way) * TOE), 0.012 + y + max(0, -sin(tip)) * TOE, z + cos(way) * TOE]); a.info[q] = y < 0.003 && tip > -0.02; });
  }
  // Both arms. They follow the chest, or the head, as it is drawn now.
  function arms(a, A, at) {
    const t = a.tgt, rig = a.body.rig || {}, get = k => v(t[O[k]], t[O[k] + 1], t[O[k] + 2]), up = get('neck').normalize(), hu = get('hu').normalize(), hd = get('hd'); hd.addScaledVector(hu, -hd.dot(hu)).normalize();
    const hx = v().crossVectors(hu, hd), mid = up.clone().multiplyScalar(0.59).addScaledVector(hu, 0.125 * (rig.K || 1.06)).addScaledVector(hd, 0.022), wide = 0.205 * ((rig.S || rig.W || 1) - 1), c = cos(A.twist || 0), s = sin(A.twist || 0), spin = q => v(q.x * c + q.z * s, q.y, q.z * c - q.x * s);
    const hand = (h, g) => {
      let [to, e, n, d] = h.slice(0, 4).map(q => v(g * q[0], q[1], q[2])); const [x, y] = h[0];
      if (h[6]) { const f = q => v().addScaledVector(hx, q.x).addScaledVector(hu, q.y).addScaledVector(hd, q.z); to = f(to).add(mid); n = f(n); d = f(d); }
      else { if (x > 0.15 && y < 0.6) to.x += g * wide; if (!A.bent) { const k = clamp(y / 0.45, 0, 1); to.x += (A.lean || 0) * 0.85 * k; to.z += (A.bow || 0) * 0.8 * k; } if (A.along) { to = spin(to); e = spin(e); n = spin(n); d = spin(d); } }
      return { to, e, n, d, curl: h[4], spread: h[5] === undefined ? 0.35 : h[5] };
    };
    const over = (from, to, k) => { for (const f of ['to', 'e', 'n', 'd']) to[f].lerp(from[f], 1 - k); to.curl = lerp(from.curl, to.curl, k); to.spread = lerp(from.spread, to.spread, k); return to; };
    ['L', 'R'].forEach((q, i) => {
      const g = i ? -1 : 1; let h = hand(A[q], g); if (i && A.from) h = over(hand(A.from, g), h, A.there); if (A.rest) { const k = A.part[i], w = sin(PI * k); h = over(hand(A.rest, g), h, k); h.to.x += g * 0.13 * w; h.to.z += 0.2 * w; h.e.y -= 1.1 * w; h.d.z += 0.8 * w; h.n.x -= g * 0.7 * w; } // round the shoulder, not past it: a hand too close to it folds the arm until the sleeve creases
      if (i && A.point) { const d = v(sin(at), -0.02, cos(at)), tw = A.twist || 0; h = over(h, { to: v(-0.17 * cos(tw), 0.5, 0.17 * sin(tw)).addScaledVector(d, 0.57), e: v(-0.3, -0.9, 0.2), n: v(cos(at), -0.45, -sin(at)), d, curl: 1.45, spread: 0.2 }, A.point); }
      put(t, `a${q}t`, h.to.x, h.to.y, h.to.z); put(t, `a${q}p`, h.e.x, h.e.y, h.e.z); put(t, `a${q}n`, h.n.x, h.n.y, h.n.z); put(t, `a${q}d`, h.d.x, h.d.y, h.d.z); a.fingers(q, h.curl, h.spread); a.uses[q] = 'free';
    });
    t[O.curl + 2] = A.point || 0;
  }
  SH.party = { win, lose, mate, body, arms };
})();
