/* Deep Rut — vehicle specs and rigid-body off-road physics */
(function () {
  'use strict';
  const DR = window.DR;
  const V3 = THREE.Vector3;
  const G = 9.81;

  DR.SPECS = {
    marten: {
      id: 'marten',
      name: 'Marten 4x4',
      role: 'Light scout. Quick, frugal, floats over soft ground. Cannot carry logs.',
      mass: 1750,
      size: [1.8, 1.6, 4.1],
      wheelR: 0.43,
      wheelW: 0.31,
      Iw: 7,
      track: 1.52,
      axles: [
        { z: 1.25, steer: 1, drive: 'awd' },
        { z: -1.2, steer: 0, drive: 'always' },
      ],
      mountY: 0.05,
      restLen: 0.34,
      k: 30000,
      c: 3300,
      maxSteer: 0.6,
      engine: 10500,
      top: 20,
      low: { mult: 2.1, top: 4.8 },
      revTop: 5,
      brake: 2600,
      grip: 1.0,
      mudGrip: 1.0,
      fuelCap: 80,
      fuelIdle: 0.3,
      fuelLoad: 2.4,
      dmgMax: 300,
      dmgK: 14,
      buoy: 0.55,
      cdA: 1.1,
      winch: { force: 38000, range: 22, speed: 1.3, pt: [0, -0.05, 2.15] },
      intake: [0.6, 0.55, 1.55],
      exhaust: [-0.6, -0.22, -2.05],
      lightPt: [0, 0.35, 2.15],
      seat: [0.38, 1.05, 0.15],
      chassis: [
        [0.62, -0.2, 1.95], [-0.62, -0.2, 1.95], [0.62, -0.18, -1.95], [-0.62, -0.18, -1.95],
        [0, -0.27, 1.25], [0, -0.27, -1.2], [0, -0.2, 0],
        [0.85, 1.38, 1.4], [-0.85, 1.38, 1.4], [0.85, 1.38, -1.8], [-0.85, 1.38, -1.8],
        [0, 0.1, 2.2], [0, 0.2, -2.1], [0.92, 0.5, 0], [-0.92, 0.5, 0],
      ],
      spheres: [[0, 0.35, 1.3, 0.92], [0, 0.35, -0.05, 0.92], [0, 0.35, -1.35, 0.92]],
      float: [[0.85, -0.15, 1.9], [-0.85, -0.15, 1.9], [0.85, -0.15, -1.9], [-0.85, -0.15, -1.9], [0.85, 0.9, 1.6], [-0.85, 0.9, 1.6], [0.85, 0.9, -1.8], [-0.85, 0.9, -1.8]],
      cam: { dist: 8.5, h: 1.3 },
      cargo: false,
      bound: 3.2,
    },
    bison: {
      id: 'bison',
      name: 'Bison 6x6',
      role: 'Heavy 6x6 hauler with snorkel. Slow but unstoppable. Carries logs.',
      mass: 9500,
      size: [2.5, 2.8, 8.0],
      wheelR: 0.62,
      wheelW: 0.45,
      Iw: 45,
      track: 2.0,
      axles: [
        { z: 2.75, steer: 1, drive: 'awd' },
        { z: -0.95, steer: 0, drive: 'always' },
        { z: -2.45, steer: 0, drive: 'always' },
      ],
      mountY: 0.0,
      restLen: 0.42,
      k: 100000,
      c: 12500,
      maxSteer: 0.52,
      engine: 56000,
      top: 16,
      low: { mult: 2.1, top: 3.8 },
      revTop: 4.2,
      brake: 9500,
      grip: 1.0,
      mudGrip: 1.08,
      fuelCap: 220,
      fuelIdle: 0.7,
      fuelLoad: 6.0,
      dmgMax: 600,
      dmgK: 20,
      buoy: 0.5,
      cdA: 3.2,
      winch: { force: 120000, range: 24, speed: 1.0, pt: [0, -0.1, 4.12] },
      intake: [-1.22, 2.55, 1.75],
      exhaust: [1.2, 2.3, 1.05],
      lightPt: [0, 0.45, 4.05],
      seat: [0.5, 1.95, 1.75],
      chassis: [
        [0, -0.5, 2.75], [0, -0.5, -0.95], [0, -0.5, -2.45], [0.55, -0.32, 3.7], [-0.55, -0.32, 3.7],
        [0.55, -0.3, -3.8], [-0.55, -0.3, -3.8], [0, -0.32, 0.9],
        [1.2, 2.3, 2.3], [-1.2, 2.3, 2.3], [1.2, 2.3, 0.6], [-1.2, 2.3, 0.6], [1.2, 1.4, -3.9], [-1.2, 1.4, -3.9],
        [0, -0.1, 4.15], [0, 0.0, -4.05], [1.25, 0.6, 0], [-1.25, 0.6, 0],
      ],
      spheres: [[0, 0.6, 3.2, 1.25], [0, 0.6, 1.6, 1.25], [0, 0.6, 0, 1.25], [0, 0.6, -1.6, 1.25], [0, 0.6, -3.2, 1.25]],
      float: [[1.2, -0.3, 3.8], [-1.2, -0.3, 3.8], [1.2, -0.3, -3.8], [-1.2, -0.3, -3.8], [1.2, 1.4, 2.0], [-1.2, 1.4, 2.0], [1.2, 1.0, -3.8], [-1.2, 1.0, -3.8]],
      cam: { dist: 13, h: 2.2 },
      cargo: true,
      cargoMass: 4200,
      bound: 5.2,
    },
  };

  // scratch vectors
  const tA = new V3(),
    tB = new V3(),
    tC = new V3(),
    tD = new V3(),
    tE = new V3(),
    tN = new V3(),
    tF = new V3();
  const up = new V3(),
    fwd = new V3(),
    left = new V3();
  const qInv = new THREE.Quaternion();
  const FOOT = [-0.72, -0.38, 0, 0.38, 0.72];
  const AUTO_GEARS = [0.3, 0.52, 0.76, 1.0];

  class Vehicle {
    constructor(spec, world) {
      this.spec = spec;
      this.world = world;
      this.T = world.T;
      this.pos = new V3();
      this.quat = new THREE.Quaternion();
      this.vel = new V3();
      this.angVel = new V3();
      this.prevPos = new V3();
      this.prevQuat = new THREE.Quaternion();
      this.F = new V3();
      this.Tq = new V3();
      this.Ib = new V3();
      this.wheels = [];
      for (const ax of spec.axles) {
        for (const side of [1, -1]) {
          this.wheels.push({
            x: (side * spec.track) / 2,
            y: spec.mountY,
            z: ax.z,
            steer: ax.steer,
            drive: ax.drive,
            left: side > 0,
            s: spec.restLen,
            comp: 0,
            prevComp: 0,
            omega: 0,
            spin: 0,
            steerA: 0,
            grounded: false,
            N: 0,
            cp: new V3(),
            n: new V3(0, 1, 0),
            fw: new V3(),
            side: new V3(),
            vLong: 0,
            vLat: 0,
            mu: 0.8,
            mat: 0,
            slip: 0,
            depth: 0,
            water: false,
            Flong: 0,
            Flat: 0,
            meL: 1,
            meS: 1,
            driven: false,
          });
        }
      }
      this.qlist = [];
      this.reset();
      this.setMass(spec.mass);
    }
    reset() {
      const sp = this.spec;
      this.fuel = sp.fuelCap;
      this.damage = 0;
      this.awd = false;
      this.diff = false;
      this.gear = 'A';
      this.autoRev = false;
      this.loaded = false;
      this.mud = 0.08;
      this.flooded = 0;
      this.winch = null;
      this.steerVal = 0;
      this.odo = 0;
      this.thr = 0;
      this.rpm = 0.2;
      this.submerged = 0;
      this.belly = 0;
      this.impact = 0;
      this.speedF = 0;
      this.lights = false;
    }
    setMass(m) {
      const [w, h, l] = this.spec.size;
      this.mass = m;
      this.Ib.set((m / 12) * (h * h + l * l), (m / 12) * (w * w + l * l), (m / 12) * (w * w + h * h)).multiplyScalar(1.1);
    }
    place(x, z, yaw) {
      const T = this.T;
      const sp = this.spec;
      this.quat.setFromAxisAngle(new V3(0, 1, 0), yaw);
      const ground = Math.max(T.height(x, z), this.world.waterY - 5);
      const gh = -(sp.mountY - sp.restLen * 0.55 - sp.wheelR);
      let maxH = ground;
      for (const w of this.wheels) {
        tA.set(w.x, 0, w.z).applyQuaternion(this.quat);
        maxH = Math.max(maxH, T.height(x + tA.x, z + tA.z));
      }
      this.pos.set(x, maxH + gh + 0.15, z);
      this.vel.set(0, 0, 0);
      this.angVel.set(0, 0, 0);
      for (const w of this.wheels) {
        w.omega = 0;
        w.s = sp.restLen;
        w.prevComp = 0;
      }
      this.prevPos.copy(this.pos);
      this.prevQuat.copy(this.quat);
      this.winch = null;
    }
    yaw() {
      tA.set(0, 0, 1).applyQuaternion(this.quat);
      return Math.atan2(tA.x, tA.z);
    }
    toWorld(p, out) {
      return out.set(p[0], p[1], p[2]).applyQuaternion(this.quat).add(this.pos);
    }
    // inverse world inertia * v
    iinv(v, out) {
      qInv.copy(this.quat).invert();
      out.copy(v).applyQuaternion(qInv);
      out.set(out.x / this.Ib.x, out.y / this.Ib.y, out.z / this.Ib.z);
      return out.applyQuaternion(this.quat);
    }
    pointVel(p, out) {
      out.subVectors(p, this.pos);
      out.crossVectors(this.angVel, out);
      return out.add(this.vel);
    }
    effMass(p, dir) {
      tE.subVectors(p, this.pos);
      const r = tE;
      tF.crossVectors(r, dir);
      this.iinv(tF, tF);
      tF.cross(r);
      return 1 / (1 / this.mass + dir.dot(tF));
    }
    addForce(f, p) {
      this.F.add(f);
      tE.subVectors(p, this.pos).cross(f);
      this.Tq.add(tE);
    }
    impulse(j, p) {
      this.vel.addScaledVector(j, 1 / this.mass);
      tE.subVectors(p, this.pos).cross(j);
      this.iinv(tE, tE);
      this.angVel.add(tE);
    }

    step(dt, ctl) {
      const sp = this.spec,
        T = this.T,
        W = this.world,
        m = this.mass,
        r = sp.wheelR;
      const WY = W.waterY;
      this.prevPos.copy(this.pos);
      this.prevQuat.copy(this.quat);
      up.set(0, 1, 0).applyQuaternion(this.quat);
      fwd.set(0, 0, 1).applyQuaternion(this.quat);
      left.set(1, 0, 0).applyQuaternion(this.quat);
      this.F.set(0, -G * m, 0);
      this.Tq.set(0, 0, 0);

      // ---------- controls ----------
      const vF = this.vel.dot(fwd);
      this.speedF = vF;
      this.steerVal = DR.approach(this.steerVal, ctl.steer, (Math.abs(ctl.steer) < Math.abs(this.steerVal) ? 3.2 : 2.2) * dt);
      const maxA = (sp.maxSteer / (1 + Math.abs(vF) * 0.055)) * (this.diff ? 0.62 : 1);
      const steerAngle = -this.steerVal * maxA;
      let dir = 1,
        thr = 0,
        brk = 0;
      if (this.gear === 'R') {
        dir = -1;
        thr = ctl.gas;
        brk = ctl.brake;
      } else if (this.gear === 'L') {
        thr = ctl.gas;
        brk = ctl.brake;
      } else {
        if (ctl.gas > 0.05) {
          if (vF < -0.7) brk = ctl.gas;
          else thr = ctl.gas;
        } else if (ctl.brake > 0.05) {
          if (vF > 0.7) brk = ctl.brake;
          else {
            dir = -1;
            thr = ctl.brake;
          }
        }
      }
      if (ctl.handbrake) brk = 1;
      const low = this.gear !== 'A';
      let top, mult;
      if (this.gear === 'L') {
        top = sp.low.top;
        mult = sp.low.mult;
      } else if (dir < 0) {
        top = sp.revTop;
        mult = sp.low.mult * 0.85;
      } else {
        // simple 4-speed automatic
        const gt = AUTO_GEARS;
        let g = this.ag || 0;
        const av = Math.abs(vF);
        if (g < 3 && av > gt[g] * sp.top * 0.82) g++;
        else if (g > 0 && av < gt[g - 1] * sp.top * 0.6) g--;
        this.ag = g;
        top = gt[g] * sp.top;
        mult = DR.lerp(sp.low.mult * 0.85, 1, g / 3);
      }
      this.gearLabel = this.gear === 'A' ? (dir < 0 ? 'R' : 'A' + ((this.ag || 0) + 1)) : this.gear;
      const engineOK = this.fuel > 0 && this.flooded < 1;
      this.thr = engineOK ? thr : 0;
      const reeling = !!(this.winch && ctl.reel);

      // ---------- wheel contacts ----------
      let nG = 0;
      for (const w of this.wheels) {
        const mw = this.toWorld([w.x, w.y, w.z], tA);
        const sa = w.steer ? steerAngle : 0;
        w.steerA = sa;
        const wf = w.fw.copy(fwd).multiplyScalar(Math.cos(sa)).addScaledVector(left, Math.sin(sa));
        let hfx = wf.x,
          hfz = wf.z;
        const hl = Math.hypot(hfx, hfz) || 1;
        hfx /= hl;
        hfz /= hl;
        if (up.y < 0.15) {
          w.grounded = false;
          w.N = 0;
          w.Flong = w.Flat = 0;
          w.s = sp.restLen;
          continue;
        }
        const upy = up.y;
        const bx = mw.x - up.x * w.s,
          bz = mw.z - up.z * w.s;
        let sc = 1e9,
          kx = bx,
          kz = bz,
          kdx = 0;
        for (let f = 0; f < FOOT.length; f++) {
          const dx = FOOT[f] * r;
          const px = bx + hfx * dx,
            pz = bz + hfz * dx;
          const yReq = T.height(px, pz) + Math.sqrt(r * r - dx * dx);
          const s = (mw.y - yReq) / upy;
          if (s < sc) {
            sc = s;
            kx = px;
            kz = pz;
            kdx = dx;
          }
        }
        const L = sp.restLen;
        if (sc >= L) {
          w.grounded = false;
          w.comp = 0;
          w.prevComp = 0;
          w.s = L;
          w.N = 0;
          w.Flong = w.Flat = 0;
          continue;
        }
        w.grounded = true;
        nG++;
        const comp = L - sc;
        w.s = Math.max(0, sc);
        const cv = DR.clamp((comp - w.prevComp) / dt, -6, 6);
        w.prevComp = comp;
        w.comp = comp;
        let Fs = sp.k * comp + sp.c * cv;
        if (comp > L) Fs += sp.k * 6 * (comp - L);
        Fs = DR.clamp(Fs, 0, m * G * 3);
        w.N = Fs;
        const cpy = T.height(kx, kz);
        w.cp.set(kx, cpy, kz);
        T.normal(kx, kz, tN);
        // wheel centre -> contact direction for obstacle response
        tB.copy(mw).addScaledVector(up, -w.s).sub(w.cp);
        const lb = tB.length() || 1;
        w.n.copy(tN).multiplyScalar(0.5).addScaledVector(tB, 0.5 / lb).normalize();
        // tyre frame on contact plane
        w.fw.addScaledVector(w.n, -w.fw.dot(w.n)).normalize();
        w.side.crossVectors(w.n, w.fw).normalize();
        this.pointVel(w.cp, tC);
        w.vLong = tC.dot(w.fw);
        w.vLat = tC.dot(w.side);
        w.mat = T.matAt(kx, kz);
        const mp = DR.MATP[w.mat];
        w.water = cpy < WY - 0.05;
        let mu = mp.mu * sp.grip;
        if (w.mat === DR.MAT.MUD || w.mat === DR.MAT.DEEP) mu *= sp.mudGrip;
        if (w.water) mu *= 0.88;
        w.mu = mu;
        w.depth = T.sinkAt(kx, kz);
        w.kdx = kdx;
      }
      const nGe = Math.max(1, nG);
      for (const w of this.wheels) {
        if (!w.grounded) continue;
        w.meL = this.effMass(w.cp, w.fw) / nGe;
        w.meS = this.effMass(w.cp, w.side) / nGe;
      }

      // ---------- drivetrain ----------
      let nd = 0,
        sumO = 0,
        maxO = 0;
      for (const w of this.wheels) {
        w.driven = w.drive === 'always' || (this.awd && w.drive === 'awd');
        if (w.driven) {
          nd++;
          const a = Math.abs(w.omega);
          sumO += a;
          if (a > maxO) maxO = a;
        }
      }
      const oAvg = sumO / nd;
      const oEng = 0.75 * oAvg + 0.25 * maxO;
      const ratio = (oEng * r) / top;
      const curve = 1 - DR.smooth(0.86, 1.02, ratio);
      let Feng = engineOK ? this.thr * sp.engine * mult * curve : 0;
      if (this.damage >= sp.dmgMax) Feng *= 0.3;
      // Torque split: locked transfer case between driven axles, each axle has an open
      // differential (torque limited by its weakest wheel) unless the diff lock is on.
      const axles = this._axles || (this._axles = []);
      axles.length = 0;
      for (let a = 0; a < this.wheels.length; a += 2) {
        const wl = this.wheels[a],
          wr = this.wheels[a + 1];
        wl.T = wr.T = 0;
        if (!wl.driven) continue;
        const cl = wl.grounded ? wl.mu * wl.N * r : 0,
          cr = wr.grounded ? wr.mu * wr.N * r : 0;
        axles.push({ wl, wr, cl, cr, cap: this.diff ? cl + cr : 2 * Math.min(cl, cr), T: 0, sat: false });
      }
      let rem = Feng * r;
      for (let it = 0; it < axles.length && rem > 1e-3; it++) {
        const openAx = axles.filter((a) => !a.sat);
        if (!openAx.length) break;
        const share = rem / openAx.length;
        let any = false;
        for (const a of openAx)
          if (a.cap - a.T < share) {
            rem -= a.cap - a.T;
            a.T = a.cap;
            a.sat = true;
            any = true;
          }
        if (!any) {
          for (const a of openAx) a.T += share;
          rem = 0;
        }
      }
      if (rem > 1e-3) for (const a of axles) a.T += rem / axles.length;
      for (const a of axles) {
        let fl = 0.5;
        if (this.diff && a.cl + a.cr > 1e-3) fl = a.cl / (a.cl + a.cr);
        a.wl.T = a.T * fl * dir;
        a.wr.T = a.T * (1 - fl) * dir;
      }
      this.rpm = DR.clamp(0.16 + Math.min(ratio, 1.05) * 0.8 + this.thr * 0.12, 0, 1.15) * (engineOK ? 1 : 0);
      const engBrake = this.thr > 0.02 ? 0 : low ? 2.2 : 0.6;
      const hold = this.thr < 0.02 && brk < 0.02 && Math.abs(vF) < 1.0 && !reeling ? 0.7 : 0;
      const bT = Math.max(brk, hold) * sp.brake;

      const groups = this._groups || (this._groups = []);
      groups.length = 0;
      if (this.diff) {
        const g = [];
        for (const w of this.wheels) if (w.driven) g.push(w);
        groups.push(g);
        for (const w of this.wheels) if (!w.driven) groups.push([w]);
      } else for (const w of this.wheels) groups.push([w]);

      for (const g of groups) {
        const nM = g.length;
        const Ig = sp.Iw * nM;
        let om = 0,
          Tg = 0;
        for (const w of g) {
          om += w.omega;
          if (w.driven) Tg += w.T;
        }
        om /= nM;
        om += (Tg / Ig) * dt;
        if (engBrake && g[0].driven) om /= 1 + engBrake * dt;
        const dB = ((bT * nM) / Ig) * dt;
        if (Math.abs(om) <= dB) om = 0;
        else om -= Math.sign(om) * dB;
        let sumT = 0;
        for (const w of g) {
          if (!w.grounded) continue;
          const slip = om * r - w.vLong;
          const denom = dt * ((r * r * nM) / Ig + 1 / w.meL);
          let fl = (slip / denom) * 0.8;
          let fs = ((-w.vLat * w.meS) / dt) * 0.7;
          const Fmax = w.mu * w.N;
          const mag = Math.hypot(fl, fs);
          if (mag > Fmax) {
            const k = Fmax / mag;
            fl *= k;
            fs *= k;
          }
          w.Flong = fl;
          w.Flat = fs;
          w.slip = slip;
          sumT += fl * r;
        }
        om -= (sumT * dt) / Ig;
        if (!g.some((w) => w.grounded)) om *= 0.995;
        for (const w of g) w.omega = om;
      }

      // ---------- apply tyre & suspension forces, deform ground ----------
      let mudWheels = 0;
      for (const w of this.wheels) {
        if (!w.grounded) continue;
        const mp = DR.MATP[w.mat];
        const dr = w.depth / r;
        const soft = w.mat === DR.MAT.MUD || w.mat === DR.MAT.DEEP;
        // rolling resistance + climbing out of the rut + viscous mud drag
        let Frr = w.N * (mp.crr + 0.16 * dr * dr + (w.water ? 0.03 : 0) + (soft ? 0.1 * dr * Math.abs(w.vLong) : 0));
        Frr = Math.min(Frr, (Math.abs(w.vLong) * w.meL) / dt) * Math.sign(w.vLong);
        tA.copy(w.n).multiplyScalar(w.N);
        this.addForce(tA, w.cp);
        tA.copy(w.fw).multiplyScalar(w.Flong - Frr).addScaledVector(w.side, w.Flat);
        tB.subVectors(this.pos, w.cp);
        tC.copy(w.cp).addScaledVector(up, tB.dot(up) * 0.42);
        this.addForce(tA, tC);
        if (mp.depth > 0) {
          const area = sp.wheelW * r * 0.75;
          const p = w.N / area / 1000;
          const f = Math.pow(DR.clamp((p - 0.3 * mp.bear) / (3 * mp.bear), 0, 1), 0.7) / (1 + 0.12 * Math.abs(w.vLong));
          const slipSp = Math.abs(w.slip);
          const dig = slipSp > 0.6 ? (slipSp - 0.6) * 0.012 * dt * (mp.depth / 0.36) * (this.thr > 0 ? 1 : 0.3) : 0;
          const moving = Math.abs(w.vLong) + Math.abs(w.vLat) > 0.08;
          if (moving || dig > 0) {
            T.deform(w.cp.x, w.cp.z, sp.wheelW * 0.5 + 0.3, mp.depth * f, dig, soft ? 9 : 2, soft ? 0 : 7);
          }
          if (soft) mudWheels++;
        }
      }

      // ---------- chassis vs terrain ----------
      this.belly = 0;
      const kc = m * 150,
        cc = m * 15;
      for (const p of sp.chassis) {
        const wp = this.toWorld(p, tA);
        const h = T.height(wp.x, wp.z);
        const pen = h - wp.y;
        if (pen <= 0) continue;
        T.normal(wp.x, wp.z, tN);
        this.pointVel(wp, tB);
        const vn = tB.dot(tN);
        const mat = T.matAt(wp.x, wp.z);
        const soft = mat === DR.MAT.MUD || mat === DR.MAT.DEEP;
        const Fn = Math.max(0, (soft ? kc * 0.3 : kc) * Math.min(pen, 0.5) - cc * vn);
        tC.copy(tB).addScaledVector(tN, -vn);
        const vt = tC.length();
        const muC = soft ? 0.55 : 0.5;
        tD.copy(tN).multiplyScalar(Fn);
        if (vt > 1e-4) tD.addScaledVector(tC, -Math.min(muC * Fn, (vt * m) / 6 / dt) / vt);
        this.addForce(tD, wp);
        if (p[1] < 0.2) this.belly++;
        if (-vn > 5.5) this.hurt((-vn - 5.5) * 3.5);
        if (soft && vt > 0.1) T.deform(wp.x, wp.z, 0.55, DR.MATP[mat].depth, 0.003, 6, 0);
      }

      // ---------- water ----------
      let sub = 0;
      const nf = sp.float.length;
      for (const p of sp.float) {
        const wp = this.toWorld(p, tA);
        const d = WY - wp.y;
        if (d <= 0 || T.height(wp.x, wp.z) > WY) continue;
        const f = Math.min(d / 0.6, 1);
        sub += f;
        tD.set(0, (sp.buoy * m * G * f) / nf, 0);
        W.flowAt(wp.x, wp.z, tC);
        this.pointVel(wp, tB).sub(tC);
        tD.addScaledVector(tB, (-m * 0.7 * f) / nf);
        this.addForce(tD, wp);
      }
      this.submerged = sub / nf;
      const intake = this.toWorld(sp.intake, tA);
      if (intake.y < WY - 0.02 && T.height(intake.x, intake.z) < WY) {
        this.flooded = Math.min(2, this.flooded + dt / 1.2);
        if (this.flooded >= 1) this.hurt(9 * dt);
      } else this.flooded = Math.max(0, this.flooded - dt * 0.4);

      // ---------- winch ----------
      if (this.winch) {
        const wc = this.winch;
        const ap = this.toWorld(sp.winch.pt, tA);
        tB.set(wc.x - ap.x, wc.y - ap.y, wc.z - ap.z);
        const dist = tB.length();
        tB.divideScalar(dist || 1);
        if (reeling && engineOK) wc.len = Math.max(2, wc.len - sp.winch.speed * dt);
        if (dist < wc.len) wc.len = Math.max(2, dist);
        const kr = m * 25,
          cr = m * 4;
        const stretch = dist - wc.len;
        wc.tension = 0;
        if (stretch > 0) {
          const vr = this.pointVel(ap, tC).dot(tB);
          let Ft = kr * stretch - cr * vr;
          if (kr * stretch > sp.winch.force * 1.05) wc.len = dist - sp.winch.force / kr;
          Ft = DR.clamp(Ft, 0, sp.winch.force);
          wc.tension = Ft;
          tD.copy(tB).multiplyScalar(Ft);
          this.addForce(tD, ap);
        }
        if (dist > sp.winch.range * 1.6) {
          this.winch = null;
          this.events && this.events.push('rope');
        }
      }

      // ---------- aero ----------
      const spd = this.vel.length();
      this.F.addScaledVector(this.vel, -0.6 * sp.cdA * spd);

      // ---------- integrate ----------
      this.vel.addScaledVector(this.F, dt / m);
      qInv.copy(this.quat).invert();
      const tb = tA.copy(this.Tq).applyQuaternion(qInv);
      const wb = tB.copy(this.angVel).applyQuaternion(qInv);
      tC.set(this.Ib.x * wb.x, this.Ib.y * wb.y, this.Ib.z * wb.z);
      tD.crossVectors(wb, tC);
      tb.sub(tD);
      wb.x += (tb.x / this.Ib.x) * dt;
      wb.y += (tb.y / this.Ib.y) * dt;
      wb.z += (tb.z / this.Ib.z) * dt;
      this.angVel.copy(wb).applyQuaternion(this.quat);
      this.angVel.multiplyScalar(1 / (1 + 0.3 * dt));
      if (this.angVel.lengthSq() > 400) this.angVel.setLength(20);
      this.collide();
      this.pos.addScaledVector(this.vel, dt);
      const q = this.quat,
        av = this.angVel;
      const hx = av.x * dt * 0.5,
        hy = av.y * dt * 0.5,
        hz = av.z * dt * 0.5;
      const qx = q.x,
        qy = q.y,
        qz = q.z,
        qw = q.w;
      q.set(qx + hx * qw + hy * qz - hz * qy, qy + hy * qw + hz * qx - hx * qz, qz + hz * qw + hx * qy - hy * qx, qw - hx * qx - hy * qy - hz * qz).normalize();
      const S = W.size;
      this.pos.x = DR.clamp(this.pos.x, 2, S - 2);
      this.pos.z = DR.clamp(this.pos.z, 2, S - 2);

      // ---------- consumption & grime ----------
      if (engineOK) {
        const lpm = sp.fuelIdle + sp.fuelLoad * this.thr * (this.awd ? 1.3 : 1) * (this.diff ? 1.12 : 1) + (reeling ? sp.fuelLoad * 0.3 : 0);
        this.fuel = Math.max(0, this.fuel - (lpm / 60) * dt);
        this.lpm = lpm;
      } else this.lpm = 0;
      this.odo += Math.abs(vF) * dt;
      if (mudWheels) this.mud = Math.min(1, this.mud + dt * 0.012 * mudWheels * Math.min(3, Math.abs(vF) + 0.3 * Math.abs(this.wheels[0].slip)));
      if (this.submerged > 0.05) this.mud = Math.max(0, this.mud - dt * 0.08 * this.submerged);
    }

    hurt(amount) {
      this.damage = Math.min(this.spec.dmgMax, this.damage + amount);
    }

    collide() {
      const sp = this.spec,
        W = this.world;
      const list = W.query(this.pos.x, this.pos.z, sp.bound + 1, this.qlist);
      if (W.dynamic) for (const d of W.dynamic) if (d.owner !== this) list.push(d);
      const C = tA,
        n = tB,
        P = tC,
        v = tD;
      for (const s of sp.spheres) {
        this.toWorld(s, C);
        const R = s[3];
        for (const c of list) {
          let pen = 0;
          if (c.type === 0) {
            if (C.y + R < c.y || C.y - R > c.y + c.h) continue;
            const dx = C.x - c.x,
              dz = C.z - c.z;
            const d = Math.hypot(dx, dz);
            pen = R + c.r - d;
            if (pen <= 0) continue;
            n.set(dx / (d || 1), 0, dz / (d || 1));
          } else if (c.type === 1) {
            n.set(C.x - c.x, C.y - c.y, C.z - c.z);
            const d = n.length();
            pen = R + c.r - d;
            if (pen <= 0) continue;
            n.divideScalar(d || 1);
          } else {
            if (C.y - R > c.y1 || C.y + R < c.y0) continue;
            const dx = C.x - c.x,
              dz = C.z - c.z;
            const lx = dx * c.c + dz * c.s,
              lz = -dx * c.s + dz * c.c;
            const qx = DR.clamp(lx, -c.hx, c.hx),
              qz = DR.clamp(lz, -c.hz, c.hz);
            let ex = lx - qx,
              ez = lz - qz;
            const d = Math.hypot(ex, ez);
            if (d > 1e-5) {
              pen = R - d;
              if (pen <= 0) continue;
              ex /= d;
              ez /= d;
            } else {
              const px = c.hx - Math.abs(lx),
                pz = c.hz - Math.abs(lz);
              if (px < pz) {
                ex = Math.sign(lx) || 1;
                ez = 0;
                pen = R + px;
              } else {
                ex = 0;
                ez = Math.sign(lz) || 1;
                pen = R + pz;
              }
            }
            n.set(ex * c.c - ez * c.s, 0, ex * c.s + ez * c.c);
          }
          const corr = Math.min(pen, 0.5) * 0.8;
          this.pos.addScaledVector(n, corr);
          C.addScaledVector(n, corr);
          P.copy(C).addScaledVector(n, -R);
          this.pointVel(P, v);
          const vn = v.dot(n);
          if (vn >= 0) continue;
          const me = this.effMass(P, n);
          const j = -1.15 * vn * me;
          tF.copy(n).multiplyScalar(j);
          this.impulse(tF, P);
          this.pointVel(P, v);
          v.addScaledVector(n, -v.dot(n));
          const vt = v.length();
          if (vt > 1e-3) {
            v.divideScalar(vt);
            const mt = this.effMass(P, v);
            const jt = Math.min(vt * mt, 0.4 * j);
            tF.copy(v).multiplyScalar(-jt);
            this.impulse(tF, P);
          }
          if (-vn > 2.2) {
            this.hurt((-vn - 2.2) * sp.dmgK);
            this.impact = Math.max(this.impact, -vn);
          }
        }
      }
    }

    // world-space OBB used by the other vehicle for collisions
    asCollider() {
      const sp = this.spec;
      const y = this.yaw();
      if (!this._col) this._col = { type: 2, owner: this, q: 0 };
      const c = this._col;
      c.x = this.pos.x;
      c.z = this.pos.z;
      c.y0 = this.pos.y - 1;
      c.y1 = this.pos.y + sp.size[1];
      c.hx = sp.size[0] / 2;
      c.hz = sp.size[2] / 2;
      // local = R(-yaw)*world where local z is the vehicle forward
      c.c = Math.cos(y);
      c.s = -Math.sin(y);
      return c;
    }

    attachWinch() {
      const sp = this.spec;
      const ap = this.toWorld(sp.winch.pt, new V3());
      const f = new V3(0, 0, 1).applyQuaternion(this.quat);
      const a = this.world.findAnchor(ap.x, ap.y, ap.z, sp.winch.range, f.x, f.z);
      if (!a) return false;
      const ay = (a.tree ? a.tree.y : a.y + 0.5) + 1.0;
      this.winch = { x: a.x, y: ay, z: a.z, len: ap.distanceTo(new V3(a.x, ay, a.z)), tension: 0, anchor: a };
      return true;
    }
    recover() {
      const y = this.yaw();
      this.quat.setFromAxisAngle(new V3(0, 1, 0), y);
      const h = Math.max(this.T.height(this.pos.x, this.pos.z), this.world.waterY - 0.3);
      this.pos.y = h + 1.6 + this.spec.wheelR;
      this.vel.set(0, 0, 0);
      this.angVel.set(0, 0, 0);
      this.winch = null;
      this.prevPos.copy(this.pos);
      this.prevQuat.copy(this.quat);
    }
    setLoaded(on) {
      this.loaded = on;
      this.setMass(this.spec.mass + (on ? this.spec.cargoMass : 0));
    }
  }
  DR.Vehicle = Vehicle;
})();
