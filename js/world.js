/* Deep Rut — world plan & procedural generation (terrain, river, mountains, roads, mud, ponds, forest, camps) */
(function () {
  'use strict';
  const DR = window.DR;
  const M = DR.MAT;
  const SIZE = 768,
    CELL = 0.5,
    WATER = 20;

  // Switchback road up Granite Ridge, laid out in (u: uphill, w: across) metres from the quarry
  const QUARRY = [560, 250],
    UP = [0.724, -0.69],
    ACROSS = [0.69, 0.724];
  const uw = (u, w) => [QUARRY[0] + u * 0.94 * UP[0] + w * ACROSS[0], QUARRY[1] + u * 0.94 * UP[1] + w * ACROSS[1]];
  const SWITCHBACK = [[10, 8], [24, 30], [31, 47], [44, 55], [56, 46], [70, -34], [79, -50], [92, -55], [104, -44], [116, 32], [124, 48], [137, 52], [148, 40], [154, 14], [156, 2]].map(([u, w]) => uw(u, w));
  const RELAY = uw(160, 0);

  const PLAN = {
    river: [[255, -20], [248, 40], [262, 95], [250, 150], [232, 210], [248, 268], [280, 322], [290, 378], [298, 440], [300, 520], [322, 590], [312, 660], [298, 720], [302, 800]],
    // produces: cargo kind loaded here. service: repair/refuel available.
    locations: [
      { id: 'garage', name: 'Garage', x: 78, z: 440, pad: 18, r: 11, icon: 'G', produces: 'crates', service: 'full' },
      { id: 'fuel', name: 'Fuel depot', x: 395, z: 285, pad: 15, r: 9, icon: 'F', produces: 'barrels', service: 'full' },
      { id: 'logyard', name: 'Log yard', x: 425, z: 85, pad: 18, r: 10, icon: 'L', produces: 'logs' },
      { id: 'sawmill', name: 'Sawmill', x: 105, z: 115, pad: 18, r: 10, icon: 'S', produces: 'planks' },
      { id: 'quarry', name: 'Quarry', x: QUARRY[0], z: QUARRY[1], pad: 20, r: 11, icon: 'Q', produces: 'stone', service: 'fuel' },
      { id: 'farm', name: 'Birch farm', x: 150, z: 655, pad: 20, r: 11, icon: 'H', produces: 'crates' },
      { id: 'lumber', name: 'Lumber camp', x: 590, z: 690, pad: 20, r: 11, icon: 'C', produces: 'logs', service: 'fuel' },
      { id: 'relay', name: 'Summit relay', x: RELAY[0], z: RELAY[1], pad: 13, r: 8, icon: 'R', scout: true, reveal: 300, centerPad: true },
      { id: 'towerS', name: 'South watchtower', x: 232, z: 472, pad: 9, r: 7, icon: 'T', tower: true, scout: true, bump: 15, sigma: 30, reveal: 190 },
      { id: 'towerW', name: 'West watchtower', x: 175, z: 262, pad: 9, r: 7, icon: 'T', tower: true, scout: true, bump: 12, sigma: 28, reveal: 190 },
      { id: 'towerM', name: 'Marsh watchtower', x: 470, z: 590, pad: 9, r: 7, icon: 'T', tower: true, scout: true, bump: 11, sigma: 26, reveal: 200 },
    ],
    // type 1 logging road, 2 rough trail, 3 mountain road
    roads: [
      { id: 'R1', type: 1, pts: [[78, 440], [120, 420], [170, 395], [230, 385], [288, 375], [340, 352], [372, 318], [395, 285]] },
      { id: 'R2', type: 1, pts: [[395, 285], [420, 240], [440, 190], [440, 140], [425, 85]] },
      { id: 'R3', type: 1, pts: [[425, 85], [385, 100], [335, 122], [290, 140], [250, 148], [205, 140], [160, 128], [105, 115]] },
      { id: 'R4', type: 1, pts: [[105, 115], [85, 165], [62, 225], [68, 295], [58, 360], [66, 410], [78, 440]] },
      { id: 'R5', type: 2, pts: [[170, 395], [190, 425], [208, 452], [232, 472]] },
      { id: 'R6', type: 2, pts: [[62, 225], [100, 238], [140, 252], [175, 262]] },
      { id: 'R7', type: 3, pts: [[440, 190], [478, 204], [520, 228], QUARRY].concat(SWITCHBACK, [RELAY]) },
      { id: 'R8', type: 1, pts: [[78, 440], [60, 447], [50, 472], [57, 510], [80, 552], [110, 602], [150, 655]] },
      { id: 'R9', type: 1, pts: [[150, 655], [205, 676], [258, 688], [305, 691], [352, 700], [420, 704], [500, 698], [590, 690]] },
      { id: 'R10', type: 1, pts: [[590, 690], [604, 630], [588, 568], [548, 505], [506, 440], [468, 372], [438, 300], [420, 240]] },
      { id: 'R11', type: 2, pts: [[420, 704], [432, 668], [448, 632], [470, 590]] },
      { id: 'R12', type: 2, pts: [[150, 655], [172, 600], [186, 540], [192, 480], [190, 425]] },
    ],
    bogs: [[140, 330, 13], [330, 230, 12], [200, 200, 10], [362, 420, 12], [120, 205, 9], [300, 60, 11], [430, 645, 12], [520, 642, 10], [250, 612, 9], [392, 738, 10], [560, 600, 8]],
    // natural ponds: x, z, radius, depth
    ponds: [[455, 657, 10, 1.1], [502, 668, 8, 0.9], [410, 622, 7, 0.8], [205, 615, 11, 1.3], [640, 300, 13, 1.8], [120, 712, 8, 0.9]],
    // ploughed fields near the farm: x0, z0, x1, z1
    fields: [[88, 682, 132, 742], [168, 700, 236, 748], [52, 598, 98, 648]],
    mountains: [
      { x: 735, z: 100, a: 62, s: 90 },
      { x: 722, z: 335, a: 82, s: 80 },
      { x: 668, z: 478, a: 58, s: 60 },
      { x: 600, z: 30, a: 42, s: 70 },
      { x: 760, z: 610, a: 45, s: 70 },
    ],
    abandoned: [
      { id: 'ox', x: 441, z: 641, yaw: 2.4 },
      { id: 'ferret', at: 'relay', dx: -7, dz: 7, yaw: -0.8 },
    ],
  };

  const TREE = { SPRUCE: 0, PINE: 1, BIRCH_Y: 2, BIRCH_G: 3 };
  const TRUNK_R = [0.24, 0.22, 0.15, 0.15];

  class World {
    constructor(seed) {
      this.seed = seed;
      this.size = SIZE;
      this.cell = CELL;
      this.waterY = WATER;
      this.plan = PLAN;
      this.locations = PLAN.locations.map((l) => Object.assign({}, l));
      this.loc = {};
      for (const l of this.locations) this.loc[l.id] = l;
      // trucks left out in the world, waiting to be recovered
      this.abandoned = PLAN.abandoned.map((a) => {
        const l = a.at ? this.loc[a.at] : null;
        return { id: a.id, x: l ? l.x + a.dx : a.x, z: l ? l.z + a.dz : a.z, yaw: a.yaw };
      });
      this.noise = DR.makeNoise(seed);
      this.noise2 = DR.makeNoise(seed + 7);
      this.T = new DR.Terrain(SIZE, CELL, WATER);
      this.trees = [];
      this.rocks = [];
      this.bushes = [];
      this.colliders = [];
      this.GC = 8;
      this.GN = SIZE / this.GC;
      this.cgrid = new Array(this.GN * this.GN);
      for (let i = 0; i < this.cgrid.length; i++) this.cgrid[i] = [];
      this.qstamp = 0;
    }

    steps() {
      return [
        ['Tracing the river', () => this.genRiverField()],
        ['Raising hills', () => this.genBase()],
        ['Clearing yards', () => this.genPads()],
        ['Laying soil and rock', () => this.genMaterials()],
        ['Cutting logging roads', () => this.genRoads()],
        ['Soaking the mud', () => this.genMud()],
        ['Filling the ponds', () => this.genPonds()],
        ['Planting the taiga', () => this.genForest()],
        ['Building camps', () => this.genStructures()],
        ['Hiding supply caches', () => this.genCaches()],
      ];
    }
    generateAll() {
      for (const [, fn] of this.steps()) fn();
    }

    // ---------- coarse helpers ----------
    coarse(A, G, cs, x, z) {
      let fx = DR.clamp(x / cs, 0, G - 1.0001),
        fz = DR.clamp(z / cs, 0, G - 1.0001);
      const i = fx | 0,
        j = fz | 0,
        tx = fx - i,
        tz = fz - j,
        k = j * G + i;
      return (A[k] * (1 - tx) + A[k + 1] * tx) * (1 - tz) + (A[k + G] * (1 - tx) + A[k + G + 1] * tx) * tz;
    }
    riverDist(x, z) {
      return this.coarse(this.rd, this.RG, 4, x, z);
    }
    riverW(x, z) {
      return this.coarse(this.rw, this.RG, 4, x, z);
    }
    roadDist(x, z) {
      return this.coarse(this.roadD, this.DG, 1, x, z);
    }
    // water current (x,z) in m/s at a point
    flowAt(x, z, out) {
      const d = this.riverDist(x, z),
        w = this.riverW(x, z);
      if (d > w) return out.set(0, 0, 0);
      const k = DR.clamp(Math.round(z / 4), 0, this.RG - 1) * this.RG + DR.clamp(Math.round(x / 4), 0, this.RG - 1);
      const s = 1.25 * (1 - (d / w) ** 2);
      return out.set(this.rfx[k] * s, 0, this.rfz[k] * s);
    }
    // pond shape: <1 inside the basin
    pondE(p, x, z) {
      const dx = x - p.x,
        dz = z - p.z;
      const al = dx * p.tx + dz * p.tz,
        lat = -dx * p.tz + dz * p.tx;
      return Math.sqrt((al / p.a) ** 2 + (lat / p.b) ** 2) * (1 + 0.13 * this.noise2(x / 4.3 + p.x, z / 4.3));
    }
    // water surface height at (x, z): river level or a pond's own level
    waterAt(x, z) {
      let y = WATER;
      const P = this.ponds;
      if (P)
        for (let i = 0; i < P.length; i++) {
          const p = P[i];
          if (p.level <= y || Math.abs(x - p.x) > p.R || Math.abs(z - p.z) > p.R) continue;
          if (this.pondE(p, x, z) < 1.03) y = p.level;
        }
      return y;
    }
    pondAt(x, z) {
      for (const p of this.ponds || []) if (Math.abs(x - p.x) < p.R && Math.abs(z - p.z) < p.R && this.pondE(p, x, z) < 1.03) return p;
      return null;
    }
    mountH(x, z) {
      return this.coarse(this.mountC, this.CG, 2, x, z);
    }

    genRiverField() {
      const path = (this.riverPath = DR.samplePath(PLAN.river, 4));
      const G = (this.RG = SIZE / 4 + 1);
      this.rd = new Float32Array(G * G);
      this.rw = new Float32Array(G * G);
      this.rfx = new Float32Array(G * G);
      this.rfz = new Float32Array(G * G);
      const n2 = this.noise2;
      for (let j = 0; j < G; j++)
        for (let i = 0; i < G; i++) {
          const x = i * 4,
            z = j * 4;
          let best = 1e9,
            bt = 0;
          for (let s = 0; s < path.length - 1; s++) {
            const a = path[s],
              b = path[s + 1];
            const ex = b.x - a.x,
              ez = b.z - a.z;
            const l2 = ex * ex + ez * ez || 1;
            let t = ((x - a.x) * ex + (z - a.z) * ez) / l2;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const dx = x - (a.x + ex * t),
              dz = z - (a.z + ez * t);
            const d = dx * dx + dz * dz;
            if (d < best) {
              best = d;
              bt = s;
            }
          }
          const k = j * G + i;
          this.rd[k] = Math.sqrt(best);
          this.rw[k] = 7.8 + 2.4 * n2(x / 70, z / 70);
          this.rfx[k] = path[bt].tx;
          this.rfz[k] = path[bt].tz;
        }
    }

    genBase() {
      const T = this.T,
        S = T.S,
        H = T.H,
        n = this.noise,
        n2 = this.noise2;
      // coarse 2m fields
      const G = (this.CG = SIZE / 2 + 1);
      const hillsC = new Float32Array(G * G);
      const rockC = (this.rockC = new Float32Array(G * G));
      const forestC = (this.forestC = new Float32Array(G * G));
      const tintC = new Float32Array(G * G);
      const mountC = (this.mountC = new Float32Array(G * G));
      // distance to the mountain road's control line keeps crags off the switchbacks
      const r7 = PLAN.roads.find((r) => r.id === 'R7').pts;
      const segD = (x, z) => {
        let best = 1e9;
        for (let s = 0; s < r7.length - 1; s++) {
          const [ax, az] = r7[s],
            [bx, bz] = r7[s + 1];
          const ex = bx - ax,
            ez = bz - az;
          let t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1);
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
        }
        return best;
      };
      const farm = this.loc.farm;
      const raw = (x, z, out) => {
        const a = n.fbm(x / 170, z / 170, 3),
          b = n2.fbm(x / 55 + 31, z / 55 - 17, 2);
        const flat = 1 - 0.65 * Math.exp(-((x - farm.x) ** 2 + (z - farm.z) ** 2) / (2 * 95 * 95));
        let mh = 0;
        for (const p of PLAN.mountains) mh += p.a * Math.exp(-((x - p.x) ** 2 + (z - p.z) ** 2) / (2 * p.s * p.s));
        if (mh > 2) {
          const mask = DR.smooth(10, 50, mh);
          const calm = DR.smooth(14, 60, segD(x, z));
          const r1 = 1 - Math.abs(n2.fbm(x / 72 + 300, z / 72 - 200, 2)),
            r2 = 1 - Math.abs(n(x / 26 - 90, z / 26 + 40));
          mh += mask * (r1 * r1 * 13 + r2 * r2 * 4) * (0.2 + 0.8 * calm);
        }
        out[0] = ((a * 0.5 + 0.5) * 24 + (b * 0.5 + 0.5) * 5) * flat;
        out[1] = mh;
        return out;
      };
      // the switchback face is an even incline so the road can zigzag up it
      const tmp = [0, 0];
      raw(QUARRY[0], QUARRY[1], tmp);
      const tq = tmp[0] + tmp[1];
      const tr = tq + 46;
      const uR = (RELAY[0] - QUARRY[0]) * UP[0] + (RELAY[1] - QUARRY[1]) * UP[1];
      const sw = [QUARRY].concat(SWITCHBACK, [RELAY]);
      const swD = (x, z) => {
        let best = 1e9;
        for (let s = 0; s < sw.length - 1; s++) {
          const [ax, az] = sw[s],
            [bx, bz] = sw[s + 1];
          const ex = bx - ax,
            ez = bz - az;
          let t = ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1);
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
        }
        return best;
      };
      for (let j = 0; j < G; j++)
        for (let i = 0; i < G; i++) {
          const x = i * 2,
            z = j * 2,
            k = j * G + i;
          raw(x, z, tmp);
          let tot = tmp[0] + tmp[1];
          if (Math.abs(x - 620) < 130 && Math.abs(z - 200) < 130) {
            const wc = 1 - DR.smooth(20, 62, swD(x, z));
            if (wc > 0) {
              const u = DR.clamp(((x - QUARRY[0]) * UP[0] + (z - QUARRY[1]) * UP[1]) / uR, 0, 1);
              tot = DR.lerp(tot, DR.lerp(tq, tr, u), wc);
            }
          }
          mountC[k] = tmp[1];
          hillsC[k] = tot - tmp[1];
          const mh = tmp[1];
          rockC[k] = n2.fbm(x / 46 - 50, z / 46 + 9, 2) * 0.5 + 0.5;
          forestC[k] = n.fbm(x / 80 + 100, z / 80 - 40, 2) * 0.5 + 0.5;
          tintC[k] = n(x / 23 + 7, z / 23 + 3) * 0.5 + 0.5;
        }
      const towers = this.locations.filter((l) => l.tower);
      for (let j = 0; j < S; j++) {
        const z = j * CELL;
        for (let i = 0; i < S; i++) {
          const x = i * CELL,
            k = j * S + i;
          const dR = this.riverDist(x, z),
            w = this.riverW(x, z);
          const amp = DR.smooth(10, 85, dR);
          let h = WATER + 2.4 + (this.coarse(hillsC, G, 2, x, z) + this.coarse(mountC, G, 2, x, z)) * amp;
          h += n(x / 9.3, z / 9.3) * 0.32 * (0.4 + 0.6 * amp) + n2(x / 3.3, z / 3.3) * 0.07;
          const edge = Math.min(x, z, SIZE - x, SIZE - z);
          const e = 1 - DR.smooth(0, 70, edge);
          h += e * e * 40;
          for (const t of towers) {
            const d2 = (x - t.x) ** 2 + (z - t.z) ** 2;
            h += t.bump * Math.exp(-d2 / (2 * t.sigma * t.sigma));
          }
          const rk = this.coarse(rockC, G, 2, x, z);
          if (rk > 0.6 && dR > w + 10) h += (rk - 0.6) * 8 * (0.55 + 0.45 * n(x / 4.1, z / 4.1));
          if (dR < w) h = WATER - 0.25 - 2.3 * (1 - (dR / w) ** 2);
          else {
            const t = DR.smooth(0, 1, (dR - w) / 18);
            h = DR.lerp(WATER - 0.25, h, t);
          }
          H[k] = h;
          T.tint[k] = this.coarse(tintC, G, 2, x, z) * 255;
        }
      }
    }

    genPads() {
      const T = this.T,
        S = T.S,
        H = T.H;
      for (const l of this.locations) {
        let sum = 0,
          cnt = 0;
        for (let a = 0; a < 24; a++)
          for (const rr of [0, l.pad * 0.5, l.pad]) {
            sum += T.height(l.x + Math.cos(a * 0.2618) * rr, l.z + Math.sin(a * 0.2618) * rr);
            cnt++;
          }
        const target = l.tower || l.centerPad ? T.height(l.x, l.z) : sum / cnt;
        l.y = target;
        const R = l.pad + (l.tower ? 12 : 22);
        const i0 = Math.max(0, Math.floor((l.x - R) / CELL)),
          i1 = Math.min(T.N, Math.ceil((l.x + R) / CELL));
        const j0 = Math.max(0, Math.floor((l.z - R) / CELL)),
          j1 = Math.min(T.N, Math.ceil((l.z + R) / CELL));
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const d = Math.hypot(i * CELL - l.x, j * CELL - l.z);
            if (d > R) continue;
            const w = 1 - DR.smooth(l.pad, R, d);
            const k = j * S + i;
            H[k] = DR.lerp(H[k], target, w);
          }
      }
    }

    genMaterials() {
      const T = this.T,
        S = T.S,
        H = T.H,
        n = this.noise;
      for (let j = 0; j < S; j++) {
        const z = j * CELL;
        for (let i = 0; i < S; i++) {
          const x = i * CELL,
            k = j * S + i;
          const il = i > 0 ? k - 1 : k,
            ir = i < T.N ? k + 1 : k,
            jd = j > 0 ? k - S : k,
            ju = j < T.N ? k + S : k;
          const gx = (H[ir] - H[il]) / (2 * CELL),
            gz = (H[ju] - H[jd]) / (2 * CELL);
          const slope = Math.sqrt(gx * gx + gz * gz);
          const dR = this.riverDist(x, z),
            w = this.riverW(x, z);
          const rk = this.coarse(this.rockC, this.CG, 2, x, z);
          const mh = this.mountH(x, z);
          let m;
          if (dR < w * 0.8) m = M.MUD;
          else if (dR < w + 2.5) m = M.GRAVEL;
          else if (dR < w + 9 && n(x / 7, z / 7) > -0.25) m = M.MUD;
          else if (mh > 56 + n(x / 13, z / 13) * 6 && slope < 1.1) m = M.SNOW;
          else if (slope > 0.95 || rk > 0.73 || (mh > 28 && (slope > 0.55 || n(x / 9, z / 9) > 0.35))) m = M.ROCK;
          else if (mh > 22 && n(x / 6 + 40, z / 6) > 0.1) m = M.GRAVEL;
          else m = this.coarse(this.forestC, this.CG, 2, x, z) > 0.55 ? M.MOSS : M.GRASS;
          T.mat[k] = m;
        }
      }
      // ploughed fields: soft dirt with furrows
      for (const [x0, z0, x1, z1] of PLAN.fields) {
        for (let j = Math.floor(z0 / CELL); j <= Math.ceil(z1 / CELL); j++)
          for (let i = Math.floor(x0 / CELL); i <= Math.ceil(x1 / CELL); i++) {
            const k = j * S + i;
            if (T.mat[k] === M.ROCK) continue;
            T.mat[k] = n(i * 0.05, j * 0.05) > 0.45 ? M.MUD : M.DIRT;
            H[k] += 0.05 * Math.sin(i * CELL * 2.2);
            T.tint[k] = (i % 3) * 90;
          }
      }
      for (const l of this.locations) {
        const r = l.pad * 0.85;
        const i0 = Math.floor((l.x - r) / CELL),
          i1 = Math.ceil((l.x + r) / CELL),
          j0 = Math.floor((l.z - r) / CELL),
          j1 = Math.ceil((l.z + r) / CELL);
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            if (Math.hypot(i * CELL - l.x, j * CELL - l.z) + n(i * 0.3, j * 0.3) * 1.5 < r) T.mat[j * S + i] = l.tower ? M.ROCK : M.GRAVEL;
          }
      }
    }

    genRoads() {
      const T = this.T,
        S = T.S,
        H = T.H,
        n = this.noise;
      const nT = S * S;
      const roadW = new Float32Array(nT),
        roadH = new Float32Array(nT),
        roadLat = new Float32Array(nT),
        roadT = new Uint8Array(nT);
      const DG = (this.DG = SIZE + 1);
      const roadD = (this.roadD = new Float32Array(DG * DG).fill(40));
      this.roads = [];
      for (const road of PLAN.roads) {
        const pts = DR.samplePath(road.pts, 0.5);
        const main = road.type === 1,
          mtn = road.type === 3;
        const hw = main ? 2.3 : mtn ? 2.2 : 1.5,
          R = main ? 6.5 : mtn ? 6.0 : 4.0,
          win = main ? 40 : mtn ? 14 : 8,
          grade = (main ? 0.15 : mtn ? 0.19 : 0.32) * 0.5,
          cut = main ? 4.5 : mtn ? 8 : 1.5;
        const raw = pts.map((p) => T.height(p.x, p.z));
        const pre = new Float64Array(raw.length + 1);
        for (let i = 0; i < raw.length; i++) pre[i + 1] = pre[i] + raw[i];
        const hs = new Float64Array(pts.length);
        for (let i = 0; i < pts.length; i++) {
          const a = Math.max(0, i - win),
            b = Math.min(raw.length, i + win + 1);
          hs[i] = (pre[b] - pre[a]) / (b - a);
        }
        // endpoints: meet the yard or the road they join at the same height
        const ends = [];
        for (const end of [0, pts.length - 1]) {
          const ep = pts[end];
          let target = null;
          const l = this.locations.find((l) => Math.hypot(l.x - ep.x, l.z - ep.z) < 2);
          if (l) target = l.y;
          else
            for (const o of this.roads)
              for (const q of o.path)
                if (Math.abs(q.x - ep.x) < 2 && Math.abs(q.z - ep.z) < 2) {
                  target = q.h;
                  break;
                }
          if (target === null) continue;
          ends.push([ep.s, target]);
          const span = 34;
          for (let i = 0; i < pts.length; i++) {
            const d = Math.abs(pts[i].s - ep.s);
            if (d > span) continue;
            hs[i] = DR.lerp(hs[i], target, 1 - DR.smooth(0, span, d));
          }
        }
        // limit the grade (per 0.5 m sample) with a forward and a backward pass
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 1; i < hs.length; i++) hs[i] = DR.clamp(hs[i], hs[i - 1] - grade, hs[i - 1] + grade);
          for (let i = hs.length - 2; i >= 0; i--) hs[i] = DR.clamp(hs[i], hs[i + 1] - grade, hs[i + 1] + grade);
        }
        for (let i = 0; i < pts.length; i++) {
          let t = DR.clamp(hs[i], raw[i] - cut, raw[i] + cut * 0.6);
          for (const [es, et] of ends) {
            const d = Math.abs(pts[i].s - es);
            if (d < 14) t = DR.lerp(t, Math.max(et, raw[i] - 0.25), 1 - DR.smooth(0, 14, d));
          }
          const dR = this.riverDist(pts[i].x, pts[i].z),
            w = this.riverW(pts[i].x, pts[i].z);
          if (dR < w + 4) t = Math.max(t, WATER - 0.55);
          pts[i].h = t;
        }
        this.roads.push({ id: road.id, type: road.type, path: pts, length: pts[pts.length - 1].s });
        for (let pi = 0; pi < pts.length; pi++) {
          const p = pts[pi];
          const i0 = Math.max(0, Math.floor((p.x - R) / CELL)),
            i1 = Math.min(T.N, Math.ceil((p.x + R) / CELL));
          const j0 = Math.max(0, Math.floor((p.z - R) / CELL)),
            j1 = Math.min(T.N, Math.ceil((p.z + R) / CELL));
          for (let j = j0; j <= j1; j++)
            for (let i = i0; i <= i1; i++) {
              const dx = i * CELL - p.x,
                dz = j * CELL - p.z;
              const d = Math.sqrt(dx * dx + dz * dz);
              if (d > R) continue;
              const w = 1 - DR.smooth(hw, R, d) - d * 1e-4;
              const k = j * S + i;
              if (w > roadW[k]) {
                roadW[k] = w;
                roadH[k] = p.h;
                roadLat[k] = -dx * p.tz + dz * p.tx;
                roadT[k] = road.type;
              }
            }
          if (pi % 2 === 0) {
            const RR = 16;
            const a0 = Math.max(0, Math.floor(p.x - RR)),
              a1 = Math.min(SIZE, Math.ceil(p.x + RR));
            const b0 = Math.max(0, Math.floor(p.z - RR)),
              b1 = Math.min(SIZE, Math.ceil(p.z + RR));
            for (let b = b0; b <= b1; b++)
              for (let a = a0; a <= a1; a++) {
                const d = Math.hypot(a - p.x, b - p.z);
                const k = b * DG + a;
                if (d < roadD[k]) roadD[k] = d;
              }
          }
        }
      }
      // remember each road cell's sideways offset from the centre line, for the wheel-track shading
      T.rlat = new Int8Array(nT).fill(-128);
      T.rtyp = new Uint8Array(nT);
      for (let k = 0; k < nT; k++) {
        const w = roadW[k];
        if (w <= 0) continue;
        if (w > 0.05) {
          T.rlat[k] = DR.clamp(Math.round(roadLat[k] / 0.06), -126, 126);
          T.rtyp[k] = roadT[k];
        }
        const lat = Math.abs(roadLat[k]);
        const main = roadT[k] !== 2;
        const groove = main ? 0.085 * Math.exp(-(((lat - 0.85) / 0.24) ** 2)) : 0.03 * Math.exp(-(((lat - 0.8) / 0.3) ** 2));
        H[k] = DR.lerp(H[k], roadH[k] - 0.05 - groove, w);
        if (w > 0.5) {
          const i = k % S,
            j = (k / S) | 0;
          if (H[k] < WATER - 0.05) T.mat[k] = M.GRAVEL;
          else if (roadT[k] === 3) T.mat[k] = n(i * 0.13, j * 0.13) > 0.3 ? M.ROCK : M.GRAVEL;
          else if (main) T.mat[k] = M.DIRT;
          else T.mat[k] = n(i * 0.21, j * 0.21) > 0.05 ? M.ROCK : M.GRAVEL;
        }
      }
    }

    genMud() {
      const T = this.T,
        S = T.S,
        H = T.H,
        n = this.noise2;
      const r = DR.rng(this.seed + 31);
      const pitW = new Float32Array(S * S),
        pitDeep = new Uint8Array(S * S);
      const stamp = (x, z, rad, deep, taper) => {
        const R = rad + 1.5;
        const i0 = Math.max(0, Math.floor((x - R) / CELL)),
          i1 = Math.min(T.N, Math.ceil((x + R) / CELL));
        const j0 = Math.max(0, Math.floor((z - R) / CELL)),
          j1 = Math.min(T.N, Math.ceil((z + R) / CELL));
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const px = i * CELL,
              pz = j * CELL;
            const d = Math.hypot(px - x, pz - z) * (1 + 0.22 * n(px / 3.7, pz / 3.7));
            const w = (1 - DR.smooth(rad * 0.5, R, d)) * taper;
            const k = j * S + i;
            if (w > pitW[k]) {
              pitW[k] = w;
              pitDeep[k] = deep ? 1 : 0;
            }
          }
      };
      const nearLoc = (x, z) => this.locations.some((l) => Math.hypot(x - l.x, z - l.z) < l.pad + 14);
      this.pits = [];
      for (const road of this.roads) {
        if (road.type !== 1) continue;
        let s = 30 + r() * 30;
        while (s < road.length - 35) {
          const len = 14 + r() * 16,
            deep = r() < 0.45;
          const mid = road.path[Math.min(road.path.length - 1, Math.round((s + len / 2) / 0.5))];
          const ok = r() < 0.66 && !nearLoc(mid.x, mid.z) && this.riverDist(mid.x, mid.z) > this.riverW(mid.x, mid.z) + 6;
          if (ok) {
            this.pits.push({ x: mid.x, z: mid.z, deep, len });
            for (const p of road.path) {
              if (p.s < s || p.s > s + len) continue;
              const taper = DR.smooth(0, 4, p.s - s) * DR.smooth(0, 4, s + len - p.s) * 0.7 + 0.3;
              stamp(p.x, p.z, 3.3 + 1.1 * n(p.x / 9, p.z / 9), deep, taper);
            }
          }
          s += len + 55 + r() * 45;
        }
      }
      for (const [x, z, rad] of PLAN.bogs) {
        stamp(x, z, rad, true, 1);
        this.pits.push({ x, z, deep: true, len: rad * 2 });
      }
      for (let k = 0; k < S * S; k++) {
        const w = pitW[k];
        if (w < 0.15) continue;
        H[k] -= w * (pitDeep[k] ? 0.3 : 0.17);
        T.mat[k] = pitDeep[k] && w > 0.55 ? M.DEEP : M.MUD;
      }
    }

    // Ponds with their own water level: puddles across the roads and natural ponds
    genPonds() {
      const T = this.T,
        S = T.S,
        H = T.H,
        n = this.noise;
      const r = DR.rng(this.seed + 77);
      this.ponds = [];
      const near = (x, z, list, d) => list.some((p) => Math.hypot(x - p.x, z - p.z) < d);
      const nearLoc = (x, z) => this.locations.some((l) => Math.hypot(x - l.x, z - l.z) < l.pad + 18);
      const rimSpan = (p) => {
        let lo = 1e9,
          hi = -1e9;
        for (let q = 0; q < 24; q++) {
          const ang = (q / 24) * Math.PI * 2;
          const al = Math.cos(ang) * p.a * 1.12,
            lat = Math.sin(ang) * p.b * 1.12;
          const h = T.height(p.x + al * p.tx - lat * p.tz, p.z + al * p.tz + lat * p.tx);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
        return hi - lo;
      };
      for (const road of this.roads) {
        let s = 45 + r() * 40;
        const P = road.path;
        let i = 0;
        while (s < road.length - 45) {
          while (i < P.length - 1 && P[i].s < s) i++;
          const p = P[i],
            pa = P[Math.max(0, i - 14)],
            pb = P[Math.min(P.length - 1, i + 14)];
          const ok =
            r() < 0.9 &&
            Math.abs(pa.h - pb.h) < (road.type === 2 ? 0.7 : 1.0) &&
            !nearLoc(p.x, p.z) &&
            !near(p.x, p.z, this.pits, 16) &&
            !near(p.x, p.z, this.ponds, 40) &&
            this.riverDist(p.x, p.z) > this.riverW(p.x, p.z) + 12;
          const c = ok && { x: p.x, z: p.z, tx: p.tx, tz: p.tz, a: 4.2 + r() * 3.2, b: road.type === 1 ? 3.6 : 3.0, depth: 0.36 + r() * 0.4, road: true };
          if (c && rimSpan(c) < 1.1) {
            this.ponds.push(c);
            s += 60 + r() * 60;
          } else s += 8;
        }
      }
      for (const [x, z, rad, depth] of PLAN.ponds) this.ponds.push({ x, z, tx: 1, tz: 0, a: rad, b: rad * (0.8 + r() * 0.3), depth, road: false });
      const kept = [];
      for (const p of this.ponds) {
        p.R = Math.max(p.a, p.b) * 1.25 + 1.5;
        // water level: just below the lowest point of the rim
        let lo = 1e9,
          hi = -1e9;
        for (let q = 0; q < 48; q++) {
          const ang = (q / 48) * Math.PI * 2;
          const al = Math.cos(ang) * p.a * 1.12,
            lat = Math.sin(ang) * p.b * 1.12;
          const h = T.height(p.x + al * p.tx - lat * p.tz, p.z + al * p.tz + lat * p.tx);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
        kept.push(p);
        p.level = lo - 0.05;
        const i0 = Math.max(1, Math.floor((p.x - p.R) / CELL)),
          i1 = Math.min(T.N - 1, Math.ceil((p.x + p.R) / CELL));
        const j0 = Math.max(1, Math.floor((p.z - p.R) / CELL)),
          j1 = Math.min(T.N - 1, Math.ceil((p.z + p.R) / CELL));
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const k = j * S + i;
            const e = this.pondE(p, i * CELL, j * CELL);
            if (e < 1) {
              const bottom = p.level - p.depth * Math.pow(1 - e * e, 0.6) - 0.04;
              // ramp up to the bank instead of leaving a step where the ground is higher
              H[k] = Math.min(H[k], DR.lerp(bottom, H[k], DR.smooth(0.5, 1, e)));
              T.mat[k] = p.depth > 0.66 && e < 0.5 && p.road ? M.DEEP : M.MUD;
              T.wet[k] = 255;
            } else if (e < 1.16) {
              H[k] = Math.max(H[k], p.level + 0.035 + (e - 1) * 0.15);
              if (T.mat[k] !== M.ROCK) T.mat[k] = M.MUD;
              T.wet[k] = Math.max(T.wet[k], 170);
            }
          }
        p.y = p.level;
      }
      this.ponds = kept;
      T.H0 = Float32Array.from(H);
    }

    // ---------- colliders ----------
    addCollider(c) {
      const GC = this.GC,
        GN = this.GN;
      const rot = c.type === 2 && c.s !== 0;
      const ex = c.type === 2 ? (rot ? Math.hypot(c.hx, c.hz) : c.hx) : c.r;
      const ez = c.type === 2 ? (rot ? Math.hypot(c.hx, c.hz) : c.hz) : c.r;
      const a0 = DR.clamp(Math.floor((c.x - ex) / GC), 0, GN - 1),
        a1 = DR.clamp(Math.floor((c.x + ex) / GC), 0, GN - 1);
      const b0 = DR.clamp(Math.floor((c.z - ez) / GC), 0, GN - 1),
        b1 = DR.clamp(Math.floor((c.z + ez) / GC), 0, GN - 1);
      c.q = 0;
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) this.cgrid[b * GN + a].push(c);
      this.colliders.push(c);
    }
    query(x, z, r, out) {
      out.length = 0;
      const GC = this.GC,
        GN = this.GN;
      const st = ++this.qstamp;
      const a0 = DR.clamp(Math.floor((x - r) / GC), 0, GN - 1),
        a1 = DR.clamp(Math.floor((x + r) / GC), 0, GN - 1);
      const b0 = DR.clamp(Math.floor((z - r) / GC), 0, GN - 1),
        b1 = DR.clamp(Math.floor((z + r) / GC), 0, GN - 1);
      for (let b = b0; b <= b1; b++)
        for (let a = a0; a <= a1; a++) {
          const cell = this.cgrid[b * GN + a];
          for (let i = 0; i < cell.length; i++) {
            const c = cell[i];
            if (c.q === st) continue;
            c.q = st;
            out.push(c);
          }
        }
      return out;
    }
    // nearest winch anchor (tree trunk or post) within range of a point
    findAnchor(x, y, z, range, fx, fz) {
      const list = this.query(x, z, range, []);
      let best = null,
        bd = 1e9;
      for (const c of list) {
        if (!c.anchor) continue;
        const dx = c.x - x,
          dz = c.z - z;
        const d = Math.hypot(dx, dz);
        if (d > range || d < 1.2) continue;
        // prefer anchors ahead of the vehicle
        const ahead = (dx * fx + dz * fz) / (d || 1);
        const score = d * (1.6 - ahead * 0.6);
        if (score < bd) {
          bd = score;
          best = c;
        }
      }
      return best;
    }

    genForest() {
      const T = this.T,
        n = this.noise;
      const r = DR.rng(this.seed + 99);
      const step = 4.3;
      const G = Math.floor(SIZE / step);
      const nearLoc = (x, z, m) => this.locations.some((l) => Math.hypot(x - l.x, z - l.z) < l.pad + m);
      for (let gz = 0; gz < G; gz++)
        for (let gx = 0; gx < G; gx++) {
          const x = (gx + 0.15 + r() * 0.7) * step,
            z = (gz + 0.15 + r() * 0.7) * step;
          const rv = r(),
            rt = r(),
            rs = r(),
            rr = r(),
            rgap = r();
          if (x < 3 || z < 3 || x > SIZE - 3 || z > SIZE - 3) continue;
          const rd = this.roadDist(x, z);
          if (rd < 5.0 + rgap * 2.5) continue;
          const h = T.height(x, z);
          if (h < WATER + 0.45 || h < this.waterAt(x, z) + 0.3) continue;
          if (nearLoc(x, z, 6)) continue;
          if (this.abandoned.some((a) => Math.hypot(x - a.x, z - a.z) < 9)) continue;
          const mi = T.matAt(x, z);
          if (mi === M.DEEP || mi === M.SNOW) continue;
          if (this.inField(x, z, 4)) continue;
          const dens = this.coarse(this.forestC, this.CG, 2, x, z);
          let p = (0.2 + 0.62 * dens) * (1 - 0.92 * DR.smooth(48, 80, this.mountH(x, z)));
          if (mi === M.ROCK) p *= 0.35;
          if (mi === M.MUD) p *= 0.45;
          if (rv > p) continue;
          const birchP = 0.18 + 0.4 * (1 - DR.smooth(6, 28, rd)) + (dens < 0.4 ? 0.15 : 0);
          let t;
          if (rt < birchP) t = rt < birchP * 0.6 ? TREE.BIRCH_Y : TREE.BIRCH_G;
          else t = n(x / 50, z / 50) > 0.2 ? TREE.PINE : TREE.SPRUCE;
          const s = 0.75 + rs * 0.6;
          const tree = { x, y: h, z, t, s, rot: rr * 6.283 };
          this.trees.push(tree);
          this.addCollider({ type: 0, x, z, y: h - 1, h: 9 * s, r: TRUNK_R[t] * s, anchor: true, tree });
        }
      // boulders
      const rs = 7;
      const RG = Math.floor(SIZE / rs);
      for (let gz = 0; gz < RG; gz++)
        for (let gx = 0; gx < RG; gx++) {
          const x = (gx + r()) * rs,
            z = (gz + r()) * rs;
          const a = r(),
            b = r(),
            c = r();
          if (x < 4 || z < 4 || x > SIZE - 4 || z > SIZE - 4) continue;
          const mi = T.matAt(x, z);
          const p = mi === M.ROCK ? 0.5 : 0.035;
          if (a > p) continue;
          const rd = this.roadDist(x, z);
          if (rd < (mi === M.ROCK ? 2.4 : 4.5)) continue;
          const h = T.height(x, z);
          if (h < WATER - 0.6 || h < this.waterAt(x, z) || nearLoc(x, z, 2) || this.inField(x, z, 2)) continue;
          if (this.abandoned.some((q) => Math.hypot(x - q.x, z - q.z) < 8)) continue;
          const s = mi === M.ROCK ? 0.45 + b * 1.3 : 0.4 + b * 0.9;
          const rock = { x, y: h - 0.3 * s, z, s, rot: c * 6.283, v: (b * 3) | 0 };
          this.rocks.push(rock);
          if (s > 0.6) this.addCollider({ type: 1, x, y: h - 0.2 * s, z, r: s * 0.95 });
        }
      // bushes (no collision)
      const bs = 6;
      const BG = Math.floor(SIZE / bs);
      for (let gz = 0; gz < BG; gz++)
        for (let gx = 0; gx < BG; gx++) {
          const x = (gx + r()) * bs,
            z = (gz + r()) * bs;
          const a = r(),
            b = r();
          const rd = this.roadDist(x, z);
          if (rd < 3.2 || rd > 18 || a > 0.32) continue;
          const h = T.height(x, z);
          if (h < WATER + 0.3 || h < this.waterAt(x, z) + 0.2 || nearLoc(x, z, 3) || T.matAt(x, z) === M.SNOW) continue;
          this.bushes.push({ x, y: h, z, s: 0.5 + b * 0.8, rot: a * 20 });
        }
    }

    inField(x, z, m) {
      return PLAN.fields.some(([x0, z0, x1, z1]) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m);
    }

    // supply caches hidden off the roads (collectibles)
    genCaches() {
      const T = this.T,
        r = DR.rng(this.seed + 555);
      this.caches = [];
      const n = new THREE.Vector3();
      const G = 6,
        cs = SIZE / G;
      const cells = [];
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) cells.push([i, j]);
      for (const [ci, cj] of cells) {
        for (let tries = 0; tries < 40; tries++) {
          const x = (ci + 0.1 + r() * 0.8) * cs,
            z = (cj + 0.1 + r() * 0.8) * cs;
          const h = T.height(x, z);
          if (h < this.waterAt(x, z) + 0.6) continue;
          const rd = this.roadDist(x, z);
          if (rd < 8 || rd > 48) continue;
          if (this.locations.some((l) => Math.hypot(x - l.x, z - l.z) < l.pad + 20)) continue;
          if (T.normal(x, z, n).y < 0.8) continue;
          if (this.query(x, z, 2.2, []).some((c) => Math.hypot(c.x - x, c.z - z) < (c.r || 2) + 1.6)) continue;
          this.caches.push({ id: this.caches.length, x, y: h, z });
          break;
        }
      }
    }

    // structure parts are boxes / cylinders in location-local coords
    genStructures() {
      const B = (x, y, z, sx, sy, sz, col, coll) => ({ k: 'box', x, y, z, sx, sy, sz, col, coll });
      const C = (x, y, z, r, h, col, coll, axis) => ({ k: 'cyl', x, y, z, r, h, col, coll, axis: axis || 'y' });
      const wood = 0x7a5c3e,
        darkWood = 0x5a4330,
        metal = 0x5e6360,
        roof = 0x3d4446,
        concrete = 0x8d8a82,
        rust = 0x8a4b2c,
        log = 0x6b4a31;
      const S = {};
      S.garage = [
        B(0, 0, 14, 12.4, 0.06, 9, concrete),
        B(0, 0, 18.5, 12.4, 4.6, 0.35, 0x8b6b4a, true),
        B(-6.1, 0, 14, 0.35, 4.6, 9.2, 0x8b6b4a, true),
        B(6.1, 0, 14, 0.35, 4.6, 9.2, 0x8b6b4a, true),
        B(0, 4.6, 14, 13.4, 0.3, 10.2, roof),
        B(0, 4.0, 9.5, 12.6, 0.6, 0.35, darkWood),
        B(-4, 0, 17.6, 3, 1.0, 1.0, metal),
        C(-7.4, 0, 10.4, 0.32, 0.95, 0x2d5a3a, true),
        C(-7.5, 0, 11.3, 0.32, 0.95, rust, true),
        C(-8.2, 0, 10.8, 0.32, 0.95, 0x2d5a3a, true),
        C(7.4, 0, 9.8, 0.32, 0.95, rust, true),
        B(8.5, 0, 13, 2.2, 1.2, 3.4, 0x6f7a6a, true),
      ];
      S.fuel = [
        C(9, 1.3, -1, 1.3, 6.5, 0xa8a49a, true, 'z'),
        B(9, 0, -3.2, 2.4, 1.3, 0.3, metal),
        B(9, 0, 1.2, 2.4, 1.3, 0.3, metal),
        B(5.2, 0, 2.5, 0.8, 1.9, 0.6, 0xb84a2a, true),
        B(5.2, 1.9, 2.5, 0.9, 0.2, 0.7, 0x333333),
        B(10.5, 0, 8, 3.2, 2.6, 3, 0x6d7d6c, true),
        B(10.5, 2.6, 8, 3.6, 0.2, 3.4, roof),
        C(-7, 0, -6, 0.32, 0.95, rust, true),
        C(-7.7, 0, -5.4, 0.32, 0.95, 0x2d5a3a, true),
      ];
      S.logyard = [];
      for (let row = 0; row < 3; row++)
        for (let c = 0; c < 6 - row; c++) {
          S.logyard.push(C(-9 + c * 0.62 + row * 0.31, 0.3 + row * 0.54, -9, 0.3, 6, log, false, 'z'));
          S.logyard.push(C(6 + c * 0.62 + row * 0.31, 0.3 + row * 0.54, -11, 0.3, 6, log, false, 'z'));
        }
      S.logyard.push(B(-7.45, 0, -9, 3.8, 1.6, 6, log, true), B(7.55, 0, -11, 3.8, 1.6, 6, log, true));
      S.logyard.push(
        C(0, 0, -14, 0.35, 7, metal, true),
        B(0, 6.6, -11, 0.4, 0.4, 7, 0xc9a13a),
        B(0, 6.0, -14.5, 1.2, 1.2, 1.2, 0x555b58),
        B(14, 0, -1, 3.2, 2.6, 3.2, 0x7d6a52, true),
        B(14, 2.6, -1, 3.8, 0.25, 3.8, roof)
      );
      S.sawmill = [
        B(-7, 0, -10, 14, 5.5, 9, 0x8e7457, true),
        B(-7, 5.5, -12.4, 15, 0.3, 5.2, roof),
        B(-7, 5.5, -7.6, 15, 0.3, 5.2, roof),
        B(8, 0, -9, 7, 0.4, 6, darkWood),
        C(8, 0.4, -9, 0.08, 4.6, 0x444444, false),
        C(4.8, 0, -11.6, 0.18, 3.6, wood, true),
        C(11.2, 0, -11.6, 0.18, 3.6, wood, true),
        C(4.8, 0, -6.4, 0.18, 3.6, wood, true),
        C(11.2, 0, -6.4, 0.18, 3.6, wood, true),
        B(8, 3.6, -9, 7.6, 0.25, 6.4, roof),
        B(-14, 0, 4, 3, 1.4, 6, log, true),
      ];
      S.tower = [];
      const L = 1.5,
        ht = 9;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.tower.push(C(5 + sx * L, 0, sz * L, 0.16, ht + 2.6, wood, true));
      S.tower.push(
        B(5, ht, 0, 3.8, 0.25, 3.8, darkWood),
        B(5, ht + 0.25, -1.85, 3.8, 1.0, 0.1, wood),
        B(5, ht + 0.25, 1.85, 3.8, 1.0, 0.1, wood),
        B(3.15, ht + 0.25, 0, 0.1, 1.0, 3.8, wood),
        B(5, ht + 2.6, 0, 4.4, 0.25, 4.4, roof),
        B(6.9, 0, 0, 0.1, ht, 0.8, darkWood)
      );
      const stone = 0x9a968c,
        red = 0x8e3b2a,
        white = 0xd8d4c8;
      S.quarry = [
        B(10, 0, 9, 6, 5.5, 5, 0x6b6f6a, true),
        B(10, 5.5, 9, 6.6, 0.3, 5.6, rust),
        B(10, 2.6, 14.8, 1.4, 0.35, 7.6, 0x3a3d3b),
        C(10, 0, 18, 0.15, 2.9, metal, true),
        B(-9, 0, 11, 4.2, 2.7, 3.2, 0xb8a46a, true),
        B(-9, 2.7, 11, 4.8, 0.25, 3.8, roof),
        B(1, 0, 15, 2.6, 1.3, 1.6, stone, true),
        B(3.2, 0, 14.5, 1.6, 1.0, 1.5, stone, true),
        B(1.8, 1.3, 15, 1.4, 0.9, 1.3, stone),
        B(-14, 0, 4, 0.8, 1.9, 0.6, 0xb84a2a, true),
        C(-17, 1.1, 4.5, 1.1, 4.2, 0xa8a49a, true, 'x'),
        C(16, 0, 15, 0.32, 0.95, rust, true),
      ];
      S.relay = [];
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.relay.push(C(-4 + sx * 0.9, 0, -5 + sz * 0.9, 0.09, 19, metal, true));
      for (let y = 2; y < 19; y += 2.4) S.relay.push(B(-4, y, -5, 1.9, 0.08, 1.9, white));
      S.relay.push(
        C(-4, 19, -5, 0.05, 4, metal, false),
        B(-4, 15, -4, 0.2, 0.9, 0.5, white),
        B(5, 0, -6, 4.4, 2.8, 3.6, 0x9aa39a, true),
        B(5, 2.8, -6, 5, 0.25, 4.2, roof),
        C(8.2, 0, -3.4, 0.6, 1.6, 0x8c8a7c, true)
      );
      S.farm = [
        B(-13, 0, 13, 10, 5.2, 8, red, true),
        B(-13, 5.2, 11, 10.6, 0.3, 4.6, roof, false),
        B(-13, 5.2, 15, 10.6, 0.3, 4.6, roof, false),
        B(-13, 0, 8.95, 3.4, 3.6, 0.1, 0x3c2a1e),
        B(4, 0, 17, 6.5, 3.2, 5, white, true),
        B(4, 3.2, 17, 7.1, 0.3, 5.6, 0x5c3a2c),
        B(4.4, 0, 14.45, 1.0, 2.1, 0.1, 0x4a3426),
        C(-23, 0, -3, 2.1, 9, 0xb7b4aa, true),
        C(-23, 9, -3, 2.3, 0.5, roof, false),
        B(16, 0, 15, 5, 3.1, 4.4, wood, true),
        B(16, 3.1, 15, 5.6, 0.25, 5, roof),
      ];
      for (let i = 0; i < 6; i++) S.farm.push(C(-19 + (i % 3) * 1.5, 0.65 + Math.floor(i / 3) * 1.25, 5 + (i % 2) * 0.2, 0.65, 1.2, 0xc7a659, i < 3, 'x'));
      S.lumber = [
        B(-6, 0, 14, 6, 3, 4.5, 0x6d5137, true),
        B(-6, 3, 14, 6.6, 0.3, 5.1, roof),
        C(4, 0, 13, 0.3, 7.5, 0xc9a13a, true),
        B(4, 7.2, 10, 0.35, 0.35, 7, 0xc9a13a),
        B(4, 6.4, 6.8, 0.9, 0.9, 0.9, 0x555b58),
        C(17, 1.2, 14, 1.2, 5, 0xa8a49a, true, 'z'),
        B(15, 0, 10.5, 0.8, 1.9, 0.6, 0xb84a2a, true),
      ];
      for (let row = 0; row < 3; row++)
        for (let c = 0; c < 7 - row; c++) {
          S.lumber.push(C(10 + c * 0.66 + row * 0.33, 0.33 + row * 0.58, 1, 0.33, 7.5, log, false, 'z'));
          S.lumber.push(C(-16 + c * 0.66 + row * 0.33, 0.33 + row * 0.58, -10, 0.33, 7.5, log, false, 'z'));
        }
      S.lumber.push(B(12, 0, 1, 4.6, 1.8, 7.5, log, true), B(-14, 0, -10, 4.6, 1.8, 7.5, log, true));
      this.structs = [];
      for (const l of this.locations) {
        const parts = l.tower ? S.tower : S[l.id];
        if (!parts) continue;
        this.structs.push({ loc: l, parts });
        for (const p of parts) {
          if (!p.coll) continue;
          const wx = l.x + p.x,
            wz = l.z + p.z;
          const gy = this.T.height(wx, wz);
          if (p.k === 'box') this.addCollider({ type: 2, x: wx, z: wz, y0: l.y + p.y - 0.5, y1: l.y + p.y + p.sy, hx: p.sx / 2, hz: p.sz / 2, c: 1, s: 0 });
          else if (p.axis === 'y') this.addCollider({ type: 0, x: wx, z: wz, y: Math.min(gy, l.y) - 0.5, h: p.h + 1, r: p.r + 0.02, anchor: p.r > 0.15 });
          else this.addCollider({ type: 2, x: wx, z: wz, y0: l.y + p.y - p.r, y1: l.y + p.y + p.r, hx: p.axis === 'x' ? p.h / 2 : p.r, hz: p.axis === 'x' ? p.r : p.h / 2, c: 1, s: 0 });
        }
      }
      // invisible map border
      const W = SIZE;
      for (const [x, z, hx, hz] of [[W / 2, -2, W / 2, 4], [W / 2, W + 2, W / 2, 4], [-2, W / 2, 4, W / 2], [W + 2, W / 2, 4, W / 2]])
        this.addCollider({ type: 2, x, z, y0: -100, y1: 300, hx, hz, c: 1, s: 0 });
    }
  }
  World.TREE = TREE;
  DR.World = World;
  DR.WORLD_SIZE = SIZE;
})();
