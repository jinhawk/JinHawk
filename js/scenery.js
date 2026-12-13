/* Deep Rut — world rendering: terrain chunks, forest, grass, camps, water, sky, light */
(function () {
  'use strict';
  const DR = window.DR;
  const M = DR.MAT;

  const SKY = {
    top: 0x7f93a3,
    horizon: 0xc9c6b6,
    ground: 0x6e6550,
    sun: 0xffd9a8,
  };

  function treeTemplates() {
    const g = [];
    const mat4 = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
    const ys = (lo, hi) => (ly) => lo + (hi - lo) * DR.clamp(ly + 0.5, 0, 1);
    // spruce
    {
      const parts = [];
      const trunk = new THREE.CylinderGeometry(0.09, 0.26, 3.4, 5, 1, true);
      parts.push({ geo: trunk, m: mat4(0, 1.5, 0), color: DR.col(0x3e3024) });
      const cones = [[2.5, 4.4, 3.2], [2.0, 3.9, 5.3], [1.5, 3.4, 7.2], [0.95, 3.0, 9.0]];
      for (const [r, h, y] of cones) {
        const c = new THREE.ConeGeometry(r, h, 8, 1, true);
        parts.push({ geo: c, m: mat4(0, y, 0), color: DR.col(0x2b3a25), shade: (ly) => 0.55 + 0.45 * DR.clamp(ly / h + 0.5, 0, 1) });
      }
      g.push(DR.merge(parts));
    }
    // pine
    {
      const parts = [{ geo: new THREE.CylinderGeometry(0.1, 0.24, 9.4, 5, 1, true), m: mat4(0, 4.7, 0), color: DR.col(0x7a5035) }];
      const blobs = [[0, 9.3, 0, 2.3, 1.3, 2.3], [0.9, 8.5, 0.5, 1.6, 1.0, 1.6], [-0.8, 9.9, -0.4, 1.4, 0.9, 1.4], [0.2, 10.4, 0.6, 1.2, 0.8, 1.2]];
      blobs.forEach((b, i) => parts.push({ geo: DR.icoGeo(10 + i), m: mat4(b[0], b[1], b[2], b[3], b[4], b[5]), color: DR.col(0x354626), shade: ys(0.55, 1.05) }));
      g.push(DR.merge(parts));
    }
    // birch (yellow) and birch (late green)
    for (const leaf of [0xae8f3c, 0x7f8740]) {
      const trunk = new THREE.CylinderGeometry(0.07, 0.16, 7.6, 5, 4, true);
      const parts = [{ geo: trunk, m: mat4(0, 3.8, 0), color: DR.col(0xd9d5c9), shade: (ly, i) => (DR.hash2(i, 7) < 0.3 ? 0.35 : 1) }];
      const blobs = [[0, 6.9, 0, 1.9, 2.3, 1.9], [0.7, 5.6, 0.4, 1.4, 1.5, 1.4], [-0.6, 7.8, -0.3, 1.2, 1.4, 1.2], [-0.4, 5.3, -0.6, 1.1, 1.1, 1.1]];
      blobs.forEach((b, i) => parts.push({ geo: DR.icoGeo(30 + i), m: mat4(b[0], b[1], b[2], b[3], b[4], b[5]), color: DR.col(leaf), shade: ys(0.6, 1.1) }));
      g.push(DR.merge(parts));
    }
    return g;
  }

  function rockTemplates() {
    const out = [];
    for (let v = 0; v < 3; v++) {
      const geo = new THREE.IcosahedronGeometry(1, 1);
      const P = geo.attributes.position;
      const n = DR.makeNoise(50 + v);
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i);
        const d = 1 + n(x * 1.3 + v, z * 1.3 + y) * 0.28;
        P.setXYZ(i, x * d * 1.2, y * d * 0.75, z * d);
      }
      geo.computeVertexNormals();
      const N = geo.attributes.normal;
      const col = new Float32Array(P.count * 3);
      const stone = DR.col(0x77766f),
        moss = DR.col(0x55603a);
      for (let i = 0; i < P.count; i++) {
        const k = DR.smooth(0.45, 0.85, N.getY(i));
        const s = 0.8 + DR.hash2(i, v) * 0.3;
        col[i * 3] = DR.lerp(stone.r, moss.r, k) * s;
        col[i * 3 + 1] = DR.lerp(stone.g, moss.g, k) * s;
        col[i * 3 + 2] = DR.lerp(stone.b, moss.b, k) * s;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.push(geo);
    }
    return out;
  }

  function bushTemplate() {
    const parts = [];
    const cols = [0x4c5a2c, 0x7a6a2a, 0x5b4a25];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3((i - 1) * 0.5, 0.35, (i % 2) * 0.4 - 0.2), new THREE.Quaternion(), new THREE.Vector3(0.7, 0.55, 0.7));
      parts.push({ geo: DR.icoGeo(70 + i), m, color: DR.col(cols[i]) });
    }
    return DR.merge(parts);
  }

  // value-noise based tileable normal map for water ripples
  function waterNormals() {
    const size = 256;
    const c = DR.noiseCanvas(size, 77, [[{ cells: 16, amp: 0.6 }, { cells: 32, amp: 0.4 }]]);
    const ctx = c.getContext('2d');
    const src = ctx.getImageData(0, 0, size, size).data;
    const out = ctx.createImageData(size, size);
    const h = (x, y) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const dx = (h(x - 1, y) - h(x + 1, y)) * 3,
          dy = (h(x, y - 1) - h(x, y + 1)) * 3;
        const l = Math.hypot(dx, dy, 1);
        const o = (y * size + x) * 4;
        out.data[o] = (dx / l * 0.5 + 0.5) * 255;
        out.data[o + 1] = (dy / l * 0.5 + 0.5) * 255;
        out.data[o + 2] = (1 / l * 0.5 + 0.5) * 255;
        out.data[o + 3] = 255;
      }
    ctx.putImageData(out, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function signTexture(text, w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#2c2a22';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#d8c79a';
    x.lineWidth = 6;
    x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = '#efe6c8';
    x.font = `700 ${Math.round(h * 0.52)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, w / 2, h / 2 + 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  function beamTexture() {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 128;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0.9)');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 128);
    return new THREE.CanvasTexture(c);
  }

  class Scenery {
    constructor(world, renderer, scene, quality) {
      this.W = world;
      this.T = world.T;
      this.renderer = renderer;
      this.scene = scene;
      this.q = quality;
      this.cells = [];
      this.grass = new Map();
      this.grassDirty = new Set();
      this.markers = {};
      this.time = 0;
    }

    build() {
      const W = this.W,
        scene = this.scene;
      // sky + fog + lights
      this.buildSky();
      // terrain
      const detail = new THREE.CanvasTexture(
        DR.noiseCanvas(256, 11, [
          [{ cells: 64, amp: 0.45 }, { cells: 128, amp: 0.35 }, { cells: 32, amp: 0.2 }],
          [{ cells: 8, amp: 0.6 }, { cells: 16, amp: 0.4 }],
          [{ cells: 32, amp: 0.5 }, { cells: 64, amp: 0.5 }],
        ])
      );
      detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
      detail.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      this.terrainMat = DR.makeTerrainMaterial(detail);
      this.terrainMat.envMapIntensity = 0.55;
      this.T.buildMeshes(scene, this.terrainMat);
      // hook terrain deformation -> grass cells
      const T = this.T,
        self = this;
      const origMark = T.markDirty.bind(T);
      T.markDirty = function (i0, j0, i1, j1) {
        origMark(i0, j0, i1, j1);
        const c = T.cell;
        const a0 = Math.floor((i0 * c) / 32),
          a1 = Math.floor((i1 * c) / 32),
          b0 = Math.floor((j0 * c) / 32),
          b1 = Math.floor((j1 * c) / 32);
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) self.grassDirty.add(b * 16 + a);
      };
      this.buildForest();
      this.buildStructures();
      this.buildWater();
    }

    buildSky() {
      const scene = this.scene;
      const sunDir = (this.sunDir = new THREE.Vector3(0.62, 0.5, 0.35).normalize());
      const U = {
        top: { value: DR.col(SKY.top) },
        horizon: { value: DR.col(SKY.horizon) },
        ground: { value: DR.col(SKY.ground) },
        sunDir: { value: sunDir },
        sunCol: { value: DR.col(SKY.sun) },
      };
      const mat = new THREE.ShaderMaterial({
        uniforms: U,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
        fragmentShader: `uniform vec3 top, horizon, ground, sunDir, sunCol; varying vec3 vDir;
          void main(){ vec3 d = normalize(vDir); float h = d.y;
            vec3 c = mix(horizon, top, pow(smoothstep(0.0, 0.65, h), 0.75));
            c = mix(c, ground, smoothstep(0.0, -0.2, h));
            float s = max(dot(d, sunDir), 0.0);
            c += sunCol * (pow(s, 6.0)*0.28 + pow(s, 300.0)*1.6);
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      });
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
      this.sky.frustumCulled = false;
      this.sky.renderOrder = -1;
      scene.add(this.sky);
      scene.fog = new THREE.FogExp2(DR.col(SKY.horizon), this.q.fog);
      scene.background = DR.col(SKY.horizon);
      // environment map from a small copy of the sky
      try {
        const envScene = new THREE.Scene();
        envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), mat));
        const pm = new THREE.PMREMGenerator(this.renderer);
        scene.environment = pm.fromScene(envScene, 0.02, 0.1, 100).texture;
        pm.dispose();
      } catch (e) {
        console.warn('env map failed', e);
      }
      const hemi = new THREE.HemisphereLight(DR.col(0xbdc8cf), DR.col(0x5a4a35), 0.55);
      scene.add(hemi);
      const sun = (this.sun = new THREE.DirectionalLight(DR.col(0xffe4bd), 2.4));
      sun.castShadow = this.q.shadows;
      sun.shadow.mapSize.set(this.q.shadowSize, this.q.shadowSize);
      const sc = sun.shadow.camera;
      sc.left = sc.bottom = -34;
      sc.right = sc.top = 34;
      sc.near = 1;
      sc.far = 260;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
      scene.add(sun, sun.target);
    }

    buildForest() {
      const W = this.W,
        scene = this.scene;
      const tpl = treeTemplates(),
        rocks = rockTemplates(),
        bush = bushTemplate();
      this.forestMat = new THREE.MeshLambertMaterial({ vertexColors: true });
      const CS = 64,
        NC = W.size / CS;
      const buckets = [];
      for (let i = 0; i < NC * NC; i++) buckets.push([]);
      const put = (x, z, part) => buckets[DR.clamp(Math.floor(z / CS), 0, NC - 1) * NC + DR.clamp(Math.floor(x / CS), 0, NC - 1)].push(part);
      const q = new THREE.Quaternion(),
        up = new THREE.Vector3(0, 1, 0);
      for (const t of W.trees) {
        q.setFromAxisAngle(up, t.rot);
        const tint = 0.82 + DR.hash2((t.x * 10) | 0, (t.z * 10) | 0) * 0.3;
        put(t.x, t.z, { geo: tpl[t.t], m: new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q.clone(), new THREE.Vector3(t.s, t.s * (0.9 + tint * 0.15), t.s)), color: new THREE.Color(tint, tint, tint) });
      }
      for (const r of W.rocks) {
        q.setFromAxisAngle(up, r.rot);
        put(r.x, r.z, { geo: rocks[r.v], m: new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.y, r.z), q.clone(), new THREE.Vector3(r.s, r.s, r.s)), color: null });
      }
      for (const b of W.bushes) {
        q.setFromAxisAngle(up, b.rot);
        put(b.x, b.z, { geo: bush, m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y - 0.1, b.z), q.clone(), new THREE.Vector3(b.s, b.s, b.s)), color: null });
      }
      for (let i = 0; i < buckets.length; i++) {
        if (!buckets[i].length) continue;
        const mesh = new THREE.Mesh(DR.merge(buckets[i]), this.forestMat);
        mesh.castShadow = this.q.shadows && this.q.treeShadows;
        mesh.receiveShadow = this.q.shadows;
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        this.cells.push({ mesh, x: ((i % NC) + 0.5) * CS, z: (Math.floor(i / NC) + 0.5) * CS });
      }
      this.grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    }

    buildGrassCell(key) {
      const W = this.W,
        T = this.T;
      const cx = key % 16,
        cz = Math.floor(key / 16);
      const r = DR.rng(key * 7919 + 13);
      const pos = [],
        col = [];
      const n = this.q.grassDensity;
      const base = DR.col(0x5e5a34),
        tipA = DR.col(0xcdb873),
        tipB = DR.col(0xa3a05a);
      for (let i = 0; i < n; i++) {
        const x = (cx + r()) * 32,
          z = (cz + r()) * 32;
        const a = r(),
          b = r(),
          c = r();
        const k = T.idxAt(x, z);
        const m = T.mat[k];
        let p = m === M.GRASS ? 0.75 : m === M.MOSS ? 0.4 : m === M.MUD ? 0.12 : m === M.GRAVEL ? 0.1 : 0.03;
        const rd = W.roadDist(x, z);
        if (rd < 2.7) p = 0;
        else if (rd < 9) p = Math.min(1, p * 1.4);
        if (a > p || T.trk[k] > 12 || T.H0[k] - T.H[k] > 0.03) continue;
        const y = T.height(x, z);
        if (y < W.waterY + 0.05) continue;
        const blades = 4 + ((b * 3) | 0);
        const hgt = 0.3 + c * 0.45;
        const tip = b < 0.5 ? tipA : tipB;
        for (let bl = 0; bl < blades; bl++) {
          const ang = (bl / blades) * 6.283 + a * 9;
          const lean = 0.12 + r() * 0.18;
          const dx = Math.cos(ang),
            dz = Math.sin(ang);
          const w = 0.05 + r() * 0.045;
          const ox = x + dx * 0.06,
            oz = z + dz * 0.06;
          pos.push(ox - dz * w, y - 0.02, oz + dx * w, ox + dz * w, y - 0.02, oz - dx * w, ox + dx * lean, y + hgt * (0.8 + r() * 0.4), oz + dz * lean);
          const s = 0.85 + r() * 0.3;
          col.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r * s, tip.g * s, tip.b * s);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const nor = new Float32Array(pos.length);
      for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.grassMat);
      mesh.receiveShadow = this.q.shadows;
      mesh.matrixAutoUpdate = false;
      return mesh;
    }

    buildStructures() {
      const W = this.W,
        scene = this.scene;
      const parts = [];
      const v = new THREE.Vector3(),
        q = new THREE.Quaternion(),
        s = new THREE.Vector3(1, 1, 1);
      for (const st of W.structs) {
        const l = st.loc;
        for (const p of st.parts) {
          let geo, y;
          if (p.k === 'box') {
            geo = new THREE.BoxGeometry(p.sx, p.sy, p.sz);
            y = l.y + p.y + p.sy / 2;
            q.identity();
          } else {
            geo = new THREE.CylinderGeometry(p.r, p.r, p.h, 10);
            if (p.axis === 'y') {
              y = l.y + p.y + p.h / 2;
              q.identity();
            } else {
              y = l.y + p.y;
              q.setFromEuler(new THREE.Euler(p.axis === 'z' ? Math.PI / 2 : 0, 0, p.axis === 'x' ? Math.PI / 2 : 0));
            }
          }
          if (p.axis === 'y' && l.tower) y = W.T.height(l.x + p.x, l.z + p.z) + p.h / 2 - 0.3;
          v.set(l.x + p.x, y, l.z + p.z);
          const sh = 0.9 + DR.hash2((p.x * 10) | 0, (p.z * 10) | 0) * 0.2;
          parts.push({ geo, m: new THREE.Matrix4().compose(v.clone(), q.clone(), s), color: DR.col(p.col).multiplyScalar(sh) });
        }
      }
      const mesh = new THREE.Mesh(DR.merge(parts), new THREE.MeshLambertMaterial({ vertexColors: true }));
      mesh.castShadow = mesh.receiveShadow = this.q.shadows;
      scene.add(mesh);
      // signs
      const sign = (text, x, y, z, ry, w) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.25), new THREE.MeshLambertMaterial({ map: signTexture(text, 512, 128) }));
        m.position.set(x, y, z);
        m.rotation.y = ry;
        scene.add(m);
      };
      const L = W.loc;
      sign('GARAGE', L.garage.x, L.garage.y + 4.95, L.garage.z + 9.3, Math.PI, 5);
      sign('SAWMILL', L.sawmill.x - 7, L.sawmill.y + 4.2, L.sawmill.z - 5.45, 0, 6);
      sign('FUEL DEPOT', L.fuel.x + 10.5, L.fuel.y + 2.0, L.fuel.z + 6.45, 0, 3);
      sign('LOG YARD', L.logyard.x + 14, L.logyard.y + 2.0, L.logyard.z + 0.65, 0, 3);
      // zone beacons
      const beam = beamTexture();
      for (const l of W.locations) {
        const g = new THREE.Group();
        const color = l.tower ? 0x8fe3d0 : 0xffb35c;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(l.r - 0.35, l.r, 56),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.12;
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 1.1, 34, 20, 1, true),
          new THREE.MeshBasicMaterial({ color, map: beam, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
        );
        col.position.y = 17;
        g.add(ring, col);
        g.position.set(l.x, l.tower ? W.T.height(l.x, l.z) : l.y, l.z);
        g.userData = { ring, col };
        scene.add(g);
        this.markers[l.id] = g;
      }
      this.logPiles = [];
      // pile of delivered logs at the sawmill (grows with deliveries)
      const bark = new THREE.MeshLambertMaterial({ map: DR.barkTexture() });
      const lg = new THREE.CylinderGeometry(0.28, 0.3, 4.4, 10);
      lg.rotateZ(Math.PI / 2);
      for (let i = 0; i < 16; i++) {
        const row = i < 6 ? 0 : i < 11 ? 1 : i < 14 ? 2 : 3;
        const idx = row === 0 ? i : row === 1 ? i - 6 : row === 2 ? i - 11 : i - 14;
        const m = new THREE.Mesh(lg, bark);
        m.position.set(L.sawmill.x + 9, L.sawmill.y + 0.3 + row * 0.5, L.sawmill.z + 4 + idx * 0.6 + row * 0.3);
        m.castShadow = true;
        m.visible = false;
        scene.add(m);
        this.logPiles.push(m);
      }
    }
    setDelivered(n) {
      this.logPiles.forEach((m, i) => (m.visible = i < n * 4));
    }

    buildWater() {
      const W = this.W;
      const nt = waterNormals();
      nt.repeat.set(70, 70);
      this.waterTex = nt;
      const mat = new THREE.MeshStandardMaterial({
        color: DR.col(0x4f5a4f),
        roughness: 0.06,
        metalness: 0.05,
        transparent: true,
        opacity: 0.84,
        normalMap: nt,
        normalScale: new THREE.Vector2(0.3, 0.3),
        envMapIntensity: 1.1,
      });
      const g = new THREE.PlaneGeometry(W.size + 300, W.size + 300, 1, 1);
      g.rotateX(-Math.PI / 2);
      const m = (this.water = new THREE.Mesh(g, mat));
      m.position.set(W.size / 2, W.waterY, W.size / 2);
      m.renderOrder = 1;
      this.scene.add(m);
    }

    // per-frame: LOD, culling, grass streaming, sun follow, water flow
    update(dt, cam, focus) {
      this.time += dt;
      const q = this.q;
      this.T.update(cam.position.x, cam.position.z, q.nearR, q.midR, 3, false);
      const fx = cam.position.x,
        fz = cam.position.z;
      const vis = q.drawDist + 46;
      const half = this.T.CC * this.T.cell * 0.5;
      for (const ch of this.T.chunks) {
        const cx = ch.ci * 2 * half + half,
          cz = ch.cj * 2 * half + half;
        ch.mesh.visible = Math.hypot(Math.max(0, Math.abs(cx - fx) - half), Math.max(0, Math.abs(cz - fz) - half)) < q.drawDist + 40;
      }
      for (const c of this.cells) c.mesh.visible = Math.hypot(c.x - fx, c.z - fz) < vis;
      // grass
      if (q.grassDensity > 0) {
        const R = q.grassDist;
        const a0 = Math.max(0, Math.floor((fx - R) / 32)),
          a1 = Math.min(15, Math.floor((fx + R) / 32));
        const b0 = Math.max(0, Math.floor((fz - R) / 32)),
          b1 = Math.min(15, Math.floor((fz + R) / 32));
        let built = 0;
        for (let b = b0; b <= b1; b++)
          for (let a = a0; a <= a1; a++) {
            const key = b * 16 + a;
            const d = Math.hypot((a + 0.5) * 32 - fx, (b + 0.5) * 32 - fz);
            if (d > R + 23) continue;
            let e = this.grass.get(key);
            const dirty = this.grassDirty.has(key) && (!e || this.time - e.t > 1.2);
            if ((!e || dirty) && built < 1) {
              if (e) {
                this.scene.remove(e.mesh);
                e.mesh.geometry.dispose();
              }
              e = { mesh: this.buildGrassCell(key), t: this.time };
              this.scene.add(e.mesh);
              this.grass.set(key, e);
              this.grassDirty.delete(key);
              built++;
            }
          }
        for (const [key, e] of this.grass) {
          const a = key % 16,
            b = Math.floor(key / 16);
          const d = Math.hypot((a + 0.5) * 32 - fx, (b + 0.5) * 32 - fz);
          e.mesh.visible = d < R + 23;
          if (d > R + 90) {
            this.scene.remove(e.mesh);
            e.mesh.geometry.dispose();
            this.grass.delete(key);
          }
        }
      }
      // sun shadow follows the focus point, snapped to texels
      const sun = this.sun;
      const step = 68 / q.shadowSize;
      const sx = Math.round(focus.x / step) * step,
        sz = Math.round(focus.z / step) * step;
      sun.target.position.set(sx, focus.y, sz);
      sun.position.copy(sun.target.position).addScaledVector(this.sunDir, 140);
      this.sky.position.copy(cam.position);
      this.waterTex.offset.y -= dt * 0.012;
      this.waterTex.offset.x += dt * 0.003;
      for (const id in this.markers) {
        const mk = this.markers[id];
        // fade the beam out when the camera is inside or close to it
        const dx = cam.position.x - mk.position.x, dz = cam.position.z - mk.position.z;
        const near = DR.smooth(8, 30, Math.hypot(dx, dz));
        mk.userData.col.material.opacity = (0.55 + 0.2 * Math.sin(this.time * 2.4)) * (mk.userData.hi ? 1 : 0.35) * near;
        mk.userData.col.visible = near > 0.01;
        mk.userData.ring.material.opacity = mk.userData.hi ? 0.7 : 0.25;
      }
    }
    highlight(ids) {
      for (const id in this.markers) this.markers[id].userData.hi = ids.includes(id);
    }
  }
  DR.Scenery = Scenery;
  DR.SKY = SKY;
})();
