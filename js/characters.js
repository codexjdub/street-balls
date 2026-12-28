// Loads the people and turns a pose into a drawn, skinned character.
(function () {
  const SH = window.SH, T = THREE, R = SH.rig;

  const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return a; };
  const unpack16 = (s, [lo, hi]) => { const q = new Uint16Array(bytes(s).buffer), out = new Float32Array(q.length); for (let i = 0; i < q.length; i++) out[i] = lo[i % 3] + q[i] / 65535 * (hi[i % 3] - lo[i % 3]); return out; };
  function geometry(g) {
    const geo = new T.BufferGeometry(), at = (n, a, s, norm) => geo.setAttribute(n, new T.BufferAttribute(a, s, norm));
    at('position', unpack16(g.pos, g.pb), 3); at('normal', new Int8Array(bytes(g.nor).buffer), 3, true); at('ao', bytes(g.ao), 1, true); at('uv', new Uint16Array(bytes(g.uv).buffer), 2, true);
    at('skinIndex', bytes(g.bone), 4); at('skinWeight', bytes(g.wt), 4, true); geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes(g.idx).buffer), 1)); return geo;
  }

  // Surface pictures arrive a moment after the model does. SH.pictures waits for them and hands them to the graphics chip, so nobody is ever seen without a face.
  let coming = [];
  const picture = (d, srgb) => { let t; coming.push(new Promise(ok => { t = new T.TextureLoader().load(d, ok, undefined, () => ok(null)); })); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
  SH.pictures = async renderer => { const all = coming; coming = []; for (const t of await Promise.all(all)) if (t) renderer.initTexture(t); };

  // Standard shading plus baked occlusion and a rim of sunlight. m.hair: soft light only, as if the hair were one round shape. m.cut: see-through where the picture is (a fan's hair). m.sun: less of that rim, for a dark dress whose wide flat front would catch it all at once.
  function material(m, { glow, edge }) {
    const mat = new T.MeshStandardMaterial({ color: '#fff', roughness: m.rough, map: picture(m.map, true), alphaTest: m.hair || m.cut ? 0.4 : 0 }); if (m.nmap) { mat.normalMap = picture(m.nmap); mat.normalScale.setScalar(m.bumpy); }
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { glow, edge });
      s.vertexShader = 'attribute float ao;varying float vA;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=ao;');
      s.fragmentShader = 'varying float vA;uniform vec3 glow;uniform float edge;\n' + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.12+.88*smoothstep(0.,.14,vA);')
        .replace('#include <aomap_fragment>', m.hair ? 'reflectedLight.directSpecular*=0.;reflectedLight.indirectSpecular*=0.;reflectedLight.directDiffuse*=0.;reflectedLight.indirectDiffuse=diffuseColor.rgb*(.92+.92*dot(normal,normalize((viewMatrix*vec4(-.4,.8,.45,0.)).xyz)));' : `reflectedLight.indirectDiffuse*=vA;reflectedLight.directDiffuse*=mix(1.,vA,.45);reflectedLight.indirectSpecular*=vA*vA;reflectedLight.directSpecular*=mix(.3,1.,vA);
float nv=1.-saturate(dot(geometryNormal,geometryViewDir)),fr=nv*nv*nv;reflectedLight.indirectDiffuse+=diffuseColor.rgb*fr*vA*.55+glow*fr;
if(edge>0.){vec3 sd=normalize((viewMatrix*vec4(-.75,.75,-.55,0.)).xyz);float k=pow(nv,2.2)*smoothstep(.05,.75,dot(geometryNormal,sd));reflectedLight.directDiffuse+=vec3(1.,.86,.62)*(.25+diffuseColor.rgb*2.6)*k*edge*vA${m.sun ? `*${m.sun}` : ''};}else{reflectedLight.directDiffuse*=.8;reflectedLight.indirectDiffuse*=.8;}`);
    };
    mat.customProgramCacheKey = () => `person ${!!m.hair} ${m.sun || 1}`; return mat;
  }

  class Body {
    constructor(model) {
      const rig = this.rig = Object.assign({}, model.rig); this.frames = R.frames();
      R.solve(R.pose(), rig, this.frames); rig.restL = this.frames.rest.L; rig.restR = this.frames.rest.R;
      const inv = this.frames.map(m => m.clone().invert());
      this.bones = R.BONES.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.skeleton = new T.Skeleton(this.bones, inv);
      this.glow = { value: new T.Vector3() }; this.edge = { value: 1 }; this.group = new T.Group(); this.world = new T.Matrix4();
      for (const g of Object.values(model.groups)) { const m = new T.SkinnedMesh(geometry(g), material(g.mat, this)); m.bind(this.skeleton, new T.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); }
    }
    // world: where the player stands and which way they are turned.
    draw(pose, world) {
      R.solve(pose, this.rig, this.frames); this.world.copy(world);
      for (let i = 0; i < this.bones.length; i++) this.bones[i].matrixWorld.multiplyMatrices(world, this.frames[i]);
    }
    joint(name, out) { return out.copy(this.frames.joints[name]).applyMatrix4(this.world); }
  }
  SH.Body = Body;
})();
