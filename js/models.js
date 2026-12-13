/* Deep Rut — procedural vehicle models (original designs) with a mud-buildup shader */
(function () {
  'use strict';
  const DR = window.DR;

  const NOISE_GLSL = `
float drH3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float drNoise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(drH3(i),drH3(i+vec3(1,0,0)),f.x), mix(drH3(i+vec3(0,1,0)),drH3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(drH3(i+vec3(0,0,1)),drH3(i+vec3(1,0,1)),f.x), mix(drH3(i+vec3(0,1,1)),drH3(i+vec3(1,1,1)),f.x),f.y), f.z); }
`;

  // Adds a mud layer that creeps up from the bottom as uMud rises.
  DR.mudify = function (mat, U, strength) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uMud = U.mud;
      sh.uniforms.uMudLo = U.lo;
      sh.uniforms.uMudHi = U.hi;
      sh.uniforms.uMudCol = U.col;
      sh.uniforms.uMudK = { value: strength || 1 };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBP;\nuniform float uMud, uMudLo, uMudHi, uMudK;\nuniform vec3 uMudCol;\n' + NOISE_GLSL)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float mN = drNoise(vBP*3.3)*0.6 + drNoise(vBP*11.0)*0.4;
float mH = clamp((vBP.y - uMudLo)/(uMudHi - uMudLo), 0.0, 1.0);
float mudK = smoothstep(0.22, 0.6, clamp(uMud*uMudK*1.7 - mH*1.25 + (mN-0.5)*0.75, 0.0, 1.0));
diffuseColor.rgb = mix(diffuseColor.rgb, uMudCol*(0.7+0.6*mN), mudK);`
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92 - 0.3*mN*mN, mudK);');
    };
    mat.customProgramCacheKey = () => 'mud' + (strength || 1);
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

  function wheelGeos(r, w) {
    const parts = [];
    const tire = new THREE.CylinderGeometry(r * 0.94, r * 0.94, w, 22, 1);
    tire.rotateZ(Math.PI / 2);
    parts.push({ geo: tire, m: new THREE.Matrix4() });
    const knob = new THREE.BoxGeometry(w * 0.44, r * 0.1, r * 0.2);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      for (const side of [-1, 1]) {
        const off = side * w * 0.25 + (i % 2 ? 0.03 : -0.03) * side;
        const m = new THREE.Matrix4().makeRotationX(a + (side > 0 ? 0 : Math.PI / n));
        m.multiply(new THREE.Matrix4().makeTranslation(off, r * 0.96, 0));
        parts.push({ geo: knob, m });
      }
    }
    const tireG = DR.merge(parts);
    const rim = new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.02, 14, 1);
    rim.rotateZ(Math.PI / 2);
    const hub = new THREE.CylinderGeometry(r * 0.2, r * 0.24, w + 0.08, 8, 1);
    hub.rotateZ(Math.PI / 2);
    const rimG = DR.merge([
      { geo: rim, m: new THREE.Matrix4() },
      { geo: hub, m: new THREE.Matrix4() },
    ]);
    return { tireG, rimG };
  }

  // Collects primitive parts per material then merges them into body-space meshes
  class Builder {
    constructor() {
      this.parts = {};
    }
    add(key, geo, x, y, z, rx, ry, rz) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(1, 1, 1));
      (this.parts[key] = this.parts[key] || []).push({ geo, m });
    }
    box(key, sx, sy, sz, x, y, z, rx, ry, rz) {
      this.add(key, new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, ry, rz);
    }
    cyl(key, r, h, x, y, z, axis, seg) {
      const g = new THREE.CylinderGeometry(r, r, h, seg || 10);
      if (axis === 'x') g.rotateZ(Math.PI / 2);
      if (axis === 'z') g.rotateX(Math.PI / 2);
      this.add(key, g, x, y, z);
    }
    build(group, mats) {
      for (const k in this.parts) {
        const mesh = new THREE.Mesh(DR.merge(this.parts[k]), mats[k]);
        mesh.castShadow = true;
        mesh.receiveShadow = k !== 'glass';
        group.add(mesh);
      }
    }
  }

  function makeMats(paintHex, paint2Hex, U) {
    const std = (o, mud) => {
      const m = new THREE.MeshStandardMaterial(o);
      return mud ? DR.mudify(m, U, mud) : m;
    };
    return {
      paint: std({ color: paintHex, roughness: 0.5, metalness: 0.12 }, 1),
      paint2: std({ color: paint2Hex, roughness: 0.55, metalness: 0.08 }, 1),
      dark: std({ color: 0x1f2020, roughness: 0.75, metalness: 0.2 }, 1.2),
      metal: std({ color: 0x8c8f8b, roughness: 0.35, metalness: 0.7 }, 1),
      glass: std({ color: 0x141a1e, roughness: 0.06, metalness: 0.4 }, 0.5),
      lens: new THREE.MeshStandardMaterial({ color: 0xe8e4d8, emissive: 0xfff1cc, emissiveIntensity: 0.15, roughness: 0.2 }),
      tail: new THREE.MeshStandardMaterial({ color: 0x8a1810, emissive: 0xff2a10, emissiveIntensity: 0.25, roughness: 0.3 }),
      wood: std({ color: 0x6b5038, roughness: 0.9 }, 1),
      tire: std({ color: 0x1c1c1a, roughness: 0.92 }, 1.6),
      rim: std({ color: 0x5c5f58, roughness: 0.5, metalness: 0.5 }, 1.4),
      green: std({ color: 0x3f5a34, roughness: 0.6 }, 0.8),
      canvas: std({ color: 0x6d6650, roughness: 0.95 }, 0.8),
    };
  }

  function marten(B) {
    // lower tub + hood + long cabin (boxy utility wagon)
    B.box('paint', 1.74, 0.6, 3.95, 0, 0.2, 0);
    B.box('paint', 1.62, 0.22, 1.2, 0, 0.6, 1.34, 0.05);
    B.box('paint', 1.7, 0.78, 2.56, 0, 0.9, -0.62);
    B.box('paint2', 1.73, 0.07, 2.6, 0, 1.32, -0.62);
    B.box('paint', 1.6, 0.12, 0.1, 0, 0.55, 0.7);
    // glass
    B.box('glass', 1.52, 0.6, 0.05, 0, 0.94, 0.665, -0.12);
    for (const s of [1, -1]) {
      B.box('glass', 0.04, 0.5, 0.82, s * 0.86, 0.98, 0.18);
      B.box('glass', 0.04, 0.5, 1.25, s * 0.86, 0.98, -1.06);
      B.box('dark', 0.02, 0.58, 0.015, s * 0.875, 0.25, 0.7);
      B.box('dark', 0.02, 0.58, 0.015, s * 0.875, 0.25, -0.38);
      B.box('dark', 0.12, 0.1, 0.18, s * 0.98, 0.86, 0.6);
      B.box('dark', 0.16, 0.12, 1.0, s * 0.88, 0.32, 1.25);
      B.box('dark', 0.16, 0.12, 1.0, s * 0.88, 0.32, -1.2);
      B.box('dark', 0.03, 0.3, 0.3, s * 0.72, -0.15, -1.68);
      B.box('tail', 0.14, 0.2, 0.04, s * 0.74, 0.38, -1.99);
      B.cyl('dark', 0.14, 0.1, s * 0.62, 0.4, 1.96, 'z', 12);
      B.cyl('lens', 0.115, 0.04, s * 0.62, 0.4, 2.02, 'z', 12);
      B.cyl('metal', 0.035, 0.62, s * 0.46, 0.24, 2.2);
      B.box('metal', 0.04, 0.04, 2.1, s * 0.74, 1.46, -0.7);
      B.cyl('metal', 0.025, 0.14, s * 0.74, 1.39, 0.3);
      B.cyl('metal', 0.025, 0.14, s * 0.74, 1.39, -1.7);
    }
    B.box('glass', 1.3, 0.48, 0.04, 0, 1.0, -1.915);
    // grille + bumpers + bull bar + winch
    B.box('dark', 1.18, 0.34, 0.06, 0, 0.36, 1.965);
    for (let i = -3; i <= 3; i++) B.box('paint', 0.05, 0.32, 0.04, i * 0.16, 0.36, 1.995);
    B.box('dark', 1.86, 0.18, 0.22, 0, 0.0, 2.02);
    B.box('dark', 1.82, 0.16, 0.18, 0, 0.02, -2.02);
    B.cyl('metal', 0.035, 0.96, 0, 0.54, 2.2, 'x');
    B.cyl('metal', 0.035, 0.7, 0, 0.18, 2.24, 'x');
    B.cyl('dark', 0.1, 0.6, 0, 0.04, 2.14, 'x');
    // spare wheel on the tailgate
    B.cyl('dark', 0.36, 0.22, 0, 0.72, -2.1, 'z', 18);
    B.cyl('rim', 0.2, 0.24, 0, 0.72, -2.11, 'z', 12);
    // roof rack: cross bars, light bar, cargo
    for (const z of [-1.7, -1.0, -0.3, 0.3]) B.box('metal', 1.5, 0.035, 0.04, 0, 1.47, z);
    B.box('dark', 1.3, 0.1, 0.1, 0, 1.53, 0.42);
    for (const x of [-0.45, -0.15, 0.15, 0.45]) B.cyl('lens', 0.055, 0.05, x, 1.53, 0.48, 'z', 10);
    B.box('green', 0.36, 0.42, 0.18, -0.45, 1.7, -1.55);
    B.box('green', 0.36, 0.42, 0.18, -0.45, 1.7, -1.3);
    B.box('canvas', 0.7, 0.26, 0.9, 0.3, 1.62, -1.25);
    B.cyl('canvas', 0.16, 1.2, 0, 1.66, -0.45, 'x', 10);
    // underside
    B.box('dark', 1.2, 0.2, 3.5, 0, -0.1, 0);
    for (const z of [1.25, -1.2]) {
      B.cyl('dark', 0.07, 1.3, 0, -0.15, z, 'x', 8);
      B.add('dark', new THREE.SphereGeometry(0.17, 10, 8), 0, -0.18, z);
    }
    B.cyl('metal', 0.035, 0.6, -0.6, -0.22, -1.82, 'z', 8);
  }

  function bison(B) {
    // frame
    for (const s of [1, -1]) B.box('dark', 0.18, 0.28, 7.8, s * 0.48, -0.05, -0.05);
    // front: bumper, hood, grille, fenders, lights
    B.box('dark', 2.42, 0.34, 0.3, 0, 0.0, 4.0);
    B.cyl('dark', 0.13, 0.9, 0, 0.0, 4.14, 'x');
    B.box('paint', 1.7, 0.95, 1.9, 0, 0.82, 3.0);
    B.box('paint', 1.74, 0.08, 1.94, 0, 1.31, 3.0);
    B.box('dark', 1.3, 0.74, 0.06, 0, 0.8, 3.96);
    for (let i = 0; i < 5; i++) B.box('paint', 1.28, 0.05, 0.05, 0, 0.53 + i * 0.14, 3.99);
    for (const s of [1, -1]) {
      B.box('paint', 0.6, 0.09, 1.55, s * 1.0, 0.64, 2.8);
      B.box('paint', 0.06, 0.4, 1.55, s * 1.28, 0.44, 2.8);
      B.box('paint', 0.6, 0.4, 0.09, s * 1.0, 0.45, 3.55, -0.5);
      B.cyl('dark', 0.15, 0.16, s * 1.0, 0.84, 3.42, 'z', 12);
      B.cyl('lens', 0.125, 0.04, s * 1.0, 0.84, 3.51, 'z', 12);
      // cab sides & doors
      B.box('glass', 0.04, 0.55, 0.95, s * 1.165, 1.55, 1.45);
      B.box('dark', 0.02, 1.0, 0.02, s * 1.165, 0.95, 0.75);
      B.box('dark', 0.12, 0.12, 0.2, s * 1.28, 1.6, 2.05);
      B.box('dark', 0.5, 0.06, 0.4, s * 1.05, 0.38, 1.3);
      // bed stakes
      for (const z of [-0.25, -1.55, -2.85, -4.05]) B.cyl('dark', 0.055, 1.25, s * 1.15, 1.15, z, 'y', 6);
      B.box('dark', 0.06, 0.08, 4.2, s * 1.15, 1.72, -2.1);
      // mud flaps & tail lights
      B.box('dark', 0.55, 0.55, 0.04, s * 1.0, -0.05, -3.25);
      B.box('tail', 0.18, 0.14, 0.05, s * 1.05, 0.28, -4.16);
      // rear fender plates over tandem
      B.box('dark', 0.55, 0.06, 2.4, s * 1.0, 0.43, -1.7);
    }
    // cab
    B.box('paint', 2.3, 1.45, 1.8, 0, 1.25, 1.2);
    B.box('paint2', 2.36, 0.09, 1.86, 0, 2.0, 1.2);
    B.box('glass', 2.0, 0.62, 0.05, 0, 1.56, 2.11, -0.08);
    B.box('glass', 1.4, 0.45, 0.04, 0, 1.6, 0.29);
    // snorkel & exhaust
    B.cyl('dark', 0.09, 1.75, -1.24, 1.7, 2.0, 'y', 8);
    B.box('dark', 0.22, 0.18, 0.3, -1.24, 2.62, 2.05);
    B.cyl('metal', 0.07, 1.6, 1.2, 1.55, 1.0, 'y', 8);
    // tank & toolbox
    B.cyl('metal', 0.28, 1.0, 1.05, 0.08, 1.25, 'z', 12);
    B.box('dark', 0.5, 0.5, 0.9, -1.0, 0.1, 1.25);
    // spare wheel behind the cab and headboard
    B.cyl('dark', 0.55, 0.38, 0, 1.25, 0.08, 'z', 18);
    B.cyl('rim', 0.3, 0.4, 0, 1.25, 0.08, 'z', 12);
    B.box('dark', 2.36, 0.08, 0.08, 0, 1.9, -0.12);
    B.box('dark', 2.36, 0.08, 0.08, 0, 1.25, -0.12);
    // bed floor
    B.box('wood', 2.4, 0.14, 4.25, 0, 0.48, -2.1);
    B.box('dark', 2.4, 0.2, 0.12, 0, 0.42, -4.2);
    // axles
    for (const z of [2.75, -0.95, -2.45]) {
      B.cyl('dark', 0.09, 1.7, 0, -0.27, z, 'x', 8);
      B.add('dark', new THREE.SphereGeometry(0.22, 10, 8), 0, -0.3, z);
    }
  }

  function logs(spec) {
    const g = new THREE.Group();
    const bark = DR.barkTexture();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: bark, roughness: 0.95 });
    const endMat = new THREE.MeshStandardMaterial({ color: 0xc9a77a, roughness: 0.9 });
    const rr = 0.27,
      len = 4.3;
    const geo = new THREE.CylinderGeometry(rr, rr * 1.06, len, 12, 1, true);
    geo.rotateX(Math.PI / 2);
    const cap = new THREE.CircleGeometry(rr, 12);
    const spots = [[-0.81, 0], [-0.27, 0], [0.27, 0], [0.81, 0], [-0.54, 1], [0, 1], [0.54, 1]];
    for (const [x, row] of spots) {
      const y = 0.55 + rr + row * 0.47;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, -2.1);
      m.castShadow = true;
      g.add(m);
      for (const s of [1, -1]) {
        const c = new THREE.Mesh(cap, endMat);
        c.position.set(x, y, -2.1 + (s * len) / 2);
        c.rotation.y = s > 0 ? 0 : Math.PI;
        g.add(c);
      }
    }
    g.visible = false;
    return g;
  }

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

  DR.buildVehicleModel = function (spec) {
    const group = new THREE.Group();
    const U = {
      mud: { value: 0.1 },
      lo: { value: -0.6 },
      hi: { value: spec.id === 'bison' ? 2.2 : 1.4 },
      col: { value: DR.col(0x3b2e21) },
    };
    const mats = spec.id === 'bison' ? makeMats(0x5d683b, 0x4e5832, U) : makeMats(0xc4692f, 0xd9d3c4, U);
    const B = new Builder();
    if (spec.id === 'bison') bison(B);
    else marten(B);
    B.build(group, mats);
    // wheels
    const { tireG, rimG } = wheelGeos(spec.wheelR, spec.wheelW);
    const tireMat = mats.tire.clone();
    const rimMat = mats.rim.clone();
    const WU = { mud: U.mud, lo: { value: -spec.wheelR }, hi: { value: spec.wheelR }, col: U.col };
    DR.mudify(tireMat, WU, 1.8);
    DR.mudify(rimMat, WU, 1.5);
    const wheels = [];
    for (let i = 0; i < spec.axles.length * 2; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.order = 'YXZ';
      const t = new THREE.Mesh(tireG, tireMat);
      const rm = new THREE.Mesh(rimG, rimMat);
      t.castShadow = rm.castShadow = true;
      pivot.add(t, rm);
      group.add(pivot);
      wheels.push(pivot);
    }
    const cargo = spec.cargo ? logs(spec) : null;
    if (cargo) group.add(cargo);
    return { group, wheels, mats, U, cargo };
  };
})();
