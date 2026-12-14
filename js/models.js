/* Deep Rut — procedural vehicle models (original designs): rounded extruded bodies,
   open cabs with interiors, lugged tyres, live suspension, wipers, beacons and cargo */
(function () {
  'use strict';
  const DR = window.DR;
  const V3 = THREE.Vector3;
  const TAU = Math.PI * 2;

  const NOISE_GLSL = `
float drH3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float drNoise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(drH3(i),drH3(i+vec3(1,0,0)),f.x), mix(drH3(i+vec3(0,1,0)),drH3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(drH3(i+vec3(0,0,1)),drH3(i+vec3(1,0,1)),f.x), mix(drH3(i+vec3(0,1,1)),drH3(i+vec3(1,1,1)),f.x),f.y), f.z); }
`;

  // HD surface detail shared by every truck: a tileable 512 px texture sampled triplanar in
  // object space. r: fine grain (orange peel, rubber, cast metal), g: scratches and chips,
  // b: large blotches (grime, rust, sun-faded patches).
  let WEAR = null;
  function wearTexture() {
    if (WEAR) return WEAR;
    const S = 512;
    const c = DR.noiseCanvas(S, 913, [
      [{ cells: 128, amp: 0.55 }, { cells: 256, amp: 0.45 }],
      [{ cells: 4, amp: 1 }],
      [{ cells: 8, amp: 0.55 }, { cells: 24, amp: 0.3 }, { cells: 64, amp: 0.15 }],
    ]);
    const x = c.getContext('2d');
    const img = x.getImageData(0, 0, S, S);
    // scratches: thin wandering strokes and chips drawn into the green channel
    const sc = document.createElement('canvas');
    sc.width = sc.height = S;
    const g = sc.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    const r = DR.rng(4711);
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x0 = r() * S,
        y0 = r() * S,
        a = r() * Math.PI * 2,
        len = 6 + r() * r() * 90;
      g.strokeStyle = `rgba(255,255,255,${0.35 + r() * 0.65})`;
      g.lineWidth = 0.5 + r() * 1.4;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(x0 + Math.cos(a + 0.3) * len * 0.5, y0 + Math.sin(a + 0.3) * len * 0.5, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
      g.stroke();
    }
    for (let i = 0; i < 120; i++) {
      g.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`;
      g.beginPath();
      g.arc(r() * S, r() * S, 0.8 + r() * r() * 4, 0, Math.PI * 2);
      g.fill();
    }
    const sd = g.getImageData(0, 0, S, S).data;
    for (let i = 0; i < S * S; i++) img.data[i * 4 + 1] = sd[i * 4];
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    WEAR = t;
    return t;
  }

  // Adds the wear detail and a mud layer that creeps up from the bottom as uMud rises.
  // strength: how readily mud sticks; wear: scratches, grime and grain (0 = none).
  DR.mudify = function (mat, U, strength, wear) {
    wear = wear === undefined ? 1 : wear;
    const tex = wearTexture();
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uMud = U.mud;
      sh.uniforms.uMudLo = U.lo;
      sh.uniforms.uMudHi = U.hi;
      sh.uniforms.uMudCol = U.col;
      sh.uniforms.uMudK = { value: strength || 1 };
      sh.uniforms.uMudWet = U.wet || { value: 0 };
      sh.uniforms.uWear = { value: tex };
      sh.uniforms.uWearK = { value: wear };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBP;\nvarying vec3 vBN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position; vBN = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBP;\nvarying vec3 vBN;\nuniform float uMud, uMudLo, uMudHi, uMudK, uMudWet, uWearK;\nuniform vec3 uMudCol;\nuniform sampler2D uWear;\n' + NOISE_GLSL +
          `vec3 wearTri(float sc){ vec3 bw = abs(normalize(vBN)); bw = pow(bw, vec3(4.0)); bw /= (bw.x + bw.y + bw.z + 1e-4);
  return texture2D(uWear, vBP.zy * sc).rgb * bw.x + texture2D(uWear, vBP.xz * sc).rgb * bw.y + texture2D(uWear, vBP.xy * sc).rgb * bw.z; }`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
vec3 wT = wearTri(1.35);
vec3 wB = wearTri(0.31);
float wScr = smoothstep(0.25, 0.75, wT.g) * smoothstep(0.35, 0.75, wB.b) * uWearK;
float wGrime = smoothstep(0.38, 0.18, wB.b) * uWearK;
// chips and scratches show lighter primer / bare metal; grime and faded patches dull the finish
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.37), wScr * 0.45);
diffuseColor.rgb *= 1.0 - wGrime * 0.1 + (wT.r - 0.5) * 0.06 * uWearK;
// low-down road dust
float wDust = (1.0 - smoothstep(uMudLo, uMudLo + (uMudHi - uMudLo) * 0.7, vBP.y)) * 0.25 * uWearK;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.32, 0.26), wDust * (0.5 + 0.5 * wB.r));
float mN = drNoise(vBP*3.3)*0.6 + drNoise(vBP*11.0)*0.4;
float mH = clamp((vBP.y - uMudLo)/(uMudHi - uMudLo), 0.0, 1.0);
// vertical drip streaks below the mud line and flung specks above it
float mS = drNoise(vec3(vBP.x*13.0, vBP.y*1.6, vBP.z*13.0));
float mudK = smoothstep(0.22, 0.6, clamp(uMud*uMudK*1.7 - mH*1.25 + (mN-0.5)*0.75 + (mS-0.5)*0.5, 0.0, 1.0));
float speck = smoothstep(0.74, 0.8, drNoise(vBP*17.0 + 3.1)) * clamp(uMud*uMudK*1.6 - mH*1.3, 0.0, 1.0);
mudK = max(mudK, speck * 0.9);
// flung mud sticks to the sides and the undersides more than to the tops
mudK *= mix(1.0, 0.4, smoothstep(0.55, 0.95, vBN.y));
diffuseColor.rgb = mix(diffuseColor.rgb, uMudCol*(0.7+0.6*mN)*(1.0 - 0.3*uMudWet), mudK);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (wT.r - 0.5) * 0.12 * uWearK + wScr * 0.25 + wGrime * 0.2, 0.03, 1.0);
roughnessFactor = mix(roughnessFactor, mix(0.92 - 0.3*mN*mN, 0.3 + 0.25*mN, uMudWet), mudK);`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
{
  // micro relief: grain, scratch grooves and mud lumps, faded out with distance
  float wFade = 1.0 - smoothstep(4.0, 22.0, length(vViewPosition));
  float bh = ((wT.r - 0.5) * 0.0006 - wScr * 0.0005) * uWearK * wFade + mudK * mN * 0.006 * wFade;
  vec2 dH = vec2(dFdx(bh), dFdy(bh));
  vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition);
  vec3 R1 = cross(sY, normal), R2 = cross(normal, sX);
  float det = dot(sX, R1);
  normal = normalize(abs(det) * normal - sign(det) * (dH.x * R1 + dH.y * R2));
}`
        );
    };
    mat.customProgramCacheKey = () => 'mud' + (strength || 1) + '_' + wear;
    return mat;
  };

  // indexed icosahedron (12 verts) used for foliage blobs
  DR.icoGeo = function (jitterSeed) {
    const t = (1 + Math.sqrt(5)) / 2;
    const v = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1];
    const f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
    const r = DR.rng(jitterSeed || 1);
    const pos = new Float32Array(36),
      nor = new Float32Array(36);
    for (let i = 0; i < 12; i++) {
      const l = Math.hypot(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
      const j = 0.82 + r() * 0.32;
      for (let k = 0; k < 3; k++) {
        nor[i * 3 + k] = v[i * 3 + k] / l;
        pos[i * 3 + k] = (v[i * 3 + k] / l) * j;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(f);
    return g;
  };

  // ---------------------------------------------------------------- geometry helpers
  const _q = new THREE.Quaternion(),
    _e = new THREE.Euler(),
    _p = new V3(),
    _s = new V3(),
    _up = new V3(0, 1, 0),
    _d = new V3();
  const M4 = (x, y, z, rx, ry, rz, sx, sy, sz) =>
    new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0)), _s.set(sx || 1, sy || sx || 1, sz || sx || 1));

  // rounded rectangle in the (z, y) plane, centred on the origin
  function roundRect(w, h, r) {
    r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3);
    const s = new THREE.Shape(),
      x = -w / 2,
      y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  // Side outline in (z, y): pts run from the front-bottom corner over the top to the rear;
  // the bottom edge is closed back to the front with a wheel arch for each {z, r, lift}.
  function sideShape(pts, bottomY, arches) {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    const last = pts[pts.length - 1];
    if (last[1] !== bottomY) s.lineTo(last[0], bottomY);
    const ar = (arches || []).slice().sort((a, b) => a.z - b.z);
    for (const a of ar) {
      const cy = bottomY + (a.lift || 0);
      s.lineTo(a.z - a.r, bottomY);
      if (a.lift) s.lineTo(a.z - a.r, cy);
      s.absarc(a.z, cy, a.r, Math.PI, 0, true);
      s.lineTo(a.z + a.r, bottomY);
    }
    s.lineTo(pts[0][0], bottomY);
    return s;
  }
  // extrude a (z, y) outline across x, centred, with rounded edges
  function extrudeX(shape, width, bevel, seg) {
    bevel = Math.min(bevel || 0, width * 0.45);
    const depth = Math.max(0.004, width - 2 * bevel);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 2,
      curveSegments: seg || 8,
    });
    g.rotateY(-Math.PI / 2); // (x, y, z) -> (-z, y, x)
    g.translate(depth / 2, 0, 0);
    return g;
  }
  const geoCache = new Map();
  function rboxGeo(sx, sy, sz, r) {
    const key = [sx, sy, sz, r].map((v) => v.toFixed(3)).join(',');
    let g = geoCache.get(key);
    if (!g) {
      const rr = Math.min(r, sy / 2 - 0.002, sz / 2 - 0.002);
      g = extrudeX(roundRect(sz, sy, rr), sx, Math.min(r, sx / 2 - 0.002), 3);
      geoCache.set(key, g);
    }
    return g;
  }
  function unitCyl(r, seg) {
    const g = new THREE.CylinderGeometry(r, r, 1, seg || 8, 1, false);
    g.translate(0, 0.5, 0);
    return g;
  }

  class Builder {
    constructor() {
      this.parts = {};
    }
    add(key, geo, m) {
      if (!this.parts[key]) this.parts[key] = [];
      this.parts[key].push({ geo, m });
      return this;
    }
    at(key, geo, x, y, z, rx, ry, rz, sx, sy, sz) {
      return this.add(key, geo, M4(x, y, z, rx, ry, rz, sx, sy, sz));
    }
    box(key, sx, sy, sz, x, y, z, rx, ry, rz) {
      return this.at(key, new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz);
    }
    rbox(key, sx, sy, sz, x, y, z, r, rx, ry, rz) {
      return this.at(key, rboxGeo(sx, sy, sz, r === undefined ? 0.04 : r), x, y, z, rx, ry, rz);
    }
    cyl(key, r, h, x, y, z, axis, seg, r2, open) {
      const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, h, seg || 12, 1, !!open);
      if (axis === 'x') g.rotateZ(-Math.PI / 2);
      if (axis === 'z') g.rotateX(Math.PI / 2);
      return this.at(key, g, x, y, z);
    }
    sphere(key, r, x, y, z, sx, sy, sz) {
      return this.at(key, new THREE.SphereGeometry(r, 12, 8), x, y, z, 0, 0, 0, sx, sy, sz);
    }
    // round bar between two points
    strut(key, a, b, r, seg) {
      _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const len = _d.length();
      const m = new THREE.Matrix4().compose(_p.set(a[0], a[1], a[2]), _q.setFromUnitVectors(_up, _d.divideScalar(len || 1)), _s.set(1, len, 1));
      return this.add(key, unitCyl(r, seg || 7), m);
    }
    // flat bar between two points (w across x, t thickness)
    bar(key, a, b, w, t) {
      _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const len = _d.length();
      const g = new THREE.BoxGeometry(w, 1, t);
      g.translate(0, 0.5, 0);
      const m = new THREE.Matrix4().compose(_p.set(a[0], a[1], a[2]), _q.setFromUnitVectors(_up, _d.divideScalar(len || 1)), _s.set(1, len, 1));
      return this.add(key, g, m);
    }
    tube(key, pts, r, seg, closed) {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new V3(p[0], p[1], p[2])), !!closed, 'catmullrom', 0.2);
      return this.add(key, new THREE.TubeGeometry(c, seg || 24, r, 7, !!closed), new THREE.Matrix4());
    }
    ext(key, shape, width, x, bevel, seg) {
      return this.at(key, extrudeX(shape, width, bevel, seg), x || 0, 0, 0);
    }
    // body panel from a side outline, mirrored automatically (it is centred)
    panel(key, pts, bottomY, arches, width, bevel, x) {
      return this.ext(key, sideShape(pts, bottomY, arches), width, x || 0, bevel === undefined ? 0.05 : bevel, 10);
    }
    // wheel-arch flare
    flare(key, z, cy, r, x, depth, thick) {
      thick = thick || 0.09;
      const s = new THREE.Shape();
      s.moveTo(z + r + thick, cy - 0.02);
      s.absarc(z, cy, r + thick, 0, Math.PI, false);
      s.lineTo(z - r, cy - 0.02);
      s.absarc(z, cy, r, Math.PI, 0, true);
      return this.ext(key, s, depth, x, 0.015, 14);
    }
    sym(fn) {
      fn(1);
      fn(-1);
    }
    // pick(center) -> true sends a part to group2 (used for cabs that rock on their mounts)
    build(group, mats, group2, pick) {
      const out = {};
      const c = new V3();
      for (const k in this.parts) {
        const lists = [[], []];
        for (const part of this.parts[k]) {
          let side = 0;
          if (pick) {
            if (!part.geo.boundingBox) part.geo.computeBoundingBox();
            part.geo.boundingBox.getCenter(c).applyMatrix4(part.m);
            side = pick(c) ? 1 : 0;
          }
          lists[side].push(part);
        }
        lists.forEach((list, side) => {
          if (!list.length) return;
          const mesh = new THREE.Mesh(DR.merge(list), mats[k]);
          mesh.castShadow = k !== 'glass' && k !== 'lens';
          mesh.receiveShadow = k !== 'glass';
          if (k === 'glass') mesh.renderOrder = 3;
          (side ? group2 : group).add(mesh);
          out[k] = mesh;
        });
      }
      return out;
    }
  }

  // ---------------------------------------------------------------- textures
  DR.barkTexture = function () {
    if (DR._bark) return DR._bark;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#5a4130';
    x.fillRect(0, 0, 64, 256);
    const r = DR.rng(5);
    for (let i = 0; i < 220; i++) {
      x.fillStyle = r() < 0.5 ? 'rgba(30,20,12,0.5)' : 'rgba(140,110,80,0.35)';
      x.fillRect(r() * 64, r() * 256, 1 + r() * 3, 8 + r() * 40);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 1);
    DR._bark = t;
    return t;
  };
  function ringsTexture() {
    if (DR._rings) return DR._rings;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#5a4130';
    x.fillRect(0, 0, 64, 64);
    for (let r = 30; r > 0; r -= 2.2) {
      x.fillStyle = r % 4.4 < 2.2 ? '#d2b080' : '#c09a68';
      x.beginPath();
      x.arc(32, 32, r, 0, TAU);
      x.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    DR._rings = t;
    return t;
  }
  function decalTexture(label, num, ink) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 256, 128);
    x.fillStyle = ink;
    x.font = '700 44px "Saira Stencil One", Impact, sans-serif';
    x.textAlign = 'center';
    x.fillText('DEEP RUT', 128, 52);
    x.fillRect(28, 64, 200, 5);
    x.font = '700 34px "Barlow Condensed", "Arial Narrow", sans-serif';
    x.fillText(label + '  ·  ' + num, 128, 108);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  // tyre sidewall: brand-free lettering around the ring, drawn in polar layout
  function sidewallTexture(spec) {
    const key = 'sw' + spec.id;
    if (geoCache.has(key)) return geoCache.get(key);
    const S = 512,
      c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    const R = S * 0.5 * (0.77 / 0.9);
    const size = Math.round(S * 0.036);
    x.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const words = ['DEEP RUT', 'MUD TERRAIN', `${Math.round(spec.wheelR * 2 * 39.37)}x${Math.round(spec.wheelW * 39.37)}`, 'M+S', 'DEEP RUT', 'TRACTION'];
    x.fillStyle = 'rgba(150,150,142,0.85)';
    let a = 0;
    for (const wd of words) {
      for (const ch of wd) {
        x.save();
        x.rotate(a);
        x.translate(0, -R);
        x.fillText(ch, 0, 0);
        x.restore();
        a += (x.measureText(ch).width + 2) / R;
      }
      a += 0.32;
    }
    // moulded rings
    x.strokeStyle = 'rgba(120,120,112,0.5)';
    x.lineWidth = 2;
    for (const rr of [R - size * 1.1, R + size * 1.1]) {
      x.beginPath();
      x.arc(0, 0, rr, 0, Math.PI * 2);
      x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    geoCache.set(key, t);
    return t;
  }
  function plateTexture(text) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 56;
    const x = c.getContext('2d');
    x.fillStyle = '#f2c230';
    x.fillRect(0, 0, 256, 56);
    x.strokeStyle = '#1c1c1a';
    x.lineWidth = 4;
    x.strokeRect(3, 3, 250, 50);
    x.fillStyle = '#1c1c1a';
    x.font = '700 40px "Barlow Condensed", "Arial Narrow", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, 128, 30);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  // ---------------------------------------------------------------- materials
  function makeMats(o, U) {
    const std = (p, mud, wear) => {
      const m = new THREE.MeshStandardMaterial(p);
      return mud ? DR.mudify(m, U, mud, wear) : m;
    };
    // factory paint: a clear coat over the colour gives the deep, sharp reflections of real paint
    const coat = (p, wear) => DR.mudify(new THREE.MeshPhysicalMaterial(Object.assign({ clearcoat: 0.55, clearcoatRoughness: 0.22 }, p)), U, 1, wear);
    return {
      paint: coat({ color: o.paint, roughness: 0.42, metalness: 0.18 }, 1),
      paint2: coat({ color: o.paint2, roughness: 0.48, metalness: 0.12 }, 1),
      trim: std({ color: 0x232524, roughness: 0.72, metalness: 0.08 }, 1.2, 0.8),
      frame: std({ color: o.frame || 0x2a2b28, roughness: 0.62, metalness: 0.45 }, 1.4, 1.4),
      chrome: std({ color: 0xc2c5c1, roughness: 0.16, metalness: 0.95 }, 1, 0.45),
      glass: std({ color: 0x1d2a30, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.42, depthWrite: false }, 0.5, 0.2),
      lens: new THREE.MeshStandardMaterial({ color: 0xf2efe6, emissive: 0xfff1cc, emissiveIntensity: 0.15, roughness: 0.12 }),
      tail: new THREE.MeshStandardMaterial({ color: 0x8a1810, emissive: 0xff2a10, emissiveIntensity: 0.25, roughness: 0.25 }),
      amber: new THREE.MeshStandardMaterial({ color: 0xc87a12, emissive: 0xff9a1a, emissiveIntensity: 0.2, roughness: 0.25, transparent: true, opacity: 0.9 }),
      wood: std({ color: 0x7a5a3c, roughness: 0.9 }, 1, 1.6),
      tire: std({ color: 0x1c1c1a, roughness: 0.93 }, 1.6, 0.6),
      rim: std({ color: o.rim || 0x5c5f58, roughness: 0.42, metalness: 0.55 }, 1.4, 1.2),
      seat: new THREE.MeshStandardMaterial({ color: 0x2d2a26, roughness: 0.85 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xc89878, roughness: 0.7 }),
      cloth: new THREE.MeshStandardMaterial({ color: o.cloth || 0x3c4a5a, roughness: 0.9 }),
      canvas: std({ color: 0x6d6650, roughness: 0.95 }, 0.8, 1),
      green: std({ color: 0x3f5a34, roughness: 0.6 }, 0.8, 1),
      disc: std({ color: 0x8a8682, roughness: 0.35, metalness: 0.85 }, 1.2, 1.6),
      rubber: std({ color: 0x151515, roughness: 0.8 }, 1.2, 0.5),
    };
  }

  // ---------------------------------------------------------------- wheels
  function tireGeo(r, w, style) {
    const key = 't' + [r, w, style].join(',');
    if (geoCache.has(key)) return geoCache.get(key);
    const hw = w / 2;
    const ag = style === 'ag';
    const lugD = r * (ag ? 0.13 : style === 2 ? 0.1 : style === 1 ? 0.085 : 0.06);
    const rr = r - lugD * 0.7;
    const bead = r * (ag ? 0.58 : 0.6);
    const P = (a, b) => new THREE.Vector2(a, b);
    const prof = [
      P(bead, -hw * 0.8), P(bead + (rr - bead) * 0.25, -hw * 0.98), P(bead + (rr - bead) * 0.7, -hw * 1.02), P(rr - r * 0.03, -hw * 0.96),
      P(rr, -hw * 0.78), P(rr + r * 0.005, 0), P(rr, hw * 0.78), P(rr - r * 0.03, hw * 0.96),
      P(bead + (rr - bead) * 0.7, hw * 1.02), P(bead + (rr - bead) * 0.25, hw * 0.98), P(bead, hw * 0.8),
    ];
    const carcass = new THREE.LatheGeometry(prof, 30);
    carcass.rotateZ(Math.PI / 2);
    const parts = [{ geo: carcass, m: new THREE.Matrix4() }];
    const n = ag ? 18 : Math.max(16, Math.round(r * 46));
    const lugL = ((TAU * r) / n) * (ag ? 0.4 : 0.5);
    const lug = new THREE.BoxGeometry(w * (ag ? 0.56 : 0.44), lugD, lugL);
    const shoulder = new THREE.BoxGeometry(w * 0.12, lugD * 0.9, lugL * 0.9);
    const ang = ag ? 0.62 : 0.38;
    for (let i = 0; i < n; i++) {
      for (const side of [-1, 1]) {
        const a = ((i + (side > 0 ? 0 : 0.5)) / n) * TAU;
        const rot = new THREE.Matrix4().makeRotationX(a);
        const m = rot.clone().multiply(M4(side * w * (ag ? 0.2 : 0.23), rr + lugD * 0.45, 0, 0, side * ang, 0));
        parts.push({ geo: lug, m });
        const m2 = rot.clone().multiply(M4(side * (hw - w * 0.04), rr - lugD * 0.1, 0, 0, 0, side * 0.5));
        parts.push({ geo: shoulder, m: m2 });
      }
    }
    const g = DR.merge(parts);
    geoCache.set(key, g);
    return g;
  }
  function rimGeo(r, w, style) {
    const key = 'r' + [r, w, style].join(',');
    if (geoCache.has(key)) return geoCache.get(key);
    const br = r * (style === 'ag' ? 0.56 : 0.58);
    const parts = [];
    const barrel = new THREE.CylinderGeometry(br, br, w * 0.82, 22, 1, true);
    barrel.rotateZ(Math.PI / 2);
    parts.push({ geo: barrel, m: new THREE.Matrix4() });
    // dished face on the outside (+x)
    const face = new THREE.CylinderGeometry(br * 0.98, br * 0.9, 0.04, 22, 1);
    face.rotateZ(Math.PI / 2);
    parts.push({ geo: face, m: M4(w * 0.22, 0, 0) });
    const ring = new THREE.TorusGeometry(br * 0.98, r * 0.035, 6, 24);
    ring.rotateY(Math.PI / 2);
    parts.push({ geo: ring, m: M4(w * 0.36, 0, 0) });
    const hub = new THREE.CylinderGeometry(r * 0.17, r * 0.22, w * 0.2, 10, 1);
    hub.rotateZ(Math.PI / 2);
    parts.push({ geo: hub, m: M4(w * 0.3, 0, 0) });
    const bolt = new THREE.CylinderGeometry(r * 0.032, r * 0.032, 0.06, 6);
    bolt.rotateZ(Math.PI / 2);
    const nb = style === 'ag' ? 10 : 8;
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * TAU;
      parts.push({ geo: bolt, m: M4(w * 0.27, Math.cos(a) * r * 0.27, Math.sin(a) * r * 0.27) });
      parts.push({ geo: bolt, m: M4(w * 0.36, Math.cos(a + 0.3) * br * 0.93, Math.sin(a + 0.3) * br * 0.93) });
    }
    // vent holes read as dark spokes on the dish
    const vent = new THREE.BoxGeometry(0.02, r * 0.12, r * 0.2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      parts.push({ geo: vent, m: M4(w * 0.245, Math.cos(a) * br * 0.62, Math.sin(a) * br * 0.62, a, 0, 0) });
    }
    const g = DR.merge(parts);
    geoCache.set(key, g);
    return g;
  }

  // ---------------------------------------------------------------- shared interior pieces
  function seat(B, x, y, z, s) {
    s = s || 1;
    B.rbox('seat', 0.5 * s, 0.14, 0.5 * s, x, y, z, 0.05);
    B.rbox('seat', 0.5 * s, 0.62 * s, 0.13, x, y + 0.34 * s, z - 0.25 * s, 0.05, -0.18);
    B.rbox('seat', 0.3 * s, 0.16, 0.1, x, y + 0.72 * s, z - 0.3 * s, 0.04, -0.18);
  }
  function driver(B, x, y, z, s) {
    // seated driver: torso, head, cap, arms to the wheel
    s = s || 1;
    B.rbox('cloth', 0.4 * s, 0.5 * s, 0.24 * s, x, y + 0.36 * s, z - 0.08, 0.08, -0.12);
    B.sphere('skin', 0.105 * s, x, y + 0.74 * s, z - 0.02, 1, 1.12, 1);
    B.sphere('trim', 0.11 * s, x, y + 0.8 * s, z - 0.03, 1, 0.55, 1.05);
    B.box('trim', 0.2 * s, 0.025, 0.1, x, y + 0.79 * s, z + 0.1);
    for (const sd of [-1, 1]) B.strut('cloth', [x + sd * 0.18 * s, y + 0.52 * s, z - 0.05], [x + sd * 0.15 * s, y + 0.42 * s, z + 0.32], 0.05 * s);
  }
  function steeringWheel(group, mats, x, y, z, tilt, r) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.x = tilt;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.12, 6, 20), mats.trim);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(r * 1.9, r * 0.12, r * 0.08), mats.trim);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(r * 0.12, r, r * 0.08), mats.trim);
    spoke2.position.y = -r * 0.5;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.15, 0.4, 6), mats.trim);
    col.rotation.x = Math.PI / 2;
    col.position.z = 0.2;
    g.add(rim, spoke, spoke2, col);
    group.add(g);
    return g;
  }
  function wiper(group, mats, x, y, z, tilt, len) {
    const base = new THREE.Group();
    base.position.set(x, y, z);
    base.rotation.x = tilt;
    const arm = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.025, len, 0.02), mats.trim);
    a.position.y = len / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, len * 0.8, 0.03), mats.trim);
    blade.position.set(0, len * 0.55, 0.015);
    arm.add(a, blade);
    arm.rotation.z = 1.35;
    base.add(arm);
    group.add(base);
    return arm;
  }
  function beacon(group, mats, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.05, 12), mats.trim);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 12), mats.amber);
    dome.position.y = 0.09;
    const rot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.02), mats.lens);
    rot.position.y = 0.09;
    g.add(base, dome, rot);
    group.add(g);
    return rot;
  }
  // ---------------------------------------------------------------- vehicles
  // Each builder fills B (body parts), may add animated extras through ctx and returns notes.
  function ferret(B, ctx, sp) {
    // low tub with a nose cone and side pods
    B.panel('paint', [[1.5, -0.08], [1.58, 0.1], [1.25, 0.3], [0.6, 0.36], [0.35, 0.42], [-0.8, 0.42], [-1.05, 0.5], [-1.5, 0.52], [-1.56, 0.1]], -0.12, null, 1.1, 0.05);
    B.sym((s) => {
      B.rbox('paint2', 0.18, 0.28, 1.5, s * 0.62, 0.12, -0.05, 0.06);
      B.rbox('trim', 0.05, 0.12, 1.2, s * 0.73, 0.18, -0.05, 0.02);
      // tube cage: main hoop, front hoop, roof rails, rear braces, side bars
      B.tube('frame', [[s * 0.62, 0.36, -0.42], [s * 0.62, 0.92, -0.5], [s * 0.5, 1.06, -0.52], [0, 1.08, -0.52]], 0.032, 10);
      B.tube('frame', [[s * 0.6, 0.34, 0.5], [s * 0.56, 0.86, 0.32], [s * 0.46, 1.02, 0.2], [0, 1.03, 0.2]], 0.032, 10);
      B.strut('frame', [s * 0.48, 1.03, 0.2], [s * 0.5, 1.06, -0.52], 0.03);
      B.strut('frame', [s * 0.6, 0.92, -0.5], [s * 0.45, 0.52, -1.45], 0.028);
      B.strut('frame', [s * 0.62, 0.42, 0.45], [s * 0.62, 0.42, -0.42], 0.03);
      B.strut('frame', [s * 0.6, 0.3, 0.5], [s * 0.42, 0.25, 1.45], 0.028);
      B.strut('frame', [s * 0.56, 0.86, 0.32], [s * 0.36, 0.38, 1.2], 0.026);
      // head and tail lights
      B.cyl('trim', 0.09, 0.08, s * 0.32, 0.36, 1.28, 'z', 12);
      B.cyl('lens', 0.075, 0.03, s * 0.32, 0.36, 1.33, 'z', 12);
      B.box('tail', 0.12, 0.08, 0.03, s * 0.38, 0.46, -1.57);
      // seats and harness
      seat(B, s * 0.27, 0.32, -0.05, 0.92);
    });
    driver(B, 0.27, 0.36, 0.0, 0.92);
    // light bar on the cage
    B.rbox('trim', 0.9, 0.09, 0.1, 0, 1.12, 0.22, 0.03);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) B.cyl('lens', 0.04, 0.03, x, 1.12, 0.28, 'z', 10);
    // rear engine with exhaust and spare tyre
    B.rbox('frame', 0.7, 0.42, 0.62, 0, 0.62, -1.1, 0.06);
    B.rbox('chrome', 0.5, 0.08, 0.5, 0, 0.86, -1.1, 0.03);
    B.tube('chrome', [[-0.3, 0.55, -1.35], [-0.42, 0.4, -1.5], [-0.42, 0.12, -1.6]], 0.04, 10);
    B.cyl('frame', 0.09, 0.32, -0.42, 0.1, -1.55, 'z', 10);
    // nose: bumper tube and winch
    B.tube('frame', [[-0.55, 0.0, 1.5], [0, 0.04, 1.62], [0.55, 0.0, 1.5]], 0.035, 12);
    B.rbox('trim', 0.5, 0.16, 0.18, 0, -0.02, 1.52, 0.03);
    // dash and steering column
    B.rbox('trim', 0.9, 0.12, 0.2, 0, 0.62, 0.36, 0.04, -0.4);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.27, 0.74, 0.3, -0.9, 0.15);
    ctx.spare = { r: sp.wheelR * 0.94, w: sp.wheelW, x: 0, y: 0.86, z: -1.42, rx: 0.25 };
    // independent arms from the tub to each hub (animated)
    ctx.arms = [
      { wi: 0, a: [0.42, 0.18, 1.08], off: [-0.08, 0.02, 0] }, { wi: 0, a: [0.42, -0.08, 0.88], off: [-0.08, -0.06, 0] },
      { wi: 1, a: [-0.42, 0.18, 1.08], off: [0.08, 0.02, 0] }, { wi: 1, a: [-0.42, -0.08, 0.88], off: [0.08, -0.06, 0] },
      { wi: 2, a: [0.4, 0.2, -0.82], off: [-0.08, 0.02, 0] }, { wi: 2, a: [0.4, -0.06, -1.2], off: [-0.08, -0.06, 0] },
      { wi: 3, a: [-0.4, 0.2, -0.82], off: [0.08, 0.02, 0] }, { wi: 3, a: [-0.4, -0.06, -1.2], off: [0.08, -0.06, 0] },
    ];
    ctx.shocks = [
      { wi: 0, a: [0.3, 0.62, 1.0], off: [-0.06, 0.05, 0] }, { wi: 1, a: [-0.3, 0.62, 1.0], off: [0.06, 0.05, 0] },
      { wi: 2, a: [0.3, 0.75, -0.9], off: [-0.06, 0.05, 0] }, { wi: 3, a: [-0.3, 0.75, -0.9], off: [0.06, 0.05, 0] },
    ];
    ctx.drumAt = [0, -0.02, 1.52];
    ctx.decal = { x: 0.56, y: 0.24, z: 0.6, w: 0.62 };
    ctx.antenna = [-0.5, 1.08, -0.5, 1.3];
  }

  // Boxy long-wheelbase expedition wagon: flat panels, round lamps in square bezels, external
  // door hinges, alpine roof lights, big square-edged arches. Two liveries:
  // 0 expedition (external cage, light bar, wing plates), 1 urban (roof rack with four lamps,
  // rear ladder, window guards, black front panel).
  function marten(B, ctx, sp) {
    const L = sp.livery || 0;
    const ar = [{ z: 1.4, r: 0.62, lift: 0.1 }, { z: -1.4, r: 0.62, lift: 0.1 }];
    const face = L ? 'trim' : 'paint';
    // lower body: flat sides, bonnet line, waist
    B.panel('paint', [[2.16, -0.08], [2.18, 0.47], [2.14, 0.5], [1.18, 0.52], [1.14, 0.6], [-2.24, 0.6], [-2.27, 0.56], [-2.27, -0.2]], -0.2, ar, 1.78, 0.022);
    // bonnet with its raised centre, flat wing tops
    B.rbox('paint', 1.06, 0.05, 0.98, 0, 0.535, 1.66, 0.02);
    B.rbox('trim', 1.08, 0.012, 0.02, 0, 0.525, 2.15, 0.004);
    // upper body: slim pillars, sill and roof rails around big flat windows
    B.sym((s) => {
      const x = s * 0.845;
      B.rbox('paint', 0.07, 0.08, 3.4, x, 0.64, -0.57, 0.015);
      B.rbox('paint', 0.07, 0.08, 3.42, x, 1.26, -0.58, 0.015);
      for (const z of [0.1, -0.95, -2.2]) B.rbox('paint', 0.075, 0.62, 0.1, x, 0.95, z, 0.015);
      for (const [z0, z1] of [[1.03, 0.16], [0.04, -0.89], [-1.01, -2.14]]) {
        B.rbox('glass', 0.012, 0.56, z0 - z1, x, 0.95, (z0 + z1) / 2, 0.01);
        B.rbox('trim', 0.02, 0.025, z0 - z1, s * 0.85, 0.675, (z0 + z1) / 2, 0.005);
      }
      // windscreen frame (near upright), and alpine lights in the roof edge
      B.bar('trim', [s * 0.8, 0.58, 1.15], [s * 0.82, 1.3, 1.04], 0.07, 0.07);
      for (const z of [-0.55, -1.0, -1.45, -1.9]) B.rbox('trim', 0.015, 0.07, 0.34, s * 0.82, 1.335, z, 0.01);
      // door seams, external hinges, handles
      for (const z of [1.08, 0.1, -0.95]) B.box('trim', 0.01, 0.78, 0.012, s * 0.892, 0.2, z);
      for (const y of [0.1, 0.42]) B.rbox('trim', 0.05, 0.08, 0.06, s * 0.9, y, 1.04, 0.01);
      for (const z of [0.25, -0.8]) B.rbox('chrome', 0.03, 0.03, 0.13, s * 0.9, 0.48, z, 0.01);
      // mirrors on stalks from the front doors
      B.strut('trim', [s * 0.88, 0.62, 1.0], [s * 1.04, 0.82, 1.02], 0.016);
      B.rbox('trim', 0.05, 0.22, 0.16, s * 1.07, 0.86, 1.02, 0.025);
      // big square-edged arches and rock sliders
      B.flare('trim', 1.4, -0.1, 0.62, s * 0.92, 0.17, 0.13);
      B.flare('trim', -1.4, -0.1, 0.62, s * 0.92, 0.17, 0.13);
      B.rbox('frame', 0.12, 0.09, 1.6, s * 0.96, -0.23, -0.02, 0.02);
      for (const z of [-0.6, 0.0, 0.6]) B.rbox('frame', 0.12, 0.08, 0.05, s * 0.88, -0.23, z, 0.01);
      // front: round lamps in square black bezels, indicators above
      B.rbox('trim', 0.3, 0.3, 0.05, s * 0.66, 0.27, 2.2, 0.03);
      B.cyl('chrome', 0.118, 0.03, s * 0.66, 0.27, 2.222, 'z', 22);
      B.cyl('lens', 0.1, 0.03, s * 0.66, 0.27, 2.232, 'z', 22);
      B.cyl('amber', 0.034, 0.02, s * 0.8, 0.44, 2.2, 'z', 12);
      B.cyl('lens', 0.034, 0.02, s * 0.52, 0.44, 2.2, 'z', 12);
      // rear: small vertical lamp clusters, mud flaps
      B.rbox('trim', 0.12, 0.36, 0.05, s * 0.78, 0.1, -2.29, 0.02);
      B.cyl('tail', 0.042, 0.02, s * 0.78, 0.22, -2.32, 'z', 12);
      B.cyl('amber', 0.042, 0.02, s * 0.78, 0.1, -2.32, 'z', 12);
      B.cyl('lens', 0.036, 0.02, s * 0.78, -0.01, -2.32, 'z', 12);
      B.rbox('trim', 0.34, 0.38, 0.02, s * 0.72, -0.35, -2.06, 0.01);
      B.rbox('trim', 0.3, 0.2, 0.02, s * 0.72, -0.38, 0.78, 0.01);
      // red recovery shackles
      B.at('tail', new THREE.TorusGeometry(0.05, 0.018, 6, 12), s * 0.62, -0.1, 2.49, 0, Math.PI / 2, 0);
    });
    // windscreen and roof
    B.rbox('trim', 1.66, 0.06, 0.07, 0, 0.6, 1.15, 0.01);
    B.rbox('trim', 1.66, 0.06, 0.07, 0, 1.3, 1.04, 0.01);
    B.bar('glass', [0, 0.63, 1.14], [0, 1.27, 1.045], 1.52, 0.012);
    B.rbox('paint2', 1.74, 0.08, 3.38, 0, 1.335, -0.6, 0.03);
    B.rbox('paint2', 1.6, 0.04, 3.2, 0, 1.39, -0.62, 0.03);
    // rear face: pillars around the door window
    B.rbox('paint', 1.7, 0.07, 0.06, 0, 1.26, -2.25, 0.01);
    B.rbox('paint', 1.7, 0.08, 0.06, 0, 0.64, -2.25, 0.01);
    B.rbox('glass', 1.5, 0.55, 0.012, 0, 0.95, -2.255, 0.01);
    B.rbox('paint', 0.07, 0.6, 0.06, 0.12, 0.95, -2.25, 0.01);
    B.rbox('chrome', 0.03, 0.03, 0.12, 0.05, 0.4, -2.29, 0.01);
    // front panel, grille, bumper with winch and plate, alloy skid plate
    B.rbox(face, 1.74, 0.52, 0.04, 0, 0.23, 2.19, 0.012);
    B.rbox('trim', 0.86, 0.36, 0.05, 0, 0.27, 2.205, 0.015);
    for (let i = 0; i < 4; i++) B.box('frame', 0.8, 0.028, 0.02, 0, 0.15 + i * 0.085, 2.235);
    B.rbox('frame', 1.88, 0.24, 0.28, 0, -0.09, 2.33, 0.035);
    B.rbox('frame', 0.64, 0.22, 0.24, 0, -0.05, 2.43, 0.03);
    B.rbox('chrome', 1.3, 0.025, 0.78, 0, -0.33, 2.0, 0.01, -0.28);
    B.rbox('frame', 1.62, 0.18, 0.18, 0, -0.17, -2.36, 0.03);
    B.rbox('frame', 0.12, 0.1, 0.2, 0, -0.2, -2.48, 0.02);
    // interior
    seat(B, 0.4, 0.28, 0.45);
    seat(B, -0.4, 0.28, 0.45);
    B.rbox('seat', 1.5, 0.48, 0.45, 0, 0.42, -0.5, 0.06);
    driver(B, 0.4, 0.33, 0.5);
    B.rbox('trim', 1.58, 0.2, 0.3, 0, 0.6, 0.98, 0.04);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.4, 0.8, 0.8, -1.1, 0.19);
    ctx.wipers = [0.5, 0.0, -0.5].map((x) => wiper(ctx.body, ctx.mats, x, 0.64, 1.14, -0.15, 0.38));
    // underside: chassis rails, axles, exhaust out the side
    B.sym((s) => B.rbox('frame', 0.1, 0.16, 4.3, s * 0.42, -0.24, 0, 0.02));
    B.tube('chrome', [[0.3, -0.28, 0.9], [0.5, -0.3, -0.5], [0.6, -0.28, -1.9], [0.72, -0.26, -2.2]], 0.035, 16);
    if (L === 0) {
      // external roll cage: A-pillar tubes off the wings, roof rails, B and C hoops, rear legs
      B.sym((s) => {
        B.tube('frame', [[s * 0.8, 0.52, 1.95], [s * 0.84, 0.9, 1.4], [s * 0.85, 1.45, 1.06]], 0.032, 12);
        B.strut('frame', [s * 0.85, 1.47, 1.06], [s * 0.86, 1.47, -2.22], 0.032);
        B.strut('frame', [s * 0.86, 1.47, 0.08], [s * 0.93, 0.62, 0.08], 0.03);
        B.strut('frame', [s * 0.86, 1.47, -1.0], [s * 0.93, 0.62, -1.0], 0.03);
        B.tube('frame', [[s * 0.86, 1.47, -2.22], [s * 0.88, 1.2, -2.32], [s * 0.86, -0.1, -2.36]], 0.032, 10);
        B.strut('frame', [s * 0.93, 0.62, 0.08], [s * 0.93, 0.62, -1.0], 0.028);
        B.rbox('trim', 0.28, 0.015, 0.78, s * 0.66, 0.508, 1.72, 0.005);
      });
      for (const z of [1.06, 0.08, -1.0, -2.22]) B.strut('frame', [0.86, 1.47, z], [-0.86, 1.47, z], 0.03);
      B.strut('frame', [0.86, 1.47, 0.08], [-0.86, 1.47, -1.0], 0.026);
      // light bar on the front hoop, driving lamps on the bumper
      B.rbox('trim', 1.36, 0.1, 0.1, 0, 1.55, 1.08, 0.03);
      for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) B.rbox('lens', 0.18, 0.06, 0.02, x, 1.55, 1.135, 0.01);
      B.sym((s) => {
        B.cyl('frame', 0.1, 0.1, s * 0.48, 0.15, 2.43, 'z', 18);
        B.cyl('lens', 0.085, 0.02, s * 0.48, 0.15, 2.485, 'z', 18);
      });
    } else {
      // full-length roof rack with four big lamps at the front
      B.sym((s) => {
        B.strut('frame', [s * 0.82, 1.54, 1.12], [s * 0.82, 1.54, -2.2], 0.022);
        B.strut('frame', [s * 0.82, 1.66, 1.12], [s * 0.82, 1.66, -2.2], 0.018);
        for (let i = 0; i <= 8; i++) {
          const z = 1.12 - i * 0.415;
          B.strut('frame', [s * 0.82, 1.42, z], [s * 0.82, 1.66, z], 0.016);
        }
        // rear window guards
        for (const [z0, z1] of [[-1.01, -2.14]]) for (let k = 0; k <= 6; k++) B.strut('frame', [s * 0.86, 0.69, z0 + (z1 - z0) * (k / 6)], [s * 0.86, 1.21, z0 + (z1 - z0) * (k / 6)], 0.006);
        for (let k = 0; k <= 4; k++) B.strut('frame', [s * 0.86, 0.69 + k * 0.13, -1.01], [s * 0.86, 0.69 + k * 0.13, -2.14], 0.006);
      });
      for (let i = 0; i <= 7; i++) B.strut('frame', [0.82, 1.54, 1.12 - i * 0.47], [-0.82, 1.54, 1.12 - i * 0.47], 0.016);
      for (const x of [-0.6, -0.2, 0.2, 0.6]) {
        B.cyl('frame', 0.12, 0.1, x, 1.66, 1.16, 'z', 20);
        B.cyl('chrome', 0.122, 0.02, x, 1.66, 1.21, 'z', 20);
        B.cyl('lens', 0.1, 0.02, x, 1.66, 1.218, 'z', 20);
      }
      for (let k = 0; k <= 8; k++) B.strut('frame', [-0.75 + k * 0.1875, 0.69, -2.28], [-0.75 + k * 0.1875, 1.21, -2.28], 0.006);
      // ladder up the back
      for (const x of [-0.45, -0.75]) B.strut('frame', [x, -0.12, -2.3], [x, 1.62, -2.3], 0.02);
      for (let k = 0; k < 7; k++) B.strut('frame', [-0.45, 0.0 + k * 0.23, -2.3], [-0.75, 0.0 + k * 0.23, -2.3], 0.014);
    }
    ctx.spare = { r: sp.wheelR * 0.98, w: sp.wheelW, x: 0.28, y: 0.55, z: -2.46, rx: Math.PI / 2 };
    ctx.snorkel = [[-0.9, 0.32, 1.78], [-0.92, 0.55, 1.3], [-0.87, 1.15, 1.1], [-0.85, 1.48, 1.05]];
    ctx.drumAt = [0, -0.02, 2.56];
    ctx.decal = { x: 0.892, y: 0.3, z: 0.38, w: 0.58 };
    ctx.plates = [{ x: 0, y: -0.09, z: 2.475, w: 0.52, ry: 0 }, { x: -0.3, y: -0.17, z: -2.455, w: 0.46, ry: Math.PI }];
    ctx.antenna = [0.8, 0.52, 1.95, 1.3];
    ctx.solid = [[0, 1, 0], [2, 3, 0]];
  }

  function wolf(B, ctx, sp) {
    const fa = { z: 1.7, r: 0.6, lift: 0.1 },
      ra = { z: -1.55, r: 0.6, lift: 0.1 };
    // cab and nose
    B.panel('paint', [[2.62, -0.12], [2.67, 0.34], [2.62, 0.66], [2.5, 0.8], [1.0, 0.88], [0.86, 0.93], [-0.58, 0.95], [-0.58, -0.12]], -0.12, [fa], 1.9, 0.06);
    // bed sides with an arch
    B.sym((s) => {
      B.ext('paint', sideShape([[-0.66, -0.08], [-0.66, 0.97], [-2.66, 0.97], [-2.66, -0.08]], -0.08, [ra]), 0.07, s * 0.915, 0.02, 10);
      const x = s * 0.9;
      B.bar('paint', [x, 0.92, 0.86], [x, 1.53, 0.42], 0.07, 0.09);
      B.bar('paint', [x, 0.94, -0.54], [x, 1.54, -0.5], 0.07, 0.14);
      B.ext('glass', sideShape([[0.8, 0.98], [0.42, 1.48], [-0.47, 1.48]], 0.98), 0.012, s * 0.905, 0, 2);
      B.box('trim', 0.012, 0.92, 0.012, s * 0.955, 0.42, 0.84);
      B.box('trim', 0.012, 0.92, 0.012, s * 0.955, 0.42, -0.52);
      B.rbox('chrome', 0.03, 0.035, 0.18, s * 0.965, 0.72, -0.3, 0.012);
      B.strut('trim', [s * 0.92, 0.98, 0.8], [s * 1.06, 1.05, 0.86], 0.02);
      B.rbox('trim', 0.05, 0.22, 0.15, s * 1.08, 1.06, 0.86, 0.025);
      B.rbox('frame', 0.16, 0.06, 1.6, s * 0.96, -0.18, 0.05, 0.02);
      B.flare('trim', 1.7, -0.03, 0.6, s * 0.94, 0.14);
      B.flare('trim', -1.55, -0.03, 0.6, s * 0.94, 0.14);
      B.rbox('trim', 0.05, 0.03, 1.95, s * 0.93, 0.99, -1.65, 0.01);
      // lights
      B.rbox('trim', 0.32, 0.2, 0.06, s * 0.66, 0.52, 2.64, 0.03);
      B.rbox('lens', 0.26, 0.14, 0.03, s * 0.66, 0.52, 2.67, 0.02);
      B.rbox('amber', 0.1, 0.06, 0.03, s * 0.86, 0.3, 2.66, 0.01);
      B.rbox('tail', 0.08, 0.32, 0.05, s * 0.89, 0.62, -2.68, 0.02);
      B.at('trim', new THREE.TorusGeometry(0.05, 0.016, 5, 10), s * 0.6, -0.1, 2.85, 0, Math.PI / 2, 0);
    });
    B.rbox('paint2', 1.86, 0.08, 1.12, 0, 1.55, -0.06, 0.035);
    B.bar('glass', [0, 0.93, 0.85], [0, 1.5, 0.43], 1.7, 0.015);
    B.rbox('glass', 1.4, 0.42, 0.015, 0, 1.22, -0.59, 0.01);
    // bed floor, front wall, tailgate
    B.rbox('trim', 1.78, 0.06, 2.0, 0, 0.59, -1.65, 0.01);
    for (let i = -3; i <= 3; i++) B.box('frame', 0.04, 0.025, 1.96, i * 0.24, 0.63, -1.65);
    B.rbox('paint', 1.84, 0.42, 0.06, 0, 0.78, -0.66, 0.02);
    B.rbox('paint', 1.84, 0.42, 0.06, 0, 0.78, -2.66, 0.02);
    B.rbox('chrome', 0.3, 0.05, 0.02, 0, 0.9, -2.7, 0.01);
    // roll bar with lights behind the cab
    B.tube('frame', [[0.86, 0.98, -0.7], [0.82, 1.62, -0.72], [-0.82, 1.62, -0.72], [-0.86, 0.98, -0.7]], 0.035, 24);
    B.rbox('trim', 1.1, 0.1, 0.1, 0, 1.68, -0.72, 0.03);
    for (const x of [-0.36, 0, 0.36]) B.cyl('lens', 0.045, 0.03, x, 1.68, -0.66, 'z', 10);
    // nose: grille slats, bumper, winch
    B.rbox('trim', 1.24, 0.34, 0.06, 0, 0.52, 2.64, 0.03);
    for (let i = 0; i < 4; i++) B.box('chrome', 1.2, 0.035, 0.03, 0, 0.4 + i * 0.08, 2.67);
    B.rbox('frame', 1.98, 0.24, 0.26, 0, 0.0, 2.72, 0.06);
    B.rbox('frame', 1.9, 0.2, 0.2, 0, 0.02, -2.74, 0.05);
    B.box('chrome', 0.02, 0.05, 0.6, 0.3, 0.91, 1.7);
    B.box('chrome', 0.02, 0.05, 0.6, -0.3, 0.91, 1.7);
    // interior
    seat(B, 0.42, 0.62, 0.0);
    seat(B, -0.42, 0.62, 0.0);
    driver(B, 0.42, 0.67, 0.05);
    B.rbox('trim', 1.7, 0.16, 0.34, 0, 0.98, 0.68, 0.05);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.42, 1.12, 0.58, -1.05, 0.18);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0.18, 0.95, 0.83, -0.64, 0.45), wiper(ctx.body, ctx.mats, -0.48, 0.95, 0.83, -0.64, 0.45)];
    B.sym((s) => B.rbox('frame', 0.12, 0.18, 5.0, s * 0.5, -0.22, 0, 0.02));
    B.tube('chrome', [[-0.35, -0.25, 1.0], [-0.55, -0.28, -0.6], [-0.7, -0.27, -2.5], [-0.7, -0.25, -2.72]], 0.04, 16);
    B.cyl('frame', 0.2, 0.7, 0.55, -0.12, -0.2, 'z', 12);
    ctx.snorkel = [[1.0, 0.6, 1.95], [1.02, 0.9, 1.0], [0.95, 1.45, 0.5], [0.92, 1.66, 0.42]];
    ctx.drumAt = [0, 0.0, 2.85];
    ctx.decal = { x: 0.958, y: 0.5, z: 0.18, w: 0.9 };
    ctx.antenna = [-0.82, 1.64, -0.72, 1.3];
    ctx.solid = [[0, 1, 0], [2, 3, 0]];
  }

  function ox(B, ctx, sp) {
    // narrow engine hood with grille and ballast weights
    B.panel('paint', [[2.12, 0.25], [2.18, 0.85], [2.1, 1.25], [1.9, 1.38], [0.25, 1.4], [0.1, 1.3], [0.1, 0.25]], 0.25, null, 0.92, 0.07);
    B.rbox('trim', 0.8, 0.6, 0.05, 0, 0.8, 2.17, 0.04);
    for (let i = 0; i < 6; i++) B.box('chrome', 0.76, 0.03, 0.03, 0, 0.58 + i * 0.09, 2.19);
    for (let i = 0; i < 5; i++) B.rbox('frame', 1.1, 0.14, 0.32, 0, 0.12 + i * 0.15, 2.42, 0.03);
    B.rbox('frame', 0.7, 0.26, 1.9, 0, 0.12, 1.25, 0.04);
    // cab platform, fenders over the big tyres
    B.rbox('frame', 1.5, 0.12, 1.7, 0, 0.88, -0.65, 0.03);
    B.sym((s) => {
      B.flare('paint', -1.0, 0.0, 0.93, s * 0.93, 0.6, 0.06);
      B.rbox('paint', 0.62, 0.05, 0.8, s * 0.93, 0.98, 0.0, 0.02);
      // cab posts
      B.strut('frame', [s * 0.66, 0.94, 0.06], [s * 0.66, 2.55, -0.05], 0.035);
      B.strut('frame', [s * 0.66, 0.94, -1.42], [s * 0.66, 2.55, -1.38], 0.04);
      B.ext('glass', sideShape([[0.0, 1.05], [-0.06, 2.48], [-1.36, 2.48]], 1.05), 0.012, s * 0.665, 0, 2);
      B.rbox('chrome', 0.03, 0.4, 0.03, s * 0.69, 1.65, -0.85, 0.01);
      // lights on the hood sides and the cab roof
      B.cyl('trim', 0.09, 0.08, s * 0.38, 1.18, 2.12, 'z', 12);
      B.cyl('lens', 0.075, 0.03, s * 0.38, 1.18, 2.16, 'z', 12);
      B.cyl('lens', 0.06, 0.03, s * 0.5, 2.6, 0.12, 'z', 10);
      B.rbox('tail', 0.1, 0.16, 0.04, s * 1.15, 0.95, -1.42, 0.02);
      // steps
      for (let i = 0; i < 2; i++) B.rbox('frame', 0.12, 0.03, 0.34, s * 0.82, 0.3 + i * 0.3, 0.3, 0.01);
      // hitch arms
      B.strut('frame', [s * 0.35, 0.35, -1.6], [s * 0.42, 0.1, -2.3], 0.04);
    });
    B.rbox('paint2', 1.48, 0.1, 1.72, 0, 2.6, -0.68, 0.05);
    B.bar('glass', [0, 1.0, 0.08], [0, 2.5, 0.0], 1.25, 0.015);
    B.bar('glass', [0, 1.0, -1.44], [0, 2.5, -1.4], 1.25, 0.015);
    // tall exhaust and air pre-cleaner
    B.cyl('frame', 0.07, 1.3, 0.55, 1.95, 1.3, 'y', 10);
    B.cyl('chrome', 0.09, 0.4, 0.55, 2.05, 1.3, 'y', 10);
    B.cyl('frame', 0.07, 0.9, -0.5, 1.8, 1.55, 'y', 10);
    B.cyl('glass', 0.13, 0.2, -0.5, 2.32, 1.55, 'y', 12);
    // rear cargo rack
    B.rbox('frame', 1.4, 0.06, 1.3, 0, 0.9, -2.5, 0.02);
    B.sym((s) => {
      B.strut('frame', [s * 0.68, 0.92, -1.86], [s * 0.68, 1.4, -1.86], 0.025);
      B.strut('frame', [s * 0.68, 0.92, -3.14], [s * 0.68, 1.4, -3.14], 0.025);
      B.strut('frame', [s * 0.68, 1.4, -1.86], [s * 0.68, 1.4, -3.14], 0.025);
      B.strut('frame', [s * 0.5, 0.88, -1.5], [s * 0.6, 0.88, -1.86], 0.03);
    });
    B.strut('frame', [-0.68, 1.4, -3.14], [0.68, 1.4, -3.14], 0.025);
    // interior
    seat(B, 0, 1.0, -0.75, 1.05);
    driver(B, 0, 1.05, -0.65, 1.05);
    B.rbox('trim', 0.5, 0.5, 0.2, 0, 1.25, -0.05, 0.05);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0, 1.72, -0.25, -0.55, 0.21);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0, 1.05, 0.09, -0.05, 0.6)];
    ctx.beaconAt = [0.45, 2.66, -1.3];
    ctx.drumAt = [0, -0.18, 2.25];
    ctx.decal = { x: 0.475, y: 0.95, z: 1.15, w: 0.8 };
    ctx.solid = [[2, 3, 0]];
    ctx.frontBeam = true;
    ctx.cab = { pivot: [0, 0.92, -0.66], test: (c) => c.y > 0.93 && c.z > -1.55 && c.z < 0.16 && Math.abs(c.x) < 0.75 };
    ctx.antenna = [-0.6, 2.66, -1.35, 1.2];
  }

  function bison(B, ctx, sp) {
    // hood (narrow) and cab (wide) as separate rounded panels
    B.panel('paint', [[4.0, 0.3], [4.08, 0.85], [3.98, 1.26], [3.86, 1.34], [2.2, 1.42], [2.15, 0.3]], 0.3, null, 1.72, 0.07);
    B.panel('paint', [[2.18, 0.28], [2.18, 1.42], [2.12, 1.48], [0.32, 1.5], [0.3, 0.28]], 0.28, null, 2.32, 0.06);
    B.sym((s) => {
      // front fenders with arch flares
      B.ext('paint', sideShape([[3.62, 0.25], [3.5, 0.72], [3.2, 0.82], [2.3, 0.82], [2.15, 0.25]], 0.25, [{ z: 2.75, r: 0.72, lift: 0.0 }]), 0.5, s * 1.0, 0.04, 12);
      B.flare('trim', 2.75, 0.25, 0.72, s * 1.21, 0.1, 0.07);
      // greenhouse
      const x = s * 1.12;
      B.bar('paint', [x, 1.46, 2.1], [x, 2.02, 1.85], 0.08, 0.1);
      B.bar('paint', [x, 1.48, 0.34], [x, 2.03, 0.34], 0.08, 0.14);
      B.ext('glass', sideShape([[2.04, 1.52], [1.84, 1.96], [0.44, 1.96], [0.44, 1.52]], 1.52), 0.012, s * 1.125, 0, 2);
      B.box('trim', 0.012, 1.1, 0.012, s * 1.163, 0.9, 1.0);
      B.rbox('chrome', 0.03, 0.04, 0.2, s * 1.17, 1.3, 0.7, 0.012);
      // big mirrors on arms
      B.strut('frame', [s * 1.15, 1.7, 2.0], [s * 1.42, 1.8, 2.05], 0.02);
      B.rbox('trim', 0.06, 0.42, 0.2, s * 1.45, 1.7, 2.05, 0.03);
      // steps and tanks
      for (let i = 0; i < 2; i++) B.rbox('frame', 0.3, 0.035, 0.45, s * 1.1, 0.12 + i * 0.32, 1.25, 0.012);
      // bed stakes and rails
      for (const z of [-0.2, -1.55, -2.85, -4.1]) B.rbox('frame', 0.09, 1.25, 0.09, s * 1.15, 1.18, z, 0.02);
      B.rbox('frame', 0.07, 0.09, 4.2, s * 1.15, 1.76, -2.15, 0.02);
      B.rbox('frame', 0.07, 0.09, 4.2, s * 1.15, 1.18, -2.15, 0.02);
      // tandem fenders, mud flaps, tail lights
      B.rbox('trim', 0.62, 0.06, 2.5, s * 1.0, 0.43, -1.7, 0.02);
      B.rbox('trim', 0.55, 0.56, 0.03, s * 1.0, 0.0, -3.28, 0.01);
      B.rbox('tail', 0.2, 0.14, 0.05, s * 1.0, 0.3, -4.22, 0.02);
      // lights
      B.cyl('trim', 0.15, 0.12, s * 0.98, 0.86, 3.35, 'z', 16);
      B.cyl('lens', 0.125, 0.04, s * 0.98, 0.86, 3.42, 'z', 16);
      B.rbox('amber', 0.14, 0.07, 0.04, s * 1.18, 0.7, 3.18, 0.01);
      B.at('trim', new THREE.TorusGeometry(0.07, 0.02, 5, 10), s * 0.7, -0.05, 4.2, 0, Math.PI / 2, 0);
      // frame rails
      B.rbox('frame', 0.18, 0.28, 7.9, s * 0.48, -0.05, -0.05, 0.02);
    });
    B.rbox('paint2', 2.34, 0.1, 1.9, 0, 2.05, 1.22, 0.05);
    B.bar('glass', [0, 1.5, 2.13], [0, 1.98, 1.88], 2.1, 0.015);
    B.rbox('glass', 1.6, 0.4, 0.015, 0, 1.75, 0.3, 0.01);
    // grille, bumper
    B.rbox('trim', 1.4, 0.78, 0.06, 0, 0.82, 4.04, 0.03);
    for (let i = 0; i < 6; i++) B.box('chrome', 1.36, 0.04, 0.03, 0, 0.5 + i * 0.12, 4.07);
    B.rbox('frame', 2.45, 0.34, 0.3, 0, 0.0, 4.05, 0.06);
    B.rbox('chrome', 0.5, 0.03, 0.02, 0, 1.3, 3.9, 0.01);
    // headache rack, spare wheel, bed floor
    B.rbox('frame', 2.36, 0.08, 0.08, 0, 1.9, -0.12, 0.02);
    B.rbox('frame', 2.36, 0.08, 0.08, 0, 1.25, -0.12, 0.02);
    for (let i = -2; i <= 2; i++) B.rbox('frame', 0.06, 0.7, 0.05, i * 0.5, 1.55, -0.12, 0.01);
    for (let i = 0; i < 7; i++) B.rbox('wood', 0.32, 0.12, 4.25, -1.02 + i * 0.34, 0.49, -2.12, 0.015);
    B.rbox('frame', 2.4, 0.2, 0.12, 0, 0.42, -4.24, 0.02);
    // snorkel, exhaust, tanks
    B.tube('frame', [[-1.2, 0.95, 2.05], [-1.24, 1.5, 2.08], [-1.24, 2.3, 2.05], [-1.24, 2.55, 1.98]], 0.085, 14);
    B.rbox('frame', 0.24, 0.2, 0.32, -1.24, 2.6, 1.95, 0.05);
    B.cyl('frame', 0.075, 2.3, 1.05, 1.2, 0.12, 'y', 10);
    B.cyl('chrome', 0.1, 0.7, 1.05, 1.1, 0.12, 'y', 10);
    B.tube('frame', [[1.05, 2.3, 0.12], [1.05, 2.42, 0.1], [1.05, 2.48, 0.02]], 0.075, 6);
    B.cyl('chrome', 0.3, 1.0, 1.05, 0.05, 1.2, 'z', 16);
    B.rbox('frame', 0.5, 0.5, 0.9, -1.02, 0.1, 1.2, 0.05);
    // interior
    seat(B, 0.5, 1.02, 1.2);
    seat(B, -0.5, 1.02, 1.2);
    driver(B, 0.5, 1.06, 1.25);
    B.rbox('trim', 2.1, 0.2, 0.36, 0, 1.6, 1.92, 0.05);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.5, 1.55, 1.72, -0.95, 0.22);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0.3, 1.52, 2.1, -0.48, 0.48), wiper(ctx.body, ctx.mats, -0.6, 1.52, 2.1, -0.48, 0.48)];
    ctx.beaconAt = [0.75, 2.1, 1.0];
    ctx.spare = { r: sp.wheelR * 0.95, w: sp.wheelW, x: 0, y: 1.25, z: 0.08, rx: Math.PI / 2 };
    ctx.drumAt = [0, -0.02, 4.22];
    ctx.decal = { x: 1.168, y: 0.85, z: 1.3, w: 1.0 };
    ctx.solid = [[0, 1, -0.3], [2, 3, -0.3], [4, 5, -0.3]];
    ctx.cab = { pivot: [0, 0.3, 1.25], test: (c) => c.y > 0.3 && c.z > 0.25 && c.z < 2.25 };
    ctx.antenna = [-1.0, 2.1, 0.55, 1.5];
  }

  function mammoth(B, ctx, sp) {
    // cab-over: tall rounded cab ahead of the second axle
    B.panel('paint', [[5.3, 0.45], [5.36, 1.4], [5.3, 1.6], [3.3, 1.62], [3.25, 0.45]], 0.45, null, 2.6, 0.08);
    B.sym((s) => {
      B.ext('paint', sideShape([[5.32, 0.1], [5.32, 0.62], [3.3, 0.62], [3.3, 0.1]], 0.1, [{ z: 4.0, r: 0.84, lift: 0.0 }]), 0.42, s * 1.12, 0.05, 12);
      B.flare('trim', 4.0, 0.1, 0.84, s * 1.34, 0.1, 0.08);
      B.flare('trim', 2.5, 0.12, 0.84, s * 1.3, 0.12, 0.08);
      const x = s * 1.25;
      B.bar('paint', [x, 1.6, 5.3], [x, 2.88, 5.12], 0.1, 0.12);
      B.bar('paint', [x, 1.62, 3.32], [x, 2.9, 3.32], 0.1, 0.16);
      B.ext('glass', sideShape([[5.18, 1.66], [5.02, 2.8], [3.44, 2.8], [3.44, 1.66]], 1.66), 0.012, s * 1.255, 0, 2);
      B.box('trim', 0.012, 1.3, 0.012, s * 1.305, 1.0, 4.3);
      B.rbox('chrome', 0.03, 0.04, 0.2, s * 1.31, 1.45, 3.75, 0.012);
      B.strut('frame', [s * 1.28, 2.4, 5.2], [s * 1.58, 2.5, 5.26], 0.022);
      B.rbox('trim', 0.06, 0.5, 0.22, s * 1.6, 2.35, 5.26, 0.03);
      for (let i = 0; i < 3; i++) B.rbox('frame', 0.32, 0.035, 0.5, s * 1.22, -0.05 + i * 0.3, 3.0, 0.012);
      // fuel tanks between the axle groups
      B.cyl('chrome', 0.34, 1.3, s * 1.05, 0.2, 0.2, 'z', 18);
      B.rbox('frame', 0.1, 0.5, 0.06, s * 1.05, 0.2, -0.47, 0.01);
      // bed stakes, rails, fenders, flaps, lights
      for (let i = 0; i < 5; i++) B.rbox('frame', 0.1, 1.5, 0.1, s * 1.27, 1.55, 0.4 - i * 1.5, 0.02);
      B.rbox('frame', 0.08, 0.1, 6.3, s * 1.27, 2.28, -2.6, 0.02);
      B.rbox('frame', 0.08, 0.1, 6.3, s * 1.27, 1.55, -2.6, 0.02);
      B.rbox('trim', 0.66, 0.06, 2.9, s * 1.1, 0.62, -2.6, 0.02);
      B.rbox('trim', 0.6, 0.6, 0.03, s * 1.1, 0.25, -4.3, 0.01);
      B.rbox('tail', 0.22, 0.16, 0.05, s * 1.05, 0.55, -5.82, 0.02);
      for (const [x2, y2] of [[0.72, 1.0], [0.42, 1.0]]) {
        B.cyl('trim', 0.14, 0.1, s * x2, y2, 5.33, 'z', 16);
        B.cyl('lens', 0.11, 0.04, s * x2, y2, 5.39, 'z', 16);
      }
      B.rbox('amber', 0.16, 0.08, 0.04, s * 1.12, 0.78, 5.36, 0.01);
      B.rbox('frame', 0.2, 0.32, 10.4, s * 0.55, 0.05, -0.2, 0.02);
    });
    B.rbox('paint2', 2.62, 0.14, 2.1, 0, 2.95, 4.28, 0.06);
    B.rbox('paint2', 2.0, 0.28, 0.9, 0, 3.12, 4.0, 0.08);
    B.bar('glass', [0, 1.64, 5.33], [0, 2.84, 5.13], 2.36, 0.015);
    B.rbox('glass', 1.9, 0.5, 0.015, 0, 2.3, 3.24, 0.01);
    // grille band, bumper, roof lights
    B.rbox('trim', 2.1, 0.42, 0.05, 0, 1.15, 5.38, 0.03);
    for (let i = 0; i < 4; i++) B.box('chrome', 2.0, 0.04, 0.03, 0, 1.0 + i * 0.1, 5.41);
    B.rbox('frame', 2.7, 0.36, 0.34, 0, 0.12, 5.42, 0.07);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) B.cyl('lens', 0.06, 0.04, x, 3.08, 4.47, 'z', 10);
    // engine doghouse behind the cab, exhaust and air cleaners
    B.rbox('paint', 1.8, 1.2, 1.7, 0, 1.15, 2.3, 0.1);
    B.rbox('trim', 1.6, 0.06, 1.4, 0, 1.78, 2.3, 0.02);
    B.cyl('frame', 0.09, 2.0, 1.32, 1.95, 2.35, 'y', 10);
    B.cyl('chrome', 0.12, 0.8, 1.32, 1.85, 2.35, 'y', 12);
    B.tube('frame', [[-1.0, 1.0, 3.2], [-1.3, 1.5, 3.05], [-1.32, 2.7, 2.95], [-1.32, 3.25, 2.9]], 0.1, 16);
    B.rbox('frame', 0.28, 0.24, 0.36, -1.32, 3.3, 2.86, 0.06);
    // headache rack and folded knuckle crane
    B.rbox('frame', 2.5, 0.1, 0.1, 0, 2.3, 0.62, 0.02);
    for (let i = -3; i <= 3; i++) B.rbox('frame', 0.06, 1.4, 0.05, i * 0.38, 1.6, 0.62, 0.01);
    B.cyl('paint', 0.2, 1.6, 0.8, 1.6, 1.0, 'y', 12);
    B.bar('paint', [0.8, 2.35, 1.0], [0.6, 2.7, -1.8], 0.22, 0.2);
    B.bar('paint', [0.6, 2.7, -1.8], [0.55, 2.0, -2.6], 0.18, 0.16);
    B.rbox('frame', 0.35, 0.4, 0.35, 0.55, 1.95, -2.65, 0.05);
    // bed floor and rear beam
    for (let i = 0; i < 8; i++) B.rbox('wood', 0.3, 0.12, 6.3, -1.08 + i * 0.31, 0.76, -2.6, 0.015);
    B.rbox('frame', 2.6, 0.24, 0.14, 0, 0.6, -5.85, 0.03);
    // interior
    seat(B, 0.6, 1.72, 4.3);
    seat(B, -0.6, 1.72, 4.3);
    driver(B, 0.6, 1.77, 4.35);
    B.rbox('trim', 2.3, 0.22, 0.4, 0, 1.85, 5.05, 0.05);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.6, 2.12, 4.85, -0.85, 0.24);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0.35, 1.68, 5.32, -0.15, 0.62), wiper(ctx.body, ctx.mats, -0.75, 1.68, 5.32, -0.15, 0.62)];
    ctx.beaconAt = [0.95, 3.04, 3.6];
    ctx.drumAt = [0, 0.1, 5.55];
    ctx.decal = { x: 1.31, y: 1.05, z: 4.3, w: 1.1 };
    ctx.solid = [[0, 1, -0.35], [2, 3, -0.35], [4, 5, -0.35], [6, 7, -0.35]];
    ctx.cab = { pivot: [0, 0.5, 4.3], test: (c) => c.y > 0.4 && c.z > 3.2 && c.z < 5.5 };
    ctx.antenna = [-1.1, 3.02, 3.5, 1.6];
  }

  const LOOK = {
    ferret: { susp: 'coil', paint: 0x8fae2f, paint2: 0x2b2d2a, rim: 0x2d2f2c, cloth: 0x7a3a2a, fn: ferret, num: '03', ink: '#1c1e1a' },
    marten: {
      fn: marten, num: '11', tire: 2, susp: 'coil', rim: 0x1d1e1d, frame: 0x1c1d1c,
      liv: [
        { paint: 0xd9621c, paint2: 0xd9621c, ink: '#1c1c1a' },
        { paint: 0xc9ccca, paint2: 0xeeeeea, ink: '#1c1c1a' },
      ],
    },
    wolf: { susp: 'coil', paint: 0x3f6f8f, paint2: 0xc9ccc8, rim: 0x8c8f8b, fn: wolf, num: '27', ink: '#eef0ea' },
    ox: { susp: 'leaf', paint: 0xa8322a, paint2: 0xe4dccb, rim: 0xd8b23a, cloth: 0x4a5a3a, fn: ox, num: '42', ink: '#f2ead8', tire: 'ag' },
    bison: { susp: 'leaf', paint: 0x5d683b, paint2: 0x4e5832, rim: 0x5c5f58, fn: bison, num: '58', ink: '#e8e2cc' },
    mammoth: { susp: 'leaf', paint: 0xd9a521, paint2: 0x3a3c38, rim: 0x3a3c38, cloth: 0x5a3a2a, fn: mammoth, num: '86', ink: '#1c1e1a' },
  };

  // ---------------------------------------------------------------- cargo
  const cargoMats = {};
  function cmat(k) {
    if (cargoMats[k]) return cargoMats[k];
    const M = THREE.MeshStandardMaterial;
    const m = {
      bark: () => new M({ color: 0xffffff, map: DR.barkTexture(), roughness: 0.95 }),
      ends: () => new M({ color: 0xffffff, map: ringsTexture(), roughness: 0.9 }),
      plank: () => new M({ color: 0xc8a272, roughness: 0.85 }),
      pallet: () => new M({ color: 0x8a6a46, roughness: 0.9 }),
      crate: () => new M({ color: 0xa47c4e, roughness: 0.88 }),
      crateDark: () => new M({ color: 0x5e452c, roughness: 0.9 }),
      stone: () => new M({ color: 0x77756e, roughness: 0.85, vertexColors: true }),
      drumA: () => new M({ color: 0x2f5d8a, roughness: 0.45, metalness: 0.5 }),
      drumB: () => new M({ color: 0xa33a2a, roughness: 0.45, metalness: 0.5 }),
      strap: () => new M({ color: 0xd8a020, roughness: 0.7 }),
      chain: () => new M({ color: 0x3a3a36, roughness: 0.5, metalness: 0.7 }),
    }[k]();
    cargoMats[k] = m;
    return m;
  }
  function meshes(B, group) {
    for (const k in B.parts) {
      const mesh = new THREE.Mesh(DR.merge(B.parts[k]), cmat(k));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
  function pallet(B, w, l) {
    for (let i = 0; i < 3; i++) B.box('pallet', w, 0.04, 0.1, 0, 0.12, (i - 1) * (l / 2 - 0.05));
    for (let i = 0; i < 5; i++) B.box('pallet', 0.11, 0.03, l, (i - 2) * (w / 2 - 0.06) * 0.5, 0.155, 0);
    for (const x of [-1, 0, 1]) B.box('pallet', 0.1, 0.1, l, x * (w / 2 - 0.05), 0.05, 0);
  }
  function cargoUnit(kind, w, l, seed) {
    const g = new THREE.Group();
    const B = new Builder();
    const r = DR.rng(seed);
    if (kind === 'logs') {
      const lr = 0.18,
        n = Math.max(3, Math.floor(w / (lr * 2.1)));
      const len = l + 0.5;
      for (let row = 0; row < 2; row++) {
        const cnt = n - row;
        for (let i = 0; i < cnt; i++) {
          const rr = lr * (0.85 + r() * 0.3);
          const x = (i - (cnt - 1) / 2) * lr * 2.1;
          const y = rr + row * lr * 1.75;
          const z = (r() - 0.5) * 0.3;
          const geo = new THREE.CylinderGeometry(rr, rr * 1.05, len, 10, 1, true);
          geo.rotateX(Math.PI / 2);
          B.at('bark', geo, x, y, z);
          const cap = new THREE.CircleGeometry(rr, 10);
          B.at('ends', cap, x, y, z + len / 2, 0, 0, 0);
          B.at('ends', cap, x, y, z - len / 2, 0, Math.PI, 0);
        }
      }
      for (const z of [-l * 0.3, l * 0.3]) B.tube('chain', [[-w / 2, 0.05, z], [-w / 2 + 0.1, lr * 3.6, z], [w / 2 - 0.1, lr * 3.6, z], [w / 2, 0.05, z]], 0.02, 16);
      g.userData.h = lr * 3.6;
    } else if (kind === 'stone') {
      const bw = w / 2 - 0.08;
      for (const s of [-1, 1]) {
        const geo = rboxGeo(bw, 0.62 + r() * 0.12, l - 0.2, 0.06).clone();
        const P = geo.attributes.position,
          col = new Float32Array(P.count * 3);
        for (let i = 0; i < P.count; i++) {
          const k = 0.65 + DR.hash2((P.getX(i) * 31) | 0, ((P.getY(i) + P.getZ(i)) * 37) | 0) * 0.45;
          col[i * 3] = col[i * 3 + 1] = k;
          col[i * 3 + 2] = k * 0.97;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        B.at('stone', geo, s * (bw / 2 + 0.04), 0.36, (r() - 0.5) * 0.1);
      }
      for (const z of [-l * 0.25, l * 0.25]) B.tube('strap', [[-w / 2, 0.05, z], [-w / 2 + 0.05, 0.78, z], [w / 2 - 0.05, 0.78, z], [w / 2, 0.05, z]], 0.018, 14);
      g.userData.h = 0.8;
    } else if (kind === 'crates') {
      const pw = Math.min(w - 0.08, 1.2),
        pl = Math.min(l - 0.08, 1.3);
      pallet(B, pw, pl);
      const ch = 0.72;
      B.rbox('crate', pw - 0.06, ch, pl - 0.06, 0, 0.17 + ch / 2, 0, 0.02);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) B.box('crateDark', 0.06, ch + 0.01, 0.06, sx * (pw / 2 - 0.05), 0.17 + ch / 2, sz * (pl / 2 - 0.05));
        B.box('crateDark', 0.015, 0.06, pl - 0.1, sx * (pw / 2 - 0.025), 0.17 + ch * 0.5, 0);
        B.box('crateDark', 0.015, 0.06, pl - 0.1, sx * (pw / 2 - 0.025), 0.17 + ch * 0.9, 0);
      }
      B.box('strap', pw + 0.01, 0.02, 0.05, 0, 0.17 + ch + 0.005, 0);
      g.userData.h = 0.9;
    } else if (kind === 'barrels') {
      const pw = Math.min(w - 0.08, 1.2),
        pl = Math.min(l - 0.08, 1.2);
      pallet(B, pw, pl);
      const rr = Math.min(pw, pl) / 4.3;
      let i = 0;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const x = sx * pw * 0.25,
            z = sz * pl * 0.25,
            key = i++ % 2 ? 'drumA' : 'drumB';
          B.cyl(key, rr, 0.86, x, 0.6, z, 'y', 16);
          for (const y of [0.38, 0.82]) B.at('chain', new THREE.TorusGeometry(rr, 0.012, 4, 16), x, y, z, Math.PI / 2, 0, 0);
          B.cyl('chain', rr * 0.18, 0.02, x + rr * 0.45, 1.04, z, 'y', 8);
        }
      B.box('strap', pw + 0.02, 0.03, 0.04, 0, 0.7, 0);
      g.userData.h = 1.05;
    } else if (kind === 'planks') {
      const pw = Math.min(w - 0.08, 1.2),
        pl = Math.min(l - 0.06, 2.4);
      pallet(B, pw, Math.min(pl, 1.3));
      const nb = 5,
        bw = pw / nb;
      for (let layer = 0; layer < 7; layer++)
        for (let i = 0; i < nb; i++) B.box('plank', bw - 0.015, 0.07, pl + (r() - 0.5) * 0.1, (i - (nb - 1) / 2) * bw, 0.2 + layer * 0.075, (r() - 0.5) * 0.05);
      for (const z of [-pl * 0.3, pl * 0.3]) B.box('strap', pw + 0.02, 0.02, 0.05, 0, 0.73, z);
      g.userData.h = 0.75;
    }
    meshes(B, g);
    return g;
  }
  // where each unit of a cargo kind sits on a bed
  DR.cargoSlots = function (spec, kind) {
    const bed = spec.bed,
      c = DR.CARGO[kind];
    if (!bed || !c) return [];
    const units = Math.floor(spec.cap / c.size);
    const out = [];
    if (kind === 'logs') {
      for (let i = 0; i < units; i++) out.push({ x: 0, y: bed.y + i * 0.66, z: bed.z, w: bed.w, l: bed.len });
      return out;
    }
    if (kind === 'stone') {
      const sl = bed.len / units;
      for (let i = 0; i < units; i++) out.push({ x: 0, y: bed.y, z: bed.z + bed.len / 2 - (i + 0.5) * sl, w: bed.w, l: sl });
      return out;
    }
    const cols = bed.w >= 2.0 ? 2 : 1;
    const rows = Math.max(1, Math.min(Math.ceil(units / cols), Math.floor(bed.len / 0.95)));
    const per = cols * rows,
      sw = bed.w / cols,
      sl = bed.len / rows;
    for (let i = 0; i < units; i++) {
      const layer = Math.floor(i / per),
        j = i % per;
      const col = j % cols,
        row = Math.floor(j / cols);
      out.push({ x: (col - (cols - 1) / 2) * sw, y: bed.y + layer * 0.92, z: bed.z + bed.len / 2 - (row + 0.5) * sl, w: sw, l: sl });
    }
    return out;
  };

  // ---------------------------------------------------------------- model assembly
  DR.buildVehicleModel = function (spec) {
    let look = LOOK[spec.id] || LOOK.marten;
    if (look.liv) look = Object.assign({}, look, look.liv[spec.livery || 0] || look.liv[0]);
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const U = { mud: { value: 0.1 }, lo: { value: -0.7 }, hi: { value: spec.size[1] * 0.85 }, col: { value: DR.col(0x3b2e21) }, wet: { value: 0 } };
    const WU = { mud: { value: 0.1 }, lo: { value: -spec.wheelR }, hi: { value: spec.wheelR }, col: U.col, wet: U.wet };
    const mats = makeMats(look, U);
    const ctx = { body, mats };
    const B = new Builder();
    look.fn(B, ctx, spec);
    // snorkel shows when fitted (stock or as an upgrade)
    if (spec.snorkel && ctx.snorkel) {
      B.tube('trim', ctx.snorkel, 0.06, 18);
      const e = ctx.snorkel[ctx.snorkel.length - 1];
      B.rbox('trim', 0.18, 0.16, 0.24, e[0], e[1] + 0.06, e[2] - 0.02, 0.05);
    }
    // a cab on rubber mounts gets its own group; unibody trucks rock as a whole
    let cabPivot = null,
      cab = null;
    if (ctx.cab) {
      cabPivot = new THREE.Group();
      cabPivot.position.fromArray(ctx.cab.pivot);
      cabPivot.userData.y0 = ctx.cab.pivot[1];
      cab = new THREE.Group();
      cab.position.fromArray(ctx.cab.pivot).multiplyScalar(-1);
      cabPivot.add(cab);
      body.add(cabPivot);
      B.build(body, mats, cab, ctx.cab.test);
      // steering wheel, wipers and anything else already parented to the body inside the cab
      const c = new V3();
      for (const o of body.children.slice()) {
        if (o === cabPivot || o.isMesh) continue;
        if (ctx.cab.test(c.copy(o.position))) cab.add(o);
      }
    } else B.build(body, mats);
    const cabRoot = cab || body;
    // door decals
    if (ctx.decal) {
      const d = ctx.decal;
      const tex = decalTexture(spec.name.split(' ')[0].toUpperCase(), look.num, look.ink);
      const dm = DR.mudify(new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), U, 1);
      for (const s of [1, -1]) {
        const g = new THREE.PlaneGeometry(d.w, d.w * 0.5);
        g.applyMatrix4(M4(s * d.x, d.y, d.z, 0, s * (Math.PI / 2), 0));
        const m = new THREE.Mesh(g, dm);
        m.renderOrder = 2;
        (ctx.cab && ctx.cab.test(new V3(s * d.x, d.y, d.z)) ? cabRoot : body).add(m);
      }
    }
    // number plates
    for (const pl of ctx.plates || []) {
      const pm = DR.mudify(new THREE.MeshStandardMaterial({ map: plateTexture(spec.name.split(' ')[0].toUpperCase() + ' ' + look.num), roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }), U, 1);
      const g = new THREE.PlaneGeometry(pl.w, pl.w * 0.22);
      g.applyMatrix4(M4(pl.x, pl.y, pl.z, 0, pl.ry || 0, 0));
      body.add(new THREE.Mesh(g, pm));
    }
    // tyres: geometry per wheel size, rims mirrored for the left side
    const tireStyle = look.tire || (spec.tyreLevel || 0);
    const tireMat = mats.tire.clone();
    const rimMat = mats.rim.clone();
    DR.mudify(tireMat, WU, 1.8, 0.6);
    DR.mudify(rimMat, WU, 1.5, 1.2);
    const discMat = mats.disc.clone();
    DR.mudify(discMat, WU, 1.2, 1.6);
    // raised sidewall lettering, one texture per truck
    const swMat = DR.mudify(new THREE.MeshStandardMaterial({ map: sidewallTexture(spec), transparent: true, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), WU, 1.8, 0);
    const wheels = [];
    const ax = spec.axles;
    for (let i = 0; i < ax.length * 2; i++) {
      const a = ax[i >> 1];
      const r = a.r || spec.wheelR,
        w = a.w || spec.wheelW;
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      const inner = new THREE.Group();
      const t = new THREE.Mesh(tireGeo(r, w, tireStyle), tireMat);
      const rm = new THREE.Mesh(rimGeo(r, w, look.tire), rimMat);
      t.castShadow = rm.castShadow = true;
      inner.add(t, rm);
      // sidewall lettering on both faces, and a vented brake disc inside the rim
      for (const sd of [1, -1]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.64, r * 0.9, 48, 1), swMat);
        ring.rotation.y = (sd * Math.PI) / 2;
        ring.position.x = sd * (w / 2) * 1.04;
        inner.add(ring);
      }
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.44, r * 0.44, 0.03, 24), discMat);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = -w * 0.08;
      inner.add(disc);
      // left wheels (odd index sits at -x) face their rims outwards
      if (i % 2 === 1) inner.rotation.z = Math.PI;
      pivot.add(inner);
      // hub carries the position and squashes the tyre under load; pivot spins and steers
      const hub = new THREE.Group();
      hub.add(pivot);
      group.add(hub);
      pivot.userData.hub = hub;
      pivot.userData.r = r;
      wheels.push(pivot);
    }
    // spare tyre
    if (ctx.spare) {
      const s = ctx.spare;
      const sg = new THREE.Group();
      sg.add(new THREE.Mesh(tireGeo(s.r, s.w, 0), tireMat), new THREE.Mesh(rimGeo(s.r, s.w), rimMat));
      sg.position.set(s.x, s.y, s.z);
      sg.rotation.set(0, Math.PI / 2, s.rx || 0);
      sg.traverse((o) => (o.castShadow = true));
      body.add(sg);
    }
    // axle housings on solid axles (follow the wheels)
    const axles = [];
    for (const [l, r, dz] of ctx.solid || []) {
      const ag = new THREE.Group();
      const len = Math.abs(spec.track) - (spec.wheelW || 0.3) * 0.6;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06 + spec.wheelR * 0.05, 0.06 + spec.wheelR * 0.05, len, 10), mats.frame);
      tube.rotation.z = Math.PI / 2;
      const pump = new THREE.Mesh(new THREE.SphereGeometry(0.12 + spec.wheelR * 0.12, 12, 10), mats.frame);
      pump.scale.set(1, 0.95, 1.1);
      pump.position.z = 0.02;
      tube.castShadow = pump.castShadow = true;
      ag.add(tube, pump);
      group.add(ag);
      axles.push({ g: ag, l, r, dz: dz || 0 });
    }
    // live links: shock absorbers and suspension arms reaching to each hub
    const links = [];
    const linkGeo = unitCyl(1, 8);
    const addLink = (L, rad, mat) => {
      const m = new THREE.Mesh(linkGeo, mat);
      m.scale.set(rad, 1, rad);
      m.castShadow = true;
      group.add(m);
      links.push({ m, a: new V3(L.a[0], L.a[1], L.a[2]), wi: L.wi, off: new V3(L.off[0], L.off[1], L.off[2]), rad });
    };
    for (const L of ctx.arms || []) addLink(L, 0.03, mats.frame);
    // shock absorbers: a fat damper body on the axle end, a chrome shaft sliding into it,
    // and on coil-sprung trucks a spring wound round it that squeezes with the travel
    const susp = look.susp || 'coil';
    const shocks = [];
    const bodyGeo = unitCyl(1, 12),
      shaftGeo = unitCyl(1, 8);
    const addShock = (L, rad) => {
      const body = new THREE.Mesh(bodyGeo, mats.frame);
      const shaft = new THREE.Mesh(shaftGeo, mats.chrome);
      const boot = new THREE.Mesh(bodyGeo, mats.rubber);
      body.castShadow = shaft.castShadow = true;
      group.add(body, shaft, boot);
      const sh = { body, shaft, boot, a: new V3(L.a[0], L.a[1], L.a[2]), wi: L.wi, off: new V3(L.off[0], L.off[1], L.off[2]), rad, spring: null };
      if (susp === 'coil') {
        // build the coil at its static length so the wire keeps its thickness as it compresses
        const axl = ax[L.wi >> 1];
        const wx = (L.wi % 2 ? -1 : 1) * ((axl.track || spec.track) / 2),
          wy = (axl.y !== undefined ? axl.y : spec.mountY || 0) - spec.restLen * 0.55;
        const H0 = Math.max(0.12, Math.hypot(L.a[0] - (wx + L.off[0]), L.a[1] - (wy + L.off[1]), L.a[2] - (axl.z + L.off[2])) - 0.08);
        const Rs = rad * 2.6,
          turns = 7,
          pts = [];
        for (let i = 0; i <= turns * 16; i++) {
          const t = i / (turns * 16),
            a = t * turns * TAU;
          pts.push(new V3(Math.cos(a) * Rs, t * H0, Math.sin(a) * Rs));
        }
        sh.H0 = H0;
        const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 16, Math.max(0.008, rad * 0.32), 5, false);
        const spring = new THREE.Mesh(geo, mats.paint2);
        spring.castShadow = true;
        group.add(spring);
        sh.spring = spring;
      }
      shocks.push(sh);
    };
    for (const L of ctx.shocks || []) addShock(L, 0.032);
    if (!ctx.shocks) {
      // default: a shock from the frame down to each hub
      for (let i = 0; i < wheels.length; i++) {
        const a = ax[i >> 1];
        const sd = i % 2 ? -1 : 1;
        const x = sd * (spec.track / 2 - (a.w || spec.wheelW) * 0.95);
        addShock({ wi: i, a: [x, (spec.mountY || 0) + spec.restLen * 0.9 + 0.15, a.z + 0.18], off: [-sd * (a.w || spec.wheelW) * 0.85, 0.05, 0.12] }, 0.036);
      }
    }
    // leaf springs on the heavy trucks: two arms from the frame hangers to the axle that flex as it moves
    const leaves = [];
    if (susp === 'leaf') {
      const leafGeo = new THREE.BoxGeometry(1, 1, 1);
      leafGeo.translate(0, 0.5, 0);
      for (const [l, r] of ctx.solid || []) {
        for (const wi of [l, r]) {
          const a = ax[wi >> 1];
          const sd = wi % 2 ? -1 : 1;
          const x = sd * (spec.track / 2 - (a.w || spec.wheelW) * 0.95 - 0.06);
          const half = Math.min(0.62, spec.wheelR * 0.95);
          const y = (spec.mountY || 0) - spec.restLen * 0.25;
          for (const dz of [half, -half]) {
            const pack = new THREE.Group();
            for (let k = 0; k < 3; k++) {
              const leaf = new THREE.Mesh(leafGeo, mats.frame);
              leaf.scale.set(0.085, 1 - k * 0.22, 0.016);
              leaf.position.z = -k * 0.018;
              leaf.castShadow = true;
              pack.add(leaf);
            }
            group.add(pack);
            leaves.push({ g: pack, a: new V3(x, y, a.z + dz), wi, x });
          }
        }
      }
    }
    // driveshafts from the gearbox to every live axle, with yokes so you can see them spin
    const shafts = [];
    if ((ctx.solid || []).length) {
      const gz = ax.reduce((t, a) => t + a.z, 0) / ax.length;
      const G = new V3(0, (spec.mountY || 0) - 0.06, gz + 0.3);
      const sGeo = unitCyl(1, 8);
      for (const a of axles) {
        const g = new THREE.Group();
        const inner = new THREE.Group();
        const tube = new THREE.Mesh(sGeo, mats.frame);
        tube.scale.set(0.04, 1, 0.04);
        inner.add(tube);
        for (const t of [0.04, 0.96]) {
          const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.05), mats.chrome);
          yoke.position.y = t;
          inner.add(yoke);
        }
        g.add(inner);
        group.add(g);
        shafts.push({ g, inner, ax: a, G });
      }
    }
    // winch drum and beacon
    let drum = null;
    if (ctx.drumAt) {
      drum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.36, 12), mats.chrome);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(ctx.drumAt[0], ctx.drumAt[1], ctx.drumAt[2]);
      const cable = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.03, 6, 12), mats.trim);
      cable.rotation.y = Math.PI / 2;
      drum.add(cable);
      body.add(drum);
    }
    const bcnParent = ctx.beaconAt && ctx.cab && ctx.cab.test(new V3().fromArray(ctx.beaconAt)) ? cabRoot : body;
    const bcn = ctx.beaconAt ? beacon(bcnParent, mats, ctx.beaconAt[0], ctx.beaconAt[1], ctx.beaconAt[2]) : null;
    // whip antenna: two segments that bend and swing
    let antenna = null;
    if (ctx.antenna) {
      const [ax0, ay0, az0, len] = ctx.antenna;
      const base = new THREE.Group();
      base.position.set(ax0, ay0, az0);
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.06, 8), mats.trim);
      base.add(mount);
      const seg = new THREE.CylinderGeometry(0.006, 0.009, len / 2, 5);
      seg.translate(0, len / 4, 0);
      const a1 = new THREE.Group(),
        a2 = new THREE.Group();
      a1.add(new THREE.Mesh(seg, mats.trim));
      a2.position.y = len / 2;
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, len / 2, 5), mats.trim);
      tip.position.y = len / 4;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), mats.amber);
      ball.position.y = len / 2;
      a2.add(tip, ball);
      a1.add(a2);
      base.add(a1);
      (ctx.cab && ctx.cab.test(new V3(ax0, ay0, az0)) ? cabRoot : body).add(base);
      antenna = { a1, a2, x: 0, z: 0, vx: 0, vz: 0 };
    }
    const cargoG = new THREE.Group();
    body.add(cargoG);
    group.traverse((o) => {
      if (o.isMesh && o.material !== mats.glass) o.castShadow = true;
    });
    const model = {
      group,
      body,
      wheels,
      axles,
      links,
      mats,
      U,
      WU,
      steer: ctx.steer || null,
      wipers: ctx.wipers || [],
      drum,
      beacon: bcn,
      cargoG,
      cargo: { kind: null, n: 0, units: [] },
      wipeT: 0,
      cabPivot,
      antenna,
      shocks,
      spec,
      leaves,
      shafts,
      spinShaft: 0,
      // secondary motion state: body/cab roll, pitch and heave on their mounts
      sway: { r: 0, vr: 0, p: 0, vp: 0, h: 0, vh: 0, k: ctx.cab ? 1 : 0.45, f: ctx.cab ? 2.1 : 3.2 },
      wet: 0,
    };
    model.setCargo = (kind, n, animate) => setCargo(model, spec, kind, n, animate);
    model.update = (v, dt, t, o) => updateModel(model, v, dt, t, o);
    return model;
  };

  function setCargo(model, spec, kind, n, animate) {
    const c = model.cargo;
    if (c.kind !== kind) {
      for (const u of c.units) model.cargoG.remove(u.obj);
      c.units = [];
      c.kind = kind;
    }
    const slots = kind ? DR.cargoSlots(spec, kind) : [];
    while (c.units.length > n) model.cargoG.remove(c.units.pop().obj);
    while (c.units.length < Math.min(n, slots.length)) {
      const i = c.units.length,
        s = slots[i];
      const obj = cargoUnit(kind, s.w, s.l, 17 + i * 31);
      obj.position.set(s.x, s.y, s.z);
      model.cargoG.add(obj);
      c.units.push({ obj, x: s.x, y: s.y, t: animate ? 0 : 1, h: 0, vh: 0, r: 0, vr: 0, f: 4 + ((i * 1.37) % 1) * 2.5 });
    }
    c.n = c.units.length;
  }

  const _a = new V3(),
    _b = new V3();
  function updateModel(m, v, dt, t, o) {
    o = o || {};
    // wheels: position from the suspension, spin and steer
    for (let i = 0; i < v.wheels.length; i++) {
      const w = v.wheels[i],
        p = m.wheels[i];
      const hub = p.userData.hub;
      // sidewalls bulge under load: squash the tyre a few percent and keep it on the ground
      const sq = w.grounded ? DR.clamp((w.N / (v.N0 || 1) - 1) * 0.03, -0.008, 0.05) : 0;
      hub.scale.set(1, 1 - sq, 1);
      hub.position.set(w.x, w.y - w.s - sq * p.userData.r, w.z);
      if (dt) w.spin = ((w.spin || 0) + w.omega * dt) % TAU;
      p.rotation.set(w.spin || 0, w.steerA || 0, 0);
    }
    // solid axles bridge their two wheels
    for (const a of m.axles) {
      const L = v.wheels[a.l],
        R = v.wheels[a.r];
      const yl = L.y - L.s,
        yr = R.y - R.s;
      a.g.position.set((L.x + R.x) / 2, (yl + yr) / 2, L.z + a.dz * 0);
      a.g.rotation.z = Math.atan2(yl - yr, L.x - R.x);
    }
    // shocks and arms stretch to the hubs
    for (const l of m.links) {
      const w = v.wheels[l.wi];
      _b.set(w.x + l.off.x, w.y - w.s + l.off.y, w.z + l.off.z);
      _a.subVectors(_b, l.a);
      const len = _a.length() || 1e-3;
      l.m.position.copy(l.a);
      l.m.scale.set(l.rad, len, l.rad);
      l.m.quaternion.setFromUnitVectors(_up, _a.divideScalar(len));
    }
    // shocks telescope: the damper body stays on the hub, the shaft slides out of it
    for (const sh of m.shocks) {
      const w = v.wheels[sh.wi];
      _b.set(w.x + sh.off.x, w.y - w.s + sh.off.y, w.z + sh.off.z);
      _a.subVectors(sh.a, _b);
      const len = _a.length() || 1e-3;
      _a.divideScalar(len);
      const bodyLen = Math.min(len * 0.95, 0.24 + m.spec.restLen * 0.5);
      sh.body.position.copy(_b);
      sh.body.quaternion.setFromUnitVectors(_up, _a);
      sh.body.scale.set(sh.rad * 1.25, bodyLen, sh.rad * 1.25);
      sh.boot.position.copy(sh.a);
      sh.boot.quaternion.setFromUnitVectors(_up, _a.clone().negate());
      sh.boot.scale.set(sh.rad * 1.05, Math.max(0.02, len - bodyLen) * 0.35, sh.rad * 1.05);
      sh.shaft.position.copy(_b);
      sh.shaft.quaternion.copy(sh.body.quaternion);
      sh.shaft.scale.set(sh.rad * 0.42, len, sh.rad * 0.42);
      if (sh.spring) {
        sh.spring.position.copy(_b).addScaledVector(_a, 0.05);
        sh.spring.quaternion.copy(sh.body.quaternion);
        sh.spring.scale.set(1, Math.max(0.05, len - 0.08) / sh.H0, 1);
      }
    }
    // leaf springs bend between the frame hangers and the axle
    for (const lf of m.leaves) {
      const w = v.wheels[lf.wi];
      _b.set(lf.x, w.y - w.s + w.r * 0.28, w.z);
      _a.subVectors(_b, lf.a);
      const len = _a.length() || 1e-3;
      lf.g.position.copy(lf.a);
      lf.g.quaternion.setFromUnitVectors(_up, _a.divideScalar(len));
      lf.g.scale.set(1, len, 1);
    }
    // driveshafts follow the axles and turn with the wheels
    if (m.shafts.length && dt) {
      let om = 0;
      for (const w of v.wheels) om += w.omega;
      m.spinShaft = (m.spinShaft + (om / v.wheels.length) * 4.1 * dt) % TAU;
    }
    for (const sf of m.shafts) {
      _b.copy(sf.ax.g.position);
      _b.y += 0.02;
      _a.subVectors(_b, sf.G);
      const len = _a.length() || 1e-3;
      sf.g.position.copy(sf.G);
      sf.g.quaternion.setFromUnitVectors(_up, _a.divideScalar(len));
      sf.g.scale.set(1, len, 1);
      sf.inner.rotation.y = m.spinShaft;
    }
    if (m.steer) m.steer.rotation.z = (v.steerVal || 0) * 2.4;
    // engine shake on the body
    const run = v.rpm > 0.01;
    const amp = run ? 0.0025 + v.rpm * 0.003 + v.thr * 0.004 : 0;
    const shakeY = Math.sin(t * 71) * amp,
      shakeR = Math.sin(t * 47 + 1.3) * amp * 0.7;
    // secondary motion, driven by what the chassis feels (accelerations in its own frame)
    const A = v.accL || _a.set(0, 0, 0);
    const S = m.sway;
    if (dt > 0) {
      const n = Math.min(12, Math.ceil(dt / (1 / 240)));
      const h = dt / n;
      const om = TAU * S.f,
        z = 0.32;
      const tr = DR.clamp(A.x * 0.012, -0.08, 0.08) * S.k,
        tp = DR.clamp(-A.z * 0.009, -0.06, 0.06) * S.k,
        th = DR.clamp(-A.y * 0.0035, -0.06, 0.06) * S.k;
      for (let i = 0; i < n; i++) {
        S.vr += (-om * om * (S.r - tr) - 2 * z * om * S.vr) * h;
        S.r += S.vr * h;
        S.vp += (-om * om * (S.p - tp) - 2 * z * om * S.vp) * h;
        S.p += S.vp * h;
        S.vh += (-om * om * 1.6 * (S.h - th) - 2 * z * om * S.vh) * h;
        S.h += S.vh * h;
      }
      S.r = DR.clamp(S.r, -0.09, 0.09);
      S.p = DR.clamp(S.p, -0.07, 0.07);
      S.h = DR.clamp(S.h, -0.07, 0.07);
      // whip antenna: a light, barely damped spring that also feels the cab's motion
      const an = m.antenna;
      if (an) {
        const wo = TAU * 1.4;
        const fx = -A.x * 0.03 + S.vr * 0.25,
          fz = A.z * 0.03 - S.vp * 0.25;
        for (let i = 0; i < n; i++) {
          an.vx += (-wo * wo * an.x - 2 * 0.07 * wo * an.vx + fx * wo * wo * 0.12) * h;
          an.x += an.vx * h;
          an.vz += (-wo * wo * an.z - 2 * 0.07 * wo * an.vz + fz * wo * wo * 0.12) * h;
          an.z += an.vz * h;
        }
        an.x = DR.clamp(an.x, -0.5, 0.5);
        an.z = DR.clamp(an.z, -0.5, 0.5);
      }
      // cargo: each load shifts against its straps and hops on big bumps
      for (const u of m.cargo.units) {
        const uo = TAU * u.f;
        for (let i = 0; i < n; i++) {
          u.vh += (-uo * uo * (u.h - DR.clamp(-A.y * 0.0025, -0.03, 0.05)) - 2 * 0.18 * uo * u.vh) * h;
          u.h += u.vh * h;
          u.vr += (-uo * uo * (u.r - DR.clamp(A.x * 0.006, -0.05, 0.05)) - 2 * 0.2 * uo * u.vr) * h;
          u.r += u.vr * h;
        }
        u.h = Math.max(-0.005, Math.min(0.08, u.h));
      }
    }
    if (m.cabPivot) {
      m.cabPivot.rotation.set(S.p, 0, S.r + shakeR);
      m.cabPivot.position.y = m.cabPivot.userData.y0 + S.h + shakeY;
      m.body.position.y = shakeY * 0.5;
      m.body.rotation.set(S.p * 0.15, 0, S.r * 0.15);
    } else {
      m.body.position.y = shakeY + S.h;
      m.body.rotation.set(S.p, 0, S.r + shakeR);
    }
    if (m.antenna) {
      m.antenna.a1.rotation.set(m.antenna.z, 0, m.antenna.x);
      m.antenna.a2.rotation.set(m.antenna.z * 1.6, 0, m.antenna.x * 1.6);
    }
    // wipers sweep in the rain
    const rain = DR.weather ? DR.weather.rain : 0;
    if (rain > 0.12 || m.wipeT % Math.PI > 0.05) m.wipeT += dt * 3.4;
    const wa = 1.35 - 1.2 * (0.5 - 0.5 * Math.cos(m.wipeT));
    for (const w of m.wipers) w.rotation.z = wa;
    if (m.beacon) {
      m.beacon.rotation.y += dt * (v.lights ? 9 : 0);
      m.mats.amber.emissiveIntensity = v.lights ? 1.2 + Math.max(0, Math.sin(t * 9)) * 2.2 : 0.2;
    }
    if (m.drum && o.reeling) m.drum.rotation.x -= dt * 6;
    m.U.mud.value = v.mud;
    // fresh mud is wet and shiny and dries over a minute or two
    let inMud = 0;
    for (const w of v.wheels) if (w.grounded && (w.mat === 2 || w.mat === 3) && Math.abs(w.vLong) + Math.abs(w.slip) > 0.5) inMud = 1;
    m.wet = inMud ? Math.min(1, m.wet + dt * 0.8) : Math.max(0, m.wet - dt / 80);
    m.U.wet.value = Math.max(m.wet, DR.weather ? DR.weather.rain * 0.7 : 0);
    let clog = 0;
    for (const w of v.wheels) clog += w.clog || 0;
    m.WU.mud.value = Math.max(v.mud * 0.85, clog / v.wheels.length);
    m.mats.lens.emissiveIntensity = v.lights ? 3 : 0.12;
    m.mats.tail.emissiveIntensity = o.brake ? 2.2 : v.lights ? 0.9 : 0.2;
    // cargo sync + drop-in animation
    const ck = v.cargo ? v.cargo.kind : null,
      cn = v.cargo ? v.cargo.n : 0;
    if (ck !== m.cargo.kind || cn !== m.cargo.n) m.setCargo(ck, cn, !!dt);
    for (const u of m.cargo.units) {
      if (u.t >= 1) {
        u.obj.position.y = u.y + u.h;
        u.obj.rotation.z = u.r;
        continue;
      }
      u.t = Math.min(1, u.t + dt * 1.8);
      const k = u.t;
      // bounce ease
      const b = k < 0.6 ? 1 - (k / 0.6) * (k / 0.6) : 0.12 * Math.sin(((k - 0.6) / 0.4) * Math.PI);
      u.obj.position.y = u.y + Math.max(0, b) * 2.2 * (k < 0.6 ? 1 : 0.3);
    }
  }
})();
