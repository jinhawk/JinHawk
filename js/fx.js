/* Deep Rut — particles (mud, water, exhaust), winch rope, synthesized engine audio */
(function () {
  'use strict';
  const DR = window.DR;

  // Four irregular mud splats in a 2x2 atlas: a ragged lump with satellite drops and specks,
  // grain in the colour channels, a crisp mask in alpha. Drawn once.
  let splatTex = null;
  function mudSplats() {
    if (splatTex) return splatTex;
    const S = 256,
      T = 128;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d');
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let t = 0; t < 4; t++) {
      const ox = (t % 2) * T + T / 2,
        oy = Math.floor(t / 2) * T + T / 2;
      c.fillStyle = '#fff';
      // main lump: a jagged ring of points
      c.beginPath();
      const n = 16 + ((rnd() * 6) | 0);
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = T * (0.24 + rnd() * 0.15 + (i % 3 === 0 ? rnd() * 0.08 : 0));
        const x = ox + Math.cos(a) * r,
          y = oy + Math.sin(a) * r * (0.75 + t * 0.06);
        if (i === 0) c.moveTo(x, y);
        else c.quadraticCurveTo(ox + Math.cos(a - 0.15) * r * 1.12, oy + Math.sin(a - 0.15) * r * 0.95, x, y);
      }
      c.fill();
      // drops and specks thrown off the lump
      for (let i = 0; i < 9; i++) {
        const a = rnd() * Math.PI * 2,
          d = T * (0.3 + rnd() * 0.16),
          r = T * (0.015 + rnd() * 0.045);
        c.beginPath();
        c.arc(ox + Math.cos(a) * d, oy + Math.sin(a) * d, r, 0, Math.PI * 2);
        c.fill();
      }
    }
    // grain: darker pits and lighter crumbs inside the shapes (alpha kept)
    const img = c.getImageData(0, 0, S, S),
      d = img.data;
    for (let i = 0; i < S * S; i++) {
      const x = i % S,
        y = (i / S) | 0;
      const g = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(y * 0.7) * 2) * Math.cos(y * 1.1 + x * 0.3)) * (0.75 + rnd() * 0.25);
      const v = Math.round(255 * Math.min(1, g));
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    }
    c.putImageData(img, 0, 0);
    splatTex = new THREE.CanvasTexture(cv);
    splatTex.colorSpace = THREE.NoColorSpace;
    return splatTex;
  }

  class Particles {
    constructor(scene, n) {
      this.n = n;
      this.pos = new Float32Array(n * 3);
      this.vel = new Float32Array(n * 3);
      this.col = new Float32Array(n * 4);
      this.size = new Float32Array(n);
      this.life = new Float32Array(n);
      this.max = new Float32Array(n);
      this.grow = new Float32Array(n);
      this.drag = new Float32Array(n);
      this.grav = new Float32Array(n);
      this.baseA = new Float32Array(n);
      this.seed = new Float32Array(n);
      this.next = 0;
      for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -999;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('col', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('seed', new THREE.BufferAttribute(this.seed, 1).setUsage(THREE.DynamicDrawUsage));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(256, 30, 256), 1000);
      this.mat = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 400 }, uSplat: { value: null } }]),
        vertexShader: `attribute float size; attribute vec4 col; attribute float seed; varying vec4 vCol; varying float vSeed; uniform float uScale;
          #include <fog_pars_vertex>
          void main(){ vCol = col; vSeed = seed; vec4 mvPosition = modelViewMatrix*vec4(position,1.0);
            gl_PointSize = size*uScale/max(0.1,-mvPosition.z); gl_Position = projectionMatrix*mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `varying vec4 vCol; varying float vSeed; uniform sampler2D uSplat;
          #include <fog_pars_fragment>
          void main(){ vec2 d = gl_PointCoord-0.5; float r = dot(d,d); if(r>0.25) discard;
            // near-opaque particles are mud: a splat from the atlas, turned to its own angle, with
            // a wet highlight on the side facing up; the rest are soft puffs of spray and smoke
            float hard = step(0.88, vCol.a);
            float ang = vSeed * 43.98;
            vec2 rd = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * d;
            vec2 tile = vec2(mod(floor(vSeed * 4.0), 2.0), floor(mod(vSeed * 4.0, 4.0) / 2.0)) * 0.5;
            vec4 sp = texture2D(uSplat, tile + (rd + 0.5) * 0.5);
            if (hard > 0.5 && sp.a < 0.5) discard;
            float a = mix((1.0 - r * 3.2) * mix(0.75, 1.0, sp.r), 1.0, hard);
            float lit = 1.08 - (d.x + d.y) * 0.35;
            float wetHi = hard * smoothstep(0.22, 0.05, length(d + vec2(0.12, 0.14))) * 0.35;
            vec3 c = vCol.rgb * mix(1.0, lit * (0.75 + 0.35 * sp.r), hard) + wetHi;
            gl_FragColor = vec4(c, vCol.a * a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        fog: true,
      });
      this.mat.uniforms.uSplat.value = mudSplats();
      this.points = new THREE.Points(g, this.mat);
      this.points.frustumCulled = false;
      this.points.renderOrder = 2;
      scene.add(this.points);
      this.c = new THREE.Color();
    }
    emit(x, y, z, vx, vy, vz, hex, a, size, life, opt) {
      const i = this.next;
      this.next = (this.next + 1) % this.n;
      const o = i * 3;
      this.pos[o] = x;
      this.pos[o + 1] = y;
      this.pos[o + 2] = z;
      this.vel[o] = vx;
      this.vel[o + 1] = vy;
      this.vel[o + 2] = vz;
      this.c.set(hex);
      this.col[i * 4] = this.c.r;
      this.col[i * 4 + 1] = this.c.g;
      this.col[i * 4 + 2] = this.c.b;
      this.col[i * 4 + 3] = a;
      this.baseA[i] = a;
      this.size[i] = size;
      this.life[i] = life;
      this.max[i] = life;
      this.grow[i] = opt && opt.grow ? opt.grow : 0;
      this.drag[i] = opt && opt.drag ? opt.drag : 0.4;
      this.grav[i] = opt && opt.grav !== undefined ? opt.grav : 9;
      this.seed[i] = Math.random();
    }
    update(dt, T) {
      const P = this.pos,
        V = this.vel;
      for (let i = 0; i < this.n; i++) {
        if (this.life[i] <= 0) continue;
        this.life[i] -= dt;
        const o = i * 3;
        if (this.life[i] <= 0) {
          P[o + 1] = -999;
          continue;
        }
        const dr = 1 / (1 + this.drag[i] * dt);
        V[o] *= dr;
        V[o + 1] = V[o + 1] * dr - this.grav[i] * dt;
        V[o + 2] *= dr;
        P[o] += V[o] * dt;
        P[o + 1] += V[o + 1] * dt;
        P[o + 2] += V[o + 2] * dt;
        if (this.grav[i] > 0 && T) {
          const h = T.height(P[o], P[o + 2]);
          if (P[o + 1] < h) {
            P[o + 1] = h + 0.02;
            V[o] = V[o + 1] = V[o + 2] = 0;
            this.life[i] = Math.min(this.life[i], 0.35);
          }
        }
        this.size[i] += this.grow[i] * dt;
        const t = this.life[i] / this.max[i];
        this.col[i * 4 + 3] = this.baseA[i] * Math.min(1, t * 3);
      }
      const g = this.points.geometry;
      g.attributes.position.needsUpdate = true;
      g.attributes.col.needsUpdate = true;
      g.attributes.size.needsUpdate = true;
      g.attributes.seed.needsUpdate = true;
    }
  }
  DR.Particles = Particles;

  // Lumps of mud: lit, tumbling 3D clods thrown by the tyres. When one lands it flattens into a
  // wet splat stuck to the ground, sinks a little and fades. Wet mud is glossy, so they catch
  // the sky and the sun like the real thing.
  function clodGeo() {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const P = g.attributes.position;
    const n = DR.makeNoise(611);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        y = P.getY(i),
        z = P.getZ(i);
      const d = 0.82 + n(x * 1.7 + 3, z * 1.7 + y * 1.3) * 0.32 + n(x * 4, y * 4 + z) * 0.08;
      P.setXYZ(i, x * d * 1.15, y * d * 0.85, z * d);
    }
    g.computeVertexNormals();
    // smooth shading across the icosphere's split vertices
    const N = g.attributes.normal,
      acc = new Map(),
      key = (i) => `${Math.round(P.getX(i) * 1e3)},${Math.round(P.getY(i) * 1e3)},${Math.round(P.getZ(i) * 1e3)}`;
    for (let i = 0; i < P.count; i++) {
      const k = key(i),
        a = acc.get(k) || [0, 0, 0];
      a[0] += N.getX(i);
      a[1] += N.getY(i);
      a[2] += N.getZ(i);
      acc.set(k, a);
    }
    for (let i = 0; i < P.count; i++) {
      const a = acc.get(key(i)),
        l = Math.hypot(a[0], a[1], a[2]) || 1;
      N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l);
    }
    return g;
  }
  class MudClods {
    constructor(scene, n, W) {
      this.n = n;
      this.W = W;
      this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0, envMapIntensity: 0.8 });
      this.mesh = new THREE.InstancedMesh(clodGeo(), this.mat, n);
      this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      this.mesh.frustumCulled = false;
      this.mesh.receiveShadow = true;
      this.p = new Float32Array(n * 3);
      this.v = new Float32Array(n * 3);
      this.r = new Float32Array(n * 3);
      this.w = new Float32Array(n * 3);
      this.nrm = new Float32Array(n * 3);
      this.sz = new Float32Array(n);
      this.life = new Float32Array(n);
      this.st = new Uint8Array(n);
      this.next = 0;
      this.live = 0;
      this.m = new THREE.Matrix4();
      this.q = new THREE.Quaternion();
      this.e = new THREE.Euler();
      this.vp = new THREE.Vector3();
      this.vs = new THREE.Vector3();
      this.vn = new THREE.Vector3();
      this.up = new THREE.Vector3(0, 1, 0);
      this.q2 = new THREE.Quaternion();
      this.c = new THREE.Color();
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, zero);
      scene.add(this.mesh);
    }
    emit(x, y, z, vx, vy, vz, size, hex) {
      const i = this.next;
      this.next = (this.next + 1) % this.n;
      const o = i * 3;
      this.p[o] = x;
      this.p[o + 1] = y;
      this.p[o + 2] = z;
      this.v[o] = vx;
      this.v[o + 1] = vy;
      this.v[o + 2] = vz;
      for (let k = 0; k < 3; k++) {
        this.r[o + k] = Math.random() * 6.28;
        this.w[o + k] = (Math.random() - 0.5) * 22;
      }
      this.sz[i] = size;
      this.life[i] = 4;
      this.st[i] = 1;
      // a little variation: wetter and darker, or drier and lighter
      this.c.set(hex).multiplyScalar(0.85 + Math.random() * 0.3);
      this.mesh.setColorAt(i, this.c);
      this.mesh.instanceColor.needsUpdate = true;
    }
    update(dt, T) {
      const W = this.W;
      let any = 0;
      for (let i = 0; i < this.n; i++) {
        const st = this.st[i];
        if (!st) continue;
        const o = i * 3;
        const P = this.p,
          V = this.v;
        let s = this.sz[i];
        if (st === 1) {
          // flying: gravity, a little air drag, tumbling
          const dr = 1 / (1 + 0.25 * dt);
          V[o] *= dr;
          V[o + 1] = V[o + 1] * dr - 9.8 * dt;
          V[o + 2] *= dr;
          P[o] += V[o] * dt;
          P[o + 1] += V[o + 1] * dt;
          P[o + 2] += V[o + 2] * dt;
          for (let k = 0; k < 3; k++) this.r[o + k] += this.w[o + k] * dt;
          this.life[i] -= dt;
          const h = T.height(P[o], P[o + 2]);
          if (P[o + 1] - s * 0.4 < h) {
            const wl = W ? W.waterAt(P[o], P[o + 2]) : -1e9;
            if (h < wl - 0.02 || this.life[i] <= 0) {
              this.kill(i);
              continue;
            }
            // splat: flattened onto the ground, lying along the slope
            this.st[i] = 2;
            T.normal(P[o], P[o + 2], this.vn);
            this.nrm[o] = this.vn.x;
            this.nrm[o + 1] = this.vn.y;
            this.nrm[o + 2] = this.vn.z;
            P[o + 1] = h + s * 0.12;
            this.r[o + 1] = Math.random() * 6.28;
            this.life[i] = 7 + Math.random() * 12;
            this.sz[i] = s *= 1.25;
          }
          this.e.set(this.r[o], this.r[o + 1], this.r[o + 2]);
          this.q.setFromEuler(this.e);
          this.vs.set(s, s * 0.85, s);
        } else {
          // stuck: sinks into the ground and fades away
          this.life[i] -= dt;
          if (this.life[i] <= 0) {
            this.kill(i);
            continue;
          }
          P[o + 1] -= dt * 0.004;
          this.vn.set(this.nrm[o], this.nrm[o + 1], this.nrm[o + 2]);
          this.q.setFromUnitVectors(this.up, this.vn);
          this.e.set(0, this.r[o + 1], 0);
          this.q.multiply(this.q2.setFromEuler(this.e));
          const f = Math.min(1, this.life[i] / 2);
          this.vs.set(s * f, s * 0.22 * f, s * 0.9 * f);
        }
        this.vp.set(P[o], P[o + 1], P[o + 2]);
        this.m.compose(this.vp, this.q, this.vs);
        this.mesh.setMatrixAt(i, this.m);
        any = 1;
      }
      if (any || this.live) this.mesh.instanceMatrix.needsUpdate = true;
      this.live = any;
    }
    kill(i) {
      this.st[i] = 0;
      this.m.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(i, this.m);
    }
  }
  DR.MudClods = MudClods;

  // Tyre tracks: a ribbon laid behind every wheel with its tread pattern pressed in, coloured by
  // the ground under it (dark and wet in mud, crushed green on grass, sandy grooves in sand, packed
  // white in snow). Rock only shows rubber when a tyre spins. Old marks fade away.
  const TREADS = { mt: 0, at: 1, ag: 2, ball: 3 };
  function treadTexture() {
    const W = 512,
      H = 256;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');
    x.clearRect(0, 0, W, H);
    for (let s = 0; s < 4; s++) {
      const x0 = s * 128;
      // the whole footprint is pressed a little, the lugs much more
      x.fillStyle = 'rgba(255,255,255,0.42)';
      x.fillRect(x0 + 5, 0, 118, H);
      x.fillStyle = '#fff';
      if (s === 0) {
        // mud-terrain: deep chevrons
        for (let y = -40; y < H + 40; y += 32)
          for (const sd of [-1, 1]) {
            x.beginPath();
            const cx = x0 + 64;
            x.moveTo(cx + sd * 4, y);
            x.lineTo(cx + sd * 58, y + 15);
            x.lineTo(cx + sd * 58, y + 28);
            x.lineTo(cx + sd * 4, y + 13);
            x.closePath();
            x.fill();
          }
      } else if (s === 1) {
        // all-terrain: staggered blocks with sipes
        for (let y = 0; y < H; y += 21)
          for (let i = 0; i < 4; i++) {
            const o = (Math.floor(y / 21) % 2) * 12;
            x.fillRect(x0 + 8 + i * 29 + o, y + 3, 21, 14);
          }
      } else if (s === 2) {
        // tractor: long diagonal bars
        for (let y = -64; y < H + 64; y += 42)
          for (const sd of [-1, 1]) {
            x.save();
            x.translate(x0 + 64, y + (sd > 0 ? 0 : 21));
            x.rotate(sd * 0.6);
            x.fillRect(sd > 0 ? 2 : -60, -7, 58, 14);
            x.restore();
          }
      } else {
        // balloon tyres: shallow ribs
        for (let y = 0; y < H; y += 11) x.fillRect(x0 + 10, y, 108, 5);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  class TyreTracks {
    constructor(scene, n) {
      this.n = n;
      this.pos = new Float32Array(n * 12);
      this.col = new Float32Array(n * 16);
      this.uv = new Float32Array(n * 8);
      this.birth = new Float32Array(n).fill(-1e9);
      this.base = new Float32Array(n);
      const idx = new Uint32Array(n * 6);
      for (let i = 0; i < n; i++) {
        const v = i * 4,
          o = i * 6;
        idx[o] = v;
        idx[o + 1] = v + 2;
        idx[o + 2] = v + 1;
        idx[o + 3] = v + 1;
        idx[o + 4] = v + 2;
        idx[o + 5] = v + 3;
      }
      for (let i = 0; i < n * 12; i += 3) this.pos[i + 1] = -999;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(384, 40, 384), 2000);
      this.mat = new THREE.MeshLambertMaterial({ map: treadTexture(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
      this.mesh = new THREE.Mesh(g, this.mat);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 1;
      this.mesh.receiveShadow = true;
      scene.add(this.mesh);
      this.next = 0;
      this.time = 0;
      this.fadeT = 0;
      this.dirty = false;
    }
    // the colour and strength a tyre leaves on each kind of ground (linear rgb, alpha)
    markFor(w) {
      const M = DR.MAT;
      if (w.water) return null;
      switch (w.mat) {
        case M.MUD:
        case M.DEEP:
          return [0.045, 0.034, 0.024, 0.88];
        case M.DIRT:
          return [0.12, 0.085, 0.055, 0.62];
        case M.GRASS:
        case M.MOSS:
          return [0.05, 0.065, 0.025, 0.55];
        case M.SAND:
          return [0.36, 0.22, 0.12, 0.55];
        case M.SNOW:
          return [0.52, 0.56, 0.6, 0.65];
        case M.GRAVEL:
          return [0.09, 0.08, 0.065, 0.3];
        default:
          return Math.abs(w.slip) > 2.5 ? [0.02, 0.02, 0.02, 0.35] : null;
      }
    }
    lay(w, style, T) {
      const mk = this.markFor(w);
      const half = (w.wid || 0.3) * 0.5;
      const cx = w.cp.x,
        cz = w.cp.z;
      const sx = w.side.x,
        sz = w.side.z;
      const t = w._tk || (w._tk = { lx: 0, ly: 0, lz: 0, rx: 0, ry: 0, rz: 0, cx: 0, cz: 0, d: 0, on: false });
      const lx = cx + sx * half,
        lz = cz + sz * half,
        rx = cx - sx * half,
        rz = cz - sz * half;
      const moved = Math.hypot(cx - t.cx, cz - t.cz);
      if (!t.on || moved > 3 || !mk) {
        t.on = !!mk;
        t.lx = lx;
        t.lz = lz;
        t.rx = rx;
        t.rz = rz;
        t.ly = T.height(lx, lz) + 0.025;
        t.ry = T.height(rx, rz) + 0.025;
        t.cx = cx;
        t.cz = cz;
        return;
      }
      if (moved < 0.22) return;
      const ly = T.height(lx, lz) + 0.025,
        ry = T.height(rx, rz) + 0.025;
      const i = this.next;
      this.next = (this.next + 1) % this.n;
      const P = this.pos,
        o = i * 12;
      P[o] = t.lx;
      P[o + 1] = t.ly;
      P[o + 2] = t.lz;
      P[o + 3] = t.rx;
      P[o + 4] = t.ry;
      P[o + 5] = t.rz;
      P[o + 6] = lx;
      P[o + 7] = ly;
      P[o + 8] = lz;
      P[o + 9] = rx;
      P[o + 10] = ry;
      P[o + 11] = rz;
      const u0 = (style * 128 + 5) / 512,
        u1 = (style * 128 + 123) / 512;
      const v0 = t.d / 1.7;
      t.d += moved;
      const v1 = t.d / 1.7;
      const U = this.uv,
        q = i * 8;
      U[q] = u0;
      U[q + 1] = v0;
      U[q + 2] = u1;
      U[q + 3] = v0;
      U[q + 4] = u0;
      U[q + 5] = v1;
      U[q + 6] = u1;
      U[q + 7] = v1;
      // a heavily loaded or spinning tyre presses deeper and darker
      const k = Math.min(1, mk[3] * (0.85 + Math.min(0.3, Math.abs(w.slip) * 0.06)));
      const C = this.col,
        c = i * 16;
      for (let j = 0; j < 4; j++) {
        C[c + j * 4] = mk[0];
        C[c + j * 4 + 1] = mk[1];
        C[c + j * 4 + 2] = mk[2];
        C[c + j * 4 + 3] = k;
      }
      this.birth[i] = this.time;
      this.base[i] = k;
      t.lx = lx;
      t.ly = ly;
      t.lz = lz;
      t.rx = rx;
      t.ry = ry;
      t.rz = rz;
      t.cx = cx;
      t.cz = cz;
      this.dirty = true;
    }
    update(dt) {
      this.time += dt;
      this.fadeT -= dt;
      if (this.fadeT <= 0) {
        // marks fade over a few minutes
        this.fadeT = 0.5;
        const C = this.col;
        for (let i = 0; i < this.n; i++) {
          const age = this.time - this.birth[i];
          if (age > 400) continue;
          const a = this.base[i] * (1 - DR.smooth(150, 380, age));
          for (let j = 0; j < 4; j++) C[i * 16 + j * 4 + 3] = a;
        }
        this.dirty = true;
      }
      if (this.dirty) {
        const g = this.mesh.geometry;
        g.attributes.position.needsUpdate = true;
        g.attributes.color.needsUpdate = true;
        g.attributes.uv.needsUpdate = true;
        this.dirty = false;
      }
    }
  }
  TyreTracks.TREADS = TREADS;
  DR.TyreTracks = TyreTracks;

  // the tow strap: orange webbing between two recovery points, sagging when slack
  class Strap {
    constructor(scene) {
      const g = new THREE.BoxGeometry(1, 0.012, 0.075);
      g.translate(0.5, 0, 0);
      const m = new THREE.MeshStandardMaterial({ color: 0xe0a020, roughness: 0.75 });
      this.segs = [];
      for (let i = 0; i < 12; i++) {
        const sg = new THREE.Mesh(g, m);
        sg.visible = false;
        sg.castShadow = true;
        scene.add(sg);
        this.segs.push(sg);
      }
      this.pts = Array.from({ length: 13 }, () => new THREE.Vector3());
      this.a = new THREE.Vector3();
      this.b = new THREE.Vector3();
      this.d = new THREE.Vector3();
      this.x = new THREE.Vector3(1, 0, 0);
    }
    update(fleet) {
      const v = fleet.find((o) => o.tow);
      if (!v) {
        for (const sg of this.segs) sg.visible = false;
        return;
      }
      const tw = v.tow;
      v.toWorld(tw.a, this.a);
      tw.veh.toWorld(tw.b, this.b);
      const dist = this.a.distanceTo(this.b);
      const sag = Math.max(0, tw.len - dist) * 0.5 + 0.03;
      const n = this.segs.length;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        this.pts[i].lerpVectors(this.a, this.b, t);
        this.pts[i].y -= sag * 4 * t * (1 - t);
      }
      for (let i = 0; i < n; i++) {
        const sg = this.segs[i];
        this.d.subVectors(this.pts[i + 1], this.pts[i]);
        const L = this.d.length() || 1e-3;
        sg.position.copy(this.pts[i]);
        sg.quaternion.setFromUnitVectors(this.x, this.d.divideScalar(L));
        sg.scale.set(L, 1, 1);
        sg.visible = true;
      }
    }
  }
  DR.Strap = Strap;

  class Rope {
    constructor(scene) {
      const g = new THREE.CylinderGeometry(0.03, 0.03, 1, 6, 1, true);
      g.translate(0, 0.5, 0);
      this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.5, metalness: 0.6 }));
      this.mesh.visible = false;
      this.mesh.castShadow = true;
      this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 16), new THREE.MeshStandardMaterial({ color: 0xffb35c, emissive: 0x5a3000 }));
      this.ring.rotation.x = Math.PI / 2;
      this.ring.visible = false;
      this.hint = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 20), new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.8 }));
      this.hint.rotation.x = Math.PI / 2;
      this.hint.visible = false;
      scene.add(this.mesh, this.ring, this.hint);
      this.a = new THREE.Vector3();
      this.b = new THREE.Vector3();
      this.up = new THREE.Vector3(0, 1, 0);
    }
    update(v, hintAnchor, t) {
      if (v && v.winch) {
        const w = v.winch;
        v.toWorld(v.spec.winch.pt, this.a);
        v.winchAnchor(this.b);
        const d = this.b.clone().sub(this.a);
        const L = d.length();
        // slack rope sags a little
        this.mesh.position.copy(this.a);
        this.mesh.scale.set(1, L, 1);
        this.mesh.quaternion.setFromUnitVectors(this.up, d.normalize());
        this.mesh.visible = true;
        this.ring.position.copy(this.b);
        const r = w.anchor && w.anchor.r ? w.anchor.r : 0.3;
        this.ring.scale.setScalar((r + 0.05) / 0.4);
        // the ring marks trees; a hook on a truck needs no ring
        this.ring.visible = !w.veh;
      } else {
        this.mesh.visible = false;
        this.ring.visible = false;
      }
      if (hintAnchor && !(v && v.winch)) {
        this.hint.visible = true;
        this.hint.position.set(hintAnchor.x, (hintAnchor.tree ? hintAnchor.tree.y : hintAnchor.y) + 1.0 + Math.sin(t * 4) * 0.1, hintAnchor.z);
        this.hint.scale.setScalar((hintAnchor.r + 0.2) / 0.55);
      } else this.hint.visible = false;
    }
  }
  DR.Rope = Rope;

  // Debris from smashed props: planks, posts and rails, drums, saplings. Each piece flies, spins,
  // bounces and slides on the terrain, settles, and after a while sinks away. One instanced mesh
  // per shape, scaled per piece.
  class Debris {
    constructor(scene, n) {
      this.n = n;
      const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const mk = (geo) => {
        const im = new THREE.InstancedMesh(geo, mat, n);
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const z = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < n; i++) {
          im.setMatrixAt(i, z);
          im.setColorAt(i, new THREE.Color(1, 1, 1));
        }
        im.castShadow = true;
        im.frustumCulled = false;
        scene.add(im);
        return { im, free: Array.from({ length: n }, (_, i) => n - 1 - i) };
      };
      this.shapes = { box: mk(new THREE.BoxGeometry(1, 1, 1)), cyl: mk(new THREE.CylinderGeometry(0.5, 0.5, 1, 12)), cone: mk(new THREE.ConeGeometry(0.5, 1, 8)) };
      this.items = [];
      this.m = new THREE.Matrix4();
      this.dq = new THREE.Quaternion();
      this.ax = new THREE.Vector3();
    }
    spawn(shape, x, y, z, sx, sy, sz, hex, vx, vy, vz, wx, wy, wz, yaw) {
      const S = this.shapes[shape];
      if (!S || !S.free.length) return;
      const i = S.free.pop();
      S.im.setColorAt(i, new THREE.Color(hex));
      S.im.instanceColor.needsUpdate = true;
      this.items.push({
        S,
        i,
        p: new THREE.Vector3(x, y, z),
        q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw || 0),
        v: new THREE.Vector3(vx, vy, vz),
        w: new THREE.Vector3(wx, wy, wz),
        s: new THREE.Vector3(sx, sy, sz),
        r: Math.max(sx, sy, sz) * 0.35,
        life: 32,
        rest: 0,
      });
    }
    update(dt, T) {
      const m = this.m,
        dq = this.dq,
        ax = this.ax;
      for (let k = this.items.length - 1; k >= 0; k--) {
        const it = this.items[k];
        it.life -= dt;
        if (it.life <= 0) {
          it.S.im.setMatrixAt(it.i, m.makeScale(0, 0, 0));
          it.S.im.instanceMatrix.needsUpdate = true;
          it.S.free.push(it.i);
          this.items.splice(k, 1);
          continue;
        }
        if (it.rest < 1) {
          it.v.y -= 9.81 * dt;
          it.p.addScaledVector(it.v, dt);
          const wl = it.w.length();
          if (wl > 1e-3) {
            dq.setFromAxisAngle(ax.copy(it.w).divideScalar(wl), wl * dt);
            it.q.premultiply(dq);
          }
          const g = T.height(it.p.x, it.p.z) + it.r;
          if (it.p.y < g) {
            it.p.y = g;
            if (it.v.y < 0) it.v.y *= -0.28;
            it.v.x *= 0.6;
            it.v.z *= 0.6;
            it.w.multiplyScalar(0.55);
            if (it.v.lengthSq() < 0.15 && it.w.lengthSq() < 0.5) it.rest += dt * 3;
          }
        }
        // the last seconds: sink into the ground
        const sink = it.life < 3 ? (3 - it.life) * 0.25 : 0;
        m.compose(ax.set(it.p.x, it.p.y - sink, it.p.z), it.q, it.s);
        it.S.im.setMatrixAt(it.i, m);
        it.S.im.instanceMatrix.needsUpdate = true;
      }
    }
  }
  DR.Debris = Debris;

  // Synthesised sound: engines, gear shifts, air brakes, suspension clunks and rattles, gravel crunch,
  // sand hiss, mud squelch, tyre hum, water, winch, rain and a reverse beeper on the big trucks.
  //
  // Every truck has its own engine. The engine voice is one oscillator running at the engine-cycle rate
  // (two crank turns) whose waveform holds an exhaust pulse at each firing angle of the cylinder layout,
  // so a V-twin lopes, a cross-plane V8 burbles and a straight six hums, each in its own rhythm.
  // That pulse train is driven into a soft clipper (harder under load), through a lowpass that opens
  // with throttle, and through the exhaust's own resonances, which sit at fixed pitches.
  // Noise chopped by the same pulses gives the exhaust roar, the intake growl and the diesel clatter.
  //   layout: cylinder layout (LAYOUTS); vee: loudness of the far bank of a V; pw: exhaust pulse width
  //   in crank degrees; spread/jit: cylinder-to-cylinder differences; idle/red: rpm range;
  //   res: exhaust resonances [Hz, Q, level]; lp: lowpass range [closed, open] in Hz; drive: clipper
  //   drive [off load, full load]; roar: exhaust noise; intake: [Hz, level] induction growl; clat:
  //   injector clatter; turbo: whistle level and tw its top pitch; flutter: compressor surge on lift
  //   instead of a blow-off hiss; pops: overrun crackle and rev limiter; whine: gearbox; fan: air-cooling
  //   fan; sub: low rumble; rough: combustion unsteadiness; hunt: idle governor hunting; jake: engine
  //   brake bark; cvt: belt whine; horn: [Hz...] and whether it is an air horn.
  DR.ENGINE_SOUND = {
    // side-by-side buggy: a high-revving 90-degree V-twin on a belt CVT, raspy open pipe
    otter: { layout: 'v2', vee: 0.92, pw: 44, spread: 0.05, jit: 2, idle: 1250, red: 8200, res: [[150, 1.6, 0.45], [470, 3, 0.55], [1300, 2.2, 0.3]], lp: [900, 5000], drive: [0.9, 2.3], roar: 1.25, intake: [1500, 0.9], clat: 0, turbo: 0, tw: 0, flutter: 0, pops: 1, whine: 0.35, fan: 0, sub: 0.35, rough: 0.12, hunt: 0, jake: false, cvt: 1, gain: 1.0, horn: [600, 720], air: false, susp: 'coil' },
    // the Hare: a petrol cross-plane V8, deep burble through the muffler, crackle on the overrun
    hare: { layout: 'v8', vee: 0.5, pw: 56, spread: 0.08, jit: 2, idle: 720, red: 5600, res: [[92, 1.4, 0.9], [235, 2.4, 0.5], [640, 2, 0.18]], lp: [650, 3200], drive: [1.0, 2.1], roar: 1.1, intake: [880, 0.7], clat: 0, turbo: 0, tw: 0, flutter: 0, pops: 0.45, whine: 0.45, fan: 0, sub: 0.65, rough: 0.1, hunt: 0, jake: false, cvt: 0, gain: 0.95, horn: [430, 520], air: false, susp: 'coil' },
    // light truck: a four-cylinder turbo diesel, clattery at idle, a busy whistle when it pulls
    badger: { layout: 'i4', vee: 1, pw: 72, spread: 0.1, jit: 2, idle: 760, red: 3600, res: [[125, 1.5, 0.6], [380, 2.2, 0.35], [1500, 1.6, 0.15]], lp: [480, 2000], drive: [1.1, 1.8], roar: 1.0, intake: [0, 0], clat: 1.1, turbo: 0.85, tw: 5600, flutter: 1, pops: 0, whine: 0.7, fan: 0, sub: 0.5, rough: 0.06, hunt: 0.6, jake: false, cvt: 0, gain: 1.0, horn: [300, 380], air: false, susp: 'leaf' },
    // forestry tractor: an air-cooled five-cylinder diesel with a vertical stack and a howling fan
    beaver: { layout: 'i5', vee: 1, pw: 80, spread: 0.18, jit: 4, idle: 620, red: 2350, res: [[80, 1.2, 0.7], [205, 6, 0.65], [820, 2, 0.2]], lp: [420, 1700], drive: [1.2, 1.9], roar: 0.9, intake: [0, 0], clat: 1.5, turbo: 0.3, tw: 3400, flutter: 0, pops: 0, whine: 0.4, fan: 1, sub: 0.6, rough: 0.16, hunt: 1, jake: false, cvt: 0, gain: 1.05, horn: [260], air: false, susp: 'leaf' },
    // logger: a big straight-six turbo diesel, smooth and deep, with an engine brake
    moose: { layout: 'i6', vee: 1, pw: 66, spread: 0.07, jit: 1.5, idle: 600, red: 2500, res: [[72, 1.3, 0.8], [175, 2, 0.4], [560, 2, 0.15]], lp: [380, 1700], drive: [1.1, 1.7], roar: 1.1, intake: [0, 0], clat: 1.2, turbo: 1.1, tw: 4300, flutter: 1, pops: 0, whine: 0.8, fan: 0, sub: 0.7, rough: 0.05, hunt: 0.5, jake: true, cvt: 0, gain: 1.1, horn: [185, 233, 277], air: true, susp: 'leaf' },
    // hauler: a V8 diesel, an uneven throb under a huge turbo, with an engine brake
    bear: { layout: 'v8', vee: 0.72, pw: 70, spread: 0.08, jit: 2, idle: 540, red: 2200, res: [[58, 1.2, 0.9], [145, 1.8, 0.5], [470, 2, 0.15]], lp: [340, 1600], drive: [1.2, 1.8], roar: 1.3, intake: [0, 0], clat: 1.3, turbo: 1.7, tw: 3700, flutter: 1, pops: 0, whine: 1, fan: 0, sub: 0.9, rough: 0.07, hunt: 0.5, jake: true, cvt: 0, gain: 1.2, horn: [156, 196, 233], air: true, susp: 'leaf' },
  };
  // firing angles over one engine cycle (720 degrees of crank) and the bank each pulse leaves from.
  // sub: the cycle harmonic the rumble oscillator sits on.
  const LAYOUTS = {
    v2: { sub: 1, fire: [[0, 0], [270, 1]] },
    i4: { sub: 2, fire: [[0, 0], [180, 0], [360, 0], [540, 0]] },
    i5: { sub: 5, fire: [[0, 0], [144, 0], [288, 0], [432, 0], [576, 0]] },
    i6: { sub: 3, fire: [[0, 0], [120, 0], [240, 0], [360, 0], [480, 0], [600, 0]] },
    // cross-plane V8, firing order 1-8-4-3-6-5-7-2: each bank fires unevenly, which is the burble
    v8: { sub: 4, fire: [[0, 0], [90, 1], [180, 1], [270, 0], [360, 1], [450, 0], [540, 0], [630, 1]] },
  };
  const WN = 2048,
    WCOS = new Float32Array(WN),
    WSIN = new Float32Array(WN);
  for (let i = 0; i < WN; i++) {
    WCOS[i] = Math.cos((2 * Math.PI * i) / WN);
    WSIN[i] = Math.sin((2 * Math.PI * i) / WN);
  }
  // one engine cycle as a waveform: an exhaust pulse with its rarefaction behind it at every firing,
  // each cylinder a little different (seeded per truck so it always sounds the same)
  function engineWave(ctx, id, P) {
    const K = 360,
      L = LAYOUTS[P.layout] || LAYOUTS.i6;
    let s = 7;
    for (let i = 0; i < id.length; i++) s = (s * 31 + id.charCodeAt(i)) >>> 0;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    const w = new Float32Array(WN);
    for (const [ang, bank] of L.fire) {
      const a = (bank ? P.vee : 1) * (1 + rnd() * P.spread);
      const th = ang + rnd() * P.jit;
      for (let i = 0; i < WN; i++) {
        let d = (i / WN) * 720 - th;
        if (d < 0) d += 720;
        else if (d >= 720) d -= 720;
        const u = d / P.pw;
        // blowdown: a steep pressure rise as the valve cracks open, then a decay and a rarefaction
        if (u < 0.1) w[i] += a * (u / 0.1);
        else if (u < 1) w[i] += a * Math.exp(-(u - 0.1) * 3);
        else if (u < 2.4) w[i] -= a * 0.3 * Math.sin((Math.PI * (u - 1)) / 1.4);
      }
    }
    const re = new Float32Array(K),
      im = new Float32Array(K);
    for (let k = 1; k < K; k++) {
      let c = 0,
        sn = 0;
      for (let i = 0, j = 0; i < WN; i++, j = (j + k) & (WN - 1)) {
        c += w[i] * WCOS[j];
        sn += w[i] * WSIN[j];
      }
      re[k] = (c * 2) / WN;
      im[k] = (sn * 2) / WN;
    }
    return ctx.createPeriodicWave(re, im);
  }
  // how much of each exhaust resonance sounds at idle, and how much more opens with throttle
  const RES_W = [[0.7, 0.3], [0.8, 0.2], [0.45, 0.55]];
  // tread lugs per metre of tyre and how loud the tread sings on firm ground
  const TREAD_HUM = { mt: [11, 1], at: [16, 0.45], ag: [6, 1.3], ball: [9, 0.7] };

  class Audio {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.boost = 0;
      this.lastShift = 0;
      this.lastBump = 0;
      this.lastCreak = 0;
      this.brkHeld = 0;
      this.thrPrev = 0;
      this.beepT = 0;
    }
    start() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const ctx = (this.ctx = new AC());
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        comp.connect(ctx.destination);
        const master = (this.master = ctx.createGain());
        master.gain.value = this.muted ? 0 : 0.7;
        master.connect(comp);
        // shared noise buffer
        const len = ctx.sampleRate * 2;
        const buf = (this.buf = ctx.createBuffer(1, len, ctx.sampleRate));
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const noise = () => {
          const n = ctx.createBufferSource();
          n.buffer = buf;
          n.loop = true;
          n.loopStart = Math.random();
          return n;
        };
        const filt = (type, f, q) => {
          const b = ctx.createBiquadFilter();
          b.type = type;
          b.frequency.value = f;
          b.Q.value = q || 0.7;
          return b;
        };
        const gain = (v) => {
          const g = ctx.createGain();
          g.gain.value = v || 0;
          return g;
        };
        const srcs = [];
        // engine and outside sounds pass through the cab: muffled from the driver's seat
        this.cabLP = filt('lowpass', 18000, 0.5);
        this.ext = gain(1);
        this.ext.connect(this.cabLP);
        this.cabLP.connect(master);
        // --- engine: the cycle waveform -> drive -> soft clipper -> lowpass, plus the exhaust resonances
        this.pulse = ctx.createOscillator();
        this.drive = gain(0.35);
        const shaper = ctx.createWaveShaper();
        const curve = new Float32Array(2048);
        for (let i = 0; i < 2048; i++) {
          const y = ((i / 2047) * 2 - 1) * 3;
          // a touch asymmetric, for some even-harmonic warmth
          curve[i] = y > 0 ? Math.tanh(y) : Math.tanh(y * 0.8) * 0.94;
        }
        shaper.curve = curve;
        shaper.oversample = '2x';
        this.engLP = filt('lowpass', 500, 0.9);
        this.engG = gain(0);
        this.pulse.connect(this.drive);
        this.drive.connect(shaper);
        shaper.connect(this.engLP);
        this.engLP.connect(this.engG);
        this.res = [];
        for (let i = 0; i < 3; i++) {
          const b = filt('bandpass', 200, 2),
            g = gain(0);
          shaper.connect(b);
          b.connect(g);
          g.connect(this.engG);
          this.res.push({ b, g });
        }
        this.engG.connect(this.ext);
        // the firing pulses also chop noise: amplitude modulation in step with the engine
        const am = (base, depth) => {
          const g = gain(base),
            d = gain(depth);
          this.pulse.connect(d);
          d.connect(g.gain);
          return g;
        };
        // combustion unsteadiness: a slow random wobble on the engine level
        const rl = ctx.sampleRate * 4,
          rbuf = ctx.createBuffer(1, rl, ctx.sampleRate),
          rd = rbuf.getChannelData(0);
        let a0 = 0,
          a1 = Math.random() * 2 - 1;
        const step = Math.floor(ctx.sampleRate / 9);
        for (let i = 0; i < rl; i++) {
          if (i % step === 0) {
            a0 = a1;
            a1 = i + step >= rl ? rd[0] : Math.random() * 2 - 1;
          }
          const f = (i % step) / step;
          rd[i] = a0 + (a1 - a0) * (0.5 - 0.5 * Math.cos(Math.PI * f));
        }
        this.rough = ctx.createBufferSource();
        this.rough.buffer = rbuf;
        this.rough.loop = true;
        this.roughG = gain(0);
        this.rough.connect(this.roughG);
        this.roughG.connect(this.engG.gain);
        // diesel governor hunting at idle: the revs drift up and down a little
        this.hunt = ctx.createOscillator();
        this.hunt.frequency.value = 0.55;
        this.huntG = gain(0);
        this.hunt.connect(this.huntG);
        this.huntG.connect(this.pulse.detune);
        // gearbox and transfer-case whine (or the CVT belt)
        this.whine = ctx.createOscillator();
        this.whine.type = 'triangle';
        this.whineG = gain(0);
        const wbp = filt('bandpass', 900, 3);
        this.whine.connect(wbp);
        wbp.connect(this.whineG);
        this.whineG.connect(master);
        // crank rumble on a low harmonic of the cycle
        this.sub = ctx.createOscillator();
        this.subG = gain(0);
        this.sub.connect(this.subG);
        this.subG.connect(this.ext);
        this.huntG.connect(this.sub.detune);
        // injector clatter: band-passed noise knocked by each firing
        const cn = noise();
        const cbp = filt('bandpass', 2900, 1.3);
        this.clatAM = am(0.15, 0.85);
        this.clatG = gain(0);
        cn.connect(cbp);
        cbp.connect(this.clatAM);
        this.clatAM.connect(this.clatG);
        this.clatG.connect(master);
        // exhaust roar: low noise puffed out by each pulse
        const en = noise();
        this.roarBP = filt('bandpass', 160, 0.9);
        this.roarAM = am(0.55, 0.45);
        this.roarG = gain(0);
        en.connect(this.roarBP);
        this.roarBP.connect(this.roarAM);
        this.roarAM.connect(this.roarG);
        this.roarG.connect(this.ext);
        // intake growl on the petrol engines
        const inn = noise();
        this.intakeBP = filt('bandpass', 900, 1.6);
        this.intakeAM = am(0.3, 0.7);
        this.intakeG = gain(0);
        inn.connect(this.intakeBP);
        this.intakeBP.connect(this.intakeAM);
        this.intakeAM.connect(this.intakeG);
        this.intakeG.connect(master);
        // air-cooling fan
        this.fan = ctx.createOscillator();
        this.fan.type = 'triangle';
        this.fanG = gain(0);
        const fbp = filt('lowpass', 1400, 0.7);
        this.fan.connect(fbp);
        fbp.connect(this.fanG);
        this.fanG.connect(master);
        // turbo whistle and the rush of air through it
        this.turbo = ctx.createOscillator();
        this.turbo.type = 'sine';
        this.turboG = gain(0);
        this.turbo.connect(this.turboG);
        this.turboG.connect(master);
        const tn = noise();
        this.whooshBP = filt('bandpass', 3800, 0.9);
        this.whooshG = gain(0);
        tn.connect(this.whooshBP);
        this.whooshBP.connect(this.whooshG);
        this.whooshG.connect(master);
        // --- tyres and ground
        const gn = noise();
        const ghp = filt('highpass', 1700, 0.6);
        this.crunchG = gain(0);
        gn.connect(ghp);
        ghp.connect(this.crunchG);
        this.crunchG.connect(this.ext);
        const sn = noise();
        this.sandBP = filt('bandpass', 1500, 0.6);
        this.sandG = gain(0);
        sn.connect(this.sandBP);
        this.sandBP.connect(this.sandG);
        this.sandG.connect(this.ext);
        this.hum = ctx.createOscillator();
        this.hum.type = 'triangle';
        const hlp0 = filt('lowpass', 520, 0.8);
        this.humG = gain(0);
        this.hum.connect(hlp0);
        hlp0.connect(this.humG);
        this.humG.connect(this.ext);
        const mn = noise();
        this.mudBP = filt('bandpass', 380, 2.2);
        this.mudG = gain(0);
        mn.connect(this.mudBP);
        this.mudBP.connect(this.mudG);
        this.mudG.connect(this.ext);
        const wn = noise();
        this.waterBP = filt('bandpass', 700, 0.8);
        this.waterG = gain(0);
        wn.connect(this.waterBP);
        this.waterBP.connect(this.waterG);
        this.waterG.connect(this.ext);
        // --- winch whine, rain hiss, reverse beeper
        this.wh = ctx.createOscillator();
        this.wh.type = 'triangle';
        this.whg = gain(0);
        this.wh.connect(this.whg);
        this.whg.connect(master);
        const rn = noise();
        const rhp = filt('highpass', 2400, 0.5);
        this.rg = gain(0);
        rn.connect(rhp);
        rhp.connect(this.rg);
        this.rg.connect(master);
        this.beep = ctx.createOscillator();
        this.beep.type = 'square';
        this.beep.frequency.value = 1150;
        this.beepG = gain(0);
        const beepLP = filt('lowpass', 2500, 0.7);
        this.beep.connect(beepLP);
        beepLP.connect(this.beepG);
        this.beepG.connect(master);
        // horns: a two-tone car horn and a three-trumpet air horn for the big trucks
        this.hornCar = gain(0);
        this.hornAir = gain(0);
        const hlp = filt('lowpass', 2600, 0.8);
        this.hornCar.connect(hlp);
        const hlp2 = filt('lowpass', 1800, 0.6);
        this.hornAir.connect(hlp2);
        hlp.connect(this.ext);
        hlp2.connect(this.ext);
        const hornOsc = [];
        for (const f of [415, 510]) {
          const o = ctx.createOscillator();
          o.type = 'square';
          o.frequency.value = f;
          o.connect(this.hornCar);
          hornOsc.push(o);
        }
        for (const f of [185, 233, 277]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.connect(this.hornAir);
          hornOsc.push(o);
        }
        this.hornOsc = hornOsc;
        for (const o of [this.pulse, this.sub, this.rough, this.hunt, cn, en, inn, this.fan, this.turbo, tn, gn, sn, this.hum, mn, wn, this.wh, rn, this.beep, this.whine, ...hornOsc]) o.start();
      } catch (e) {
        this.ctx = null;
      }
    }
    horn(on) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const air = !!(this.prof && this.prof.air);
      this.hornCar.gain.setTargetAtTime(on && !air ? 0.05 : 0, t, on ? 0.01 : 0.03);
      this.hornAir.gain.setTargetAtTime(on && air ? 0.07 : 0, t, on ? 0.06 : 0.12);
    }
    // starter motor whirr, then the engine catches
    crank(heavy) {
      if (!this.ctx) return;
      const ctx = this.ctx,
        t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(heavy ? 70 : 95, t);
      o.frequency.linearRampToValueAtTime(heavy ? 85 : 120, t + 0.7);
      const am = ctx.createOscillator();
      am.type = 'square';
      am.frequency.value = heavy ? 6 : 8;
      const amg = ctx.createGain();
      amg.gain.value = 0.02;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.035, t + 0.05);
      g.gain.setValueAtTime(0.035, t + 0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      am.connect(amg);
      amg.connect(g.gain);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      o.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      o.start(t);
      am.start(t);
      o.stop(t + 0.85);
      am.stop(t + 0.85);
      // the engine catches with a rev
      this.tone('sawtooth', heavy ? 40 : 55, heavy ? 28 : 38, 0.08, 0.5, 0.7);
      this.burst('bandpass', 250, 1, 0.08, 0.5, 0.72);
      this.startT = t + 0.7;
    }
    // switch the synth to a truck's engine voice
    setProfile(id) {
      if (!this.ctx || this.profId === id) return;
      this.profId = id;
      const P = (this.prof = DR.ENGINE_SOUND[id] || DR.ENGINE_SOUND.hare);
      this.waves = this.waves || {};
      if (!this.waves[id]) this.waves[id] = engineWave(this.ctx, id, P);
      this.pulse.setPeriodicWave(this.waves[id]);
      for (let i = 0; i < 3; i++) this.res[i].b.Q.value = P.res[i][1];
      // horn tones: the first two oscillators are the car horn, the last three the air horn
      const hz = P.horn;
      const o = this.hornOsc;
      if (P.air) for (let i = 0; i < 3; i++) o[2 + i].frequency.value = hz[i % hz.length];
      else for (let i = 0; i < 2; i++) o[i].frequency.value = hz[i % hz.length];
    }
    // turbo dump: a blow-off hiss, or the "tu-tu-tu" of compressor surge on trucks without a valve
    dump(flutter, k) {
      if (flutter) for (let i = 0; i < 5; i++) this.burst('bandpass', 1150 - i * 90, 2.2, 0.05 * k * (1 - i * 0.17), 0.04, i * 0.055);
      else this.burst('highpass', 2600, 0.8, 0.05 * k, 0.45);
      this.boost *= 0.4;
    }
    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.7;
    }
    // short filtered noise burst (hiss, crunch, splat)
    burst(type, f, q, vol, dur, delay) {
      const ctx = this.ctx,
        t = ctx.currentTime + (delay || 0);
      const n = ctx.createBufferSource();
      n.buffer = this.buf;
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(b);
      b.connect(g);
      g.connect(this.master);
      n.start(t, Math.random() * 1.5);
      n.stop(t + dur + 0.05);
    }
    // pitched decaying tone (clunk body, pop)
    tone(type, f0, f1, vol, dur, delay) {
      const ctx = this.ctx,
        t = ctx.currentTime + (delay || 0);
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    update(v, splash, reeling, rain, dt) {
      if (!this.ctx || !v) return;
      dt = dt || 1 / 60;
      const t = this.ctx.currentTime;
      const sp = v.spec;
      this.setProfile(sp.id);
      const P = this.prof,
        L = LAYOUTS[P.layout] || LAYOUTS.i6;
      const heavy = DR.clamp((sp.mass - 1500) / 9000, 0, 1);
      const on = v.rpm > 0.01 && t > (this.startT || 0);
      const r01 = DR.clamp((v.rpm - 0.16) / 0.99, 0, 1.1);
      const rpm = P.idle + r01 * (P.red - P.idle);
      const load = v.thr;
      // the oscillator runs once per engine cycle: two turns of the crank
      const fc = rpm / 120;
      this.pulse.frequency.setTargetAtTime(fc, t, 0.03);
      this.sub.frequency.setTargetAtTime(fc * L.sub, t, 0.03);
      // from the driver's seat the exhaust and the ground are muffled by the cab
      const inside = !!this.interior;
      this.cabLP.frequency.setTargetAtTime(inside ? 1100 : 18000, t, 0.1);
      this.ext.gain.setTargetAtTime(inside ? 0.85 : this.extGain || 1, t, 0.1);
      // engine brake on the big diesels: a hard staccato bark when the throttle is off at speed
      const jake = P.jake && on && load < 0.05 && r01 > 0.35 && Math.abs(v.speedF) > 3;
      // brightness: the lowpass opens and the upper resonances wake with throttle and revs
      const bright = jake ? 0.85 : DR.clamp(0.25 * r01 + load * (0.45 + 0.3 * r01), 0, 1);
      const drv = jake ? 2.6 : P.drive[0] + (P.drive[1] - P.drive[0]) * load;
      this.drive.gain.setTargetAtTime(drv / 3, t, 0.05);
      this.engLP.frequency.setTargetAtTime(P.lp[0] * Math.pow(P.lp[1] / P.lp[0], bright), t, 0.05);
      // hot gas: the pipe resonances climb a little with load
      for (let i = 0; i < 3; i++) {
        const r = P.res[i];
        this.res[i].b.frequency.setTargetAtTime(r[0] * (1 + 0.12 * load + 0.08 * r01), t, 0.1);
        this.res[i].g.gain.setTargetAtTime(r[2] * RES_W[i][0] + r[2] * RES_W[i][1] * bright, t, 0.06);
      }
      let eg = on ? (0.075 + load * 0.075 + r01 * 0.035) * P.gain : 0;
      if (jake) eg = (0.11 + r01 * 0.04) * P.gain;
      // the rev limiter cuts the sparks: a stutter when a petrol engine is held flat out
      const lim = P.pops && on && load > 0.85 && r01 > 0.93;
      this.limT = lim ? (this.limT || 0) + dt : 0;
      if (lim && this.limT % 0.11 > 0.075) eg *= 0.2;
      this.engG.gain.setTargetAtTime(eg, t, lim ? 0.008 : 0.06);
      this.roughG.gain.setTargetAtTime(eg * P.rough * (1 - 0.6 * Math.min(1, r01)), t, 0.1);
      this.huntG.gain.setTargetAtTime(on ? P.hunt * 16 * DR.clamp(1 - r01 * 4, 0, 1) * (1 - load) : 0, t, 0.3);
      this.subG.gain.setTargetAtTime(on ? (0.02 + load * 0.035 + heavy * 0.02) * P.sub * P.gain * (inside ? 1.5 : 1) : 0, t, 0.06);
      this.clatG.gain.setTargetAtTime(on ? (0.03 + load * 0.026) * 0.75 * P.clat * (1 - 0.35 * Math.min(1, r01)) : 0, t, 0.05);
      this.roarBP.frequency.setTargetAtTime(P.res[0][0] * (1.3 + r01 * 2), t, 0.06);
      this.roarG.gain.setTargetAtTime(on ? (load * (0.07 + r01 * 0.1) + (jake ? 0.06 : 0)) * P.roar : 0, t, 0.08);
      this.intakeBP.frequency.setTargetAtTime((P.intake[0] || 900) * (0.8 + r01 * 0.7), t, 0.06);
      this.intakeG.gain.setTargetAtTime(on ? load * (0.012 + r01 * 0.04) * P.intake[1] : 0, t, 0.06);
      this.fan.frequency.setTargetAtTime((rpm / 60) * 14, t, 0.1);
      this.fanG.gain.setTargetAtTime(on ? P.fan * (0.005 + r01 * 0.012) : 0, t, 0.1);
      // gearbox whine rises with road speed, louder in low range; a CVT belt whines with the revs
      const ws = Math.abs(v.speedF);
      this.whine.frequency.setTargetAtTime(P.cvt ? 300 + r01 * 900 + ws * 20 : 120 + ws * (v.gear === 'L' ? 95 : 42), t, 0.05);
      const wg = !on ? 0 : P.cvt ? 0.004 + r01 * 0.012 * (0.3 + load) : Math.min(0.03, ws * 0.0025) * (v.gear === 'L' ? 1.8 : 1) * (0.4 + load);
      this.whineG.gain.setTargetAtTime(wg * P.whine, t, 0.08);
      // overrun crackle from the petrol engines when the throttle snaps shut
      if (P.pops && on && load < 0.05 && r01 > 0.35) {
        this.popT = (this.popT || 0) + dt;
        if (this.popT < 1.2 && Math.random() < dt * 18 * P.pops * r01) {
          this.burst('bandpass', 700 + Math.random() * 900, 1.2, 0.06 * P.pops, 0.05);
          this.tone('square', 90 + Math.random() * 60, 40, 0.03 * P.pops, 0.05);
        }
      } else if (load > 0.2) this.popT = 0;
      // turbo spools up with load and revs; on a lift or a shift it blows off, or surges without a valve
      const boostT = on && P.turbo ? load * DR.clamp(r01 * 1.3, 0, 1) : 0;
      this.boost += (boostT - this.boost) * Math.min(1, dt * (boostT > this.boost ? 1.4 : 3));
      this.turbo.frequency.setTargetAtTime(1600 + this.boost * (P.tw || 5000), t, 0.05);
      this.turboG.gain.setTargetAtTime(this.boost * 0.012 * P.turbo, t, 0.05);
      this.whooshBP.frequency.setTargetAtTime(2400 + this.boost * 2600, t, 0.05);
      this.whooshG.gain.setTargetAtTime(this.boost * this.boost * 0.02 * P.turbo, t, 0.05);
      const shifted = v.shifts !== this.lastShift;
      if (P.turbo && this.boost > 0.45 && ((this.thrPrev > 0.6 && load < 0.15) || shifted)) this.dump(P.flutter, this.boost * P.turbo);
      this.thrPrev = load;
      // gear changes: a clunk through the drivetrain, plus a puff of air on the big trucks
      if (shifted) {
        this.lastShift = v.shifts;
        if (!P.cvt) {
          this.tone('sine', 95, 45, 0.12, 0.14);
          this.burst('bandpass', 900, 1.5, 0.03, 0.08);
          if (heavy > 0.3) this.burst('highpass', 3200, 0.7, 0.025, 0.22, 0.05);
        }
      }
      // air brakes sigh when released after a firm stop
      if (v.brk > 0.3) this.brkHeld += dt;
      else {
        if (this.brkHeld > 0.6 && heavy > 0.3) this.burst('highpass', 2800, 0.6, 0.06, 0.6);
        this.brkHeld = 0;
      }
      // suspension: clunks on hard hits, rattles over rough ground, creaks when it twists
      const bump = v.bump || 0;
      v.bump = 0;
      if (bump > 1.3 && t - this.lastBump > 0.1) {
        this.lastBump = t;
        const k = Math.min(1, (bump - 1.3) / 2.5);
        this.tone('sine', 80 - heavy * 25, 38, 0.08 + k * 0.25, 0.18 + heavy * 0.08);
        this.burst('lowpass', 600, 0.8, 0.05 + k * 0.18, 0.12);
        if (k > 0.3) for (let i = 0; i < 3; i++) this.burst('bandpass', 2500 + Math.random() * 2500, 4, 0.02 * k, 0.03, 0.03 + Math.random() * 0.12);
      } else if (bump > 0.5 && Math.random() < dt * 14 * (bump - 0.5)) this.burst('bandpass', 2200 + Math.random() * 3000, 5, 0.012, 0.025);
      // rubber bump stops thump, a wheel dropping to full droop clanks
      if ((v.stopHit || 0) > 0.6) {
        const k = Math.min(1, v.stopHit / 3);
        this.tone('sine', 62 - heavy * 18, 30, 0.12 + k * 0.3, 0.22);
        this.burst('lowpass', 400, 0.8, 0.08 + k * 0.2, 0.15);
      }
      v.stopHit = 0;
      if ((v.topOut || 0) > 1.2) {
        this.tone('square', 180 + Math.random() * 60, 120, 0.04, 0.08);
        this.burst('bandpass', 1800, 3, 0.05, 0.06);
      }
      v.topOut = 0;
      let art = 0;
      for (let i = 0; i + 1 < v.wheels.length; i += 2) art += Math.abs((v.wheels[i].cv || 0) - (v.wheels[i + 1].cv || 0));
      if (art > 0.6 && Math.abs(v.speedF) < 4 && t - this.lastCreak > 0.9 && Math.random() < dt * 3) {
        this.lastCreak = t;
        // leaf packs squeak, coil trucks creak their bushings
        const leaf = P.susp === 'leaf';
        const f = leaf ? 520 + Math.random() * 260 : 260 + Math.random() * 180;
        this.tone('triangle', f, f * (leaf ? 0.9 : 0.8), leaf ? 0.022 : 0.018, leaf ? 0.25 : 0.35);
      }
      // ground: gravel crunch, sand hiss, mud squelch and sucking pops, rubber scrubbing on rock,
      // and the hum of the tread on firm ground (loud on mud tyres)
      let grav = 0,
        mud = 0,
        slipMud = 0,
        sand = 0,
        firm = 0,
        scrub = 0;
      const M = DR.MAT;
      for (const w of v.wheels) {
        if (!w.grounded) continue;
        const s = Math.abs(w.vLong) + Math.abs(w.vLat) * 0.5;
        const m = w.mat;
        if (m === M.GRAVEL) {
          grav += s;
          firm += s;
        } else if (m === M.ROCK || m === M.REDROCK) {
          grav += s * 0.4;
          firm += s;
          scrub = Math.max(scrub, Math.abs(w.slip || 0));
        } else if (m === M.DIRT) {
          grav += s * 0.5;
          firm += s * 0.7;
        } else if (m === M.MUD || m === M.DEEP) {
          mud += s;
          slipMud = Math.max(slipMud, Math.abs(w.slip || 0));
        } else if (m === M.SAND) sand += s + Math.abs(w.slip || 0) * 0.6;
        else if (m === M.SNOW) grav += s * 0.35;
        else firm += s * 0.4;
      }
      const nw = v.wheels.length;
      grav /= nw;
      mud /= nw;
      sand /= nw;
      firm /= nw;
      this.crunchG.gain.setTargetAtTime(Math.min(0.07, grav * 0.006) * (0.6 + Math.random() * 0.8), t, 0.02);
      this.sandBP.frequency.setTargetAtTime(1300 + Math.random() * 500, t, 0.03);
      this.sandG.gain.setTargetAtTime(Math.min(0.06, sand * 0.006) * (0.7 + Math.random() * 0.6), t, 0.03);
      this.mudBP.frequency.setTargetAtTime(260 + Math.random() * 260 + Math.min(slipMud, 6) * 30, t, 0.03);
      this.mudG.gain.setTargetAtTime(Math.min(0.12, mud * 0.012 + Math.min(slipMud, 6) * 0.01) * (0.5 + Math.random()), t, 0.03);
      if ((mud > 0.2 || slipMud > 1.5) && Math.random() < dt * (1.5 + slipMud * 1.2)) {
        this.tone('sine', 140 + Math.random() * 80, 55, 0.05 + Math.min(slipMud, 5) * 0.012, 0.09);
        this.burst('bandpass', 500 + Math.random() * 400, 2, 0.03, 0.07);
      }
      if (scrub > 1.2 && Math.random() < dt * Math.min(10, scrub * 2.5)) this.burst('bandpass', 900 + Math.random() * 700, 7, 0.025 + Math.min(scrub, 6) * 0.004, 0.06 + Math.random() * 0.06);
      const tread = TREAD_HUM[sp.tyreType || 'at'] || TREAD_HUM.at;
      this.hum.frequency.setTargetAtTime(Math.max(8, ws * tread[0]), t, 0.05);
      this.humG.gain.setTargetAtTime(Math.min(0.03, firm * 0.0022 * tread[1]) * DR.smooth(2, 6, ws), t, 0.08);
      this.waterBP.frequency.setTargetAtTime(v.submerged > 0.05 ? 900 : 500, t, 0.1);
      this.waterG.gain.setTargetAtTime(Math.min(0.45, splash * 0.3), t, 0.05);
      // winch, rain, reverse beeper
      this.wh.frequency.setTargetAtTime(reeling ? 180 + Math.min(1, v.winch ? v.winch.tension / sp.winch.force : 0) * 140 : 120, t, 0.1);
      this.whg.gain.setTargetAtTime(reeling ? 0.05 : 0, t, 0.05);
      this.rg.gain.setTargetAtTime((rain || 0) * 0.06, t, 0.3);
      const reversing = on && heavy > 0.3 && (v.gear === 'R' || v.gearLabel === 'R') && v.speedF < -0.2;
      this.beepT = reversing ? this.beepT + dt : 0;
      this.beepG.gain.setTargetAtTime(reversing && this.beepT % 0.9 < 0.45 ? 0.035 : 0, t, 0.01);
    }
    thud(strength) {
      if (!this.ctx) return;
      this.tone('sine', 90, 35, Math.min(0.8, 0.2 + strength * 0.08), 0.3);
      this.burst('lowpass', 700, 0.7, Math.min(0.5, 0.08 + strength * 0.05), 0.2);
      // body panels and loose parts rattle after a hit
      for (let i = 0; i < Math.min(6, strength); i++) this.burst('bandpass', 1800 + Math.random() * 3500, 5, 0.025, 0.04, 0.04 + Math.random() * 0.25);
    }
    chime() {
      if (!this.ctx) return;
      const ctx = this.ctx,
        t = ctx.currentTime;
      [523, 659, 784].forEach((fr, i) => {
        const o = ctx.createOscillator(),
          g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = fr;
        g.gain.setValueAtTime(0, t + i * 0.09);
        g.gain.linearRampToValueAtTime(0.12, t + i * 0.09 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.5);
        o.connect(g);
        g.connect(this.master);
        o.start(t + i * 0.09);
        o.stop(t + i * 0.09 + 0.55);
      });
    }
  }
  DR.Audio = Audio;
})();
