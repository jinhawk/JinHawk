/* Deep Rut — world rendering: terrain chunks, forest, grass, camps, water, sky, light */
(function () {
  'use strict';
  const DR = window.DR;
  const M = DR.MAT;

  // late-summer boreal overcast: cool grey-blue sky, pale haze, a low sun behind cloud
  const SKY = {
    top: 0x6c7e8c,
    horizon: 0xb4b8b0,
    ground: 0x58533f,
    sun: 0xffe0b0,
  };

  // a leafy clump: a subdivided sphere with a lumpy outline, soft outward normals and per-vertex
  // light and dark patches (sunlit leaf clusters over shaded hollows, darker underneath). The
  // lumps hash the vertex direction, so the duplicated corners of the sphere stay together.
  function foliageGeo(seed, detail) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const P = g.attributes.position;
    const N = new Float32Array(P.count * 3),
      C = new Float32Array(P.count * 3);
    const d = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      d.fromBufferAttribute(P, i).normalize();
      const hx = Math.round(d.x * 50),
        hy = Math.round(d.y * 50),
        hz = Math.round(d.z * 50);
      const n1 = DR.hash2(hx * 7 + hz * 13 + seed * 101, hy * 11 + seed);
      // smooth lumps from a few crossed waves, plus a little per-vertex roughness
      const n2 = 0.5 + 0.5 * Math.sin(3.1 * d.x + seed) * Math.sin(2.7 * d.y + seed * 0.7) * Math.sin(3.3 * d.z + seed * 1.3) + 0.25 * Math.sin(5.3 * d.x - 4.1 * d.z + seed * 2.1);
      const r = 0.84 + n1 * 0.08 + n2 * 0.2;
      P.setXYZ(i, d.x * r, d.y * r * 0.92, d.z * r);
      const ny = d.y + 0.25;
      const l = Math.hypot(d.x, ny, d.z);
      N[i * 3] = d.x / l;
      N[i * 3 + 1] = ny / l;
      N[i * 3 + 2] = d.z / l;
      // leaf clusters that stand out catch the light, hollows between them stay dark
      const k = (0.6 + 0.4 * DR.clamp(d.y * 0.5 + 0.55, 0, 1)) * (0.7 + n2 * 0.32 + n1 * 0.08);
      C[i * 3] = k;
      C[i * 3 + 1] = k;
      C[i * 3 + 2] = k * 0.96;
    }
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    return g;
  }

  // level 0: far trees (a stack of plain cones, faceted crowns); 1: near trees on low quality;
  // 2: near trees on medium and high quality
  function treeTemplates(level) {
    const low = level < 2;
    const g = [];
    const mat4 = (x, y, z, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
    const ys = (lo, hi) => (ly) => lo + (hi - lo) * DR.clamp(ly + 0.5, 0, 1);
    if (level === 0) {
      const parts = [];
      parts.push({ geo: new THREE.CylinderGeometry(0.09, 0.26, 3.4, 5, 1, true), m: mat4(0, 1.5, 0), color: DR.col(0x3b2e22) });
      const cones = [[2.6, 4.2, 3.4], [2.1, 3.8, 5.6], [1.55, 3.4, 7.7], [1.0, 3.0, 9.6], [0.5, 2.2, 11.4]];
      for (const [r, h, y] of cones) parts.push({ geo: new THREE.ConeGeometry(r, h, 8, 1, true), m: mat4(0, y, 0), color: DR.col(0x2b3d25), shade: (ly) => 0.55 + 0.45 * DR.clamp(ly / h + 0.5, 0, 1) });
      g.push(DR.merge(parts));
    } else {
    // spruce: a bare lower trunk under ragged tiers of drooping branches. Each tier is a star of
    // branch tips (pale, catching the light) and notches (dark, in shade) around a raised centre,
    // with soft outward normals so the crown reads as foliage, not facets. Lower tiers sit in the
    // shade of the ones above.
    {
      const TIERS = low ? 6 : 9,
        N = low ? 8 : 12;
      const pos = [],
        nor = [],
        col = [],
        idx = [];
      const tipC = DR.col(0x46663b),
        inC = DR.col(0x1a2714);
      const add = (x, y, z, nx, ny, nz, c, k) => {
        pos.push(x, y, z);
        const l = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / l, ny / l, nz / l);
        col.push(c.r * k, c.g * k, c.b * k);
        return pos.length / 3 - 1;
      };
      const span = 9.7 / TIERS;
      for (let i = 0; i < TIERS; i++) {
        const f = i / TIERS;
        const y0 = 1.5 + i * span;
        const r = 0.3 + 2.55 * Math.pow(1 - f, 0.95);
        const hh = (2.4 - f * 0.9) * (span / 1.08);
        const rot = i * 0.73;
        const lit = 0.6 + 0.4 * f;
        const apex = add(0, y0 + hh, 0, 0, 1, 0, inC, lit * 1.15);
        const ring = [];
        for (let j = 0; j < N * 2; j++) {
          const a = rot + (j / (N * 2)) * Math.PI * 2;
          const tip = j % 2 === 0;
          const jr = tip ? r * (0.86 + DR.hash2(i * 31 + j, 5) * 0.28) : r * 0.68;
          const yy = tip ? y0 - r * (0.12 + DR.hash2(i * 17 + j, 9) * 0.1) : y0 + hh * 0.14;
          ring.push(add(Math.cos(a) * jr, yy, Math.sin(a) * jr, Math.cos(a), 0.6, Math.sin(a), tip ? tipC : inC, lit * (tip ? 1 : 0.85)));
        }
        for (let j = 0; j < N * 2; j++) idx.push(apex, ring[(j + 1) % (N * 2)], ring[j]);
      }
      const crown = new THREE.BufferGeometry();
      crown.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      crown.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      crown.setIndex(idx);
      const parts = [];
      parts.push({ geo: new THREE.CylinderGeometry(0.07, 0.3, 4.2, 6, 1, true), m: mat4(0, 2.1, 0), color: DR.col(0x3b2e22) });
      parts.push({ geo: crown, m: mat4(0, 0, 0), color: null });
      parts.push({ geo: new THREE.ConeGeometry(0.16, 1.4, 5, 1, true), m: mat4(0, 1.5 + 9.7 + 0.5, 0), color: DR.col(0x2a3f24) });
      g.push(DR.merge(parts));
    }
    }
    // pine
    {
      const parts = [{ geo: new THREE.CylinderGeometry(0.1, 0.24, 9.4, 5, 1, true), m: mat4(0, 4.7, 0), color: DR.col(0x7a5035) }];
      const blobs = [[0, 9.3, 0, 2.3, 1.3, 2.3], [0.9, 8.5, 0.5, 1.6, 1.0, 1.6], [-0.8, 9.9, -0.4, 1.4, 0.9, 1.4], [0.2, 10.4, 0.6, 1.2, 0.8, 1.2]];
      blobs.forEach((b, i) => parts.push({ geo: level === 0 ? DR.icoGeo(10 + i) : foliageGeo(10 + i, level - 1), m: mat4(b[0], b[1], b[2], b[3], b[4], b[5]), color: DR.col(0x2c4022), shade: ys(0.55, 1.05) }));
      g.push(DR.merge(parts));
    }
    // birch (yellow) and birch (late green)
    for (const leaf of [0x8a8c40, 0x5c6f34]) {
      const trunk = new THREE.CylinderGeometry(0.07, 0.16, 7.6, 5, 4, true);
      const parts = [{ geo: trunk, m: mat4(0, 3.8, 0), color: DR.col(0xd9d5c9), shade: (ly, i) => (DR.hash2(i, 7) < 0.3 ? 0.35 : 1) }];
      const blobs = [[0, 6.9, 0, 1.9, 2.3, 1.9], [0.7, 5.6, 0.4, 1.4, 1.5, 1.4], [-0.6, 7.8, -0.3, 1.2, 1.4, 1.2], [-0.4, 5.3, -0.6, 1.1, 1.1, 1.1]];
      blobs.forEach((b, i) => parts.push({ geo: level === 0 ? DR.icoGeo(30 + i) : foliageGeo(30 + i, level - 1), m: mat4(b[0], b[1], b[2], b[3], b[4], b[5]), color: DR.col(leaf), shade: ys(0.6, 1.1) }));
      g.push(DR.merge(parts));
    }
    return g;
  }

  // weathered boulders: rounded, a little flattened, settled on a flat underside. Smooth
  // normals (averaged where the icosphere's faces meet) so they read as worn stone, not crystals.
  function smoothNormals(geo) {
    const P = geo.attributes.position,
      N = geo.attributes.normal;
    const acc = new Map();
    const key = (i) => `${Math.round(P.getX(i) * 1e3)},${Math.round(P.getY(i) * 1e3)},${Math.round(P.getZ(i) * 1e3)}`;
    for (let i = 0; i < P.count; i++) {
      const k = key(i);
      const a = acc.get(k) || [0, 0, 0];
      a[0] += N.getX(i);
      a[1] += N.getY(i);
      a[2] += N.getZ(i);
      acc.set(k, a);
    }
    for (let i = 0; i < P.count; i++) {
      const a = acc.get(key(i));
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l);
    }
  }
  function rockTemplates() {
    const out = [];
    for (let v = 0; v < 3; v++) {
      const geo = new THREE.IcosahedronGeometry(1, 2);
      const P = geo.attributes.position;
      const n = DR.makeNoise(50 + v);
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i);
        const d = 1 + n(x * 0.9 + v * 3, z * 0.9 + y * 0.8) * 0.22 + n(x * 2.6, z * 2.6 + y * 2) * 0.05;
        let yy = y * d * (0.62 + v * 0.06);
        if (yy < -0.3) yy = -0.3 + (yy + 0.3) * 0.25;
        P.setXYZ(i, x * d * (1.15 + v * 0.1), yy, z * d);
      }
      geo.computeVertexNormals();
      smoothNormals(geo);
      const N = geo.attributes.normal;
      const col = new Float32Array(P.count * 3);
      const stone = DR.col(0x8e8b83),
        dark = DR.col(0x5f5d58),
        moss = DR.col(0x5d6a3c);
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i);
        const k = DR.smooth(0.55, 0.9, N.getY(i)) * (0.55 + 0.45 * n(x * 3 + 7, z * 3 - y));
        // darker in the cracks and the shaded underside
        const cr = DR.smooth(0.35, -0.2, n(x * 5.1 + y * 3, z * 5.1)) * 0.5 + DR.smooth(0.0, -0.3, y) * 0.35;
        const s = 0.9 + DR.hash2(i, v) * 0.12;
        for (let c = 0; c < 3; c++) {
          const base = ['r', 'g', 'b'][c];
          const st = stone[base] + (dark[base] - stone[base]) * cr;
          col[i * 3 + c] = (st + (moss[base] - st) * k) * s;
        }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.push(geo);
    }
    return out;
  }

  // a clump of reeds: thin tapering blades, green going straw-coloured at the tips
  function reedTemplate() {
    const parts = [];
    const r = DR.rng(77);
    for (let i = 0; i < 11; i++) {
      const h = 1.1 + r() * 0.9;
      const g = new THREE.ConeGeometry(0.035, h, 4, 1, true);
      g.translate(0, h / 2, 0);
      const col = new Float32Array(g.attributes.position.count * 3);
      const lo = DR.col(0x3d5a26),
        hi = DR.col(0x9c9150);
      for (let v = 0; v < g.attributes.position.count; v++) {
        const t = g.attributes.position.getY(v) / h;
        col[v * 3] = lo.r + (hi.r - lo.r) * t;
        col[v * 3 + 1] = lo.g + (hi.g - lo.g) * t;
        col[v * 3 + 2] = lo.b + (hi.b - lo.b) * t;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const a = r() * 6.283,
        d = r() * 0.35;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * d, -0.1, Math.sin(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35)), new THREE.Vector3(1, 1, 1));
      parts.push({ geo: g, m, color: null });
    }
    // a couple of cattail heads
    for (let i = 0; i < 2; i++) {
      const g = new THREE.CylinderGeometry(0.035, 0.035, 0.18, 5);
      const m = new THREE.Matrix4().makeTranslation((r() - 0.5) * 0.3, 1.5 + r() * 0.3, (r() - 0.5) * 0.3);
      parts.push({ geo: g, m, color: DR.col(0x4a3220) });
    }
    return DR.merge(parts);
  }
  // a dead tree standing in the swamp: grey trunk, a few broken branch stubs
  function snagTemplate() {
    const parts = [];
    const grey = DR.col(0x6d6a63);
    const trunk = new THREE.CylinderGeometry(0.07, 0.2, 6, 7);
    trunk.translate(0, 3, 0);
    parts.push({ geo: trunk, m: new THREE.Matrix4(), color: grey });
    const r = DR.rng(91);
    for (let i = 0; i < 4; i++) {
      const len = 0.6 + r() * 1.2;
      const g = new THREE.CylinderGeometry(0.025, 0.06, len, 5);
      g.translate(0, len / 2, 0);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(0, 2.2 + i * 0.9, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.9 + r() * 0.5, r() * 6.283, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
      parts.push({ geo: g, m, color: DR.col(0x5f5c55) });
    }
    return DR.merge(parts);
  }

  function bushTemplate() {
    const parts = [];
    const cols = [0x4c5a2c, 0x7a6a2a, 0x5b4a25];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3((i - 1) * 0.5, 0.35, (i % 2) * 0.4 - 0.2), new THREE.Quaternion(), new THREE.Vector3(0.7, 0.55, 0.7));
      parts.push({ geo: foliageGeo(70 + i, 1), m, color: DR.col(cols[i]) });
    }
    return DR.merge(parts);
  }

  // Buildings: surface detail from world position, by kind (see buildStructures). Wood gets boards
  // with gaps and grain, sheet metal its ribs and rust runs, concrete blotches, cracks and oil
  // stains, whitewash and adobe patchy dirt, stone its block seams.
  function structureShader(sh) {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKind;\nvarying float vKind;\nvarying vec3 vSW;\nvarying vec3 vSN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind;\nvSW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vKind;
varying vec3 vSW;
varying vec3 vSN;
float sHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(sHash(i + vec3(0.0, 1.0, 0.0)), sHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(sHash(i + vec3(0.0, 0.0, 1.0)), sHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(sHash(i + vec3(0.0, 1.0, 1.0)), sHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  {
    vec3 an = abs(vSN);
    bool top = an.y > 0.6;
    vec2 uv = top ? vSW.xz : (an.x > an.z ? vSW.zy : vSW.xy);
    float n1 = sNoise(vSW * 0.9), n2 = sNoise(vSW * 3.7), n3 = sNoise(vSW * 11.0);
    float k = vKind;
    float f = 1.0;
    vec3 tint = vec3(1.0);
    if (k < 0.5) {
      // painted metal: soft grime and chipped spots showing dark steel
      f = 0.9 + 0.12 * n1 - 0.25 * smoothstep(0.72, 0.8, n3) * (0.5 + n1);
    } else if (k < 1.5) {
      // boards about 20 cm wide with dark gaps, grain along them, each board its own shade
      float row = (top ? uv.x : uv.y) / 0.2;
      float id = floor(row), fr = fract(row);
      float gap = smoothstep(0.0, 0.07, fr) * smoothstep(1.0, 0.93, fr);
      float grain = sNoise(vec3((top ? uv.y : uv.x) * 0.7, id * 7.31, fr * 9.0));
      f = (0.78 + 0.3 * sHash(vec3(id, 3.1, 7.7))) * (0.85 + 0.25 * grain) * (0.5 + 0.5 * gap);
    } else if (k < 2.5) {
      // corrugated sheet: ribs every 7.6 cm, rust running down from fixings and seams
      float rib = 0.5 + 0.5 * sin((top ? uv.y : uv.x) * 82.7);
      f = 0.8 + 0.24 * rib;
      float streak = smoothstep(0.55, 0.85, sNoise(vec3((top ? uv.y : uv.x) * 5.0, vSW.y * 0.4, 2.7)));
      tint = mix(vec3(1.0), vec3(1.25, 0.72, 0.45), streak * 0.7);
      f *= 0.92 + 0.12 * n1;
    } else if (k < 3.5) {
      // concrete: blotches, hairline cracks, oil stains where trucks stand
      f = 0.82 + 0.2 * n1 + 0.1 * n2;
      f *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.025, abs(n2 - 0.5))) * step(0.45, n1);
      if (top) f *= 1.0 - 0.45 * smoothstep(0.62, 0.9, sNoise(vSW * 0.32));
    } else if (k < 4.5) {
      // whitewash and adobe: patchy coats, dirt and damp in streaks
      f = 0.88 + 0.12 * n1 + 0.05 * n3;
      f *= 1.0 - 0.25 * smoothstep(0.58, 0.9, sNoise(vec3(uv.x * 2.0, vSW.y * 0.25, 5.3)));
    } else if (k < 5.5) {
      f = 0.75 + 0.35 * n3;
    } else if (k > 6.5) {
      f = 1.0;
    } else {
      // dressed stone: blocks 60 x 30 cm with mortar lines
      vec2 b = uv / vec2(0.6, 0.3);
      b.x += step(1.0, mod(floor(b.y), 2.0)) * 0.5;
      vec2 fb = fract(b);
      float seam = smoothstep(0.0, 0.05, fb.x) * smoothstep(1.0, 0.95, fb.x) * smoothstep(0.0, 0.08, fb.y) * smoothstep(1.0, 0.92, fb.y);
      f = (0.82 + 0.25 * sHash(vec3(floor(b), 1.3))) * (0.6 + 0.4 * seam) * (0.9 + 0.15 * n2);
    }
    diffuseColor.rgb *= f * tint;
  }`
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if (vKind > 6.5) totalEmissiveRadiance += vec3(2.6, 2.4, 2.1);');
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

  // painted boards: the default dark timber, or Khan Bahadar Autos' green and gold
  const SIGN_STYLE = {
    kba: { bg: '#1f5c3a', edge: '#e8c252', ink: '#fff1c2', size: 0.56 },
    kba2: { bg: '#e8c252', edge: '#1f5c3a', ink: '#1d3a26', size: 0.46 },
  };
  function signTexture(text, w, h, style) {
    const st = SIGN_STYLE[style] || { bg: '#2c2a22', edge: '#d8c79a', ink: '#efe6c8', size: 0.52 };
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = st.bg;
    x.fillRect(0, 0, w, h);
    x.strokeStyle = st.edge;
    x.lineWidth = 6;
    x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = st.ink;
    x.font = `700 ${Math.round(h * st.size)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, w / 2, h / 2 + 2, w - 70);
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
      this.caches = [];
      this.time = 0;
      this.GN = Math.ceil(world.size / 32);
      this.rain = 0;
      this.wet = 0;
      this.fogBase = quality.fog;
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
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) self.grassDirty.add(b * self.GN + a);
      };
      this.buildForest();
      this.buildStructures();
      this.buildProps();
      this.buildWater();
      this.buildCaches();
      this.buildRain();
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
        uTime: { value: 0 },
        uCloud: { value: 0.5 },
      };
      this.skyU = U;
      const mat = new THREE.ShaderMaterial({
        uniforms: U,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
        fragmentShader: `uniform vec3 top, horizon, ground, sunDir, sunCol; uniform float uTime, uCloud; varying vec3 vDir;
          float sh(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float sn(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f*f*(3.0-2.0*f);
            return mix(mix(sh(i), sh(i+vec2(1,0)), u.x), mix(sh(i+vec2(0,1)), sh(i+vec2(1,1)), u.x), u.y); }
          float fbm(vec2 p){ float a = 0.5, t = 0.0; for (int i = 0; i < 5; i++){ t += a * sn(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; } return t; }
          void main(){ vec3 d = normalize(vDir); float h = d.y;
            vec3 c = mix(horizon, top, pow(smoothstep(0.0, 0.65, h), 0.75));
            c = mix(c, ground, smoothstep(0.0, -0.2, h));
            float s = max(dot(d, sunDir), 0.0);
            // a layer of broken cloud drifting overhead, thicker in rain
            vec2 cp = d.xz / max(0.06, h + 0.12) * 1.3 + vec2(uTime * 0.006, uTime * 0.002);
            float n = fbm(cp) * 0.75 + fbm(cp * 2.7 + 4.1) * 0.25;
            float cov = smoothstep(1.05 - uCloud, 1.35 - uCloud * 0.6, n) * smoothstep(0.0, 0.18, h);
            vec3 cloudCol = mix(horizon * 0.92, vec3(0.92, 0.9, 0.86), 0.35 + 0.4 * smoothstep(0.4, 0.9, n));
            cloudCol += sunCol * pow(s, 8.0) * 0.35;
            cloudCol *= 1.0 - 0.35 * smoothstep(0.55, 0.95, n) * uCloud;
            c = mix(c, cloudCol, cov * 0.92);
            c += sunCol * (pow(s, 6.0)*0.22 + pow(s, 300.0)*1.6) * (1.0 - cov * 0.85);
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
      const hemi = (this.hemi = new THREE.HemisphereLight(DR.col(0xb6c3c9), DR.col(0x4a4130), 0.72));
      scene.add(hemi);
      const sun = (this.sun = new THREE.DirectionalLight(DR.col(0xffe6c4), 2.1));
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
      // trees come in two detail levels per cell: full near the camera, plain further out
      const tplNear = treeTemplates(this.q.shadows ? 2 : 1),
        tplFar = treeTemplates(0),
        rocks = rockTemplates(),
        bush = bushTemplate();
      this.forestMat = new THREE.MeshLambertMaterial({ vertexColors: true });
      // foliage gets a dappled leaf pattern in world space (two octaves of value noise), so big
      // crown faces read as clusters of leaves and needles; bark, stone and wood stay as they are
      this.forestMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vFW;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
varying vec3 vFW;
float fHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fHash(i), fHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(fHash(i + vec3(0.0, 1.0, 0.0)), fHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(fHash(i + vec3(0.0, 0.0, 1.0)), fHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(fHash(i + vec3(0.0, 1.0, 1.0)), fHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
  // foliage by hue: well above blue in green, and not redder than it is green (bark, wood, red rock)
  float leafy = smoothstep(1.6, 2.4, vColor.g / max(vColor.b, 1e-4)) * (1.0 - smoothstep(1.05, 1.25, vColor.r / max(vColor.g, 1e-4)));
  float lf = fNoise(vFW * 2.4) * 0.6 + fNoise(vFW * 6.3) * 0.4;
  diffuseColor.rgb *= mix(1.0, 0.62 + lf * 0.66, leafy);`
          );
      };
      const CS = 64,
        NC = W.size / CS;
      const buckets = [],
        nearB = [],
        farB = [];
      for (let i = 0; i < NC * NC; i++) {
        buckets.push([]);
        nearB.push([]);
        farB.push([]);
      }
      const cellOf = (x, z) => DR.clamp(Math.floor(z / CS), 0, NC - 1) * NC + DR.clamp(Math.floor(x / CS), 0, NC - 1);
      const put = (x, z, part) => buckets[cellOf(x, z)].push(part);
      const q = new THREE.Quaternion(),
        up = new THREE.Vector3(0, 1, 0);
      for (const t of W.trees) {
        q.setFromAxisAngle(up, t.rot);
        const tint = 0.82 + DR.hash2((t.x * 10) | 0, (t.z * 10) | 0) * 0.3;
        // desert junipers: squat, dusty grey-green
        const col = t.dry ? new THREE.Color(tint * 1.05, tint * 0.98, tint * 0.7) : new THREE.Color(tint, tint, tint);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y - 0.2, t.z), q.clone(), new THREE.Vector3(t.s * (t.dry ? 1.5 : 1), t.s * (0.9 + tint * 0.15), t.s * (t.dry ? 1.5 : 1)));
        const k = cellOf(t.x, t.z);
        nearB[k].push({ geo: tplNear[t.t], m, color: col });
        farB[k].push({ geo: tplFar[t.t], m, color: col });
      }
      for (const r of W.rocks) {
        q.setFromAxisAngle(up, r.rot);
        put(r.x, r.z, { geo: rocks[r.v], m: new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.y, r.z), q.clone(), new THREE.Vector3(r.s, r.s, r.s)), color: r.red ? new THREE.Color(2.5, 1.35, 0.85) : null });
      }
      const reed = reedTemplate(),
        snag = snagTemplate();
      // deadfall: a unit log along x (bark sides, pale cut ends), scaled per log
      const logGeo = (() => {
        const g = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
        g.rotateZ(Math.PI / 2);
        const P = g.attributes.position,
          N = g.attributes.normal;
        const col = new Float32Array(P.count * 3);
        const bark = DR.col(0x4a3a2a),
          wood = DR.col(0xb59a6e);
        for (let v = 0; v < P.count; v++) {
          const end = Math.abs(N.getX(v)) > 0.7;
          const c = end ? wood : bark;
          const k = 0.85 + DR.hash2(v, 3) * 0.3;
          col[v * 3] = c.r * k;
          col[v * 3 + 1] = c.g * k;
          col[v * 3 + 2] = c.b * k;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return g;
      })();
      for (const lg of W.logs || []) {
        const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, lg.yaw - Math.PI / 2, (DR.hash2((lg.x * 7) | 0, (lg.z * 7) | 0) - 0.5) * 0.12));
        put(lg.x, lg.z, { geo: logGeo, m: new THREE.Matrix4().compose(new THREE.Vector3(lg.x, lg.y, lg.z), qq, new THREE.Vector3(lg.len, lg.r, lg.r)), color: lg.twig ? new THREE.Color(0.9, 0.85, 0.8) : null });
      }
      for (const rd of W.reeds || []) {
        q.setFromAxisAngle(up, rd.rot);
        put(rd.x, rd.z, { geo: reed, m: new THREE.Matrix4().compose(new THREE.Vector3(rd.x, rd.y, rd.z), q.clone(), new THREE.Vector3(rd.s, rd.s, rd.s)), color: null });
      }
      for (const sn of W.snags || []) {
        const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(sn.lean, sn.rot, sn.lean * 0.5, 'YXZ'));
        put(sn.x, sn.z, { geo: snag, m: new THREE.Matrix4().compose(new THREE.Vector3(sn.x, sn.y - 0.3, sn.z), qq, new THREE.Vector3(sn.s, sn.s, sn.s)), color: null });
      }
      for (const b of W.bushes) {
        q.setFromAxisAngle(up, b.rot);
        put(b.x, b.z, { geo: bush, m: new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y - 0.1, b.z), q.clone(), new THREE.Vector3(b.s, b.s * (b.dry ? 0.7 : 1), b.s)), color: b.dry ? new THREE.Color(1.35, 1.2, 0.75) : null });
      }
      const mk = (parts) => {
        if (!parts.length) return null;
        const mesh = new THREE.Mesh(DR.merge(parts), this.forestMat);
        mesh.castShadow = this.q.shadows && this.q.treeShadows;
        mesh.receiveShadow = this.q.shadows;
        mesh.matrixAutoUpdate = false;
        scene.add(mesh);
        return mesh;
      };
      for (let i = 0; i < buckets.length; i++) {
        const c = { other: mk(buckets[i]), near: mk(nearB[i]), far: mk(farB[i]), x: ((i % NC) + 0.5) * CS, z: (Math.floor(i / NC) + 0.5) * CS };
        c.meshes = [c.other, c.near, c.far].filter(Boolean);
        if (c.meshes.length) this.cells.push(c);
      }
      this.lodD = 70 + (this.q.drawDist - 120) * 0.5;
      this.grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    }

    buildGrassCell(key) {
      const W = this.W,
        T = this.T;
      const cx = key % this.GN,
        cz = Math.floor(key / this.GN);
      const r = DR.rng(key * 7919 + 13);
      const pos = [],
        col = [];
      const n = this.q.grassDensity;
      const base = DR.col(0x4e5530),
        tipA = DR.col(0xa3a35a),
        tipB = DR.col(0x7f8a46);
      for (let i = 0; i < n; i++) {
        const x = (cx + r()) * 32,
          z = (cz + r()) * 32;
        const a = r(),
          b = r(),
          c = r();
        if (x >= W.size || z >= W.size) continue;
        const k = T.idxAt(x, z);
        const m = T.mat[k];
        let p = m === M.GRASS ? 0.75 : m === M.MOSS ? 0.4 : m === M.MUD ? 0.12 : m === M.GRAVEL ? 0.1 : 0.03;
        const rd = W.roadDist(x, z);
        if (rd < 2.7) p = 0;
        else if (rd < 9) p = Math.min(1, p * 1.4);
        if (a > p || T.trk[k] > 12 || T.H0[k] - T.H[k] > 0.03) continue;
        if (this.underRoof(x, z)) continue;
        const y = T.height(x, z);
        if (y < W.waterAt(x, z) + 0.05) continue;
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
      // surface kind by the part's colour: 0 painted metal, 1 wood, 2 corrugated sheet,
      // 3 concrete, 4 whitewash and adobe, 5 rubber, 6 stone
      const KIND = { 0x6f5640: 1, 0x4a3726: 1, 0x5e4330: 1, 0x5a4a38: 1, 0x6c7170: 2, 0x4f5556: 2, 0x6e4630: 2, 0x7d4429: 2, 0x8a877e: 3, 0xcfcbbf: 4, 0xd8d2c2: 4, 0xc9925e: 4, 0x1a1a18: 5, 0x1c1c1a: 5, 0xb87a50: 6, 0xc0845a: 6, 0xad714a: 6, 0x8a7a55: 1, 0x6b4a33: 1 };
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
            if (p.rx || p.rz || p.ry) q.setFromEuler(new THREE.Euler(p.rx || 0, p.ry || 0, p.rz || 0));
            else q.identity();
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
          parts.push({ geo, m: new THREE.Matrix4().compose(v.clone(), q.clone(), s), color: DR.col(p.col).multiplyScalar(sh), kind: p.kind !== undefined ? p.kind : KIND[p.col] || 0 });
        }
      }
      const merged = DR.merge(parts);
      // the kind of every vertex, in the order DR.merge laid the parts out
      const kinds = new Float32Array(merged.attributes.position.count);
      let o = 0;
      for (const pt of parts) {
        const n = pt.geo.attributes.position.count;
        kinds.fill(pt.kind, o, o + n);
        o += n;
      }
      merged.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
      const smat = new THREE.MeshLambertMaterial({ vertexColors: true });
      smat.onBeforeCompile = structureShader;
      const mesh = new THREE.Mesh(merged, smat);
      mesh.castShadow = mesh.receiveShadow = this.q.shadows;
      scene.add(mesh);
      // signs
      const postMat = new THREE.MeshLambertMaterial({ color: 0x5a4632 });
      const sign = (text, x, y, z, ry, w, gy, style) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.25), new THREE.MeshLambertMaterial({ map: signTexture(text, 1024, 256, style), side: gy !== undefined ? THREE.DoubleSide : THREE.FrontSide }));
        m.position.set(x, y, z);
        m.rotation.y = ry;
        scene.add(m);
        // a free-standing board gets two posts down to the ground
        if (gy !== undefined) {
          const hgt = y + w * 0.125 - gy + 0.3;
          for (const sd of [-1, 1]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, hgt, 0.12), postMat);
            post.position.set(x + Math.cos(ry) * sd * w * 0.4, gy + hgt / 2 - 0.3, z - Math.sin(ry) * sd * w * 0.4);
            post.rotation.y = ry;
            post.castShadow = true;
            scene.add(post);
          }
        }
      };
      for (const sg of W.signs) sign(sg.text, sg.x, sg.y, sg.z, sg.ry, sg.w, sg.gy, sg.style);
      // zone beacons
      const beam = beamTexture();
      for (const l of W.locations) {
        const g = new THREE.Group();
        const color = l.tower || l.scout ? 0x8fe3d0 : 0xffb35c;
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
        m.position.set(W.pile.x, W.pile.y + row * 0.5, W.pile.z - 3 + idx * 0.6 + row * 0.3);
        m.castShadow = true;
        m.visible = false;
        scene.add(m);
        this.logPiles.push(m);
      }
    }
    // the sawmill's log pile grows with every load of logs delivered there
    setDelivered(n) {
      this.logPiles.forEach((m, i) => (m.visible = i < n * 2));
    }

    // supply caches: a crate with a flag that waves; opened crates stay as an empty pallet
    buildCaches() {
      const W = this.W;
      const crateG = new THREE.BoxGeometry(0.9, 0.7, 0.9);
      const lidG = new THREE.BoxGeometry(0.96, 0.1, 0.96);
      const poleG = new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6);
      const flagG = new THREE.PlaneGeometry(0.75, 0.45, 4, 1);
      flagG.translate(0.375, 0, 0);
      const palletG = new THREE.BoxGeometry(1.1, 0.14, 1.1);
      const wood = new THREE.MeshLambertMaterial({ color: DR.col(0x8a6a3e) });
      const dark = new THREE.MeshLambertMaterial({ color: DR.col(0x4e3a24) });
      const pole = new THREE.MeshLambertMaterial({ color: DR.col(0x9a9a92) });
      const flag = new THREE.MeshBasicMaterial({ color: DR.col(0xffb35c), side: THREE.DoubleSide, fog: true });
      for (const c of W.caches) {
        const g = new THREE.Group();
        const pal = new THREE.Mesh(palletG, dark);
        pal.position.y = 0.07;
        const crate = new THREE.Mesh(crateG, wood);
        crate.position.y = 0.5;
        const lid = new THREE.Mesh(lidG, dark);
        lid.position.y = 0.88;
        const p = new THREE.Mesh(poleG, pole);
        p.position.set(0.5, 1.3, 0.5);
        const f = new THREE.Mesh(flagG, flag);
        f.position.set(0.5, 2.35, 0.5);
        crate.castShadow = pal.castShadow = true;
        g.add(pal, crate, lid, p, f);
        g.position.set(c.x, this.T.height(c.x, c.z) - 0.05, c.z);
        g.rotation.y = DR.hash2(c.id, 3) * 6.28;
        g.userData = { crate, lid, pole: p, flag: f, found: false, ph: c.id * 1.7 };
        g.visible = false;
        this.scene.add(g);
        this.caches[c.id] = g;
      }
    }
    setCacheFound(id) {
      const g = this.caches[id];
      if (!g || g.userData.found) return;
      g.userData.found = true;
      g.userData.crate.visible = g.userData.lid.visible = g.userData.flag.visible = g.userData.pole.visible = false;
    }

    // rain streaks live in a box that wraps around the camera
    buildRain() {
      const n = 2200;
      const pos = new Float32Array(n * 2 * 3),
        end = new Float32Array(n * 2);
      const r = DR.rng(4242);
      for (let i = 0; i < n; i++) {
        const x = r(),
          y = r(),
          z = r();
        for (let k = 0; k < 2; k++) {
          pos.set([x, y, z], (i * 2 + k) * 3);
          end[i * 2 + k] = k;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
      this.rainU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uAmt: { value: 0 }, uBox: { value: new THREE.Vector3(46, 26, 46) }, uWind: { value: new THREE.Vector2(1.6, 0.8) } };
      const mat = new THREE.ShaderMaterial({
        uniforms: this.rainU,
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform vec3 uCam, uBox; uniform float uTime; uniform vec2 uWind; attribute float aEnd; varying float vA;
          void main(){
            vec3 p = position * uBox;
            float fall = 17.0 + position.x * 5.0;
            p.x = mod(p.x + uWind.x * uTime - uCam.x, uBox.x) - uBox.x * 0.5 + uCam.x;
            p.z = mod(p.z + uWind.y * uTime - uCam.z, uBox.z) - uBox.z * 0.5 + uCam.z;
            p.y = mod(p.y - fall * uTime - uCam.y, uBox.y) - uBox.y * 0.5 + uCam.y;
            vec3 v = vec3(uWind.x, -fall, uWind.y);
            p -= v * 0.032 * aEnd;
            vA = 1.0 - aEnd * 0.7;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vA *= smoothstep(1.0, 5.0, -mv.z) * (1.0 - smoothstep(14.0, 24.0, -mv.z));
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `uniform float uAmt; varying float vA; void main(){ gl_FragColor = vec4(0.78, 0.82, 0.86, vA * uAmt * 0.42); }`,
      });
      const m = (this.rainMesh = new THREE.LineSegments(g, mat));
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 3;
      this.scene.add(m);
      // colours to blend between for clear and rainy skies
      this.skyClear = { top: DR.col(SKY.top), horizon: DR.col(SKY.horizon), sun: DR.col(SKY.sun) };
      this.skyRain = { top: DR.col(0x545d63), horizon: DR.col(0x868a86), sun: DR.col(0x5f5e58) };
    }
    setFogDensity(d) {
      this.fogBase = d;
    }
    setWeather(rain, wet) {
      this.rain = rain;
      this.wet = wet;
    }
    clearGrass() {
      for (const [, e] of this.grass) {
        this.scene.remove(e.mesh);
        e.mesh.geometry.dispose();
      }
      this.grass.clear();
    }

    buildWater() {
      const W = this.W;
      const nt = waterNormals();
      nt.repeat.set(70, 70);
      this.waterTex = nt;
      const mat = new THREE.MeshStandardMaterial({
        color: DR.col(0x3e4943),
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
      // ponds: a disc per pond traced along its real shoreline, coloured by the silt
      const ext = W.size + 300,
        off = W.size / 2 - ext / 2;
      const pos = [],
        uv = [],
        idx = [],
        vcol = [];
      const SEG = 40,
        RING = 4;
      const silt = DR.col(0x4a3f2c),
        peat = DR.col(0x1f2414),
        weed = DR.col(0x3a4a1c);
      const colAt = (p, x, z) => {
        if (!p.swamp) return silt;
        // duckweed rafts drift on the black water
        return W.noise(x / 6.5 + 31, z / 6.5) > 0.25 ? weed : peat;
      };
      for (const p of W.ponds) {
        const base = pos.length / 3;
        pos.push(p.x, p.level, p.z);
        uv.push((p.x - off) / ext, 1 - (p.z - off) / ext);
        const c0 = colAt(p, p.x, p.z);
        vcol.push(c0.r, c0.g, c0.b);
        for (let q = 0; q < SEG; q++) {
          const ang = (q / SEG) * Math.PI * 2;
          const dx = Math.cos(ang) * p.tx - Math.sin(ang) * p.tz,
            dz = Math.cos(ang) * p.tz + Math.sin(ang) * p.tx;
          // walk out to where the pond's shape function says the shore is
          let lo = 0,
            hi = p.R * 1.3;
          for (let it = 0; it < 18; it++) {
            const mid = (lo + hi) / 2;
            if (W.pondE(p, p.x + dx * mid, p.z + dz * mid) < 1.06) lo = mid;
            else hi = mid;
          }
          for (let k = 1; k <= RING; k++) {
            const rr = (lo * k) / RING;
            const x = p.x + dx * rr,
              z = p.z + dz * rr;
            pos.push(x, p.level, z);
            uv.push((x - off) / ext, 1 - (z - off) / ext);
            const c = colAt(p, x, z);
            vcol.push(c.r, c.g, c.b);
          }
        }
        for (let q = 0; q < SEG; q++) {
          const a = base + 1 + q * RING,
            b = base + 1 + ((q + 1) % SEG) * RING;
          idx.push(base, b, a);
          for (let k = 0; k < RING - 1; k++) idx.push(a + k, b + k, b + k + 1, a + k, b + k + 1, a + k + 1);
        }
      }
      if (pos.length) {
        const g2 = new THREE.BufferGeometry();
        g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g2.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g2.setAttribute('color', new THREE.Float32BufferAttribute(vcol, 3));
        g2.setIndex(idx);
        g2.computeVertexNormals();
        const pm = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          roughness: 0.14,
          metalness: 0.03,
          transparent: true,
          opacity: 0.92,
          normalMap: nt,
          normalScale: new THREE.Vector2(0.22, 0.22),
          envMapIntensity: 0.6,
        });
        this.pondMesh = new THREE.Mesh(g2, pm);
        this.pondMesh.renderOrder = 1;
        this.pondMesh.receiveShadow = this.q.shadows;
        this.scene.add(this.pondMesh);
      }
    }

    // Breakable props, one instanced mesh per kind; a smashed one is hidden until it is put back
    buildProps() {
      const W = this.W,
        scene = this.scene;
      const geoOf = (parts) => {
        const g = DR.merge(parts);
        const kinds = new Float32Array(g.attributes.position.count);
        let o = 0;
        for (const pt of parts) {
          const n = pt.geo.attributes.position.count;
          kinds.fill(pt.kind || 0, o, o + n);
          o += n;
        }
        g.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
        return g;
      };
      const M4 = (x, y, z, ry) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry || 0), new THREE.Vector3(1, 1, 1));
      const box = (sx, sy, sz) => new THREE.BoxGeometry(sx, sy, sz);
      const wood = DR.col(0x7d6449),
        dark = DR.col(0x5a4632);
      const G = {
        fence: geoOf([
          { geo: box(0.11, 1.2, 0.11), m: M4(-1.2, 0.5, 0), color: dark, kind: 1 },
          { geo: box(0.11, 1.2, 0.11), m: M4(1.2, 0.5, 0), color: dark, kind: 1 },
          { geo: box(2.52, 0.11, 0.045), m: M4(0, 0.45, 0.06), color: wood, kind: 1 },
          { geo: box(2.52, 0.11, 0.045), m: M4(0, 0.92, 0.06), color: wood, kind: 1 },
        ]),
        crate: geoOf([
          { geo: box(0.8, 0.8, 0.8), m: M4(0, 0.4, 0), color: DR.col(0xa07848), kind: 1 },
          { geo: box(0.84, 0.08, 0.84), m: M4(0, 0.06, 0), color: DR.col(0x6e5236), kind: 1 },
          { geo: box(0.84, 0.08, 0.84), m: M4(0, 0.74, 0), color: DR.col(0x6e5236), kind: 1 },
        ]),
        barrel: geoOf([
          { geo: new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16), m: M4(0, 0.45, 0), color: DR.col(0xffffff), kind: 0 },
          { geo: new THREE.CylinderGeometry(0.31, 0.31, 0.04, 16), m: M4(0, 0.3, 0), color: DR.col(0x9a9a96), kind: 0 },
          { geo: new THREE.CylinderGeometry(0.31, 0.31, 0.04, 16), m: M4(0, 0.62, 0), color: DR.col(0x9a9a96), kind: 0 },
        ]),
        post: geoOf([
          { geo: box(0.11, 1.15, 0.11), m: M4(0, 0.5, 0), color: DR.col(0xe8e6df), kind: 0 },
          { geo: box(0.115, 0.16, 0.115), m: M4(0, 0.95, 0), color: DR.col(0x1c1d1f), kind: 0 },
          { geo: box(0.06, 0.1, 0.02), m: M4(0, 0.96, 0.06), color: DR.col(0xd07a1a), kind: 7 },
        ]),
      };
      const sap = DR.merge([
        { geo: new THREE.CylinderGeometry(0.03, 0.05, 2.6, 6, 1, true), m: M4(0, 1.2, 0), color: DR.col(0x4a3726) },
        { geo: new THREE.ConeGeometry(0.75, 1.1, 8, 1, true), m: M4(0, 0.95, 0), color: DR.col(0x2b3d25) },
        { geo: new THREE.ConeGeometry(0.56, 1.0, 8, 1, true), m: M4(0, 1.5, 0), color: DR.col(0x324a2b) },
        { geo: new THREE.ConeGeometry(0.34, 0.85, 8, 1, true), m: M4(0, 2.05, 0), color: DR.col(0x3a5631) },
      ]);
      const smat = new THREE.MeshLambertMaterial({ vertexColors: true });
      smat.onBeforeCompile = structureShader;
      const DRUM = [0x2b4f8a, 0x7a3226, 0x3d5a3c, 0x6c7170, 0xb58a2a];
      const byKind = {};
      for (const pr of W.props || []) (byKind[pr.kind] || (byKind[pr.kind] = [])).push(pr);
      this.propMeshes = {};
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      this.zeroM = zero;
      const col = new THREE.Color();
      for (const kind in byKind) {
        const list = byKind[kind];
        let count = 0;
        for (const pr of list) count += kind === 'crate' && pr.stack === 2 ? 2 : 1;
        const im = new THREE.InstancedMesh(kind === 'sapling' ? sap : G[kind], kind === 'sapling' ? this.forestMat : smat, count);
        im.castShadow = this.q.shadows;
        im.receiveShadow = this.q.shadows;
        let i = 0;
        for (const pr of list) {
          pr.inst = [];
          const reps = kind === 'crate' && pr.stack === 2 ? 2 : 1;
          for (let k = 0; k < reps; k++) {
            const sc = pr.s || 1;
            const m = new THREE.Matrix4().compose(new THREE.Vector3(pr.x, pr.y - 0.03 + k * 0.8, pr.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pr.yaw + k * 0.3), new THREE.Vector3(sc, sc, sc));
            im.setMatrixAt(i, m);
            const h = DR.hash2((pr.x * 7) | 0, (pr.z * 7) | 0);
            if (kind === 'barrel') col.set(DRUM[Math.floor(h * DRUM.length)]);
            else col.setScalar(0.85 + h * 0.3);
            im.setColorAt(i, col);
            pr.inst.push({ im, i, m });
            i++;
          }
        }
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        scene.add(im);
        this.propMeshes[kind] = im;
      }
    }
    showProp(pr, on) {
      for (const r of pr.inst || []) {
        r.im.setMatrixAt(r.i, on ? r.m : this.zeroM);
        r.im.instanceMatrix.needsUpdate = true;
      }
    }

    // no grass growing through floors: the footprints of buildings with a floor slab or walls
    underRoof(x, z) {
      if (!this.roofs) {
        this.roofs = [];
        for (const st of this.W.structs) {
          const l = st.loc;
          for (const p of st.parts)
            if (p.k === 'box' && !p.rx && !p.rz && ((p.sy < 0.1 && p.sx * p.sz > 20) || (p.coll && p.sy > 2)))
              this.roofs.push([l.x + p.x - p.sx / 2 - 0.3, l.x + p.x + p.sx / 2 + 0.3, l.z + p.z - p.sz / 2 - 0.3, l.z + p.z + p.sz / 2 + 0.3]);
        }
      }
      for (const r of this.roofs) if (x > r[0] && x < r[1] && z > r[2] && z < r[3]) return true;
      return false;
    }
    // Work lamps in Khan Bahadar Autos, lit while a truck is being customized in the bay
    garageLights(on) {
      const k = this.W.loc.kba;
      if (!k) return;
      if (!this.gLights) {
        this.gLights = [];
        for (const [x, z, i] of [[9.4, 3.1, 70], [13.6, 3.1, 70], [11.6, -3.1, 35], [5.5, 3.0, 40]]) {
          const L = new THREE.PointLight(0xfff0d8, i, 16, 1.6);
          L.position.set(k.x + x, k.y + 4.1, k.z + z);
          L.visible = false;
          this.scene.add(L);
          this.gLights.push(L);
        }
      }
      for (const L of this.gLights) L.visible = on;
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
      for (const c of this.cells) {
        const d = Math.hypot(c.x - fx, c.z - fz),
          on = d < vis;
        if (c.other) c.other.visible = on;
        if (c.near) c.near.visible = on && d < this.lodD;
        if (c.far) c.far.visible = on && d >= this.lodD;
      }
      // grass
      if (q.grassDensity > 0) {
        const R = q.grassDist;
        const a0 = Math.max(0, Math.floor((fx - R) / 32)),
          a1 = Math.min(this.GN - 1, Math.floor((fx + R) / 32));
        const b0 = Math.max(0, Math.floor((fz - R) / 32)),
          b1 = Math.min(this.GN - 1, Math.floor((fz + R) / 32));
        let built = 0;
        for (let b = b0; b <= b1; b++)
          for (let a = a0; a <= a1; a++) {
            const key = b * this.GN + a;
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
          const a = key % this.GN,
            b = Math.floor(key / this.GN);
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
      this.updateWeather(dt, cam);
      for (const g of this.caches) {
        if (!g) continue;
        const d = Math.abs(g.position.x - fx) + Math.abs(g.position.z - fz);
        g.visible = d < 150;
        if (g.visible && !g.userData.found) g.userData.flag.rotation.y = Math.sin(this.time * 2.2 + g.userData.ph) * 0.35;
      }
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
    updateWeather(dt, cam) {
      const rain = this.rain;
      const U = this.sky.material.uniforms;
      const a = this.skyClear,
        b = this.skyRain;
      U.top.value.copy(a.top).lerp(b.top, rain);
      U.horizon.value.copy(a.horizon).lerp(b.horizon, rain);
      U.sunCol.value.copy(a.sun).lerp(b.sun, rain);
      U.uTime.value = this.time;
      U.uCloud.value = 0.5 + rain * 0.42;
      this.scene.fog.color.copy(U.horizon.value);
      this.scene.background.copy(U.horizon.value);
      this.scene.fog.density = this.fogBase * (1 + rain * 0.7);
      this.sun.intensity = 2.1 - rain * 1.35;
      this.terrainMat.userData.uRain.value = this.wet;
      this.rainU.uAmt.value = DR.smooth(0.05, 0.6, rain);
      this.rainU.uTime.value = this.time;
      this.rainU.uCam.value.copy(cam.position);
      const on = rain > 0.05 && this.q.rain > 0;
      this.rainMesh.visible = on;
      if (on) this.rainMesh.geometry.setDrawRange(0, Math.min(2200, this.q.rain) * 2);
    }
    highlight(ids) {
      for (const id in this.markers) this.markers[id].userData.hi = ids.includes(id);
    }
  }
  DR.Scenery = Scenery;
  DR.SKY = SKY;
})();
