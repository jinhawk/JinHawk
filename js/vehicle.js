/* Deep Rut — vehicle specs and rigid-body off-road physics */
(function () {
  'use strict';
  const DR = window.DR;
  const V3 = THREE.Vector3;
  const G = 9.81;

  // cargo a truck can haul; size = bed slots used per unit
  DR.CARGO = {
    logs: { name: 'Logs', mass: 2100, size: 2, long: true },
    stone: { name: 'Stone blocks', mass: 2400, size: 2, long: true },
    planks: { name: 'Planks', mass: 1100, size: 1 },
    barrels: { name: 'Fuel barrels', mass: 800, size: 1 },
    crates: { name: 'Supply crates', mass: 550, size: 1 },
  };

  DR.SPECS = {
    ferret: {
      id: 'ferret',
      name: 'Ferret buggy',
      role: 'Featherweight scout buggy. Fastest thing in the valley, but fragile and thirsty for grip in deep mud.',
      mass: 720,
      size: [1.6, 1.2, 3.0],
      wheelR: 0.36,
      wheelW: 0.28,
      Iw: 3,
      track: 1.46,
      axles: [
        { z: 0.98, steer: 1, drive: 'awd' },
        { z: -1.0, steer: 0, drive: 'always' },
      ],
      mountY: 0.06,
      restLen: 0.36,
      k: 14000,
      c: 1600,
      maxSteer: 0.62,
      engine: 5600,
      top: 24,
      low: { mult: 2.0, top: 5 },
      revTop: 6,
      brake: 1500,
      grip: 1.0,
      mudGrip: 0.95,
      fuelCap: 35,
      fuelIdle: 0.2,
      fuelLoad: 1.6,
      dmgMax: 160,
      dmgK: 10,
      buoy: 0.5,
      cdA: 0.8,
      winch: { force: 22000, range: 18, speed: 1.4, pt: [0, -0.02, 1.6] },
      intake: [0.3, 0.6, -0.7],
      exhaust: [-0.42, 0.05, -1.6],
      lightPt: [0, 0.55, 1.45],
      seat: [0, 0.95, -0.2],
      chassis: [
        [0.5, -0.16, 1.45], [-0.5, -0.16, 1.45], [0.5, -0.12, -1.5], [-0.5, -0.12, -1.5], [0, -0.2, 0],
        [0.7, 1.05, 0.3], [-0.7, 1.05, 0.3], [0.7, 1.05, -0.9], [-0.7, 1.05, -0.9], [0, 0.2, 1.6], [0, 0.2, -1.6],
      ],
      spheres: [[0, 0.32, 0.8, 0.74], [0, 0.32, -0.6, 0.74]],
      float: [[0.7, -0.1, 1.3], [-0.7, -0.1, 1.3], [0.7, -0.1, -1.3], [-0.7, -0.1, -1.3], [0.6, 0.7, 0], [-0.6, 0.7, 0]],
      cam: { dist: 7, h: 1.1 },
      cap: 0,
      kinds: [],
      diffLock: false,
      price: 3200,
      rank: 3,
      bound: 2.4,
    },
    marten: {
      id: 'marten',
      name: 'Marten 4x4',
      role: 'Long-wheelbase expedition wagon with coil springs and live axles. Frugal, floats over soft ground, crawls over anything. Carries one pallet of crates on the roof.',
      mass: 2050,
      size: [1.8, 2.0, 4.6],
      wheelR: 0.45,
      wheelW: 0.32,
      Iw: 8,
      track: 1.54,
      axles: [
        { z: 1.4, steer: 1, drive: 'awd' },
        { z: -1.4, steer: 0, drive: 'always' },
      ],
      mountY: 0.05,
      restLen: 0.4,
      k: 26000,
      c: 3000,
      maxSteer: 0.6,
      engine: 11800,
      top: 21,
      low: { mult: 2.2, top: 4.8 },
      revTop: 5,
      brake: 2900,
      grip: 1.0,
      mudGrip: 1.02,
      fuelCap: 85,
      fuelIdle: 0.3,
      fuelLoad: 2.5,
      dmgMax: 320,
      dmgK: 13,
      buoy: 0.55,
      cdA: 1.25,
      winch: { force: 40000, range: 22, speed: 1.3, pt: [0, -0.05, 2.5] },
      intake: [-0.65, 0.55, 1.6],
      exhaust: [0.72, -0.26, -2.2],
      lightPt: [0, 0.32, 2.2],
      seat: [0.4, 0.95, 0.55],
      chassis: [
        [0.72, -0.22, 2.25], [-0.72, -0.22, 2.25], [0.7, -0.2, -2.34], [-0.7, -0.2, -2.34],
        [0, -0.32, 1.4], [0, -0.32, -1.4], [0, -0.24, 0],
        [0.86, 1.4, 1.05], [-0.86, 1.4, 1.05], [0.86, 1.4, -2.2], [-0.86, 1.4, -2.2],
        [0, 0.45, 2.22], [0, 0.6, -2.32], [0.92, 0.5, 0], [-0.92, 0.5, 0],
      ],
      spheres: [[0, 0.4, 1.45, 0.95], [0, 0.4, 0, 0.95], [0, 0.4, -1.5, 0.95]],
      float: [[0.86, -0.15, 2.0], [-0.86, -0.15, 2.0], [0.86, -0.15, -2.0], [-0.86, -0.15, -2.0], [0.86, 0.9, 1.0], [-0.86, 0.9, 1.0], [0.86, 0.9, -2.0], [-0.86, 0.9, -2.0]],
      cam: { dist: 9, h: 1.4 },
      cap: 1,
      kinds: ['crates'],
      bed: { y: 1.58, z: -0.7, len: 2.2, w: 1.3 },
      diffLock: true,
      price: 1500,
      rank: 1,
      bound: 3.4,
    },
    wolf: {
      id: 'wolf',
      name: 'Wolf pickup',
      role: 'Mid-size 4x4 pickup. Quick on roads, hauls two pallets of crates, barrels or planks.',
      mass: 3000,
      size: [1.95, 1.85, 5.3],
      wheelR: 0.48,
      wheelW: 0.34,
      Iw: 12,
      track: 1.66,
      axles: [
        { z: 1.7, steer: 1, drive: 'awd' },
        { z: -1.55, steer: 0, drive: 'always' },
      ],
      mountY: 0.05,
      restLen: 0.36,
      k: 46000,
      c: 5200,
      maxSteer: 0.58,
      engine: 17500,
      top: 21,
      low: { mult: 2.1, top: 4.8 },
      revTop: 5,
      brake: 4200,
      grip: 1.0,
      mudGrip: 1.0,
      fuelCap: 110,
      fuelIdle: 0.4,
      fuelLoad: 3.4,
      dmgMax: 380,
      dmgK: 15,
      buoy: 0.5,
      cdA: 1.6,
      winch: { force: 60000, range: 22, speed: 1.2, pt: [0, -0.05, 2.72] },
      intake: [0.72, 0.62, 1.85],
      exhaust: [-0.7, -0.3, -2.65],
      lightPt: [0, 0.45, 2.65],
      seat: [0.42, 1.2, 0.3],
      chassis: [
        [0.7, -0.22, 2.5], [-0.7, -0.22, 2.5], [0.7, -0.2, -2.55], [-0.7, -0.2, -2.55],
        [0, -0.3, 1.7], [0, -0.3, -1.55], [0, -0.24, 0],
        [0.9, 1.5, 0.9], [-0.9, 1.5, 0.9], [0.9, 1.5, -0.6], [-0.9, 1.5, -0.6],
        [0, 0.1, 2.75], [0, 0.2, -2.7], [0.98, 0.45, 0], [-0.98, 0.45, 0],
      ],
      spheres: [[0, 0.4, 1.9, 0.98], [0, 0.4, 0.4, 0.98], [0, 0.4, -1.1, 0.98], [0, 0.4, -2.2, 0.9]],
      float: [[0.9, -0.15, 2.4], [-0.9, -0.15, 2.4], [0.9, -0.15, -2.5], [-0.9, -0.15, -2.5], [0.9, 0.9, 1.4], [-0.9, 0.9, 1.4], [0.9, 0.6, -2.0], [-0.9, 0.6, -2.0]],
      cam: { dist: 9.5, h: 1.5 },
      cap: 2,
      kinds: ['crates', 'barrels', 'planks'],
      bed: { y: 0.62, z: -1.55, len: 2.2, w: 1.6 },
      diffLock: false,
      price: 4800,
      rank: 2,
      bound: 3.6,
    },
    ox: {
      id: 'ox',
      name: 'Ox tractor',
      role: 'Farm tractor on huge rear tyres. Crawls through any bog and winches hard. Carries two pallets on its rear rack.',
      mass: 4600,
      size: [2.2, 2.7, 4.3],
      wheelR: 0.86,
      wheelW: 0.5,
      Iw: 30,
      track: 1.8,
      axles: [
        { z: 1.35, steer: 1, drive: 'awd', r: 0.56, w: 0.36, y: -0.3 },
        { z: -1.0, steer: 0, drive: 'always' },
      ],
      mountY: 0.0,
      restLen: 0.26,
      k: 90000,
      c: 11000,
      maxSteer: 0.62,
      engine: 34000,
      top: 9.5,
      low: { mult: 2.4, top: 3.2 },
      revTop: 3.5,
      brake: 9000,
      grip: 1.05,
      mudGrip: 1.18,
      fuelCap: 120,
      fuelIdle: 0.5,
      fuelLoad: 3.6,
      dmgMax: 500,
      dmgK: 16,
      buoy: 0.45,
      cdA: 2.0,
      winch: { force: 90000, range: 26, speed: 1.0, pt: [0, -0.2, 2.25] },
      intake: [0.5, 2.25, 1.55],
      exhaust: [0.55, 2.6, 1.3],
      lightPt: [0, 1.05, 2.1],
      seat: [0, 1.95, -0.45],
      chassis: [
        [0.45, -0.55, 2.05], [-0.45, -0.55, 2.05], [0.45, -0.25, -1.9], [-0.45, -0.25, -1.9], [0, -0.6, 0.4],
        [0.95, 2.6, -0.1], [-0.95, 2.6, -0.1], [0.95, 2.6, -1.3], [-0.95, 2.6, -1.3], [0, 0.2, 2.3], [0, 0.3, -2.4],
      ],
      spheres: [[0, 0.2, 1.4, 0.8], [0, 0.6, -0.2, 1.05], [0, 0.6, -1.4, 1.05]],
      float: [[0.6, -0.3, 1.9], [-0.6, -0.3, 1.9], [1.1, 0.2, -1.2], [-1.1, 0.2, -1.2], [0.6, 1.2, 1.2], [-0.6, 1.2, 1.2]],
      cam: { dist: 10, h: 2.0 },
      cap: 2,
      kinds: ['crates', 'barrels'],
      bed: { y: 0.95, z: -2.5, len: 1.25, w: 1.35 },
      diffLock: true,
      price: 0,
      rank: 2,
      bound: 3.2,
    },
    bison: {
      id: 'bison',
      name: 'Bison 6x6',
      role: 'Heavy 6x6 logger with a snorkel. Slow but stubborn. Hauls logs, stone and pallets.',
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
      exhaust: [1.05, 2.45, 0.05],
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
      cap: 4,
      long: true,
      kinds: ['logs', 'stone', 'planks', 'barrels', 'crates'],
      bed: { y: 0.56, z: -2.1, len: 4.25, w: 2.3 },
      diffLock: true,
      snorkel: true,
      price: 6500,
      rank: 1,
      bound: 5.2,
    },
    mammoth: {
      id: 'mammoth',
      name: 'Mammoth 8x8',
      role: 'Giant 8x8 hauler. Three bundles of logs at once, a snorkel and a monster winch. Drinks diesel by the bucket.',
      mass: 15500,
      size: [2.75, 3.3, 10.4],
      wheelR: 0.72,
      wheelW: 0.55,
      Iw: 75,
      track: 2.18,
      axles: [
        { z: 4.0, steer: 1, drive: 'awd' },
        { z: 2.5, steer: 0.62, drive: 'awd' },
        { z: -1.85, steer: 0, drive: 'always' },
        { z: -3.35, steer: 0, drive: 'always' },
      ],
      mountY: 0.0,
      restLen: 0.46,
      k: 150000,
      c: 19000,
      maxSteer: 0.48,
      engine: 105000,
      top: 15,
      low: { mult: 2.2, top: 3.6 },
      revTop: 4,
      brake: 16000,
      grip: 1.0,
      mudGrip: 1.1,
      fuelCap: 400,
      fuelIdle: 1.0,
      fuelLoad: 10,
      dmgMax: 900,
      dmgK: 26,
      buoy: 0.5,
      cdA: 4.2,
      winch: { force: 180000, range: 26, speed: 0.9, pt: [0, -0.05, 5.35] },
      intake: [-1.32, 3.25, 2.9],
      exhaust: [1.32, 2.95, 2.35],
      lightPt: [0, 0.6, 5.25],
      seat: [0.55, 2.35, 3.0],
      chassis: [
        [0, -0.6, 4.0], [0, -0.6, 2.5], [0, -0.6, -1.85], [0, -0.6, -3.35], [0.6, -0.35, 5.0], [-0.6, -0.35, 5.0],
        [0.6, -0.35, -5.0], [-0.6, -0.35, -5.0], [0, -0.45, 0.4],
        [1.3, 2.9, 3.6], [-1.3, 2.9, 3.6], [1.3, 2.9, 2.0], [-1.3, 2.9, 2.0], [1.3, 1.5, -5.1], [-1.3, 1.5, -5.1],
        [0, -0.1, 5.4], [0, 0.0, -5.25], [1.35, 0.7, 0], [-1.35, 0.7, 0],
      ],
      spheres: [[0, 0.75, 4.2, 1.35], [0, 0.75, 2.6, 1.35], [0, 0.75, 1.0, 1.35], [0, 0.75, -0.6, 1.35], [0, 0.75, -2.2, 1.35], [0, 0.75, -3.8, 1.35]],
      float: [[1.3, -0.35, 4.9], [-1.3, -0.35, 4.9], [1.3, -0.35, -4.9], [-1.3, -0.35, -4.9], [1.3, 1.6, 3.0], [-1.3, 1.6, 3.0], [1.3, 1.1, -4.8], [-1.3, 1.1, -4.8]],
      cam: { dist: 16, h: 2.8 },
      cap: 6,
      long: true,
      kinds: ['logs', 'stone', 'planks', 'barrels', 'crates'],
      bed: { y: 0.82, z: -2.6, len: 6.3, w: 2.5 },
      diffLock: true,
      snorkel: true,
      price: 14500,
      rank: 5,
      bound: 6.6,
    },
  };
  DR.VEHICLE_ORDER = ['ferret', 'marten', 'wolf', 'ox', 'bison', 'mammoth'];

  // Upgrades fitted at the garage
  DR.UPGRADES = {
    tires: { name: 'Tyres', levels: ['All-terrain', 'Mud-terrain', 'Extreme mud'], price: [0, 900, 2200], rank: [1, 1, 3] },
    engine: { name: 'Engine', levels: ['Stock', 'Tuned', 'Heavy-duty'], price: [0, 1300, 2900], rank: [1, 2, 4] },
    tank: { name: 'Fuel tank', levels: ['Stock', 'Long-range'], price: [0, 650], rank: [1, 1] },
    snorkel: { name: 'Snorkel', levels: ['None', 'Raised intake'], price: [0, 750], rank: [1, 2] },
    winch: { name: 'Winch', levels: ['Stock', 'Heavy winch'], price: [0, 950], rank: [1, 2] },
    diff: { name: 'Diff lock', levels: ['Open diffs', 'Locking diffs'], price: [0, 1100], rank: [1, 2] },
  };
  DR.buildSpec = function (base, up) {
    const sp = JSON.parse(JSON.stringify(base));
    up = up || {};
    sp.area = 1;
    sp.clogK = 1;
    if (up.tires === 1) {
      sp.mudGrip *= 1.12;
      sp.grip *= 0.97;
      sp.clogK = 0.7;
      sp.area = 1.06;
    } else if (up.tires === 2) {
      sp.mudGrip *= 1.22;
      sp.grip *= 0.94;
      sp.clogK = 0.5;
      sp.area = 1.16;
    }
    if (up.engine) {
      sp.engine *= up.engine === 2 ? 1.32 : 1.16;
      sp.fuelLoad *= up.engine === 2 ? 1.1 : 1.05;
    }
    if (up.tank) sp.fuelCap = Math.round(sp.fuelCap * 1.5);
    if (up.snorkel && !base.snorkel) {
      sp.intake[1] += 1.0;
      sp.snorkel = true;
    }
    if (up.winch) {
      sp.winch.force *= 1.6;
      sp.winch.range += 6;
    }
    if (up.diff) sp.diffLock = true;
    sp.livery = up.livery || 0;
    return sp;
  };
  // which upgrade slots make sense for a vehicle
  DR.upgradeSlots = function (base) {
    const out = ['tires', 'engine', 'tank', 'winch'];
    if (!base.snorkel) out.push('snorkel');
    if (!base.diffLock) out.push('diff');
    return out;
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

  const RAIN_MU = [0.18, 0.2, 0.08, 0.06, 0.12, 0.05, 0.15, 0.0];
  const tW = new V3();

  class Vehicle {
    constructor(spec, world, upgrades) {
      this.base = spec;
      this.world = world;
      this.T = world.T;
      this.up = Object.assign({}, upgrades || {});
      this.spec = DR.buildSpec(spec, this.up);
      this.pos = new V3();
      this.quat = new THREE.Quaternion();
      this.vel = new V3();
      this.angVel = new V3();
      this.prevPos = new V3();
      this.prevQuat = new THREE.Quaternion();
      this.F = new V3();
      this.Tq = new V3();
      this.Ib = new V3();
      this.ext = [];
      this.wheels = [];
      const sp = this.spec;
      for (const ax of sp.axles) {
        const r = ax.r || sp.wheelR;
        for (const side of [1, -1]) {
          this.wheels.push({
            x: (side * (ax.track || sp.track)) / 2,
            y: ax.y !== undefined ? ax.y : sp.mountY,
            z: ax.z,
            r,
            wid: ax.w || sp.wheelW,
            Iw: sp.Iw * (r / sp.wheelR) ** 2,
            steer: ax.steer || 0,
            drive: ax.drive,
            left: side > 0,
            s: sp.restLen,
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
            suck: 0,
            clog: 0,
          });
        }
      }
      this.qlist = [];
      this.reset();
      this.setMass(sp.mass);
    }
    // re-derive the spec after buying an upgrade
    applyUpgrades(up) {
      this.up = Object.assign({}, up);
      const fuelFrac = this.fuel / this.spec.fuelCap;
      this.spec = DR.buildSpec(this.base, this.up);
      this.fuel = Math.min(this.spec.fuelCap, fuelFrac * this.spec.fuelCap);
      if (!this.spec.diffLock) this.diff = false;
      this.setCargo(this.cargo.kind, this.cargo.n);
    }
    reset() {
      const sp = this.spec;
      this.fuel = sp.fuelCap;
      this.damage = 0;
      this.awd = false;
      this.diff = false;
      this.gear = 'A';
      this.cargo = { kind: null, n: 0 };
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
      this.shiftT = 0;
      this.shiftCD = 0;
      this.shifts = 0;
      this.shiftUp = true;
      this.brk = 0;
      this.bump = 0;
      this.lights = false;
      this.towedBy = null;
      this.clog = 0;
    }
    get loaded() {
      return this.cargo.n > 0;
    }
    setMass(m) {
      const [w, h, l] = this.spec.size;
      this.mass = m;
      this.N0 = (m * G) / this.wheels.length;
      this.Ib.set((m / 12) * (h * h + l * l), (m / 12) * (w * w + l * l), (m / 12) * (w * w + h * h)).multiplyScalar(1.1);
    }
    // how many units of a cargo kind fit on this truck
    capacityFor(kind) {
      const sp = this.spec,
        c = DR.CARGO[kind];
      if (!c || !sp.kinds || !sp.kinds.includes(kind)) return 0;
      return Math.floor(sp.cap / c.size);
    }
    setCargo(kind, n) {
      n = kind ? Math.max(0, Math.min(n, this.capacityFor(kind))) : 0;
      this.cargo = { kind: n ? kind : null, n };
      this.setMass(this.spec.mass + (n ? DR.CARGO[kind].mass * n : 0));
    }
    setLoaded(on) {
      this.setCargo(on ? 'logs' : null, on ? 2 : 0);
    }
    place(x, z, yaw) {
      if (this._pv) this._pv.set(0, 0, 0);
      if (this.accL) this.accL.set(0, 0, 0);
      const T = this.T;
      const sp = this.spec;
      this.quat.setFromAxisAngle(new V3(0, 1, 0), yaw);
      let y = Math.max(T.height(x, z), this.world.waterY - 5);
      for (const w of this.wheels) {
        tA.set(w.x, 0, w.z).applyQuaternion(this.quat);
        y = Math.max(y, T.height(x + tA.x, z + tA.z) + w.r + sp.restLen * 0.55 - w.y);
      }
      this.pos.set(x, y + 0.15, z);
      this.vel.set(0, 0, 0);
      this.angVel.set(0, 0, 0);
      for (const w of this.wheels) {
        w.omega = 0;
        w.s = sp.restLen;
        w.prevComp = 0;
        w.suck = 0;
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
    // force from another body (winch rope), applied on this body's next step
    addExternal(f, p) {
      this.ext.push(f.x, f.y, f.z, p.x, p.y, p.z);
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
        m = this.mass;
      const rain = DR.weather ? DR.weather.wet : 0;
      this._dt = dt;
      this.prevPos.copy(this.pos);
      this.prevQuat.copy(this.quat);
      up.set(0, 1, 0).applyQuaternion(this.quat);
      fwd.set(0, 0, 1).applyQuaternion(this.quat);
      left.set(1, 0, 0).applyQuaternion(this.quat);
      this.F.set(0, -G * m, 0);
      this.Tq.set(0, 0, 0);
      for (let i = 0; i < this.ext.length; i += 6) {
        tA.set(this.ext[i], this.ext[i + 1], this.ext[i + 2]);
        tB.set(this.ext[i + 3], this.ext[i + 4], this.ext[i + 5]);
        this.addForce(tA, tB);
      }
      this.ext.length = 0;

      // ---------- controls ----------
      const vF = this.vel.dot(fwd);
      this.speedF = vF;
      const off = !!ctl.off;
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
        const g0 = g;
        // shifts take a moment (the drive is interrupted) and do not hunt back and forth
        if (this.shiftCD <= 0) {
          if (g < 3 && av > gt[g] * sp.top * 0.82) g++;
          else if (g > 0 && av < gt[g - 1] * sp.top * 0.6) g--;
        }
        if (g !== g0) {
          this.shiftT = sp.mass > 5000 ? 0.42 : 0.28;
          this.shiftCD = 1.2;
          this.shifts++;
          this.shiftUp = g > g0;
        }
        this.ag = g;
        top = gt[g] * sp.top;
        mult = DR.lerp(sp.low.mult * 0.85, 1, g / 3);
      }
      this.gearLabel = this.gear === 'A' ? (dir < 0 ? 'R' : 'A' + ((this.ag || 0) + 1)) : this.gear;
      this.shiftT = Math.max(0, this.shiftT - dt);
      this.shiftCD -= dt;
      this.brk = brk;
      const engineOK = !off && this.fuel > 0 && this.flooded < 1;
      this.thr = engineOK ? thr : 0;
      const reeling = !!(this.winch && ctl.reel);

      // ---------- wheel contacts ----------
      let nG = 0;
      for (const w of this.wheels) {
        const r = w.r;
        const mw = this.toWorld([w.x, w.y, w.z], tA);
        const sa = steerAngle * w.steer;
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
          if (w.grounded && w.prevComp > 0.05 && (w.cv || 0) < -1.2) this.topOut = Math.max(this.topOut || 0, -w.cv);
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
        w.cv = cv;
        if (cv > this.bump) this.bump = cv;
        // progressive spring, dampers that resist rebound harder than bump, and a rubber bump
        // stop over the last 15% of travel that also soaks up the hit
        const cr = comp / L;
        let Fs = sp.k * comp * (1 + 0.6 * cr * cr) + sp.c * (cv > 0 ? 0.85 : 1.3) * cv;
        if (cr > 0.85) {
          const into = comp - 0.85 * L;
          Fs += sp.k * 9 * into * (1 + into / (0.15 * L)) + (cv > 0 ? sp.c * 2.2 * cv : 0);
          if (cv > 0.6 && !w.onStop) this.stopHit = Math.max(this.stopHit || 0, cv);
          w.onStop = true;
        } else w.onStop = false;
        if (comp > L) Fs += sp.k * 6 * (comp - L);
        Fs = DR.clamp(Fs, 0, m * G * 3);
        w.N = Fs;
        const cpy = T.height(kx, kz);
        w.cp.set(kx, cpy, kz);
        T.normal(kx, kz, tN);
        tB.copy(mw).addScaledVector(up, -w.s).sub(w.cp);
        const lb = tB.length() || 1;
        w.n.copy(tN).multiplyScalar(0.5).addScaledVector(tB, 0.5 / lb).normalize();
        w.fw.addScaledVector(w.n, -w.fw.dot(w.n)).normalize();
        w.side.crossVectors(w.n, w.fw).normalize();
        this.pointVel(w.cp, tC);
        w.vLong = tC.dot(w.fw);
        w.vLat = tC.dot(w.side);
        w.mat = T.matAt(kx, kz);
        const mp = DR.MATP[w.mat];
        w.water = cpy < W.waterAt(kx, kz) - 0.05;
        const soft = w.mat === DR.MAT.MUD || w.mat === DR.MAT.DEEP;
        let mu = mp.mu * sp.grip;
        if (soft) mu *= sp.mudGrip;
        if (w.water) mu *= 0.88;
        mu *= 1 - rain * RAIN_MU[w.mat];
        mu *= 1 - 0.24 * w.clog;
        // a heavily loaded tyre grips a little less per kilo than a light one
        mu *= DR.clamp(Math.pow(Math.max(Fs, 1) / this.N0, -0.06), 0.9, 1.08);
        w.mu = mu;
        w.depth = T.sinkAt(kx, kz);
        w.kdx = kdx;
      }
      // anti-roll: an axle's compressed side carries a little of the drooped side's load
      for (let a = 0; a < this.wheels.length; a += 2) {
        const L = this.wheels[a],
          R = this.wheels[a + 1];
        if (!L.grounded || !R.grounded) continue;
        const d = (L.comp - R.comp) * sp.k * 0.2;
        L.N = Math.max(0, L.N + d);
        R.N = Math.max(0, R.N - d);
      }
      const nGe = Math.max(1, nG);
      for (const w of this.wheels) {
        if (!w.grounded) continue;
        w.meL = this.effMass(w.cp, w.fw) / nGe;
        w.meS = this.effMass(w.cp, w.side) / nGe;
      }

      // ---------- drivetrain (in wheel surface speed units) ----------
      let nd = 0,
        sumU = 0,
        maxU = 0;
      for (const w of this.wheels) {
        w.driven = w.drive === 'always' || (this.awd && w.drive === 'awd');
        if (w.driven) {
          nd++;
          const a = Math.abs(w.omega * w.r);
          sumU += a;
          if (a > maxU) maxU = a;
        }
      }
      const uAvg = sumU / nd;
      const ratio = (0.75 * uAvg + 0.25 * maxU) / top;
      // torque curve: full pull low down, a peak in the middle, governor cut at the top
      const curve = (1 - DR.smooth(0.86, 1.02, ratio)) * (0.88 + 0.24 * Math.sin(Math.PI * Math.min(1, ratio * 1.05 + 0.1)));
      let Feng = engineOK ? this.thr * sp.engine * mult * curve : 0;
      if (this.shiftT > 0) Feng *= 0.15;
      const dmgF = this.damage / sp.dmgMax;
      if (dmgF >= 1) Feng *= 0.3;
      else if (dmgF > 0.5) Feng *= 1 - 0.45 * DR.smooth(0.5, 1, dmgF);
      // Torque split: locked transfer case between driven axles, each axle has an open
      // differential (force limited by its weakest wheel) unless the diff lock is on.
      const axles = this._axles || (this._axles = []);
      axles.length = 0;
      for (let a = 0; a < this.wheels.length; a += 2) {
        const wl = this.wheels[a],
          wr = this.wheels[a + 1];
        wl.T = wr.T = 0;
        if (!wl.driven) continue;
        const cl = wl.grounded ? wl.mu * wl.N : 0,
          cr = wr.grounded ? wr.mu * wr.N : 0;
        axles.push({ wl, wr, cl, cr, cap: this.diff ? cl + cr : 2 * Math.min(cl, cr), T: 0, sat: false });
      }
      let rem = Feng;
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
      // revs follow the wheels through the gearbox, with some flywheel inertia
      const rpmT = engineOK ? DR.clamp(0.16 + Math.min(ratio, 1.05) * 0.8 + this.thr * 0.12 * (this.shiftT > 0 ? 0.3 : 1), 0, 1.15) : 0;
      this.rpm = DR.approach(this.rpm, rpmT, dt * (rpmT > this.rpm ? 2.4 : 3.6));
      const neutral = !!ctl.neutral;
      const engBrake = this.thr > 0.02 || neutral ? 0 : low ? 2.2 : 0.6;
      const hold = !neutral && this.thr < 0.02 && brk < 0.02 && Math.abs(vF) < 1.0 && !reeling ? (off ? 1 : 0.7) : 0;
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
        let Mg = 0,
          u = 0,
          Fd = 0,
          Bf = 0;
        for (const w of g) {
          Mg += w.Iw / (w.r * w.r);
          u += w.omega * w.r;
          if (w.driven) Fd += w.T;
          Bf += bT / w.r;
        }
        u /= g.length;
        u += (Fd / Mg) * dt;
        if (engBrake && g[0].driven) u /= 1 + engBrake * dt;
        const dB = (Bf / Mg) * dt;
        if (Math.abs(u) <= dB) u = 0;
        else u -= Math.sign(u) * dB;
        let sumF = 0;
        for (const w of g) {
          if (!w.grounded) continue;
          const slip = u - w.vLong;
          const denom = dt * (1 / Mg + 1 / w.meL);
          let fl = (slip / denom) * 0.8;
          let fs = ((-w.vLat * w.meS) / dt) * 0.7;
          const Fmax = w.mu * w.N;
          // at speed a tyre corners through a slip angle: the side force builds with the angle and
          // saturates, so the truck understeers and slides progressively instead of being on rails
          const vl = Math.abs(w.vLong);
          if (vl > 2) {
            const alpha = Math.atan2(Math.abs(w.vLat), vl);
            const curveF = Fmax * Math.tanh(alpha / 0.1) * 1.05;
            const k = DR.smooth(2, 5, vl);
            const cap = DR.lerp(Math.abs(fs), Math.min(Math.abs(fs), curveF), k);
            fs = Math.sign(fs) * cap;
          }
          const mag = Math.hypot(fl, fs);
          if (mag > Fmax) {
            const k = Fmax / mag;
            fl *= k;
            fs *= k;
          }
          w.Flong = fl;
          w.Flat = fs;
          w.slip = slip;
          sumF += fl;
        }
        u -= (sumF * dt) / Mg;
        if (!g.some((w) => w.grounded)) u *= 0.995;
        for (const w of g) w.omega = u / w.r;
      }

      // ---------- apply tyre & suspension forces, deform ground ----------
      let mudWheels = 0,
        clogSum = 0;
      for (const w of this.wheels) {
        clogSum += w.clog;
        if (!w.grounded) {
          w.suck = Math.max(0, w.suck - dt);
          continue;
        }
        const r = w.r;
        const mp = DR.MATP[w.mat];
        const dr = w.depth / r;
        const soft = w.mat === DR.MAT.MUD || w.mat === DR.MAT.DEEP;
        const av = Math.abs(w.vLong);
        // mud suction builds while a tyre sits still in the slop
        if (soft && av < 0.15) w.suck = Math.min(1, w.suck + dt * 0.22 * (dr * 2 + 0.25));
        else w.suck = Math.max(0, w.suck - dt * (0.5 + av));
        // tyres clog with mud when they spin in it, and clean on hard ground or in water
        const sl = Math.abs(w.slip);
        if (soft) w.clog = Math.min(1, w.clog + dt * sp.clogK * (0.05 * Math.min(sl, 4) + 0.008 * av));
        else w.clog = Math.max(0, w.clog - dt * (0.03 * Math.abs(w.omega * r) + 0.01));
        if (w.water) w.clog = Math.max(0, w.clog - dt * 0.35);
        if (sl > 5) w.clog = Math.max(0, w.clog - dt * 0.06 * (sl - 5));
        // rolling resistance + climbing out of the rut + viscous mud drag + suction
        let Frr = w.N * (mp.crr * (1 + rain * 0.4) + 0.16 * dr * dr + (w.water ? 0.03 : 0) + (soft ? 0.1 * dr * av + 0.2 * w.suck : 0));
        Frr = Math.min(Frr, (av * w.meL) / dt) * Math.sign(w.vLong);
        tA.copy(w.n).multiplyScalar(w.N);
        this.addForce(tA, w.cp);
        tA.copy(w.fw).multiplyScalar(w.Flong - Frr).addScaledVector(w.side, w.Flat);
        tB.subVectors(this.pos, w.cp);
        tC.copy(w.cp).addScaledVector(up, tB.dot(up) * 0.42);
        this.addForce(tA, tC);
        if (mp.depth > 0) {
          const area = w.wid * r * 0.75 * sp.area;
          const p = w.N / area / 1000;
          const bear = mp.bear * (1 - rain * 0.3);
          const f = Math.pow(DR.clamp((p - 0.3 * bear) / (3 * bear), 0, 1), 0.7) / (1 + 0.12 * av);
          const dig = sl > 0.6 ? (sl - 0.6) * 0.012 * dt * (mp.depth / 0.36) * (this.thr > 0 ? 1 : 0.3) : 0;
          const moving = av + Math.abs(w.vLat) > 0.08;
          if (moving || dig > 0) {
            const sg = (Math.abs(w.vLong) > 0.05 ? w.vLong : w.omega) >= 0 ? 1 : -1;
            T.deform(w.cp.x, w.cp.z, w.wid * 0.5 + 0.3, mp.depth * f, dig, soft ? 9 : 2, soft ? 0 : 7, w.fw.x * sg, w.fw.z * sg);
          }
          if (soft) mudWheels++;
        }
      }
      this.clog = clogSum / this.wheels.length;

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
        if (soft && vt > 0.1) T.deform(wp.x, wp.z, 0.55, DR.MATP[mat].depth, 0.003, 6, 0, tC.x / vt, tC.z / vt);
      }

      // ---------- water (river and ponds) ----------
      let sub = 0;
      const nf = sp.float.length;
      for (const p of sp.float) {
        const wp = this.toWorld(p, tA);
        const WY = W.waterAt(wp.x, wp.z);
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
      const IY = W.waterAt(intake.x, intake.z);
      if (!off && intake.y < IY - 0.02 && T.height(intake.x, intake.z) < IY) {
        this.flooded = Math.min(2, this.flooded + dt / 1.2);
        if (this.flooded >= 1) this.hurt(9 * dt);
      } else this.flooded = Math.max(0, this.flooded - dt * 0.4);

      // ---------- winch ----------
      if (this.winch) {
        const wc = this.winch;
        const ap = this.toWorld(sp.winch.pt, tA);
        if (wc.veh) wc.veh.toWorld(wc.local, tW);
        else tW.set(wc.x, wc.y, wc.z);
        tB.subVectors(tW, ap);
        const dist = tB.length();
        tB.divideScalar(dist || 1);
        if (reeling && engineOK) wc.len = Math.max(2, wc.len - sp.winch.speed * dt);
        if (dist < wc.len) wc.len = Math.max(2, dist);
        const kr = m * 25,
          cr = m * 4;
        const stretch = dist - wc.len;
        wc.tension = 0;
        if (stretch > 0) {
          let vr = this.pointVel(ap, tC).dot(tB);
          if (wc.veh) vr -= wc.veh.pointVel(tW, tD).dot(tB);
          let Ft = kr * stretch - cr * vr;
          if (kr * stretch > sp.winch.force * 1.05) wc.len = dist - sp.winch.force / kr;
          Ft = DR.clamp(Ft, 0, sp.winch.force);
          wc.tension = Ft;
          tD.copy(tB).multiplyScalar(Ft);
          this.addForce(tD, ap);
          if (wc.veh) {
            tD.multiplyScalar(-1);
            wc.veh.addExternal(tD, tW);
          }
        }
        if (dist > sp.winch.range * 1.6) this.dropWinch(true);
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

      // ---------- what the chassis feels: smoothed acceleration in its own frame (for visuals and sound) ----------
      if (!this.accL) {
        this.accL = new V3();
        this._pv = this.vel.clone();
      }
      tA.subVectors(this.vel, this._pv).divideScalar(dt);
      this._pv.copy(this.vel);
      tA.y += G;
      tA.applyQuaternion(qInv.copy(this.quat).invert());
      tA.y -= G;
      if (tA.lengthSq() > 3600) tA.setLength(60);
      this.accL.lerp(tA, 1 - Math.exp(-dt * 30));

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
      if (W.dynamic) for (const d of W.dynamic) if (d.owner !== this && Math.abs(d.x - this.pos.x) < 14 && Math.abs(d.z - this.pos.z) < 14) list.push(d);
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
          const corr = Math.min(pen, 0.5) * (c.owner ? 0.4 : 0.8);
          this.pos.addScaledVector(n, corr);
          C.addScaledVector(n, corr);
          P.copy(C).addScaledVector(n, -R);
          this.pointVel(P, v);
          let vn = v.dot(n);
          if (c.owner) vn -= c.owner.vel.dot(n);
          if (vn >= 0) continue;
          const me = this.effMass(P, n);
          const j = -(c.owner ? 0.6 : 1.15) * vn * me;
          tF.copy(n).multiplyScalar(j);
          this.impulse(tF, P);
          // push back on the other truck (applied as a force on its next step)
          if (c.owner) {
            tF.multiplyScalar(-1 / (this._dt || 1 / 120));
            c.owner.addExternal(tF, P);
            c.owner.awake = 2;
          }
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

    // world-space OBB used by the other vehicles for collisions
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

    // hook the winch to the best tree, post or other vehicle in range
    attachWinch(others) {
      const sp = this.spec;
      const ap = this.toWorld(sp.winch.pt, new V3());
      const f = new V3(0, 0, 1).applyQuaternion(this.quat);
      const a = this.world.findAnchor(ap.x, ap.y, ap.z, sp.winch.range, f.x, f.z);
      let best = null,
        bd = 1e9;
      if (a) {
        const d = Math.hypot(a.x - ap.x, a.z - ap.z);
        const ahead = ((a.x - ap.x) * f.x + (a.z - ap.z) * f.z) / (d || 1);
        bd = d * (1.6 - ahead * 0.6);
        best = { tree: a };
      }
      for (const o of others || []) {
        if (o === this) continue;
        const half = o.spec.size[2] / 2;
        for (const zz of [half, -half]) {
          const lp = [0, 0.1, zz * 0.98];
          const wp = o.toWorld(lp, new V3());
          const d = wp.distanceTo(ap);
          if (d > sp.winch.range || d < 1) continue;
          const ahead = ((wp.x - ap.x) * f.x + (wp.z - ap.z) * f.z) / (d || 1);
          const score = d * (1.6 - ahead * 0.6) * 0.9;
          if (score < bd) {
            bd = score;
            best = { veh: o, local: lp, wp };
          }
        }
      }
      if (!best) return null;
      if (best.veh) {
        this.winch = { veh: best.veh, local: best.local, len: best.wp.distanceTo(ap), tension: 0 };
        best.veh.towedBy = this;
        return best.veh;
      }
      const t = best.tree;
      const ay = (t.tree ? t.tree.y : t.y + 0.5) + 1.0;
      this.winch = { x: t.x, y: ay, z: t.z, len: ap.distanceTo(new V3(t.x, ay, t.z)), tension: 0, anchor: t };
      return t;
    }
    dropWinch(snapped) {
      if (this.winch && this.winch.veh && this.winch.veh.towedBy === this) this.winch.veh.towedBy = null;
      this.winch = null;
      if (snapped) this.events && this.events.push('rope');
    }
    // world-space winch anchor point (for the rope visual)
    winchAnchor(out) {
      const wc = this.winch;
      if (!wc) return null;
      return wc.veh ? wc.veh.toWorld(wc.local, out) : out.set(wc.x, wc.y, wc.z);
    }
    recover() {
      const y = this.yaw();
      this.quat.setFromAxisAngle(new V3(0, 1, 0), y);
      const h = Math.max(this.T.height(this.pos.x, this.pos.z), this.world.waterAt(this.pos.x, this.pos.z) - 0.3);
      this.pos.y = h + 1.6 + this.spec.wheelR;
      this.vel.set(0, 0, 0);
      this.angVel.set(0, 0, 0);
      this.dropWinch();
      this.prevPos.copy(this.pos);
      this.prevQuat.copy(this.quat);
    }
  }
  DR.Vehicle = Vehicle;
})();
