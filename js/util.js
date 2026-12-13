/* Deep Rut — shared helpers: math, seeded random, noise, paths, geometry merge */
(function () {
  'use strict';
  const DR = (window.DR = window.DR || {});

  DR.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  DR.lerp = (a, b, t) => a + (b - a) * t;
  DR.smooth = (e0, e1, x) => {
    let t = (x - e0) / (e1 - e0);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return t * t * (3 - 2 * t);
  };
  DR.approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

  // Seeded PRNG (mulberry32)
  DR.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Integer hash -> [0,1)
  DR.hash2 = (i, j) => {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  // 2D simplex noise, returns roughly [-1,1]
  DR.makeNoise = function (seed) {
    const r = DR.rng(seed);
    const perm = [];
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = perm[i];
      perm[i] = perm[j];
      perm[j] = t;
    }
    const p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const gx = [1, -1, 1, -1, 1, -1, 0, 0];
    const gy = [1, 1, -1, -1, 0, 0, 1, -1];
    const F2 = 0.5 * (Math.sqrt(3) - 1);
    const G2 = (3 - Math.sqrt(3)) / 6;
    function n2(x, y) {
      const s = (x + y) * F2;
      const i = Math.floor(x + s);
      const j = Math.floor(y + s);
      const t = (i + j) * G2;
      const x0 = x - (i - t);
      const y0 = y - (j - t);
      const i1 = x0 > y0 ? 1 : 0;
      const j1 = x0 > y0 ? 0 : 1;
      const x1 = x0 - i1 + G2;
      const y1 = y0 - j1 + G2;
      const x2 = x0 - 1 + 2 * G2;
      const y2 = y0 - 1 + 2 * G2;
      const ii = i & 255;
      const jj = j & 255;
      let n = 0;
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 > 0) {
        const g = p[ii + p[jj]] & 7;
        t0 *= t0;
        n += t0 * t0 * (gx[g] * x0 + gy[g] * y0);
      }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 > 0) {
        const g = p[ii + i1 + p[jj + j1]] & 7;
        t1 *= t1;
        n += t1 * t1 * (gx[g] * x1 + gy[g] * y1);
      }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 > 0) {
        const g = p[ii + 1 + p[jj + 1]] & 7;
        t2 *= t2;
        n += t2 * t2 * (gx[g] * x2 + gy[g] * y2);
      }
      return 70 * n;
    }
    n2.fbm = function (x, y, oct) {
      let a = 1,
        f = 1,
        s = 0,
        w = 0;
      for (let o = 0; o < oct; o++) {
        s += a * n2(x * f, y * f);
        w += a;
        a *= 0.5;
        f *= 2.03;
      }
      return s / w;
    };
    return n2;
  };

  // Catmull-Rom path through [[x,z],...] resampled at ~uniform spacing.
  // Returns [{x,z,s,tx,tz}] where s is arc length and (tx,tz) the unit tangent.
  DR.samplePath = function (pts, step) {
    const dense = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)],
        p1 = pts[i],
        p2 = pts[i + 1],
        p3 = pts[Math.min(pts.length - 1, i + 2)];
      const n = Math.max(8, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 0.2));
      for (let k = 0; k < n; k++) {
        const t = k / n,
          t2 = t * t,
          t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    dense.push(pts[pts.length - 1].slice());
    const out = [{ x: dense[0][0], z: dense[0][1], s: 0 }];
    let s = 0,
      acc = 0;
    for (let i = 1; i < dense.length; i++) {
      const d = Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
      s += d;
      acc += d;
      if (acc >= step) {
        acc = 0;
        out.push({ x: dense[i][0], z: dense[i][1], s });
      }
    }
    if (acc > step * 0.3) {
      const L = dense[dense.length - 1];
      out.push({ x: L[0], z: L[1], s });
    }
    for (let i = 0; i < out.length; i++) {
      const a = out[Math.max(0, i - 1)],
        b = out[Math.min(out.length - 1, i + 1)];
      const tx = b.x - a.x,
        tz = b.z - a.z;
      const l = Math.hypot(tx, tz) || 1;
      out[i].tx = tx / l;
      out[i].tz = tz / l;
    }
    return out;
  };

  // Merge geometries into one indexed BufferGeometry with position/normal/color.
  // parts: [{geo, m: Matrix4, color: THREE.Color|null, shade?:fn(y)->mult}]
  DR.merge = function (parts) {
    let nv = 0,
      ni = 0;
    for (const p of parts) {
      nv += p.geo.attributes.position.count;
      ni += p.geo.index ? p.geo.index.count : p.geo.attributes.position.count;
    }
    const pos = new Float32Array(nv * 3);
    const nor = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const v = new THREE.Vector3();
    const nm = new THREE.Matrix3();
    let vo = 0,
      io = 0;
    for (const p of parts) {
      const g = p.geo;
      const P = g.attributes.position,
        N = g.attributes.normal,
        C = g.attributes.color;
      nm.getNormalMatrix(p.m);
      const cr = p.color ? p.color.r : 1,
        cg = p.color ? p.color.g : 1,
        cb = p.color ? p.color.b : 1;
      for (let i = 0; i < P.count; i++) {
        const o = (vo + i) * 3;
        const ly = P.getY(i);
        v.fromBufferAttribute(P, i).applyMatrix4(p.m);
        pos[o] = v.x;
        pos[o + 1] = v.y;
        pos[o + 2] = v.z;
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor[o] = v.x;
        nor[o + 1] = v.y;
        nor[o + 2] = v.z;
        const sh = p.shade ? p.shade(ly, i) : 1;
        if (C) {
          col[o] = C.getX(i) * cr * sh;
          col[o + 1] = C.getY(i) * cg * sh;
          col[o + 2] = C.getZ(i) * cb * sh;
        } else {
          col[o] = cr * sh;
          col[o + 1] = cg * sh;
          col[o + 2] = cb * sh;
        }
      }
      if (g.index) {
        const I = g.index.array;
        for (let i = 0; i < I.length; i++) idx[io + i] = I[i] + vo;
        io += I.length;
      } else {
        for (let i = 0; i < P.count; i++) idx[io + i] = vo + i;
        io += P.count;
      }
      vo += P.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    return out;
  };

  // sRGB hex -> linear THREE.Color (respects ColorManagement)
  DR.col = (hex) => new THREE.Color(hex);

  // Tileable value-noise canvas for detail textures
  DR.noiseCanvas = function (size, seed, layers) {
    const r = DR.rng(seed);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const chans = layers.map((L) => {
      const out = new Float32Array(size * size);
      for (const oct of L) {
        const g = oct.cells;
        const lat = new Float32Array(g * g);
        for (let i = 0; i < lat.length; i++) lat[i] = r();
        for (let y = 0; y < size; y++)
          for (let x = 0; x < size; x++) {
            const fx = (x / size) * g,
              fy = (y / size) * g;
            const i0 = Math.floor(fx),
              j0 = Math.floor(fy);
            let tx = fx - i0,
              ty = fy - j0;
            tx = tx * tx * (3 - 2 * tx);
            ty = ty * ty * (3 - 2 * ty);
            const i1 = (i0 + 1) % g,
              j1 = (j0 + 1) % g;
            const a = lat[j0 * g + i0],
              b = lat[j0 * g + i1],
              cc = lat[j1 * g + i0],
              d = lat[j1 * g + i1];
            out[y * size + x] += ((a * (1 - tx) + b * tx) * (1 - ty) + (cc * (1 - tx) + d * tx) * ty) * oct.amp;
          }
      }
      return out;
    });
    for (let i = 0; i < size * size; i++) {
      for (let ch = 0; ch < 3; ch++) {
        const src = chans[Math.min(ch, chans.length - 1)];
        img.data[i * 4 + ch] = DR.clamp(src[i] * 255, 0, 255);
      }
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  };
})();
