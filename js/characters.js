// Loads the baked models and turns a pose into a drawn, skinned character.
(function () {
  const SH = window.SH, T = THREE, R = SH.rig;

  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return a; };
  const unpack16 = (s, [lo, hi]) => { const q = new Uint16Array(bytes(s).buffer), out = new Float32Array(q.length); for (let i = 0; i < q.length; i++) out[i] = lo[i % 3] + q[i] / 65535 * (hi[i % 3] - lo[i % 3]); return out; };

  function geometry(g) {
    const geo = new T.BufferGeometry(), at = (n, a, s, norm) => geo.setAttribute(n, new T.BufferAttribute(a, s, norm));
    at('position', unpack16(g.pos, g.pb), 3); if (g.nor) { at('normal', new Int8Array(bytes(g.nor).buffer), 3, true); at('ao', bytes(g.ao), 1, true); }
    at('skinIndex', bytes(g.bone), 4); at('skinWeight', bytes(g.wt), 4, true);
    if (g.loc) at('loc', unpack16(g.loc, g.lb), 3); if (g.tint) at('tint', bytes(g.tint), 3, true);
    const idx = bytes(g.idx).buffer; geo.setIndex(new T.BufferAttribute(g.n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1)); return geo;
  }

  // A jersey front (left half) and back (right half), drawn once at load.
  function jerseyArt({ num, word, fill, edge, edge2, panel, side }) {
    const font = '"Bowlby One"', c = document.createElement('canvas'); c.width = 2048; c.height = 1200; const x = c.getContext('2d');
    const text = (t, X, Y, s, w1, w2) => { x.font = `${s}px ${font}`; x.strokeStyle = edge2; x.lineWidth = w1 + w2; x.strokeText(t, X, Y); x.strokeStyle = edge; x.lineWidth = w1; x.strokeText(t, X, Y); x.fillStyle = fill; x.fillText(t, X, Y); };
    for (const o of [0, 1024]) {
      x.save(); x.translate(o, 0); x.fillStyle = panel; x.fillRect(0, 0, 150, 1200); x.fillRect(874, 0, 150, 1200); x.fillStyle = side; x.fillRect(150, 0, 18, 1200); x.fillRect(856, 0, 18, 1200); x.textAlign = 'center'; x.lineJoin = 'round';
      if (!o) {
        const ch = [...word]; x.font = `100px ${font}`; const s = Math.min(118, 100 * 470 / x.measureText(word).width); x.font = `${s}px ${font}`;
        const ws = ch.map(k => x.measureText(k).width), tot = ws.reduce((a, b) => a + b) + ch.length * 6; let u = -tot / 2;
        ch.forEach((k, i) => { const a = (u + ws[i] / 2) / 900; x.save(); x.translate(512 + Math.sin(a) * 900, 560 + (Math.cos(a) - 1) * 900); x.rotate(a); text(k, 0, 0, s, 13, 12); x.restore(); u += ws[i] + 6; });
        text(num, 512, 860, 290, 26, 22);
      } else text(num, 512, 800, 430, 34, 26);
      x.restore();
    }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  const NOISE = 'float hh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return nn(p)*.5+nn(p*2.1+3.)*.3+nn(p*4.3+7.)*.2;}float rn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);float a=2.*mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y)-1.;return exp(-7.*a*a);}float cn(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 d=b-a;float t=clamp(dot(p-a,d)/dot(d,d),0.,1.);return length(p-a-d*t)-mix(ra,rb,t);}float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}\n';
  // Standard shading plus painted detail and baked occlusion.
  function material(m, uniforms) {
    const mat = new T.MeshStandardMaterial({ color: m.color, roughness: m.rough, metalness: m.metal || 0 }), loc = !!m.code;
    const decl = (loc ? 'varying vec3 vL;' : '') + (m.tint ? 'varying vec3 vT;' : '') + 'varying float vA;varying vec3 vON;\n', u = { look: uniforms.look, glow: uniforms.glow, edge: uniforms.edge };
    if (m.art) u.art = { value: jerseyArt(m.art) };
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = (loc ? 'attribute vec3 loc;' : '') + (m.tint ? 'attribute vec3 tint;' : '') + 'attribute float ao;' + decl + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${loc ? 'vL=loc;' : ''}${m.tint ? 'vT=tint;' : ''}vA=ao;vON=normal;`);
      const L = loc ? 'vec3 L=vL;' : '';
      s.fragmentShader = decl + 'uniform vec2 look;uniform vec3 glow;uniform float edge;' + (m.art ? 'uniform sampler2D art;' : '') + NOISE + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n{${L}vec3 C=${m.tint ? 'pow(vT,vec3(2.2))' : 'diffuseColor.rgb'};${m.code || ''}diffuseColor.rgb=C*(.12+.88*smoothstep(0.,.14,vA));}`)
        // m.bump sets H, the height of a wrinkle in metres; the light then falls on it as if it were there.
        .replace('#include <normal_fragment_maps>', m.bump ? `{${L}float H=0.;${m.bump}vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 g=sign(dt)*(dFdx(H)*r1+dFdy(H)*r2);normal=normalize(abs(dt)*normal-g);}` : '')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{${L}${m.rcode || ''}}`)
        .replace('#include <aomap_fragment>', `{vec3 oc=${m.skin ? 'pow(vec3(vA),vec3(.72,1.,1.12))' : 'vec3(vA)'};reflectedLight.indirectDiffuse*=oc;reflectedLight.directDiffuse*=mix(1.,vA,.45);reflectedLight.indirectSpecular*=vA*vA;reflectedLight.directSpecular*=mix(.3,1.,vA);
float fr=pow(1.-saturate(dot(geometryNormal,geometryViewDir)),3.);reflectedLight.indirectDiffuse+=diffuseColor.rgb*fr*vA*${m.skin ? 'vec3(1.1,.62,.42)' : 'vec3(.55)'}+glow*fr;
if(edge>0.){vec3 sd=normalize((viewMatrix*vec4(-.75,.75,-.55,0.)).xyz);float k=pow(1.-saturate(dot(geometryNormal,geometryViewDir)),2.2)*smoothstep(.05,.75,dot(geometryNormal,sd));reflectedLight.directDiffuse+=vec3(1.,.86,.62)*(.25+diffuseColor.rgb*2.6)*k*edge*vA;}else{reflectedLight.directDiffuse*=.8;reflectedLight.indirectDiffuse*=.8;}}`);
    };
    mat.customProgramCacheKey = () => JSON.stringify([m.code, m.rcode, m.bump, m.tint, !!m.art, m.skin]);
    return mat;
  }

  const UNSEEN = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // a rough stand-in that only throws the shadow
  class Body {
    constructor(model) {
      const rig = this.rig = Object.assign({}, model.rig); this.frames = R.frames();
      R.solve(R.pose(), rig, this.frames); rig.restL = this.frames.rest.L; rig.restR = this.frames.rest.R;
      const inv = this.frames.map(m => m.clone().invert());
      this.bones = R.BONES.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.skeleton = new T.Skeleton(this.bones, inv);
      this.look = { value: new T.Vector2() }; this.glow = { value: new T.Vector3() }; this.edge = { value: 1 }; this.group = new T.Group(); this.world = new T.Matrix4(); this.meshes = {}; this.tail = [0, 1, 2].map(() => new T.Vector3()); this.soft = { hem: new T.Vector3(), chain: new T.Vector3(), tail: this.tail };
      for (const k in model.groups) {
        const g = model.groups[k], geo = g.geo || (g.geo = geometry(g)), m = new T.SkinnedMesh(geo, material(g.mat, this)); m.bind(this.skeleton, new T.Matrix4()); m.frustumCulled = false; m.castShadow = !model.shade; m.receiveShadow = true; this.group.add(m); this.meshes[k] = m;
      }
      if (model.shade) { const m = new T.SkinnedMesh(model.shade.geo || (model.shade.geo = geometry(model.shade)), UNSEEN); m.bind(this.skeleton, new T.Matrix4()); m.frustumCulled = false; m.castShadow = true; this.group.add(m); }
      this.face(0);
    }
    face(yell) { if (this.meshes.head1) { this.meshes.head0.visible = !yell; this.meshes.head1.visible = !!yell; } }
    // world: where the player stands and which way they are turned.
    draw(pose, world, soft) {
      R.solve(pose, this.rig, this.frames, soft); this.world.copy(world);
      for (let i = 0; i < this.bones.length; i++) this.bones[i].matrixWorld.multiplyMatrices(world, this.frames[i]);
    }
    joint(name, out) { return out.copy(this.frames.joints[name]).applyMatrix4(this.world); }
  }
  SH.Body = Body;
})();
