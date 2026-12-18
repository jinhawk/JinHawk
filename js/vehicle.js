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

  // Six original trucks. Ground sits roughly at the wheel centre minus the radius; body points
  // are in the truck's frame (x left, y up, z forward).
  DR.SPECS = {
    otter: {
      id: 'otter',
      name: 'Otter swamp buggy',
      cvt: true,
      partsNone: ['visor'],
      role: 'Tube-frame buggy on four huge balloon tyres. Floats over bogs and swims across ponds, but skates on wet rock and carries nothing.',
      mass: 950,
      size: [2.3, 1.7, 3.5],
      wheelR: 0.56,
      wheelW: 0.62,
      Iw: 6,
      track: 1.7,
      axles: [
        { z: 1.15, steer: 1, drive: 'awd' },
        { z: -1.15, steer: 0, drive: 'always' },
      ],
      mountY: 0.1,
      restLen: 0.3,
      k: 16000,
      c: 1900,
      maxSteer: 0.6,
      engine: 7200,
      power: 55,
      top: 18,
      low: { mult: 2.0, top: 4.5 },
      revTop: 5,
      brake: 1900,
      grip: 0.94,
      mudGrip: 1.22,
      fuelCap: 45,
      fuelIdle: 0.25,
      fuelLoad: 1.8,
      dmgMax: 220,
      dmgK: 10,
      buoy: 0.95,
      cdA: 1.0,
      winch: { force: 26000, range: 18, speed: 1.4, pt: [0, 0.05, 1.78] },
      intake: [0, 1.15, -1.0],
      exhaust: [-0.42, 0.95, -1.62],
      lightPt: [0, 1.25, 0.45],
      seat: [0.3, 0.75, 0.15],
      chassis: [
        [0.45, -0.08, 1.6], [-0.45, -0.08, 1.6], [0.45, -0.05, -1.6], [-0.45, -0.05, -1.6], [0, -0.12, 0],
        [0.65, 1.45, 0.45], [-0.65, 1.45, 0.45], [0.65, 1.45, -0.75], [-0.65, 1.45, -0.75], [0, 0.35, 1.8], [0, 0.4, -1.75],
      ],
      spheres: [[0, 0.45, 0.85, 0.8], [0, 0.45, -0.75, 0.8]],
      float: [[0.8, 0.0, 1.4], [-0.8, 0.0, 1.4], [0.8, 0.0, -1.4], [-0.8, 0.0, -1.4], [0.7, 0.6, 0], [-0.7, 0.6, 0]],
      cam: { dist: 7.5, h: 1.2 },
      cap: 0,
      kinds: [],
      diffLock: false,
      price: 3800,
      rank: 3,
      bound: 2.7,
    },
    hare: {
      id: 'hare',
      name: 'Hare 4x4',
      roofRack: true,
      role: 'Short-wheelbase 4x4 on coil-sprung live axles: low range, a winch and huge axle articulation. One pallet of crates rides in the back. Open diffs until you fit lockers.',
      mass: 2050,
      size: [1.8, 1.95, 4.15],
      wheelR: 0.394,
      wheelW: 0.29,
      Iw: 7,
      track: 1.408,
      axles: [
        { z: 1.104, y: 0.085, steer: 1, drive: 'awd' },
        { z: -1.249, y: 0.0985, steer: 0, drive: 'always' },
      ],
      mountY: 0.09,
      restLen: 0.4,
      k: 30000,
      c: 3000,
      maxSteer: 0.58,
      engine: 12000,
      power: 85,
      top: 21,
      low: { mult: 2.3, top: 4.8 },
      revTop: 5,
      brake: 2900,
      grip: 1.0,
      mudGrip: 1.0,
      fuelCap: 75,
      fuelIdle: 0.3,
      fuelLoad: 2.3,
      dmgMax: 320,
      dmgK: 12,
      buoy: 0.55,
      cdA: 1.25,
      winch: { force: 36000, range: 24, speed: 1.3, pt: [-0.05, 0.2, 1.86] },
      intake: [-0.62, 0.36, 1.0],
      exhaust: [0.7, -0.27, -1.95],
      lightPt: [0, 0.39, 1.75],
      seat: [0.405, 0.93, -0.44],
      eye: [0.405, 1.2, -0.36],
      barAt: [0, 1.5, 0.46],
      chassis: [
        [0.8, 0.0, 1.85], [-0.8, 0.0, 1.85], [0.42, -0.05, 1.92], [-0.42, -0.05, 1.92],
        [0.78, -0.1, -2.1], [-0.78, -0.1, -2.1], [0, -0.12, -2.2],
        [0.85, -0.14, 0.0], [-0.85, -0.14, 0.0], [0, -0.19, -0.7], [0, -0.15, 0.25],
        [-0.2, -0.22, 1.0], [0, -0.21, -1.15],
        [0.72, 1.45, 0.55], [-0.72, 1.45, 0.55], [0.72, 1.45, -1.95], [-0.72, 1.45, -1.95], [0, 1.88, -0.7],
        [0.88, 0.5, 0], [-0.88, 0.5, 0], [0.88, 0.3, 1.25], [-0.88, 0.3, 1.25], [0.88, 0.35, -1.65], [-0.88, 0.35, -1.65],
      ],
      spheres: [[0, 0.4, 1.15, 0.85], [0, 0.45, -0.05, 0.92], [0, 0.45, -1.3, 0.92]],
      float: [[0.8, -0.1, 1.75], [-0.8, -0.1, 1.75], [0.8, -0.1, -1.95], [-0.8, -0.1, -1.95], [0.8, 0.9, 1.0], [-0.8, 0.9, 1.0], [0.8, 0.9, -1.7], [-0.8, 0.9, -1.7]],
      cam: { dist: 8.4, h: 1.4 },
      cap: 1,
      kinds: ['crates'],
      bed: { y: 0.07, z: -1.33, len: 1.0, w: 0.95 },
      diffLock: false,
      price: 1500,
      rank: 1,
      bound: 3.0,
    },
    badger: {
      id: 'badger',
      name: 'Badger 4x4 truck',
      role: 'Medium 4x4 cargo truck with dropsides. Fast on the roads, carries two pallets of crates, barrels or planks, and has locking diffs.',
      mass: 4200,
      size: [2.3, 2.7, 6.3],
      flexZ: -0.12,
      wheelR: 0.55,
      wheelW: 0.36,
      Iw: 20,
      track: 1.9,
      axles: [
        { z: 2.0, steer: 1, drive: 'awd' },
        { z: -1.6, steer: 0, drive: 'always' },
      ],
      mountY: 0.0,
      restLen: 0.38,
      k: 60000,
      c: 7500,
      maxSteer: 0.55,
      engine: 26000,
      power: 115,
      top: 19,
      low: { mult: 2.1, top: 4.2 },
      revTop: 4.5,
      brake: 6000,
      grip: 1.0,
      mudGrip: 1.03,
      fuelCap: 150,
      fuelIdle: 0.5,
      fuelLoad: 4.2,
      dmgMax: 450,
      dmgK: 17,
      buoy: 0.5,
      cdA: 2.4,
      winch: { force: 75000, range: 22, speed: 1.2, pt: [0, -0.05, 3.25] },
      intake: [-1.02, 1.55, 1.35],
      exhaust: [1.0, 2.35, 0.28],
      lightPt: [0, 0.55, 3.05],
      seat: [0.45, 1.6, 0.8],
      chassis: [
        [0.6, -0.35, 2.95], [-0.6, -0.35, 2.95], [0.6, -0.3, -3.05], [-0.6, -0.3, -3.05],
        [0, -0.45, 2.0], [0, -0.45, -1.6], [0, -0.3, 0.2],
        [1.05, 2.05, 1.5], [-1.05, 2.05, 1.5], [1.05, 2.05, 0.2], [-1.05, 2.05, 0.2], [1.1, 1.3, -3.0], [-1.1, 1.3, -3.0],
        [0, 0.0, 3.2], [0, 0.1, -3.12], [1.12, 0.5, 0], [-1.12, 0.5, 0],
      ],
      spheres: [[0, 0.55, 2.3, 1.1], [0, 0.55, 0.9, 1.1], [0, 0.55, -0.6, 1.1], [0, 0.55, -2.1, 1.1]],
      float: [[1.0, -0.25, 2.9], [-1.0, -0.25, 2.9], [1.0, -0.25, -2.9], [-1.0, -0.25, -2.9], [1.0, 1.2, 1.5], [-1.0, 1.2, 1.5], [1.0, 0.9, -2.6], [-1.0, 0.9, -2.6]],
      cam: { dist: 11, h: 1.9 },
      cap: 2,
      kinds: ['crates', 'barrels', 'planks'],
      bed: { y: 0.6, z: -1.6, len: 2.9, w: 2.05 },
      diffLock: true,
      price: 5200,
      rank: 2,
      bound: 4.0,
    },
    beaver: {
      id: 'beaver',
      name: 'Beaver forestry tractor',
      partsNone: ['front', 'sides'],
      role: 'Four equal giant tyres, four-wheel steering, a dozer blade and the strongest winch in the valley. Slow, but nothing stops it.',
      mass: 7000,
      size: [2.5, 3.1, 5.7],
      wheelR: 0.78,
      wheelW: 0.55,
      Iw: 40,
      track: 2.0,
      axles: [
        { z: 1.55, steer: 1, drive: 'awd' },
        { z: -1.55, steer: -0.6, drive: 'always' },
      ],
      mountY: 0.0,
      restLen: 0.28,
      k: 120000,
      c: 14000,
      maxSteer: 0.5,
      engine: 52000,
      power: 105,
      top: 11,
      low: { mult: 2.4, top: 3.2 },
      revTop: 3.6,
      brake: 12000,
      grip: 1.05,
      mudGrip: 1.2,
      fuelCap: 180,
      fuelIdle: 0.6,
      fuelLoad: 4.8,
      dmgMax: 650,
      dmgK: 16,
      buoy: 0.45,
      cdA: 2.4,
      winch: { force: 140000, range: 28, speed: 1.0, pt: [0, 0.05, 3.0] },
      intake: [0.62, 2.95, 1.25],
      exhaust: [-0.62, 3.1, 1.1],
      lightPt: [0, 2.85, 0.75],
      seat: [0, 2.05, -0.2],
      chassis: [
        [0.6, -0.45, 2.6], [-0.6, -0.45, 2.6], [0.6, -0.4, -2.6], [-0.6, -0.4, -2.6], [0, -0.5, 0],
        [1.1, 3.05, 0.6], [-1.1, 3.05, 0.6], [1.1, 3.05, -0.9], [-1.1, 3.05, -0.9], [0, 0.3, 2.95], [0, 0.3, -2.85], [1.2, 0.6, 0], [-1.2, 0.6, 0],
      ],
      spheres: [[0, 0.7, 1.5, 1.1], [0, 0.9, 0, 1.2], [0, 0.7, -1.5, 1.1]],
      float: [[1.0, -0.2, 2.4], [-1.0, -0.2, 2.4], [1.0, -0.2, -2.4], [-1.0, -0.2, -2.4], [1.0, 1.3, 0.8], [-1.0, 1.3, 0.8], [1.0, 1.3, -1.0], [-1.0, 1.3, -1.0]],
      cam: { dist: 11, h: 2.3 },
      cap: 2,
      kinds: ['crates', 'barrels'],
      bed: { y: 1.02, z: -2.05, len: 1.2, w: 1.8 },
      diffLock: true,
      price: 7800,
      rank: 3,
      bound: 3.4,
    },
    moose: {
      id: 'moose',
      name: 'Moose 6x6 logger',
      role: 'Long-nosed 6x6 timber truck with log bunks and a snorkel. Slow on the climbs when loaded, but it hauls logs, stone and pallets.',
      mass: 9800,
      size: [2.5, 2.9, 8.3],
      flexZ: 0.42,
      wheelR: 0.63,
      wheelW: 0.46,
      Iw: 46,
      track: 2.02,
      axles: [
        { z: 2.9, steer: 1, drive: 'awd' },
        { z: -1.0, steer: 0, drive: 'always' },
        { z: -2.45, steer: 0, drive: 'always' },
      ],
      mountY: 0.0,
      restLen: 0.42,
      k: 105000,
      c: 13000,
      maxSteer: 0.5,
      engine: 60000,
      power: 170,
      top: 16,
      low: { mult: 2.2, top: 3.8 },
      revTop: 4.2,
      brake: 10000,
      grip: 1.0,
      mudGrip: 1.08,
      fuelCap: 240,
      fuelIdle: 0.75,
      fuelLoad: 6.2,
      dmgMax: 650,
      dmgK: 20,
      buoy: 0.5,
      cdA: 3.2,
      winch: { force: 125000, range: 24, speed: 1.0, pt: [0, -0.1, 4.32] },
      intake: [-1.2, 2.6, 1.85],
      exhaust: [1.1, 2.55, 0.35],
      lightPt: [0, 0.75, 4.15],
      seat: [0.5, 1.95, 1.55],
      chassis: [
        [0, -0.5, 2.9], [0, -0.5, -1.0], [0, -0.5, -2.45], [0.55, -0.32, 3.85], [-0.55, -0.32, 3.85],
        [0.55, -0.3, -3.9], [-0.55, -0.3, -3.9], [0, -0.32, 0.9],
        [1.2, 2.35, 2.2], [-1.2, 2.35, 2.2], [1.2, 2.35, 0.6], [-1.2, 2.35, 0.6], [1.2, 1.5, -4.0], [-1.2, 1.5, -4.0],
        [0, -0.1, 4.3], [0, 0.0, -4.15], [1.25, 0.6, 0], [-1.25, 0.6, 0],
      ],
      spheres: [[0, 0.6, 3.3, 1.25], [0, 0.6, 1.7, 1.25], [0, 0.6, 0.1, 1.25], [0, 0.6, -1.5, 1.25], [0, 0.6, -3.1, 1.25]],
      float: [[1.2, -0.3, 3.9], [-1.2, -0.3, 3.9], [1.2, -0.3, -3.9], [-1.2, -0.3, -3.9], [1.2, 1.4, 2.0], [-1.2, 1.4, 2.0], [1.2, 1.0, -3.9], [-1.2, 1.0, -3.9]],
      cam: { dist: 13, h: 2.2 },
      cap: 4,
      long: true,
      kinds: ['logs', 'stone', 'planks', 'barrels', 'crates'],
      bed: { y: 0.6, z: -2.2, len: 4.3, w: 2.3 },
      diffLock: true,
      snorkel: true,
      price: 6500,
      rank: 1,
      bound: 5.3,
    },
    bear: {
      id: 'bear',
      name: 'Bear 8x8 hauler',
      role: 'Long-bonnet 8x8 heavy hauler with twin stacks and a full-length bed. Three bundles of logs, a monster winch, and a thirst to match.',
      mass: 16000,
      size: [2.8, 3.3, 11.2],
      flexZ: 1.32,
      wheelR: 0.74,
      wheelW: 0.56,
      Iw: 78,
      track: 2.2,
      axles: [
        { z: 4.3, steer: 1, drive: 'awd' },
        { z: 2.8, steer: 0.62, drive: 'awd' },
        { z: -2.25, steer: 0, drive: 'always' },
        { z: -3.75, steer: 0, drive: 'always' },
      ],
      mountY: 0.0,
      restLen: 0.46,
      k: 155000,
      c: 19500,
      maxSteer: 0.46,
      engine: 110000,
      power: 280,
      top: 15,
      low: { mult: 2.2, top: 3.6 },
      revTop: 4,
      brake: 17000,
      grip: 1.0,
      mudGrip: 1.1,
      fuelCap: 420,
      fuelIdle: 1.0,
      fuelLoad: 10,
      dmgMax: 950,
      dmgK: 26,
      buoy: 0.5,
      cdA: 4.4,
      winch: { force: 190000, range: 26, speed: 0.9, pt: [0, -0.05, 5.75] },
      intake: [-1.36, 3.35, 2.35],
      exhaust: [1.36, 3.4, 1.55],
      lightPt: [0, 0.95, 5.6],
      seat: [0.55, 2.4, 1.95],
      chassis: [
        [0, -0.62, 4.3], [0, -0.62, 2.8], [0, -0.62, -2.25], [0, -0.62, -3.75], [0.6, -0.35, 5.4], [-0.6, -0.35, 5.4],
        [0.6, -0.35, -5.3], [-0.6, -0.35, -5.3], [0, -0.45, 0.3],
        [1.3, 3.0, 2.8], [-1.3, 3.0, 2.8], [1.3, 3.0, 1.1], [-1.3, 3.0, 1.1], [1.3, 1.6, -5.4], [-1.3, 1.6, -5.4],
        [0, -0.05, 5.8], [0, 0.0, -5.6], [1.38, 0.7, 0], [-1.38, 0.7, 0],
      ],
      spheres: [[0, 0.8, 4.6, 1.38], [0, 0.8, 3.0, 1.38], [0, 0.8, 1.4, 1.38], [0, 0.8, -0.2, 1.38], [0, 0.8, -1.8, 1.38], [0, 0.8, -3.4, 1.38], [0, 0.8, -4.8, 1.3]],
      float: [[1.3, -0.35, 5.3], [-1.3, -0.35, 5.3], [1.3, -0.35, -5.3], [-1.3, -0.35, -5.3], [1.3, 1.7, 2.0], [-1.3, 1.7, 2.0], [1.3, 1.2, -5.2], [-1.3, 1.2, -5.2]],
      cam: { dist: 16.5, h: 2.9 },
      cap: 6,
      long: true,
      kinds: ['logs', 'stone', 'planks', 'barrels', 'crates'],
      bed: { y: 0.86, z: -2.65, len: 6.4, w: 2.5 },
      diffLock: true,
      snorkel: true,
      price: 15000,
      rank: 5,
      bound: 7.0,
    },
  };
  DR.VEHICLE_ORDER = ['otter', 'hare', 'badger', 'beaver', 'moose', 'bear'];

  // Modifications at Khan Bahadar Autos: suspension lift and tyre size change the physics;
  // paint, roof and stripes are looks only
  DR.MODS = {
    lift: { name: 'Suspension lift', levels: ['Stock height', '+5 cm lift', '+10 cm lift'], price: [0, 800, 1700], rank: [1, 1, 2], lift: [0, 0.05, 0.1] },
    size: { name: 'Tyre size', levels: ['Stock size', 'Oversize (+6%)', 'Monster (+12%)'], price: [0, 1200, 2700], rank: [1, 2, 3], scale: [1, 1.06, 1.12] },
  };
  DR.PAINTS = [
    { name: 'Factory', hex: null },
    { name: 'Forest green', hex: 0x4e5d3c },
    { name: 'Desert sand', hex: 0xb59b6a },
    { name: 'Signal red', hex: 0x9c2a22 },
    { name: 'Safari orange', hex: 0xc8641e },
    { name: 'Royal blue', hex: 0x23407a },
    { name: 'Sky blue', hex: 0x5f8fb0 },
    { name: 'Glacier white', hex: 0xd9d8d2 },
    { name: 'Midnight black', hex: 0x1c1d1f },
    { name: 'Olive drab', hex: 0x55542f },
  ];
  DR.ROOFS = [
    { name: 'White', v: null },
    { name: 'Body colour', v: 'body' },
    { name: 'Black', v: 0x1a1b1c },
    { name: 'Sand', v: 0xcbb88f },
  ];
  DR.MOD_PRICE = { paint: 450, roof: 250, stripes: 150, rims: 300 };
  // what each tyre does, for the workshop
  DR.TYRE_INFO = [
    'Quiet on roads, fair everywhere.',
    'Open lugs that clean themselves: better in mud.',
    'Huge lugs: the best in deep mud, skittish on rock and roads.',
    'Wide and smooth: floats on sand, slips on wet rock.',
    'Soft sticky rubber: climbs rock and ledges, clogs in mud.',
  ];
  DR.RIMS = [
    { name: 'Stock', hex: null },
    { name: 'Gloss black', hex: 0x0e0e0e },
    { name: 'Steel', hex: 0x74787a },
    { name: 'Bronze', hex: 0x7a5a2c },
    { name: 'White', hex: 0xd8d8d4 },
    { name: 'Red', hex: 0x8a1c14 },
  ];
  // bolt-on equipment: one-off fits
  DR.EQUIP = {
    skid: { name: 'Skid plates', price: 650, rank: 1, info: 'Steel under the belly: slides over rock and takes the hits.' },
    lightbar: { name: 'Roof light bar', price: 500, rank: 1, info: 'Night turns to day: far brighter, wider headlights.' },
    crawl: { name: 'Crawler gears', price: 900, rank: 2, info: 'A deeper low range: more pull, slower crawl.' },
    ctis: { name: 'Air-down kit', price: 1200, rank: 2, info: 'Drop the tyre pressure from the dash: floats in mud and sand, slower on roads.' },
  };

  // Bolt-on parts fitted at Khan Bahadar Autos, one per slot. Each shows on the truck and can change
  // its weight (kg on the Hare, scaled with the truck), how much of a knock it soaks up on one side
  // (protect: share of the damage taken away), and how many supplies it can carry. Bought parts stay
  // with the truck and can be swapped back at no cost.
  DR.PARTS = {
    front: {
      name: 'Front',
      icon: 'front',
      items: [
        { id: 'stock', name: 'Stock bumper', price: 0, info: 'The bumper the truck left the factory with.' },
        { id: 'steel', name: 'Steel bumper', price: 900, rank: 1, kg: 45, protect: { front: 0.3 }, info: 'Plate-steel bumper with recovery shackles. Shrugs off knocks that would fold the stock one.' },
        { id: 'bullbar', name: 'Bullbar bumper', price: 1600, rank: 2, kg: 75, protect: { front: 0.5, belly: 0.1 }, slots: 1, info: 'A heavy tubular bullbar with an under-guard and a cradle for one supply. Takes trees and rocks head on.' },
      ],
    },
    visor: {
      name: 'Sunvisor',
      icon: 'visor',
      items: [
        { id: 'none', name: 'No visor', price: 0, info: 'Bare windscreen.' },
        { id: 'visor', name: 'Sunvisor', price: 250, rank: 1, kg: 6, info: 'Keeps the low sun and the rain off the windscreen.' },
        { id: 'lamps', name: 'Sunvisor with lamps', price: 650, rank: 2, kg: 10, lamps: true, info: 'A visor with four spot lamps built in: lights up the trail well ahead at night.' },
      ],
    },
    roof: {
      name: 'Roof',
      icon: 'roof',
      items: [
        { id: 'none', name: 'Bare roof', price: 0, info: 'Nothing up top: the lowest centre of gravity.' },
        { id: 'rack', name: 'Roof rack', price: 700, rank: 1, kg: 35, slots: 4, high: 1, info: 'A steel ladder rack for four supplies. Weight up high makes the truck roll a little more.' },
        { id: 'expedition', name: 'Expedition rack', price: 1500, rank: 2, kg: 60, slots: 6, high: 1.6, info: 'A full-length caged rack with side rails, for six supplies on long runs.' },
      ],
    },
    rear: {
      name: 'Rear',
      icon: 'rear',
      items: [
        { id: 'stock', name: 'Stock rear', price: 0, info: 'The factory tailgate.' },
        { id: 'cans', name: 'Jerrycan carrier', price: 500, rank: 1, kg: 18, slots: 2, protect: { rear: 0.15 }, info: 'Swing-out holders for two supplies on the back corners.' },
        { id: 'ladder', name: 'Ladder and rear bar', price: 850, rank: 2, kg: 40, slots: 1, protect: { rear: 0.35 }, info: 'A tubular rear bar with a roof ladder and one supply mount. Guards the back when you reverse into things.' },
      ],
    },
    sides: {
      name: 'Sides',
      icon: 'sides',
      items: [
        { id: 'none', name: 'No sliders', price: 0, info: 'The sills take whatever they hit.' },
        { id: 'steps', name: 'Side steps', price: 300, rank: 1, kg: 14, protect: { side: 0.1 }, info: 'Steps under the doors: a little protection for the sills.' },
        { id: 'sliders', name: 'Rock sliders', price: 850, rank: 2, kg: 38, protect: { side: 0.4, belly: 0.15 }, info: 'Tube sliders bolted to the frame: rocks and stumps slide along the steel, not the body.' },
      ],
    },
    flaps: {
      name: 'Mud flaps',
      icon: 'flaps',
      items: [
        { id: 'none', name: 'No mud flaps', price: 0, info: 'Mud goes where the tyres throw it.' },
        { id: 'flaps', name: 'Mud flaps', price: 200, rank: 1, kg: 5, mudK: 0.7, info: 'Rubber flaps behind the wheels: far less mud plastered up the body.' },
      ],
    },
    susp: {
      name: 'Suspension',
      icon: 'susp',
      items: [
        { id: 'stock', name: 'Stock suspension', price: 0, info: 'Factory springs and dampers.' },
        { id: 'travel', name: 'Long-travel kit', price: 1400, rank: 2, kg: 20, travel: 1.25, k: 0.85, arb: 0.45, info: 'Longer, softer springs and long dampers: the axles flex much further and the tyres stay on the ground over ruts and rocks. Rolls more on side slopes.' },
        { id: 'heavy', name: 'Heavy-duty springs', price: 1100, rank: 1, kg: 25, travel: 0.95, k: 1.3, arb: 1.4, info: 'Stiff springs for heavy loads: sits level with a full bed, flexes less.' },
      ],
    },
    rims: {
      name: 'Rims',
      icon: 'rims',
      items: [
        { id: 'stock', name: 'Stock rims', price: 0, info: 'The factory wheels.' },
        { id: 'steel', name: 'Modular steel', price: 400, rank: 1, kg: 8, style: 'steel', info: 'Pressed steel wheels with round holes: tough and easy to beat straight.' },
        { id: 'beadlock', name: 'Beadlock', price: 1100, rank: 2, kg: 16, style: 'beadlock', bead: true, info: 'A bolted ring clamps the tyre to the rim, so it stays on at very low pressure: the air-down kit works even better.' },
        { id: 'spoke', name: 'Five-spoke alloy', price: 700, rank: 1, kg: 0, style: 'spoke', info: 'Light alloy wheels with five broad spokes.' },
      ],
    },
  };
  // supplies ride in the slots that parts add (two fit behind the seats of any truck)
  DR.SLOT_BASE = 2;
  DR.SUPPLY = {
    fuel: { name: 'Fuel can', price: 40, info: 'Diesel in a jerrycan: tops up the tank anywhere.' },
    repair: { name: 'Repair kit', price: 120, info: 'Tools and spares: fixes a quarter of the damage, anywhere.' },
    boards: { name: 'Recovery boards', price: 80, info: 'Traction boards: when stuck, slide them under the tyres for a few seconds of grip.' },
  };
  // the parts a truck can take in a slot: no bumpers in front of the Beaver's blade, no visor on
  // the open buggy; the Hare's own roof rack comes with it
  DR.partsFor = function (base, cat) {
    const C = DR.PARTS[cat];
    if (base.partsNone && base.partsNone.includes(cat)) return [C.items[0]];
    if (cat === 'roof' && base.roofRack)
      return C.items
        .filter((i) => i.id !== 'rack')
        .map((i) =>
          i.id === 'none'
            ? Object.assign({}, i, { name: 'Stock roof rack', slots: 4, high: 1, info: 'The rack the truck came with: room for four supplies among its own crates and cans.' })
            : Object.assign({}, i, { kg: 25, info: 'Builds the stock rack up into a full cage with two lamps: room for six supplies.' })
        );
    return C.items;
  };
  DR.partOf = function (base, up, cat) {
    const items = DR.partsFor(base, cat),
      id = up && up.parts && up.parts[cat];
    return items.find((i) => i.id === id) || items[0];
  };

  // Upgrades fitted at the garage
  DR.UPGRADES = {
    tires: { name: 'Tyres', levels: ['All-terrain', 'Mud-terrain', 'Extreme mud', 'Sand paddle', 'Rock crawler'], price: [0, 900, 2200, 1400, 1800], rank: [1, 1, 3, 2, 2] },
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
      sp.rockGrip = 0.92;
    } else if (up.tires === 3) {
      // sand paddles: wide, smooth, low pressure
      sp.sandGrip = 1.32;
      sp.mudGrip *= 1.04;
      sp.grip *= 0.95;
      sp.rockGrip = 0.9;
      sp.area = 1.25;
      sp.clogK = 0.8;
    } else if (up.tires === 4) {
      // rock crawlers: soft compound, sticky on stone, packs up in mud
      sp.rockGrip = 1.25;
      sp.grip *= 1.04;
      sp.clogK = 1.25;
    }
    if (up.tires) {
      sp.tyreType = ['at', 'mt', 'mt', 'ball', 'at'][up.tires];
      sp.tyreStyle = [0, 1, 2, 'ball', 0][up.tires];
    }
    if (up.skid) sp.skid = true;
    if (up.lightbar) sp.lightbar = true;
    if (up.crawl && sp.low) {
      sp.low.mult *= 1.35;
      sp.low.top *= 0.8;
    }
    if (up.ctis) sp.ctis = true;
    if (up.engine) {
      sp.engine *= up.engine === 2 ? 1.32 : 1.16;
      if (sp.power) sp.power *= up.engine === 2 ? 1.32 : 1.16;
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
    // lift kit: longer springs raise the body (more clearance, a higher centre of mass)
    const lift = up.lift ? DR.MODS.lift.lift[up.lift] || 0 : 0;
    if (lift) {
      sp.mountY = (sp.mountY || 0) + lift;
      for (const a of sp.axles) if (a.y !== undefined) a.y += lift;
      sp.restLen += lift * 0.6;
      for (const c of sp.chassis) if (c[1] > 1.0) c[1] += lift;
    }
    // bigger tyres: taller sidewalls over the same wheels, a wider footprint in the mud
    const ts = up.size ? DR.MODS.size.scale[up.size] || 1 : 1;
    if (ts !== 1) {
      sp.wheelR *= ts;
      for (const a of sp.axles) if (a.r) a.r *= ts;
      sp.Iw *= ts * ts;
      sp.area *= ts;
      sp.mudGrip *= 1 + (ts - 1) * 0.8;
      sp.top *= ts;
    }
    // bolt-on parts: weight (scaled to the truck), protection, supply slots, suspension kits
    const scale = DR.clamp(base.mass / 2050, 0.5, 4);
    sp.protect = { front: 0, rear: 0, side: 0, belly: up.skid ? 0.45 : 0 };
    sp.slots = DR.SLOT_BASE;
    sp.parts = {};
    sp.mudK = 1;
    sp.arb = 0.2;
    let high = 0;
    for (const cat in DR.PARTS) {
      const it = DR.partOf(base, up, cat);
      sp.parts[cat] = it.id;
      if (it.kg) sp.mass += it.kg * scale;
      if (it.slots) sp.slots += it.slots;
      if (it.high) high += it.high * it.kg * scale;
      if (it.protect) for (const d in it.protect) sp.protect[d] = Math.min(0.75, sp.protect[d] + it.protect[d]);
      if (it.mudK) sp.mudK *= it.mudK;
      if (it.lamps) sp.visorLamps = true;
      if (it.style) sp.rimStyle = it.style;
      if (it.bead) sp.beadlock = true;
      if (it.travel) {
        sp.restLen *= it.travel;
        sp.k *= it.k;
        sp.c *= Math.sqrt(it.k);
        sp.arb *= it.arb;
      }
    }
    // a loaded roof rack lifts the centre of mass a little: the truck leans more in corners
    sp.comLift = high / sp.mass;
    const look = {};
    if (up.paint) look.paint = DR.PAINTS[up.paint] ? DR.PAINTS[up.paint].hex : null;
    if (up.roof !== undefined && DR.ROOFS[up.roof]) look.roof = DR.ROOFS[up.roof].v;
    if (up.stripes === 0) look.stripes = false;
    if (up.rims && DR.RIMS[up.rims]) look.rimCol = DR.RIMS[up.rims].hex;
    sp.mods = { look };
    return sp;
  };
  // which upgrade slots make sense for a vehicle
  DR.upgradeSlots = function (base) {
    const out = ['engine', 'tank', 'winch'];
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

  const RAIN_MU = [0.18, 0.2, 0.08, 0.06, 0.12, 0.05, 0.15, 0.0, -0.05, 0.2];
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
            // behind the point where a long ladder frame twists
            rear: sp.flexZ !== undefined && ax.z < sp.flexZ,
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
      this.flexKt = undefined;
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
      this.twist = 0;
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
      // weight carried high (a loaded roof rack) acts above the centre of mass: more lean when tilted
      if (sp.comLift) {
        tE.set(0, sp.comLift, 0).applyQuaternion(this.quat);
        tF.set(0, -G * m, 0);
        this.Tq.add(tE.cross(tF));
      }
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
      // working the wheel side to side in the slop lets the tyre shoulders find fresh grip
      const sv0 = this.steerVal || 0;
      this.steerVal = DR.approach(this.steerVal, ctl.steer, (Math.abs(ctl.steer) < Math.abs(this.steerVal) ? 3.2 : 2.2) * dt);
      this.wiggle = DR.approach(this.wiggle || 0, DR.clamp((Math.abs(this.steerVal - sv0) / dt) * 0.35, 0, 1), dt * 1.5);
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
      } else if (sp.cvt) {
        // belt CVT: the ratio slides with road speed, so there are no shifts and no gaps in the pull
        this.ag = 0;
        top = sp.top * (this.airDown ? 0.72 : 1);
        mult = DR.lerp(sp.low.mult * 0.85, 1, DR.smooth(0, 0.75, Math.abs(vF) / sp.top));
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
        top = gt[g] * sp.top * (this.airDown ? 0.72 : 1);
        mult = DR.lerp(sp.low.mult * 0.85, 1, g / 3);
      }
      this.gearLabel = this.gear === 'A' ? (dir < 0 ? 'R' : sp.cvt ? 'A' : 'A' + ((this.ag || 0) + 1)) : this.gear;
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
        if (w.rear) sc += this.twist * w.x;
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
        if (soft) mu *= sp.mudGrip * (1 + 0.12 * (this.wiggle || 0));
        if (w.mat === DR.MAT.SAND) mu *= (sp.sandGrip || 1) * (this.airDown ? 1.22 : 1);
        else if (w.mat === DR.MAT.ROCK || w.mat === DR.MAT.REDROCK || w.mat === DR.MAT.GRAVEL) mu *= sp.rockGrip || 1;
        if (this.airDown && soft) mu *= (this.spec.beadlock ? 1.13 : 1.08);
        if (w.water) mu *= 0.88;
        // recovery boards under the tyres: a few metres of firm footing
        if (this.boardT > 0 && w.driven) mu = Math.max(mu, 0.95 * sp.grip) * 1.35;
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
        const d = (L.comp - R.comp) * sp.k * (sp.arb !== undefined ? sp.arb : 0.2);
        L.N = Math.max(0, L.N + d);
        R.N = Math.max(0, R.N - d);
      }
      // frame flex: a long ladder frame is a torsion spring between the front and rear axles.
      // When the axles cross (one front wheel up, the opposite rear wheel up) the rear of the
      // frame twists after its axle, which evens out the wheel loads and keeps all the tyres
      // pulling. Plain body roll twists nothing: each axle then carries its share of the moment.
      if (sp.flexZ !== undefined) {
        if (this.flexKt === undefined) {
          let nr = 0;
          for (const ax of sp.axles) if (ax.z < sp.flexZ) nr++;
          this.flexShare = nr / sp.axles.length;
          this.flexKt = 3 * sp.k * (sp.track / 2) ** 2 * nr;
        }
        let Mf = 0,
          Mr = 0;
        for (const w of this.wheels) {
          if (!w.grounded) continue;
          if (w.rear) Mr += w.N * w.x;
          else Mf += w.N * w.x;
        }
        const tw = DR.clamp((Mr * (1 - this.flexShare) - Mf * this.flexShare) / this.flexKt, -0.09, 0.09);
        this.twist += (tw - this.twist) * Math.min(1, dt * 18);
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
      // the engine can only deliver so much power: pulling force falls off as the wheels speed up,
      // so heavy trucks crawl up long grades instead of charging them
      const Pw = (sp.power || (sp.engine * sp.top) / 5600) * 1000;
      Feng = Math.min(Feng, (engineOK ? this.thr : 0) * (Pw / Math.max(1.2, uAvg)));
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
      let rpmT = engineOK ? DR.clamp(0.16 + Math.min(ratio, 1.05) * 0.8 + this.thr * 0.12 * (this.shiftT > 0 ? 0.3 : 1), 0, 1.15) : 0;
      // a CVT holds the engine up in its power band as soon as the throttle opens
      if (sp.cvt && engineOK) rpmT = Math.max(rpmT, 0.16 + this.thr * (0.52 + 0.3 * Math.min(ratio, 1)));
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
        let Frr = w.N * (mp.crr * (1 + rain * 0.4) * (this.airDown && !soft && w.mat !== DR.MAT.SAND ? 1.6 : 1) + 0.16 * dr * dr + (w.water ? 0.03 : 0) + (soft ? 0.1 * dr * av + 0.2 * w.suck : 0));
        Frr = Math.min(Frr, (av * w.meL) / dt) * Math.sign(w.vLong);
        tA.copy(w.n).multiplyScalar(w.N);
        this.addForce(tA, w.cp);
        tA.copy(w.fw).multiplyScalar(w.Flong - Frr).addScaledVector(w.side, w.Flat);
        tB.subVectors(this.pos, w.cp);
        tC.copy(w.cp).addScaledVector(up, tB.dot(up) * 0.42);
        this.addForce(tA, tC);
        if (mp.depth > 0) {
          const area = w.wid * r * 0.75 * sp.area * (this.airDown ? 1.32 : 1);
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
        const muC = soft ? 0.55 : sp.skid ? 0.32 : 0.5;
        tD.copy(tN).multiplyScalar(Fn);
        if (vt > 1e-4) tD.addScaledVector(tC, -Math.min(muC * Fn, (vt * m) / 6 / dt) / vt);
        this.addForce(tD, wp);
        if (p[1] < 0.2) this.belly++;
        if (-vn > 5.5) {
          const belly = p[1] < 0.2;
          this.hurt((-vn - 5.5) * (sp.skid && belly ? 1.2 : 3.5), belly ? 'belly' : p[2] > sp.size[2] * 0.3 ? 'front' : p[2] < -sp.size[2] * 0.3 ? 'rear' : 'side');
          this.dent(p, tN, -vn - 5.5, true);
        }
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

      // ---------- tow strap ----------
      // a stretchy strap between two recovery points: slack until it straightens, then it pulls
      // both trucks together; a hard snatch breaks it
      if (this.tow) {
        const tw = this.tow;
        const ap = this.toWorld(tw.a, tA);
        tw.veh.toWorld(tw.b, tW);
        tB.subVectors(tW, ap);
        const dist = tB.length();
        tB.divideScalar(dist || 1);
        const stretch = dist - tw.len;
        tw.tension = 0;
        if (stretch > 0) {
          // a recovery strap stretches like a bungee: springy and well damped, scaled to the pair
          const m2 = tw.veh.mass,
            mr = (m * m2) / (m + m2);
          const kr = mr * 14,
            cr = mr * 4.5;
          const vr = this.pointVel(ap, tC).dot(tB) - tw.veh.pointVel(tW, tD).dot(tB);
          const Ft = Math.max(0, kr * stretch - cr * vr);
          tw.tension = Ft;
          if (Ft > tw.max) {
            this.dropTow(true);
          } else {
            tD.copy(tB).multiplyScalar(Ft);
            this.addForce(tD, ap);
            tD.multiplyScalar(-1);
            tw.veh.addExternal(tD, tW);
          }
        }
        if (this.tow && dist > tw.len + 6) this.dropTow(true);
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
      if (this.boardT > 0) {
        this.boardD = (this.boardD || 0) + Math.abs(vF) * dt;
        this.boardT = this.boardD > 4.5 ? 0 : this.boardT - dt;
      }
      if (mudWheels) this.mud = Math.min(1, this.mud + dt * 0.012 * mudWheels * Math.min(3, Math.abs(vF) + 0.3 * Math.abs(this.wheels[0].slip)));
      if (this.submerged > 0.05) this.mud = Math.max(0, this.mud - dt * 0.08 * this.submerged);
    }

    // Remember where the body was hit, in the truck's own frame, for the model to dent:
    // p the contact point (world, or a local [x,y,z] when local), n pointing into the truck.
    dent(p, n, k, local) {
      if (!this.dents) this.dents = [];
      if (this.dents.length > 16 || k < 0.3) return;
      qInv.copy(this.quat).invert();
      const lp = local ? new V3(p[0], p[1], p[2]) : new V3().subVectors(p, this.pos).applyQuaternion(qInv);
      const ln = new V3().copy(n).applyQuaternion(qInv).normalize();
      this.dents.push({ p: lp, n: ln, k: Math.min(3, k) });
    }
    // dir: which side took the knock, so bumpers, sliders and skid plates can soak some of it up
    hurt(amount, dir) {
      const pr = dir && this.spec.protect ? this.spec.protect[dir] || 0 : 0;
      this.damage = Math.min(this.spec.dmgMax, this.damage + amount * (1 - pr));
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
          // a fence, crate, drum, post or sapling gives way if the truck comes in hard enough:
          // it is smashed, and the truck loses only the momentum it hands over
          if (c.dest) {
            if (c.dest.broken) continue;
            tF.copy(C).addScaledVector(n, -R);
            this.pointVel(tF, v);
            const vn0 = v.dot(n);
            if (vn0 < 0 && this.mass * -vn0 > c.dest.str) {
              W.breakProp(c.dest, this.vel);
              this.vel.addScaledVector(n, (-vn0 * c.dest.m) / (c.dest.m + this.mass));
              this.bump = Math.max(this.bump || 0, 0.8);
              continue;
            }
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
            if (-vn > 2.6) c.owner.dent(P, tE.copy(n).negate(), (-vn - 2.6) * 0.8);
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
            // which side was hit: the contact normal in the truck's own frame
            qInv.copy(this.quat).invert();
            tE.copy(n).applyQuaternion(qInv);
            const dir = tE.z < -0.6 ? 'front' : tE.z > 0.6 ? 'rear' : 'side';
            this.hurt((-vn - 2.2) * sp.dmgK, dir);
            this.impact = Math.max(this.impact, -vn);
            this.dent(P, n, -vn - 2.2);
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
    // recovery points front and back, on the bumpers
    towPoints() {
      const sp = this.spec;
      const zf = sp.winch.pt[2],
        zr = -sp.size[2] / 2 - 0.05;
      return [
        [0, Math.max(-0.1, sp.winch.pt[1]), zf],
        [0, (sp.hitchY !== undefined ? sp.hitchY : -0.05), zr],
      ];
    }
    // hook a tow strap between the nearest pair of recovery points within reach
    attachTow(others) {
      let best = null,
        bd = 9;
      const pa = this.towPoints().map((p) => ({ p, w: this.toWorld(p, new V3()) }));
      for (const o of others || []) {
        if (o === this || o.towedBy) continue;
        for (const q of o.towPoints()) {
          const wq = o.toWorld(q, new V3());
          for (const a of pa) {
            const d = a.w.distanceTo(wq);
            if (d < bd) {
              bd = d;
              best = { veh: o, a: a.p, b: q };
            }
          }
        }
      }
      if (!best) return null;
      // strap length: the gap plus a little slack; it breaks at about three times the lighter truck's weight
      const m2 = Math.min(this.mass, best.veh.mass);
      this.tow = { veh: best.veh, a: best.a, b: best.b, len: Math.max(2.5, bd + 0.6), tension: 0, max: m2 * G * 3.6 };
      best.veh.towedBy = this;
      best.veh.awake = 1;
      return best.veh;
    }
    dropTow(snapped) {
      if (this.tow && this.tow.veh.towedBy === this) this.tow.veh.towedBy = null;
      this.tow = null;
      if (snapped) this.events && this.events.push('strap');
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
      this.dropTow();
      this.prevPos.copy(this.pos);
      this.prevQuat.copy(this.quat);
    }
  }
  DR.Vehicle = Vehicle;
})();
