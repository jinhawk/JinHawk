/* Deep Rut — particles (mud, water, exhaust), winch rope, synthesized engine audio */
(function () {
  'use strict';
  const DR = window.DR;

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
      this.next = 0;
      for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -999;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('col', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(256, 30, 256), 1000);
      this.mat = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 400 } }]),
        vertexShader: `attribute float size; attribute vec4 col; varying vec4 vCol; uniform float uScale;
          #include <fog_pars_vertex>
          void main(){ vCol = col; vec4 mvPosition = modelViewMatrix*vec4(position,1.0);
            gl_PointSize = size*uScale/max(0.1,-mvPosition.z); gl_Position = projectionMatrix*mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: `varying vec4 vCol;
          #include <fog_pars_fragment>
          void main(){ vec2 d = gl_PointCoord-0.5; float r = dot(d,d); if(r>0.25) discard;
            gl_FragColor = vec4(vCol.rgb, vCol.a*(1.0-r*3.2));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
        transparent: true,
        depthWrite: false,
        fog: true,
      });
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
    }
  }
  DR.Particles = Particles;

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

  class Audio {
    constructor() {
      this.ctx = null;
      this.muted = false;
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
        const master = (this.master = ctx.createGain());
        master.gain.value = this.muted ? 0 : 0.55;
        master.connect(ctx.destination);
        // engine: two detuned saws + sub square through a lowpass
        this.lp = ctx.createBiquadFilter();
        this.lp.type = 'lowpass';
        this.lp.frequency.value = 500;
        this.lp.Q.value = 2;
        this.eg = ctx.createGain();
        this.eg.gain.value = 0;
        this.lp.connect(this.eg);
        this.eg.connect(master);
        this.o1 = ctx.createOscillator();
        this.o1.type = 'sawtooth';
        this.o2 = ctx.createOscillator();
        this.o2.type = 'sawtooth';
        this.o3 = ctx.createOscillator();
        this.o3.type = 'square';
        const g3 = ctx.createGain();
        g3.gain.value = 0.5;
        this.o1.connect(this.lp);
        this.o2.connect(this.lp);
        this.o3.connect(g3);
        g3.connect(this.lp);
        // noise for mud splash / water / winch
        const len = ctx.sampleRate * 1.5;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = ctx.createBufferSource();
        this.noise.buffer = buf;
        this.noise.loop = true;
        this.bp = ctx.createBiquadFilter();
        this.bp.type = 'bandpass';
        this.bp.frequency.value = 600;
        this.bp.Q.value = 0.8;
        this.ng = ctx.createGain();
        this.ng.gain.value = 0;
        this.noise.connect(this.bp);
        this.bp.connect(this.ng);
        this.ng.connect(master);
        this.wh = ctx.createOscillator();
        this.wh.type = 'triangle';
        this.whg = ctx.createGain();
        this.whg.gain.value = 0;
        this.wh.connect(this.whg);
        this.whg.connect(master);
        // rain hiss: high-passed noise
        this.rn = ctx.createBufferSource();
        this.rn.buffer = buf;
        this.rn.loop = true;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2400;
        this.rg = ctx.createGain();
        this.rg.gain.value = 0;
        this.rn.connect(hp);
        hp.connect(this.rg);
        this.rg.connect(master);
        for (const o of [this.o1, this.o2, this.o3, this.noise, this.wh, this.rn]) o.start();
      } catch (e) {
        this.ctx = null;
      }
    }
    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.value = m ? 0 : 0.55;
    }
    update(v, splash, reeling, rain) {
      if (!this.ctx || !v) return;
      const t = this.ctx.currentTime;
      // bigger engines idle lower and rev slower
      const heavy = DR.clamp((v.spec.mass - 1500) / 9000, 0, 1);
      const base = 44 - heavy * 20;
      const f = base + v.rpm * (120 - heavy * 55);
      this.o1.frequency.setTargetAtTime(f, t, 0.06);
      this.o2.frequency.setTargetAtTime(f * 1.012, t, 0.06);
      this.o3.frequency.setTargetAtTime(f * 0.5, t, 0.06);
      this.lp.frequency.setTargetAtTime(260 + v.rpm * 900 + v.thr * 500, t, 0.08);
      const on = v.rpm > 0.01 ? 1 : 0;
      this.eg.gain.setTargetAtTime(on * (0.09 + v.thr * 0.13), t, 0.08);
      this.ng.gain.setTargetAtTime(Math.min(0.5, splash * 0.35), t, 0.05);
      this.bp.frequency.setTargetAtTime(v.submerged > 0.05 ? 900 : 420, t, 0.1);
      this.wh.frequency.setTargetAtTime(reeling ? 180 + Math.min(1, v.winch ? v.winch.tension / v.spec.winch.force : 0) * 140 : 120, t, 0.1);
      this.whg.gain.setTargetAtTime(reeling ? 0.05 : 0, t, 0.05);
      this.rg.gain.setTargetAtTime((rain || 0) * 0.06, t, 0.3);
    }
    thud(strength) {
      if (!this.ctx) return;
      const ctx = this.ctx,
        t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(35, t + 0.25);
      g.gain.setValueAtTime(Math.min(0.8, 0.2 + strength * 0.08), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.32);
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
