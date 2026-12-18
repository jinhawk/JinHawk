/* Deep Rut — deformable heightfield terrain with LOD chunk meshes */
(function () {
  'use strict';
  const DR = window.DR;

  const MAT = (DR.MAT = { GRASS: 0, DIRT: 1, MUD: 2, DEEP: 3, ROCK: 4, GRAVEL: 5, MOSS: 6, SNOW: 7, SAND: 8, REDROCK: 9 });
  // mu: tyre friction, bear: bearing strength kPa, depth: how far it can be pushed down (m),
  // crr: rolling resistance, wet: base wetness (shine/darkness)
  DR.MATP = [
    { name: 'Grass', mu: 0.78, bear: 70, depth: 0.07, crr: 0.035, wet: 0.0, c1: 0x5b6236, c2: 0x4d522e },
    { name: 'Dirt road', mu: 0.86, bear: 90, depth: 0.12, crr: 0.02, wet: 0.12, c1: 0x76664f, c2: 0x645541 },
    { name: 'Mud', mu: 0.56, bear: 27, depth: 0.36, crr: 0.066, wet: 0.62, c1: 0x463a2b, c2: 0x3c3125 },
    { name: 'Deep mud', mu: 0.46, bear: 15, depth: 0.56, crr: 0.1, wet: 0.92, c1: 0x342a1f, c2: 0x2c241a },
    { name: 'Rock', mu: 0.9, bear: 1e9, depth: 0.0, crr: 0.015, wet: 0.0, c1: 0x7a7872, c2: 0x63625d },
    { name: 'Gravel', mu: 0.8, bear: 130, depth: 0.04, crr: 0.025, wet: 0.2, c1: 0x767060, c2: 0x615b4d },
    { name: 'Moss', mu: 0.72, bear: 55, depth: 0.09, crr: 0.04, wet: 0.1, c1: 0x46532d, c2: 0x544f2e },
    { name: 'Snow', mu: 0.42, bear: 40, depth: 0.2, crr: 0.05, wet: 0.3, c1: 0xe4e6e4, c2: 0xc9cfd2 },
    { name: 'Sand', mu: 0.6, bear: 42, depth: 0.17, crr: 0.075, wet: 0.0, c1: 0xdcae7e, c2: 0xc99a6a },
    { name: 'Red rock', mu: 0.92, bear: 1e9, depth: 0.0, crr: 0.015, wet: 0.0, c1: 0xc27a52, c2: 0xa8623f },
  ];

  class Terrain {
    constructor(size, cell, waterY) {
      this.size = size;
      this.cell = cell;
      this.waterY = waterY;
      this.N = Math.round(size / cell);
      this.S = this.N + 1;
      const n = this.S * this.S;
      this.H = new Float32Array(n);
      this.H0 = null; // undeformed copy, set after generation
      this.mat = new Uint8Array(n);
      this.wet = new Uint8Array(n);
      this.trk = new Uint8Array(n);
      this.tint = new Uint8Array(n);
      this.CC = 64; // cells per chunk side
      this.nc = this.N / this.CC;
      this.chunks = [];
      this.time = 0;
    }

    // Height matching the rendered triangulation (diagonal from (i+1,j) to (i,j+1))
    height(x, z) {
      const c = this.cell,
        N = this.N;
      let fx = x / c,
        fz = z / c;
      if (fx < 0) fx = 0;
      else if (fx > N - 1e-4) fx = N - 1e-4;
      if (fz < 0) fz = 0;
      else if (fz > N - 1e-4) fz = N - 1e-4;
      const i = fx | 0,
        j = fz | 0,
        tx = fx - i,
        tz = fz - j,
        S = this.S,
        H = this.H,
        k = j * S + i;
      if (tx + tz <= 1) return H[k] + (H[k + 1] - H[k]) * tx + (H[k + S] - H[k]) * tz;
      const h11 = H[k + S + 1];
      return h11 + (H[k + S] - h11) * (1 - tx) + (H[k + 1] - h11) * (1 - tz);
    }
    // Smooth bilinear height of an arbitrary array
    sampleArr(A, x, z) {
      const c = this.cell,
        N = this.N;
      let fx = DR.clamp(x / c, 0, N - 1e-4),
        fz = DR.clamp(z / c, 0, N - 1e-4);
      const i = fx | 0,
        j = fz | 0,
        tx = fx - i,
        tz = fz - j,
        S = this.S,
        k = j * S + i;
      return (A[k] * (1 - tx) + A[k + 1] * tx) * (1 - tz) + (A[k + S] * (1 - tx) + A[k + S + 1] * tx) * tz;
    }
    normal(x, z, out) {
      const e = this.cell;
      out.set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e)).normalize();
      return out;
    }
    idxAt(x, z) {
      const i = DR.clamp(Math.round(x / this.cell), 0, this.N),
        j = DR.clamp(Math.round(z / this.cell), 0, this.N);
      return j * this.S + i;
    }
    matAt(x, z) {
      return this.mat[this.idxAt(x, z)];
    }
    // how far the ground has been pushed below its original level
    sinkAt(x, z) {
      const k = this.idxAt(x, z);
      return Math.max(0, this.H0[k] - this.H[k]);
    }

    // Push the ground down under a tyre. targetDepth: compaction depth, dig: extra digging (m)
    deform(x, z, radius, targetDepth, dig, wetAdd, trkAdd, fx, fz) {
      const c = this.cell,
        S = this.S,
        N = this.N;
      const i0 = Math.max(1, Math.floor((x - radius) / c)),
        i1 = Math.min(N - 1, Math.ceil((x + radius) / c));
      const j0 = Math.max(1, Math.floor((z - radius) / c)),
        j1 = Math.min(N - 1, Math.ceil((z + radius) / c));
      const r2 = radius * radius;
      let changed = false,
        moved = 0;
      const rain = DR.weather ? DR.weather.wet : 0;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const dx = i * c - x,
            dz = j * c - z,
            d2 = dx * dx + dz * dz;
          if (d2 > r2) continue;
          const w = 1 - (Math.sqrt(d2) / radius) * 0.55;
          const k = j * S + i;
          const mp = DR.MATP[this.mat[k]];
          if (trkAdd) {
            const t = Math.min(255, this.trk[k] + trkAdd * w);
            if ((t >> 4) !== (this.trk[k] >> 4)) changed = true;
            this.trk[k] = t;
          }
          if (mp.depth <= 0) continue;
          const depth = mp.depth * (1 + rain * 0.35);
          const floor = this.H0[k] - depth;
          let h = this.H[k];
          const tgt = Math.max(floor, this.H0[k] - Math.min(targetDepth, depth) * w);
          if (h > tgt) h += (tgt - h) * 0.35;
          if (dig > 0) h = Math.max(floor, h - dig * w);
          if (this.H[k] - h > 0.002) changed = true;
          if (h < this.H[k]) {
            if (mp.wet > 0.5) moved += this.H[k] - h;
            this.H[k] = h;
          }
          if (wetAdd) {
            const nw = Math.min(255, this.wet[k] + wetAdd * w);
            if ((nw >> 4) !== (this.wet[k] >> 4)) changed = true;
            this.wet[k] = nw;
          }
        }
      }
      // displaced mud squeezes up into a berm around the tyre
      if (moved > 0.0005) {
        const ro = radius + 0.75,
          ro2 = ro * ro;
        const a0 = Math.max(1, Math.floor((x - ro) / c)),
          a1 = Math.min(N - 1, Math.ceil((x + ro) / c));
        const b0 = Math.max(1, Math.floor((z - ro) / c)),
          b1 = Math.min(N - 1, Math.ceil((z + ro) / c));
        let cells = 0;
        for (let pass = 0; pass < 2; pass++) {
          const add = pass ? (moved * 0.4) / Math.max(1, cells) : 0;
          for (let j = b0; j <= b1; j++)
            for (let i = a0; i <= a1; i++) {
              const dx = i * c - x,
                dz = j * c - z,
                d2 = dx * dx + dz * dz;
              if (d2 <= r2 || d2 > ro2) continue;
              // mud is squeezed out to the sides and flung behind, never piled in front
              if (fx !== undefined && dx * fx + dz * fz > 0.25 * Math.sqrt(d2)) continue;
              const k = j * S + i;
              if (DR.MATP[this.mat[k]].wet < 0.5) continue;
              if (!pass) cells++;
              else {
                const cap = this.H0[k] + 0.12;
                if (this.H[k] < cap) this.H[k] = Math.min(cap, this.H[k] + add);
              }
            }
        }
        if (cells) this.markDirty(a0 - 1, b0 - 1, a1 + 1, b1 + 1);
      }
      if (changed) this.markDirty(i0 - 1, j0 - 1, i1 + 1, j1 + 1);
    }
    markDirty(i0, j0, i1, j1) {
      if (!this.chunks.length) return;
      const CC = this.CC,
        nc = this.nc;
      const a0 = DR.clamp(Math.floor(i0 / CC), 0, nc - 1),
        a1 = DR.clamp(Math.floor(i1 / CC), 0, nc - 1);
      const b0 = DR.clamp(Math.floor(j0 / CC), 0, nc - 1),
        b1 = DR.clamp(Math.floor(j1 / CC), 0, nc - 1);
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) this.chunks[b * nc + a].dirty = true;
    }

    // ---------- rendering ----------
    buildMeshes(scene, material) {
      this.material = material;
      const lin = DR.MATP.map((m) => [DR.col(m.c1), DR.col(m.c2)]);
      this.matLin = lin;
      this.lodSteps = [1, 2, 4];
      this.indexes = this.lodSteps.map((st) => this.makeIndex(this.CC / st));
      this.pools = [[], [], []];
      const nc = this.nc;
      for (let cj = 0; cj < nc; cj++) {
        for (let ci = 0; ci < nc; ci++) {
          const mesh = new THREE.Mesh(undefined, material);
          mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          const ch = { ci, cj, mesh, lod: -1, geo: null, dirty: false, last: 0 };
          this.chunks.push(ch);
          this.setLod(ch, 2);
          scene.add(mesh);
        }
      }
    }
    makeIndex(n) {
      const vs = n + 1,
        grid = vs * vs;
      const idx = [];
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const a = j * vs + i,
            b = a + 1,
            c = a + vs,
            d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      for (let k = 0; k < n; k++) {
        // north edge (j=0) faces -z
        let e0 = k,
          e1 = k + 1,
          s0 = grid + k,
          s1 = grid + k + 1;
        idx.push(e0, e1, s0, e1, s1, s0);
        // south edge (j=n) faces +z
        e0 = n * vs + k;
        e1 = e0 + 1;
        s0 = grid + vs + k;
        s1 = s0 + 1;
        idx.push(e0, s0, e1, e1, s0, s1);
        // west edge (i=0) faces -x
        e0 = k * vs;
        e1 = (k + 1) * vs;
        s0 = grid + 2 * vs + k;
        s1 = s0 + 1;
        idx.push(e0, s0, e1, e1, s0, s1);
        // east edge (i=n) faces +x
        e0 = k * vs + n;
        e1 = (k + 1) * vs + n;
        s0 = grid + 3 * vs + k;
        s1 = s0 + 1;
        idx.push(e0, e1, s0, e1, s1, s0);
      }
      return new THREE.BufferAttribute(new Uint16Array(idx), 1);
    }
    allocGeo(l) {
      const pool = this.pools[l];
      if (pool.length) return pool.pop();
      const n = this.CC / this.lodSteps[l],
        vs = n + 1,
        nv = vs * vs + 4 * vs;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('wet', new THREE.BufferAttribute(new Float32Array(nv), 1).setUsage(THREE.DynamicDrawUsage));
      // surf: mud, gravel, puddle, road offset (99 = off road, +20 = trail)
      g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(nv * 4), 4).setUsage(THREE.DynamicDrawUsage));
      g.setIndex(this.indexes[l]);
      g.boundingSphere = new THREE.Sphere();
      g.userData.lod = l;
      return g;
    }
    setLod(ch, l) {
      if (ch.lod === l) return;
      if (ch.geo && ch.lod < 2) this.pools[ch.lod].push(ch.geo);
      // far LOD geometry is kept per chunk
      let g;
      if (l === 2) {
        if (!ch.farGeo) ch.farGeo = this.allocGeo(2);
        g = ch.farGeo;
      } else g = this.allocGeo(l);
      ch.lod = l;
      ch.geo = g;
      this.fillGeo(ch);
      ch.mesh.geometry = g;
    }
    fillGeo(ch) {
      const g = ch.geo,
        l = ch.lod,
        st = this.lodSteps[l],
        n = this.CC / st,
        vs = n + 1;
      const P = g.attributes.position.array,
        Nn = g.attributes.normal.array,
        C = g.attributes.color.array,
        Wt = g.attributes.wet.array,
        SF = g.attributes.surf.array;
      const RL = this.rlat,
        RT = this.rtyp;
      const H = this.H,
        H0 = this.H0,
        S = this.S,
        c = this.cell,
        N = this.N,
        M = this.mat,
        WE = this.wet,
        TR = this.trk,
        TI = this.tint,
        lin = this.matLin,
        wy = this.waterY;
      const i0 = ch.ci * this.CC,
        j0 = ch.cj * this.CC;
      let minH = 1e9,
        maxH = -1e9;
      for (let gj = 0; gj <= n; gj++) {
        const j = j0 + gj * st;
        for (let gi = 0; gi <= n; gi++) {
          const i = i0 + gi * st;
          const k = j * S + i,
            v = gj * vs + gi,
            o = v * 3;
          const h = H[k];
          if (h < minH) minH = h;
          if (h > maxH) maxH = h;
          P[o] = i * c;
          P[o + 1] = h;
          P[o + 2] = j * c;
          const il = i - st >= 0 ? i - st : i,
            ir = i + st <= N ? i + st : i;
          const jd = j - st >= 0 ? j - st : j,
            ju = j + st <= N ? j + st : j;
          let nx = (H[j * S + il] - H[j * S + ir]) / ((ir - il) * c),
            nz = (H[jd * S + i] - H[ju * S + i]) / ((ju - jd) * c);
          const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
          Nn[o] = nx * inv;
          Nn[o + 1] = inv;
          Nn[o + 2] = nz * inv;
          // colour
          const mi = M[k],
            mp = DR.MATP[mi],
            t = TI[k] / 255,
            a = lin[mi][0],
            b = lin[mi][1];
          const sink = H0[k] - h;
          let wet = Math.max(mp.wet, WE[k] / 255) + Math.max(0, sink) * 1.6;
          if (h < wy + 0.35) wet = Math.max(wet, 0.75 - (h - wy) * 1.2);
          wet = wet > 1 ? 1 : wet;
          const sp = 0.9 + DR.hash2(i, j) * 0.2;
          const dark = (1 - 0.42 * wet) * (1 - (TR[k] / 255) * 0.3) * sp;
          let pud = 0;
          let cr = (a.r + (b.r - a.r) * t) * dark,
            cg = (a.g + (b.g - a.g) * t) * dark,
            cb = (a.b + (b.b - a.b) * t) * dark;
          if (mi === 9) {
            // sandstone strata: pale and dark bands that follow the height, a little wavy
            const bnd = Math.sin(h * 2.4 + Math.sin(h * 0.7 + i * 0.013 + j * 0.011) * 1.6);
            const pale = 0.86 + 0.24 * (0.5 + 0.5 * bnd) + (DR.hash2(i >> 1, Math.floor(h * 3)) - 0.5) * 0.08;
            cr *= pale;
            cg *= pale * (0.97 + 0.05 * bnd);
            cb *= pale * (0.95 + 0.06 * bnd);
          }
          if (mp.wet > 0.5 && sink > 0.12) {
            // muddy water pooling in deep ruts
            const pk = DR.smooth(0.12, 0.3, sink) * 0.7;
            cr += (0.045 - cr) * pk;
            cg += (0.042 - cg) * pk;
            cb += (0.034 - cb) * pk;
            pud = DR.smooth(0.14, 0.32, sink);
            wet = 1;
          } else if (sink < -0.02) {
            // fresh berm: lighter, churned mud
            cr *= 1.12;
            cg *= 1.1;
            cb *= 1.06;
          }
          if (mi === 7 && sink > 0.04) {
            // packed snow tracks
            cr *= 0.82;
            cg *= 0.84;
            cb *= 0.88;
          }
          C[o] = cr;
          C[o + 1] = cg;
          C[o + 2] = cb;
          Wt[v] = wet;
          const so = v * 4;
          // x: mud amount (negative: -1 sand, -2 red rock), y: gravel
          SF[so] = mi === 3 ? 1 : mi === 2 ? 0.75 : mi === 1 || mi === 0 ? Math.max(0, WE[k] / 255 - 0.35) * 0.8 : mi === 8 ? -1 : mi === 9 ? -2 : 0;
          SF[so + 1] = mi === 5 ? 1 : mi === 1 ? 0.45 : mi === 4 ? 0.25 : mi === 9 ? 0.2 : 0;
          SF[so + 2] = pud;
          let lat = 99;
          if (RL && RL[k] !== -128) lat = RL[k] * 0.06 + (RT[k] === 2 ? 20 : 0);
          SF[so + 3] = lat;
        }
      }
      // skirts
      const grid = vs * vs,
        drop = 0.4 + st * c * 1.5;
      for (let e = 0; e < 4; e++) {
        for (let k = 0; k < vs; k++) {
          const src = e === 0 ? k : e === 1 ? n * vs + k : e === 2 ? k * vs : k * vs + n;
          const dst = grid + e * vs + k;
          P[dst * 3] = P[src * 3];
          P[dst * 3 + 1] = P[src * 3 + 1] - drop;
          P[dst * 3 + 2] = P[src * 3 + 2];
          for (let q = 0; q < 3; q++) {
            Nn[dst * 3 + q] = Nn[src * 3 + q];
            C[dst * 3 + q] = C[src * 3 + q] * 0.8;
          }
          Wt[dst] = Wt[src];
          for (let q = 0; q < 4; q++) SF[dst * 4 + q] = SF[src * 4 + q];
        }
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.normal.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
      g.attributes.wet.needsUpdate = true;
      g.attributes.surf.needsUpdate = true;
      const half = this.CC * c * 0.5;
      const cy = (minH + maxH) * 0.5;
      g.boundingSphere.center.set(i0 * c + half, cy, j0 * c + half);
      g.boundingSphere.radius = Math.sqrt(2 * half * half + ((maxH - minH) * 0.5 + drop) ** 2);
      ch.dirty = false;
    }
    // choose LOD per chunk by distance; rebuild a few dirty ones
    update(px, pz, nearR, midR, budget, force) {
      this.time += 1;
      const half = this.CC * this.cell * 0.5;
      let changes = 0;
      const want = [];
      for (const ch of this.chunks) {
        const cx = ch.ci * this.CC * this.cell + half,
          cz = ch.cj * this.CC * this.cell + half;
        const dx = Math.max(0, Math.abs(px - cx) - half),
          dz = Math.max(0, Math.abs(pz - cz) - half);
        const d = Math.hypot(dx, dz);
        const hy = 6;
        let l = ch.lod;
        if (d < nearR) l = 0;
        else if (d < midR) l = ch.lod === 0 && d < nearR + hy ? 0 : 1;
        else l = ch.lod === 1 && d < midR + hy ? 1 : 2;
        if (l !== ch.lod) want.push([d, ch, l]);
      }
      want.sort((a, b) => a[0] - b[0]);
      for (const [, ch, l] of want) {
        if (!force && changes >= budget) break;
        this.setLod(ch, l);
        changes++;
      }
      let rebuilt = 0;
      for (const ch of this.chunks) {
        if (ch.dirty && ch.lod < 2 && this.time - ch.last > 3) {
          this.fillGeo(ch);
          ch.last = this.time;
          if (++rebuilt >= 2) break;
        }
      }
    }
  }
  DR.Terrain = Terrain;

  // Terrain material: vertex colours + tiled detail texture, procedural bump for mud lumps and
  // gravel, wheel tracks on the roads, glossy wet mud and standing water in ruts (and in rain)
  const TERRAIN_GLSL = `
float trH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float trN(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(trH(i), trH(i+vec2(1.0,0.0)), u.x), mix(trH(i+vec2(0.0,1.0)), trH(i+vec2(1.0,1.0)), u.x), u.y); }
// cellular noise: distances to the nearest and second-nearest feature point (clods, crack networks)
vec2 trCell(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 r = g + vec2(trH(i + g), trH(i + g + 17.3)) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return vec2(sqrt(d1), sqrt(d2)); }
`;
  DR.makeTerrainMaterial = function (detailTex) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
    m.userData.uRain = { value: 0 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uDetail = { value: detailTex };
      sh.uniforms.uRain = m.userData.uRain;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float wet;\nattribute vec4 surf;\nvarying float vWet;\nvarying vec2 vXZ;\nvarying vec4 vSurf;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = wet; vXZ = position.xz; vSurf = surf;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nuniform float uRain;\nvarying float vWet;\nvarying vec2 vXZ;\nvarying vec4 vSurf;\n' + TERRAIN_GLSL)
        .replace(
          '#include <map_fragment>',
          `vec3 dA = texture2D(uDetail, vXZ*0.37).rgb; vec3 dB = texture2D(uDetail, vXZ*0.047+0.31).rgb;
float tMud = clamp(vSurf.x, 0.0, 1.0), tGrav = clamp(vSurf.y, 0.0, 1.0);
float tRed = clamp(-vSurf.x - 1.0, 0.0, 1.0), tSand = clamp(-vSurf.x, 0.0, 1.0) - tRed;
float tLat = vSurf.w;
float tTrail = step(12.0, tLat) * step(tLat, 40.0);
float tRoad = step(tLat, 40.0);
float tL = abs(tLat - 20.0 * tTrail);
// two compacted wheel lanes, a loose crown between them, ragged grassy edges
float tLane = tRoad * (1.0 - smoothstep(0.16, 0.42, abs(tL - 0.88 + (dB.r - 0.5) * 0.25)));
float tCrown = tRoad * (1.0 - smoothstep(0.32, 0.6, tL));
float tEdge = tRoad * smoothstep(1.6, 2.7, tL + (dA.g - 0.5) * 1.1);
float tViewD = length(vViewPosition);
float tNear = 1.0 - smoothstep(7.0, 32.0, tViewD);
float tMid = 1.0 - smoothstep(25.0, 90.0, tViewD);
// procedural relief: mud lumps (45, 19 and 9 cm) and stones (7 cm)
float nLump = tMid > 0.0 ? trN(vXZ * 2.2) * 0.6 + trN(vXZ * 5.3 + 7.1) * 0.3 + trN(vXZ * 11.0 + 3.3) * 0.1 * tNear : 0.5;
float nStone = tNear > 0.0 ? trN(vXZ * 14.0 + 1.7) : 0.5;
float rip = 0.5 + 0.5 * sin(dot(vXZ, vec2(1.1, 2.7)) * 2.4 + dA.r * 5.0 + dB.b * 3.0);
// mud up close: crumbly clods (about 6 cm) everywhere, and on the drier crests a crust split by
// a network of cracks (about 30 cm cells); wet and rained-on mud closes the cracks up
vec2 cellA = (tMud > 0.02 && tNear > 0.0) ? trCell(vXZ * 15.0) : vec2(0.5, 1.0);
vec2 cellB = (tMud > 0.02 && tMid > 0.0) ? trCell(vXZ * 3.2 + 5.0) : vec2(0.5, 1.0);
float tCrumb = (1.0 - smoothstep(0.05, 0.45, cellA.x)) * tNear * tMud;
float tDry = (1.0 - max(vWet, uRain)) * smoothstep(0.45, 0.78, nLump);
float tCrack = (1.0 - smoothstep(0.0, 0.07, cellB.y - cellB.x)) * tDry * tMud * tMid;
// rain collects in the wheel lanes and the low spots of mud
float tPud = max(clamp(vSurf.z, 0.0, 1.0), uRain * smoothstep(0.52, 0.72, dB.g * 0.7 + dA.b * 0.5) * max(tLane * (1.0 - tGrav * 0.5), tMud * 0.8));
tPud = max(tPud, tMud * uRain * smoothstep(0.32, 0.18, nLump) * 0.9);
diffuseColor.rgb *= (0.62 + 0.76*dA.r) * (0.78 + 0.44*dB.g) * (1.0 - 0.16*uRain);`
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
{
  vec3 c = diffuseColor.rgb;
  // pebbles: light stones and dark gaps on gravel and on road crowns
  float stoneK = (tGrav + tCrown * 0.6) * tNear;
  c *= 1.0 + smoothstep(0.62, 0.86, nStone) * 0.32 * stoneK - smoothstep(0.3, 0.12, nStone) * 0.2 * stoneK;
  // wheel lanes are packed darker and smoother, the crown between them is loose and lighter;
  // trails keep a grass strip down the middle
  c *= 1.0 - tLane * 0.3 * (1.0 - tMud * 0.5);
  c *= 1.0 + tCrown * 0.12 * (1.0 - tTrail) * (1.0 - tMud);
  vec3 grass = vec3(0.085, 0.1, 0.035) * (0.7 + 0.6 * dA.r);
  c = mix(c, grass, tTrail * tCrown * smoothstep(0.25, 0.55, dB.b + dA.r * 0.4) * 0.85);
  c = mix(c, grass * 1.1, tEdge * smoothstep(0.45, 0.7, dB.r + dA.b * 0.3) * 0.55 * (1.0 - tMud));
  // mud: dark wet slop in the hollows, lighter drying crust on the lumps, patches that lean red or
  // grey, pale crumbs, dark cracks in the crust
  c = mix(c, c * mix(0.7, 1.22, smoothstep(0.35, 0.75, nLump)), tMud);
  c *= mix(vec3(1.0), mix(vec3(0.94, 0.97, 1.02), vec3(1.1, 0.96, 0.86), trN(vXZ * 0.12 + 3.0)), tMud);
  c *= 1.0 + tCrumb * 0.2 - tCrack * 0.5;
  // sand: wind ripples with pale crests; red rock: darker cracks and lichen-free grain
  c *= 1.0 + tSand * (rip - 0.5) * 0.12 * tMid;
  c *= 1.0 - tRed * (smoothstep(0.3, 0.12, nStone) * 0.25 * tNear + smoothstep(0.42, 0.2, nLump) * 0.12);
  // standing muddy water
  c = mix(c, vec3(0.03, 0.025, 0.017) + c * 0.15, tPud * 0.85);
  diffuseColor.rgb = c;
}`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `float roughnessFactor = mix(roughness, 0.22 + 0.25*dA.b, smoothstep(0.38, 0.95, max(vWet, uRain*0.62)));
roughnessFactor = mix(roughnessFactor, 0.32 + 0.5 * smoothstep(0.35, 0.75, nLump), tMud * (0.6 + 0.4 * max(vWet, uRain)));
roughnessFactor = min(1.0, roughnessFactor + tCrumb * 0.15 + tCrack * 0.2);
roughnessFactor -= tLane * 0.08;
roughnessFactor = mix(roughnessFactor, 0.95, tSand * (1.0 - vWet));
roughnessFactor = mix(roughnessFactor, 0.06, tPud);`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  // bump: lumpy mud, stony gravel, gentle grass; standing water is flat
  float bh = tMud * nLump * 0.07 * tMid + (tGrav * 0.016 + tCrown * 0.008) * nStone * tNear + max(0.0, 1.0 - tMud - tGrav) * nLump * 0.015 * tMid;
  bh += tSand * rip * 0.018 * tMid + tRed * (nLump * 0.05 + nStone * 0.012 * tNear) * tMid;
  bh += tCrumb * 0.012 - tCrack * 0.02;
  bh *= 1.0 - tPud;
  vec2 dH = vec2(dFdx(bh), dFdy(bh));
  vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition);
  vec3 R1 = cross(sY, normal), R2 = cross(normal, sX);
  float det = dot(sX, R1);
  vec3 grad = sign(det) * (dH.x * R1 + dH.y * R2);
  normal = normalize(abs(det) * normal - grad);
}`
        );
    };
    return m;
  };
})();
