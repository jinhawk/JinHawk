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
      const map = { KeyW: 1, ArrowUp: 1, KeyS: 1, ArrowDown: 1, KeyA: 1, ArrowLeft: 1, KeyD: 1, ArrowRight: 1, Space: 1, KeyE: 1, KeyH: 1 };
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
      this.horn = !!(this.touchHorn || k.KeyH);
    }
    clear() {
      this.touchGas = this.touchBrake = this.touchSteer = 0;
      this.touchReel = false;
      this.touchHorn = false;
      this.keys = {};
      for (const id of ['pGas', 'pBrake']) $(id).querySelector('i').style.height = '0';
      $('steerKnob').style.transform = '';
    }
  }
  DR.Input = Input;


  // ---------------- maps ----------------
  const fmtMoney = (n) => '$' + Math.round(n).toLocaleString('en-US');
  DR.fmtMoney = fmtMoney;
  DR.fmtTime = (t) => {
    const m = Math.floor(t / 60),
      s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  };
  class Maps {
    constructor(world) {
      this.W = world;
      this.S = world.size;
      this.FN = 96;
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
        N = 512,
        S = this.S,
        k = S / N;
      const c = document.createElement('canvas');
      c.width = c.height = N;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(N, N);
      const cols = [[104, 110, 64], [146, 126, 96], [80, 66, 48], [60, 48, 35], [136, 133, 125], [126, 118, 100], [76, 88, 50], [228, 230, 226], [196, 150, 104], [160, 92, 60]];
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const wx = (x + 0.5) * k,
            wz = (y + 0.5) * k;
          const h = T.height(wx, wz);
          const m = T.matAt(wx, wz);
          const shade = DR.clamp(1 + (T.height(wx - k, wz) - T.height(wx + k, wz)) * 0.16 + (T.height(wx, wz - k) - h) * 0.16, 0.5, 1.45);
          const cc = cols[m] || cols[0];
          let r = cc[0] * shade,
            g = cc[1] * shade,
            b = cc[2] * shade;
          const wl = W.waterAt(wx, wz);
          if (h < wl) {
            const d = Math.min(3, wl - h);
            const pond = wl > W.waterY + 0.5;
            r = (pond ? 92 : 78) - d * 12;
            g = (pond ? 92 : 98) - d * 10;
            b = (pond ? 80 : 104) - d * 6;
          }
          const o = (y * N + x) * 4;
          img.data[o] = r;
          img.data[o + 1] = g;
          img.data[o + 2] = b;
          img.data[o + 3] = 255;
        }
      ctx.putImageData(img, 0, 0);
      ctx.scale(1 / k, 1 / k);
      ctx.fillStyle = 'rgba(30,44,24,0.5)';
      for (const t of W.trees) ctx.fillRect(t.x - 1.2, t.z - 1.2, 2.4, 2.4);
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const road of W.roads) {
        ctx.strokeStyle = road.type === 1 ? 'rgba(232,212,170,0.85)' : road.type === 3 ? 'rgba(210,205,190,0.85)' : road.type === 4 ? 'rgba(238,146,104,0.92)' : 'rgba(232,212,170,0.55)';
        ctx.lineWidth = road.type === 1 ? 4.2 : road.type === 4 ? 2.6 : 3;
        ctx.setLineDash(road.type === 2 ? [6, 4] : road.type === 4 ? [3, 3] : []);
        ctx.beginPath();
        road.path.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(60,40,22,0.75)';
      for (const p of W.pits) {
        ctx.beginPath();
        ctx.arc(p.x, p.z, p.deep ? 5.5 : 4, 0, 6.283);
        ctx.fill();
      }
      return c;
    }
    reveal(x, z, r) {
      const cs = this.S / this.FN;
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
    encode() {
      let bin = '';
      for (let i = 0; i < this.revealed.length; i += 8) {
        let byte = 0;
        for (let j = 0; j < 8; j++) if (this.revealed[i + j]) byte |= 1 << j;
        bin += String.fromCharCode(byte);
      }
      return btoa(bin);
    }
    decode(str) {
      try {
        const bin = atob(str);
        for (let i = 0; i < bin.length; i++) {
          const byte = bin.charCodeAt(i);
          for (let j = 0; j < 8; j++) if (i * 8 + j < this.revealed.length) this.revealed[i * 8 + j] = (byte >> j) & 1;
        }
        this.fogDirty = true;
      } catch (e) {
        /* ignore a bad save */
      }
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
    icon(ctx, l, s, hi, dim) {
      ctx.save();
      ctx.translate(l.x, l.z);
      ctx.scale(s, s);
      ctx.globalAlpha = dim ? 0.55 : 1;
      ctx.fillStyle = l.tower || l.scout ? '#8fe3d0' : '#ffb35c';
      ctx.strokeStyle = '#1b1d17';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (l.tower || l.scout) {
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
      if (!l.tower && !l.scout) {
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
    pin(ctx, x, z, s, col, text) {
      ctx.save();
      ctx.translate(x, z);
      ctx.scale(s, s);
      ctx.fillStyle = col;
      ctx.strokeStyle = '#1b1d17';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(-4.5, -4.5, 9, 9);
      ctx.fill();
      ctx.stroke();
      if (text) {
        ctx.fillStyle = '#1b1d17';
        ctx.font = '700 8px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 0, 0.5);
      }
      ctx.restore();
    }
    isRevealed(x, z) {
      const cs = this.S / this.FN;
      return !!this.revealed[DR.clamp(Math.floor(z / cs), 0, this.FN - 1) * this.FN + DR.clamp(Math.floor(x / cs), 0, this.FN - 1)];
    }
    // o: { vehicles, active, target, marks: [{loc, hi}], caches: [{x,z,found}], extra: [{x,z,yaw,label}] }
    drawLayer(ctx, o, s, big) {
      const W = this.W;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.base, 0, 0, this.S, this.S);
      ctx.drawImage(this.fog, 0, 0, this.S, this.S);
      if (o.caches)
        for (const c of o.caches) {
          if (!c.found && !this.isRevealed(c.x, c.z)) continue;
          if (c.found) this.pin(ctx, c.x, c.z, s * 0.8, '#8fe3d0', '');
          else if (big) this.pin(ctx, c.x, c.z, s * 0.8, 'rgba(241,238,228,0.55)', '?');
        }
      const marks = new Map((o.marks || []).map((m) => [m.loc, m]));
      for (const l of W.locations) {
        const mk = marks.get(l);
        const vis = this.isRevealed(l.x, l.z) || mk;
        if (!vis) continue;
        this.icon(ctx, l, s, mk && mk.hi, !mk && big);
        if (big) {
          ctx.fillStyle = '#f1eee4';
          ctx.strokeStyle = 'rgba(0,0,0,0.7)';
          ctx.lineWidth = 3;
          ctx.textAlign = 'center';
          ctx.font = '600 11px "Barlow Condensed", sans-serif';
          ctx.strokeText(l.name, l.x, l.z + 20);
          ctx.fillText(l.name, l.x, l.z + 20);
        }
      }
      if (o.route && o.route.length > 1) {
        ctx.save();
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(20,20,16,0.7)';
        ctx.lineWidth = s * 6;
        ctx.beginPath();
        o.route.forEach((p, i) => (i ? ctx.lineTo(p.x, p.z) : ctx.moveTo(p.x, p.z)));
        ctx.stroke();
        ctx.strokeStyle = '#ff9a4a';
        ctx.lineWidth = s * 3.4;
        ctx.setLineDash([s * 7, s * 5]);
        ctx.stroke();
        ctx.restore();
      }
      for (const e of o.extra || []) {
        if (!e.always && !this.isRevealed(e.x, e.z)) continue;
        this.arrow(ctx, e.x, e.z, e.yaw, s * 0.9, e.hi ? '#ffb35c' : '#b9b5a6');
      }
      o.vehicles.forEach((v, i) => {
        if (i !== o.active) this.arrow(ctx, v.pos.x, v.pos.z, v.yaw(), s * (big ? 1 : 0.8), '#d9d3c4');
      });
      const av = o.vehicles[o.active];
      this.arrow(ctx, av.pos.x, av.pos.z, av.yaw(), s * 1.3, '#ff8a3d');
    }
    drawMini(focus, camYaw, o) {
      this.updateFog();
      const cv = this.mini;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const S = Math.round(cv.clientWidth * dpr) || 112;
      if (cv.width !== S) cv.width = cv.height = S;
      const ctx = cv.getContext('2d');
      const range = 110;
      const sc = S / 2 / range;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#16170f';
      ctx.fillRect(0, 0, S, S);
      ctx.save();
      ctx.beginPath();
      ctx.arc(S / 2, S / 2, S / 2, 0, 6.283);
      ctx.clip();
      ctx.translate(S / 2, S / 2);
      ctx.rotate(camYaw);
      ctx.scale(sc, sc);
      ctx.translate(-focus.x, -focus.z);
      this.drawLayer(ctx, o, 1.4 / sc / 1.6, false);
      ctx.restore();
      ctx.fillStyle = '#f1eee4';
      ctx.font = `700 ${Math.round(11 * dpr)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      const nx = S / 2 + Math.sin(camYaw) * (S / 2 - 8 * dpr),
        ny = S / 2 - Math.cos(camYaw) * (S / 2 - 8 * dpr);
      ctx.fillText('N', nx, ny + 4 * dpr);
    }
    drawBig(o) {
      this.updateFog();
      const cv = this.big,
        S = cv.width;
      const ctx = cv.getContext('2d');
      const k = S / this.S;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      this.drawLayer(ctx, o, 1, true);
    }
  }
  DR.Maps = Maps;

  // ---------------- HUD ----------------
  class HUD {
    constructor() {
      this.el = {};
      for (const id of ['vName', 'vCargo', 'fuelBar', 'fuelTxt', 'dmgBar', 'dmgTxt', 'spd', 'gearTxt', 'warn', 'objT', 'objD', 'compStrip', 'compObj', 'toasts', 'action', 'action2', 'gearBtnTxt', 'tAwd', 'tDiff', 'tWinch', 'tReel', 'tAir', 'tLight', 'rankTxt', 'xpBar', 'moneyTxt', 'trial', 'trialT', 'trialM', 'popup', 'speed', 'rpmArc', 'objBar', 'objBarT', 'tHorn']) this.el[id] = $(id);
      this.buildCompass();
      this.cache = {};
      this.popQ = [];
      this.popT = 0;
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
      this.set('name', e.vName, sp.name);
      const c = v.cargo;
      this.set('cargo', e.vCargo, c && c.n ? `${c.n} × ${DR.CARGO[c.kind].name.toLowerCase()}` : sp.cap ? 'Empty' : '');
      const fp = v.fuel / sp.fuelCap;
      this.set('fuelW', e.fuelBar, `scaleX(${fp.toFixed(3)})`, 'transform');
      this.set('fuelC', e.fuelBar, fp < 0.15 ? '#ff5a4a' : '#cfe08a', 'background');
      this.set('fuelT', e.fuelTxt, Math.ceil(v.fuel) + ' L');
      const dp = v.damage / sp.dmgMax;
      this.set('dmgW', e.dmgBar, (dp * 100).toFixed(1) + '%', 'width');
      this.set('dmgT', e.dmgTxt, Math.round(dp * 100) + '%');
      this.set('spd', e.spd, String(Math.round(Math.abs(v.speedF) * 3.6)));
      this.set('gear', e.gearTxt, v.gearLabel || 'A1');
      // rev counter arc
      const rf = DR.clamp((v.rpm - 0.12) / 1.0, 0, 1);
      this.set('rpm', e.rpmArc, (rf * 100).toFixed(1) + ' 100', 'strokeDasharray');
      const red = rf > 0.86;
      if (this.cache.red !== red) {
        this.cache.red = red;
        e.speed.classList.toggle('redline', red);
      }
      this.set('gearBtn', e.gearBtnTxt, v.gear === 'A' ? 'Auto' : v.gear === 'L' ? 'Low' : 'Rev');
      this.pressed(e.tAwd, v.awd);
      this.pressed(e.tDiff, v.diff);
      e.tDiff.disabled = !sp.diffLock;
      this.pressed(e.tWinch, !!v.winch);
      if (this.cache.air !== !!sp.ctis) {
        this.cache.air = !!sp.ctis;
        e.tAir.classList.toggle('hidden', !sp.ctis);
      }
      this.pressed(e.tAir, !!v.airDown);
      this.pressed(e.tLight, v.lights);
      e.tReel.classList.toggle('hidden', !v.winch);
      // compass: camYaw is the camera's orbit angle, so it looks the opposite way.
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
        const road = objective.road;
        this.set('objD', e.objD, d < 15 ? 'You are here' : road ? `${Math.round(road)} m by road · ${Math.round(d)} m direct` : Math.round(d) + ' m');
      } else {
        e.compObj.style.display = 'none';
        this.set('objD', e.objD, objective && objective.sub ? objective.sub : '');
      }
      this.set('objT', e.objT, objective ? objective.text : 'Free roam');
      const pr = objective && objective.prog !== undefined ? objective.prog : -1;
      this.set('objP', e.objBarT, pr < 0 ? 'none' : '', 'display');
      if (pr >= 0) this.set('objB', e.objBar, `scaleX(${pr.toFixed(3)})`, 'transform');
    }
    career(p) {
      const r = p.rankInfo();
      this.set('rank', this.el.rankTxt, 'R' + r.rank);
      this.set('xp', this.el.xpBar, `scaleX(${r.frac.toFixed(3)})`, 'transform');
      this.set('money', this.el.moneyTxt, fmtMoney(p.s.money));
    }
    trial(t) {
      const e = this.el;
      e.trial.classList.toggle('hidden', !t);
      if (!t) return;
      this.set('trialT', e.trialT, DR.fmtTime(t.time));
      const m = t.def.medals.findIndex((x) => t.time <= x);
      this.set('trialM', e.trialM, m >= 0 ? `${t.def.title} · ${DR.MEDALS[m]} pace` : `${t.def.title} · no medal`);
      e.trialM.dataset.m = m;
    }
    // up to two context actions: [{text, prog}]
    actions(list) {
      for (const [i, el] of [this.el.action, this.el.action2].entries()) {
        const a = list[i];
        if (!a) {
          if (!el.classList.contains('hidden')) {
            el.classList.add('hidden');
            el.dataset.l = '';
          }
          continue;
        }
        el.classList.remove('hidden');
        el.classList.toggle('alt', !!a.alt);
        if (el.dataset.l !== a.text) {
          el.dataset.l = a.text;
          el.textContent = a.text;
          const p = document.createElement('div');
          p.className = 'prog';
          el.appendChild(p);
        }
        el.lastChild.style.width = (a.prog || 0) * 100 + '%';
      }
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
    // big centre card for rewards, rank-ups and medals; queued so they never overlap
    popup(title, lines, kind) {
      this.popQ.push({ title, lines, kind });
      if (this.popQ.length > 4) this.popQ.splice(1, 1);
      if (this.popT <= 0) this.nextPopup();
    }
    nextPopup() {
      const p = this.popQ.shift();
      const el = this.el.popup;
      if (!p) {
        el.classList.add('hidden');
        return;
      }
      el.className = 'pop ' + (p.kind || '');
      el.textContent = '';
      const h = document.createElement('b');
      h.textContent = p.title;
      el.appendChild(h);
      for (const l of p.lines || []) {
        const s = document.createElement('span');
        s.textContent = l;
        el.appendChild(s);
      }
      void el.offsetWidth;
      el.classList.add('show');
      this.popT = p.kind === 'rank' ? 3.6 : 2.6;
    }
    tick(dt) {
      if (this.popT > 0) {
        this.popT -= dt;
        if (this.popT <= 0) this.nextPopup();
      }
    }
  }
  DR.HUD = HUD;
})();
