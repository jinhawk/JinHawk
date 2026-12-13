/* Deep Rut — game bootstrap, loop, camera, objectives */
(function () {
  'use strict';
  const DR = window.DR;
  const $ = (id) => document.getElementById(id);
  const V3 = THREE.Vector3;
  const DT = 1 / 120;
  const GOAL = 4;
  const SAVE_KEY = 'deeprut.save.v1';
  const Q_KEY = 'deeprut.quality';
  const SND_KEY = 'deeprut.sound';

  const QUALITY = {
    low: { pr: 0.8, shadows: false, shadowSize: 512, treeShadows: false, grassDensity: 0, grassDist: 0, drawDist: 120, nearR: 34, midR: 85, fog: 0.0135, aa: false },
    medium: { pr: 1.35, shadows: true, shadowSize: 1024, treeShadows: false, grassDensity: 320, grassDist: 46, drawDist: 150, nearR: 44, midR: 105, fog: 0.0118, aa: false },
    high: { pr: 2, shadows: true, shadowSize: 2048, treeShadows: true, grassDensity: 480, grassDist: 62, drawDist: 180, nearR: 60, midR: 130, fog: 0.0102, aa: true },
  };
  const store = {
    get(k) {
      try {
        return JSON.parse(localStorage.getItem(k));
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
        /* storage unavailable */
      }
    },
  };
  const isTouch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const wrapA = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };

  class CamCtl {
    constructor(cam, world) {
      this.cam = cam;
      this.W = world;
      this.T = world.T;
      this.yaw = 0;
      this.pitch = 0.3;
      this.zoom = 1;
      this.mode = 0;
      this.last = -99;
      this.time = 0;
      this.pos = new V3();
      this.tgt = new V3();
      this.init = false;
      this.shake = 0;
      this.tmp = new V3();
    }
    drag(dx, dy) {
      if (this.mode === 1) return;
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
        g = v.model.group;
      if (this.mode === 1 && !orbit) {
        const seat = this.tmp.set(sp.seat[0], sp.seat[1], sp.seat[2]);
        g.localToWorld(seat);
        cam.position.copy(seat);
        const up = new V3(0, 1, 0).applyQuaternion(g.quaternion);
        cam.up.lerp(up, 0.5).normalize();
        const look = new V3(sp.seat[0], sp.seat[1] - 0.25, sp.seat[2] + 12);
        g.localToWorld(look);
        cam.lookAt(look);
        this.init = false;
        return;
      }
      cam.up.set(0, 1, 0);
      this.tgt.copy(g.position).y += sp.cam.h;
      if (orbit) this.yaw += dt * 0.07;
      else if (this.time - this.last > 1.6 && Math.abs(v.speedF) > 1.2) {
        const behind = v.yaw() + Math.PI;
        this.yaw += wrapA(behind - this.yaw) * (1 - Math.exp(-dt * 1.2));
      }
      const d = sp.cam.dist * this.zoom;
      const cp = Math.cos(this.pitch);
      const want = this.tmp.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(d).add(this.tgt);
      const floor = Math.max(this.T.height(want.x, want.z), this.W.waterY + 0.2) + 0.8;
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
      cam.lookAt(this.tgt);
    }
  }

  class Game {
    constructor() {
      this.qName = store.get(Q_KEY) || (isTouch ? 'medium' : 'high');
      if (!QUALITY[this.qName]) this.qName = 'medium';
      this.q = Object.assign({}, QUALITY[this.qName]);
      const canvas = $('c');
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.q.aa || !isTouch, powerPreference: 'high-performance' });
      const r = this.renderer;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.0;
      r.shadowMap.enabled = this.q.shadows;
      r.shadowMap.type = THREE.PCFShadowMap;
      this.pr = Math.min(window.devicePixelRatio || 1, this.q.pr);
      r.setPixelRatio(this.pr);
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.2, 1200);
      this.resize();
      window.addEventListener('resize', () => this.resize());
      this.input = new DR.Input();
      this.hud = new DR.HUD();
      this.audio = new DR.Audio();
      this.audio.setMuted(store.get(SND_KEY) === 'off');
      this.state = { deliveries: 0, towers: {}, odo: 0, done: false };
      this.events = [];
      this.active = 0;
      this.playing = false;
      this.paused = false;
      this.acc = 0;
      this.last = performance.now();
      this.t = 0;
      this.slow = 0;
      this.fpsT = 0;
      this.fpsN = 0;
      this.stuckT = 0;
      this.rollT = 0;
      this.hintT = 0;
      this.hudT = 0;
      this.saveT = 0;
      this.hints = {};
      this.actionJob = null;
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
      const W = (this.W = new DR.World(1337));
      const steps = W.steps();
      const total = steps.length + 3;
      for (let i = 0; i < steps.length; i++) {
        this.progress((i + 1) / total, steps[i][0]);
        await frame();
        steps[i][1]();
      }
      this.progress((steps.length + 1) / total, 'Growing the forest');
      await frame();
      this.scenery = new DR.Scenery(W, this.renderer, this.scene, this.q);
      this.scenery.build();
      this.progress((steps.length + 2) / total, 'Fuelling the trucks');
      await frame();
      this.vehicles = [new DR.Vehicle(DR.SPECS.marten, W), new DR.Vehicle(DR.SPECS.bison, W)];
      for (const v of this.vehicles) {
        v.model = DR.buildVehicleModel(v.spec);
        v.events = this.events;
        this.scene.add(v.model.group);
      }
      this.spawn(this.vehicles[0]);
      this.spawn(this.vehicles[1]);
      W.dynamic = [];
      this.particles = new DR.Particles(this.scene, 900);
      this.rope = new DR.Rope(this.scene);
      this.maps = new DR.Maps(W);
      this.cam = new CamCtl(this.camera, W);
      this.cam.yaw = 2.3;
      this.input.camDrag = (dx, dy) => this.cam.drag(dx, dy);
      this.input.camZoom = (f) => this.cam.zoomBy(f);
      this.input.onKey = (code) => this.key(code);
      // headlights: one spot light that rides on the active vehicle
      this.spot = new THREE.SpotLight(0xfff0d0, 0, 70, 0.62, 0.55, 2);
      this.spot.add(this.spot.target);
      this.attachSpot();
      this.loadSave();
      // let both trucks settle on their springs
      for (let i = 0; i < 240; i++)
        for (const v of this.vehicles) {
          W.dynamic = [this.vehicles[0] === v ? this.vehicles[1].asCollider() : this.vehicles[0].asCollider()];
          v.step(DT, { gas: 0, brake: 0, steer: 0 });
        }
      for (const v of this.vehicles) {
        v.prevPos.copy(v.pos);
        v.prevQuat.copy(v.quat);
      }
      this.T = W.T;
      this.resize();
      this.T.update(this.vehicles[0].pos.x, this.vehicles[0].pos.z, this.q.nearR, this.q.midR, 999, true);
      this.progress(1, 'Ready');
      this.bindUI();
      const b = $('bStart');
      b.disabled = false;
      b.focus({ preventScroll: true });
      requestAnimationFrame((t) => this.loop(t));
    }

    spawn(v, near) {
      const g = this.W.loc.garage;
      if (v.spec.id === 'marten') v.place(g.x - 5, g.z - 6, Math.PI);
      else v.place(g.x + 6, g.z - 3, Math.PI);
      if (near) v.prevPos.copy(v.pos);
    }
    attachSpot() {
      const v = this.vehicles[this.active];
      const lp = v.spec.lightPt;
      this.spot.position.set(lp[0], lp[1], lp[2]);
      this.spot.target.position.set(0, -1.2, 12);
      v.model.group.add(this.spot);
    }

    // ---------------- save ----------------
    loadSave() {
      const s = store.get(SAVE_KEY);
      if (s && typeof s === 'object') {
        this.state.deliveries = DR.clamp(s.deliveries | 0, 0, 99);
        this.state.towers = s.towers && typeof s.towers === 'object' ? s.towers : {};
        this.state.odo = +s.odo || 0;
        this.state.done = !!s.done;
        if (typeof s.revealed === 'string') {
          try {
            const bin = atob(s.revealed);
            for (let i = 0; i < Math.min(bin.length, this.maps.revealed.length); i++) this.maps.revealed[i] = bin.charCodeAt(i) ? 1 : 0;
          } catch (e) {
            /* ignore bad save */
          }
        }
      }
      const g = this.W.loc.garage;
      this.maps.reveal(g.x, g.z, 70);
      for (const id in this.state.towers) if (this.W.loc[id]) this.maps.reveal(this.W.loc[id].x, this.W.loc[id].z, this.W.loc[id].reveal);
      this.scenery.setDelivered(this.state.deliveries);
    }
    save() {
      let bin = '';
      for (const v of this.maps.revealed) bin += String.fromCharCode(v);
      store.set(SAVE_KEY, { deliveries: this.state.deliveries, towers: this.state.towers, odo: Math.round(this.state.odo), done: this.state.done, revealed: btoa(bin) });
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
      tap('tLight', () => this.toggle('lights'));
      tap('tCam', () => this.toggle('cam'));
      tap('tSwitch', () => this.switchVehicle());
      tap('bMenu', () => this.openMenu());
      $('bResume').addEventListener('click', () => this.closeMenu());
      $('bRecover').addEventListener('click', () => {
        this.vehicles[this.active].recover();
        this.closeMenu();
        this.hud.toast('Recovered: the truck is back on its wheels', 'good');
      });
      $('bTow').addEventListener('click', () => {
        const v = this.vehicles[this.active];
        this.spawn(v, true);
        v.prevPos.copy(v.pos);
        v.prevQuat.copy(v.quat);
        this.cam.init = false;
        this.closeMenu();
        this.hud.toast('Towed back to the garage', 'good');
      });
      $('action').addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.doAction();
      });
      let resetArmed = 0;
      $('bReset').addEventListener('click', () => {
        const b = $('bReset');
        if (performance.now() - resetArmed > 3000) {
          resetArmed = performance.now();
          b.textContent = 'Tap again to erase deliveries and map';
          return;
        }
        this.state = { deliveries: 0, towers: {}, odo: 0, done: false };
        this.maps.revealed.fill(0);
        this.maps.fogDirty = true;
        this.maps.reveal(this.W.loc.garage.x, this.W.loc.garage.z, 70);
        this.scenery.setDelivered(0);
        for (const v of this.vehicles) {
          v.reset();
          v.setLoaded(false);
          this.spawn(v, true);
        }
        this.save();
        b.textContent = 'Reset progress';
        this.closeMenu();
        this.hud.toast('Progress reset. A fresh season begins.', 'good');
      });
      for (const segId of ['qualSeg', 'qualSeg2']) {
        $(segId).querySelectorAll('button').forEach((b) =>
          b.addEventListener('click', () => {
            this.setQuality(b.dataset.q);
          })
        );
      }
      $('sndSeg').querySelectorAll('button').forEach((b) =>
        b.addEventListener('click', () => {
          const off = b.dataset.s === 'off';
          this.audio.setMuted(off);
          store.set(SND_KEY, off ? 'off' : 'on');
          this.syncSeg();
        })
      );
      $('bDone').addEventListener('click', () => {
        $('done').classList.add('hidden');
        this.paused = false;
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.save();
          if (this.audio.ctx) this.audio.ctx.suspend();
        } else if (this.audio.ctx && this.playing) this.audio.ctx.resume();
      });
      this.syncSeg();
    }
    syncSeg() {
      for (const segId of ['qualSeg', 'qualSeg2']) $(segId).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.q === this.qName));
      $('sndSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b.dataset.s === 'off') === this.audio.muted));
    }
    setQuality(name) {
      if (!QUALITY[name]) return;
      this.qName = name;
      store.set(Q_KEY, name);
      const q = QUALITY[name];
      Object.assign(this.q, q);
      this.pr = Math.min(window.devicePixelRatio || 1, q.pr);
      this.renderer.setPixelRatio(this.pr);
      this.resize();
      this.scene.fog.density = q.fog;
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
      for (const c of this.scenery.cells) c.mesh.castShadow = q.shadows && q.treeShadows;
      for (const [, e] of this.scenery.grass) {
        this.scene.remove(e.mesh);
        e.mesh.geometry.dispose();
      }
      this.scenery.grass.clear();
      this.syncSeg();
    }

    start() {
      $('start').classList.add('hidden');
      $('hud').classList.remove('hidden');
      this.playing = true;
      this.audio.start();
      this.cam.yaw = this.vehicles[0].yaw() + Math.PI;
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
      const s = this.state;
      if (!s.towers.towerW) this.hud.toast('Take the Marten up to the West watchtower to map the valley', 'good', 6000);
      else this.hud.toast('Welcome back. ' + s.deliveries + ' of ' + GOAL + ' loads delivered.', 'good', 5000);
    }

    key(code) {
      if (!this.playing) return;
      if (code === 'KeyM' || code === 'Escape') return this.paused ? this.closeMenu() : this.openMenu();
      if (this.paused) return;
      const map = { KeyF: 'awd', KeyX: 'diff', KeyG: 'gear', KeyQ: 'winch', KeyL: 'lights', KeyC: 'cam' };
      if (map[code]) this.toggle(map[code]);
      else if (code === 'KeyV') this.switchVehicle();
      else if (code === 'KeyR') {
        this.vehicles[this.active].recover();
        this.hud.toast('Recovered', 'good');
      } else if (code === 'Enter') this.doAction();
    }
    toggle(what) {
      if (!this.playing || this.paused) return;
      const v = this.vehicles[this.active];
      if (what === 'awd') {
        v.awd = !v.awd;
        if (!this.hints.awd) {
          this.hints.awd = 1;
          this.hud.toast(v.awd ? 'AWD on: front axle driven, uses more fuel' : 'AWD off: rear wheels only');
        }
      } else if (what === 'diff') {
        v.diff = !v.diff;
        if (v.diff) {
          let om = 0,
            n = 0;
          for (const w of v.wheels)
            if (w.driven) {
              om += w.omega;
              n++;
            }
          for (const w of v.wheels) if (w.driven) w.omega = om / n;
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
          v.winch = null;
          this.hud.toast('Winch released');
        } else if (v.attachWinch()) this.hud.toast('Winch hooked. Hold Reel in and give it gas', 'good');
        else this.hud.toast('No tree within ' + v.spec.winch.range + ' m to hook', 'warn');
      } else if (what === 'lights') {
        v.lights = !v.lights;
      } else if (what === 'cam') {
        this.cam.mode = this.cam.mode ? 0 : 1;
        this.cam.init = false;
      }
    }
    switchVehicle() {
      if (!this.playing || this.paused) return;
      this.activate(1 - this.active);
    }
    activate(i) {
      if (i === this.active) return;
      const old = this.vehicles[this.active];
      old.vel.set(0, 0, 0);
      old.angVel.set(0, 0, 0);
      this.active = i;
      this.attachSpot();
      const v = this.vehicles[i];
      this.cam.yaw = v.yaw() + Math.PI;
      this.cam.init = false;
      this.input.clear();
      this.hud.toast('Now driving the ' + v.spec.name, 'good');
    }

    // ---------------- menu ----------------
    openMenu() {
      if (!this.playing) return;
      this.paused = true;
      this.input.clear();
      $('menu').classList.remove('hidden');
      this.refreshMenu();
    }
    closeMenu() {
      $('menu').classList.add('hidden');
      this.paused = false;
      this.last = performance.now();
    }
    refreshMenu() {
      const obj = this.objective();
      this.maps.drawBig(this.vehicles, this.active, obj && obj.target);
      const s = this.state;
      const items = [
        ['Scout the West watchtower', !!s.towers.towerW],
        ['Scout the South watchtower', !!s.towers.towerS],
        ['Deliver logs from the Log yard to the Sawmill: ' + Math.min(s.deliveries, GOAL) + ' of ' + GOAL, s.deliveries >= GOAL],
      ];
      const ul = $('objList');
      ul.textContent = '';
      let cur = false;
      for (const [text, done] of items) {
        const li = document.createElement('li');
        li.textContent = text;
        if (done) li.className = 'done';
        else if (!cur) {
          li.className = 'cur';
          cur = true;
        }
        ul.appendChild(li);
      }
      const vc = $('vcards');
      vc.textContent = '';
      this.vehicles.forEach((v, i) => {
        const d = document.createElement('div');
        d.className = 'vcard' + (i === this.active ? ' on' : '');
        const b = document.createElement('b');
        b.textContent = v.spec.name;
        const p = document.createElement('p');
        p.textContent = v.spec.role;
        const st = document.createElement('p');
        st.textContent = `Fuel ${Math.round((v.fuel / v.spec.fuelCap) * 100)}% · Damage ${Math.round((v.damage / v.spec.dmgMax) * 100)}%` + (v.loaded ? ' · loaded' : '');
        d.append(b, p, st);
        if (i !== this.active) {
          const btn = document.createElement('button');
          btn.className = 'btn';
          btn.textContent = 'Drive this one';
          btn.addEventListener('click', () => {
            this.activate(i);
            this.closeMenu();
          });
          d.appendChild(btn);
        } else {
          const tag = document.createElement('p');
          tag.textContent = 'Driving now';
          d.appendChild(tag);
        }
        vc.appendChild(d);
      });
    }

    // ---------------- objectives & zones ----------------
    objective() {
      const s = this.state,
        L = this.W.loc;
      if (!s.towers.towerW) return { text: 'Scout the West watchtower', target: L.towerW };
      if (!s.towers.towerS) return { text: 'Scout the South watchtower', target: L.towerS };
      if (s.deliveries < GOAL) {
        const b = this.vehicles[1];
        if (!b.loaded) return { text: (this.active === 0 ? 'Switch to the Bison, then load' : 'Load') + ` logs at the Log yard (${s.deliveries}/${GOAL})`, target: L.logyard };
        return { text: `Haul the logs to the Sawmill (${s.deliveries}/${GOAL})`, target: L.sawmill };
      }
      return null;
    }
    zoneOf(v) {
      for (const l of this.W.locations) if (Math.hypot(v.pos.x - l.x, v.pos.z - l.z) < l.r + 1) return l;
      return null;
    }
    actionFor(v, zone) {
      if (!zone) return null;
      const sp = v.spec;
      if (zone.id === 'garage' && (v.damage > 0.5 || v.fuel < sp.fuelCap - 0.5 || v.mud > 0.2)) return { id: 'repair', text: 'Repair, refuel and wash', time: 1.6 };
      if (zone.id === 'fuel' && v.fuel < sp.fuelCap - 0.5) return { id: 'refuel', text: 'Refuel', time: 1.4 };
      if (zone.id === 'logyard' && sp.cargo && !v.loaded) return { id: 'load', text: 'Load logs', time: 2.2 };
      if (zone.id === 'sawmill' && v.loaded) return { id: 'unload', text: 'Deliver logs', time: 2.2 };
      return null;
    }
    doAction() {
      if (!this.playing || this.paused || this.actionJob || !this.curAction) return;
      const v = this.vehicles[this.active];
      if (Math.abs(v.speedF) > 1.5) {
        this.hud.toast('Stop the truck first', 'warn');
        return;
      }
      this.actionJob = { a: this.curAction, t: 0, v };
    }
    finishAction(job) {
      const v = job.v,
        s = this.state;
      const id = job.a.id;
      if (id === 'repair') {
        v.damage = 0;
        v.fuel = v.spec.fuelCap;
        v.mud = 0.02;
        v.flooded = 0;
        this.hud.toast('Repaired, refuelled and hosed down', 'good');
      } else if (id === 'refuel') {
        v.fuel = v.spec.fuelCap;
        this.hud.toast('Tank full', 'good');
      } else if (id === 'load') {
        v.setLoaded(true);
        this.hud.toast('Logs loaded: 4.2 t on the bed. Take it slow.', 'good');
      } else if (id === 'unload') {
        v.setLoaded(false);
        s.deliveries++;
        this.scenery.setDelivered(s.deliveries);
        this.audio.chime();
        if (s.deliveries >= GOAL && !s.done) {
          s.done = true;
          $('doneTxt').textContent = `All ${GOAL} loads reached the sawmill. You drove ${(s.odo / 1000).toFixed(1)} km of taiga. The trucks are yours to keep exploring.`;
          $('done').classList.remove('hidden');
          this.paused = true;
          this.input.clear();
        } else this.hud.toast(`Delivered! ${s.deliveries} of ${GOAL} loads`, 'good', 4500);
      }
      this.save();
    }

    logic(dt, v) {
      const s = this.state,
        W = this.W;
      s.odo += Math.abs(v.speedF) * dt;
      // towers
      for (const l of W.locations) {
        if (!l.tower || s.towers[l.id]) continue;
        if (Math.hypot(v.pos.x - l.x, v.pos.z - l.z) < l.r + 2) {
          s.towers[l.id] = 1;
          this.maps.reveal(l.x, l.z, l.reveal);
          this.audio.chime();
          this.hud.toast(l.name + ' reached. The map around it is revealed.', 'good', 5000);
          this.save();
        }
      }
      // zones & action button
      const zone = this.zoneOf(v);
      const act = this.actionFor(v, zone);
      this.curAction = act;
      const btn = $('action');
      if (this.actionJob) {
        const j = this.actionJob;
        j.t += dt;
        if (Math.abs(v.speedF) > 1.5 || j.v !== v) {
          this.actionJob = null;
        } else if (j.t >= j.a.time) {
          this.actionJob = null;
          this.finishAction(j);
        }
      }
      if (act) {
        btn.classList.remove('hidden');
        const label = this.actionJob ? act.text + '…' : act.text;
        if (btn.dataset.l !== label) {
          btn.dataset.l = label;
          btn.textContent = label;
          const p = document.createElement('div');
          p.className = 'prog';
          btn.appendChild(p);
        }
        btn.lastChild.style.width = this.actionJob ? (this.actionJob.t / act.time) * 100 + '%' : '0';
      } else if (!btn.classList.contains('hidden')) {
        btn.classList.add('hidden');
        btn.dataset.l = '';
      }
      if (zone && zone.id === 'logyard' && !v.spec.cargo && !this.hints.cargo) {
        this.hints.cargo = 1;
        this.hud.toast('Only the Bison 6x6 can carry logs. Tap Switch.', 'warn', 5000);
      }
      // warnings
      const up = new V3(0, 1, 0).applyQuaternion(v.quat);
      this.rollT = up.y < 0.35 ? this.rollT + dt : 0;
      const tryingNoGo = (this.input.gas > 0.4 || this.input.brake > 0.4) && Math.abs(v.speedF) < 0.5;
      this.stuckT = tryingNoGo ? this.stuckT + dt : Math.max(0, this.stuckT - dt * 2);
      let warn = '',
        bad = false;
      if (v.flooded > 0.15) {
        warn = v.flooded >= 1 ? 'Engine flooded! Back out of the deep water' : 'Water reaching the air intake';
        bad = true;
      } else if (v.fuel <= 0) {
        warn = 'Out of fuel. Open the menu and tow to the garage';
        bad = true;
      } else if (v.damage >= v.spec.dmgMax) {
        warn = 'Critical damage, limping. Repair at the garage';
        bad = true;
      } else if (this.rollT > 1.5) {
        warn = 'Rolled over. Recover from the menu (or press R)';
        bad = true;
      } else if (this.stuckT > 2.5) {
        const tips = [];
        if (!v.awd) tips.push('AWD');
        if (!v.diff) tips.push('Diff lock');
        if (v.gear === 'A') tips.push('Low gear');
        tips.push('Winch');
        warn = 'Stuck? Try ' + tips.slice(0, 3).join(', ');
      } else if (v.fuel / v.spec.fuelCap < 0.12) warn = 'Low fuel';
      else if (zone && !act && zone.id === 'sawmill' && !v.loaded && v.spec.cargo) warn = 'Load logs at the Log yard first';
      this.hud.warn(warn, bad);
      if (v.impact > 0) {
        this.cam.shake = Math.min(1.2, v.impact / 6);
        this.audio.thud(v.impact);
        v.impact = 0;
      }
      while (this.events.length) {
        const e = this.events.shift();
        if (e === 'rope') this.hud.toast('Winch cable slipped off', 'warn');
      }
      this.saveT += dt;
      if (this.saveT > 20) {
        this.saveT = 0;
        this.save();
      }
    }

    effects(dt, v) {
      const P = this.particles,
        sp = v.spec,
        M = DR.MAT;
      const up = new V3(0, 1, 0).applyQuaternion(v.quat);
      let splash = 0;
      for (const w of v.wheels) {
        if (!w.grounded) continue;
        const soft = w.mat === M.MUD || w.mat === M.DEEP;
        const sl = Math.abs(w.slip),
          spd = Math.abs(w.vLong);
        const dirS = Math.sign(w.omega) || 1;
        if (w.water || v.submerged > 0.05) {
          const amt = (spd + sl) * 0.5 * dt * 30;
          splash += Math.min(1, (spd + sl) * 0.15);
          for (let k = 0; k < Math.min(4, amt); k++) {
            if (Math.random() > amt - k) break;
            P.emit(w.cp.x, this.W.waterY + 0.05, w.cp.z, w.side.x * (Math.random() - 0.5) * 3 - w.fw.x * dirS * 1.5, 1.5 + Math.random() * 2.8, w.side.z * (Math.random() - 0.5) * 3 - w.fw.z * dirS * 1.5, 0xd2d8d3, 0.5, 0.32 + Math.random() * 0.2, 0.8, { grav: 7, drag: 0.6 });
          }
        } else if (soft || w.mat === M.DIRT || w.mat === M.MOSS || w.mat === M.GRASS) {
          const amt = (soft ? 1 : 0.3) * (Math.max(0, sl - 0.7) * 0.9 + (soft ? spd * 0.12 : 0)) * dt * 30;
          if (soft) splash += Math.min(1, sl * 0.12);
          for (let k = 0; k < Math.min(5, amt); k++) {
            if (Math.random() > amt - k) break;
            const kick = Math.min(sl, 7) * 0.55;
            P.emit(
              w.cp.x - w.fw.x * dirS * sp.wheelR * 0.6, w.cp.y + 0.15, w.cp.z - w.fw.z * dirS * sp.wheelR * 0.6,
              -w.fw.x * dirS * kick + (Math.random() - 0.5) * 1.6, 1.4 + Math.random() * 2.6 + kick * 0.25, -w.fw.z * dirS * kick + (Math.random() - 0.5) * 1.6,
              soft ? 0x35281b : 0x56473a, 0.95, 0.1 + Math.random() * 0.12, 1.1, { grav: 9.8, drag: 0.3 }
            );
          }
          if (!soft && spd > 7 && Math.random() < 0.25) P.emit(w.cp.x, w.cp.y + 0.3, w.cp.z, (Math.random() - 0.5), 0.6, (Math.random() - 0.5), 0xb3a588, 0.16, 0.8, 1.6, { grav: -0.1, drag: 1.5, grow: 1.4 });
        }
      }
      if (v.rpm > 0 && Math.random() < 0.25 + v.thr * 0.7) {
        const e = v.toWorld(sp.exhaust, new V3());
        P.emit(e.x, e.y, e.z, up.x * 0.8 + (Math.random() - 0.5) * 0.3, 0.6 + v.thr * 0.8, up.z * 0.8 + (Math.random() - 0.5) * 0.3, 0x3f3f3b, 0.12 + v.thr * 0.2, 0.22, 1.3, { grav: -0.5, drag: 1.4, grow: 1.3 });
      }
      return splash;
    }

    syncModel(v, alpha, dt, active) {
      const m = v.model,
        g = m.group;
      if (active) {
        g.position.lerpVectors(v.prevPos, v.pos, alpha);
        g.quaternion.slerpQuaternions(v.prevQuat, v.quat, alpha);
      } else {
        g.position.copy(v.pos);
        g.quaternion.copy(v.quat);
      }
      for (let i = 0; i < v.wheels.length; i++) {
        const w = v.wheels[i],
          p = m.wheels[i];
        p.position.set(w.x, w.y - w.s, w.z);
        if (active) w.spin = (w.spin + w.omega * dt) % (Math.PI * 2);
        p.rotation.set(w.spin, w.steerA, 0);
      }
      m.U.mud.value = v.mud;
      m.mats.lens.emissiveIntensity = v.lights ? 3 : 0.12;
      m.mats.tail.emissiveIntensity = active && this.input.brake > 0.1 ? 2.2 : v.lights ? 0.9 : 0.2;
      if (m.cargo) m.cargo.visible = v.loaded;
    }

    loop(t) {
      requestAnimationFrame((tt) => this.loop(tt));
      let dt = (t - this.last) / 1000;
      this.last = t;
      if (!(dt > 0)) dt = 1 / 60;
      dt = Math.min(dt, 0.05);
      this.t += dt;
      const v = this.vehicles[this.active];
      const other = this.vehicles[1 - this.active];
      this.input.update(dt);
      const run = this.playing && !this.paused;
      let alpha = 1;
      if (run) {
        const ctl = { gas: this.input.gas, brake: this.input.brake, steer: this.input.steer, reel: this.input.reel, handbrake: this.input.handbrake };
        this.W.dynamic = [other.asCollider()];
        this.acc += dt;
        let n = 0;
        while (this.acc >= DT && n < 5) {
          v.step(DT, ctl);
          this.acc -= DT;
          n++;
        }
        if (n >= 5) this.acc = 0;
        alpha = this.acc / DT;
        this.logic(dt, v);
      }
      this.syncModel(v, alpha, run ? dt : 0, true);
      this.syncModel(other, 1, 0, false);
      this.spot.intensity = v.lights ? 160 : 0;
      this.cam.update(dt, v, !this.playing);
      const splash = run ? this.effects(dt, v) : 0;
      this.particles.update(dt, this.T);
      this.scenery.update(dt, this.camera, v.model.group.position);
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
          this.maps.reveal(v.pos.x, v.pos.z, 48);
          const obj = this.objective();
          const hi = obj ? [obj.target.id] : [];
          this.scenery.highlight(hi);
          this.curObj = obj;
        }
      }
      this.rope.update(v, this.hintAnchor, this.t);
      this.audio.update(v, splash, run && v.winch && this.input.reel);
      this.hudT -= dt;
      if (this.playing && this.hudT <= 0) {
        this.hudT = 1 / 15;
        this.hud.update(v, this.cam.mode === 1 ? v.yaw() + Math.PI : this.cam.yaw, this.curObj, v.pos);
        this.miniT = (this.miniT || 0) + 1;
        if (this.miniT % 2 === 0) this.maps.drawMini(v.pos, this.cam.mode === 1 ? v.yaw() + Math.PI : this.cam.yaw, this.vehicles, this.active, this.curObj && this.curObj.target);
      }
      // dynamic resolution keeps phones near 60 fps
      this.fpsT += dt;
      this.fpsN++;
      if (this.fpsT > 2.5) {
        const fps = this.fpsN / this.fpsT;
        this.fpsT = 0;
        this.fpsN = 0;
        const maxPr = Math.min(window.devicePixelRatio || 1, this.q.pr);
        let pr = this.pr;
        if (fps < 40 && pr > 0.6) pr = Math.max(0.6, pr * 0.85);
        else if (fps > 57 && pr < maxPr) pr = Math.min(maxPr, pr * 1.1);
        if (pr !== this.pr) {
          this.pr = pr;
          this.renderer.setPixelRatio(pr);
          this.resize();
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
