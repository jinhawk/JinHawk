/* Deep Rut — input (touch + keyboard), HUD, compass, minimap, menus */
(function () {
  'use strict';
  const DR = window.DR;
  const $ = (id) => document.getElementById(id);

  // ---------------- input ----------------
  class Input {
    constructor() {
      this.gas = 0;
      this.brake = 0;
      this.steer = 0;
      this.reel = false;
      this.handbrake = false;
      this.touchSteer = 0;
      this.touchGas = 0;
      this.touchBrake = 0;
      this.keys = {};
      this.onKey = null;
      this.camDrag = null; // callback(dx, dy)
      this.camZoom = null; // callback(factor)
      this.bindTouch();
      this.bindKeys();
    }
    bindTouch() {
      const steer = $('steer'),
        knob = $('steerKnob');
      let sid = null;
      const setSteer = (e) => {
        const r = steer.getBoundingClientRect();
        const half = r.width / 2 - 40;
        let s = (e.clientX - (r.left + r.width / 2)) / half;
        s = DR.clamp(s, -1, 1);
        if (Math.abs(s) < 0.06) s = 0;
        this.touchSteer = s;
        knob.style.transform = `translateX(${s * half}px)`;
      };
      steer.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sid = e.pointerId;
        steer.setPointerCapture(sid);
        steer.classList.add('active');
        setSteer(e);
      });
      steer.addEventListener('pointermove', (e) => {
        if (e.pointerId === sid) setSteer(e);
      });
      const endSteer = (e) => {
        if (e.pointerId !== sid) return;
        sid = null;
        this.touchSteer = 0;
        knob.style.transform = '';
        steer.classList.remove('active');
      };
      steer.addEventListener('pointerup', endSteer);
      steer.addEventListener('pointercancel', endSteer);

      const pedal = (el, key) => {
        let pid = null;
        const fill = el.querySelector('i');
        const set = (e) => {
          const r = el.getBoundingClientRect();
          const v = DR.clamp(0.35 + 0.65 * (1 - (e.clientY - r.top) / r.height) * 1.25, 0.35, 1);
          this[key] = v;
          fill.style.height = v * 100 + '%';
        };
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          pid = e.pointerId;
          el.setPointerCapture(pid);
          set(e);
        });
        el.addEventListener('pointermove', (e) => {
          if (e.pointerId === pid) set(e);
        });
        const end = (e) => {
          if (e.pointerId !== pid) return;
          pid = null;
          this[key] = 0;
          fill.style.height = '0';
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
      };
      pedal($('pGas'), 'touchGas');
      pedal($('pBrake'), 'touchBrake');

      const reel = $('tReel');
      let rid = null;
      reel.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        rid = e.pointerId;
        reel.setPointerCapture(rid);
        this.touchReel = true;
        reel.classList.add('on');
      });
      const endReel = (e) => {
        if (e.pointerId !== rid) return;
        this.touchReel = false;
        reel.classList.remove('on');
      };
      reel.addEventListener('pointerup', endReel);
      reel.addEventListener('pointercancel', endReel);

      // camera orbit / pinch on the 3D view
      const cv = $('c');
      const pts = new Map();
      let pinch = 0;
      cv.addEventListener('pointerdown', (e) => {
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        cv.setPointerCapture(e.pointerId);
        if (pts.size === 2) {
          const [a, b] = [...pts.values()];
          pinch = Math.hypot(a.x - b.x, a.y - b.y);
        }
      });
      cv.addEventListener('pointermove', (e) => {
        const p = pts.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x,
          dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pts.size === 1) this.camDrag && this.camDrag(dx, dy);
        else if (pts.size === 2) {
          const [a, b] = [...pts.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch > 0 && this.camZoom) this.camZoom(pinch / d);
          pinch = d;
        }
      });
      const up = (e) => {
        pts.delete(e.pointerId);
        pinch = 0;
      };
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
      cv.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          this.camZoom && this.camZoom(e.deltaY > 0 ? 1.08 : 0.93);
        },
        { passive: false }
      );
      document.addEventListener('contextmenu', (e) => e.preventDefault());
      document.addEventListener('gesturestart', (e) => e.preventDefault());
    }
    bindKeys() {
      const map = { KeyW: 1, ArrowUp: 1, KeyS: 1, ArrowDown: 1, KeyA: 1, ArrowLeft: 1, KeyD: 1, ArrowRight: 1, Space: 1, KeyE: 1 };
      window.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        if (map[e.code]) {
          this.keys[e.code] = true;
          e.preventDefault();
        } else if (this.onKey) this.onKey(e.code);
      });
      window.addEventListener('keyup', (e) => {
        this.keys[e.code] = false;
      });
      window.addEventListener('blur', () => (this.keys = {}));
    }
    update(dt) {
      const k = this.keys;
      const kg = k.KeyW || k.ArrowUp ? 1 : 0,
        kb = k.KeyS || k.ArrowDown ? 1 : 0;
      const ks = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
      this.kSteer = DR.approach(this.kSteer || 0, ks, (ks ? 2.8 : 4) * dt);
      const tg = Math.max(kg, this.touchGas),
        tb = Math.max(kb, this.touchBrake);
      // pedals ramp a little so mud driving is less twitchy
      this.gas = DR.approach(this.gas, tg, (tg > this.gas ? 3 : 6) * dt);
      this.brake = DR.approach(this.brake, tb, (tb > this.brake ? 4 : 8) * dt);
      this.steer = Math.abs(this.touchSteer) > Math.abs(this.kSteer) ? this.touchSteer : this.kSteer;
      this.reel = !!(this.touchReel || k.KeyE);
      this.handbrake = !!k.Space;
    }
    clear() {
      this.touchGas = this.touchBrake = this.touchSteer = 0;
      this.touchReel = false;
      this.keys = {};
      for (const id of ['pGas', 'pBrake']) $(id).querySelector('i').style.height = '0';
      $('steerKnob').style.transform = '';
    }
  }
  DR.Input = Input;

  // ---------------- maps ----------------
  class Maps {
    constructor(world) {
      this.W = world;
      this.FN = 64;
      this.revealed = new Uint8Array(this.FN * this.FN);
      this.fogDirty = true;
      this.base = this.renderBase();
      this.fog = document.createElement('canvas');
      this.fog.width = this.fog.height = this.FN;
      this.mini = $('mini');
      this.big = $('bigmap');
    }
    renderBase() {
      const W = this.W,
        T = W.T,
        N = 512;
      const c = document.createElement('canvas');
      c.width = c.height = N;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(N, N);
      const cols = [[118, 112, 66], [150, 128, 96], [86, 70, 50], [66, 52, 38], [140, 136, 126], [128, 120, 100], [86, 90, 52]];
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const wx = x + 0.5,
            wz = y + 0.5;
          const h = T.height(wx, wz);
          const m = T.matAt(wx, wz);
          const shade = DR.clamp(1 + (T.height(wx - 1, wz) - T.height(wx + 1, wz)) * 0.22 + (T.height(wx, wz - 1) - h) * 0.22, 0.55, 1.4);
          let r = cols[m][0] * shade,
            g = cols[m][1] * shade,
            b = cols[m][2] * shade;
          if (h < W.waterY) {
            const d = Math.min(3, W.waterY - h);
            r = 78 - d * 12;
            g = 98 - d * 10;
            b = 104 - d * 6;
          }
          const o = (y * N + x) * 4;
          img.data[o] = r;
          img.data[o + 1] = g;
          img.data[o + 2] = b;
          img.data[o + 3] = 255;
        }
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = 'rgba(30,44,24,0.55)';
      for (const t of W.trees) ctx.fillRect(t.x - 1, t.z - 1, 2.2, 2.2);
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const road of W.roads) {
        ctx.strokeStyle = road.type === 1 ? 'rgba(232,212,170,0.85)' : 'rgba(232,212,170,0.55)';
        ctx.lineWidth = road.type === 1 ? 3.2 : 2;
        if (road.type === 2) ctx.setLineDash([4, 3]);
        else ctx.setLineDash([]);
        ctx.beginPath();
        road.path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(60,40,22,0.75)';
      for (const p of W.pits) {
        ctx.beginPath();
        ctx.arc(p.x, p.z, p.deep ? 4.5 : 3.2, 0, 6.283);
        ctx.fill();
      }
      return c;
    }
    reveal(x, z, r) {
      const cs = 512 / this.FN;
      const a0 = Math.max(0, Math.floor((x - r) / cs)),
        a1 = Math.min(this.FN - 1, Math.floor((x + r) / cs));
      const b0 = Math.max(0, Math.floor((z - r) / cs)),
        b1 = Math.min(this.FN - 1, Math.floor((z + r) / cs));
      for (let b = b0; b <= b1; b++)
        for (let a = a0; a <= a1; a++) {
          const k = b * this.FN + a;
          if (!this.revealed[k] && Math.hypot((a + 0.5) * cs - x, (b + 0.5) * cs - z) < r) {
            this.revealed[k] = 1;
            this.fogDirty = true;
          }
        }
    }
    revealedPct() {
      let n = 0;
      for (const v of this.revealed) n += v;
      return n / this.revealed.length;
    }
    updateFog() {
      if (!this.fogDirty) return;
      this.fogDirty = false;
      const ctx = this.fog.getContext('2d');
      const img = ctx.createImageData(this.FN, this.FN);
      for (let i = 0; i < this.revealed.length; i++) {
        img.data[i * 4] = 22;
        img.data[i * 4 + 1] = 23;
        img.data[i * 4 + 2] = 18;
        img.data[i * 4 + 3] = this.revealed[i] ? 0 : 235;
      }
      ctx.putImageData(img, 0, 0);
    }
    icon(ctx, l, s, hi) {
      ctx.save();
      ctx.translate(l.x, l.z);
      ctx.scale(s, s);
      ctx.fillStyle = l.tower ? '#8fe3d0' : '#ffb35c';
      ctx.strokeStyle = '#1b1d17';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (l.tower) {
        ctx.moveTo(0, -8);
        ctx.lineTo(7, 6);
        ctx.lineTo(-7, 6);
        ctx.closePath();
      } else ctx.arc(0, 0, 7.5, 0, 6.283);
      ctx.fill();
      ctx.stroke();
      if (hi) {
        ctx.strokeStyle = '#ff8a3d';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, 6.283);
        ctx.stroke();
      }
      if (!l.tower) {
        ctx.fillStyle = '#1b1d17';
        ctx.font = '700 10px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(l.icon, 0, 0.5);
      }
      ctx.restore();
    }
    arrow(ctx, x, z, yaw, s, col) {
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(-yaw + Math.PI);
      ctx.scale(s, s);
      ctx.fillStyle = col;
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(6.5, 7);
      ctx.lineTo(0, 3.5);
      ctx.lineTo(-6.5, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    drawMini(focus, camYaw, vehicles, active, target) {
      this.updateFog();
      const cv = this.mini;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const S = Math.round(cv.clientWidth * dpr) || 112;
      if (cv.width !== S) cv.width = cv.height = S;
      const ctx = cv.getContext('2d');
      const range = 95;
      const sc = S / 2 / range;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#16170f';
      ctx.fillRect(0, 0, S, S);
      ctx.save();
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, S / 2, 0, 6.283);
      ctx.clip();
      ctx.translate(S / 2, S / 2);
      // camera forward points up: camera yaw -> heading
      const heading = camYaw;
      ctx.rotate(heading);
      ctx.scale(sc, sc);
      ctx.translate(-focus.x, -focus.z);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.base, 0, 0);
      ctx.drawImage(this.fog, 0, 0, 512, 512);
      for (const l of this.W.locations) if (this.isRevealed(l.x, l.z) || target === l) this.icon(ctx, l, 1.4 / sc / 1.6, target === l);
      vehicles.forEach((v, i) => {
        if (i !== active) this.arrow(ctx, v.pos.x, v.pos.z, v.yaw(), 1 / sc, '#d9d3c4');
      });
      const av = vehicles[active];
      this.arrow(ctx, av.pos.x, av.pos.z, av.yaw(), 1.3 / sc, '#ff8a3d');
      ctx.restore();
      ctx.fillStyle = '#f1eee4';
      ctx.font = `700 ${Math.round(11 * dpr)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      // north marker on the rim
      const nx = S / 2 + Math.sin(heading) * (S / 2 - 8 * dpr),
        ny = S / 2 - Math.cos(heading) * (S / 2 - 8 * dpr);
      ctx.fillText('N', nx, ny + 4 * dpr);
    }
    isRevealed(x, z) {
      const cs = 512 / this.FN;
      return !!this.revealed[DR.clamp(Math.floor(z / cs), 0, this.FN - 1) * this.FN + DR.clamp(Math.floor(x / cs), 0, this.FN - 1)];
    }
    drawBig(vehicles, active, target) {
      this.updateFog();
      const cv = this.big,
        S = cv.width;
      const ctx = cv.getContext('2d');
      const k = S / 512;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.drawImage(this.base, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.fog, 0, 0, 512, 512);
      ctx.font = '600 11px "Barlow Condensed", sans-serif';
      for (const l of this.W.locations) {
        const vis = this.isRevealed(l.x, l.z) || target === l;
        if (!vis) continue;
        this.icon(ctx, l, 1, target === l);
        ctx.fillStyle = '#f1eee4';
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 3;
        ctx.textAlign = 'center';
        ctx.strokeText(l.name, l.x, l.z + 20);
        ctx.fillText(l.name, l.x, l.z + 20);
      }
      vehicles.forEach((v, i) => this.arrow(ctx, v.pos.x, v.pos.z, v.yaw(), i === active ? 1.3 : 1, i === active ? '#ff8a3d' : '#d9d3c4'));
    }
  }
  DR.Maps = Maps;

  // ---------------- HUD ----------------
  class HUD {
    constructor() {
      this.el = {};
      for (const id of ['vName', 'fuelBar', 'fuelTxt', 'dmgBar', 'dmgTxt', 'spd', 'gearTxt', 'warn', 'objT', 'objD', 'compStrip', 'compObj', 'toasts', 'action', 'gearBtnTxt', 'tAwd', 'tDiff', 'tWinch', 'tReel', 'tLight']) this.el[id] = $(id);
      this.buildCompass();
      this.cache = {};
      this.toastList = [];
    }
    buildCompass() {
      const s = this.el.compStrip;
      const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
      this.ppd = 1.6; // pixels per degree
      let html = '';
      for (let d = -360; d <= 720; d += 15) {
        const n = ((d % 360) + 360) % 360;
        const lab = labels[n];
        html += lab ? `<span class="${lab.length === 1 ? 'c' : ''}" style="left:${(d + 360) * this.ppd}px">${lab}</span>` : `<span class="t" style="left:${(d + 360) * this.ppd}px">|</span>`;
      }
      s.innerHTML = html;
    }
    set(key, el, val, prop) {
      if (this.cache[key] === val) return;
      this.cache[key] = val;
      if (prop) el.style[prop] = val;
      else el.textContent = val;
    }
    pressed(el, on) {
      const v = on ? 'true' : 'false';
      if (el.getAttribute('aria-pressed') !== v) el.setAttribute('aria-pressed', v);
    }
    update(v, camYaw, objective, focusPos) {
      const e = this.el,
        sp = v.spec;
      this.set('name', e.vName, sp.name + (v.loaded ? '  ·  logs' : ''));
      const fp = v.fuel / sp.fuelCap;
      this.set('fuelW', e.fuelBar, `scaleX(${fp.toFixed(3)})`, 'transform');
      this.set('fuelC', e.fuelBar, fp < 0.15 ? '#ff5a4a' : '#cfe08a', 'background');
      this.set('fuelT', e.fuelTxt, Math.ceil(v.fuel) + ' L');
      const dp = v.damage / sp.dmgMax;
      this.set('dmgW', e.dmgBar, (dp * 100).toFixed(1) + '%', 'width');
      this.set('dmgT', e.dmgTxt, Math.round(dp * 100) + '%');
      this.set('spd', e.spd, String(Math.round(Math.abs(v.speedF) * 3.6)));
      this.set('gear', e.gearTxt, v.gearLabel || 'A1');
      this.set('gearBtn', e.gearBtnTxt, v.gear === 'A' ? 'Auto' : v.gear === 'L' ? 'Low' : 'Rev');
      this.pressed(e.tAwd, v.awd);
      this.pressed(e.tDiff, v.diff);
      this.pressed(e.tWinch, !!v.winch);
      this.pressed(e.tLight, v.lights);
      e.tReel.classList.toggle('hidden', !v.winch);
      // compass: camYaw is the camera's orbit angle, so it looks the opposite way.
      // world north is -z; bearing = atan2(dx, -dz)
      const fwdX = -Math.sin(camYaw),
        fwdZ = -Math.cos(camYaw);
      const bearing = ((Math.atan2(fwdX, -fwdZ) * 180) / Math.PI + 360) % 360;
      const w = e.compStrip.parentElement.clientWidth;
      this.set('comp', e.compStrip, `translateX(${(w / 2 - (bearing + 360) * this.ppd).toFixed(1)}px)`, 'transform');
      if (objective && objective.target) {
        const t = objective.target;
        const ob = ((Math.atan2(t.x - focusPos.x, -(t.z - focusPos.z)) * 180) / Math.PI + 360) % 360;
        let rel = ob - bearing;
        while (rel > 180) rel -= 360;
        while (rel < -180) rel += 360;
        const x = DR.clamp(w / 2 + rel * this.ppd, 6, w - 6);
        this.set('cobj', e.compObj, `${x.toFixed(1)}px`, 'left');
        e.compObj.style.display = '';
        const d = Math.hypot(t.x - focusPos.x, t.z - focusPos.z);
        this.set('objD', e.objD, d < 15 ? 'You are here' : Math.round(d) + ' m');
      } else {
        e.compObj.style.display = 'none';
        this.set('objD', e.objD, '');
      }
      this.set('objT', e.objT, objective ? objective.text : 'Free roam');
    }
    warn(text, bad) {
      this.set('warn', this.el.warn, text || '');
      this.el.warn.classList.toggle('bad', !!bad);
    }
    toast(text, kind, ms) {
      const t = document.createElement('div');
      t.className = 'toast ' + (kind || '');
      t.textContent = text;
      this.el.toasts.appendChild(t);
      while (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove();
      setTimeout(() => t.remove(), ms || 3800);
    }
  }
  DR.HUD = HUD;
})();
