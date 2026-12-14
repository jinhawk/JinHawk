/* Deep Rut — deformable heightfield terrain with LOD chunk meshes */
(function () {
  'use strict';
  const DR = window.DR;

  const MAT = (DR.MAT = { GRASS: 0, DIRT: 1, MUD: 2, DEEP: 3, ROCK: 4, GRAVEL: 5, MOSS: 6, SNOW: 7 });
  // mu: tyre friction, bear: bearing strength kPa, depth: how far it can be pushed down (m),
  // crr: rolling resistance, wet: base wetness (shine/darkness)
  DR.MATP = [
    { name: 'Grass', mu: 0.78, bear: 70, depth: 0.07, crr: 0.035, wet: 0.0, c1: 0x6f6a3b, c2: 0x5d5334 },
    { name: 'Dirt road', mu: 0.86, bear: 90, depth: 0.12, crr: 0.02, wet: 0.12, c1: 0x7e6d56, c2: 0x6b5b46 },
    { name: 'Mud', mu: 0.56, bear: 30, depth: 0.32, crr: 0.06, wet: 0.62, c1: 0x4d4030, c2: 0x433628 },
    { name: 'Deep mud', mu: 0.46, bear: 17, depth: 0.5, crr: 0.09, wet: 0.92, c1: 0x3b3024, c2: 0x32291e },
    { name: 'Rock', mu: 0.9, bear: 1e9, depth: 0.0, crr: 0.015, wet: 0.0, c1: 0x86837b, c2: 0x6f6c65 },
    { name: 'Gravel', mu: 0.8, bear: 130, depth: 0.04, crr: 0.025, wet: 0.2, c1: 0x7b7463, c2: 0x676150 },
    { name: 'Moss', mu: 0.72, bear: 55, depth: 0.09, crr: 0.04, wet: 0.1, c1: 0x4f522f, c2: 0x5b4c31 },
    { name: 'Snow', mu: 0.42, bear: 40, depth: 0.2, crr: 0.05, wet: 0.3, c1: 0xe4e6e4, c2: 0xc9cfd2 },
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
        Wt = g.attributes.wet.array;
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
          let cr = (a.r + (b.r - a.r) * t) * dark,
            cg = (a.g + (b.g - a.g) * t) * dark,
            cb = (a.b + (b.b - a.b) * t) * dark;
          if (mp.wet > 0.5 && sink > 0.12) {
            // muddy water pooling in deep ruts
            const pk = DR.smooth(0.12, 0.3, sink) * 0.7;
            cr += (0.045 - cr) * pk;
            cg += (0.042 - cg) * pk;
            cb += (0.034 - cb) * pk;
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
        }
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.normal.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
      g.attributes.wet.needsUpdate = true;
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

  // Terrain material: vertex colours + tiled detail texture + wetness-driven shine
  DR.makeTerrainMaterial = function (detailTex) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
    m.userData.uRain = { value: 0 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uDetail = { value: detailTex };
      sh.uniforms.uRain = m.userData.uRain;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float wet;\nvarying float vWet;\nvarying vec2 vXZ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = wet; vXZ = position.xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nuniform float uRain;\nvarying float vWet;\nvarying vec2 vXZ;')
        .replace(
          '#include <map_fragment>',
          'vec3 dA = texture2D(uDetail, vXZ*0.37).rgb; vec3 dB = texture2D(uDetail, vXZ*0.047+0.31).rgb;\n' +
            'diffuseColor.rgb *= (0.62 + 0.76*dA.r) * (0.78 + 0.44*dB.g) * (1.0 - 0.16*uRain);'
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = mix(roughness, 0.22 + 0.25*dA.b, smoothstep(0.38, 0.95, max(vWet, uRain*0.62)));'
        );
    };
    return m;
  };
})();
