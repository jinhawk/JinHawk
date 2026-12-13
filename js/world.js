/* Deep Rut — world plan & procedural generation (terrain, river, roads, mud, forest, structures) */
(function () {
  'use strict';
  const DR = window.DR;
  const M = DR.MAT;
  const SIZE = 512,
    CELL = 0.5,
    WATER = 20;

  const PLAN = {
    river: [[255, -20], [248, 40], [262, 95], [250, 150], [232, 210], [248, 268], [280, 322], [290, 378], [298, 440], [288, 532]],
    locations: [
      { id: 'garage', name: 'Garage', x: 78, z: 440, pad: 18, r: 11, icon: 'G' },
      { id: 'fuel', name: 'Fuel depot', x: 395, z: 285, pad: 15, r: 9, icon: 'F' },
      { id: 'logyard', name: 'Log yard', x: 425, z: 85, pad: 18, r: 10, icon: 'L' },
      { id: 'sawmill', name: 'Sawmill', x: 105, z: 115, pad: 18, r: 10, icon: 'S' },
      { id: 'towerS', name: 'South watchtower', x: 232, z: 472, pad: 9, r: 7, icon: 'T', tower: true, bump: 15, sigma: 30, reveal: 175 },
      { id: 'towerW', name: 'West watchtower', x: 175, z: 262, pad: 9, r: 7, icon: 'T', tower: true, bump: 12, sigma: 28, reveal: 175 },
    ],
    roads: [
      { id: 'R1', type: 1, pts: [[78, 440], [120, 420], [170, 395], [230, 385], [288, 375], [340, 352], [372, 318], [395, 285]] },
      { id: 'R2', type: 1, pts: [[395, 285], [420, 240], [440, 190], [440, 140], [425, 85]] },
      { id: 'R3', type: 1, pts: [[425, 85], [385, 100], [335, 122], [290, 140], [250, 148], [205, 140], [160, 128], [105, 115]] },
      { id: 'R4', type: 1, pts: [[105, 115], [85, 165], [62, 225], [68, 295], [58, 360], [66, 410], [78, 440]] },
      { id: 'R5', type: 2, pts: [[170, 395], [190, 425], [208, 452], [232, 472]] },
      { id: 'R6', type: 2, pts: [[62, 225], [100, 238], [140, 252], [175, 262]] },
    ],
    bogs: [[140, 330, 13], [330, 230, 12], [200, 200, 10], [362, 420, 12], [120, 205, 9], [300, 60, 11]],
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
        ['Planting the taiga', () => this.genForest()],
        ['Building camps', () => this.genStructures()],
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
      for (let j = 0; j < G; j++)
        for (let i = 0; i < G; i++) {
          const x = i * 2,
            z = j * 2,
            k = j * G + i;
          const a = n.fbm(x / 170, z / 170, 3),
            b = n2.fbm(x / 55 + 31, z / 55 - 17, 2);
          hillsC[k] = (a * 0.5 + 0.5) * 24 + (b * 0.5 + 0.5) * 5;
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
          let h = WATER + 2.4 + this.coarse(hillsC, G, 2, x, z) * amp;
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
        const target = l.tower ? T.height(l.x, l.z) : sum / cnt;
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
          let m;
          if (dR < w * 0.8) m = M.MUD;
          else if (dR < w + 2.5) m = M.GRAVEL;
          else if (dR < w + 9 && n(x / 7, z / 7) > -0.25) m = M.MUD;
          else if (slope > 0.95 || rk > 0.73) m = M.ROCK;
          else m = this.coarse(this.forestC, this.CG, 2, x, z) > 0.55 ? M.MOSS : M.GRASS;
          T.mat[k] = m;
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
        const main = road.type === 1;
        const hw = main ? 2.3 : 1.5,
          R = main ? 6.5 : 4.0,
          win = main ? 40 : 8,
          grade = (main ? 0.15 : 0.32) * 0.5,
          cut = main ? 4.5 : 1.5;
        const raw = pts.map((p) => T.height(p.x, p.z));
        const pre = new Float64Array(raw.length + 1);
        for (let i = 0; i < raw.length; i++) pre[i + 1] = pre[i] + raw[i];
        const hs = new Float64Array(pts.length);
        for (let i = 0; i < pts.length; i++) {
          const a = Math.max(0, i - win),
            b = Math.min(raw.length, i + win + 1);
          hs[i] = (pre[b] - pre[a]) / (b - a);
        }
        // limit the grade (per 0.5 m sample) with a forward and a backward pass
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 1; i < hs.length; i++) hs[i] = DR.clamp(hs[i], hs[i - 1] - grade, hs[i - 1] + grade);
          for (let i = hs.length - 2; i >= 0; i--) hs[i] = DR.clamp(hs[i], hs[i + 1] - grade, hs[i + 1] + grade);
        }
        for (let i = 0; i < pts.length; i++) {
          let t = DR.clamp(hs[i], raw[i] - cut, raw[i] + cut * 0.6);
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
      for (let k = 0; k < nT; k++) {
        const w = roadW[k];
        if (w <= 0) continue;
        const lat = Math.abs(roadLat[k]);
        const main = roadT[k] === 1;
        const groove = main ? 0.085 * Math.exp(-(((lat - 0.85) / 0.24) ** 2)) : 0.03 * Math.exp(-(((lat - 0.8) / 0.3) ** 2));
        H[k] = DR.lerp(H[k], roadH[k] - 0.05 - groove, w);
        if (w > 0.5) {
          const i = k % S,
            j = (k / S) | 0;
          if (H[k] < WATER - 0.05) T.mat[k] = M.GRAVEL;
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
          if (h < WATER + 0.45) continue;
          if (nearLoc(x, z, 6)) continue;
          const mi = T.matAt(x, z);
          if (mi === M.DEEP) continue;
          const dens = this.coarse(this.forestC, this.CG, 2, x, z);
          let p = 0.2 + 0.62 * dens;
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
          if (h < WATER - 0.6 || nearLoc(x, z, 2)) continue;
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
          if (h < WATER + 0.3 || nearLoc(x, z, 3)) continue;
          this.bushes.push({ x, y: h, z, s: 0.5 + b * 0.8, rot: a * 20 });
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
          else this.addCollider({ type: 2, x: wx, z: wz, y0: l.y + p.y - p.r, y1: l.y + p.y + p.r, hx: p.r, hz: p.h / 2, c: 1, s: 0 });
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
