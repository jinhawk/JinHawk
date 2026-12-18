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
      if (U.mudMap) {
        sh.uniforms.uMudMap = U.mudMap;
        sh.uniforms.uMudBox = U.mudBox;
        sh.defines = Object.assign(sh.defines || {}, { MUD_MAP: 1 });
      }
      if (U.wh) {
        sh.uniforms.uWh = U.wh;
        sh.uniforms.uWhN = U.whN;
        sh.uniforms.uWhR = U.whR;
        sh.defines = Object.assign(sh.defines || {}, { MUD_WHEELS: 1 });
      }
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBP;\nvarying vec3 vBN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position; vBN = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBP;\nvarying vec3 vBN;\nuniform float uMud, uMudLo, uMudHi, uMudK, uMudWet, uWearK;\nuniform vec3 uMudCol;\nuniform sampler2D uWear;\n#ifdef MUD_MAP\nuniform sampler2D uMudMap;\nuniform vec4 uMudBox;\n#endif\n#ifdef MUD_WHEELS\nuniform vec3 uWh[8];\nuniform int uWhN;\nuniform float uWhR;\n#endif\n' + NOISE_GLSL +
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
#ifdef MUD_WHEELS
// splash zones: the tyres throw mud into their arches and onto the panels just behind them
float wd = 1e3;
for (int i = 0; i < 8; i++) {
  if (i >= uWhN) break;
  vec3 dw = vBP - uWh[i];
  dw.z = dw.z < 0.0 ? dw.z * 0.55 : dw.z * 1.3;
  dw.x *= 0.7;
  wd = min(wd, length(dw));
}
float arch = 1.0 - smoothstep(uWhR * 0.9, uWhR * 2.3, wd);
float splat = smoothstep(0.25, 0.7, arch * uMud * uMudK * 1.9 + (mN - 0.5) * 0.7 + (drNoise(vBP * 23.0) - 0.5) * 0.45);
mudK = max(mudK, splat * 0.95);
#endif
// flung mud sticks to the sides and the undersides more than to the tops
mudK *= mix(1.0, 0.4, smoothstep(0.55, 0.95, vBN.y));
float mudWet = uMudWet;
#ifdef MUD_MAP
{
  // where this truck's own tyres have thrown mud: side view, left half then right half
  vec2 muv = vec2((vBP.z - uMudBox.x) / uMudBox.y, clamp((vBP.y - uMudBox.z) / uMudBox.w, 0.0, 1.0) * 0.5 + (vBP.x >= 0.0 ? 0.5 : 0.0));
  vec3 mm = texture2D(uMudMap, muv).rgb;
  float mk = smoothstep(0.12, 0.55, mm.r + (mN - 0.5) * 0.3 + (drNoise(vBP * 31.0) - 0.5) * 0.25) * mix(1.0, 0.5, smoothstep(0.6, 0.95, vBN.y));
  mudK = max(mudK, mk);
  mudWet = max(mudWet, mm.g * mk);
}
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, uMudCol*(0.7+0.6*mN)*(1.0 - 0.35*mudWet), mudK);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (wT.r - 0.5) * 0.12 * uWearK + wScr * 0.25 + wGrime * 0.2, 0.03, 1.0);
roughnessFactor = mix(roughnessFactor, mix(0.92 - 0.3*mN*mN, 0.3 + 0.25*mN, mudWet), mudK);`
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
    mat.customProgramCacheKey = () => 'mud' + (strength || 1) + '_' + wear + (U.wh ? 'w' : '') + (U.mudMap ? 'm' : '');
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
    // pick(center) -> 0 (group), 1 or true (group2) or 2 (group3)
    build(group, mats, group2, pick, group3) {
      const out = {};
      const c = new V3();
      for (const k in this.parts) {
        const lists = [[], [], []];
        for (const part of this.parts[k]) {
          let side = 0;
          if (pick) {
            if (!part.geo.boundingBox) part.geo.computeBoundingBox();
            part.geo.boundingBox.getCenter(c).applyMatrix4(part.m);
            const r = pick(c);
            side = r === true ? 1 : r === 2 && group3 ? 2 : r ? 1 : 0;
          }
          lists[side].push(part);
        }
        lists.forEach((list, side) => {
          if (!list.length) return;
          const mesh = new THREE.Mesh(DR.merge(list), mats[k]);
          mesh.castShadow = k !== 'glass' && k !== 'lens';
          mesh.receiveShadow = k !== 'glass';
          if (k === 'glass') mesh.renderOrder = 3;
          (side === 2 ? group3 : side ? group2 : group).add(mesh);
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
      accent: std({ color: 0xb8401e, roughness: 0.5, metalness: 0.35 }, 1.2, 1.2),
      canRed: std({ color: 0x8c1c12, roughness: 0.55, metalness: 0.3 }, 1.2, 1.4),
      board: std({ color: 0xe0a81a, roughness: 0.6 }, 1.3, 0.8),
    };
  }

  // ---------------------------------------------------------------- wheels
  function tireGeo(r, w, style, beadK) {
    const key = 't' + [r, w, style, beadK || 0].join(',');
    if (geoCache.has(key)) return geoCache.get(key);
    const hw = w / 2;
    const ag = style === 'ag';
    // balloon: a fat, round, low-pressure tyre with shallow straight paddles
    const ball = style === 'ball';
    const lugD = r * (ball ? 0.04 : ag ? 0.13 : style === 2 ? 0.1 : style === 1 ? 0.085 : 0.06);
    const rr = r - lugD * 0.7;
    const bead = r * (beadK || (ball ? 0.46 : ag ? 0.58 : 0.6));
    const P = (a, b) => new THREE.Vector2(a, b);
    const prof = [
      P(bead, -hw * 0.8), P(bead + (rr - bead) * 0.25, -hw * 0.98), P(bead + (rr - bead) * 0.7, -hw * 1.02), P(rr - r * 0.03, -hw * 0.96),
      P(rr, -hw * 0.78), P(rr + r * 0.005, 0), P(rr, hw * 0.78), P(rr - r * 0.03, hw * 0.96),
      P(bead + (rr - bead) * 0.7, hw * 1.02), P(bead + (rr - bead) * 0.25, hw * 0.98), P(bead, hw * 0.8),
    ];
    const carcass = new THREE.LatheGeometry(prof, 30);
    carcass.rotateZ(Math.PI / 2);
    const parts = [{ geo: carcass, m: new THREE.Matrix4() }];
    const n = ball ? 26 : ag ? 18 : Math.max(16, Math.round(r * 46));
    const lugL = ((TAU * r) / n) * (ball ? 0.3 : ag ? 0.4 : 0.5);
    const lug = new THREE.BoxGeometry(w * (ball ? 0.4 : ag ? 0.56 : 0.44), lugD, lugL);
    const shoulder = new THREE.BoxGeometry(w * 0.12, lugD * 0.9, lugL * 0.9);
    const ang = ball ? 0 : ag ? 0.62 : 0.38;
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
    const br = r * (style === 'ag' ? 0.56 : style === 'ball' ? 0.5 : 0.58);
    const parts = [];
    const barrel = new THREE.CylinderGeometry(br, br, w * 0.82, 22, 1, true);
    barrel.rotateZ(Math.PI / 2);
    parts.push({ geo: barrel, m: new THREE.Matrix4() });
    // dished face on the outside (+x); five-spoke alloys have spokes instead of a plain dish
    if (style !== 'spoke') {
      const face = new THREE.CylinderGeometry(br * 0.98, br * 0.9, 0.04, 22, 1);
      face.rotateZ(Math.PI / 2);
      parts.push({ geo: face, m: M4(w * 0.22, 0, 0) });
    } else {
      const spoke = new THREE.BoxGeometry(0.05, br * 0.86, r * 0.16);
      spoke.translate(0, br * 0.48, 0);
      for (let i = 0; i < 5; i++) parts.push({ geo: spoke, m: M4(w * 0.26, 0, 0, (i / 5) * TAU, 0, 0) });
      const lip = new THREE.CylinderGeometry(br * 0.99, br * 0.99, 0.05, 24, 1, true);
      lip.rotateZ(Math.PI / 2);
      parts.push({ geo: lip, m: M4(w * 0.3, 0, 0) });
    }
    if (style === 'steel') {
      // pressed steel: a ring of round holes and a raised centre
      const hole = new THREE.CylinderGeometry(r * 0.07, r * 0.07, 0.05, 10);
      hole.rotateZ(Math.PI / 2);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.2;
        parts.push({ geo: hole, m: M4(w * 0.235, Math.cos(a) * br * 0.66, Math.sin(a) * br * 0.66, 0, 0, 0, 0.5, 1, 1) });
      }
      const boss = new THREE.CylinderGeometry(r * 0.3, r * 0.34, 0.05, 16);
      boss.rotateZ(Math.PI / 2);
      parts.push({ geo: boss, m: M4(w * 0.26, 0, 0) });
    }
    if (style === 'beadlock') {
      // the clamping ring bolted round the outer lip
      const ringB = new THREE.TorusGeometry(br * 0.97, r * 0.05, 6, 28);
      ringB.rotateY(Math.PI / 2);
      parts.push({ geo: ringB, m: M4(w * 0.4, 0, 0) });
      const bb = new THREE.CylinderGeometry(r * 0.022, r * 0.022, 0.04, 6);
      bb.rotateZ(Math.PI / 2);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU;
        parts.push({ geo: bb, m: M4(w * 0.43, Math.cos(a) * br * 0.97, Math.sin(a) * br * 0.97) });
      }
    }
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
  // the driver goes into a builder of their own while a model is assembled, so the first-person
  // camera can hide them
  let DRV = null;
  // while a model is built, drivers are noted here and seated as people (js/people.js) afterwards
  let DRV_SPOTS = null;
  function driver(B, x, y, z, s) {
    if (DRV_SPOTS && DR.makePerson) {
      DRV_SPOTS.push({ x, y, z, s: s || 1 });
      return;
    }
    // seated driver: torso, head, cap, arms to the wheel
    s = s || 1;
    B = DRV || B;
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
  // Each builder fills B (body parts), may add animated extras through ctx. Coordinates: x left,
  // y up, z forward, with the ground roughly at (wheel centre - radius).

  // Otter: open tube-frame swamp buggy on four balloon tyres, boat-shaped hull, rear engine
  function otter(B, ctx, sp) {
    // boat hull between the wheels
    B.panel('paint', [[1.62, -0.1], [1.92, 0.28], [1.86, 0.46], [1.2, 0.5], [-1.45, 0.5], [-1.78, 0.44], [-1.8, -0.1]], -0.1, null, 1.0, 0.06);
    B.rbox('paint2', 0.96, 0.05, 1.5, 0, 0.5, -0.65, 0.02);
    B.rbox('frame', 0.9, 0.06, 3.3, 0, -0.12, 0, 0.02);
    B.sym((s) => {
      // full-width mudguards over the balloon tyres, braced to the hull
      for (const z of [1.15, -1.15]) {
        B.flare('trim', z, -0.05, 0.63, s * 0.85, 0.68, 0.045);
        B.strut('frame', [s * 0.5, 0.42, z + 0.42], [s * 0.72, 0.5, z + 0.36], 0.022);
        B.strut('frame', [s * 0.5, 0.42, z - 0.42], [s * 0.72, 0.5, z - 0.36], 0.022);
      }
      // roll cage: front and main hoops, roof rails, braces to bow and stern
      B.tube('frame', [[s * 0.48, 0.5, 0.78], [s * 0.54, 1.05, 0.62], [s * 0.5, 1.38, 0.5], [0, 1.4, 0.5]], 0.03, 10);
      B.tube('frame', [[s * 0.48, 0.5, -0.68], [s * 0.56, 1.1, -0.72], [s * 0.52, 1.45, -0.74], [0, 1.47, -0.74]], 0.032, 10);
      B.strut('frame', [s * 0.52, 1.4, 0.5], [s * 0.52, 1.45, -0.74], 0.028);
      B.strut('frame', [s * 0.52, 1.45, -0.74], [s * 0.4, 0.52, -1.52], 0.026);
      B.strut('frame', [s * 0.52, 1.38, 0.5], [s * 0.3, 0.52, 1.6], 0.024);
      B.strut('frame', [s * 0.48, 0.52, 0.78], [s * 0.48, 0.52, -0.68], 0.026);
      // lamps in the bow and on the stern
      B.cyl('trim', 0.085, 0.08, s * 0.3, 0.38, 1.86, 'z', 14);
      B.cyl('lens', 0.07, 0.03, s * 0.3, 0.38, 1.9, 'z', 14);
      B.rbox('tail', 0.12, 0.08, 0.03, s * 0.34, 0.34, -1.81, 0.01);
      seat(B, s * 0.28, 0.42, 0.1, 0.85);
    });
    driver(B, 0.28, 0.46, 0.15, 0.85);
    // dash, light bar, grab bar
    B.rbox('trim', 0.92, 0.12, 0.22, 0, 0.62, 0.74, 0.04, -0.4);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.28, 0.84, 0.58, -0.9, 0.15);
    B.rbox('trim', 0.86, 0.09, 0.1, 0, 1.47, 0.52, 0.03);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) B.cyl('lens', 0.04, 0.03, x, 1.47, 0.58, 'z', 10);
    // rear engine, tall air intake, exhaust and a jerry can
    B.rbox('frame', 0.8, 0.46, 0.62, 0, 0.73, -1.25, 0.06);
    B.rbox('chrome', 0.56, 0.06, 0.44, 0, 0.98, -1.25, 0.02);
    B.cyl('frame', 0.05, 0.42, 0, 1.0, -1.0, 'y', 10);
    B.cyl('trim', 0.09, 0.16, 0, 1.22, -1.0, 'y', 12);
    B.tube('chrome', [[-0.3, 0.72, -1.4], [-0.42, 0.78, -1.55], [-0.42, 0.95, -1.62]], 0.035, 10);
    B.rbox('green', 0.16, 0.36, 0.26, 0.36, 0.68, -1.62, 0.02);
    // nose bumper tube and winch
    B.tube('frame', [[-0.45, 0.1, 1.72], [0, 0.14, 1.86], [0.45, 0.1, 1.72]], 0.032, 12);
    B.rbox('trim', 0.46, 0.15, 0.16, 0, 0.06, 1.78, 0.03);
    // independent arms and coil-overs to each hub
    ctx.arms = [];
    ctx.shocks = [];
    for (let i = 0; i < 4; i++) {
      const sd = i % 2 ? -1 : 1,
        z = i < 2 ? 1.15 : -1.15;
      ctx.arms.push({ wi: i, a: [sd * 0.45, 0.25, z + 0.22], off: [-sd * 0.22, 0.05, 0] }, { wi: i, a: [sd * 0.45, -0.04, z - 0.22], off: [-sd * 0.22, -0.06, 0] });
      ctx.shocks.push({ wi: i, a: [sd * 0.42, 0.78, z + (z > 0 ? -0.1 : 0.1)], off: [-sd * 0.2, 0.1, 0] });
    }
    ctx.drumAt = [0, 0.06, 1.8];
    ctx.decal = { x: 0.505, y: 0.24, z: -0.3, w: 0.62 };
    ctx.plates = [{ x: 0, y: 0.18, z: -1.81, w: 0.36, ry: Math.PI }];
    ctx.antenna = [-0.52, 1.46, -0.74, 1.2];
  }

  // Hare: short soft-top utility 4x4 with flat fenders, a slatted grille and a canvas tilt
  function hare(B, ctx, sp) {
    // tub behind the firewall, with the rear arches cut out
    B.panel('paint', [[0.78, -0.15], [0.78, 0.6], [-1.92, 0.6], [-1.95, 0.52], [-1.95, -0.15]], -0.15, [{ z: -1.15, r: 0.5, lift: 0.1 }], 1.32, 0.03);
    // engine bay and bonnet, grille panel
    B.rbox('paint', 1.12, 0.46, 1.22, 0, 0.26, 1.38, 0.04);
    B.rbox('paint', 1.06, 0.04, 1.1, 0, 0.505, 1.36, 0.02);
    B.rbox('paint', 1.2, 0.54, 0.06, 0, 0.23, 1.98, 0.02);
    B.rbox('trim', 0.62, 0.36, 0.04, 0, 0.24, 2.01, 0.02);
    for (let i = 0; i < 4; i++) B.box('chrome', 0.58, 0.03, 0.02, 0, 0.12 + i * 0.08, 2.035);
    B.sym((s) => {
      // flat fenders: top plate and a sloped nose plate
      B.rbox('paint', 0.3, 0.035, 1.3, s * 0.74, 0.47, 1.36, 0.01);
      B.rbox('paint', 0.3, 0.04, 0.36, s * 0.74, 0.32, 2.1, 0.01, 0.95);
      B.rbox('paint', 0.3, 0.035, 0.8, s * 0.72, 0.56, -1.15, 0.01);
      // round lamps set in the grille panel, small side lights
      B.cyl('chrome', 0.095, 0.03, s * 0.42, 0.32, 2.015, 'z', 18);
      B.cyl('lens', 0.08, 0.03, s * 0.42, 0.32, 2.025, 'z', 18);
      B.cyl('amber', 0.03, 0.03, s * 0.74, 0.43, 2.06, 'z', 10);
      // windscreen frame (near upright), mirror on the hinge
      B.bar('paint', [s * 0.63, 0.6, 0.74], [s * 0.63, 1.18, 0.68], 0.06, 0.06);
      B.strut('trim', [s * 0.66, 0.95, 0.72], [s * 0.82, 1.0, 0.74], 0.015);
      B.rbox('trim', 0.04, 0.16, 0.12, s * 0.84, 1.0, 0.74, 0.02);
      // canvas sides with clear windows
      B.rbox('canvas', 0.025, 0.74, 2.52, s * 0.665, 0.98, -0.6, 0.01);
      B.rbox('glass', 0.012, 0.36, 0.55, s * 0.68, 1.05, -0.25, 0.04);
      B.rbox('glass', 0.012, 0.36, 0.55, s * 0.68, 1.05, -1.2, 0.04);
      // rear lamps, bumperettes, grab handles
      B.cyl('tail', 0.045, 0.02, s * 0.56, 0.32, -1.965, 'z', 12);
      B.rbox('frame', 0.22, 0.12, 0.12, s * 0.56, -0.05, -2.0, 0.02);
      B.rbox('frame', 0.12, 0.08, 1.4, s * 0.68, -0.2, 0.05, 0.02);
    });
    B.rbox('paint', 1.32, 0.06, 0.06, 0, 1.18, 0.68, 0.01);
    B.bar('glass', [0, 0.62, 0.735], [0, 1.15, 0.685], 1.18, 0.012);
    // canvas tilt: roof, the slope down to the windscreen, the rear with its window
    B.rbox('canvas', 1.36, 0.05, 2.54, 0, 1.36, -0.6, 0.03);
    B.rbox('canvas', 1.32, 0.2, 0.04, 0, 1.27, 0.67, 0.01);
    B.rbox('canvas', 1.32, 0.74, 0.025, 0, 0.98, -1.86, 0.01);
    B.rbox('glass', 0.7, 0.32, 0.012, 0, 1.08, -1.875, 0.04);
    for (const z of [0.5, -0.6, -1.7]) B.rbox('canvas', 1.38, 0.03, 0.05, 0, 1.39, z, 0.01);
    // bumper and winch, tailgate spare and jerry can
    B.rbox('frame', 1.62, 0.16, 0.18, 0, -0.02, 2.1, 0.03);
    B.rbox('trim', 0.44, 0.15, 0.16, 0, -0.01, 2.18, 0.03);
    B.rbox('green', 0.16, 0.42, 0.3, -0.52, 0.33, -2.08, 0.03);
    B.rbox('frame', 0.2, 0.05, 0.34, -0.52, 0.1, -2.08, 0.01);
    // interior
    seat(B, 0.36, 0.28, -0.15);
    seat(B, -0.36, 0.28, -0.15);
    B.rbox('seat', 1.2, 0.42, 0.42, 0, 0.36, -1.15, 0.05);
    driver(B, 0.36, 0.32, -0.1);
    B.rbox('trim', 1.2, 0.18, 0.26, 0, 0.58, 0.6, 0.04);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.36, 0.8, 0.46, -1.0, 0.17);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0.32, 0.62, 0.745, -0.1, 0.36), wiper(ctx.body, ctx.mats, -0.28, 0.62, 0.745, -0.1, 0.36)];
    B.sym((s) => B.rbox('frame', 0.1, 0.14, 3.6, s * 0.38, -0.2, 0, 0.02));
    B.tube('chrome', [[-0.25, -0.24, 0.8], [-0.45, -0.26, -0.6], [-0.6, -0.25, -1.95]], 0.03, 12);
    ctx.spare = { r: sp.wheelR * 0.96, w: sp.wheelW, x: 0.3, y: 0.32, z: -2.12, rx: Math.PI / 2 };
    ctx.snorkel = [[-0.74, 0.47, 1.3], [-0.77, 0.56, 0.95], [-0.72, 1.05, 0.75], [-0.7, 1.4, 0.7]];
    ctx.drumAt = [0, -0.01, 2.2];
    ctx.decal = { x: 0.662, y: 0.3, z: -0.7, w: 0.6 };
    ctx.plates = [{ x: 0, y: -0.02, z: 2.195, w: 0.4, ry: 0 }, { x: -0.1, y: 0.05, z: -1.96, w: 0.38, ry: Math.PI }];
    ctx.antenna = [-0.6, 0.6, -1.78, 1.4];
    ctx.solid = [[0, 1, 0], [2, 3, 0]];
  }

  // Badger: 4x4 cargo truck — short bonnet, rounded wings, a cab and a dropside bed with tilt hoops
  function badger(B, ctx, sp) {
    B.sym((s) => B.rbox('frame', 0.14, 0.24, 6.1, s * 0.45, -0.12, -0.1, 0.02));
    // bonnet and grille
    B.panel('paint', [[3.15, 0.0], [3.2, 0.95], [3.12, 1.24], [1.5, 1.32], [1.5, 0.0]], 0.0, null, 1.24, 0.06);
    B.rbox('trim', 0.96, 0.84, 0.05, 0, 0.56, 3.2, 0.03);
    for (let i = -4; i <= 4; i++) B.box('chrome', 0.035, 0.72, 0.02, i * 0.1, 0.56, 3.225);
    B.sym((s) => {
      // rounded wings over the front wheels, headlamps on the wing fronts
      B.ext('paint', sideShape([[3.05, -0.21], [3.0, 0.5], [2.72, 0.78], [1.62, 0.8], [1.5, 0.5], [1.5, -0.21]], -0.21, [{ z: 2.0, r: 0.67, lift: 0 }]), 0.46, s * 0.88, 0.03, 12);
      B.flare('trim', 2.0, -0.21, 0.67, s * 1.11, 0.06, 0.05);
      B.cyl('trim', 0.13, 0.1, s * 0.86, 0.62, 3.0, 'z', 16);
      B.cyl('lens', 0.11, 0.03, s * 0.86, 0.62, 3.055, 'z', 16);
      B.rbox('amber', 0.1, 0.06, 0.03, s * 1.0, 0.66, 2.86, 0.01);
      // cab greenhouse, door seams, mirrors on arms, steps
      B.bar('paint', [s * 1.05, 1.45, 1.42], [s * 1.05, 2.25, 1.28], 0.08, 0.09);
      B.bar('paint', [s * 1.05, 1.45, 0.05], [s * 1.05, 2.28, 0.06], 0.08, 0.12);
      B.ext('glass', sideShape([[1.36, 1.5], [1.25, 2.2], [0.14, 2.2], [0.14, 1.5]], 1.5), 0.012, s * 1.05, 0, 2);
      B.box('trim', 0.012, 1.3, 0.012, s * 1.105, 0.8, 0.08);
      B.rbox('chrome', 0.03, 0.04, 0.18, s * 1.11, 1.25, 0.35, 0.01);
      B.strut('frame', [s * 1.08, 1.7, 1.35], [s * 1.36, 1.8, 1.38], 0.02);
      B.rbox('trim', 0.06, 0.36, 0.18, s * 1.38, 1.72, 1.38, 0.03);
      for (let i = 0; i < 2; i++) B.rbox('frame', 0.26, 0.035, 0.4, s * 1.05, -0.12 + i * 0.32, 0.75, 0.01);
      // bed sides, rear mud flaps, tail lamps
      B.rbox('paint2', 0.05, 0.55, 2.95, s * 1.04, 0.88, -1.65, 0.01);
      for (const z of [-0.6, -1.65, -2.7]) B.rbox('paint2', 0.07, 0.55, 0.06, s * 1.065, 0.88, z, 0.01);
      B.rbox('trim', 0.5, 0.5, 0.02, s * 0.95, -0.2, -2.38, 0.01);
      B.rbox('tail', 0.16, 0.12, 0.04, s * 0.95, 0.4, -3.15, 0.02);
      // tilt hoops
      for (const z of [-0.45, -1.65, -2.85]) B.tube('frame', [[s * 1.03, 1.12, z], [s * 0.98, 2.22, z], [0, 2.32, z]], 0.025, 8);
    });
    // cab lower body, roof, windscreen and rear window
    B.panel('paint', [[1.5, 0.05], [1.5, 1.38], [1.42, 1.45], [0.02, 1.45], [0.0, 0.05]], 0.05, null, 2.2, 0.06);
    B.rbox('paint', 2.22, 0.1, 1.44, 0, 2.3, 0.72, 0.05);
    B.bar('glass', [0, 1.5, 1.42], [0, 2.22, 1.29], 2.0, 0.015);
    B.rbox('glass', 1.6, 0.5, 0.012, 0, 1.88, 0.02, 0.01);
    B.rbox('trim', 2.1, 0.06, 0.3, 0, 2.27, 1.45, 0.02, 0.15);
    // bed floor, headboard, tailgate; rolled canvas at the front
    B.rbox('wood', 2.06, 0.08, 2.95, 0, 0.56, -1.65, 0.015);
    B.sym((s) => B.rbox('frame', 0.14, 0.5, 2.95, s * 0.45, 0.27, -1.65, 0.02));
    B.rbox('paint2', 2.14, 0.8, 0.06, 0, 0.98, -0.18, 0.02);
    B.rbox('paint2', 2.14, 0.55, 0.05, 0, 0.88, -3.13, 0.01);
    B.cyl('canvas', 0.12, 2.0, 0, 2.24, -0.4, 'x', 12);
    // bumper, winch, tow hooks
    B.rbox('frame', 2.2, 0.26, 0.26, 0, -0.12, 3.28, 0.04);
    B.rbox('trim', 0.6, 0.2, 0.22, 0, -0.08, 3.36, 0.03);
    B.sym((s) => B.at('tail', new THREE.TorusGeometry(0.06, 0.02, 6, 12), s * 0.7, -0.14, 3.42, 0, Math.PI / 2, 0));
    // stack behind the cab, fuel tank, battery box, spare under the bed
    B.cyl('frame', 0.07, 2.2, 0.9, 1.28, -0.11, 'y', 10);
    B.cyl('chrome', 0.09, 0.6, 0.9, 1.0, -0.11, 'y', 12);
    B.cyl('frame', 0.22, 0.85, -0.78, -0.12, 0.72, 'z', 16);
    B.rbox('frame', 0.4, 0.36, 0.5, 0.78, -0.1, 0.7, 0.03);
    // interior
    seat(B, 0.45, 0.95, 0.55);
    seat(B, -0.45, 0.95, 0.55);
    driver(B, 0.45, 1.0, 0.6);
    B.rbox('trim', 2.0, 0.2, 0.32, 0, 1.5, 1.22, 0.05);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.45, 1.5, 1.06, -0.95, 0.2);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0.28, 1.5, 1.42, -0.18, 0.45), wiper(ctx.body, ctx.mats, -0.52, 1.5, 1.42, -0.18, 0.45)];
    ctx.spare = { r: sp.wheelR * 0.95, w: sp.wheelW, x: 0, y: 0.12, z: -2.6, rx: 0 };
    ctx.snorkel = [[-1.02, 1.0, 1.46], [-1.12, 1.45, 1.44], [-1.12, 2.2, 1.32], [-1.1, 2.48, 1.26]];
    ctx.drumAt = [0, -0.08, 3.38];
    ctx.decal = { x: 1.105, y: 0.82, z: 0.75, w: 0.82 };
    ctx.plates = [{ x: 0, y: -0.12, z: 3.415, w: 0.48, ry: 0 }, { x: 0, y: 0.75, z: -3.16, w: 0.46, ry: Math.PI }];
    ctx.antenna = [-1.0, 2.35, 0.12, 1.4];
    ctx.beaconAt = [0.7, 2.36, 0.35];
    ctx.cab = { pivot: [0, 0.05, 0.75], test: (c) => c.y > 0.05 && c.z > -0.06 && c.z < 1.52 };
    ctx.flex = { z: -0.12, y: 0.2 };
    ctx.solid = [[0, 1, 0], [2, 3, 0]];
  }

  // Beaver: forestry tractor — equal giant tyres, a glass cab on the frame, dozer blade, rear deck
  function beaver(B, ctx, sp) {
    // centre frame and engine hood
    B.rbox('frame', 1.2, 0.7, 5.1, 0, 0.05, 0, 0.06);
    B.panel('paint', [[2.55, 0.4], [2.62, 1.18], [2.48, 1.5], [0.72, 1.56], [0.66, 0.4]], 0.4, null, 1.06, 0.06);
    B.rbox('trim', 0.8, 0.6, 0.05, 0, 0.92, 2.61, 0.03);
    for (let i = 0; i < 6; i++) B.box('frame', 0.76, 0.035, 0.03, 0, 0.7 + i * 0.09, 2.64);
    // dozer blade on push arms with rams
    B.rbox('paint2', 2.5, 0.85, 0.1, 0, 0.12, 3.02, 0.03, -0.12);
    B.rbox('frame', 2.5, 0.08, 0.14, 0, -0.32, 3.08, 0.02);
    B.sym((s) => {
      B.strut('frame', [s * 0.5, -0.05, 2.3], [s * 0.85, 0.02, 2.96], 0.06);
      B.strut('chrome', [s * 0.4, 0.55, 2.4], [s * 0.7, 0.4, 2.95], 0.035);
      // flat fenders over all four wheels
      for (const z of [1.55, -1.55]) {
        B.rbox('paint', 0.64, 0.05, 1.75, s * 1.0, 0.72, z, 0.015);
        B.rbox('paint', 0.64, 0.05, 0.4, s * 1.0, 0.6, z + 0.98, 0.015, 0.7);
        B.rbox('paint', 0.64, 0.05, 0.4, s * 1.0, 0.6, z - 0.98, 0.015, -0.7);
        B.strut('frame', [s * 0.6, 0.35, z], [s * 0.9, 0.7, z], 0.03);
      }
      // hood lamps, cab posts, side glass
      B.rbox('trim', 0.16, 0.14, 0.1, s * 0.44, 1.3, 2.58, 0.02);
      B.cyl('lens', 0.05, 0.02, s * 0.44, 1.3, 2.635, 'z', 12);
      B.strut('frame', [s * 0.8, 1.0, 0.55], [s * 0.78, 3.0, 0.55], 0.045);
      B.strut('frame', [s * 0.8, 1.0, -0.92], [s * 0.78, 3.0, -0.92], 0.045);
      B.rbox('glass', 0.012, 1.45, 1.38, s * 0.8, 2.2, -0.18, 0.02);
      B.rbox('paint', 0.03, 0.5, 1.5, s * 0.8, 1.22, -0.18, 0.01);
      // steps up the side
      for (let i = 0; i < 3; i++) B.rbox('frame', 0.22, 0.03, 0.4, s * 0.95, 0.15 + i * 0.3, 0.0, 0.01);
      // work lamps on the roof corners, rear deck rails
      B.rbox('trim', 0.14, 0.12, 0.14, s * 0.7, 3.12, 0.55, 0.02);
      B.rbox('trim', 0.14, 0.12, 0.14, s * 0.7, 3.12, -0.92, 0.02);
      B.strut('frame', [s * 0.92, 1.0, -1.4], [s * 0.92, 1.45, -1.4], 0.025);
      B.strut('frame', [s * 0.92, 1.0, -2.65], [s * 0.92, 1.45, -2.65], 0.025);
      B.strut('frame', [s * 0.92, 1.45, -1.4], [s * 0.92, 1.45, -2.65], 0.025);
      B.rbox('tail', 0.14, 0.1, 0.04, s * 0.8, 0.85, -2.72, 0.02);
    });
    // cab: platform, lower panels, roof, front and rear glass
    B.rbox('frame', 1.72, 0.1, 1.7, 0, 0.95, -0.18, 0.02);
    B.rbox('paint', 1.56, 0.5, 0.03, 0, 1.22, 0.56, 0.01);
    B.rbox('paint', 1.56, 0.5, 0.03, 0, 1.22, -0.92, 0.01);
    B.rbox('glass', 1.5, 1.45, 0.012, 0, 2.2, 0.56, 0.02);
    B.rbox('glass', 1.5, 1.45, 0.012, 0, 2.2, -0.92, 0.02);
    B.rbox('paint2', 1.78, 0.12, 1.78, 0, 3.04, -0.18, 0.05);
    for (const x of [-0.55, -0.2, 0.2, 0.55]) B.cyl('lens', 0.045, 0.03, x, 3.06, 0.72, 'z', 10);
    // exhaust stack and air pre-cleaner on the hood
    B.cyl('frame', 0.075, 1.6, -0.42, 2.32, 1.1, 'y', 10);
    B.cyl('frame', 0.065, 1.1, 0.42, 2.1, 1.25, 'y', 10);
    B.cyl('glass', 0.12, 0.22, 0.42, 2.72, 1.25, 'y', 12);
    // rear deck with the winch drum and fairlead
    B.rbox('frame', 1.9, 0.1, 1.3, 0, 0.95, -2.05, 0.02);
    B.cyl('frame', 0.22, 1.0, 0, 0.6, -2.62, 'x', 16);
    B.rbox('chrome', 0.3, 0.2, 0.1, 0, 0.6, -2.78, 0.03);
    // interior
    seat(B, 0, 1.08, -0.3, 1.05);
    driver(B, 0, 1.12, -0.22, 1.05);
    B.rbox('trim', 0.5, 0.4, 0.22, 0, 1.3, 0.35, 0.05);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0, 1.68, 0.18, -0.6, 0.2);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0, 1.5, 0.58, 0, 0.6)];
    ctx.drumAt = [0, 0.0, 2.78];
    ctx.beaconAt = [0.55, 3.1, -0.6];
    ctx.antenna = [-0.65, 3.1, -0.85, 1.3];
    ctx.decal = { x: 0.535, y: 1.0, z: 1.6, w: 0.75 };
    ctx.plates = [{ x: 0, y: 0.35, z: -2.73, w: 0.42, ry: Math.PI }];
    ctx.cab = { pivot: [0, 1.0, -0.18], test: (c) => c.y > 0.98 && c.z > -1.0 && c.z < 0.62 && Math.abs(c.x) < 0.95 };
    ctx.solid = [[0, 1, 0], [2, 3, 0]];
  }

  // Moose: long-nosed 6x6 timber truck — square bonnet, separate wings with lamp pods,
  // mesh grille behind a guard, split windscreen, log bunks with stakes
  function moose(B, ctx, sp) {
    B.sym((s) => B.rbox('frame', 0.2, 0.3, 8.1, s * 0.5, -0.08, -0.05, 0.02));
    B.panel('paint', [[4.12, 0.2], [4.15, 1.18], [4.05, 1.3], [2.35, 1.36], [2.3, 0.2]], 0.2, null, 1.5, 0.07);
    B.rbox('paint', 1.3, 0.035, 1.6, 0, 1.36, 3.2, 0.02);
    B.rbox('trim', 1.3, 0.9, 0.06, 0, 0.72, 4.17, 0.03);
    for (let i = -5; i <= 5; i++) B.box('frame', 0.025, 0.82, 0.02, i * 0.11, 0.72, 4.2);
    for (let j = 0; j < 4; j++) B.box('frame', 1.24, 0.025, 0.02, 0, 0.42 + j * 0.2, 4.205);
    B.tube('frame', [[-0.7, 0.2, 4.32], [-0.72, 1.25, 4.3], [0.72, 1.25, 4.3], [0.7, 0.2, 4.32]], 0.045, 16);
    B.strut('frame', [-0.7, 0.75, 4.32], [0.7, 0.75, 4.32], 0.035);
    B.sym((s) => {
      // wings with rounded noses and lamp pods
      B.ext('paint', sideShape([[4.0, -0.27], [3.95, 0.45], [3.75, 0.72], [2.42, 0.75], [2.3, 0.45], [2.3, -0.27]], -0.27, [{ z: 2.9, r: 0.74, lift: 0 }]), 0.5, s * 1.0, 0.04, 12);
      B.flare('trim', 2.9, -0.27, 0.74, s * 1.22, 0.08, 0.06);
      B.rbox('trim', 0.3, 0.26, 0.24, s * 0.98, 0.87, 3.8, 0.04);
      B.cyl('chrome', 0.1, 0.03, s * 0.98, 0.87, 3.925, 'z', 16);
      B.cyl('lens', 0.085, 0.03, s * 0.98, 0.87, 3.935, 'z', 16);
      B.rbox('amber', 0.1, 0.07, 0.04, s * 1.24, 0.6, 3.5, 0.01);
      // cab greenhouse, split screen, doors, steps, mirrors on long arms
      B.bar('paint', [s * 1.12, 1.45, 2.24], [s * 1.12, 2.3, 2.12], 0.08, 0.1);
      B.bar('paint', [s * 1.12, 1.47, 0.6], [s * 1.12, 2.32, 0.62], 0.08, 0.14);
      B.ext('glass', sideShape([[2.18, 1.5], [2.08, 2.26], [0.7, 2.26], [0.7, 1.5]], 1.5), 0.012, s * 1.125, 0, 2);
      B.bar('glass', [s * 0.52, 1.5, 2.24], [s * 0.52, 2.26, 2.12], 0.95, 0.015);
      B.box('trim', 0.012, 1.25, 0.012, s * 1.155, 0.85, 0.65);
      B.rbox('chrome', 0.03, 0.04, 0.2, s * 1.16, 1.3, 0.95, 0.01);
      B.strut('frame', [s * 1.15, 1.85, 2.2], [s * 1.5, 1.95, 2.25], 0.02);
      B.rbox('trim', 0.06, 0.44, 0.2, s * 1.52, 1.86, 2.25, 0.03);
      for (let i = 0; i < 2; i++) B.rbox('frame', 0.3, 0.035, 0.45, s * 1.12, -0.05 + i * 0.32, 1.45, 0.012);
      // log bunks with stakes, the tandem mudguard and flaps, tail lamps
      for (const z of [-0.6, -1.65, -2.7, -3.75]) B.rbox('frame', 0.1, 1.3, 0.1, s * 1.15, 1.2, z, 0.02);
      B.rbox('trim', 0.6, 0.06, 2.6, s * 1.02, 0.47, -1.72, 0.02);
      B.rbox('trim', 0.55, 0.55, 0.03, s * 1.0, -0.12, -3.2, 0.01);
      B.rbox('tail', 0.2, 0.14, 0.05, s * 1.0, 0.3, -4.18, 0.02);
      B.at('tail', new THREE.TorusGeometry(0.07, 0.022, 6, 12), s * 0.72, -0.08, 4.44, 0, Math.PI / 2, 0);
    });
    B.box('paint', 0.06, 0.78, 0.04, 0, 1.88, 2.18);
    // cab lower body, roof with a sun visor, rear window
    B.panel('paint', [[2.32, 0.2], [2.32, 1.4], [2.25, 1.46], [0.58, 1.48], [0.55, 0.2]], 0.2, null, 2.3, 0.06);
    B.rbox('paint2', 2.32, 0.12, 1.76, 0, 2.36, 1.38, 0.06);
    B.rbox('trim', 2.2, 0.04, 0.32, 0, 2.33, 2.34, 0.02, 0.2);
    B.rbox('glass', 1.5, 0.5, 0.012, 0, 1.95, 0.56, 0.01);
    // bumper, winch, tanks
    B.rbox('frame', 2.4, 0.32, 0.3, 0, -0.08, 4.3, 0.05);
    B.rbox('trim', 0.66, 0.24, 0.24, 0, -0.04, 4.38, 0.03);
    B.cyl('chrome', 0.28, 1.0, 1.02, -0.1, 1.3, 'z', 18);
    B.rbox('frame', 0.42, 0.4, 0.6, -1.0, -0.08, 1.3, 0.03);
    B.cyl('frame', 0.13, 0.7, 0.72, -0.12, -0.4, 'z', 12);
    // stack behind the cab, headboard rack, bunks and floor
    B.cyl('frame', 0.08, 2.3, 1.08, 1.4, 0.35, 'y', 10);
    B.cyl('chrome', 0.1, 0.7, 1.08, 1.15, 0.35, 'y', 12);
    B.rbox('frame', 2.36, 0.1, 0.1, 0, 2.25, 0.02, 0.02);
    for (let i = -3; i <= 3; i++) B.rbox('frame', 0.07, 1.62, 0.06, i * 0.37, 1.44, 0.02, 0.01);
    for (const z of [-0.6, -1.65, -2.7, -3.75]) B.rbox('frame', 2.42, 0.16, 0.22, 0, 0.5, z, 0.02);
    B.rbox('wood', 2.2, 0.06, 4.3, 0, 0.5, -2.2, 0.015);
    B.sym((s) => B.rbox('frame', 0.18, 0.4, 4.4, s * 0.5, 0.25, -2.2, 0.02));
    B.rbox('frame', 2.4, 0.2, 0.12, 0, 0.35, -4.18, 0.02);
    // interior
    seat(B, 0.5, 1.02, 1.5);
    seat(B, -0.5, 1.02, 1.5);
    driver(B, 0.5, 1.06, 1.55);
    B.rbox('trim', 2.1, 0.22, 0.34, 0, 1.56, 1.98, 0.05);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.5, 1.55, 1.82, -0.95, 0.22);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0.52, 1.52, 2.24, -0.15, 0.5), wiper(ctx.body, ctx.mats, -0.52, 1.52, 2.24, -0.15, 0.5)];
    ctx.spare = { r: sp.wheelR * 0.95, w: sp.wheelW, x: -0.45, y: 1.2, z: 0.32, rx: Math.PI / 2 };
    ctx.snorkel = [[-1.22, 0.9, 2.2], [-1.26, 1.4, 2.22], [-1.26, 2.35, 2.1], [-1.22, 2.62, 1.95]];
    ctx.drumAt = [0, -0.05, 4.38];
    ctx.beaconAt = [0.75, 2.42, 1.0];
    ctx.antenna = [-1.0, 2.42, 0.75, 1.5];
    ctx.decal = { x: 1.155, y: 0.85, z: 1.4, w: 1.0 };
    ctx.plates = [{ x: 0, y: -0.08, z: 4.455, w: 0.5, ry: 0 }, { x: 0, y: 0.35, z: -4.245, w: 0.48, ry: Math.PI }];
    ctx.cab = { pivot: [0, 0.2, 1.42], test: (c) => c.y > 0.2 && c.z > 0.5 && c.z < 2.36 };
    ctx.flex = { z: 0.42, y: 0.3 };
    ctx.solid = [[0, 1, -0.3], [2, 3, -0.3], [4, 5, -0.3]];
  }

  // Bear: long-bonnet 8x8 — massive square bonnet and grille behind a bull bar, wings over both
  // steering axles, a tall cab, twin stacks, and a full-length staked flatbed
  function bear(B, ctx, sp) {
    B.sym((s) => B.rbox('frame', 0.22, 0.34, 11.0, s * 0.55, -0.1, 0.1, 0.02));
    B.panel('paint', [[5.72, 0.45], [5.75, 1.55], [5.62, 1.7], [3.45, 1.75], [3.4, 0.45]], 0.45, null, 1.86, 0.08);
    B.rbox('paint', 1.6, 0.04, 2.0, 0, 1.75, 4.5, 0.02);
    B.rbox('trim', 1.66, 1.0, 0.06, 0, 1.02, 5.77, 0.03);
    for (let i = 0; i < 6; i++) B.box('chrome', 1.56, 0.05, 0.03, 0, 0.62 + i * 0.16, 5.8);
    B.tube('frame', [[-0.95, 0.2, 5.95], [-0.95, 1.3, 5.93], [0.95, 1.3, 5.93], [0.95, 0.2, 5.95]], 0.06, 16);
    B.strut('frame', [-0.95, 0.75, 5.95], [0.95, 0.75, 5.95], 0.05);
    B.sym((s) => {
      // wings over both steering axles, lamps
      B.ext('paint', sideShape([[5.3, -0.33], [5.2, 0.6], [4.9, 0.92], [3.6, 0.95], [3.45, 0.6], [3.45, -0.33]], -0.33, [{ z: 4.3, r: 0.86, lift: 0 }]), 0.52, s * 1.1, 0.04, 12);
      B.ext('paint', sideShape([[3.4, -0.33], [3.4, 0.86], [2.1, 0.86], [2.1, -0.33]], -0.33, [{ z: 2.8, r: 0.86, lift: 0 }]), 0.48, s * 1.1, 0.03, 12);
      B.flare('trim', 4.3, -0.33, 0.86, s * 1.35, 0.06, 0.07);
      B.flare('trim', 2.8, -0.33, 0.86, s * 1.33, 0.06, 0.07);
      B.rbox('trim', 0.36, 0.26, 0.26, s * 1.12, 1.05, 5.15, 0.04);
      B.cyl('chrome', 0.11, 0.03, s * 1.12, 1.05, 5.29, 'z', 16);
      B.cyl('lens', 0.095, 0.03, s * 1.12, 1.05, 5.3, 'z', 16);
      B.rbox('amber', 0.12, 0.08, 0.04, s * 1.12, 0.78, 5.28, 0.01);
      // cab greenhouse, doors, steps, mirrors
      B.bar('paint', [s * 1.24, 1.82, 3.35], [s * 1.24, 2.75, 3.2], 0.1, 0.12);
      B.bar('paint', [s * 1.24, 1.84, 1.55], [s * 1.24, 2.77, 1.56], 0.1, 0.16);
      B.ext('glass', sideShape([[3.28, 1.88], [3.15, 2.68], [1.66, 2.68], [1.66, 1.88]], 1.88), 0.012, s * 1.245, 0, 2);
      B.box('trim', 0.012, 0.95, 0.012, s * 1.265, 1.35, 1.6);
      B.rbox('chrome', 0.03, 0.04, 0.22, s * 1.27, 1.6, 1.9, 0.01);
      B.strut('frame', [s * 1.26, 2.3, 3.3], [s * 1.62, 2.4, 3.36], 0.022);
      B.rbox('trim', 0.07, 0.5, 0.22, s * 1.65, 2.3, 3.36, 0.03);
      for (let i = 0; i < 3; i++) B.rbox('frame', 0.32, 0.035, 0.46, s * 1.22, -0.1 + i * 0.32, 1.85, 0.012);
      // twin stacks
      B.cyl('frame', 0.09, 2.7, s * 1.15, 2.15, 1.4, 'y', 10);
      B.cyl('chrome', 0.115, 0.9, s * 1.15, 1.9, 1.4, 'y', 12);
      // tanks between the axle groups, bed stakes, mudguards, flaps, tail lamps
      B.cyl('chrome', 0.36, 1.5, s * 1.02, 0.12, 0.35, 'z', 18);
      for (let i = 0; i < 6; i++) B.rbox('frame', 0.1, 1.4, 0.1, s * 1.24, 1.5, 0.4 - i * 1.22, 0.02);
      B.rbox('frame', 0.08, 0.1, 6.3, s * 1.24, 2.15, -2.65, 0.02);
      B.rbox('trim', 0.66, 0.06, 3.1, s * 1.1, 0.62, -3.0, 0.02);
      B.rbox('trim', 0.6, 0.6, 0.03, s * 1.1, -0.15, -4.6, 0.01);
      B.rbox('tail', 0.22, 0.16, 0.05, s * 1.1, 0.5, -5.9, 0.02);
      B.at('tail', new THREE.TorusGeometry(0.08, 0.025, 6, 12), s * 0.8, 0.0, 6.02, 0, Math.PI / 2, 0);
    });
    B.box('paint', 0.07, 0.86, 0.05, 0, 2.27, 3.3);
    // cab lower body high over the second axle, roof, windscreen, rear window
    B.panel('paint', [[3.42, 0.95], [3.42, 1.78], [3.35, 1.84], [1.52, 1.86], [1.5, 0.95]], 0.95, null, 2.5, 0.07);
    B.rbox('paint2', 2.52, 0.14, 1.9, 0, 2.82, 2.45, 0.07);
    B.bar('glass', [0, 1.88, 3.36], [0, 2.7, 3.22], 2.3, 0.015);
    B.rbox('glass', 1.7, 0.56, 0.012, 0, 2.35, 1.5, 0.01);
    for (const x of [-0.75, -0.25, 0.25, 0.75]) B.cyl('lens', 0.06, 0.04, x, 2.95, 3.3, 'z', 10);
    B.rbox('trim', 1.9, 0.1, 0.12, 0, 2.95, 3.25, 0.03);
    // bumper and winch
    B.rbox('frame', 2.8, 0.4, 0.38, 0, 0.05, 5.84, 0.07);
    B.rbox('trim', 0.8, 0.3, 0.3, 0, 0.08, 5.95, 0.04);
    // headboard rack, bed floor and rear beam
    B.rbox('frame', 2.55, 0.12, 0.12, 0, 2.6, 0.62, 0.02);
    for (let i = -3; i <= 3; i++) B.rbox('frame', 0.07, 1.8, 0.06, i * 0.4, 1.68, 0.62, 0.01);
    for (let i = 0; i < 8; i++) B.rbox('wood', 0.3, 0.12, 6.4, -1.08 + i * 0.31, 0.78, -2.65, 0.015);
    B.sym((s) => B.rbox('frame', 0.2, 0.62, 6.5, s * 0.55, 0.4, -2.65, 0.02));
    for (let i = 0; i < 6; i++) B.rbox('frame', 2.3, 0.12, 0.14, 0, 0.66, 0.3 - i * 1.22, 0.02);
    B.rbox('frame', 2.6, 0.26, 0.14, 0, 0.6, -5.92, 0.03);
    // interior
    seat(B, 0.55, 1.44, 2.35);
    seat(B, -0.55, 1.44, 2.35);
    driver(B, 0.55, 1.48, 2.42);
    B.rbox('trim', 2.3, 0.24, 0.4, 0, 1.95, 3.05, 0.05);
    ctx.steer = steeringWheel(ctx.body, ctx.mats, 0.55, 1.98, 2.88, -0.9, 0.24);
    ctx.wipers = [wiper(ctx.body, ctx.mats, 0.35, 1.9, 3.36, -0.15, 0.6), wiper(ctx.body, ctx.mats, -0.75, 1.9, 3.36, -0.15, 0.6)];
    ctx.snorkel = [[-1.3, 1.4, 3.3], [-1.37, 1.9, 3.36], [-1.37, 3.0, 3.22], [-1.34, 3.42, 3.0]];
    ctx.drumAt = [0, 0.02, 5.98];
    ctx.beaconAt = [0.85, 2.9, 2.0];
    ctx.antenna = [-1.1, 2.9, 1.65, 1.6];
    ctx.decal = { x: 1.265, y: 1.3, z: 2.45, w: 1.05 };
    ctx.plates = [{ x: 0, y: 0.05, z: 6.035, w: 0.52, ry: 0 }, { x: 0, y: 0.6, z: -5.995, w: 0.5, ry: Math.PI }];
    ctx.cab = { pivot: [0, 0.95, 2.45], test: (c) => c.y > 0.95 && c.z > 1.45 && c.z < 3.45 && Math.abs(c.x) < 1.3 };
    ctx.flex = { z: 1.32, y: 0.6 };
    ctx.solid = [[0, 1, -0.35], [2, 3, -0.35], [4, 5, -0.35], [6, 7, -0.35]];
  }

  // paint, trim colours and door numbers; trucks with liveries pick one in the garage
  const LOOK = {
    otter: { paint: 0xc9a227, paint2: 0x2f3230, rim: 0x2a2c2a, cloth: 0x6b3d2a, fn: otter, num: '07', ink: '#1c1e1a', tire: 'ball', susp: 'coil' },
    hare: {
      fn: hare, num: '14', tire: 1, susp: 'coil', rim: 0x2b2d2a,
      liv: [
        { paint: null, paint2: 0x1d4b5c, ink: '#e8e2cc' },
        { paint: 0x4e5d3c, paint2: 0x4e5d3c, ink: '#e8e2cc' },
        { paint: 0xb59b6a, paint2: 0xb59b6a, ink: '#2a261c' },
      ],
    },
    badger: { paint: 0x3f5d74, paint2: 0x8e8c85, rim: 0x3a3c38, fn: badger, num: '23', ink: '#eef0ea', tire: 1, susp: 'leaf' },
    beaver: { paint: 0xd0702a, paint2: 0x3a3a36, rim: 0xc9a227, fn: beaver, num: '31', ink: '#1c1e1a', tire: 'ag', susp: 'rigid' },
    moose: {
      fn: moose, num: '58', tire: 2, susp: 'leaf', rim: 0x4a4c47,
      liv: [
        { paint: 0x8a3a2a, paint2: 0x7c3529, ink: '#efe6d2' },
        { paint: 0x55603a, paint2: 0x4c5634, ink: '#e8e2cc' },
      ],
    },
    bear: { paint: 0x2f5c3f, paint2: 0xd9d3c2, rim: 0x3a3c38, cloth: 0x5a3a2a, fn: bear, num: '86', ink: '#efe9d6', tire: 2, susp: 'leaf' },
  };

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
  // A truck's own mud: a little canvas seen from the side (top half left, bottom half right).
  // Splats are painted where the tyres throw mud, run down in drips, dry from dark and glossy to
  // pale and dull, and wash off below the waterline.
  function mudMap(spec, U) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, 256, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    const L = spec.size[2] * 1.12,
      y0 = -0.95,
      yh = spec.size[1] + 1.1;
    U.mudMap = { value: tex };
    U.mudBox = { value: new THREE.Vector4(-L / 2, L, y0, yh) };
    const M = { c, x, tex, L, y0, yh, dirty: false, dryT: 0 };
    // vehicle-frame point to canvas pixels
    M.px = (z, y, left) => [((z + L / 2) / L) * 256, 64 * (1 - (y - y0) / yh) + (left ? 0 : 64)];
    M.splat = (z, y, left, size, amt) => {
      const [px, py] = M.px(z, y, left);
      const r = Math.max(1.5, size * 22);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(255,255,0,${Math.min(1, amt)})`);
      g.addColorStop(0.6, `rgba(200,255,0,${Math.min(1, amt) * 0.6})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.globalCompositeOperation = 'lighter';
      x.fillStyle = g;
      x.beginPath();
      x.ellipse(px, py, r * (0.8 + Math.random() * 0.6), r * (0.6 + Math.random() * 0.5), Math.random() * 3, 0, Math.PI * 2);
      x.fill();
      // a heavy splat runs: a drip down the panel
      if (amt > 0.5 && Math.random() < 0.5) {
        x.fillStyle = `rgba(150,220,0,${0.5 * amt})`;
        x.fillRect(px - 0.8, py, 1.6, r * (1 + Math.random() * 2.5));
      }
      x.globalCompositeOperation = 'source-over';
      M.dirty = true;
    };
    // drying: wetness (green) fades, the mud stays
    M.dry = (k) => {
      x.globalCompositeOperation = 'multiply';
      x.fillStyle = `rgb(255,${Math.round(255 * (1 - k))},255)`;
      x.fillRect(0, 0, 256, 128);
      x.globalCompositeOperation = 'source-over';
      M.dirty = true;
    };
    // water washes the panels below the waterline
    M.wash = (y, k) => {
      for (const left of [true, false]) {
        const [, py] = M.px(0, y, left);
        const top = left ? 0 : 64;
        x.fillStyle = `rgba(0,0,0,${k})`;
        x.fillRect(0, py, 256, top + 64 - py);
      }
      M.dirty = true;
    };
    M.clear = () => {
      x.fillStyle = '#000';
      x.fillRect(0, 0, 256, 128);
      M.dirty = true;
    };
    M.flush = () => {
      if (M.dirty) tex.needsUpdate = true;
      M.dirty = false;
    };
    return M;
  }

  // bolt-on equipment from the workshop: skid plates under the front, a light bar on the roof
  function addEquipment(spec, body, mats, U) {
    if (spec.skid) {
      const steel = DR.mudify(new THREE.MeshStandardMaterial({ color: 0x8a8c88, roughness: 0.42, metalness: 0.85 }), U, 1.5, 1.4);
      let minY = 1e9;
      for (const c of spec.chassis) if (c[2] > 0 && Math.abs(c[0]) < 0.5) minY = Math.min(minY, c[1]);
      if (minY > 1e8) minY = -0.15;
      const za = spec.axles[0].z;
      const len = Math.max(0.9, (spec.size[2] / 2 - za) + 0.4);
      const g = new THREE.BoxGeometry(Math.min(1.1, spec.track * 0.62), 0.025, len);
      const m = new THREE.Mesh(g, steel);
      m.position.set(0, minY + 0.035, za + len * 0.28);
      m.castShadow = true;
      body.add(m);
      // a second plate under the middle of the frame
      const m2 = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.0, spec.track * 0.55), 0.022, spec.size[2] * 0.3), steel);
      m2.position.set(0, minY + 0.05, 0);
      m2.castShadow = true;
      body.add(m2);
    }
    if (spec.lightbar) {
      const at = spec.barAt || [0, spec.seat[1] + 0.62, spec.seat[2] + 0.55];
      const w = Math.min(1.3, spec.size[0] * 0.66);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, 0.11), mats.trim);
      housing.position.set(at[0], at[1], at[2]);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.055, 0.02), mats.lens);
      lens.position.set(at[0], at[1], at[2] + 0.06);
      for (const sd of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.04), mats.trim);
        leg.position.set(at[0] + sd * w * 0.42, at[1] - 0.09, at[2] - 0.02);
        body.add(leg);
      }
      housing.castShadow = true;
      body.add(housing, lens);
    }
  }

  // where the tyres sit (vehicle frame, at rest): the body mud collects around them
  function wheelUniforms(spec, U) {
    const wh = [];
    for (const a of spec.axles) {
      const y = (a.y !== undefined ? a.y : spec.mountY || 0) - spec.restLen * 0.6;
      for (const sd of [1, -1]) wh.push(new V3((sd * (a.track || spec.track)) / 2, y, a.z));
    }
    while (wh.length < 8) wh.push(new V3(0, -99, 0));
    U.wh = { value: wh.slice(0, 8) };
    U.whN = { value: Math.min(8, spec.axles.length * 2) };
    U.whR = { value: spec.wheelR };
    return U;
  }

  // Dents: body panels pushed in round a hit. d: { p (truck frame), n (into the truck), k (size) }.
  // A shared geometry is copied the first time its mesh is dented; repairs pull panels back out.
  const _dw = new V3(),
    _dn = new V3(),
    _dp = new V3(),
    _dl = new V3(),
    _di = new THREE.Matrix4();
  function makeDentable(model, root, mats) {
    const set = new Set(mats.filter(Boolean));
    model.dentMeshes = [];
    root.traverse((o) => {
      if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && set.has(o.material)) model.dentMeshes.push(o);
    });
    model.dent = (d) => {
      const g = model.group;
      g.updateMatrixWorld(true);
      _dw.copy(d.p).applyMatrix4(g.matrixWorld);
      _dn.copy(d.n).transformDirection(g.matrixWorld);
      const R = 0.32 + 0.16 * d.k,
        depth = Math.min(0.14, 0.03 + 0.034 * d.k);
      for (const mesh of model.dentMeshes) {
        let geo = mesh.geometry;
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        _di.copy(mesh.matrixWorld).invert();
        _dp.copy(_dw).applyMatrix4(_di);
        if (_dp.distanceTo(geo.boundingSphere.center) > geo.boundingSphere.radius + R) continue;
        _dl.copy(_dn).transformDirection(_di);
        const P0 = geo.attributes.position.array;
        // any vertex in reach at all?
        let near = false;
        for (let i = 0; i < P0.length && !near; i += 3) near = (P0[i] - _dp.x) ** 2 + (P0[i + 1] - _dp.y) ** 2 + (P0[i + 2] - _dp.z) ** 2 < R * R;
        if (!near) continue;
        if (!mesh.userData.dentOwn) {
          mesh.geometry = geo = geo.clone();
          mesh.userData.dentOwn = true;
          mesh.userData.orig = geo.attributes.position.array.slice();
          const N0 = geo.attributes.normal;
          mesh.userData.origN = new Float32Array(N0.count * 3);
          for (let i = 0; i < N0.count; i++) {
            mesh.userData.origN[i * 3] = N0.getX(i);
            mesh.userData.origN[i * 3 + 1] = N0.getY(i);
            mesh.userData.origN[i * 3 + 2] = N0.getZ(i);
          }
        }
        const A = geo.attributes.position.array,
          O = mesh.userData.orig,
          N = geo.attributes.normal;
        for (let i = 0; i < A.length; i += 3) {
          const dx = A[i] - _dp.x,
            dy = A[i + 1] - _dp.y,
            dz = A[i + 2] - _dp.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > R * R) continue;
          const f = 1 - d2 / (R * R);
          // creases: the push varies a little from point to point
          const push = depth * f * f * (0.7 + 0.6 * ((i * 0.2061) % 1));
          A[i] += _dl.x * push;
          A[i + 1] += _dl.y * push;
          A[i + 2] += _dl.z * push;
          // the dented surface slopes down into the hollow: tilt this point's normal toward the
          // middle of the dent (the slope of the push across the surface), leave the rest alone
          const vi = i / 3;
          let nx = N.getX(vi),
            ny = N.getY(vi),
            nz = N.getZ(vi);
          const dn = dx * nx + dy * ny + dz * nz;
          const tx = dx - dn * nx,
            ty = dy - dn * ny,
            tz = dz - dn * nz;
          const sl = (4 * depth * f) / (R * R);
          nx -= tx * sl;
          ny -= ty * sl;
          nz -= tz * sl;
          const nl = Math.hypot(nx, ny, nz) || 1;
          N.setXYZ(vi, nx / nl, ny / nl, nz / nl);
          const ex = A[i] - O[i],
            ey = A[i + 1] - O[i + 1],
            ez = A[i + 2] - O[i + 2];
          const e = Math.hypot(ex, ey, ez);
          if (e > 0.2) {
            const k = 0.2 / e;
            A[i] = O[i] + ex * k;
            A[i + 1] = O[i + 1] + ey * k;
            A[i + 2] = O[i + 2] + ez * k;
          }
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.normal.needsUpdate = true;
      }
    };
    // f: share of the dents taken out (1 = good as new)
    model.undent = (f) => {
      for (const mesh of model.dentMeshes) {
        if (!mesh.userData.dentOwn) continue;
        const A = mesh.geometry.attributes.position.array,
          O = mesh.userData.orig,
          N = mesh.geometry.attributes.normal,
          ON = mesh.userData.origN;
        for (let i = 0; i < A.length; i++) A[i] += (O[i] - A[i]) * f;
        for (let i = 0; i < N.count; i++) {
          const x = N.getX(i) + (ON[i * 3] - N.getX(i)) * f,
            y = N.getY(i) + (ON[i * 3 + 1] - N.getY(i)) * f,
            z = N.getZ(i) + (ON[i * 3 + 2] - N.getZ(i)) * f;
          const l = Math.hypot(x, y, z) || 1;
          N.setXYZ(i, x / l, y / l, z / l);
        }
        mesh.geometry.attributes.position.needsUpdate = true;
        N.needsUpdate = true;
      }
    };
  }

  // a seated person at each noted driver's seat, in the driver group (hidden in the driver's view)
  function seatDrivers(spots, group, id) {
    const out = [];
    for (const d of spots || []) {
      let h = 7;
      for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
      const p = DR.makePerson({ role: id === 'otter' || id === 'hare' ? 'worker' : 'driver', seed: h });
      const sc = d.s * 0.9;
      p.group.scale.setScalar(sc);
      p.group.position.set(d.x, d.y + 0.1 * d.s - 0.95 * sc, d.z - 0.04);
      p.mesh.castShadow = false;
      DR.posePerson(p, 'seated', 0, {});
      group.add(p.group);
      out.push(p);
    }
    return out;
  }

  // ---------------------------------------------------------------- bolt-on parts (Khan Bahadar Autos)
  // Where parts mount on each truck, in the body frame: the face of the front bumper, the cab roof,
  // the back, the sills between the wheels and the top of the windscreen. null: nothing fits there.
  const FITS = {
    otter: { s: 0.75, front: { z: 1.9, y: 0.16, w: 1.0 }, roof: { y: 1.5, z0: -0.74, z1: 0.5, w: 1.04 }, rear: { z: -1.86, y: 0.42, w: 0.92 }, sill: { y: 0.1, z0: -0.5, z1: 0.5, x: 0.52 }, visor: null },
    hare: { s: 1, front: { z: 2.22, y: 0.0, w: 1.64 }, roof: { y: 1.42, z0: -1.75, z1: 0.45, w: 1.3 }, rear: { z: -2.02, y: 0.3, w: 1.5 }, sill: { y: -0.12, z0: -0.6, z1: 0.6, x: 0.7 }, visor: { y: 1.24, z: 0.74, w: 1.3 } },
    hareI: { s: 1, front: { z: 1.96, y: 0.16, w: 1.74 }, roof: { y: 1.5, top: 1.89, z0: -1.7, z1: 0.3, w: 1.5, stock: true }, rear: { z: -2.04, y: 0.55, w: 1.7 }, sill: { y: 0.04, z0: -0.78, z1: 0.62, x: 0.91 }, visor: { y: 1.46, z: 0.47, w: 1.48 } },
    badger: { s: 1.15, front: { z: 3.45, y: -0.1, w: 2.2 }, roof: { y: 2.36, z0: 0.06, z1: 1.38, w: 2.1 }, rear: { z: -3.2, y: 0.56, w: 2.1 }, sill: { y: 0.02, z0: 0.1, z1: 1.28, x: 1.1 }, visor: { y: 2.3, z: 1.52, w: 2.0 } },
    beaver: { s: 1.2, front: null, roof: { y: 3.0, z0: -0.9, z1: 0.54, w: 1.56 }, rear: { z: -2.8, y: 0.72, w: 1.7 }, sill: null, visor: { y: 2.97, z: 0.64, w: 1.5 } },
    moose: { s: 1.25, front: { z: 4.5, y: -0.06, w: 2.42 }, roof: { y: 2.34, z0: 0.64, z1: 2.12, w: 2.2 }, rear: { z: -4.26, y: 0.38, w: 2.4 }, sill: { y: 0.14, z0: 0.64, z1: 2.16, x: 1.16 }, visor: { y: 2.33, z: 2.3, w: 2.2 } },
    bear: { s: 1.4, front: { z: 6.06, y: 0.12, w: 2.82 }, roof: { y: 2.76, z0: 1.62, z1: 3.3, w: 2.4 }, rear: { z: -6.0, y: 0.64, w: 2.6 }, sill: { y: 0.96, z0: 1.62, z1: 3.3, x: 1.27 }, visor: { y: 2.76, z: 3.42, w: 2.4 } },
  };
  DR.partFits = (id) => FITS[id] || FITS.hare;

  // Supplies: one small mesh per kind at every mount, shown when the slot holds that kind.
  function supplyGeos(s) {
    const can = new Builder();
    can.rbox('canRed', 0.17 * s, 0.34 * s, 0.25 * s, 0, 0.17 * s, 0, 0.025 * s);
    can.rbox('canRed', 0.18 * s, 0.02 * s, 0.26 * s, 0, 0.2 * s, 0, 0.01 * s);
    can.strut('canRed', [0, 0.34 * s, -0.08 * s], [0, 0.38 * s, -0.04 * s], 0.012 * s);
    can.strut('canRed', [0, 0.38 * s, -0.04 * s], [0, 0.38 * s, 0.04 * s], 0.012 * s);
    can.cyl('frame', 0.025 * s, 0.05 * s, 0, 0.36 * s, 0.09 * s, 'y', 8);
    const kit = new Builder();
    kit.rbox('accent', 0.42 * s, 0.2 * s, 0.24 * s, 0, 0.1 * s, 0, 0.02 * s);
    kit.box('frame', 0.43 * s, 0.012 * s, 0.245 * s, 0, 0.16 * s, 0);
    kit.strut('frame', [-0.08 * s, 0.205 * s, 0], [0.08 * s, 0.205 * s, 0], 0.01 * s);
    for (const x of [-0.17, 0.17]) kit.box('chrome', 0.03 * s, 0.03 * s, 0.01 * s, x * s, 0.15 * s, 0.123 * s);
    const brd = new Builder();
    for (let i = 0; i < 2; i++) {
      brd.rbox('board', 0.3 * s, 0.035 * s, 0.95 * s, 0, (0.02 + i * 0.04) * s, 0, 0.012 * s);
      for (let k = -3; k <= 3; k++) brd.box('board', 0.24 * s, 0.012 * s, 0.025 * s, 0, (0.042 + i * 0.04) * s, k * 0.12 * s);
    }
    return { fuel: can, repair: kit, boards: brd };
  }

  // Parts for a spec (spec.parts holds the fitted id per category), into two builders: B for the
  // chassis, C for whatever rides with the cab. Returns the supply mounts [{x,y,z,ry,cab}].
  function buildParts(spec, fit, B, C) {
    const P = spec.parts || {},
      S = fit.s,
      mounts = [];
    const f = fit.front;
    // ---- front
    if (f && (P.front === 'steel' || P.front === 'bullbar')) {
      const w = f.w * 1.02,
        h = 0.26 * S,
        d = 0.2 * S,
        z = f.z + d / 2 - 0.02;
      B.rbox('frame', w * 0.8, h, d, 0, f.y, z, 0.03);
      // wings angled back at the ends, recovery shackles
      B.sym((sd) => {
        B.rbox('frame', w * 0.12, h * 0.9, d, sd * w * 0.44, f.y, z - d * 0.35, 0.03, 0, sd * 0.45);
        B.at('accent', new THREE.TorusGeometry(0.05 * S, 0.016 * S, 6, 12), sd * w * 0.28, f.y - h * 0.1, z + d * 0.56, 0, Math.PI / 2, 0);
      });
      if (P.front === 'bullbar') {
        const top = f.y + 0.62 * S,
          zb = z + d * 0.2;
        B.sym((sd) => {
          B.tube('frame', [[sd * w * 0.3, f.y + h / 2, zb], [sd * w * 0.31, f.y + h / 2 + 0.25 * S, zb + 0.03], [sd * w * 0.26, top, zb - 0.05 * S], [sd * w * 0.12, top + 0.02 * S, zb - 0.07 * S]], 0.035 * S, 12);
          B.strut('frame', [sd * w * 0.3, f.y + 0.28 * S, zb + 0.02], [sd * w * 0.47, f.y + 0.24 * S, zb - 0.18 * S], 0.03 * S);
        });
        B.strut('frame', [-w * 0.12, top + 0.02 * S, zb - 0.07 * S], [w * 0.12, top + 0.02 * S, zb - 0.07 * S], 0.035 * S);
        B.strut('frame', [-w * 0.3, f.y + 0.36 * S, zb + 0.02], [w * 0.3, f.y + 0.36 * S, zb + 0.02], 0.03 * S);
        // under-guard plate sloping back under the nose
        B.rbox('frame', w * 0.55, 0.02 * S, 0.5 * S, 0, f.y - h / 2 - 0.04 * S, z - 0.25 * S, 0.01, -0.28);
        // cradle for one supply on top of the bumper, between the uprights
        B.rbox('frame', 0.5 * S, 0.02 * S, 0.3 * S, 0, f.y + h / 2 + 0.01, z - 0.02, 0.01);
        mounts.push({ x: 0, y: f.y + h / 2 + 0.02, z: z - 0.02, ry: Math.PI / 2, cab: false });
      }
    }
    // ---- sunvisor
    const v = fit.visor;
    if (v && (P.visor === 'visor' || P.visor === 'lamps')) {
      C.rbox('trim', v.w, 0.035 * S, 0.3 * S, 0, v.y, v.z + 0.1 * S, 0.012, -0.22);
      C.sym((sd) => C.box('frame', 0.03, 0.12 * S, 0.06, sd * v.w * 0.42, v.y - 0.04 * S, v.z + 0.02));
      if (P.visor === 'lamps')
        for (const k of [-0.36, -0.12, 0.12, 0.36]) {
          C.cyl('chrome', 0.06 * S, 0.07 * S, k * v.w, v.y + 0.04 * S, v.z + 0.22 * S, 'z', 12);
          C.cyl('lens', 0.05 * S, 0.02 * S, k * v.w, v.y + 0.04 * S, v.z + 0.26 * S, 'z', 12);
        }
    }
    // ---- roof racks
    const r = fit.roof;
    if (r && (P.roof === 'rack' || P.roof === 'expedition' || r.stock)) {
      const exp = P.roof === 'expedition';
      const w = r.w * (r.stock ? 1.02 : 0.9),
        z0 = r.z0 + 0.05,
        z1 = r.z1 - 0.05,
        // a stock rack: supplies sit on its floor and a cage builds up from its top rail
        y = r.stock ? r.top : r.y + 0.1 * S;
      const zm = (z0 + z1) / 2,
        L = z1 - z0;
      if (!r.stock) {
        // ladder frame on four feet, slats across
        B.sym((sd) => C.strut('frame', [sd * w / 2, y, z0], [sd * w / 2, y, z1], 0.025 * S));
        C.strut('frame', [-w / 2, y, z0], [w / 2, y, z0], 0.025 * S);
        C.strut('frame', [-w / 2, y, z1], [w / 2, y, z1], 0.025 * S);
        for (let i = 1; i < 6; i++) C.bar('frame', [-w / 2, y, z0 + (L * i) / 6], [w / 2, y, z0 + (L * i) / 6], 0.05 * S, 0.012);
        for (const zz of [z0 + 0.06, z1 - 0.06]) C.sym((sd) => C.box('frame', 0.05, 0.12 * S, 0.06, sd * (w / 2 - 0.02), y - 0.06 * S, zz));
        // low side rails
        C.sym((sd) => C.strut('frame', [sd * w / 2, y + 0.1 * S, z0 + 0.1], [sd * w / 2, y + 0.1 * S, z1 - 0.1], 0.018 * S));
        C.sym((sd) => {
          for (const zz of [z0 + 0.1, zm, z1 - 0.1]) C.strut('frame', [sd * w / 2, y, zz], [sd * w / 2, y + 0.1 * S, zz], 0.014 * S);
        });
      }
      if (exp) {
        // a taller cage: corner posts and high rails, a wind deflector and two lamps at the front
        const hy = y + 0.3 * S;
        C.sym((sd) => {
          C.strut('frame', [sd * w / 2, hy, z0], [sd * w / 2, hy, z1], 0.022 * S);
          for (const zz of [z0, z0 + L / 3, z0 + (2 * L) / 3, z1]) C.strut('frame', [sd * w / 2, y, zz], [sd * w / 2, hy, zz], 0.018 * S);
          C.cyl('chrome', 0.07 * S, 0.09 * S, sd * w * 0.3, hy + 0.05 * S, z1 + 0.02, 'z', 12);
          C.cyl('lens', 0.06 * S, 0.02 * S, sd * w * 0.3, hy + 0.05 * S, z1 + 0.07, 'z', 12);
        });
        C.strut('frame', [-w / 2, hy, z1], [w / 2, hy, z1], 0.022 * S);
        C.bar('trim', [-w * 0.45, y + 0.02, z1 + 0.05], [-w * 0.45, y + 0.16 * S, z1 + 0.1], 0.02, 0.012);
        C.rbox('trim', w * 0.9, 0.14 * S, 0.015, 0, y + 0.08 * S, z1 + 0.08, 0.01, -0.5);
      }
      const n = exp ? 6 : 4;
      if (r.stock) {
        // the Hare's own rack carries crates across its rear left: supplies go in front and beside
        const spots = [[0.4, 0.05], [-0.4, 0.05], [0.4, -0.5], [-0.4, -0.5], [-0.55, -1.1], [-0.55, -1.55]];
        for (let i = 0; i < n; i++) mounts.push({ x: spots[i][0], y: r.y + 0.02, z: spots[i][1], ry: 0, cab: true });
      } else {
        const cols = 2,
          rows = n / cols;
        for (let i = 0; i < n; i++) mounts.push({ x: ((i % cols) - 0.5) * w * 0.5, y: y + 0.02, z: z0 + L * ((Math.floor(i / cols) + 0.5) / rows), ry: 0, cab: true });
      }
    }
    // ---- rear
    const b = fit.rear;
    if (b && P.rear === 'cans') {
      B.sym((sd) => {
        const x = sd * (b.w / 2 - 0.12 * S);
        B.rbox('frame', 0.24 * S, 0.04 * S, 0.3 * S, x, b.y - 0.02, b.z - 0.16 * S, 0.01);
        B.rbox('frame', 0.22 * S, 0.38 * S, 0.03 * S, x, b.y + 0.17 * S, b.z - 0.02 * S, 0.01);
        B.box('frame', 0.2 * S, 0.025 * S, 0.29 * S, x, b.y + 0.3 * S, b.z - 0.16 * S);
        mounts.push({ x, y: b.y, z: b.z - 0.16 * S, ry: 0, cab: false });
      });
    }
    if (b && P.rear === 'ladder') {
      const y0 = b.y - 0.28 * S;
      B.tube('frame', [[-b.w / 2, y0, b.z + 0.1], [-b.w * 0.48, y0, b.z - 0.08 * S], [b.w * 0.48, y0, b.z - 0.08 * S], [b.w / 2, y0, b.z + 0.1]], 0.04 * S, 16);
      // roof ladder on the left, from the bar up to the roof line
      const lx = -b.w / 2 + 0.2 * S,
        top = (fit.roof ? fit.roof.y : b.y + 1) + 0.05;
      for (const ox of [-0.16, 0.16]) B.strut('frame', [lx + ox * S, y0, b.z - 0.06 * S], [lx + ox * S, top, b.z - 0.03 * S], 0.018 * S);
      for (let yy = y0 + 0.25 * S; yy < top - 0.1; yy += 0.28 * S) B.strut('frame', [lx - 0.16 * S, yy, b.z - 0.05 * S], [lx + 0.16 * S, yy, b.z - 0.05 * S], 0.014 * S);
      const mx = b.w / 2 - 0.22 * S;
      B.rbox('frame', 0.3 * S, 0.03 * S, 0.3 * S, mx, y0 + 0.06 * S, b.z - 0.2 * S, 0.01);
      mounts.push({ x: mx, y: y0 + 0.08 * S, z: b.z - 0.2 * S, ry: 0, cab: false });
    }
    // ---- sides
    const sl = fit.sill;
    if (sl && P.sides === 'steps')
      B.sym((sd) => {
        B.rbox('frame', 0.22 * S, 0.035 * S, sl.z1 - sl.z0, sd * (sl.x + 0.1 * S), sl.y, (sl.z0 + sl.z1) / 2, 0.01);
        for (const zz of [sl.z0 + 0.15, sl.z1 - 0.15]) B.strut('frame', [sd * sl.x, sl.y + 0.06 * S, zz], [sd * (sl.x + 0.12 * S), sl.y, zz], 0.02 * S);
      });
    if (sl && P.sides === 'sliders')
      B.sym((sd) => {
        const x = sd * (sl.x + 0.08 * S),
          y = sl.y;
        B.tube('frame', [[sd * (sl.x - 0.1 * S), y + 0.04, sl.z0 - 0.12], [x, y, sl.z0 + 0.08], [x, y, sl.z1 - 0.08], [sd * (sl.x - 0.1 * S), y + 0.04, sl.z1 + 0.12]], 0.045 * S, 16);
        for (const t of [0.15, 0.5, 0.85]) B.strut('frame', [x, y, sl.z0 + (sl.z1 - sl.z0) * t], [sd * (sl.x - 0.2 * S), y + 0.08 * S, sl.z0 + (sl.z1 - sl.z0) * t], 0.03 * S);
      });
    // ---- mud flaps behind every wheel
    if (P.flaps === 'flaps')
      for (const a of spec.axles) {
        const rr = a.r || spec.wheelR,
          tw = (a.track || spec.track) / 2,
          ay = (a.y !== undefined ? a.y : spec.mountY || 0) - spec.restLen * 0.55;
        B.sym((sd) => B.rbox('rubber', (a.w || spec.wheelW) * 1.05, rr * 0.75, 0.016, sd * tw, ay - rr * 0.1, a.z - rr - 0.08, 0.01));
      }
    return mounts;
  }

  // supply meshes at each mount: hidden until a slot holds that kind
  function addSupplyMounts(model, spec, mounts, mats, body, cab) {
    const S = spec.id === 'hare' && DR.HareAsset && DR.HareAsset.ready ? FITS.hareI.s : DR.partFits(spec.id).s;
    const geos = supplyGeos(S);
    model.supplyMounts = mounts.map((mt) => {
      const g = new THREE.Group();
      g.position.set(mt.x, mt.y, mt.z);
      g.rotation.y = mt.ry || 0;
      const kinds = {};
      for (const k in geos) {
        const kg = new THREE.Group();
        geos[k].build(kg, mats);
        kg.visible = false;
        g.add(kg);
        kinds[k] = kg;
      }
      (mt.cab ? cab : model.flex && mt.z < model.flexZ ? model.flex.children[0] : body).add(g);
      return kinds;
    });
  }
  // show the supplies a truck carries: the visible mounts fill first, the rest ride inside
  DR.setSupplies = function (model, list) {
    const M = model.supplyMounts || [];
    for (let i = 0; i < M.length; i++) for (const k in M[i]) M[i][k].visible = list[i] === k;
  };

  // ---------------------------------------------------------------- the Hare's detailed model
  // Built from assets/hare (see js/hare.js): a body shell with its own artwork, one wheel used
  // four times, live axles that ride on the wheels, and springs, dampers, links and propshafts
  // that stretch between the chassis and the axles. Paint, roof colour and the stripes can be
  // changed through a mask without touching the artwork's weathering.
  const HARE_REF = { paint: [0.0208, 0.0597, 0.0879], lum: 0.0535, white: 0.444 };
  const HARE_NOSHADOW = ['Metal', 'Mirror', 'Belt', 'Cap_fog_light', 'Screenshot_2026_08_19_091742', 'Interior'];
  const lin = (c) => new THREE.Color().setRGB(c[0], c[1], c[2]);
  function hareMaterials(look, U, WU) {
    const T = DR.HareAsset.tex;
    const P = {
      paint: { value: lin(HARE_REF.paint) },
      paintOn: { value: 0 },
      roof: { value: new THREE.Color(0xe8e6df) },
      roofOn: { value: 0 },
      stripes: { value: 1 },
      mask: { value: T.mask },
      ref: { value: HARE_REF.lum },
      wref: { value: HARE_REF.white },
    };
    const std = (p, u, mud, wear) => {
      const m = new THREE.MeshStandardMaterial(p);
      return mud ? DR.mudify(m, u, mud, wear) : m;
    };
    const body = DR.mudify(new THREE.MeshPhysicalMaterial({ map: T.body, roughness: 0.48, metalness: 0.08, clearcoat: 0.4, clearcoatRoughness: 0.3 }), U, 1, 0.3);
    const mudHook = body.onBeforeCompile;
    body.onBeforeCompile = (sh, r) => {
      mudHook(sh, r);
      Object.assign(sh.uniforms, { uPaint: P.paint, uPaintOn: P.paintOn, uRoof: P.roof, uRoofOn: P.roofOn, uStripes: P.stripes, uPMask: P.mask, uPRef: P.ref, uWRef: P.wref });
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uPaint, uRoof;\nuniform float uPaintOn, uRoofOn, uStripes, uPRef, uWRef;\nuniform sampler2D uPMask;')
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, vMapUv);
  vec3 pmk = texture2D(uPMask, vMapUv).rgb;
  float lt = dot(sampledDiffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  // new paint keeps the artwork's light and dark (fading, dirt, panel shading), swaps the colour
  vec3 pc = uPaint * pow(clamp(lt / uPRef, 0.0, 3.0), 0.8);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, pc, pmk.r * uPaintOn);
  vec3 rc = uRoof * clamp(lt / uWRef, 0.0, 1.4);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, rc, pmk.g * uRoofOn);
  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, uPaint, pmk.b * (1.0 - uStripes));
  diffuseColor *= sampledDiffuseColor;
#endif`
        );
    };
    body.customProgramCacheKey = () => 'hareBody';
    const lensM = new THREE.MeshStandardMaterial({ color: 0xd8d6cf, emissive: 0xfff1cc, emissiveIntensity: 0.12, roughness: 0.06, transparent: true, opacity: 0.62, depthWrite: false });
    const tailM = new THREE.MeshStandardMaterial({ color: 0x7a140c, emissive: 0xff2a10, emissiveIntensity: 0.2, roughness: 0.1, transparent: true, opacity: 0.88 });
    const amberM = new THREE.MeshStandardMaterial({ color: 0xc87a12, emissive: 0xff9a1a, emissiveIntensity: 0.15, roughness: 0.1, transparent: true, opacity: 0.8 });
    const glass = std({ color: 0x1b2328, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.36, depthWrite: false }, U, 0.4, 0.15);
    const byName = {
      Body_Paint: body,
      Paint_Mod: std({ color: lin([0.04, 0.04, 0.038]), roughness: 0.62, metalness: 0.1 }, U, 1.3, 1.1),
      Base_Black: std({ color: lin([0.032, 0.032, 0.03]), roughness: 0.64, metalness: 0.3 }, U, 1.5, 1.3),
      Interior: std({ color: lin([0.05, 0.048, 0.045]), roughness: 0.82 }),
      Metal: std({ color: lin([0.55, 0.55, 0.54]), roughness: 0.32, metalness: 1 }, U, 0.9, 0.7),
      Metal_2: std({ color: lin([0.3, 0.3, 0.3]), roughness: 0.38, metalness: 1 }, U, 1.1, 1),
      material: std({ color: lin([0.045, 0.045, 0.045]), roughness: 0.3, metalness: 0.85 }, WU, 1.5, 1.1),
      Tire: std({ map: T.tire, roughness: 0.86 }, WU, 1.8, 0.45),
      Tire_flat: std({ color: lin([0.033, 0.032, 0.03]), roughness: 0.9 }, WU, 1.9, 0.55),
      Metall: std({ map: T.metall, normalMap: T.metallN, roughnessMap: T.metallMR, metalnessMap: T.metallMR, roughness: 1, metalness: 1 }, U, 1, 0.6),
      Plastic: std({ map: T.plastic, roughness: 0.62 }, U, 1.1, 0.7),
      Box_safe: std({ color: lin([0.15, 0.104, 0.02]), roughness: 0.7 }, U, 0.7, 1),
      Belt: std({ color: lin([0.15, 0.014, 0.004]), roughness: 0.8 }, U, 0.6, 0.6),
      Mirror: new THREE.MeshStandardMaterial({ color: 0xcfd2d4, roughness: 0.04, metalness: 1 }),
      Glass_window: glass,
      Glass_light: lensM,
      Glass_light_stop: tailM,
      Glass_light_stop_001: new THREE.MeshStandardMaterial({ map: T.stop, emissive: 0x501008, roughness: 0.2 }),
      Glass_light_stop_002: new THREE.MeshStandardMaterial({ color: 0x9a1208, emissive: 0xff2010, emissiveIntensity: 0.5, roughness: 0.2 }),
      Glass_light_signal: amberM,
      Glass_light_signal_001: new THREE.MeshStandardMaterial({ map: T.signal, roughness: 0.2 }),
      Cap_fog_light: std({ map: T.cap, roughness: 0.45 }, U, 0.6, 0.4),
      Screenshot_2026_08_19_091742: std({ map: T.plate, roughness: 0.5 }, U, 1, 0.5),
      default: std({ color: 0x555555, roughness: 0.6 }, U, 1, 1),
    };
    return { byName, P, lens: lensM, tail: tailM, amber: amberM };
  }

  // paint, roof and stripe choices (from the liveries and the workshop)
  function setHarePaint(m, look) {
    const P = m.imp.P;
    if (look.paint !== undefined && look.paint !== null) {
      P.paint.value.set(look.paint);
      P.paintOn.value = 1;
    } else {
      P.paint.value.copy(lin(HARE_REF.paint));
      P.paintOn.value = 0;
    }
    if (look.roof !== undefined && look.roof !== null) {
      P.roof.value.set(look.roof === 'body' ? (look.paint !== undefined && look.paint !== null ? look.paint : 0x1d4b5c) : look.roof);
      P.roofOn.value = 1;
    } else P.roofOn.value = 0;
    P.stripes.value = look.stripes === false ? 0 : 1;
  }

  function buildImportedHare(spec, look) {
    const A = DR.HareAsset,
      J = A.J;
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const U = wheelUniforms(spec, { mud: { value: 0.1 }, lo: { value: -0.7 }, hi: { value: spec.size[1] * 0.85 }, col: { value: DR.col(0x3b2e21) }, wet: { value: 0 } });
    const MM = mudMap(spec, U);
    const WU = { mud: { value: 0.1 }, lo: { value: -spec.wheelR }, hi: { value: spec.wheelR }, col: U.col, wet: U.wet };
    const hm = hareMaterials(look, U, WU);
    const bm = makeMats(look, U);
    if (look.rimCol !== undefined && look.rimCol !== null) hm.byName.material.color.set(look.rimCol);
    const mk = (part) =>
      (A.parts[part] || []).map((p) => {
        const mesh = new THREE.Mesh(p.geo, hm.byName[p.mat] || hm.byName.default);
        const glassy = /^Glass/.test(p.mat);
        // small trim (bolts, mirrors, straps, decals) is left out of the shadow pass
        mesh.castShadow = !glassy && !HARE_NOSHADOW.includes(p.mat);
        mesh.receiveShadow = !glassy;
        if (p.mat === 'Glass_window') mesh.renderOrder = 3;
        return mesh;
      });
    for (const m of mk('body')) body.add(m);
    // steering wheel turns about its own column
    const swPivot = new THREE.Group();
    swPivot.position.fromArray(J.steer.c);
    const swInner = new THREE.Group();
    swInner.position.fromArray(J.steer.c).multiplyScalar(-1);
    for (const m of mk('steerwheel')) swInner.add(m);
    swPivot.add(swInner);
    body.add(swPivot);
    // driver at the wheel (left-hand drive), in a group of their own
    const B = new Builder();
    const DBh = new Builder();
    DRV_SPOTS = [];
    driver(DBh, 0.405, 0.27, -0.44, 1.05);
    const hSpots = DRV_SPOTS;
    DRV_SPOTS = null;
    const driverG = new THREE.Group();
    DBh.build(driverG, bm);
    const hDrivers = seatDrivers(hSpots, driverG, 'hare');
    body.add(driverG);
    if (spec.snorkel) {
      const path = [[-0.8, 0.44, 1.02], [-0.86, 0.47, 0.72], [-0.87, 0.62, 0.5], [-0.84, 1.25, 0.42], [-0.82, 1.5, 0.4]];
      B.tube('trim', path, 0.055, 20);
      B.rbox('trim', 0.17, 0.15, 0.24, -0.82, 1.56, 0.38, 0.05);
    }
    B.build(body, bm);
    addEquipment(spec, body, Object.assign({}, bm, { lens: hm.lens }), U);
    const HB = new Builder();
    const hMounts = buildParts(spec, FITS.hareI, HB, HB);
    HB.build(body, Object.assign({}, bm, { lens: hm.lens }));
    // live axles, hubs and the links between chassis and axles
    const axleG = [0, 1].map((a) => {
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      for (const m of mk('axle' + a)) g.add(m);
      group.add(g);
      return g;
    });
    const hubG = [0, 1, 2, 3].map((i) => {
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      for (const m of mk('hub' + i)) g.add(m);
      group.add(g);
      return g;
    });
    const struts = J.struts.map((s, i) => {
      const g = new THREE.Group();
      g.matrixAutoUpdate = false;
      for (const m of mk('strut' + i)) g.add(m);
      body.add(g);
      const a = new V3().fromArray(s.A),
        b = new V3().fromArray(s.B);
      const u0 = b.clone().sub(a);
      const len0 = u0.length();
      return { g, A: a, B: b, axle: s.axle, u0: u0.divideScalar(len0), len0 };
    });
    // wheels: the model's wheel, turned round for the right-hand side, scaled for other tyre sizes
    const wscale = spec.wheelR / J.wheels[0].r;
    const wheels = [];
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      const side = new THREE.Group();
      if (i % 2) side.rotation.y = Math.PI;
      side.scale.set(wscale * (spec.wheelW / J.wheels[0].w), wscale, wscale);
      // a different tyre type from the workshop replaces the model's own tyre on its rim; a
      // different rim style replaces the rim (and fits a matching tyre on it)
      const rimSwap = !!spec.rimStyle;
      const swap = spec.tyreStyle !== undefined || rimSwap;
      for (const m of mk('wheel')) {
        if (swap && (m.material === hm.byName.Tire || m.material === hm.byName.Tire_flat)) continue;
        if (rimSwap && m.material === hm.byName.material) continue;
        side.add(m);
      }
      if (swap) {
        const tm = new THREE.Mesh(tireGeo(J.wheels[0].r, J.wheels[0].w, spec.tyreStyle !== undefined ? spec.tyreStyle : 1, 0.53), hm.byName.Tire_flat);
        tm.castShadow = true;
        side.add(tm);
      }
      if (rimSwap) {
        const rm = new THREE.Mesh(rimGeo(J.wheels[0].r * 0.92, J.wheels[0].w, spec.rimStyle), hm.byName.material);
        rm.castShadow = true;
        side.add(rm);
      }
      pivot.add(side);
      const hub = new THREE.Group();
      hub.add(pivot);
      group.add(hub);
      pivot.userData.hub = hub;
      pivot.userData.r = spec.wheelR;
      wheels.push(pivot);
    }
    const cargoG = new THREE.Group();
    body.add(cargoG);
    const mats = Object.assign({}, bm, { lens: hm.lens, tail: hm.tail, amber: hm.amber });
    const model = {
      group,
      body,
      driverG,
      mudMap: MM,
      wheels,
      axles: [],
      links: [],
      mats,
      U,
      WU,
      steer: null,
      wipers: [],
      drum: null,
      beacon: null,
      cargoG,
      cargo: { kind: null, n: 0, units: [] },
      wipeT: 0,
      cabPivot: null,
      antenna: null,
      shocks: [],
      spec,
      leaves: [],
      shafts: [],
      spinShaft: 0,
      sway: { r: 0, vr: 0, p: 0, vp: 0, h: 0, vh: 0, k: 0.45, f: 3.0 },
      wet: 0,
      imp: {
        axleG,
        hubG,
        struts,
        swPivot,
        swAxis: new V3().fromArray(J.steer.axis).normalize(),
        rest: J.wheels.map((w) => new V3().fromArray(w.c)),
        axC: J.axles.map((a, i) => new V3((J.wheels[i * 2].c[0] + J.wheels[i * 2 + 1].c[0]) / 2, a.y, a.z)),
        P: hm.P,
      },
    };
    setHarePaint(model, look);
    addSupplyMounts(model, spec, hMounts, bm, body, body);
    model.drivers = hDrivers;
    makeDentable(model, body, ['Body_Paint', 'Paint_Mod', 'Metal', 'Metal_2', 'Base_Black', 'Metall', 'Plastic'].map((k) => hm.byName[k]).concat([bm.frame, bm.trim]));
    model.setPaint = (lk) => setHarePaint(model, lk);
    model.setCargo = (kind, n, animate) => setCargo(model, spec, kind, n, animate);
    model.update = (v, dt, t, o) => updateModel(model, v, dt, t, o);
    return model;
  }

  const _im = new THREE.Matrix4(),
    _im2 = new THREE.Matrix4(),
    _iq = new THREE.Quaternion(),
    _iv = new V3(),
    _iw = new V3(),
    _yAx = new V3(0, 1, 0);
  function updateImported(m, v) {
    const I = m.imp;
    // axles: rigid beams through their two wheel centres
    for (let a = 0; a < 2; a++) {
      const L = v.wheels[a * 2],
        R = v.wheels[a * 2 + 1];
      const yl = L.y - L.s,
        yr = R.y - R.s;
      const c = I.axC[a];
      const M = I.axleG[a].matrix;
      M.makeRotationZ(Math.atan2(yl - yr, L.x - R.x));
      _iv.copy(c).negate().applyMatrix4(M);
      M.setPosition(c.x + _iv.x, (yl + yr) / 2 + _iv.y, c.z + _iv.z);
      I.axleG[a].matrixWorldNeedsUpdate = true;
    }
    // hubs carry the steering
    for (let i = 0; i < 4; i++) {
      const w = v.wheels[i],
        r = I.rest[i];
      const M = I.hubG[i].matrix;
      M.makeRotationY(w.steerA || 0);
      _iv.copy(r).negate().applyMatrix4(M);
      M.setPosition(w.x + _iv.x, w.y - w.s + _iv.y, w.z + _iv.z);
      I.hubG[i].matrixWorldNeedsUpdate = true;
    }
    // springs, dampers, links and propshafts: chassis end fixed, axle end follows the axle
    m.body.updateMatrix();
    _im2.copy(m.body.matrix).invert();
    for (const s of I.struts) {
      _iw.copy(s.B).applyMatrix4(I.axleG[s.axle].matrix).applyMatrix4(_im2).sub(s.A);
      const len = _iw.length() || 1e-4;
      _iw.divideScalar(len);
      _iq.setFromUnitVectors(s.u0, _iw);
      const k = len / s.len0 - 1,
        u = s.u0;
      // R * (I + k u u^T), placed so that A stays put
      _im.set(1 + k * u.x * u.x, k * u.x * u.y, k * u.x * u.z, 0, k * u.y * u.x, 1 + k * u.y * u.y, k * u.y * u.z, 0, k * u.z * u.x, k * u.z * u.y, 1 + k * u.z * u.z, 0, 0, 0, 0, 1);
      const M = s.g.matrix;
      M.makeRotationFromQuaternion(_iq).multiply(_im);
      _iv.copy(s.A).applyMatrix4(M);
      M.setPosition(s.A.x - _iv.x, s.A.y - _iv.y, s.A.z - _iv.z);
      s.g.matrixWorldNeedsUpdate = true;
    }
    I.swPivot.quaternion.setFromAxisAngle(I.swAxis, (v.steerVal || 0) * 2.6);
  }

  DR.buildVehicleModel = function (spec) {
    let look = LOOK[spec.id] || LOOK.hare;
    if (look.liv) look = Object.assign({}, look, look.liv[spec.livery || 0] || look.liv[0]);
    if (spec.mods) look = Object.assign({}, look, spec.mods.look || {});
    if (spec.id === 'hare' && DR.HareAsset && DR.HareAsset.ready) return buildImportedHare(spec, look);
    if (look.paint === null || look.paint === undefined) look = Object.assign({}, look, { paint: look.paint2 });
    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const U = wheelUniforms(spec, { mud: { value: 0.1 }, lo: { value: -0.7 }, hi: { value: spec.size[1] * 0.85 }, col: { value: DR.col(0x3b2e21) }, wet: { value: 0 } });
    const MM = mudMap(spec, U);
    const WU = { mud: { value: 0.1 }, lo: { value: -spec.wheelR }, hi: { value: spec.wheelR }, col: U.col, wet: U.wet };
    const mats = makeMats(look, U);
    const ctx = { body, mats };
    const B = new Builder();
    DRV = new Builder();
    DRV_SPOTS = [];
    look.fn(B, ctx, spec);
    const DB = DRV;
    const dSpots = DRV_SPOTS;
    DRV = null;
    DRV_SPOTS = null;
    // snorkel shows when fitted (stock or as an upgrade)
    if (spec.snorkel && ctx.snorkel) {
      B.tube('trim', ctx.snorkel, 0.06, 18);
      const e = ctx.snorkel[ctx.snorkel.length - 1];
      B.rbox('trim', 0.18, 0.16, 0.24, e[0], e[1] + 0.06, e[2] - 0.02, 0.05);
    }
    // a cab on rubber mounts gets its own group; unibody trucks rock as a whole
    let cabPivot = null,
      cab = null,
      flexPivot = null,
      flexRear = null;
    // a long ladder frame twists behind the cab (the physics drives the angle)
    const fz = ctx.flex ? (spec.flexZ !== undefined ? spec.flexZ : ctx.flex.z) : -1e9;
    const atZ = (z) => (flexRear && z < fz ? flexRear : body);
    if (ctx.cab) {
      cabPivot = new THREE.Group();
      cabPivot.position.fromArray(ctx.cab.pivot);
      cabPivot.userData.y0 = ctx.cab.pivot[1];
      cab = new THREE.Group();
      cab.position.fromArray(ctx.cab.pivot).multiplyScalar(-1);
      cabPivot.add(cab);
      body.add(cabPivot);
      if (ctx.flex) {
        flexPivot = new THREE.Group();
        flexPivot.position.set(0, ctx.flex.y, fz);
        flexRear = new THREE.Group();
        flexRear.position.set(0, -ctx.flex.y, -fz);
        flexPivot.add(flexRear);
        body.add(flexPivot);
      }
      B.build(body, mats, cab, (c) => (ctx.cab.test(c) ? 1 : c.z < fz ? 2 : 0), flexRear);
      // steering wheel, wipers and anything else already parented to the body inside the cab
      const c = new V3();
      for (const o of body.children.slice()) {
        if (o === cabPivot || o === flexPivot || o.isMesh) continue;
        if (ctx.cab.test(c.copy(o.position))) cab.add(o);
      }
    } else B.build(body, mats);
    const cabRoot = cab || body;
    const driverG = new THREE.Group();
    DB.build(driverG, mats);
    const drivers = seatDrivers(dSpots, driverG, spec.id);
    cabRoot.add(driverG);
    addEquipment(spec, cabRoot, mats, U);
    // bolt-on parts from Khan Bahadar Autos, and mounts for the supplies they carry
    const PB = new Builder(),
      PC = new Builder();
    const mounts = buildParts(spec, DR.partFits(spec.id), PB, PC);
    PB.build(body, mats, null, (c) => (c.z < fz ? 2 : 0), flexRear);
    PC.build(cabRoot, mats);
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
        (ctx.cab && ctx.cab.test(new V3(s * d.x, d.y, d.z)) ? cabRoot : atZ(d.z)).add(m);
      }
    }
    // number plates
    for (const pl of ctx.plates || []) {
      const pm = DR.mudify(new THREE.MeshStandardMaterial({ map: plateTexture(spec.name.split(' ')[0].toUpperCase() + ' ' + look.num), roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }), U, 1);
      const g = new THREE.PlaneGeometry(pl.w, pl.w * 0.22);
      g.applyMatrix4(M4(pl.x, pl.y, pl.z, 0, pl.ry || 0, 0));
      atZ(pl.z).add(new THREE.Mesh(g, pm));
    }
    // tyres: geometry per wheel size, rims mirrored for the left side
    const tireStyle = spec.tyreStyle !== undefined ? spec.tyreStyle : look.tire || 0;
    if (look.rimCol !== undefined && look.rimCol !== null) mats.rim.color.set(look.rimCol);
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
      const rm = new THREE.Mesh(rimGeo(r, w, spec.rimStyle || look.tire), rimMat);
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
      atZ(s.z).add(sg);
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
    (flexRear || body).add(cargoG);
    group.traverse((o) => {
      if (o.isMesh && o.material !== mats.glass) o.castShadow = true;
    });
    const model = {
      group,
      body,
      driverG,
      mudMap: MM,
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
      flex: flexPivot,
      flexZ: fz,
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
    addSupplyMounts(model, spec, mounts, mats, body, cabRoot);
    model.drivers = drivers;
    makeDentable(model, body, [mats.paint, mats.paint2, mats.trim, mats.frame]);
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
    _b = new V3(),
    _fa = new V3();
  // a body-space point on the twisted rear frame
  function flexed(m, p, tw) {
    const py = m.flex.position.y,
      dy = p.y - py,
      c = Math.cos(tw),
      s = Math.sin(tw);
    return _fa.set(p.x * c - dy * s, py + p.x * s + dy * c, p.z);
  }
  function updateModel(m, v, dt, t, o) {
    o = o || {};
    // the driver turns the wheel and looks into the corner
    if (m.drivers && m.driverG && m.driverG.visible) for (const d of m.drivers) DR.posePerson(d, 'seated', t, { steer: v.steerVal || 0 });
    // frame twist: the rear of a long frame turns about its centre line, and its suspension
    // mounts go with it (fy lifts a rear wheel's mount by the twist)
    const tw = m.flex ? v.twist || 0 : 0;
    if (m.flex) m.flex.rotation.z = tw;
    const fy = (w) => (tw && w.rear ? tw * w.x : 0);
    // wheels: position from the suspension, spin and steer
    for (let i = 0; i < v.wheels.length; i++) {
      const w = v.wheels[i],
        p = m.wheels[i];
      const hub = p.userData.hub;
      // sidewalls bulge under load: squash the tyre a few percent and keep it on the ground
      const sq = w.grounded ? DR.clamp((w.N / (v.N0 || 1) - 1) * 0.03, -0.008, 0.05) : 0;
      hub.scale.set(1, 1 - sq, 1);
      hub.position.set(w.x, w.y + fy(w) - w.s - sq * p.userData.r, w.z);
      if (dt) w.spin = ((w.spin || 0) + w.omega * dt) % TAU;
      p.rotation.set(w.spin || 0, w.steerA || 0, 0);
    }
    // solid axles bridge their two wheels
    for (const a of m.axles) {
      const L = v.wheels[a.l],
        R = v.wheels[a.r];
      const yl = L.y + fy(L) - L.s,
        yr = R.y + fy(R) - R.s;
      a.g.position.set((L.x + R.x) / 2, (yl + yr) / 2, L.z + a.dz * 0);
      a.g.rotation.z = Math.atan2(yl - yr, L.x - R.x);
    }
    // shocks and arms stretch to the hubs
    for (const l of m.links) {
      const w = v.wheels[l.wi];
      _b.set(w.x + l.off.x, w.y + fy(w) - w.s + l.off.y, w.z + l.off.z);
      const la = tw && w.rear ? flexed(m, l.a, tw) : l.a;
      _a.subVectors(_b, la);
      const len = _a.length() || 1e-3;
      l.m.position.copy(la);
      l.m.scale.set(l.rad, len, l.rad);
      l.m.quaternion.setFromUnitVectors(_up, _a.divideScalar(len));
    }
    // shocks telescope: the damper body stays on the hub, the shaft slides out of it
    for (const sh of m.shocks) {
      const w = v.wheels[sh.wi];
      _b.set(w.x + sh.off.x, w.y + fy(w) - w.s + sh.off.y, w.z + sh.off.z);
      const sa = tw && w.rear ? flexed(m, sh.a, tw) : sh.a;
      _a.subVectors(sa, _b);
      const len = _a.length() || 1e-3;
      _a.divideScalar(len);
      const bodyLen = Math.min(len * 0.95, 0.24 + m.spec.restLen * 0.5);
      sh.body.position.copy(_b);
      sh.body.quaternion.setFromUnitVectors(_up, _a);
      sh.body.scale.set(sh.rad * 1.25, bodyLen, sh.rad * 1.25);
      sh.boot.position.copy(sa);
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
      _b.set(lf.x, w.y + fy(w) - w.s + w.r * 0.28, w.z);
      const fa = tw && w.rear ? flexed(m, lf.a, tw) : lf.a;
      _a.subVectors(_b, fa);
      const len = _a.length() || 1e-3;
      lf.g.position.copy(fa);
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
    if (m.imp) updateImported(m, v);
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
