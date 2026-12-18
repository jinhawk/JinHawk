/* Deep Rut — game bootstrap, loop, camera, fleet, contracts, trials, weather */
(function () {
  'use strict';
  const DR = window.DR;
  const $ = (id) => document.getElementById(id);
  const V3 = THREE.Vector3;
  const DT = 1 / 120;
  const _UP = new THREE.Vector3(0, 1, 0);
  const Q_KEY = 'deeprut.quality';
  const SND_KEY = 'deeprut.sound';
  const store = DR.store;

  const QUALITY = {
    low: { pr: 0.8, shadows: false, shadowSize: 512, treeShadows: false, grassDensity: 0, grassDist: 0, drawDist: 120, nearR: 34, midR: 85, fog: 0.0135, aa: false, rain: 500 },
    medium: { pr: 1.35, shadows: true, shadowSize: 1024, treeShadows: false, grassDensity: 320, grassDist: 46, drawDist: 150, nearR: 44, midR: 105, fog: 0.0118, aa: false, rain: 1100 },
    high: { pr: 2, shadows: true, shadowSize: 2048, treeShadows: true, grassDensity: 480, grassDist: 62, drawDist: 180, nearR: 60, midR: 130, fog: 0.0102, aa: true, rain: 1800 },
  };
  const isTouch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const FPS_KEY = 'deeprut.fps';
  const HUD_KEY = 'deeprut.hud';
  const HUD_SIZES = ['0.85', '1', '1.15'];
  const hudSize = HUD_SIZES.includes(store.get(HUD_KEY)) ? store.get(HUD_KEY) : '1';
  document.documentElement.style.setProperty('--hs', hudSize);
  // First run on a phone: choose the preset from what the device reports. Small memory, few
  // cores or an entry-level GPU (Mali-G5x/G3x/T8xx, Adreno 3xx-5xx and 60x-61x, PowerVR GE)
  // start on Low; the rest on Medium. Desktops start on High.
  function defaultQuality() {
    if (!isTouch) return 'high';
    const mem = navigator.deviceMemory || 4,
      cores = navigator.hardwareConcurrency || 4;
    let gpu = '';
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      gpu = gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
      const lose = gl && gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    } catch (e) {
      gpu = '';
    }
    const weakGpu = /Mali-(G[35]\d|T[678]\d\d|4\d\d)|Adreno \(TM\) ([345]\d\d|6[01]\d)|PowerVR.*GE\d/i.test(gpu);
    return mem <= 3 || cores <= 4 || weakGpu ? 'low' : 'medium';
  }
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const wrapA = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
  const kindName = (k) => DR.CARGO[k].name.toLowerCase();

  // Camera views, cycled by the View button: three chase distances and the driver's seat
  // showroom framings for the Customize screen: yaw from straight ahead of the truck, pitch, distance
  // (x the truck's camera distance), target height (x truck height) and along the truck (x half length)
  const SHOWROOM = {
    all: { yaw: 0.75, pitch: 0.2, dist: 1.0, h: 0.42, dz: 0 },
    front: { yaw: 0.5, pitch: 0.16, dist: 0.8, h: 0.32, dz: 0.45 },
    roof: { yaw: 0.85, pitch: 0.55, dist: 0.92, h: 0.75, dz: 0 },
    rear: { yaw: 2.55, pitch: 0.3, dist: 0.9, h: 0.38, dz: -0.45 },
    side: { yaw: 1.45, pitch: 0.12, dist: 0.88, h: 0.38, dz: 0 },
    wheel: { yaw: 1.15, pitch: 0.06, dist: 0.62, h: 0.2, dz: 0.35 },
    low: { yaw: 1.0, pitch: 0.02, dist: 0.72, h: 0.1, dz: 0.2 },
  };
  const CAM_VIEWS = [
    { id: 'normal', name: 'Chase view', dist: 1, h: 1, pitch: 0.3 },
    { id: 'close', name: 'Close chase', dist: 0.6, h: 0.82, pitch: 0.17 },
    { id: 'wide', name: 'Wide view', dist: 1.7, h: 1.35, pitch: 0.46 },
    { id: 'driver', name: 'Driver view', fp: true },
  ];
  class CamCtl {
    constructor(cam, world) {
      this.cam = cam;
      this.W = world;
      this.T = world.T;
      this.yaw = 0;
      this.pitch = 0.3;
      this.zoom = 1;
      this.view = 0;
      this.last = -99;
      this.time = 0;
      this.pos = new V3();
      this.tgt = new V3();
      this.init = false;
      this.shake = 0;
      this.tmp = new V3();
      // first person: look-around offsets that drift back to straight ahead
      this.lookYaw = 0;
      this.lookPitch = 0;
      this.lookT = -99;
      this.m4 = new THREE.Matrix4();
    }
    get mode() {
      return CAM_VIEWS[this.view].fp ? 1 : 0;
    }
    get viewName() {
      return CAM_VIEWS[this.view].name;
    }
    nextView() {
      this.view = (this.view + 1) % CAM_VIEWS.length;
      const V = CAM_VIEWS[this.view];
      if (!V.fp) this.pitch = V.pitch;
      this.lookYaw = this.lookPitch = 0;
      this.init = false;
      return V;
    }
    drag(dx, dy) {
      if (this.show) {
        // showroom: drag to walk round the truck, up and down a little
        this.show.dyaw -= dx * 0.006;
        this.show.dpitch = DR.clamp(this.show.dpitch + dy * 0.004, -0.15, 0.6);
        return;
      }
      if (this.mode === 1) {
        this.lookYaw = DR.clamp(this.lookYaw - dx * 0.005, -1.9, 1.9);
        this.lookPitch = DR.clamp(this.lookPitch - dy * 0.004, -0.6, 0.5);
        this.lookT = this.time;
        return;
      }
      this.yaw -= dx * 0.006;
      this.pitch = DR.clamp(this.pitch + dy * 0.004, 0.03, 1.25);
      this.last = this.time;
    }
    zoomBy(f) {
      this.zoom = DR.clamp(this.zoom * f, 0.45, 2.3);
    }
    update(dt, v, orbit) {
      this.time += dt;
      const cam = this.cam,
        sp = v.spec,
        m = v.model,
        g = m.group;
      if (this.show) return this.showroom(dt, v);
      const V = CAM_VIEWS[this.view];
      const near = V.fp && !orbit ? 0.06 : 0.2;
      if (cam.near !== near) {
        cam.near = near;
        cam.updateProjectionMatrix();
      }
      if (m.driverG) m.driverG.visible = !(V.fp && !orbit);
      if (V.fp && !orbit) {
        // the driver's eyes ride with the cab (sway, bumps); look around by dragging
        const holder = m.cabPivot || m.body;
        holder.updateWorldMatrix(true, false);
        const eye = sp.eye || [sp.seat[0], sp.seat[1] + 0.1, sp.seat[2] + 0.05];
        const seat = this.tmp.set(eye[0], eye[1], eye[2]);
        if (m.cabPivot) seat.sub(m.cabPivot.position).applyMatrix4(holder.matrixWorld);
        else seat.applyMatrix4(holder.matrixWorld);
        cam.position.copy(seat);
        if (this.time - this.lookT > 2.5) {
          const k = 1 - Math.exp(-dt * 2.2);
          this.lookYaw -= this.lookYaw * k;
          this.lookPitch -= this.lookPitch * k;
        }
        const up = new V3(0, 1, 0).applyQuaternion(g.quaternion);
        cam.up.lerp(up, 0.5).normalize();
        const cy = Math.cos(this.lookPitch);
        const look = new V3(eye[0] + Math.sin(this.lookYaw) * cy * 10, eye[1] - 0.25 + Math.sin(this.lookPitch) * 10, eye[2] + Math.cos(this.lookYaw) * cy * 10);
        if (m.cabPivot) look.sub(m.cabPivot.position).applyMatrix4(holder.matrixWorld);
        else look.applyMatrix4(holder.matrixWorld);
        cam.lookAt(look);
        this.init = false;
        return;
      }
      cam.up.set(0, 1, 0);
      const cv = V.fp ? CAM_VIEWS[0] : V;
      this.tgt.copy(g.position).y += sp.cam.h * cv.h;
      if (orbit) {
        // title screen: a slow front three-quarter hero shot on whichever side has no building
        // in the way, with the truck framed off to the side of the title text
        if (this.heroSide === undefined || this.time - this.heroT > 5) {
          this.heroT = this.time;
          this.heroSide = this.clearSide(v, sp.cam.dist * 1.15);
        }
        this.yaw = v.yaw() - this.heroSide * (0.8 + 0.28 * Math.sin(this.time * 0.13));
        this.pitch = 0.13;
      } else if (this.time - this.last > 1.6 && Math.abs(v.speedF) > 1.2) {
        const behind = v.yaw() + (v.speedF < -1 ? 0 : Math.PI);
        this.yaw += wrapA(behind - this.yaw) * (1 - Math.exp(-dt * 1.2));
      }
      let d = sp.cam.dist * this.zoom * cv.dist * (orbit ? 1.15 : 1);
      const cp = Math.cos(this.pitch);
      // keep tree crowns out of the shot: walk out from the truck and stop short of the first crown
      const dx = Math.sin(this.yaw) * cp,
        dy = Math.sin(this.pitch),
        dz = Math.cos(this.yaw) * cp;
      const nearL = this._near || (this._near = []);
      for (let k = 2.5; k < d; k += 0.9) {
        const px = this.tgt.x + dx * k,
          py = this.tgt.y + dy * k,
          pz = this.tgt.z + dz * k;
        let hit = false;
        for (const c of this.W.query(px, pz, 2.6, nearL)) {
          const t = c.tree;
          if (!t) continue;
          const rc = 1.9 * t.s;
          if (Math.abs(px - t.x) > rc || Math.abs(pz - t.z) > rc) continue;
          if (py > t.y + 2.2 * t.s && py < t.y + 10.5 * t.s && Math.hypot(px - t.x, pz - t.z) < rc) {
            hit = true;
            break;
          }
        }
        if (hit) {
          d = Math.max(3, k - 1.2);
          break;
        }
      }
      const want = this.tmp.set(dx, dy, dz).multiplyScalar(d).add(this.tgt);
      const floor = Math.max(this.T.height(want.x, want.z), this.W.waterAt(want.x, want.z) + 0.2) + 0.8;
      if (want.y < floor) want.y = floor;
      if (!this.init) {
        this.pos.copy(want);
        this.init = true;
      } else this.pos.lerp(want, 1 - Math.exp(-dt * 9));
      cam.position.copy(this.pos);
      if (this.shake > 0.01) {
        cam.position.x += (Math.random() - 0.5) * this.shake * 0.3;
        cam.position.y += (Math.random() - 0.5) * this.shake * 0.3;
        this.shake *= Math.exp(-dt * 6);
      }
      // a phone held upright has the dashboard and controls across the bottom half: frame the
      // truck higher so they don't cover it
      if (!orbit && cam.aspect < 0.9) this.tgt.y -= d * 0.16;
      if (orbit) {
        // push the truck off-centre: towards the right in landscape, the top half in portrait
        const asp = cam.aspect;
        const side = this.tmp.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
        if (asp > 1.1) this.tgt.addScaledVector(side, -d * 0.3);
        else this.tgt.y -= d * 0.22;
      }
      cam.lookAt(this.tgt);
    }
    // Customize screen: the camera frames the part being worked on; it stays inside the garage
    // (box) or out in the yard in front of its open side, never behind a wall
    showroom(dt, v) {
      const S = this.show,
        cam = this.cam,
        sp = v.spec,
        g = v.model.group;
      if (v.model.driverG) v.model.driverG.visible = true;
      if (cam.near !== 0.1) {
        cam.near = 0.1;
        cam.updateProjectionMatrix();
      }
      const P = SHOWROOM[S.focus] || SHOWROOM.all;
      const k = 1 - Math.exp(-dt * 3.5);
      S.yaw += wrapA(P.yaw + S.dyaw - S.yaw) * k;
      S.pitch += (DR.clamp(P.pitch + S.dpitch, -0.1, 1.1) - S.pitch) * k;
      S.dist += (P.dist * sp.cam.dist * 0.72 * this.zoom - S.dist) * k;
      const fy = v.yaw();
      const tx = g.position.x + Math.sin(fy) * P.dz * sp.size[2] * 0.5,
        tz = g.position.z + Math.cos(fy) * P.dz * sp.size[2] * 0.5,
        ty = g.position.y + P.h * sp.size[1];
      S.tgt.x += (tx - S.tgt.x) * k;
      S.tgt.y += (ty - S.tgt.y) * k;
      S.tgt.z += (tz - S.tgt.z) * k;
      const yw = fy + S.yaw,
        cp = Math.cos(S.pitch);
      const pos = this.tmp.set(Math.sin(yw) * cp, Math.sin(S.pitch), Math.cos(yw) * cp).multiplyScalar(S.dist).add(S.tgt);
      const box = S.box;
      if (box) {
        // stay between the side walls (in the building or out in front of its open side), off the
        // back wall, and under the roof when inside
        pos.x = Math.min(pos.x, box.x1);
        pos.z = DR.clamp(pos.z, box.z0, box.z1);
        if (pos.x > box.x0) pos.y = Math.min(pos.y, box.y1);
      }
      pos.y = Math.max(pos.y, this.T.height(pos.x, pos.z) + 0.35);
      cam.up.set(0, 1, 0);
      cam.position.copy(pos);
      cam.lookAt(S.tgt);
    }
    // which side of the truck gives a clear view (no building or trunk between camera and truck)
    clearSide(v, d) {
      let best = 1,
        bestHits = 1e9;
      const out = this._cs || (this._cs = []);
      for (const s of [1, -1]) {
        const yaw = v.yaw() - s * 0.8;
        let hits = 0;
        for (let k = 1.5; k <= d + 1.5; k += 1) {
          const x = v.pos.x + Math.sin(yaw) * k,
            z = v.pos.z + Math.cos(yaw) * k;
          for (const c of this.W.query(x, z, 1.2, out)) {
            if (c.type === 2) {
              if (Math.abs(x - c.x) < c.hx + 0.6 && Math.abs(z - c.z) < c.hz + 0.6) hits += 2;
            } else if (Math.hypot(x - c.x, z - c.z) < (c.r || 0.3) + 0.5) hits++;
          }
        }
        if (hits < bestHits) {
          bestHits = hits;
          best = s;
        }
      }
      return best;
    }
  }

  // Road network graph for the route line: nodes every few metres along every road,
  // joined where roads meet and to the camps they serve.
  class Router {
    constructor(W) {
      const nodes = (this.nodes = []);
      const add = (x, z, road) => nodes.push({ x, z, road, adj: [] }) - 1;
      const link = (a, b) => {
        const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
        nodes[a].adj.push(b, d);
        nodes[b].adj.push(a, d);
      };
      W.roads.forEach((r, ri) => {
        const P = r.path;
        let prev = -1;
        for (let i = 0; i < P.length; i += 8) {
          const k = add(P[i].x, P[i].z, ri);
          if (prev >= 0) link(prev, k);
          prev = k;
        }
        const last = P[P.length - 1];
        const k = add(last.x, last.z, ri);
        link(prev, k);
      });
      const n = nodes.length;
      for (let a = 0; a < n; a++)
        for (let b = a + 1; b < n; b++) {
          if (nodes[a].road === nodes[b].road) continue;
          if (Math.abs(nodes[a].x - nodes[b].x) < 6 && Math.abs(nodes[a].z - nodes[b].z) < 6) link(a, b);
        }
      this.dist = new Float64Array(n);
      this.prev = new Int32Array(n);
      this.done = new Uint8Array(n);
    }
    nearest(x, z) {
      let best = -1,
        bd = 1e9;
      for (let i = 0; i < this.nodes.length; i++) {
        const d = Math.hypot(this.nodes[i].x - x, this.nodes[i].z - z);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return { i: best, d: bd };
    }
    // shortest way by road; straight line when off-road is shorter
    route(from, to) {
      const direct = Math.hypot(to.x - from.x, to.z - from.z);
      const a = this.nearest(from.x, from.z),
        b = this.nearest(to.x, to.z);
      if (a.i < 0 || direct < 30 || a.d + b.d > direct * 0.85) return { pts: [{ x: from.x, z: from.z }, { x: to.x, z: to.z }], len: direct, road: false };
      const N = this.nodes,
        dist = this.dist,
        prev = this.prev,
        done = this.done;
      dist.fill(1e12);
      prev.fill(-1);
      done.fill(0);
      dist[a.i] = 0;
      for (;;) {
        let u = -1,
          ud = 1e12;
        for (let i = 0; i < N.length; i++)
          if (!done[i] && dist[i] < ud) {
            ud = dist[i];
            u = i;
          }
        if (u < 0 || u === b.i) break;
        done[u] = 1;
        const adj = N[u].adj;
        for (let k = 0; k < adj.length; k += 2) {
          const nd = ud + adj[k + 1];
          if (nd < dist[adj[k]]) {
            dist[adj[k]] = nd;
            prev[adj[k]] = u;
          }
        }
      }
      if (dist[b.i] >= 1e12) return { pts: [{ x: from.x, z: from.z }, { x: to.x, z: to.z }], len: direct, road: false };
      const pts = [{ x: to.x, z: to.z }];
      for (let u = b.i; u >= 0; u = prev[u]) pts.push(N[u]);
      pts.push({ x: from.x, z: from.z });
      pts.reverse();
      return { pts, len: a.d + dist[b.i] + b.d, road: true };
    }
  }

  // Rain comes and goes; the ground stays wet for a while after it stops.
  class Weather {
    constructor() {
      this.rain = 0;
      this.wet = 0;
      this.raining = false;
      this.t = 200 + Math.random() * 160;
      DR.weather = this;
    }
    update(dt, enabled) {
      this.t -= dt;
      if (this.t <= 0) {
        this.raining = !this.raining;
        this.t = this.raining ? 110 + Math.random() * 110 : 240 + Math.random() * 260;
      }
      if (!enabled) this.raining = false;
      this.rain = DR.approach(this.rain, this.raining ? 1 : 0, dt / 16);
      this.wet = DR.clamp(this.wet + (this.rain > 0.3 ? (dt / 70) * this.rain : -dt / 240), 0, 1);
    }
  }

  class Game {
    constructor() {
      this.qName = store.get(Q_KEY) || defaultQuality();
      // the player picked this preset (or the game stepped down once already): no automatic step-down
      this.qChosen = !!store.get(Q_KEY);
      // phones render at most 60 frames a second (or 30 to save battery) even on 90/120 Hz screens
      this.fpsCap = isTouch ? (store.get(FPS_KEY) === '30' ? 30 : 60) : 0;
      if (!QUALITY[this.qName]) this.qName = 'medium';
      this.q = Object.assign({}, QUALITY[this.qName]);
      const canvas = $('c');
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.aa || !isTouch, powerPreference: 'high-performance', stencil: false });
      const r = this.renderer;
      // phones lose the GL context when the app is sent to the background for long; save and
      // come back with a fresh page instead of a black screen
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (this.playing) this.save();
      });
      canvas.addEventListener('webglcontextrestored', () => location.reload());
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.0;
      r.shadowMap.enabled = this.q.shadows;
      // on phones the sun's shadow map is redrawn every other frame
      r.shadowMap.autoUpdate = !isTouch;
      r.shadowMap.type = this.qName === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      this.pr = Math.min(window.devicePixelRatio || 1, this.q.pr);
      r.setPixelRatio(this.pr);
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.2, 1400);
      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.input = new DR.Input();
      this.hud = new DR.HUD();
      this.audio = new DR.Audio();
      this.audio.setMuted(store.get(SND_KEY) === 'off');
      this.weather = new Weather();
      this.events = [];
      this.fleet = [];
      this.active = 0;
      this.playing = false;
      this.paused = false;
      this.acc = 0;
      this.last = performance.now();
      this.t = 0;
      this.fpsT = 0;
      this.fpsN = 0;
      this.stuckT = 0;
      this.rollT = 0;
      this.hintT = 0;
      this.hudT = 0;
      this.saveT = 0;
      this.slowT = 0;
      this.hints = {};
      this.actionJob = null;
      this.trial = null;
      this.zone = null;
    }
    get v() {
      return this.fleet[this.active];
    }
    resize() {
      const w = window.innerWidth,
        h = window.innerHeight;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.fov = w < h ? 72 : 60;
      this.camera.updateProjectionMatrix();
      if (this.particles) this.particles.mat.uniforms.uScale.value = (h * this.pr) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    }
    progress(f, text) {
      $('loadBar').style.width = Math.round(f * 100) + '%';
      $('loadTxt').textContent = text;
    }

    async load() {
      this.progress(0.02, 'Loading fonts');
      if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
      const W = (this.W = new DR.World(DR.WORLD_SEED));
      this.T = W.T;
      const steps = W.steps();
      const total = steps.length + 4;
      for (let i = 0; i < steps.length; i++) {
        this.progress((i + 1) / total, steps[i][0]);
        await frame();
        steps[i][1]();
      }
      this.progress((steps.length + 1) / total, 'Growing the forest');
      await frame();
      this.scenery = new DR.Scenery(W, this.renderer, this.scene, this.q);
      this.scenery.build();
      this.people = new DR.People(this.scene, W);
      this.debris = new DR.Debris(this.scene, this.q.shadows ? 160 : 90);
      this.progress((steps.length + 2) / total, 'Drawing the map');
      await frame();
      this.maps = new DR.Maps(W);
      this.P = new DR.Progress(W);
      this.P.load();
      this.P.refillJobs();
      this.router = new Router(W);
      this.P.onEvent = (e) => this.onProgress(e);
      if (this.P.s.revealed) this.maps.decode(this.P.s.revealed);
      // the Hare's detailed model: lighter meshes on phones and low settings
      if (DR.HareAsset) {
        const lod = this.qName === 'high' ? '' : 'm';
        const label = 'Unpacking the Hare 4x4';
        this.progress((steps.length + 2.5) / total, label);
        await DR.HareAsset.load(lod, (b) => this.progress((steps.length + 2.5) / total, `${label} (${(b / 1048576).toFixed(1)} MB)`));
      }
      this.progress((steps.length + 3) / total, 'Fuelling the trucks');
      await frame();
      this.buildFleet();
      this.particles = new DR.Particles(this.scene, 2000);
      this.clods = new DR.MudClods(this.scene, this.qName === 'high' ? 420 : this.qName === 'medium' ? 260 : 150, W);
      this.tracks = new DR.TyreTracks(this.scene, this.qName === 'high' ? 4000 : this.qName === 'medium' ? 2800 : 1500);
      this.rope = new DR.Rope(this.scene);
      this.strap = new DR.Strap(this.scene);
      this.cam = new CamCtl(this.camera, W);
      this.cam.yaw = 2.3;
      this.input.camDrag = (dx, dy) => this.cam.drag(dx, dy);
      this.input.camZoom = (f) => this.cam.zoomBy(f);
      this.input.onKey = (code) => this.key(code);
      // headlights: one spot light that rides on the active vehicle
      this.spot = new THREE.SpotLight(0xfff0d0, 0, 70, 0.62, 0.55, 2);
      this.spot.add(this.spot.target);
      this.attachSpot();
      this.maps.reveal(W.loc.garage.x, W.loc.garage.z, 80);
      for (const id in this.P.s.scouted) if (W.loc[id] && W.loc[id].reveal) this.maps.reveal(W.loc[id].x, W.loc[id].z, W.loc[id].reveal);
      for (const id in this.P.s.caches) this.scenery.setCacheFound(+id);
      this.scenery.setDelivered(this.P.s.stats.sawLogs || 0);
      // let every truck settle on its springs
      for (let i = 0; i < 240; i++) this.physics(DT, { gas: 0, brake: 0, steer: 0 }, true);
      for (const v of this.fleet) {
        v.prevPos.copy(v.pos);
        v.prevQuat.copy(v.quat);
      }
      this.resize();
      this.T.update(this.v.pos.x, this.v.pos.z, this.q.nearR, this.q.midR, 999, true);
      this.menu = new DR.Menu(this);
      this.customUI = new DR.Customize(this);
      this.progress(1, 'Ready');
      this.bindUI();
      this.hud.career(this.P);
      const r = this.P.rankInfo();
      const done = Object.keys(this.P.s.done).length;
      $('careerLine').textContent = done || r.xp ? `Rank ${r.rank} ${r.name} · ${DR.fmtMoney(this.P.s.money)} · ${done}/${DR.CONTRACTS.length} contracts` : '';
      const b = $('bStart');
      b.disabled = false;
      b.textContent = done || r.xp ? 'Continue' : 'Drive';
      b.focus({ preventScroll: true });
      requestAnimationFrame((t) => this.loop(t));
    }

    // ---------------- fleet ----------------
    // soft dark patch under a truck that grounds it (ambient occlusion the shadow map misses)
    makeBlob(v) {
      if (!this.blobTex) {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const x = c.getContext('2d');
        const g = x.createRadialGradient(64, 64, 8, 64, 64, 64);
        g.addColorStop(0, 'rgba(0,0,0,0.62)');
        g.addColorStop(0.55, 'rgba(0,0,0,0.38)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, 128, 128);
        this.blobTex = new THREE.CanvasTexture(c);
        this.blobGeo = new THREE.PlaneGeometry(1, 1);
        this.blobGeo.rotateX(-Math.PI / 2);
      }
      const m = new THREE.Mesh(this.blobGeo, new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      m.renderOrder = 1;
      const sz = v.spec.size;
      m.userData.sx = sz[0] * 1.35;
      m.userData.sz = sz[2] * 1.15;
      this.scene.add(m);
      return m;
    }
    placeBlob(v) {
      const b = v.blob,
        T = this.T;
      const p = v.model.group.position;
      const h = T.height(p.x, p.z);
      const above = p.y - h;
      b.visible = v.model.group.visible && above < 4;
      if (!b.visible) return;
      const n = T.normal(p.x, p.z, this._bn || (this._bn = new V3()));
      b.position.set(p.x, h + 0.03, p.z);
      b.quaternion.setFromUnitVectors(_UP, n);
      b.rotateY(v.yaw());
      b.scale.set(b.userData.sx, 1, b.userData.sz);
      b.material.opacity = DR.clamp(1.4 - above / 2.2, 0, 1);
    }
    makeVehicle(id, up) {
      const v = new DR.Vehicle(DR.SPECS[id], this.W, up);
      v.id = id;
      v.model = DR.buildVehicleModel(v.spec);
      DR.setSupplies(v.model, (v.up && v.up.sup) || []);
      v.blob = this.makeBlob(v);
      v.events = this.events;
      v.awake = 1;
      v.still = 0;
      this.scene.add(v.model.group);
      return v;
    }
    rebuildModel(v) {
      const old = v.model;
      v.model = DR.buildVehicleModel(v.spec);
      DR.setSupplies(v.model, v.up.sup || []);
      this.scene.remove(old.group);
      this.scene.add(v.model.group);
      if (v === this.v) this.attachSpot();
    }
    buildFleet() {
      const P = this.P,
        W = this.W;
      let i = 0;
      for (const f of P.s.fleet) {
        const v = this.makeVehicle(f.id, f.up);
        v.owned = true;
        if (typeof f.x === 'number' && isFinite(f.x) && isFinite(f.z)) {
          v.place(DR.clamp(f.x, 4, W.size - 4), DR.clamp(f.z, 4, W.size - 4), +f.yaw || 0);
          v.fuel = DR.clamp(+f.fuel || 0, 0, v.spec.fuelCap);
          v.damage = DR.clamp(+f.damage || 0, 0, v.spec.dmgMax);
          v.mud = DR.clamp(+f.mud || 0, 0, 1);
          if (f.cargo && DR.CARGO[f.cargo.kind]) v.setCargo(f.cargo.kind, f.cargo.n | 0);
        } else this.parkAtGarage(v, i);
        this.fleet.push(v);
        i++;
      }
      // abandoned trucks wait where they were left until they are recovered
      for (const a of W.abandoned) {
        if (P.owns(a.id)) continue;
        const v = this.makeVehicle(a.id, {});
        v.owned = false;
        v.place(a.x, a.z, a.yaw);
        v.fuel = v.spec.fuelCap * 0.3;
        v.damage = v.spec.dmgMax * 0.35;
        v.mud = 0.6;
        this.fleet.push(v);
      }
      const act = this.fleet.findIndex((v) => v.owned && v.id === P.s.activeId);
      this.active = act >= 0 ? act : 0;
    }
    // first free parking spot in the garage yard
    parkAtGarage(v, hint) {
      const g = this.W.loc.garage;
      const spots = [[-3, -4], [4, -5], [-3, 5], [5, 6], [0, 13], [-10, -1], [12, -6], [-6, 14]];
      let best = spots[(hint || 0) % spots.length];
      for (const s of spots) {
        const x = g.x + s[0],
          z = g.z + s[1];
        const free = this.fleet.every((o) => o === v || Math.hypot(o.pos.x - x, o.pos.z - z) > o.spec.bound + v.spec.bound + 1);
        if (free && this.clearAt(x, z, v.spec.bound + 0.5)) {
          best = s;
          break;
        }
      }
      v.place(g.x + best[0], g.z + best[1], g.parkYaw !== undefined ? g.parkYaw : Math.PI);
      v.awake = 1;
    }
    // no static obstacle within rad of (x, z)
    clearAt(x, z, rad) {
      for (const c of this.W.query(x, z, rad + 6, [])) {
        if (c.type === 2) {
          const dx = x - c.x,
            dz = z - c.z;
          const lx = Math.abs(dx * c.c + dz * c.s) - c.hx,
            lz = Math.abs(-dx * c.s + dz * c.c) - c.hz;
          if (Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) < rad) return false;
        } else if (Math.hypot(x - c.x, z - c.z) < rad + c.r) return false;
      }
      return true;
    }
    attachSpot() {
      const v = this.v;
      const lp = v.spec.lightPt;
      this.spot.position.set(lp[0], lp[1], lp[2]);
      this.spot.target.position.set(0, -1.2, 12);
      v.model.group.add(this.spot);
    }
    nearbyVehicles(v, r) {
      return this.fleet.filter((o) => o !== v && o.pos.distanceTo(v.pos) < r);
    }
    buy(id) {
      const sp = DR.SPECS[id],
        P = this.P;
      if (P.owns(id) || P.rank < sp.rank || P.s.money < sp.price) return;
      P.spend(sp.price);
      // a bought truck replaces an unrecovered abandoned one of the same model
      const lost = this.fleet.find((o) => o.id === id && !o.owned);
      if (lost) this.removeVehicle(lost);
      P.addVehicle(id);
      const v = this.makeVehicle(id, {});
      v.owned = true;
      this.fleet.push(v);
      this.parkAtGarage(v, this.fleet.length);
      this.audio.chime();
      this.hud.popup(sp.name, ['Bought for ' + DR.fmtMoney(sp.price), 'Parked at ' + this.W.loc.garage.name], 'medal');
      this.save();
      this.menu.render();
    }
    removeVehicle(v) {
      const i = this.fleet.indexOf(v);
      if (i < 0) return;
      const cur = this.v;
      this.scene.remove(v.model.group);
      this.scene.remove(v.blob);
      this.fleet.splice(i, 1);
      this.active = Math.max(0, this.fleet.indexOf(cur));
    }
    // paint schemes are free and can be swapped at the workshop
    setLivery(v, i) {
      if (!this.inShop(v)) return;
      const up = Object.assign({}, v.up, { livery: i });
      v.applyUpgrades(up);
      this.P.fleetEntry(v.id).up = up;
      this.rebuildModel(v);
      this.hud.toast(`${v.base.name}: repainted`, 'good');
      this.save();
      this.menu.render();
    }
    fitUpgrade(v, slot, level) {
      const U = DR.UPGRADES[slot],
        P = this.P;
      if (!this.inShop(v) || P.rank < U.rank[level] || P.s.money < U.price[level]) return;
      P.spend(U.price[level]);
      const up = Object.assign({}, v.up, { [slot]: level });
      v.applyUpgrades(up);
      P.fleetEntry(v.id).up = up;
      this.rebuildModel(v);
      this.audio.chime();
      this.hud.toast(`${v.base.name}: ${U.levels[level]} fitted`, 'good');
      this.save();
      this.menu.render();
    }
    inGarage(v) {
      const g = this.W.loc.garage;
      return Math.hypot(v.pos.x - g.x, v.pos.z - g.z) < g.pad;
    }
    // Khan Bahadar Autos: everything that changes a truck is done in this yard
    inShop(v) {
      const k = this.W.loc.kba;
      return !!k && Math.hypot(v.pos.x - k.x, v.pos.z - k.z) < k.pad;
    }
    // suspension lift and tyre size: one level at a time, replacing what is fitted
    fitMod(v, key, level) {
      const M = DR.MODS[key],
        P = this.P;
      const cur = v.up[key] || 0;
      if (!this.inShop(v) || level === cur || P.rank < M.rank[level]) return;
      const cost = level > cur ? M.price[level] : 150;
      if (P.s.money < cost) return;
      P.spend(cost);
      this.applyUp(v, { [key]: level });
      this.audio.chime();
      this.hud.toast(`${v.base.name}: ${M.levels[level]} fitted by Khan Bahadar Autos`, 'good');
    }
    // paint, roof colour and stripes
    restyle(v, key, val) {
      const P = this.P,
        cost = DR.MOD_PRICE[key] || 0;
      if (!this.inShop(v) || P.s.money < cost) return;
      P.spend(cost);
      const ch = { [key]: val };
      if (key === 'paint') ch.livery = 0;
      this.applyUp(v, ch);
      this.audio.chime();
      const what = key === 'stripes' ? (val ? 'stripes on' : 'stripes off') : key === 'roof' ? 'roof ' + DR.ROOFS[val].name.toLowerCase() : key === 'rims' ? DR.RIMS[val].name.toLowerCase() + ' rims' : DR.PAINTS[val].name.toLowerCase() + ' paint';
      this.hud.toast(`${v.base.name}: ${what}`, 'good');
    }
    // tyres: any type, swapped on the rims (a small fee to go back to all-terrains)
    fitTyres(v, i) {
      const U = DR.UPGRADES.tires,
        P = this.P;
      const cur = v.up.tires || 0;
      if (!this.inShop(v) || i === cur || P.rank < U.rank[i]) return;
      const cost = i ? U.price[i] : 150;
      if (P.s.money < cost) return;
      P.spend(cost);
      this.applyUp(v, { tires: i });
      this.audio.chime();
      this.hud.toast(`${v.base.name}: ${U.levels[i].toLowerCase()} tyres fitted`, 'good');
    }
    // bolt-on equipment: fit, or take off for free
    fitEquip(v, key) {
      const E = DR.EQUIP[key],
        P = this.P;
      if (!this.inShop(v)) return;
      if (v.up[key]) {
        this.applyUp(v, { [key]: 0 });
        if (key === 'ctis') v.airDown = false;
        this.hud.toast(`${v.base.name}: ${E.name.toLowerCase()} removed`, 'info');
        return;
      }
      if (P.rank < E.rank || P.s.money < E.price) return;
      P.spend(E.price);
      this.applyUp(v, { [key]: 1 });
      this.audio.chime();
      this.hud.toast(`${v.base.name}: ${E.name.toLowerCase()} fitted by Khan Bahadar Autos`, 'good');
    }
    applyUp(v, ch) {
      const up = Object.assign({}, v.up, ch);
      v.applyUpgrades(up);
      this.P.fleetEntry(v.id).up = up;
      this.rebuildModel(v);
      this.save();
      this.menu.render();
    }
    // which tread pattern a truck's tyres press into the ground
    treadOf(v) {
      const T = DR.TyreTracks.TREADS;
      if (v.spec.tyreType) return T[v.spec.tyreType] !== undefined ? T[v.spec.tyreType] : T.mt;
      if (v.id === 'otter') return T.ball;
      if (v.id === 'beaver') return T.ag;
      return v.id === 'hare' || v.up.tires ? T.mt : T.at;
    }
    setTarget(id) {
      this.goal = id;
      this.routeT = 0;
    }
    openShop() {
      if (this.v.owned && this.inShop(this.v)) return this.openCustomize();
      this.menu.tab = 'shop';
      this.openMenu();
    }

    // ---------------- Khan Bahadar Autos: the Customize screen ----------------
    // The truck rolls into the clear bay of the workshop, nose to the open front, and the camera
    // frames whatever part is being worked on. Physics waits until the truck drives out again.
    openCustomize() {
      const v = this.v,
        k = this.W.loc.kba;
      if (!this.playing || this.custom || !v.owned || !this.inShop(v)) return;
      this.cancelTrial && this.cancelTrial('Trial cancelled: at the workshop');
      this.input.clear();
      const L = v.spec.size[2];
      const cx = k.x + Math.min(7.4 + L / 2, 15.6 - L / 2);
      this.custom = { v, ret: { x: v.pos.x, z: v.pos.z, yaw: v.yaw() } };
      v.winch = null;
      if (v.tow) v.dropTow();
      v.place(cx, k.z + 3.1, -Math.PI / 2);
      this.settle(1.2);
      this.paused = true;
      this.cam.show = { focus: 'all', yaw: 0.75, pitch: 0.2, dist: v.spec.cam.dist * 0.72, dyaw: 0, dpitch: 0, tgt: v.pos.clone(), box: { x0: k.x + 7.4, x1: k.x + 15.4, z0: k.z - 5.6, z1: k.z + 5.6, y1: k.y + 4.3 } };
      this.cam.zoom = 1;
      this.scenery.garageLights && this.scenery.garageLights(true);
      this.customUI.show(v);
    }
    closeCustomize() {
      const c = this.custom;
      if (!c) return;
      this.customUI.hide();
      this.cam.show = null;
      this.cam.init = false;
      this.scenery.garageLights && this.scenery.garageLights(false);
      // back out into the yard where the truck came in
      const k = this.W.loc.kba;
      const r = c.ret;
      const inBay = r.x > k.x + 6.5 && Math.abs(r.z - k.z) < 6.5;
      c.v.place(inBay ? k.x + 2 : r.x, inBay ? k.z : r.z, inBay ? -Math.PI / 2 : r.yaw);
      this.custom = null;
      this.settle(0.6);
      this.paused = false;
      this.last = performance.now();
      this.save();
    }
    // let a placed truck settle on its springs before anyone sees it
    settle(secs) {
      const ctl = { gas: 0, brake: 0, steer: 0, reel: false, handbrake: true };
      for (let i = 0; i < secs / DT; i++) this.physics(DT, ctl, false);
    }
    customFocus(name) {
      if (this.cam.show && this.cam.show.focus !== name) {
        this.cam.show.focus = name;
        this.cam.show.dyaw = 0;
        this.cam.show.dpitch = 0;
      }
    }
    // buy (or swap to an owned) item from one customize category
    fitItem(v, c, it, cost) {
      const P = this.P;
      if (!this.custom || this.custom.v !== v || (it.rank && P.rank < it.rank) || P.s.money < cost) return false;
      if (cost) P.spend(cost);
      const up = v.up,
        ch = {};
      if (c.parts) ch.parts = Object.assign({}, up.parts || {}, { [c.key]: it.id });
      else if (c.key === 'stripes') ch.stripes = it.id;
      else if (c.key === 'roofcol') ch.roof = it.id;
      else ch[c.up] = it.id;
      if (c.key === 'paint') ch.livery = 0;
      if (!c.per) ch.own = Object.assign({}, up.own || {}, { [c.key + ':' + it.id]: 1 });
      if (c.key === 'air' && !it.id) v.airDown = false;
      this.applyUp(v, ch);
      // supplies that no longer fit come back off the truck, refunded
      const sup = v.up.sup || [];
      while (sup.length > v.spec.slots) P.earn ? P.earn(DR.SUPPLY[sup.pop()].price) : (P.s.money += DR.SUPPLY[sup.pop()].price);
      DR.setSupplies(v.model, sup);
      this.audio.chime();
      this.hud.toast(`${v.base.name}: ${it.name.toLowerCase()} ${c.per ? 'done' : 'fitted'}`, 'good');
      return true;
    }
    addSupply(v, kind) {
      const S = DR.SUPPLY[kind],
        P = this.P;
      const sup = (v.up.sup || []).slice();
      if (!S || sup.length >= v.spec.slots || P.s.money < S.price) return false;
      P.spend(S.price);
      sup.push(kind);
      this.setSup(v, sup);
      return true;
    }
    removeSupply(v, i) {
      const sup = (v.up.sup || []).slice();
      const k = sup.splice(i, 1)[0];
      if (!k) return;
      this.P.s.money += DR.SUPPLY[k].price;
      this.setSup(v, sup);
    }
    // fill the empty slots: fuel first, then repair kits and recovery boards in turn
    fillSupplies(v) {
      const order = ['fuel', 'repair', 'boards'];
      let i = (v.up.sup || []).length;
      while (this.addSupply(v, order[i % 3])) i++;
      this.audio.chime();
    }
    setSup(v, sup) {
      v.up = Object.assign({}, v.up, { sup });
      this.P.fleetEntry(v.id).up = v.up;
      DR.setSupplies(v.model, sup);
      this.save();
    }
    // out on the trail: use one of the supplies the truck carries
    useSupply(kind) {
      const v = this.v,
        sp = v.spec;
      if (!this.playing || this.paused || !v.owned) return;
      const sup = (v.up.sup || []).slice();
      const i = sup.lastIndexOf(kind);
      const S = DR.SUPPLY[kind];
      if (i < 0) return this.hud.toast(`No ${S.name.toLowerCase()}s on board. Khan Bahadar Autos sells them.`, 'warn');
      if (kind === 'fuel') {
        if (v.fuel > sp.fuelCap - 1) return this.hud.toast('The tank is full', 'warn');
        v.fuel = Math.min(sp.fuelCap, v.fuel + Math.max(20, sp.fuelCap * 0.12));
        this.hud.toast(`Fuel can emptied into the tank: ${Math.round(v.fuel)} L`, 'good');
      } else if (kind === 'repair') {
        if (v.damage < 1) return this.hud.toast('Nothing to repair', 'warn');
        v.damage = Math.max(0, v.damage - sp.dmgMax * 0.25);
        if (v.model.undent) v.model.undent(0.35);
        this.hud.toast('Patched up with the repair kit', 'good');
      } else if (kind === 'boards') {
        if (Math.abs(v.speedF) > 3) return this.hud.toast('Stop first, then lay the boards', 'warn');
        v.boardT = 8;
        v.boardD = 0;
        this.layBoards(v);
        this.hud.toast('Boards under the tyres: ease on the gas', 'good');
      }
      sup.splice(i, 1);
      this.setSup(v, sup);
      this.audio.thud && this.audio.thud(1);
    }
    // A truck went through a prop: the prop disappears and its pieces fly off the way the truck
    // was going, with a crack of wood, the clang of a drum or the snap of a young tree
    smash(b) {
      const pr = b.prop,
        D = this.debris,
        r = Math.random;
      this.scenery.showProp(pr, false);
      const sp = Math.hypot(b.vx, b.vz);
      const c = Math.cos(pr.yaw),
        s = -Math.sin(pr.yaw);
      const piece = (shape, x, y, z, sx, sy, sz, hex, up) => {
        D.spawn(shape, x, y, z, sx, sy, sz, hex, b.vx * (0.45 + r() * 0.5) + (r() - 0.5) * 2, (up || 1.6) + r() * 2 + sp * 0.12, b.vz * (0.45 + r() * 0.5) + (r() - 0.5) * 2, (r() - 0.5) * 12, (r() - 0.5) * 8, (r() - 0.5) * 12, pr.yaw);
      };
      const y = pr.y,
        A = this.audio.ctx ? this.audio : null;
      if (pr.kind === 'fence') {
        for (const sd of [-1, 1]) piece('box', pr.x + c * sd * 1.2, y + 0.55, pr.z + s * sd * 1.2, 0.11, 1.2, 0.11, 0x5a4632);
        for (const hy of [0.45, 0.92]) for (const sd of [-1, 1]) piece('box', pr.x + c * sd * 0.62, y + hy, pr.z + s * sd * 0.62, 1.25, 0.11, 0.045, 0x7d6449);
        if (A) A.burst('bandpass', 1300, 2, 0.14, 0.14), A.tone('triangle', 240, 90, 0.06, 0.16);
      } else if (pr.kind === 'crate') {
        const n = pr.stack === 2 ? 2 : 1;
        for (let k = 0; k < n; k++) for (let i = 0; i < 6; i++) piece('box', pr.x + (r() - 0.5) * 0.6, y + 0.4 + k * 0.8, pr.z + (r() - 0.5) * 0.6, 0.8, 0.16, 0.03, i % 2 ? 0xa07848 : 0x6e5236, 2);
        if (A) A.burst('bandpass', 1700, 2.5, 0.12, 0.1), A.burst('bandpass', 900, 2, 0.08, 0.16, 0.04);
      } else if (pr.kind === 'barrel') {
        D.spawn('cyl', pr.x, y + 0.45, pr.z, 0.6, 0.9, 0.6, 0x4a5a6a, b.vx * 0.9, 1.2 + sp * 0.1, b.vz * 0.9, (r() - 0.5) * 6, 0, (r() - 0.5) * 6, 0);
        if (A) A.tone('square', 330, 170, 0.07, 0.3), A.burst('highpass', 2600, 1, 0.05, 0.2);
      } else if (pr.kind === 'post') {
        piece('box', pr.x, y + 0.55, pr.z, 0.11, 1.15, 0.11, 0xe8e6df, 2.2);
        if (A) A.burst('bandpass', 2000, 3, 0.1, 0.08);
      } else if (pr.kind === 'sapling') {
        // the young tree snaps at the base and topples the way the truck was going
        const k = pr.s || 1,
          fx = b.vx / (sp || 1),
          fz = b.vz / (sp || 1);
        D.spawn('cyl', pr.x + fx * 0.6, y + 1.2 * k, pr.z + fz * 0.6, 0.08 * k, 2.4 * k, 0.08 * k, 0x4a3726, fx * 1.2, 0.5, fz * 1.2, fz * 3.2, 0, -fx * 3.2, 0);
        D.spawn('cone', pr.x + fx * 0.9, y + 1.6 * k, pr.z + fz * 0.9, 1.3 * k, 1.9 * k, 1.3 * k, 0x2f4428, fx * 1.6, 0.6, fz * 1.6, fz * 3.0, 0, -fx * 3.0, 0);
        if (A) A.burst('bandpass', 2400, 3, 0.12, 0.09), A.burst('bandpass', 700, 1.5, 0.08, 0.3, 0.05);
      }
      if (pr.kind !== 'post') this.cam.shake = Math.max(this.cam.shake, 0.25);
    }
    // recovery boards on the ground under the driven wheels, nose of each board ahead of the tyre
    layBoards(v) {
      if (!this.boardGeo) {
        const b = new THREE.BoxGeometry(0.32, 0.05, 1.05);
        this.boardGeo = b;
        this.boardMat = new THREE.MeshStandardMaterial({ color: 0xe0a81a, roughness: 0.6 });
      }
      this.boards = this.boards || [];
      const fy = v.yaw();
      for (const w of v.wheels) {
        if (!w.driven) continue;
        const p = w.contact || v.toWorld([w.x, 0, w.z], new V3());
        const m = new THREE.Mesh(this.boardGeo, this.boardMat);
        const x = p.x + Math.sin(fy) * 0.45,
          z = p.z + Math.cos(fy) * 0.45;
        m.position.set(x, this.T.height(x, z) + 0.03, z);
        m.rotation.y = fy;
        m.castShadow = m.receiveShadow = true;
        this.scene.add(m);
        this.boards.push({ m, t: 40 });
      }
    }

    // ---------------- save ----------------
    save() {
      const P = this.P;
      for (const v of this.fleet) {
        if (!v.owned) continue;
        const f = P.fleetEntry(v.id);
        if (!f) continue;
        Object.assign(f, {
          up: v.up,
          x: +v.pos.x.toFixed(2),
          z: +v.pos.z.toFixed(2),
          yaw: +v.yaw().toFixed(3),
          fuel: +v.fuel.toFixed(1),
          damage: +v.damage.toFixed(1),
          mud: +v.mud.toFixed(2),
          cargo: v.cargo.n ? { kind: v.cargo.kind, n: v.cargo.n } : null,
        });
      }
      P.save({ revealed: this.maps.encode(), activeId: this.v.owned ? this.v.id : P.s.activeId });
    }

    // ---------------- UI wiring ----------------
    bindUI() {
      const tap = (id, fn) => {
        const el = $(id);
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          fn();
        });
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fn();
          }
        });
      };
      $('bStart').addEventListener('click', () => this.start());
      tap('tAwd', () => this.toggle('awd'));
      tap('tDiff', () => this.toggle('diff'));
      tap('tGear', () => this.toggle('gear'));
      tap('tWinch', () => this.toggle('winch'));
      tap('tAir', () => this.toggle('air'));
      tap('tLight', () => this.toggle('lights'));
      tap('tCam', () => this.toggle('cam'));
      tap('tSwitch', () => this.switchVehicle());
      tap('tSup', () => $('supPop').classList.toggle('hidden'));
      tap('uFuel', () => this.useSupply('fuel'));
      tap('uRepair', () => this.useSupply('repair'));
      tap('uBoards', () => this.useSupply('boards'));
      const horn = $('tHorn');
      const hornOn = (on) => (e) => {
        e.preventDefault();
        this.input.touchHorn = on;
        horn.classList.toggle('on', on);
      };
      horn.addEventListener('pointerdown', hornOn(true));
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) horn.addEventListener(ev, hornOn(false));
      tap('bMenu', () => this.openMenu());
      tap('action', () => this.doAction(0));
      tap('action2', () => this.doAction(1));
      $('bResume').addEventListener('click', () => this.closeMenu());
      $('bRecover').addEventListener('click', () => {
        this.cancelTrial('Trial cancelled: truck recovered');
        this.v.recover();
        this.closeMenu();
        this.hud.toast('Recovered: the truck is back on its wheels', 'good');
      });
      $('bTow').addEventListener('click', () => {
        const v = this.v;
        this.cancelTrial('Trial cancelled: towed');
        const fee = v.owned ? this.P.spend(200) : 0;
        if (v.owned) this.parkAtGarage(v, 0);
        else {
          const a = this.W.abandoned.find((o) => o.id === v.id);
          v.place(a.x, a.z, a.yaw);
        }
        v.prevPos.copy(v.pos);
        v.prevQuat.copy(v.quat);
        this.cam.init = false;
        this.closeMenu();
        this.hud.toast(v.owned ? `Towed back to the garage${fee ? ' for ' + DR.fmtMoney(fee) : ''}` : 'Towed back to where you found it', 'good');
      });
      $('bDump').addEventListener('click', () => {
        const v = this.v;
        if (!v.cargo.n) return;
        v.setCargo(null, 0);
        this.closeMenu();
        this.hud.toast('Cargo dumped', 'warn');
      });
      let resetArmed = 0;
      $('bReset').addEventListener('click', () => {
        const b = $('bReset');
        if (performance.now() - resetArmed > 3000) {
          resetArmed = performance.now();
          b.textContent = 'Tap again to erase your career';
          return;
        }
        this.P.wipe();
        try {
          location.reload();
        } catch (e) {
          /* ignore */
        }
      });
      for (const segId of ['qualSeg', 'qualSeg2']) {
        $(segId).querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this.setQuality(b.dataset.q)));
      }
      $('sndSeg').querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => {
          const off = b.dataset.s === 'off';
          this.audio.setMuted(off);
          store.set(SND_KEY, off ? 'off' : 'on');
          this.syncSeg();
        })
      );
      $('wxSeg').querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => {
          this.P.s.weather = b.dataset.w === 'on';
          this.syncSeg();
        })
      );
      $('hudSeg').querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => {
          document.documentElement.style.setProperty('--hs', b.dataset.h);
          store.set(HUD_KEY, b.dataset.h);
          this.hud.cluster.sized = false;
          this.syncSeg();
        })
      );
      // the frame cap only applies on phones and tablets
      $('fpsSeg').classList.toggle('hidden', !isTouch);
      $('fpsSeg').querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => {
          this.fpsCap = +b.dataset.f;
          store.set(FPS_KEY, b.dataset.f);
          this.nextT = 0;
          this.syncSeg();
        })
      );
      $('bDone').addEventListener('click', () => {
        $('done').classList.add('hidden');
        this.paused = false;
        this.last = performance.now();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          if (this.playing) this.save();
          if (this.audio.ctx) this.audio.ctx.suspend();
        } else if (this.audio.ctx && this.playing) this.audio.ctx.resume();
      });
      window.addEventListener('pagehide', () => this.playing && this.save());
      this.syncSeg();
    }
    syncSeg() {
      for (const segId of ['qualSeg', 'qualSeg2']) $(segId).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.q === this.qName));
      $('sndSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.s === 'off') === this.audio.muted));
      $('wxSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.w === 'on') === this.P.s.weather));
      const hs = getComputedStyle(document.documentElement).getPropertyValue('--hs').trim();
      $('hudSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.h === hs));
      $('fpsSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.f === this.fpsCap));
    }
    setQuality(name) {
      if (!QUALITY[name]) return;
      this.qChosen = true;
      this.qName = name;
      store.set(Q_KEY, name);
      const q = QUALITY[name];
      Object.assign(this.q, q);
      this.pr = Math.min(window.devicePixelRatio || 1, q.pr);
      this.renderer.setPixelRatio(this.pr);
      this.resize();
      this.scenery.setFogDensity(q.fog);
      const r = this.renderer;
      if (r.shadowMap.enabled !== q.shadows) {
        r.shadowMap.enabled = q.shadows;
        this.scene.traverse((o) => {
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true));
        });
      }
      const sun = this.scenery.sun;
      sun.castShadow = q.shadows;
      if (sun.shadow.mapSize.x !== q.shadowSize) {
        sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
        if (sun.shadow.map) {
          sun.shadow.map.dispose();
          sun.shadow.map = null;
        }
      }
      for (const c of this.scenery.cells) for (const m of c.meshes) m.castShadow = q.shadows && q.treeShadows;
      this.scenery.clearGrass();
      this.syncSeg();
    }

    start() {
      $('start').classList.add('hidden');
      $('hud').classList.remove('hidden');
      this.playing = true;
      this.audio.start();
      this.audio.crank(this.v.spec.mass > 5000);
      this.cam.yaw = this.v.yaw() + Math.PI;
      this.cam.init = false;
      if (isTouch) {
        const de = document.documentElement;
        try {
          const p = de.requestFullscreen ? de.requestFullscreen({ navigationUI: 'hide' }) : null;
          if (p && p.then)
            p.then(() => {
              try {
                screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {});
              } catch (e) {
                /* not supported */
              }
            }).catch(() => {});
        } catch (e) {
          /* fullscreen refused */
        }
      }
      const c = this.P.tracked();
      if (!Object.keys(this.P.s.done).length) this.hud.toast('Take the Hare up the trail to the Hill lookout. Open the menu for contracts.', 'good', 6500);
      else if (c) this.hud.toast('Welcome back. Tracking: ' + c.title, 'good', 5000);
    }

    key(code) {
      if (!this.playing) return;
      if (this.custom) {
        if (code === 'KeyM' || code === 'Escape') this.closeCustomize();
        return;
      }
      if (code === 'KeyM' || code === 'Escape') return this.paused ? this.closeMenu() : this.openMenu();
      if (this.paused) return;
      const map = { KeyF: 'awd', KeyX: 'diff', KeyG: 'gear', KeyQ: 'winch', KeyL: 'lights', KeyC: 'cam', KeyP: 'air' };
      if (map[code]) this.toggle(map[code]);
      else if (code === 'KeyV') this.switchVehicle();
      else if (code === 'KeyR') {
        this.cancelTrial('Trial cancelled: truck recovered');
        this.v.recover();
        this.hud.toast('Recovered', 'good');
      } else if (code === 'Enter') this.doAction(0);
      else if (code === 'Backslash') this.doAction(1);
      else if (code === 'Digit1') this.useSupply('fuel');
      else if (code === 'Digit2') this.useSupply('repair');
      else if (code === 'Digit3') this.useSupply('boards');
    }
    toggle(what) {
      if (!this.playing || this.paused) return;
      const v = this.v;
      if (what === 'awd') {
        v.awd = !v.awd;
        if (!this.hints.awd) {
          this.hints.awd = 1;
          this.hud.toast(v.awd ? 'AWD on: front axle driven, uses more fuel' : 'AWD off: rear wheels only');
        }
      } else if (what === 'diff') {
        if (!v.spec.diffLock) {
          this.hud.toast(`The ${v.base.name} has open diffs. Fit locking diffs at the garage.`, 'warn');
          return;
        }
        v.diff = !v.diff;
        if (v.diff) {
          let om = 0,
            n = 0;
          for (const w of v.wheels)
            if (w.driven) {
              om += w.omega * w.r;
              n++;
            }
          for (const w of v.wheels) if (w.driven) w.omega = om / n / w.r;
        }
        if (!this.hints.diff) {
          this.hints.diff = 1;
          this.hud.toast('Diff lock: all driven wheels turn together. Turn it off to steer tighter.');
        }
      } else if (what === 'gear') {
        v.gear = v.gear === 'A' ? 'L' : v.gear === 'L' ? 'R' : 'A';
        if (v.gear === 'L' && !this.hints.low) {
          this.hints.low = 1;
          this.hud.toast('Low gear: slow, strong and less wheelspin');
        }
      } else if (what === 'winch') {
        if (v.winch) {
          v.dropWinch();
          this.hud.toast('Winch released');
        } else {
          const got = v.attachWinch(this.nearbyVehicles(v, 40));
          if (got) {
            const st = this.P.s.stats;
            st.winches++;
            if (st.winches >= 25) this.P.unlock('winch25');
            if (got instanceof DR.Vehicle) {
              got.awake = 1;
              this.hud.toast(`Winch hooked to the ${got.base.name}. Reel in to pull.`, 'good');
            } else this.hud.toast('Winch hooked. Hold Reel in and give it gas', 'good');
          } else this.hud.toast('No tree or truck within ' + v.spec.winch.range + ' m to hook', 'warn');
        }
      } else if (what === 'lights') {
        v.lights = !v.lights;
      } else if (what === 'air') {
        if (!v.spec.ctis) {
          this.hud.toast('Fit the air-down kit at Khan Bahadar Autos', 'warn');
          return;
        }
        v.airDown = !v.airDown;
        this.hud.toast(v.airDown ? 'Tyres aired down: more grip in mud and sand, keep it slow' : 'Tyres pumped back up', 'info', 2200);
      } else if (what === 'cam') {
        const V = this.cam.nextView();
        this.hud.toast(V.name, 'info', 1200);
      }
    }
    switchVehicle() {
      if (!this.playing || this.paused) return;
      const n = this.fleet.length;
      for (let k = 1; k < n; k++) {
        const i = (this.active + k) % n;
        if (this.fleet[i].owned) return this.activate(i);
      }
    }
    activate(i) {
      if (i === this.active || !this.fleet[i]) return;
      this.cancelTrial('Trial cancelled: you switched trucks');
      const old = this.v;
      old.awake = 1;
      old.still = 0;
      this.actionJob = null;
      this.active = i;
      this.attachSpot();
      const v = this.v;
      v.awake = 1;
      this.cam.yaw = v.yaw() + Math.PI;
      this.cam.init = false;
      this.input.clear();
      this.audio.crank(v.spec.mass > 5000);
      this.hud.toast('Now driving the ' + v.base.name, 'good');
    }

    // ---------------- menu ----------------
    openMenu() {
      if (!this.playing) return;
      this.paused = true;
      this.input.clear();
      $('menu').classList.remove('hidden');
      this.menu.render();
    }
    closeMenu() {
      $('menu').classList.add('hidden');
      this.paused = false;
      this.last = performance.now();
    }
    // Android back button (called by the app): dismiss the season card, else open or close the
    // pause menu. On the title screen it returns false and the app closes.
    onBack() {
      if (!this.playing) return false;
      if (this.custom) this.closeCustomize();
      else if (!$('done').classList.contains('hidden')) $('bDone').click();
      else if (!$('menu').classList.contains('hidden')) this.closeMenu();
      else this.openMenu();
      return true;
    }
    drawBigMap() {
      this.maps.drawBig(this.mapData());
    }
    mapData() {
      const marks = [];
      const P = this.P,
        L = this.W.loc;
      const tr = P.tracked();
      for (const c of P.active()) {
        const hi = c === tr;
        if (c.from) marks.push({ loc: L[c.from], hi });
        if (c.to) marks.push({ loc: L[c.to], hi });
      }
      if (this.trial) marks.push({ loc: L[this.trial.def.to], hi: true });
      const extra = this.fleet.filter((v) => !v.owned && v !== this.v).map((v) => ({ x: v.pos.x, z: v.pos.z, yaw: v.yaw(), hi: tr && tr.veh === v.id, always: tr && tr.veh === v.id }));
      const caches = this.W.caches.map((c) => ({ x: c.x, z: c.z, found: !!P.s.caches[c.id] }));
      const vehicles = this.fleet.filter((v) => v.owned || v === this.v);
      return { vehicles, active: vehicles.indexOf(this.v), marks, caches, extra, route: this.route ? this.route.pts : null };
    }

    // ---------------- objectives, zones and actions ----------------
    objective() {
      const P = this.P,
        L = this.W.loc,
        v = this.v;
      if (this.trial) return { text: `${this.trial.def.title}: reach the ${L[this.trial.def.to].name}`, target: L[this.trial.def.to] };
      if (!v.owned) return { text: `Drive the ${v.base.name} to the ${L.garage.name}`, target: L.garage };
      // a place picked from a menu ("show the way") leads until the truck gets there
      if (this.goal) {
        const l = L[this.goal];
        if (l && Math.hypot(v.pos.x - l.x, v.pos.z - l.z) > l.r) return { text: `Drive to ${l.name}`, target: l };
        this.goal = null;
      }
      let c = P.tracked();
      // a loaded truck is steered to whichever contract wants its cargo
      if (v.cargo.n && !(c && c.type === 'deliver' && c.kind === v.cargo.kind)) {
        const o = P.active().find((x) => x.type === 'deliver' && x.kind === v.cargo.kind && P.progressOf(x) < x.n);
        if (o) c = o;
      }
      if (!c) return { text: 'Free roam', sub: 'Hunt caches and medals' };
      if (c.type === 'scout') return { text: `Reach the ${L[c.to].name}`, target: L[c.to] };
      if (c.type === 'recover') {
        const o = this.fleet.find((x) => x.id === c.veh && !x.owned);
        return o ? { text: `Find the ${o.base.name}`, target: { x: o.pos.x, z: o.pos.z } } : { text: c.title };
      }
      const nm = DR.CARGO[c.kind].name,
        pg = `${P.progressOf(c)}/${c.n}`,
        prog = P.progressOf(c) / c.n;
      if (v.cargo.n && v.cargo.kind === c.kind) return { text: `Deliver ${nm.toLowerCase()} to the ${L[c.to].name} (${pg})`, target: L[c.to], prog };
      if (v.capacityFor(c.kind) > 0) return { text: `Load ${nm.toLowerCase()} at the ${L[c.from].name} (${pg})`, target: L[c.from], prog };
      const fits = this.fleet.filter((o) => o.owned && o.capacityFor(c.kind) > 0).map((o) => o.base.name.split(' ')[0]);
      return { text: `${nm} need a bigger truck (${pg})`, target: L[c.from], sub: fits.length ? 'Switch to: ' + fits.join(', ') : 'Buy one in the garage menu' };
    }
    zoneOf(v) {
      for (const l of this.W.locations) if (Math.hypot(v.pos.x - l.x, v.pos.z - l.z) < l.r + 1.5) return l;
      return null;
    }
    actionsFor(v, zone) {
      const out = [];
      const P = this.P,
        sp = v.spec;
      if (this.trial) return out;
      // take over an abandoned truck parked nearby
      for (const o of this.fleet) {
        if (o === v || o.owned) continue;
        if (o.pos.distanceTo(v.pos) < v.spec.bound + o.spec.bound + 4) out.push({ id: 'take', veh: o, text: `Take the wheel: ${o.base.name}`, time: 0.5 });
      }
      // tow strap: hook any truck whose recovery point is within reach of one of ours
      if (v.tow) out.unshift({ id: 'untow', text: `Unhook strap: ${v.tow.veh.base.name.split(' ')[0]}`, time: 0.4 });
      else {
        for (const o of this.fleet) {
          if (o === v || o.towedBy || o.pos.distanceTo(v.pos) > v.spec.size[2] / 2 + o.spec.size[2] / 2 + 9) continue;
          let near = false;
          for (const a of v.towPoints()) {
            const wa = v.toWorld(a, this._ta || (this._ta = new V3()));
            for (const b of o.towPoints()) if (wa.distanceTo(o.toWorld(b, this._tb || (this._tb = new V3()))) < 9) near = true;
          }
          if (near) {
            // an abandoned truck is there to be driven away: towing it is the second choice
            const a = { id: 'tow', veh: o, text: `Tow strap: ${o.base.name.split(' ')[0]}`, time: 0.6 };
            if (o.owned) out.unshift(a);
            else out.push(a);
            break;
          }
        }
      }
      if (zone) {
        const c = v.cargo;
        if (c.n && P.wanted(c.kind, zone.id) > 0) out.push({ id: 'deliver', text: `Deliver ${kindName(c.kind)} (${Math.min(c.n, P.wanted(c.kind, zone.id))})`, time: 1.1, unit: true });
        const k = zone.produces;
        const needed = k && P.active().some((o) => o.type === 'deliver' && o.kind === k && o.to !== zone.id && P.progressOf(o) < o.n);
        if (needed && v.capacityFor(k) > 0 && (!c.n || c.kind === k) && c.n < v.capacityFor(k)) out.push({ id: 'load', kind: k, text: `Load ${kindName(k)} (${c.n}/${v.capacityFor(k)})`, time: 1.3, unit: true });
        if (zone.service === 'full' && (v.damage > 0.5 || v.fuel < sp.fuelCap - 0.5 || v.mud > 0.25)) out.push({ id: 'service', text: `Repair & refuel ${DR.fmtMoney(this.serviceCost(v, true))}`, time: 1.6 });
        else if (zone.service && v.fuel < sp.fuelCap - 0.5) out.push({ id: 'refuel', text: `Refuel ${DR.fmtMoney(this.serviceCost(v, false))}`, time: 1.4 });
        if (c.n && c.kind === k) out.push({ id: 'unload', text: 'Unload', time: 0.9, unit: true, alt: true });
        if (zone.shop && v.owned) out.push({ id: 'shop', text: 'Customize at Khan Bahadar Autos', time: 0.2 });
        // one trial button at a time: the first without gold yet (the menu lists them all)
        const t = v.owned && P.trialsAt(zone.id).find((x) => P.s.medals[x.id] !== 0);
        if (t) out.push({ id: 'trial', t, text: `Trial: ${t.title}`, time: 0.3, alt: true });
      }
      return out.slice(0, 2);
    }
    serviceCost(v, full) {
      const fuel = Math.max(0, v.spec.fuelCap - v.fuel) * 0.4;
      const fix = full ? (v.damage / v.spec.dmgMax) * 600 : 0;
      return Math.round(fuel + fix);
    }
    doAction(i) {
      if (!this.playing || this.paused || this.actionJob) return;
      const a = this.curActions && this.curActions[i];
      if (!a) return;
      const v = this.v;
      if (Math.abs(v.speedF) > 1.5) {
        this.hud.toast('Stop the truck first', 'warn');
        return;
      }
      if (a.id === 'load') v.haulDmg0 = v.cargo.n ? v.haulDmg0 : v.damage;
      this.actionJob = { a, t: 0, v, zone: this.zone };
    }
    // returns true when a unit-by-unit action should keep going
    finishAction(job) {
      const v = job.v,
        P = this.P,
        a = job.a,
        zone = this.zone;
      if (a.id === 'service') {
        const cost = P.spend(this.serviceCost(v, true));
        v.damage = 0;
        v.fuel = v.spec.fuelCap;
        v.mud = 0.02;
        v.flooded = 0;
        for (const w of v.wheels) w.clog = 0;
        if (v.model.mudMap) v.model.mudMap.clear();
        if (v.model.undent) v.model.undent(1);
        this.hud.toast(`Repaired, refuelled and hosed down${cost ? ' · ' + DR.fmtMoney(cost) : ''}`, 'good');
      } else if (a.id === 'refuel') {
        const cost = P.spend(this.serviceCost(v, false));
        v.fuel = v.spec.fuelCap;
        this.hud.toast(`Tank full${cost ? ' · ' + DR.fmtMoney(cost) : ''}`, 'good');
      } else if (a.id === 'load') {
        v.setCargo(a.kind, v.cargo.n + 1);
        this.audio.thud(2.5);
        if (v.cargo.n >= v.capacityFor(a.kind)) {
          this.hud.toast(`Loaded ${v.cargo.n} × ${kindName(a.kind)}. Drive gently.`, 'good');
          return false;
        }
        return true;
      } else if (a.id === 'unload') {
        v.setCargo(v.cargo.kind, v.cargo.n - 1);
        return v.cargo.n > 0;
      } else if (a.id === 'deliver') {
        const kind = v.cargo.kind;
        const careful = v.damage - (v.haulDmg0 === undefined ? v.damage : v.haulDmg0) < v.spec.dmgMax * 0.03;
        const c = P.deliverUnit(kind, zone.id, careful);
        if (!c) return false;
        v.setCargo(kind, v.cargo.n - 1);
        if (kind === 'logs' && zone.id === 'sawmill') {
          P.s.stats.sawLogs = (P.s.stats.sawLogs || 0) + 1;
          this.scenery.setDelivered(P.s.stats.sawLogs);
        }
        this.audio.chime();
        this.save();
        return v.cargo.n > 0 && P.wanted(kind, zone.id) > 0;
      } else if (a.id === 'take') {
        this.activate(this.fleet.indexOf(a.veh));
        this.hud.toast(`The ${a.veh.base.name} is low on fuel and battered. Nurse it to the ${this.W.loc.garage.name}.`, 'warn', 5000);
      } else if (a.id === 'trial') {
        this.startTrial(a.t);
      } else if (a.id === 'shop') {
        this.openCustomize();
        return false;
      } else if (a.id === 'tow') {
        const o = v.attachTow([a.veh]);
        if (o) this.hud.toast(`Strap hooked to the ${o.base.name}. Drive away gently: take up the slack, then pull.`, 'good', 4500);
        else this.hud.toast('Move closer: the strap reaches 9 m', 'warn');
        return false;
      } else if (a.id === 'untow') {
        v.dropTow();
        this.hud.toast('Tow strap unhooked', 'good');
        return false;
      }
      this.save();
      return false;
    }
    startTrial(t) {
      const v = this.v;
      if (!v.owned) return;
      this.trial = { def: t, time: 0, v };
      this.audio.chime();
      this.hud.popup(t.title, [`Reach the ${this.W.loc[t.to].name}`, `Gold ${t.medals[0]} s · Silver ${t.medals[1]} s · Bronze ${t.medals[2]} s`], 'medal');
    }
    cancelTrial(msg) {
      if (!this.trial) return;
      this.trial = null;
      if (msg) this.hud.toast(msg, 'warn');
    }
    onProgress(e) {
      const H = this.hud;
      if (e.type === 'reward') {
        if (e.label.startsWith('Achievement')) return;
        if (e.big) H.popup(e.label, [`+${DR.fmtMoney(e.money)}  ·  +${e.xp} XP`]);
        else H.toast(`+${DR.fmtMoney(e.money)}${e.xp ? ' · +' + e.xp + ' XP' : ''} · ${e.label}`, 'good', 3200);
        this.audio.chime();
      } else if (e.type === 'rank') {
        H.popup(`Rank ${e.rank}`, [e.name, 'New trucks, upgrades and contracts may be open'], 'rank');
      } else if (e.type === 'ach') {
        H.popup(e.a.name, ['Achievement unlocked', e.a.desc, '+$250 · +60 XP'], 'ach');
      } else if (e.type === 'opened') {
        for (const c of e.list) H.toast((c.side ? 'New side job: ' : 'New contract: ') + c.title, 'good', 4500);
      } else if (e.type === 'scouted') {
        this.maps.reveal(e.loc.x, e.loc.z, e.loc.reveal || 120);
        H.toast(`${e.loc.name} reached. The map around it is revealed.`, 'good', 4500);
      } else if (e.type === 'contract') {
        if (!e.c.side && DR.CONTRACTS.every((c) => this.P.isDone(c.id))) {
          $('doneTxt').textContent = `Every contract in the valley is done. You drove ${this.P.s.stats.km.toFixed(1)} km and delivered ${this.P.s.stats.delivered} loads. Keep chasing medals, caches and achievements.`;
          $('done').classList.remove('hidden');
          this.paused = true;
          this.input.clear();
        }
      }
      this.hud.career(this.P);
    }

    logic(dt, v) {
      const P = this.P,
        W = this.W,
        st = P.s.stats;
      const sp = Math.abs(v.speedF);
      st.km += (sp * dt) / 1000;
      // zones: scouting, recovery, trials
      const zone = this.zoneOf(v);
      if (zone !== this.zone) {
        this.zone = zone;
        if (zone) {
          if (v.owned) P.reached(zone.id);
          if (!v.owned && zone.id === 'garage') {
            v.owned = true;
            P.addVehicle(v.id);
            P.recovered(v.id);
            this.hud.toast(`The ${v.base.name} joins your fleet`, 'good', 5000);
            this.save();
          }
        }
      }
      // towers count even when the truck stops short of the ring
      for (const l of W.locations) if (l.scout && !P.s.scouted[l.id] && v.owned && Math.hypot(v.pos.x - l.x, v.pos.z - l.z) < l.r + 4) P.reached(l.id);
      if (this.trial) {
        const t = this.trial;
        t.time += dt;
        if (zone && zone.id === t.def.to) {
          const res = P.finishTrial(t.def, t.time);
          this.trial = null;
          if (!res.paid) this.hud.popup(t.def.title, [DR.fmtTime(t.time) + (res.best ? '  ·  new best' : ''), res.medal >= 0 ? DR.MEDALS[res.medal] + ' pace' : 'No medal this time'], 'medal');
          this.save();
        } else if (t.time > 900) this.cancelTrial('Trial timed out');
      }
      // supply caches
      this.cacheT = (this.cacheT || 0) - dt;
      if (this.cacheT <= 0) {
        this.cacheT = 0.25;
        for (const c of W.caches) {
          if (P.s.caches[c.id]) continue;
          if (Math.abs(c.x - v.pos.x) < 5 && Math.abs(c.z - v.pos.z) < 5 && Math.hypot(c.x - v.pos.x, c.z - v.pos.z) < v.spec.bound * 0.6 + 2.5) {
            P.foundCache(c.id, W.caches.length);
            this.scenery.setCacheFound(c.id);
          }
        }
      }
      // actions
      const acts = this.actionsFor(v, zone);
      this.curActions = acts;
      let shown = acts;
      if (this.actionJob) {
        const j = this.actionJob;
        j.t += dt;
        if (Math.abs(v.speedF) > 1.5 || j.v !== v || j.zone !== zone) this.actionJob = null;
        else if (j.t >= j.a.time) {
          const again = this.finishAction(j);
          this.actionJob = again ? { a: j.a, t: 0, v, zone } : null;
        }
        if (this.actionJob) shown = [Object.assign({}, this.actionJob.a, { text: this.actionJob.a.text.replace(/\s*\(.*\)$/, '') + '…', prog: this.actionJob.t / this.actionJob.a.time })];
      }
      this.hud.actions(shown);
      // warnings and gameplay checks
      const up = new V3(0, 1, 0).applyQuaternion(v.quat);
      this.rollT = up.y < 0.35 ? this.rollT + dt : 0;
      if (this.rollT > 1.0 && v.cargo.n) {
        v.setCargo(null, 0);
        this.hud.toast('The load spilled! Cargo lost.', 'warn', 4500);
      }
      if (v.submerged > 0.5 && v.flooded < 0.05) P.unlock('deep');
      if (v.mud >= 0.99) P.unlock('muddy');
      if (st.km >= 25) P.unlock('marathon');
      if (v.winch && v.winch.veh && v.winch.tension > 1000) P.unlock('tow');
      const tryingNoGo = (this.input.gas > 0.4 || this.input.brake > 0.4) && sp < 0.5;
      this.stuckT = tryingNoGo ? this.stuckT + dt : Math.max(0, this.stuckT - dt * 2);
      let warn = '',
        bad = false;
      if (v.flooded > 0.15) {
        warn = v.flooded >= 1 ? 'Engine flooded! Back out of the deep water' : 'Water reaching the air intake';
        bad = true;
      } else if (v.fuel <= 0) {
        warn = 'Out of fuel. Open the menu and tow to the depot';
        bad = true;
      } else if (v.damage >= v.spec.dmgMax) {
        warn = 'Critical damage, limping. Repair at the depot or fuel stop';
        bad = true;
      } else if (this.rollT > 1.5) {
        warn = 'Rolled over. Recover from the menu (or press R)';
        bad = true;
      } else if (this.stuckT > 2.5) {
        const tips = [];
        if (!v.awd) tips.push('AWD');
        if (!v.diff && v.spec.diffLock) tips.push('Diff lock');
        if (v.gear === 'A') tips.push('Low gear');
        tips.push('Winch');
        warn = 'Stuck? Try ' + tips.slice(0, 3).join(', ');
      } else if (v.clog > 0.6) warn = 'Tyres clogged with mud. Ease off or find firm ground';
      else if (v.fuel / v.spec.fuelCap < 0.12) warn = 'Low fuel';
      else if (zone && zone.produces && !v.cargo.n && v.capacityFor(zone.produces) === 0 && P.active().some((c) => c.kind === zone.produces)) warn = `The ${v.base.name} cannot carry ${kindName(zone.produces)}`;
      this.hud.warn(warn, bad);
      if (v.impact > 0) {
        this.cam.shake = Math.min(1.2, v.impact / 6);
        this.audio.thud(v.impact);
        v.impact = 0;
      }
      while (this.events.length) {
        const e = this.events.shift();
        if (e === 'rope') this.hud.toast('Winch cable slipped off', 'warn');
        if (e === 'strap') {
          this.hud.toast('The tow strap snapped! Hook it again and take up the slack gently.', 'warn', 4500);
          this.audio.thud && this.audio.thud(4);
          this.cam.shake = Math.max(this.cam.shake, 0.6);
        }
      }
      this.saveT += dt;
      if (this.saveT > 20) {
        this.saveT = 0;
        if (this.maps.revealedPct() >= 0.75) P.unlock('map75');
        this.save();
      }
    }

    // ---------------- physics for the whole fleet ----------------
    physics(dt, ctl, settleAll) {
      const W = this.W,
        act = this.v;
      const dyn = (this._dyn = this._dyn || []);
      dyn.length = 0;
      for (const o of this.fleet) dyn.push(o.asCollider());
      W.dynamic = dyn;
      act.step(dt, ctl);
      const idle = this._idle || (this._idle = { gas: 0, brake: 0, steer: 0, off: true });
      const towed = this._towed || (this._towed = { gas: 0, brake: 0, steer: 0, off: true, neutral: true });
      for (const o of this.fleet) {
        if (o === act) continue;
        const near = settleAll || Math.abs(o.pos.x - act.pos.x) + Math.abs(o.pos.z - act.pos.z) < 160;
        if (!near) continue;
        if (!(o.awake || o.towedBy || o.winch || settleAll)) continue;
        let c = idle;
        if (o.towedBy) {
          c = o._towCtl || (o._towCtl = { gas: 0, brake: 0, steer: 0, off: true, neutral: true });
          const tw = o.towedBy.tow;
          if (tw && tw.veh === o) {
            // the towed truck's wheels follow the strap: front hook steers ahead, rear hook steers backwards
            const hp = o.towedBy.toWorld(tw.a, this._tv || (this._tv = new V3()));
            const want = Math.atan2(hp.x - o.pos.x, hp.z - o.pos.z);
            const rear = tw.b[2] < 0;
            const da = wrapA(want - o.yaw() - (rear ? Math.PI : 0));
            c.steer = DR.clamp((rear ? 1.6 : -1.6) * da, -1, 1);
          } else c = towed;
        }
        o.step(dt, c);
        if (o.vel.lengthSq() < 0.004 && o.angVel.lengthSq() < 0.004 && !o.towedBy) {
          o.still += dt;
          if (o.still > 1.5) o.awake = 0;
        } else o.still = 0;
      }
    }

    effects(dt, v) {
      const P = this.particles,
        sp = v.spec,
        M = DR.MAT,
        W = this.W;
      const up = new V3(0, 1, 0).applyQuaternion(v.quat);
      let splash = 0;
      for (const w of v.wheels) {
        if (!w.grounded) continue;
        const soft = w.mat === M.MUD || w.mat === M.DEEP;
        const sl = Math.abs(w.slip),
          spd = Math.abs(w.vLong);
        const dirS = Math.sign(w.omega) || 1;
        if (w.water || v.submerged > 0.05) {
          const wl = W.waterAt(w.cp.x, w.cp.z);
          const amt = (spd + sl) * 0.5 * dt * 30;
          splash += Math.min(1, (spd + sl) * 0.15);
          const muddy = wl > W.waterY + 0.3;
          for (let k = 0; k < Math.min(5, amt); k++) {
            if (Math.random() > amt - k) break;
            P.emit(w.cp.x, wl + 0.05, w.cp.z, w.side.x * (Math.random() - 0.5) * 3 - w.fw.x * dirS * 1.5, 1.5 + Math.random() * 2.8 + spd * 0.25, w.side.z * (Math.random() - 0.5) * 3 - w.fw.z * dirS * 1.5, muddy ? 0x9a8a6a : 0xd2d8d3, 0.5, 0.32 + Math.random() * 0.2, 0.8, { grav: 7, drag: 0.6 });
          }
          // ripples ring outward on the surface
          if (spd > 1 && Math.random() < dt * 8) P.emit(w.cp.x, wl + 0.03, w.cp.z, 0, 0, 0, muddy ? 0x8a7a5a : 0xcfd6d2, 0.35, 0.4, 0.9, { grav: 0, drag: 0, grow: 3.2 });
        } else if (soft || w.mat === M.DIRT || w.mat === M.MOSS || w.mat === M.GRASS || w.mat === M.SNOW) {
          const amt = (soft ? 1 : 0.3) * (Math.max(0, sl - 0.7) * 0.9 + (soft ? spd * 0.12 : 0)) * dt * 30;
          if (soft) splash += Math.min(1, sl * 0.12);
          const snow = w.mat === M.SNOW;
          const mudCol = () => (snow ? 0xe8eae8 : soft ? (Math.random() < 0.5 ? 0x251d15 : 0x31271d) : 0x4c4034);
          // the tyre throws mud up its own side of the truck: arch, sill and the panels behind it
          const MMp = v.model.mudMap;
          if (MMp && (soft || w.mat === M.DIRT || w.mat === M.SAND) && Math.random() < dt * (soft ? 26 : 7) * Math.min(1.6, (Math.abs(w.slip) + spd) * 0.22)) {
            const back = (w.omega >= 0 ? 1 : -1) * (spd > 0.5 || Math.abs(w.slip) > 1 ? 1 : 0);
            const zz = w.z - back * w.r * (0.2 + Math.random() * 1.9);
            const hi = Math.random() < 0.25;
            const yy = w.y - w.s + w.r * (hi ? 0.8 + Math.random() * 2.2 : Math.random() * 1.5 - 0.5);
            MMp.splat(zz, yy, w.left, hi ? 0.06 + Math.random() * 0.12 : 0.14 + Math.random() * 0.32 + (w.clog || 0) * 0.2, soft ? 0.3 + Math.random() * 0.55 : 0.18);
          }
          // proper lumps: lit 3D clods leave the top of a spinning tyre and land as splats
          if (soft || w.mat === M.DIRT) {
            const ca = amt * (soft ? 0.45 : 0.15);
            for (let k = 0; k < Math.min(3, ca); k++) {
              if (Math.random() > ca - k) break;
              // mud leaves the tread behind the contact patch, along the tyre's surface: low and
              // back off a spinning wheel (roost), up and over when it rolls
              const th = 0.3 + Math.random() * 1.1;
              const bx = -w.fw.x * dirS,
                bz = -w.fw.z * dirS;
              const tang = Math.abs(w.omega * w.r) * (0.55 + Math.random() * 0.25) + 0.6;
              const lat = (Math.random() - 0.5) * w.wid;
              this.clods.emit(
                w.cp.x + bx * Math.sin(th) * w.r + w.side.x * lat, w.cp.y + w.r - Math.cos(th) * w.r, w.cp.z + bz * Math.sin(th) * w.r + w.side.z * lat,
                bx * tang * Math.cos(th) + w.side.x * (Math.random() - 0.5) * 1.6 + v.vel.x, tang * Math.sin(th) + Math.random() * 1.2, bz * tang * Math.cos(th) + w.side.z * (Math.random() - 0.5) * 1.6 + v.vel.z,
                0.035 + Math.random() * 0.06 + (w.clog || 0) * 0.04, mudCol()
              );
            }
          }
          for (let k = 0; k < Math.min(6, amt); k++) {
            if (Math.random() > amt - k) break;
            const kick = Math.min(sl, 7) * 0.55;
            // roost: clumps leave the top-rear of a spinning tyre along the tread
            const top = Math.random() < Math.min(0.7, sl * 0.12);
            const ox = top ? -w.fw.x * dirS * w.r * 0.85 : -w.fw.x * dirS * w.r * 0.6,
              oz = top ? -w.fw.z * dirS * w.r * 0.85 : -w.fw.z * dirS * w.r * 0.6;
            P.emit(
              w.cp.x + ox, w.cp.y + (top ? w.r * 1.1 : 0.15), w.cp.z + oz,
              -w.fw.x * dirS * kick * (top ? 1.4 : 1) + (Math.random() - 0.5) * 1.6, (top ? 2.2 : 1.4) + Math.random() * 2.6 + kick * 0.25, -w.fw.z * dirS * kick * (top ? 1.4 : 1) + (Math.random() - 0.5) * 1.6,
              mudCol(), 0.95, 0.05 + Math.random() * 0.09 + (w.clog || 0) * 0.05, 1.2, { grav: 9.8, drag: 0.3 }
            );
          }
          // rolling through slop throws a fine sheet of spray out to the side, with a few lumps
          if (soft && spd > 1.5) {
            const sh = Math.min(5, (spd - 1.5) * dt * 26 * (0.5 + DR.weather.wet * 0.5));
            if (Math.random() < sh * 0.25) {
              const out = w.left ? 1 : -1;
              this.clods.emit(
                w.cp.x + w.side.x * out * w.wid * 0.6, w.cp.y + 0.08, w.cp.z + w.side.z * out * w.wid * 0.6,
                w.side.x * out * (1.2 + Math.random() * 2.2) + v.vel.x * 0.5, 1.1 + Math.random() * 2.2, w.side.z * out * (1.2 + Math.random() * 2.2) + v.vel.z * 0.5,
                0.03 + Math.random() * 0.05, mudCol()
              );
            }
            for (let k = 0; k < sh; k++) {
              if (Math.random() > sh - k) break;
              const out = w.left ? 1 : -1;
              P.emit(
                w.cp.x + w.side.x * out * w.wid * 0.5, w.cp.y + 0.05, w.cp.z + w.side.z * out * w.wid * 0.5,
                w.side.x * out * (1 + Math.random() * 2) - w.fw.x * dirS * spd * 0.3, 0.8 + Math.random() * 1.8, w.side.z * out * (1 + Math.random() * 2) - w.fw.z * dirS * spd * 0.3,
                mudCol(), 0.92, 0.045 + Math.random() * 0.05, 0.8, { grav: 9.8, drag: 0.5 }
              );
            }
          }
          if (!soft && spd > 7 && Math.random() < 0.25) P.emit(w.cp.x, w.cp.y + 0.3, w.cp.z, Math.random() - 0.5, 0.6, Math.random() - 0.5, snow ? 0xf2f2f0 : 0xb3a588, 0.16, 0.8, 1.6, { grav: -0.1, drag: 1.5, grow: 1.4 });
        }
      }
      // clogged tyres shed lumps of mud as they speed up on firmer ground
      for (const w of v.wheels) {
        const rim = Math.abs(w.omega * w.r);
        if ((w.clog || 0) < 0.25 || rim < 3 || Math.random() > dt * w.clog * rim * 1.6) continue;
        const a = Math.random() * Math.PI * 2;
        const hub = v.toWorld([w.x, w.y - w.s, w.z], new V3());
        const ca = Math.cos(a),
          sa = Math.sin(a);
        const dx = w.fw.x * ca * w.r,
          dz = w.fw.z * ca * w.r;
        this.clods.emit(hub.x + dx, hub.y + sa * w.r, hub.z + dz, w.fw.x * ca * rim * 0.6 - w.fw.x * sa * rim * 0.4 + v.vel.x * 0.7, sa * rim * 0.5 + 1.5, w.fw.z * ca * rim * 0.6 - w.fw.z * sa * rim * 0.4 + v.vel.z * 0.7, 0.04 + w.clog * 0.06, 0x3a2c1f);
      }
      // drips: fresh mud and water run off the underside once the truck climbs out
      if (v.submerged > 0.05) this.dripT = 5;
      else this.dripT = Math.max(0, (this.dripT || 0) - dt);
      const dripMud = v.model.wet * v.mud;
      const dripRate = this.dripT * 3 + dripMud * 6;
      if (dripRate > 0.05 && Math.random() < dt * dripRate) {
        const b = sp.size;
        const p0 = v.toWorld([(Math.random() - 0.5) * b[0] * 0.9, -0.15 + Math.random() * 0.25, (Math.random() - 0.5) * b[2] * 0.85], new V3());
        const water = this.dripT > 0 && Math.random() < 0.7;
        P.emit(p0.x, p0.y, p0.z, 0, -0.3, 0, water ? 0xb8c0bd : 0x3b2e21, water ? 0.55 : 0.9, 0.04 + Math.random() * 0.03, 0.9, { grav: 9.8, drag: 0.1 });
      }
      if (v.rpm > 0 && Math.random() < 0.25 + v.thr * 0.7) {
        const e = v.toWorld(sp.exhaust, new V3());
        const puff = v.thr > 0.8 && Math.random() < 0.2;
        P.emit(e.x, e.y, e.z, up.x * 0.8 + (Math.random() - 0.5) * 0.3, 0.6 + v.thr * 0.8, up.z * 0.8 + (Math.random() - 0.5) * 0.3, puff ? 0x24241f : 0x3f3f3b, 0.12 + v.thr * 0.2 + (puff ? 0.15 : 0), 0.22, 1.3, { grav: -0.5, drag: 1.4, grow: 1.3 });
      }
      return splash;
    }

    loop(t) {
      requestAnimationFrame((tt) => this.loop(tt));
      if (this.fpsCap) {
        // frame cap: skip callbacks that come early, keeping the average at the cap (2 of 3
        // frames on a 90 Hz screen, every other frame at 120 Hz)
        const step = 1000 / this.fpsCap;
        if (this.nextT && t < this.nextT - 2.5) return;
        this.nextT = Math.max((this.nextT || t) + step, t);
      }
      let dt = (t - this.last) / 1000;
      this.last = t;
      if (!(dt > 0)) dt = 1 / 60;
      dt = Math.min(dt, 0.05);
      this.t += dt;
      const v = this.v;
      this.input.update(dt);
      const run = this.playing && !this.paused;
      let alpha = 1;
      if (run) {
        const ctl = { gas: this.input.gas, brake: this.input.brake, steer: this.input.steer, reel: this.input.reel, handbrake: this.input.handbrake };
        this.acc += dt;
        let n = 0;
        while (this.acc >= DT && n < 5) {
          this.physics(DT, ctl, false);
          this.acc -= DT;
          n++;
        }
        if (n >= 5) this.acc = 0;
        alpha = this.acc / DT;
        this.logic(dt, v);
        this.weather.update(dt, this.P.s.weather);
      }
      const o = { brake: this.input.brake > 0.1, reeling: run && v.winch && this.input.reel };
      for (const f of this.fleet) {
        const g = f.model.group;
        if (f === v) {
          g.position.lerpVectors(f.prevPos, f.pos, alpha);
          g.quaternion.slerpQuaternions(f.prevQuat, f.quat, alpha);
        } else {
          g.position.copy(f.pos);
          g.quaternion.copy(f.quat);
        }
        const near = f === v || f.pos.distanceTo(v.pos) < 140;
        g.visible = near;
        if (near) f.model.update(f, run ? dt : 0, this.t, f === v ? o : null);
        this.placeBlob(f);
      }
      // a light bar throws the beam much further and wider
      this.spot.intensity = v.lights ? (v.spec.lightbar ? 300 : 160) : 0;
      this.spot.distance = v.spec.lightbar ? 120 : 70;
      this.spot.angle = v.spec.lightbar ? 0.82 : 0.62;
      this.cam.update(dt, v, !this.playing);
      const splash = run ? this.effects(dt, v) : 0;
      this.particles.update(dt, this.T);
      this.clods.update(dt, this.T);
      // truck mud: dries over a couple of minutes, washes off in deep water
      for (const o of this.fleet) {
        const MMq = o.model.mudMap;
        if (!MMq || (!o.awake && o !== v && !MMq.dirty)) continue;
        MMq.dryT -= dt;
        if (MMq.dryT <= 0) {
          MMq.dryT = 1;
          MMq.dry(0.012 * (DR.weather.rain > 0.3 ? 0 : 1));
          if (o.submerged > 0.02) MMq.wash(this.W.waterAt(o.pos.x, o.pos.z) - o.pos.y, 0.25);
          else if (DR.weather.rain > 0.5) MMq.wash(3, 0.02);
        }
        MMq.flushT = (MMq.flushT || 0) - dt;
        if (MMq.flushT <= 0) {
          MMq.flushT = 0.12;
          MMq.flush();
        }
      }
      // every truck that moves leaves its tread in the ground
      for (const o of this.fleet) {
        if (!o.awake && o !== v) continue;
        const tread = this.treadOf(o);
        for (const w of o.wheels) {
          if (w.grounded) this.tracks.lay(w, tread, this.T);
          else if (w._tk) w._tk.on = false;
        }
      }
      this.tracks.update(dt);
      this.scenery.setWeather(this.weather.rain, this.weather.wet);
      this.scenery.update(dt, this.camera, v.model.group.position);
      this.hud.tick(dt);
      this.hintT -= dt;
      if (this.hintT < 0) {
        this.hintT = 0.3;
        this.hintAnchor = null;
        if (run && !v.winch && Math.abs(v.speedF) < 2) {
          const ap = v.toWorld(v.spec.winch.pt, new V3());
          const f = new V3(0, 0, 1).applyQuaternion(v.quat);
          this.hintAnchor = this.W.findAnchor(ap.x, ap.y, ap.z, v.spec.winch.range, f.x, f.z);
        }
        if (this.playing) {
          this.maps.reveal(v.pos.x, v.pos.z, 52);
          const obj = this.objective();
          const hi = [];
          const c = this.P.tracked();
          if (this.trial) hi.push(this.trial.def.to);
          else if (!v.owned) hi.push('garage');
          else if (this.goal) hi.push(this.goal);
          else if (c) {
            const loaded = v.cargo.n ? this.P.active().find((x) => x.type === 'deliver' && x.kind === v.cargo.kind) : null;
            if (loaded) hi.push(loaded.to);
            else if (c.type === 'deliver') hi.push(c.from);
            else if (c.to) hi.push(c.to);
          }
          this.scenery.highlight(hi);
          // route along the roads to the objective, refreshed every couple of seconds
          this.routeT = (this.routeT || 0) - 0.3;
          const tgt = obj.target;
          if (!tgt) this.route = null;
          else if (this.routeT <= 0 || !this.route || this.route.tx !== tgt.x || this.route.tz !== tgt.z || this.route.v !== v || Math.hypot(v.pos.x - this.route.fx, v.pos.z - this.route.fz) > 25) {
            // recompute on a timer, when the goal changes, and when the truck jumps (switch, tow, recover)
            this.routeT = 2;
            this.route = this.router.route(v.pos, tgt);
            this.route.tx = tgt.x;
            this.route.tz = tgt.z;
            this.route.v = v;
            this.route.fx = v.pos.x;
            this.route.fz = v.pos.z;
          }
          if (this.route) {
            this.route.pts[0] = { x: v.pos.x, z: v.pos.z };
            obj.road = this.route.road ? this.route.len : 0;
          }
          this.curObj = obj;
        }
      }
      this.rope.update(v, this.hintAnchor, this.t);
      this.strap.update(this.fleet);
      this.people.update(dt, this.t, this.camera, this.fleet, v);
      // smashed props: hide them and throw their pieces; dents into the bodies that took hits
      const bq = this.W.brokenQ;
      if (bq && bq.length) for (const b of bq.splice(0)) this.smash(b);
      this.debris.update(dt, this.T);
      for (const f of this.fleet)
        if (f.dents && f.dents.length) {
          if (f.model.dent) for (const d of f.dents.slice(0, 3)) f.model.dent(d);
          f.dents.length = 0;
        }
      // props come back a few minutes later, once nobody is near
      this.propT = (this.propT || 0) + dt;
      if (this.propT > 5) {
        this.propT = 0;
        const now = performance.now();
        for (const pr of this.W.props || [])
          if (pr.broken && now - pr.brokenAt > 180000 && Math.hypot(pr.x - v.pos.x, pr.z - v.pos.z) > 60) {
            this.W.restoreProp(pr);
            this.scenery.showProp(pr, true);
          }
      }
      // the driver's view hears the cab; the wide view sits further from the truck
      this.audio.interior = this.cam.mode === 1;
      this.audio.extGain = CAM_VIEWS[this.cam.view].id === 'wide' ? 0.8 : CAM_VIEWS[this.cam.view].id === 'close' ? 1.08 : 1;
      this.audio.update(v, splash, run && v.winch && this.input.reel, this.weather.rain, dt);
      this.audio.horn(run && this.input.horn);
      if (this.playing && !this.paused) this.hud.dash(v, dt);
      // recovery boards left on the trail are picked up after a while
      if (this.boards && this.boards.length)
        for (let i = this.boards.length - 1; i >= 0; i--) {
          const b = this.boards[i];
          b.t -= dt;
          if (b.t <= 0) {
            this.scene.remove(b.m);
            this.boards.splice(i, 1);
          }
        }
      if (isTouch && this.q.shadows) this.renderer.shadowMap.needsUpdate = (this.frameN = (this.frameN || 0) + 1) % 2 === 0;
      this.hudT -= dt;
      if (this.playing && this.hudT <= 0) {
        this.hudT = 1 / 15;
        const camYaw = this.cam.mode === 1 ? v.yaw() + Math.PI : this.cam.yaw;
        this.hud.update(v, camYaw, this.curObj, v.pos);
        this.hud.trial(this.trial);
        this.miniT = (this.miniT || 0) + 1;
        if (this.miniT % 2 === 0) this.maps.drawMini(v.pos, camYaw, this.mapData());
      }
      // dynamic resolution keeps phones near 60 fps
      this.fpsT += dt;
      this.fpsN++;
      if (this.fpsT > 2.5) {
        const fps = this.fpsN / this.fpsT;
        this.fpsT = 0;
        this.fpsN = 0;
        const maxPr = Math.min(window.devicePixelRatio || 1, this.q.pr);
        const goal = this.fpsCap || 60;
        let pr = this.pr;
        if (fps < goal * 0.68 && pr > 0.6) pr = Math.max(0.6, pr * 0.85);
        else if (fps > goal * 0.95 && pr < maxPr) pr = Math.min(maxPr, pr * 1.1);
        if (pr !== this.pr) {
          this.pr = pr;
          this.renderer.setPixelRatio(pr);
          this.resize();
        }
        // still slow at the lowest resolution: on a phone, drop to the Low preset once (it is
        // remembered; Settings can raise it again)
        this.slowN = this.playing && isTouch && !this.qChosen && pr <= 0.6 && fps < goal * 0.6 ? (this.slowN || 0) + 1 : 0;
        if (this.slowN >= 2 && this.qName !== 'low') {
          this.qChosen = true;
          this.setQuality('low');
          this.syncSeg();
          this.hud.toast('Graphics set to Low to keep the game smooth. You can change it in Settings.', 'warn', 5000);
        }
      }
      this.renderer.render(this.scene, this.camera);
    }
  }

  const game = new Game();
  DR.game = game;
  game.load().catch((e) => {
    console.error(e);
    $('loadTxt').textContent = 'Could not start: ' + (e && e.message ? e.message : e);
  });
})();
