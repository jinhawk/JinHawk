/* Deep Rut — world plan & procedural generation (terrain, river, mountains, roads, mud, ponds, forest, camps) */
(function () {
  'use strict';
  const DR = window.DR;
  const M = DR.MAT;
  const SIZE = 768,
    CELL = 0.5,
    WATER = 20;
  DR.WORLD_SEED = 2491;

  // Switchback road from North camp up to the radio mast, laid out in (u: uphill, w: across) metres
  const CAMP = [620, 260],
    UP = [-0.61, -0.79],
    ACROSS = [0.79, -0.61];
  const uw = (u, w) => [CAMP[0] + u * 0.94 * UP[0] + w * ACROSS[0], CAMP[1] + u * 0.94 * UP[1] + w * ACROSS[1]];
  const SWITCHBACK = [
    [10, 8], [24, 30], [31, 47], [44, 55], [56, 46],
    [70, -34], [79, -50], [92, -55], [104, -44],
    [116, 32], [124, 48], [137, 52], [148, 40],
    [160, -30], [168, -46], [181, -50], [192, -40],
    [202, -12], [206, 2],
  ].map(([u, w]) => uw(u, w));
  const MAST = uw(210, 0);

  // The Kova valley: a river comes down from the northern range and swings east, splitting the
  // map. Logging is up north; the depot, mill, village and stone pit are on the south side, so
  // every haul has to ford the river somewhere.
  const PLAN = {
    river: [[118, -20], [126, 40], [112, 105], [124, 170], [150, 228], [196, 276], [250, 318], [318, 342], [386, 366], [446, 404], [508, 438], [566, 452], [626, 458], [690, 474], [742, 470], [790, 478]],
    // lakes carved below the water line: x, z, radius x, radius z, depth
    lakes: [[560, 668, 55, 30, 3.2]],
    // produces: cargo kind loaded here. service: repair/refuel available.
    locations: [
      { id: 'garage', name: 'Pine Creek depot', x: 360, z: 650, pad: 20, r: 11, icon: 'D', produces: 'crates', service: 'full', parkYaw: 2.0 },
      { id: 'kba', name: 'Khan Bahadar Autos', x: 410, z: 655, pad: 15, r: 9, icon: 'K', service: 'full', shop: true },
      { id: 'fuel', name: 'Ford fuel stop', x: 520, z: 560, pad: 16, r: 9, icon: 'F', produces: 'barrels', service: 'full' },
      { id: 'logyard', name: 'Upper cut', x: 330, z: 200, pad: 18, r: 10, icon: 'L', produces: 'logs' },
      { id: 'sawmill', name: 'River mill', x: 680, z: 600, pad: 20, r: 11, icon: 'M', produces: 'planks' },
      { id: 'quarry', name: 'Stone pit', x: 90, z: 330, pad: 20, r: 11, icon: 'Q', produces: 'stone', service: 'fuel' },
      { id: 'farm', name: 'Old village', x: 150, z: 560, pad: 22, r: 11, icon: 'V', produces: 'crates' },
      { id: 'lumber', name: 'North camp', x: CAMP[0], z: CAMP[1], pad: 20, r: 11, icon: 'C', produces: 'logs', service: 'fuel' },
      { id: 'relay', name: 'Radio mast', x: MAST[0], z: MAST[1], pad: 13, r: 8, icon: 'R', scout: true, reveal: 320, centerPad: true },
      { id: 'towerS', name: 'Hill lookout', x: 260, z: 520, pad: 9, r: 7, icon: 'T', tower: true, scout: true, bump: 14, sigma: 28, reveal: 200 },
      { id: 'towerW', name: 'West lookout', x: 58, z: 150, pad: 9, r: 7, icon: 'T', tower: true, scout: true, bump: 12, sigma: 26, reveal: 210 },
      { id: 'towerM', name: 'Ridge lookout', x: 470, z: 315, pad: 9, r: 7, icon: 'T', tower: true, scout: true, bump: 13, sigma: 28, reveal: 210 },
      { id: 'outpost', name: 'Red Rock outpost', x: 645, z: 690, pad: 14, r: 9, icon: 'O', produces: 'stone', service: 'fuel' },
      { id: 'towerD', name: 'Mesa lookout', x: 727, z: 700, pad: 8, r: 7, icon: 'T', tower: true, scout: true, bump: 0, sigma: 10, reveal: 190 },
    ],
    // type 1 logging road, 2 rough trail, 3 mountain road; ford: depth of the river crossing
    roads: [
      { id: 'R1', type: 1, pts: [[360, 650], [400, 632], [442, 612], [482, 584], [520, 560]] },
      { id: 'R2', type: 1, pts: [[520, 560], [568, 556], [620, 568], [680, 600]] },
      { id: 'R3', type: 1, pts: [[360, 650], [312, 662], [262, 642], [212, 602], [150, 560]] },
      { id: 'R4', type: 1, pts: [[150, 560], [124, 502], [104, 444], [96, 386], [90, 330]] },
      { id: 'R5', type: 1, ford: 0.65, pts: [[90, 330], [140, 312], [182, 286], [216, 262], [260, 236], [300, 216], [330, 200]] },
      { id: 'R6', type: 1, ford: 0.8, pts: [[520, 560], [516, 512], [522, 474], [532, 440], [560, 400], [588, 338], [620, 260]] },
      { id: 'R7', type: 1, pts: [[330, 200], [398, 230], [458, 262], [520, 284], [580, 280], [620, 260]] },
      { id: 'R8', type: 3, pts: [CAMP].concat(SWITCHBACK, [MAST]) },
      { id: 'R9', type: 2, pts: [[312, 662], [284, 604], [266, 560], [260, 520]] },
      { id: 'R10', type: 2, pts: [[398, 230], [412, 268], [440, 300], [470, 315]] },
      { id: 'R11', type: 2, pts: [[90, 330], [72, 270], [56, 210], [58, 150]] },
      { id: 'R12', type: 2, pts: [[680, 600], [668, 660], [654, 680], [645, 690]] },
      { id: 'R13', type: 2, ford: 1.0, pts: [[680, 600], [692, 540], [688, 482], [672, 412], [652, 334], [620, 260]] },
      // Eagle ledge: a single-track shelf cut into the face above Upper cut, two tight hairpins
      // with a long drop on the open side, then a rocky ridge traverse to the radio mast
      { id: 'R14', type: 4, name: 'Eagle ledge', pts: [[330, 200], [352, 194], [384, 185], [403, 176], [398, 162], [350, 157], [302, 149], [279, 142], [283, 128], [330, 126], [376, 122], [402, 117], [426, 112], [446, 111], [468, 107], MAST] },
      // Shore ford: from the outpost along the lake's sandstone shelf, then through the black fen
      { id: 'R18', type: 2, lakeFord: 0.42, pts: [[645, 690], [628, 685], [612, 687], [597, 691], [582, 698], [566, 708], [538, 718], [500, 720], [436, 696], [360, 650]] },
      // Narrows track: through the slot between two sandstone fins and up a shelf onto the mesa
      { id: 'R17', type: 4, name: 'Narrows track', pts: [[645, 690], [662, 700], [680, 714], [697, 727], [715, 731], [738, 723], [747, 708], [741, 694], [727, 700]] },
      // the yard of Khan Bahadar Autos, with a way in from both valley roads
      { id: 'R15', type: 1, pts: [[410, 655], [407, 641], [406, 629]] },
      { id: 'R16', type: 1, pts: [[410, 655], [412, 670], [414, 684]] },
    ],
    // trail stretches strewn with rock steps (whole road)
    rocky: ['R10', 'R11'],
    // swamps: x, z, radius along, radius across, heading. Shallow black water over deep mud,
    // mossy hummocks, reeds and dead trees
    swamps: [
      [468, 706, 36, 19, 1.21],
      [212, 428, 30, 22, 0.4],
      [604, 392, 25, 15, 2.6],
    ],
    // a rock gate pinching a trail to one truck's width: road, distance along it, gap
    gates: [['R11', 92, 3.4], ['R10', 58, 3.6]],
    // Red Rock country: the south-east turns to sandstone benches, mesas and buttes around the
    // lake's eastern shore. Ellipse: centre, radii.
    desert: { x: 690, z: 728, rx: 152, rz: 98 },
    // mesas and buttes: x, z, radius along, radius across, height, heading
    mesas: [
      [726, 700, 20, 13, 14, 0.5],
      [752, 745, 24, 17, 15, -0.3],
      [664, 745, 13, 9, 11, 0.25],
      [671, 721, 15, 6, 12, 0.95],
      [689, 707, 14, 6, 11, 0.95],
      [622, 709, 4.6, 3.8, 13, 0.3],
      [594, 703, 6, 4.5, 6, 0.8],
      [710, 760, 6.5, 5, 14, 0.1],
    ],
    // deep bogs: some sit right across the roads
    bogs: [
      [519, 500, 11], [240, 248, 10], [488, 274, 11], [236, 622, 9], [668, 440, 10],
      [420, 470, 15], [300, 300, 12], [150, 460, 10], [60, 520, 11],
    ],
    // natural ponds: x, z, radius, depth
    ponds: [[330, 570, 9, 1.0], [230, 470, 8, 0.9], [705, 382, 11, 1.4], [400, 300, 10, 1.2], [160, 420, 9, 1.0], [250, 140, 12, 1.5]],
    // ploughed fields by the village: x0, z0, x1, z1
    fields: [[60, 578, 112, 628], [176, 514, 226, 552], [78, 640, 124, 690]],
    mountains: [
      { x: 470, z: 55, a: 85, s: 70 },
      { x: 300, z: 60, a: 55, s: 65 },
      { x: 690, z: 110, a: 75, s: 85 },
      { x: 175, z: 70, a: 40, s: 55 },
      { x: 18, z: 372, a: 26, s: 60 },
      { x: 750, z: 730, a: 42, s: 60 },
      { x: 40, z: 720, a: 30, s: 60 },
    ],
    abandoned: [
      { id: 'beaver', x: 480, z: 690, yaw: 2.2 },
      { id: 'otter', at: 'relay', dx: -8, dz: 7, yaw: -0.8 },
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
        ['Carving red rock country', () => this.genDesert()],
        ['Clearing yards', () => this.genPads()],
        ['Laying soil and rock', () => this.genMaterials()],
        ['Weathering rock domes', () => this.genDomes()],
        ['Cutting logging roads', () => this.genRoads()],
        ['Soaking the mud', () => this.genMud()],
        ['Filling the ponds', () => this.genPonds()],
        ['Flooding the swamps', () => this.genSwamps()],
        ['Planting the taiga', () => this.genForest()],
        ['Building camps', () => this.genStructures()],
        ['Putting up fences', () => this.genProps()],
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
    // signed distance (m) to the nearest lake shore: negative inside
    lakeDist(x, z) {
      let best = { d: 1e9, depth: 0 };
      for (const [cx, cz, rx, rz, depth] of PLAN.lakes) {
        const e = Math.hypot((x - cx) / rx, (z - cz) / rz) * (1 + 0.07 * this.noise2(x / 23 + cx, z / 23));
        const d = (e - 1) * Math.min(rx, rz);
        if (d < best.d) best = { d, depth };
      }
      return best;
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
      const r7 = PLAN.roads.find((r) => r.type === 3).pts;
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
        // the red rock country is a lower plateau: its mesas stand up from it instead
        mh *= 1 - 0.78 * this.desertAt(x, z);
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
      raw(CAMP[0], CAMP[1], tmp);
      const tq = tmp[0] + tmp[1];
      raw(MAST[0], MAST[1], tmp);
      const tr = DR.clamp(tmp[0] + tmp[1], tq + 40, tq + 70);
      const uR = (MAST[0] - CAMP[0]) * UP[0] + (MAST[1] - CAMP[1]) * UP[1];
      const sw = [CAMP].concat(SWITCHBACK, [MAST]);
      let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
      for (const [px, pz] of sw) {
        bx0 = Math.min(bx0, px - 70);
        bx1 = Math.max(bx1, px + 70);
        bz0 = Math.min(bz0, pz - 70);
        bz1 = Math.max(bz1, pz + 70);
      }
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
          if (x > bx0 && x < bx1 && z > bz0 && z < bz1) {
            const wc = 1 - DR.smooth(20, 62, swD(x, z));
            if (wc > 0) {
              const u = DR.clamp(((x - CAMP[0]) * UP[0] + (z - CAMP[1]) * UP[1]) / uR, 0, 1);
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
          const amp = DR.smooth(10, 115, dR);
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
          // lakes: a bowl below the water line with a shelving shore
          const ld = this.lakeDist(x, z);
          if (ld.d < 0) h = WATER - 0.35 - ld.depth * Math.pow(DR.clamp(-ld.d / 14, 0, 1), 0.7);
          else if (ld.d < 24) h = DR.lerp(WATER - 0.3, h, DR.smooth(0, 24, ld.d));
          H[k] = h;
          T.tint[k] = this.coarse(tintC, G, 2, x, z) * 255;
        }
      }
    }

    // 0..1: how far into the red rock desert a point is (noisy edge)
    desertAt(x, z) {
      const D = PLAN.desert;
      const e = Math.hypot((x - D.x) / D.rx, (z - D.z) / D.rz) + this.noise2(x / 37 + 11, z / 37 - 5) * 0.12;
      return 1 - DR.smooth(0.82, 1.02, e);
    }
    // a mesa or butte at (x, z): 0 off it, 1 on its flat top, steps on the cliffs, a talus apron
    mesaF(m, x, z) {
      const [mx, mz, ra, rb, , hd] = m;
      const dx = x - mx,
        dz = z - mz;
      const sa = Math.sin(hd),
        ca = Math.cos(hd);
      const u = (dx * sa + dz * ca) / ra,
        v = (dx * ca - dz * sa) / rb;
      const e = Math.hypot(u, v) * (1 + this.noise(x / 5.3 + mx, z / 5.3) * 0.09);
      if (e >= 1.32) return 0;
      if (e < 0.8) return 1;
      if (e < 1) {
        // three ledges down the cliff
        const t = (1 - e) / 0.2;
        const k = t * 3,
          f = k - Math.floor(k);
        return 0.16 + 0.84 * ((Math.floor(k) + DR.smooth(0.55, 0.95, f)) / 3);
      }
      const t = 1 - (e - 1) / 0.32;
      return 0.16 * t * t;
    }

    // Red rock country: the hillside is stepped into sandstone benches with short cliffs, mesas
    // and buttes stand on it, low dunes ripple the sand, and the lake's desert shore shelves out
    // shallow over flat slabs.
    genDesert() {
      const T = this.T,
        S = T.S,
        H = T.H,
        n = this.noise,
        n2 = this.noise2;
      const D = PLAN.desert;
      const i0 = Math.max(0, Math.floor((D.x - D.rx * 1.1) / CELL)),
        i1 = Math.min(T.N, Math.ceil((D.x + D.rx * 1.1) / CELL));
      const j0 = Math.max(0, Math.floor((D.z - D.rz * 1.1) / CELL)),
        j1 = Math.min(T.N, Math.ceil((D.z + D.rz * 1.1) / CELL));
      const dm = (this.desertM = new Float32Array(S * S));
      const step = 4.2;
      // mesa tops sit at a height taken from the ground under their centre
      const tops = PLAN.mesas.map((m) => T.height(m[0], m[1]) + m[4]);
      for (let j = j0; j <= j1; j++) {
        const z = j * CELL;
        for (let i = i0; i <= i1; i++) {
          const x = i * CELL,
            k = j * S + i;
          const d = this.desertAt(x, z);
          if (d <= 0) continue;
          dm[k] = d;
          let h = H[k];
          if (h > WATER + 1.5) {
            // benches: most of each 4.2 m rise is flat, the rest a ledge
            const q = (h - WATER - 1.5) / step + n2(x / 31, z / 31) * 0.22;
            const f = q - Math.floor(q);
            const ht = WATER + 1.5 + (Math.floor(q) + DR.smooth(0.58, 0.94, f)) * step;
            // about a third of the country stays as open sandy slopes you can drive up
            const open = DR.smooth(-0.25, 0.2, n(x / 70 + 21, z / 70 - 9));
            h = DR.lerp(h, ht, d * 0.9 * open * DR.smooth(WATER + 1.5, WATER + 5, h));
            // wind-built ripples and low dunes on the benches
            const dune = 1 - Math.abs(n(x / 17 + 40, z / 27 - 13));
            h += d * dune * dune * 0.55 + n2(x / 2.1, z / 3.4) * 0.03 * d;
          }
          for (let q = 0; q < PLAN.mesas.length; q++) {
            const f = this.mesaF(PLAN.mesas[q], x, z);
            if (f > 0) h = Math.max(h, DR.lerp(h, tops[q] + n(x / 9 + q, z / 9) * 0.25 * f, f));
          }
          // the desert shore: a wide shelf of flat slabs, shallow enough to wade
          const ld = this.lakeDist(x, z);
          if (ld.d < 0 && d > 0.2) {
            const shelf = WATER - 0.28 - 0.95 * DR.smooth(0, 26, -ld.d) - Math.max(0, n(x / 3.1, z / 3.1)) * 0.12;
            h = DR.lerp(h, Math.max(h, shelf), DR.smooth(0.2, 0.6, d));
          }
          H[k] = h;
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
          const ld = this.lakeDist(x, z).d;
          const dz = this.desertM ? this.desertM[k] : 0;
          if (dz > 0.35 + n(x / 11 + 3, z / 11) * 0.15) {
            // red rock country
            if (ld < 0) m = n(x / 4, z / 4) > -0.2 ? M.REDROCK : M.SAND;
            else if (slope > 0.62 || (ld < 6 && n(x / 5, z / 5) > -0.3)) m = M.REDROCK;
            else if (slope > 0.32 && n(x / 6 + 9, z / 6) > -0.1) m = M.REDROCK;
            else m = n(x / 13 - 4, z / 13 + 8) > 0.42 ? M.REDROCK : M.SAND;
            T.mat[k] = m;
            continue;
          }
          if (ld < 0) m = M.MUD;
          else if (ld < 3) m = M.GRAVEL;
          else if (ld < 10 && n(x / 6, z / 6) > -0.1) m = M.MUD;
          else if (dR < w * 0.8) m = M.MUD;
          else if (dR < w + 2.5) m = M.GRAVEL;
          else if (dR < w + 9 && n(x / 7, z / 7) > -0.25) m = M.MUD;
          else if (mh > 56 + n(x / 13, z / 13) * 6 && slope < 1.1) m = M.SNOW;
          else if (slope > 0.95 || rk > 0.8 || (mh > 28 && (slope > 0.55 || n(x / 9, z / 9) > 0.35))) m = M.ROCK;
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

    // rounded rock: an elliptical dome stamped onto the ground (heading ang from +z towards +x)
    bump(x, z, ra, rb, ang, ht, pw, mat) {
      if (mat === undefined) mat = this.desertM && this.desertM[Math.round(z / CELL) * this.T.S + Math.round(x / CELL)] > 0.4 ? M.REDROCK : M.ROCK;
      const T = this.T,
        S = T.S,
        H = T.H;
      const R = Math.max(ra, rb);
      const sa = Math.sin(ang),
        ca = Math.cos(ang);
      const i0 = Math.max(0, Math.floor((x - R) / CELL)),
        i1 = Math.min(T.N, Math.ceil((x + R) / CELL));
      const j0 = Math.max(0, Math.floor((z - R) / CELL)),
        j1 = Math.min(T.N, Math.ceil((z + R) / CELL));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const dx = i * CELL - x,
            dz = j * CELL - z;
          const u = (dx * sa + dz * ca) / ra,
            v = (dx * ca - dz * sa) / rb;
          const d2 = u * u + v * v;
          if (d2 >= 1) continue;
          const k = j * S + i;
          H[k] += ht * Math.pow(1 - d2, pw);
          if (d2 < 0.8) T.mat[k] = mat;
        }
    }

    // Rounded outcrops: weathered granite domes on the mountains and steep slopes, a scatter in
    // the hills. Roads cut through them later, leaving rock walls beside the track.
    genDomes() {
      const T = this.T,
        S = T.S,
        H = T.H,
        n = this.noise2;
      const r = DR.rng(this.seed + 77);
      const G = this.CG;
      const nearLoc = (x, z) => this.locations.some((l) => Math.hypot(x - l.x, z - l.z) < l.pad + 10);
      const step = 7;
      let count = 0;
      for (let gz = 1; gz < SIZE / step - 1; gz++)
        for (let gx = 1; gx < SIZE / step - 1; gx++) {
          const x = (gx + r()) * step,
            z = (gz + r()) * step;
          const a = r(),
            b = r(),
            c = r(),
            e = r();
          const mc = this.mountC[Math.round(z / 2) * G + Math.round(x / 2)] || 0;
          const k = Math.round(z / CELL) * S + Math.round(x / CELL);
          const sl = Math.hypot(H[k + 2] - H[k - 2], H[k + 2 * S] - H[k - 2 * S]) / (4 * CELL);
          let p = DR.smooth(5, 28, mc) * 0.5 + DR.smooth(0.45, 0.9, sl) * 0.25 + 0.004;
          p *= 0.5 + Math.max(0, n(x / 55 + 7, z / 55 - 3) + 0.35);
          if (a > p) continue;
          if (nearLoc(x, z) || this.inField(x, z, 6)) continue;
          if (this.riverDist(x, z) < this.riverW(x, z) + 7 || H[k] < WATER + 0.6 || this.lakeDist(x, z).d < 12) continue;
          const rad = 1.8 + b * b * 6.5,
            ht = rad * (0.2 + c * 0.32);
          this.bump(x, z, rad * (1 + e * 0.7), rad, r() * Math.PI, ht, 0.7 + r() * 0.5);
          // a smaller dome leaning on the big one, like the piles in weathered granite
          if (rad > 4 && r() < 0.6) {
            const an = r() * 6.283;
            this.bump(x + Math.cos(an) * rad * 0.8, z + Math.sin(an) * rad * 0.8, rad * 0.55, rad * 0.45, r() * Math.PI, ht * 0.6, 0.8);
          }
          count++;
        }
      this.domeCount = count;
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
          mtn = road.type === 3,
          ledge = road.type === 4;
        // narrower and steeper than a forestry road should be, and they follow the land more
        const hw = main ? 2.05 : mtn ? 1.95 : ledge ? 1.75 : 1.3,
          R = main ? 6.0 : mtn ? 5.6 : ledge ? 10 : 3.8,
          win = main ? 30 : mtn ? 14 : ledge ? 9 : 8,
          grade = main ? 0.2 : mtn ? 0.24 : ledge ? 0.25 : 0.36,
          cut = main ? 5 : mtn ? 8 : ledge ? 12 : 2.2;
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
        // solve the profile together: stay within the cut and fill allowed against the ground
        // (more room near the yards and junctions the road has to meet), hold the ends, and never
        // exceed the grade. Where the land is steeper the road gets a cutting or an embankment.
        const lo = new Float64Array(pts.length),
          hi = new Float64Array(pts.length);
        for (let i = 0; i < pts.length; i++) {
          let dEnd = 1e9;
          for (const [es] of ends) dEnd = Math.min(dEnd, Math.abs(pts[i].s - es));
          const extra = 14 * (1 - DR.smooth(8, 80, dEnd));
          lo[i] = raw[i] - cut - extra;
          hi[i] = raw[i] + cut * 0.6 + extra;
        }
        const endIdx = ends.map(([es, et]) => [pts.findIndex((p) => p.s === es), et]);
        for (let it = 0; it < 4; it++) {
          for (let i = 0; i < hs.length; i++) hs[i] = DR.clamp(hs[i], lo[i], hi[i]);
          for (const [ei, et] of endIdx) if (ei >= 0) hs[ei] = et;
          for (let pass = 0; pass < 2; pass++) {
            for (let i = 1; i < hs.length; i++) {
              const g = grade * (pts[i].s - pts[i - 1].s);
              hs[i] = DR.clamp(hs[i], hs[i - 1] - g, hs[i - 1] + g);
            }
            for (let i = hs.length - 2; i >= 0; i--) {
              const g = grade * (pts[i + 1].s - pts[i].s);
              hs[i] = DR.clamp(hs[i], hs[i + 1] - g, hs[i + 1] + g);
            }
          }
        }
        for (let i = 0; i < pts.length; i++) {
          let t = hs[i];
          for (const [es, et] of ends) {
            const d = Math.abs(pts[i].s - es);
            if (d < 14) t = DR.lerp(t, Math.max(et, raw[i] - 0.25), 1 - DR.smooth(0, 14, d));
          }
          const dR = this.riverDist(pts[i].x, pts[i].z),
            w = this.riverW(pts[i].x, pts[i].z);
          if (dR < w + 4) t = Math.max(t, WATER - (road.ford || 0.55));
          if (road.lakeFord && this.lakeDist(pts[i].x, pts[i].z).d < 4) t = Math.max(t, WATER - road.lakeFord);
          pts[i].h = t;
        }
        this.roads.push({ id: road.id, type: road.type, name: road.name, path: pts, length: pts[pts.length - 1].s });
        // the ledge opens out on its hairpins so a truck can swing round without climbing the cut
        const hwAt = new Float32Array(pts.length).fill(hw);
        if (ledge) {
          const look = 12;
          for (let i = 0; i < pts.length; i++) {
            const a = pts[Math.max(0, i - look)],
              b = pts[Math.min(pts.length - 1, i + look)];
            let da = Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz);
            while (da > Math.PI) da -= 2 * Math.PI;
            while (da < -Math.PI) da += 2 * Math.PI;
            hwAt[i] = hw + DR.clamp((Math.abs(da) - 0.45) * 1.6, 0, 1.9);
          }
          // spread the widening a little along the road
          for (let pass = 0; pass < 2; pass++) for (let i = 1; i < pts.length - 1; i++) hwAt[i] = Math.max(hwAt[i], (hwAt[i - 1] + hwAt[i + 1]) / 2 - 0.02);
        }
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
              const k = j * S + i;
              // trails give way to the main roads where they meet. The ledge is a shelf: its cut
              // wall and the drop below it are only as wide as the height they have to make up
              let w;
              if (ledge) {
                const hp = hwAt[pi];
                const bw = DR.clamp(Math.abs(H[k] - p.h) * 0.62, 1.3, R - hp);
                w = 1 - DR.smooth(hp, hp + bw, d) - d * 1e-4;
              } else w = (1 - DR.smooth(hw, R, d) - d * 1e-4) * (road.type === 2 ? 0.97 : 1);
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
        // worn wheel ruts, and loose rocky steps on the trails and the mountain road
        const groove = main ? 0.11 * Math.exp(-(((lat - 0.85) / 0.24) ** 2)) : 0.075 * Math.exp(-(((lat - 0.8) / 0.28) ** 2));
        const i0 = k % S,
          j0 = (k / S) | 0;
        let rough = 0;
        if (roadT[k] === 3) rough = Math.max(0, n(i0 * 0.55 + 11, j0 * 0.55 - 7)) * 0.2 + n(i0 * 1.3, j0 * 1.3) * 0.04;
        else if (roadT[k] === 2) rough = Math.max(0, n(i0 * 0.6 - 3, j0 * 0.6 + 5)) * 0.12;
        H[k] = DR.lerp(H[k], roadH[k] - 0.05 - groove + rough, w);
        if (w > 0.5) {
          const i = k % S,
            j = (k / S) | 0;
          if (H[k] < WATER - 0.05) T.mat[k] = M.GRAVEL;
          else if (roadT[k] === 4) T.mat[k] = n(i * 0.17, j * 0.17) > -0.25 ? M.ROCK : M.GRAVEL;
          else if (roadT[k] === 3) T.mat[k] = n(i * 0.13, j * 0.13) > 0.3 ? M.ROCK : M.GRAVEL;
          else if (main) T.mat[k] = M.DIRT;
          else T.mat[k] = n(i * 0.21, j * 0.21) > 0.05 ? M.ROCK : M.GRAVEL;
        }
      }
      // the ledge's cut walls and the drop below it are bare rock
      for (let k = S + 1; k < nT - S - 1; k++) {
        if (roadT[k] !== 4 || roadW[k] > 0.6 || roadW[k] <= 0) continue;
        const sl = Math.hypot(H[k + 1] - H[k - 1], H[k + S] - H[k - S]) / (2 * CELL);
        if (sl > 0.75) T.mat[k] = this.desertM && this.desertM[k] > 0.4 ? M.REDROCK : M.ROCK;
      }
      // rock steps: rounded humps that the wheels climb one at a time, so the axles twist.
      // Along the whole ledge, and on the rocky trails
      const rr = DR.rng(this.seed + 91);
      for (const road of this.roads) {
        const ledge = road.type === 4;
        if (!ledge && !PLAN.rocky.includes(road.id)) continue;
        const L = road.length;
        let next = 22;
        for (const p of road.path) {
          if (p.s < next || p.s > L - 22) continue;
          next = p.s + (ledge ? 4.5 + rr() * 6 : 6 + rr() * 9);
          if (rr() > (ledge ? 0.78 : 0.6)) continue;
          // mostly under one wheel track; a step that reaches the middle is kept low enough
          // for the axles to clear, so it twists the truck instead of beaching it
          const lat = (rr() < 0.5 ? -1 : 1) * (0.4 + rr() * (ledge ? 0.8 : 0.6));
          const rad = 0.75 + rr() * (ledge ? 1.0 : 0.8),
            along = 1 + rr() * 0.6;
          let ht = 0.12 + rr() * (ledge ? 0.28 : 0.18);
          if (Math.abs(lat) < rad * 0.75) ht = Math.min(ht, 0.12 + (Math.abs(lat) / rad) * 0.2);
          const cx = p.x - p.tz * lat,
            cz = p.z + p.tx * lat;
          this.bump(cx, cz, rad * along, rad, Math.atan2(p.tx, p.tz), ht, 1.5);
        }
      }
      // rock gates: two steep walls pinch a trail down to one truck's width
      for (const [rid, at, gap] of PLAN.gates) {
        const road = this.roads.find((q) => q.id === rid);
        const p = road && road.path.find((q) => q.s >= at);
        if (!p) continue;
        const ang = Math.atan2(p.tx, p.tz);
        for (const sd of [-1, 1]) {
          const rb = 2.6,
            off = gap / 2 + rb;
          this.bump(p.x - p.tz * off * sd, p.z + p.tx * off * sd, 10 + sd, rb, ang, 5.5 + sd * 0.8, 0.42);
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
        if (road.type >= 3) continue;
        const trail = road.type === 2;
        let s = 26 + r() * 26;
        while (s < road.length - 30) {
          const len = 14 + r() * 18,
            deep = r() < (trail ? 0.4 : 0.55);
          const mid = road.path.find((q) => q.s >= s + len / 2) || road.path[road.path.length - 1];
          // mud collects on the flats and in the dips, not halfway up a climb
          const qa = road.path.find((q) => q.s >= s - 6) || mid,
            qb = road.path.find((q) => q.s >= s + len + 6) || road.path[road.path.length - 1];
          const slope = Math.abs(qb.h - qa.h) / Math.max(1, qb.s - qa.s);
          const ok = r() < (trail ? 0.55 : 0.8) && slope < (deep ? 0.07 : 0.11) && !nearLoc(mid.x, mid.z) && this.riverDist(mid.x, mid.z) > this.riverW(mid.x, mid.z) + 6 && this.lakeDist(mid.x, mid.z).d > 6 && this.desertAt(mid.x, mid.z) < 0.2;
          if (ok) {
            this.pits.push({ x: mid.x, z: mid.z, deep, len });
            for (const p of road.path) {
              if (p.s < s || p.s > s + len) continue;
              const taper = DR.smooth(0, 4, p.s - s) * DR.smooth(0, 4, s + len - p.s) * 0.7 + 0.3;
              stamp(p.x, p.z, 3.3 + 1.1 * n(p.x / 9, p.z / 9), deep, taper);
            }
          }
          s += len + 38 + r() * 40;
        }
      }
      for (const [x, z, rad] of PLAN.bogs) {
        stamp(x, z, rad, true, 1);
        this.pits.push({ x, z, deep: true, len: rad * 2 });
      }
      for (let k = 0; k < S * S; k++) {
        const w = pitW[k];
        if (w < 0.15) continue;
        // where a bog crosses a steep stretch of road it is slick mud, not a sinkhole
        let deep = pitDeep[k];
        if (deep && T.rlat[k] !== -128) {
          const i = k % S,
            j = (k / S) | 0;
          const gx = (H[Math.min(k + 2, S * S - 1)] - H[Math.max(k - 2, 0)]) / (4 * CELL),
            gz = (H[Math.min(k + 2 * S, S * S - 1)] - H[Math.max(k - 2 * S, 0)]) / (4 * CELL);
          if (Math.hypot(gx, gz) > 0.09 && i > 2 && j > 2) deep = 0;
        }
        H[k] -= w * (deep ? 0.36 : 0.2);
        T.mat[k] = deep && w > 0.55 ? M.DEEP : M.MUD;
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
        // the mountain road drains; puddles sit on the valley roads and trails
        if (road.type >= 3) continue;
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
            this.riverDist(p.x, p.z) > this.riverW(p.x, p.z) + 12 &&
            this.desertAt(p.x, p.z) < 0.2;
          const c = ok && { x: p.x, z: p.z, tx: p.tx, tz: p.tz, a: 4.2 + r() * 3.6, b: road.type === 1 ? 3.4 : 2.9, depth: 0.4 + r() * 0.45, road: true };
          if (c && rimSpan(c) < 1.1 && this.lakeDist(p.x, p.z).d > 12) {
            this.ponds.push(c);
            s += 45 + r() * 50;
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
        this.carvePond(p);
      }
      this.ponds = kept;
      T.H0 = Float32Array.from(H);
    }
    carvePond(p) {
      const T = this.T,
        S = T.S,
        H = T.H;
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
            T.mat[k] = p.swamp ? (p.road ? M.MUD : M.DEEP) : p.depth > 0.66 && e < 0.5 && p.road ? M.DEEP : M.MUD;
            T.wet[k] = 255;
          } else if (e < 1.16) {
            H[k] = Math.max(H[k], p.level + 0.035 + (e - 1) * 0.15);
            if (T.mat[k] !== M.ROCK) T.mat[k] = M.MUD;
            T.wet[k] = Math.max(T.wet[k], 170);
          }
        }
      p.y = p.level;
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
    removeCollider(c) {
      const GC = this.GC,
        GN = this.GN;
      const rot = c.type === 2 && c.s !== 0;
      const ex = c.type === 2 ? (rot ? Math.hypot(c.hx, c.hz) : c.hx) : c.r;
      const ez = c.type === 2 ? (rot ? Math.hypot(c.hx, c.hz) : c.hz) : c.r;
      const a0 = DR.clamp(Math.floor((c.x - ex) / GC), 0, GN - 1),
        a1 = DR.clamp(Math.floor((c.x + ex) / GC), 0, GN - 1);
      const b0 = DR.clamp(Math.floor((c.z - ez) / GC), 0, GN - 1),
        b1 = DR.clamp(Math.floor((c.z + ez) / GC), 0, GN - 1);
      for (let b = b0; b <= b1; b++)
        for (let a = a0; a <= a1; a++) {
          const cell = this.cgrid[b * GN + a];
          const i = cell.indexOf(c);
          if (i >= 0) cell.splice(i, 1);
        }
      const j = this.colliders.indexOf(c);
      if (j >= 0) this.colliders.splice(j, 1);
    }
    // a truck smashed a prop: it leaves the collision grid and is queued for the debris
    breakProp(prop, vel) {
      if (prop.broken) return;
      prop.broken = true;
      prop.brokenAt = performance.now();
      this.removeCollider(prop.col);
      (this.brokenQ || (this.brokenQ = [])).push({ prop, vx: vel.x, vy: vel.y, vz: vel.z });
    }
    restoreProp(prop) {
      if (!prop.broken) return;
      prop.broken = false;
      this.addCollider(prop.col);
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

    // Swamps: a fen of sodden deep mud and mossy hummocks, dotted with small pools of black
    // water (some right across the trail), reeds and dead trees. Each pool keeps its own level,
    // so a fen can lie on sloping ground.
    genSwamps() {
      const T = this.T,
        S = T.S,
        H = T.H,
        n = this.noise,
        n2 = this.noise2;
      const r = DR.rng(this.seed + 313);
      this.swamps = [];
      this.reeds = [];
      this.snags = [];
      const inEll = (sw, rad, ang) => {
        const al = Math.cos(ang) * sw.a * rad,
          lat = Math.sin(ang) * sw.b * rad;
        return [sw.x + al * sw.tx - lat * sw.tz, sw.z + al * sw.tz + lat * sw.tx];
      };
      for (const [x, z, a, b, hd] of PLAN.swamps) {
        const sw = { x, z, tx: Math.sin(hd), tz: Math.cos(hd), a, b, swamp: true };
        this.swamps.push(sw);
        const R = Math.max(a, b) * 1.3 + 2;
        const i0 = Math.max(1, Math.floor((x - R) / CELL)),
          i1 = Math.min(T.N - 1, Math.ceil((x + R) / CELL));
        const j0 = Math.max(1, Math.floor((z - R) / CELL)),
          j1 = Math.min(T.N - 1, Math.ceil((z + R) / CELL));
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const px = i * CELL,
              pz = j * CELL,
              k = j * S + i;
            const e = this.pondE(sw, px, pz);
            if (e >= 1.25) continue;
            const t = DR.smooth(0.85, 1.25, e);
            const onRoad = T.rlat[k] !== -128;
            const hum = n2(px / 3.7 + x, pz / 3.7) + n(px / 9, pz / 9) * 0.5;
            const near = this.roadDist(px, pz) < 3.2;
            if (onRoad || near) {
              // the trail and its shoulders: soft, wet mud, not bottomless
              H[k] -= (onRoad ? 0.1 : 0.16) * (1 - t);
              if (t < 0.7) T.mat[k] = M.MUD;
            } else if (hum > 0.45) {
              H[k] += (hum - 0.45) * 0.7 * (1 - t);
              if (t < 0.8) T.mat[k] = hum > 0.66 ? M.GRASS : M.MOSS;
            } else {
              H[k] -= (0.18 + 0.12 * n(px / 4, pz / 4)) * (1 - t);
              if (t < 0.7) T.mat[k] = M.DEEP;
              else if (t < 0.95 && T.mat[k] !== M.ROCK) T.mat[k] = M.MUD;
            }
            T.wet[k] = Math.max(T.wet[k], (1 - t) * 255);
          }
        // pools of black water
        const want = Math.round((a * b) / 50);
        let made = 0;
        for (let tries = 0; made < want && tries < want * 8; tries++) {
          const [px, pz] = inEll(sw, Math.sqrt(r()) * 0.88, r() * 6.283);
          const pr = 2.2 + r() * 3.4,
            ang = r() * Math.PI;
          // a pool either lies across the trail (shallow, firm-ish) or keeps clear of it
          const rd = this.roadDist(px, pz);
          const onTrail = rd < 1.2;
          if (!onTrail && rd < pr * 1.6 + 1.5) continue;
          const p = { x: px, z: pz, tx: Math.sin(ang), tz: Math.cos(ang), a: pr * (1 + r() * 0.6), b: pr, depth: onTrail ? 0.26 + r() * 0.14 : 0.4 + r() * 0.3, road: onTrail, swamp: true };
          p.R = Math.max(p.a, p.b) * 1.25 + 1.5;
          if (this.ponds.some((o) => Math.hypot(o.x - px, o.z - pz) < (o.R || 4) + p.a * 0.8)) continue;
          let lo = 1e9;
          for (let q = 0; q < 32; q++) {
            const an = (q / 32) * Math.PI * 2;
            const al = Math.cos(an) * p.a * 1.12,
              lat = Math.sin(an) * p.b * 1.12;
            lo = Math.min(lo, T.height(px + al * p.tx - lat * p.tz, pz + al * p.tz + lat * p.tx));
          }
          // a pool on the trail floods it to a fixed depth; others fill to their lowest rim
          p.level = onTrail ? T.height(px, pz) + 0.03 : lo - 0.04;
          this.carvePond(p);
          this.ponds.push(p);
          made++;
          // reeds crowd the edges of the pools
          for (let q = 0; q < 3 + pr; q++) {
            const an = r() * 6.283,
              rr = 0.85 + r() * 0.4;
            const qx = px + Math.cos(an) * p.a * rr * p.tx - Math.sin(an) * p.b * rr * p.tz,
              qz = pz + Math.cos(an) * p.a * rr * p.tz + Math.sin(an) * p.b * rr * p.tx;
            if (this.roadDist(qx, qz) < 2.6) continue;
            this.reeds.push({ x: qx, y: T.height(qx, qz), z: qz, s: 0.7 + r() * 0.7, rot: r() * 6.283 });
          }
        }
        // reeds over the sodden ground, dead trees standing in it
        for (let q = 0; q < Math.round(a * b * 0.12); q++) {
          const [px, pz] = inEll(sw, Math.sqrt(r()) * 1.15, r() * 6.283);
          if (this.roadDist(px, pz) < 2.6) continue;
          this.reeds.push({ x: px, y: T.height(px, pz), z: pz, s: 0.6 + r() * 0.7, rot: r() * 6.283 });
        }
        for (let q = 0; q < Math.round((a * b) / 70); q++) {
          const [px, pz] = inEll(sw, Math.sqrt(r()) * 0.9, r() * 6.283);
          if (this.roadDist(px, pz) < 4) continue;
          const h = T.height(px, pz);
          const snag = { x: px, y: h, z: pz, s: 0.7 + r() * 0.6, lean: (r() - 0.5) * 0.5, rot: r() * 6.283 };
          this.snags.push(snag);
          this.addCollider({ type: 0, x: px, z: pz, y: h - 1, h: 6 * snag.s, r: 0.18 * snag.s, anchor: true, tree: { x: px, y: h, z: pz, t: 0, s: snag.s * 0.6 } });
        }
      }
      T.H0 = Float32Array.from(H);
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
          const tsl = Math.hypot(T.height(x + 1, z) - T.height(x - 1, z), T.height(x, z + 1) - T.height(x, z - 1)) / 2;
          p *= 1 - 0.85 * DR.smooth(0.75, 1.3, tsl);
          const dsr = this.desertAt(x, z);
          if (dsr > 0.05) {
            // a few gnarled junipers on the desert benches
            if (dsr > 0.5 && rv < 0.012 && tsl < 0.4 && mi !== M.REDROCK) {
              const tree = { x, y: h, z, t: TREE.PINE, s: 0.38 + rs * 0.22, rot: rr * 6.283, dry: 1 };
              this.trees.push(tree);
              this.addCollider({ type: 0, x, z, y: h - 1, h: 4, r: 0.15, anchor: true, tree });
              continue;
            }
            p *= 1 - DR.smooth(0.05, 0.4, dsr);
          }
          if (mi === M.ROCK) p *= 0.35;
          if (mi === M.MUD) p *= 0.45;
          if (rv > p) continue;
          // spruce-dark taiga: birches mostly in clearings and along the odd stretch of trail
          const birchP = 0.12 + 0.18 * (1 - DR.smooth(6, 28, rd)) + (dens < 0.4 ? 0.12 : 0);
          let t;
          if (rt < birchP) t = rt < birchP * 0.6 ? TREE.BIRCH_Y : TREE.BIRCH_G;
          else t = n(x / 50, z / 50) > 0.38 ? TREE.PINE : TREE.SPRUCE;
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
          const p = mi === M.ROCK || mi === M.REDROCK ? 0.5 : mi === M.SAND ? 0.06 : 0.035;
          if (a > p) continue;
          const rd = this.roadDist(x, z);
          if (rd < (mi === M.ROCK || mi === M.REDROCK ? 3.4 : 4.5)) continue;
          const h = T.height(x, z);
          if (h < WATER - 0.6 || h < this.waterAt(x, z) || nearLoc(x, z, 2) || this.inField(x, z, 2)) continue;
          if (this.abandoned.some((q) => Math.hypot(x - q.x, z - q.z) < 8)) continue;
          const s = mi === M.ROCK || mi === M.REDROCK ? 0.45 + b * 1.3 : 0.4 + b * 0.9;
          // on a slope a boulder settles into the hillside instead of perching on it
          const bsl = Math.hypot(T.height(x + s, z) - T.height(x - s, z), T.height(x, z + s) - T.height(x, z - s)) / (2 * s);
          if (bsl > 1.25) continue;
          const rock = { x, y: h - (0.3 + Math.min(0.45, bsl * 0.45)) * s, z, s, rot: c * 6.283, v: (b * 3) | 0, red: this.desertAt(x, z) > 0.4 };
          this.rocks.push(rock);
          if (s > 0.6) this.addCollider({ type: 1, x, y: h - 0.2 * s, z, r: s * 0.95 });
        }
      // river stones: cobbles across every ford, and boulders in the shallows beside them
      for (const road of this.roads) {
        let next = 0;
        for (const p of road.path) {
          if (p.s < next) continue;
          const wl = this.waterAt(p.x, p.z),
            h0 = T.height(p.x, p.z);
          if (h0 > wl - 0.06) continue;
          // only the river and lake crossings, not puddles and fen pools
          if (this.riverDist(p.x, p.z) > this.riverW(p.x, p.z) + 3 && this.lakeDist(p.x, p.z).d > 3) continue;
          next = p.s + 1.3 + r() * 1.2;
          const red = this.desertAt(p.x, p.z) > 0.4;
          for (let c = 0; c < 2; c++) {
            const lat = (r() * 2 - 1) * 1.9;
            const cr = 0.28 + r() * 0.32;
            this.bump(p.x - p.tz * lat, p.z + p.tx * lat, cr * (1 + r() * 0.5), cr, r() * 3.14, 0.07 + r() * 0.12, 1.3, red ? M.REDROCK : M.GRAVEL);
          }
          if (r() < 0.55) {
            const sd = r() < 0.5 ? -1 : 1;
            const s = 0.3 + r() * r() * 0.9;
            const hw = road.type === 1 ? 2.05 : road.type === 2 ? 1.3 : 1.9;
            const lat = sd * (hw + s + 0.6 + r() * 4);
            const x = p.x - p.tz * lat,
              z = p.z + p.tx * lat;
            const h = T.height(x, z);
            this.rocks.push({ x, y: h - 0.25 * s, z, s, rot: r() * 6.283, v: (r() * 3) | 0, red, wet: true });
            if (s > 0.6) this.addCollider({ type: 1, x, y: h - 0.2 * s, z, r: s * 0.95 });
          }
        }
      }
      // deadfall along the forest roads: fallen trunks and broken branches beside the track, and
      // now and then a log lying right across a trail that the wheels have to climb
      this.logs = [];
      for (const road of this.roads) {
        if (road.type === 4) continue;
        const hw = road.type === 1 ? 2.05 : road.type === 2 ? 1.3 : 1.95;
        let s = 12 + r() * 20,
          i = 0;
        const P = road.path;
        while (s < road.length - 12) {
          while (i < P.length - 1 && P[i].s < s) i++;
          const p = P[i];
          s += 9 + r() * 22;
          if (this.desertAt(p.x, p.z) > 0.2 || T.height(p.x, p.z) < this.waterAt(p.x, p.z) + 0.2) continue;
          if (this.locations.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < l.pad + 6)) continue;
          const yaw = Math.atan2(p.tx, p.tz);
          const across = road.type === 2 && r() < 0.35;
          const len = across ? 3.2 + r() * 1.5 : 2 + r() * 4.5,
            lr = across ? 0.13 + r() * 0.07 : 0.1 + r() * 0.2;
          let lat = 0;
          if (!across) lat = (r() < 0.5 ? -1 : 1) * (hw + 0.9 + r() * 3.5);
          const x = p.x - p.tz * lat,
            z = p.z + p.tx * lat;
          const ly = across ? yaw + Math.PI / 2 + (r() - 0.5) * 0.4 : yaw + (r() - 0.5) * 1.4;
          if (across) this.bump(x, z, len * 0.5, lr * 1.9, ly + Math.PI / 2, lr * 1.5, 0.6, T.matAt(x, z));
          this.logs.push({ x, y: T.height(x, z) + lr * (across ? 0.55 : 0.75), z, len, r: lr, yaw: ly, across });
          // broken branches scattered around it
          for (let q = 0; q < 2 + r() * 3; q++) {
            const bl = (r() < 0.5 ? -1 : 1) * (hw + 0.4 + r() * 4);
            const bx = p.x - p.tz * bl + (r() - 0.5) * 3,
              bz = p.z + p.tx * bl + (r() - 0.5) * 3;
            this.logs.push({ x: bx, y: T.height(bx, bz) + 0.04, z: bz, len: 0.8 + r() * 1.4, r: 0.03 + r() * 0.03, yaw: r() * 6.283, twig: true });
          }
        }
      }
      T.H0 = Float32Array.from(T.H);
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
          this.bushes.push({ x, y: h, z, s: 0.5 + b * 0.8, rot: a * 20, dry: this.desertAt(x, z) > 0.35 });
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

    // Things a truck can smash: rail fences round the yards, crates and oil drums at the camps,
    // marker posts on the outside of mountain bends, and saplings along the forest roads.
    // str: the momentum (kg m/s into it) that breaks it; m: its mass, for the knock to the truck.
    genProps() {
      const T = this.T,
        M = DR.MAT,
        r = DR.rng(this.seed * 13 + 77);
      this.props = [];
      const KIND = {
        fence: { str: 2600, m: 45 },
        crate: { str: 1300, m: 30 },
        barrel: { str: 2300, m: 70 },
        post: { str: 1500, m: 10 },
        sapling: { str: 3400, m: 60 },
      };
      const clear = (x, z, rad) => {
        const q = this.query(x, z, rad + 1.5, []);
        for (const c of q) {
          const dx = x - c.x,
            dz = z - c.z;
          const ext = c.type === 2 ? Math.hypot(c.hx, c.hz) : c.r;
          if (Math.hypot(dx, dz) < ext + rad) return false;
        }
        return T.height(x, z) > this.waterAt(x, z) + 0.15;
      };
      const add = (kind, x, z, yaw, extra) => {
        const K = KIND[kind];
        const y = T.height(x, z);
        const pr = Object.assign({ kind, x, y, z, yaw, str: K.str, m: K.m, broken: false }, extra || {});
        let col;
        // box colliders turn the same way as the mesh: its local x runs along (cos yaw, -sin yaw)
        if (kind === 'fence') col = { type: 2, x, z, y0: y - 0.2, y1: y + 1.15, hx: 1.2, hz: 0.07, c: Math.cos(yaw), s: -Math.sin(yaw) };
        else if (kind === 'crate') col = { type: 2, x, z, y0: y - 0.1, y1: y + 0.8 * (pr.stack || 1), hx: 0.4, hz: 0.4, c: Math.cos(yaw), s: -Math.sin(yaw) };
        else col = { type: 0, x, z, y: y - 0.3, h: kind === 'sapling' ? 3 : kind === 'post' ? 1.4 : 1.2, r: kind === 'barrel' ? 0.31 : 0.08 };
        col.dest = pr;
        pr.col = col;
        this.addCollider(col);
        this.props.push(pr);
        return pr;
      };
      // yards: a rail fence round part of each yard, kept off the roads and the buildings;
      // crates and drums by the sheds
      for (const l of this.locations) {
        if (l.tower || l.id === 'relay') continue;
        const R = l.pad + 4;
        const n = Math.floor((2 * Math.PI * R) / 2.45);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const x = l.x + Math.cos(a) * R,
            z = l.z + Math.sin(a) * R;
          if (this.roadDist(x, z) < 5 || !clear(x, z, 1.3)) continue;
          if (T.matAt(x, z) === M.DEEP || Math.abs(T.height(x, z) - l.y) > 2.2) continue;
          // the segment runs round the yard, along the tangent of the ring (-sin a, cos a)
          add('fence', x, z, Math.atan2(-Math.cos(a), -Math.sin(a)));
        }
        for (let k = 0; k < 7; k++) {
          const a = r() * Math.PI * 2,
            d = l.pad * (0.45 + r() * 0.4);
          const x = l.x + Math.cos(a) * d,
            z = l.z + Math.sin(a) * d;
          if (this.roadDist(x, z) < 4 || !clear(x, z, 1.2)) continue;
          if (k % 3 === 2) {
            add('barrel', x, z, 0);
            if (clear(x + 0.7, z, 0.4)) add('barrel', x + 0.7, z + 0.1, 0);
          } else {
            add('crate', x, z, r() * 1.5, { stack: r() < 0.4 ? 2 : 1 });
          }
        }
      }
      // marker posts on the outside of the bends of mountain roads and the ledge
      for (const road of this.roads) {
        if (road.type !== 3) continue;
        const P = road.path;
        for (let i = 4; i < P.length - 4; i += 3) {
          const a = P[i - 3],
            b = P[i],
            c = P[i + 3];
          const turn = (b.tx * c.tz - b.tz * c.tx) + (a.tx * b.tz - a.tz * b.tx);
          if (Math.abs(turn) < 0.12) continue;
          const sd = turn > 0 ? -1 : 1;
          const lat = sd * 2.7;
          const x = b.x - b.tz * lat,
            z = b.z + b.tx * lat;
          if (this.roadDist(x, z) < 2.2 || !clear(x, z, 0.4)) continue;
          if (this.props.length && this.props[this.props.length - 1].kind === 'post' && Math.hypot(this.props[this.props.length - 1].x - x, this.props[this.props.length - 1].z - z) < 12) continue;
          add('post', x, z, Math.atan2(b.tx, b.tz));
        }
      }
      // young trees close beside the forest roads
      for (const road of this.roads) {
        if (road.type === 4 || road.type === 3) continue;
        const hw = road.type === 1 ? 2.05 : 1.3;
        let st = 20 + r() * 30,
          i = 0;
        const P = road.path;
        while (st < road.length - 20) {
          while (i < P.length - 1 && P[i].s < st) i++;
          const p = P[i];
          st += 25 + r() * 45;
          if (this.desertAt(p.x, p.z) > 0.2 || this.locations.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < l.pad + 8)) continue;
          const lat = (r() < 0.5 ? -1 : 1) * (hw + 1.1 + r() * 1.6);
          const x = p.x - p.tz * lat,
            z = p.z + p.tx * lat;
          const mt = T.matAt(x, z);
          if ((mt !== M.GRASS && mt !== M.MOSS && mt !== M.DIRT) || !clear(x, z, 0.8)) continue;
          add('sapling', x, z, r() * 6.283, { s: 0.8 + r() * 0.5 });
        }
      }
    }

    // structure parts are boxes / cylinders in location-local coords; boxes may be tilted (roofs)
    genStructures() {
      const B = (x, y, z, sx, sy, sz, col, coll, rot) => Object.assign({ k: 'box', x, y, z, sx, sy, sz, col, coll }, rot || {});
      const C = (x, y, z, r, h, col, coll, axis) => ({ k: 'cyl', x, y, z, r, h, col, coll, axis: axis || 'y' });
      const plank = 0x6f5640,
        darkWood = 0x4a3726,
        tin = 0x6c7170,
        tinRoof = 0x4f5556,
        rustRoof = 0x6e4630,
        concrete = 0x8a877e,
        rust = 0x7d4429,
        log = 0x5e4330,
        paintRed = 0x7a3226,
        paintGreen = 0x3d5a3c,
        white = 0xcfcbbf;
      // gable roof over a box house: two tilted slabs
      const gable = (x, z, w, d, y, col, alongX) => {
        const pitch = 0.5;
        const half = (alongX ? d : w) / 2 + 0.35;
        const slab = half / Math.cos(pitch);
        const rise = Math.tan(pitch) * half;
        return alongX
          ? [B(x, y + rise / 2 - 0.1, z - half / 2, w + 0.6, 0.14, slab, col, false, { rx: -pitch }), B(x, y + rise / 2 - 0.1, z + half / 2, w + 0.6, 0.14, slab, col, false, { rx: pitch })]
          : [B(x - half / 2, y + rise / 2 - 0.1, z, slab, 0.14, d + 0.6, col, false, { rz: pitch }), B(x + half / 2, y + rise / 2 - 0.1, z, slab, 0.14, d + 0.6, col, false, { rz: -pitch })];
      };
      const S = {};
      // Pine Creek depot: a tin workshop open to the yard, fuel tank, tyre stacks, containers
      S.garage = [
        B(0, 0, -14, 14, 0.06, 9, concrete),
        B(0, 0, -18.6, 14, 5.2, 0.3, tin, true),
        B(-7, 0, -14, 0.3, 5.2, 9.3, tin, true),
        B(7, 0, -14, 0.3, 5.2, 9.3, tin, true),
        B(0, 4.6, -9.5, 14, 0.6, 0.3, darkWood),
        ...gable(0, -14, 14.2, 9.6, 5.2, tinRoof, false),
        B(-4.5, 0, -17.6, 3.4, 1.0, 1.1, 0x55504a, true),
        C(-14, 1.4, -6, 1.3, 6, 0x8f8a7e, true, 'x'),
        B(-14, 0, -6, 0.3, 1.2, 2.4, rust),
        B(-11.6, 0, -6, 0.3, 1.2, 2.4, rust),
        B(-12, 0, 12, 6, 2.5, 2.4, paintGreen, true),
        B(-12, 2.5, 12, 6, 2.5, 2.4, 0x7a6a45, true),
        C(9, 0, -16, 0.5, 0.25, 0x1a1a18, true),
        C(9, 0.25, -16, 0.5, 0.25, 0x1a1a18, false),
        C(9, 0.5, -16, 0.5, 0.25, 0x1a1a18, false),
        C(10.2, 0, -15, 0.5, 0.25, 0x1a1a18, true),
        C(-8.5, 0, 5, 0.32, 0.95, paintGreen, true),
        C(-9.2, 0, 5.6, 0.32, 0.95, rust, true),
      ];
      // Khan Bahadar Autos: a whitewashed workshop open to the yard under a big painted board. Two
      // bays: a two-post lift on the left, and a clear bay on the right with yellow lines and a pit
      // cover, where trucks are customized. Tools on a pegboard, a workbench with a vise, shelving
      // full of stock, a tyre rack, a toolbox cart, a compressor, an engine hoist and work lamps.
      const kbaGreen = 0x1f5c3a,
        kbaWhite = 0xd8d2c2,
        liftRed = 0xb23a2a,
        yellow = 0xd6b02a,
        steel = 0x55606a,
        lamp = { kind: 7 };
      const LAMP = (x, y, z, sx, sy, sz) => B(x, y, z, sx, sy, sz, 0xfff4dc, false, lamp);
      S.kba = [
        B(11.6, 0, 0, 9.2, 0.06, 12.4, concrete),
        B(16.1, 0, 0, 0.3, 5, 12.6, kbaWhite, true),
        B(11.6, 0, -6.2, 9.2, 5, 0.3, kbaWhite, true),
        B(11.6, 0, 6.2, 9.2, 5, 0.3, kbaWhite, true),
        B(11.6, 0, -6.4, 9.2, 0.6, 0.12, kbaGreen),
        B(11.6, 0, 6.4, 9.2, 0.6, 0.12, kbaGreen),
        B(15.94, 0, 0, 0.04, 0.9, 12.3, kbaGreen),
        B(7.1, 4.2, 0, 0.35, 0.8, 12.6, kbaGreen),
        B(11.6, 5, 0, 9.8, 0.25, 13.2, 0x4f5556),
        B(7.15, 5.0, 0, 0.25, 2.5, 9.8, kbaGreen),
        C(7.2, 0, -6.2, 0.18, 5, kbaGreen, true),
        C(7.2, 0, 6.2, 0.18, 5, kbaGreen, true),
        C(7.2, 0, 0, 0.14, 4.2, kbaGreen, true),
        // roof trusses and work lamps under them
        ...[9.2, 11.6, 14.0].map((x) => B(x, 4.55, 0, 0.12, 0.25, 12.3, 0x3a3c3a)),
        ...[9.2, 11.6, 14.0].flatMap((x) => [LAMP(x, 4.3, -3.1, 0.22, 0.06, 1.4), LAMP(x, 4.3, 3.1, 0.22, 0.06, 1.4)]),
        // left bay: two-post lift with its top beam and arms
        B(11.4, 0, -0.6, 0.34, 3.4, 0.34, liftRed, true),
        B(11.4, 0, -5.6, 0.34, 3.4, 0.34, liftRed, true),
        B(11.4, 3.3, -3.1, 0.3, 0.3, 5.3, liftRed),
        B(10.6, 0.45, -1.2, 1.6, 0.08, 0.16, 0x3a3c3a),
        B(10.6, 0.45, -5.0, 1.6, 0.08, 0.16, 0x3a3c3a),
        B(11.4, 0, -3.1, 0.8, 0.12, 0.5, 0x3a3c3a),
        // right bay: yellow lines and the pit cover
        B(11.6, 0.06, 0.25, 8.6, 0.012, 0.1, yellow),
        B(11.6, 0.06, 5.95, 8.6, 0.012, 0.1, yellow),
        B(11.0, 0.06, 3.1, 4.2, 0.015, 1.3, 0x2c2d2a),
        B(11.0, 0.065, 2.45, 4.2, 0.012, 0.08, yellow),
        B(11.0, 0.065, 3.75, 4.2, 0.012, 0.08, yellow),
        // back wall: pegboard with tools, workbench and vise, shelving with stock
        B(15.9, 1.1, -3.1, 0.06, 1.3, 3.2, 0x8a6a46),
        ...[-4.3, -3.8, -3.3, -2.8, -2.3, -1.8].map((z, i) => B(15.84, 1.35 + (i % 2) * 0.35, z, 0.04, 0.45 - (i % 3) * 0.1, 0.06, i % 2 ? 0x8a8e90 : liftRed)),
        B(15.4, 0, -3.1, 1.0, 0.92, 3.0, 0x5a4a38, true),
        B(15.35, 0.92, -2.0, 0.3, 0.16, 0.22, steel),
        B(15.5, 0, -5.4, 0.6, 2.6, 1.3, steel, true),
        ...[0.62, 1.32, 2.02].flatMap((y) => [B(15.5, y, -5.4, 0.62, 0.05, 1.32, 0x2d3136), B(15.45, y + 0.05, -5.75, 0.36, 0.3, 0.4, 0xb07a3a), B(15.45, y + 0.05, -5.1, 0.3, 0.22, 0.3, 0x2b4f8a)]),
        // posters high on the back wall of the customize bay
        B(15.94, 2.9, 1.6, 0.03, 1.0, 1.4, 0xc8641e),
        B(15.94, 2.9, 3.4, 0.03, 1.0, 1.4, 0x2b4f8a),
        // tyre rack against the left wall, an engine hoist
        B(12.6, 0, -5.75, 2.6, 0.08, 0.7, steel),
        ...[11.6, 12.2, 12.8, 13.4].map((x) => C(x, 0.42, -5.75, 0.4, 0.28, 0x1a1a18, false, 'x')),
        B(9.0, 0, -5.4, 0.12, 2.3, 0.12, yellow, true),
        B(9.0, 2.2, -4.9, 0.1, 0.1, 1.1, yellow),
        B(9.0, 0, -5.4, 1.2, 0.1, 0.12, yellow),
        // right wall: red toolbox cart, compressor, drums
        B(12.4, 0, 5.6, 1.1, 1.0, 0.55, liftRed, true),
        ...[0.25, 0.5, 0.75].map((y) => B(12.4, y, 5.32, 1.0, 0.02, 0.02, 0x9a9c98)),
        C(9.6, 0.32, 5.6, 0.32, 1.0, 0x2b4f8a, true, 'x'),
        B(9.6, 0, 5.6, 1.0, 0.1, 0.5, 0x3a3c3a),
        C(14.6, 0, 5.6, 0.3, 0.9, kbaGreen, true),
        C(15.3, 0, 5.6, 0.3, 0.9, liftRed, true),
        // tyre stacks and drums in the yard, a storage container
        C(5.5, 0, -9.5, 0.48, 0.28, 0x1a1a18, true),
        C(5.5, 0.28, -9.5, 0.48, 0.28, 0x1a1a18, false),
        C(5.5, 0.56, -9.5, 0.48, 0.28, 0x1a1a18, false),
        C(5.5, 0.84, -9.5, 0.48, 0.28, 0x1a1a18, false),
        C(6.6, 0, -10.4, 0.48, 0.28, 0x1a1a18, true),
        C(6.6, 0.28, -10.4, 0.48, 0.28, 0x1a1a18, false),
        C(8.6, 0, 8.4, 0.32, 0.95, 0x2b4f8a, true),
        C(9.4, 0, 9.0, 0.32, 0.95, kbaGreen, true),
        C(8.2, 0, 9.3, 0.32, 0.95, paintRed, true),
        B(-9.5, 0, -8.5, 2.4, 2.5, 6.0, 0x3d5a3c, true, { kind: 2 }),
      ];
      // Red Rock outpost: an adobe trading post with a porch, a water tank on stilts, a pump and
      // stacked sandstone blocks
      const adobe = 0xc9925e,
        sandstone = 0xb87a50;
      S.outpost = [
        B(-6, 0, 10, 8, 3.2, 5, adobe, true),
        B(-6, 3.2, 10, 8.8, 0.18, 5.8, 0x6b4a33),
        B(-6, 2.6, 6.6, 8, 0.1, 2.2, tin),
        C(-9.6, 0, 5.8, 0.08, 2.6, darkWood, true),
        C(-2.4, 0, 5.8, 0.08, 2.6, darkWood, true),
        B(-6, 0, 7.48, 1.1, 2.1, 0.06, 0x3a2a1c),
        C(-14.7, 0, 3.3, 0.09, 4, darkWood, true),
        C(-13.3, 0, 3.3, 0.09, 4, darkWood, true),
        C(-14.7, 0, 4.7, 0.09, 4, darkWood, true),
        C(-13.3, 0, 4.7, 0.09, 4, darkWood, true),
        C(-14, 4, 4, 1.15, 2.2, rust, true),
        B(3.6, 0, 9.4, 0.6, 1.6, 0.5, paintRed, true),
        B(3.6, 0, 9.4, 1.6, 0.2, 1.2, concrete),
        B(8.5, 0, 8.5, 2.4, 1.2, 1.2, sandstone, true),
        B(8.5, 1.2, 8.5, 2.0, 1.0, 1.0, 0xc0845a),
        B(11.2, 0, 8.2, 1.3, 1.1, 1.3, 0xad714a, true),
        C(-1, 0, 12, 0.32, 0.95, rust, true),
        C(-0.3, 0, 12.6, 0.32, 0.95, 0x2b4f8a, true),
      ];
      // Ford fuel stop: twin tanks on cradles, pump island under a canopy, a booth
      S.fuel = [
        C(-4, 1.4, 12, 1.25, 7, 0xa49f92, true, 'x'),
        C(4.4, 1.4, 12, 1.25, 7, 0x8d4b2e, true, 'x'),
        B(-4, 0, 9.6, 0.3, 1.1, 0.3, rust),
        B(-4, 0, 14.4, 0.3, 1.1, 0.3, rust),
        B(4.4, 0, 9.6, 0.3, 1.1, 0.3, rust),
        B(4.4, 0, 14.4, 0.3, 1.1, 0.3, rust),
        B(8, 0, 6, 2.6, 0.25, 1.2, concrete),
        B(7.4, 0.25, 6, 0.6, 1.7, 0.5, paintRed, true),
        B(8.6, 0.25, 6, 0.6, 1.7, 0.5, paintRed, true),
        C(5.2, 0, 4.2, 0.12, 3.6, tin, true),
        C(10.8, 0, 7.8, 0.12, 3.6, tin, true),
        B(8, 3.6, 6, 6.4, 0.2, 4.4, tinRoof),
        B(-12, 0, -10, 3, 2.6, 2.6, white, true),
        ...gable(-12, -10, 3, 2.6, 2.6, rustRoof, true),
        C(-8, 0, -14, 0.32, 0.95, paintRed, true),
      ];
      // Upper cut: log decks on skids, a loader mast and a crew cabin
      S.logyard = [];
      for (let row = 0; row < 3; row++)
        for (let c = 0; c < 6 - row; c++) {
          S.logyard.push(C(-12 + c * 0.64 + row * 0.32, 0.32 + row * 0.56, -12, 0.32, 6.5, log, false, 'z'));
          S.logyard.push(C(5 + c * 0.64 + row * 0.32, 0.32 + row * 0.56, -13, 0.32, 6.5, log, false, 'z'));
        }
      S.logyard.push(B(-10.4, 0, -12, 3.9, 1.7, 6.5, log, true), B(6.6, 0, -13, 3.9, 1.7, 6.5, log, true));
      S.logyard.push(
        C(-1.5, 0, -17, 0.4, 7.5, 0x8c6a1e, true),
        B(-1.5, 7.1, -14, 0.4, 0.4, 7, 0x8c6a1e),
        B(-1.5, 6.4, -10.8, 0.9, 1.1, 0.9, 0x4c4f4c),
        B(0, 0, 14, 4.2, 2.6, 3.2, plank, true),
        ...gable(0, 14, 4.2, 3.2, 2.6, tinRoof, false),
        B(1.6, 0.9, 12.38, 0.8, 0.7, 0.04, 0x1d2a30)
      );
      // River mill: a long shed, a tall stack, sawdust heap and the incoming log deck
      S.sawmill = [
        B(14, 0, 0, 9, 5.6, 22, 0x6b5a46, true),
        ...gable(14, 0, 9, 22, 5.6, rustRoof, false),
        B(9.45, 0, -4, 0.1, 3.6, 4, 0x2b2420),
        C(19, 0, -14, 0.55, 15, 0x3a3a38, true),
        C(19, 15, -14, 0.7, 0.4, 0x2a2a28, false),
        C(22, 0, 14, 3.2, 2.2, 0xa88d62, true),
        C(22, 2.2, 14, 2.0, 1.0, 0xa88d62, false),
        B(-14, 0, 12, 4.6, 0.3, 8, darkWood),
        B(-16.4, 0, 12, 0.25, 1.4, 8, darkWood),
      ];
      // Old village: cabins with pitched roofs, a barn, a well and haystacks
      S.farm = [
        B(-14, 0, 6, 6, 3, 5, plank, true),
        ...gable(-14, 6, 6, 5, 3, rustRoof, false),
        B(-14, 0.9, 3.47, 1, 1.9, 0.06, 0x2a1f16),
        B(4, 0, 16, 5, 2.8, 4.4, 0x7a6248, true),
        ...gable(4, 16, 5, 4.4, 2.8, tinRoof, true),
        B(14, 0, -12, 8, 4.6, 6, paintRed, true),
        ...gable(14, -12, 8, 6, 4.6, 0x3e3a35, false),
        B(14, 0, -8.97, 3, 3.6, 0.08, 0x2a1f16),
        C(-10, 0, -2, 0.75, 0.9, 0x6d6a62, true),
        B(-10, 0.9, -2, 1.7, 0.1, 0.2, darkWood),
        C(-20, 0, -11, 1.3, 1.7, 0xb29a56, true),
        C(-18, 0, -14, 1.2, 1.5, 0xa38b4c, true),
        B(-6, 0, 22, 10, 0.9, 0.12, darkWood),
      ];
      // North camp: two bunkhouses, log decks, fuel tank, a fire pit
      S.lumber = [
        B(16, 0, -6, 4.4, 2.8, 9, plank, true),
        ...gable(16, -6, 4.4, 9, 2.8, tinRoof, false),
        B(-16, 0, -8, 4.4, 2.8, 9, 0x6a5a44, true),
        ...gable(-16, -8, 4.4, 9, 2.8, rustRoof, false),
        C(-12, 1.3, -18, 1.2, 4.6, 0x8f8a7e, true, 'z'),
        C(-20, 0, -18, 0.9, 0.3, 0x4a4844, true),
      ];
      for (let row = 0; row < 3; row++)
        for (let c = 0; c < 6 - row; c++) S.lumber.push(C(13 + c * 0.66 + row * 0.33, 0.33 + row * 0.58, 12, 0.33, 7.5, log, false, 'z'));
      S.lumber.push(B(14.65, 0, 12, 4.0, 1.8, 7.5, log, true));
      // Stone pit: crusher plant with a conveyor, stone heaps, site cabin
      S.quarry = [
        B(-12, 0, 0, 6, 5, 6, 0x5f625e, true),
        B(-12, 5, 0, 6.6, 0.3, 6.6, rust),
        B(-12, 2.8, 7, 1.3, 0.3, 8.5, 0x34322f, false, { rx: -0.32 }),
        C(-12, 0, 10.5, 0.15, 2.0, tin, true),
        C(12, 0, 12, 2.6, 1.6, 0x8f8b82, true),
        C(12, 1.6, 12, 1.6, 1.0, 0x8f8b82, false),
        C(16, 0, 7, 1.8, 1.2, 0x7f7b72, true),
        B(-15, 0, -8, 4.4, 2.7, 3.2, 0xb19d64, true),
        ...gable(-15, -8, 4.4, 3.2, 2.7, tinRoof, true),
        C(-19, 0, -3, 0.32, 0.95, rust, true),
      ];
      // fire lookouts: a tall braced tower with a cab
      S.tower = [];
      const L = 1.6,
        ht = 10;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.tower.push(C(5 + sx * L, 0, sz * L, 0.17, ht + 2.8, darkWood, true));
      for (let y = 2.5; y < ht; y += 2.5) {
        S.tower.push(B(5, y, -L, 3.4, 0.12, 0.12, plank), B(5, y, L, 3.4, 0.12, 0.12, plank));
        S.tower.push(B(5 - L, y, 0, 0.12, 0.12, 3.4, plank), B(5 + L, y, 0, 0.12, 0.12, 3.4, plank));
      }
      S.tower.push(
        B(5, ht, 0, 4.2, 0.25, 4.2, darkWood),
        B(5, ht + 0.25, -2.05, 4.2, 1.0, 0.1, plank),
        B(5, ht + 0.25, 2.05, 4.2, 1.0, 0.1, plank),
        B(2.95, ht + 0.25, 0, 0.1, 1.0, 4.2, plank),
        ...gable(5, 0, 4.6, 4.6, ht + 2.8, rustRoof, false),
        B(7.2, 0, 0, 0.1, ht, 0.9, darkWood)
      );
      // Radio mast: lattice tower, equipment hut, generator
      S.relay = [];
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) S.relay.push(C(-4 + sx * 1.0, 0, -6 + sz * 1.0, 0.09, 22, 0x9a9e9c, true));
      for (let y = 2; y < 22; y += 2.2) S.relay.push(B(-4, y, -6, 2.1, 0.08, 2.1, 0xb7342a));
      S.relay.push(
        C(-4, 22, -6, 0.05, 4.5, 0x9a9e9c, false),
        B(5, 0, -7, 4.6, 2.8, 3.6, 0x8a948a, true),
        ...gable(5, -7, 4.6, 3.6, 2.8, tinRoof, true),
        B(9, 0, -3, 1.6, 1.3, 1.1, 0x55604f, true)
      );
      // signs on the buildings (location-local) and the spot where delivered logs pile up
      const SIGNS = {
        garage: ['PINE CREEK DEPOT', 0, 4.9, -9.3, 0, 6],
        fuel: ['FUEL', 8, 3.95, 8.25, 0, 2.6],
        logyard: ['UPPER CUT', 0, 2.2, 12.35, Math.PI, 3.2],
        sawmill: ['RIVER MILL', 9.4, 4.2, 4, -Math.PI / 2, 5],
        farm: ['OLD VILLAGE', 14, 3.9, -8.9, 0, 4],
        lumber: ['NORTH CAMP', 13.75, 2.1, -6, -Math.PI / 2, 3.6],
        quarry: ['STONE PIT', -15, 2.0, -6.35, 0, 3.2],
        relay: ['RADIO MAST', 5, 2.0, -5.15, 0, 3.2],
        kba: ['KHAN BAHADAR AUTOS', 6.99, 6.25, 0, -Math.PI / 2, 9.4, 'kba'],
        outpost: ['RED ROCK OUTPOST', -6, 3.95, 7.38, Math.PI, 5.6],
      };
      this.signs = [];
      for (const id in SIGNS) {
        const l = this.loc[id],
          [text, x, y, z, ry, w, style] = SIGNS[id];
        this.signs.push({ text, x: l.x + x, y: l.y + y, z: l.z + z, ry, w, style });
      }
      // the workshop's side board faces the valley road, with what they do
      const kb = this.loc.kba;
      this.signs.push({ text: 'KHAN BAHADAR AUTOS', x: kb.x + 11.6, y: kb.y + 3.7, z: kb.z - 6.42, ry: Math.PI, w: 8.2, style: 'kba' });
      this.signs.push({ text: '4x4  LIFT KITS  TYRES  PAINT', x: kb.x + 11.6, y: kb.y + 2.3, z: kb.z - 6.42, ry: Math.PI, w: 6.4, style: 'kba2' });
      // warning board where Eagle ledge leaves the yard
      const ledge = this.roads.find((r) => r.type === 4);
      if (ledge) {
        const p = ledge.path.find((q) => q.s >= 26) || ledge.path[0];
        const off = 3.4;
        const x = p.x - p.tz * off,
          z = p.z + p.tx * off;
        const gy = this.T.height(x, z);
        this.signs.push({ text: 'EAGLE LEDGE  4x4 ONLY', x, y: gy + 1.9, z, ry: Math.atan2(-p.tx, -p.tz), w: 4.2, gy });
      }
      const mill = this.loc.sawmill;
      this.pile = { x: mill.x - 14, y: mill.y + 0.6, z: mill.z + 12 };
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
