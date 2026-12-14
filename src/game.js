import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

{
const $ = s => document.getElementById(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem('arrowcube.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('arrowcube.' + k, JSON.stringify(v)); } catch (e) {} }
};

/* ---------------- random ---------------- */
function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- cube surface grid (doubled integer coords) ---------------- */
const AX = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const add = (a, b, k = 1) => [a[0] + b[0]*k, a[1] + b[1]*k, a[2] + b[2]*k];
const neg = a => [-a[0], -a[1], -a[2]];
const K = a => a.join(',');

function buildGrid(N) {
  const cells = new Map();
  for (const n of AX) {
    const tans = AX.filter(t => dot(t, n) === 0);
    const [t1, t2] = tans.filter(t => t[0] + t[1] + t[2] > 0);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const c2 = add(add(n.map(x => x * N), t1, 2*i - N + 1), t2, 2*j - N + 1);
      cells.set(K(c2), { key: K(c2), c2, n, tans });
    }
  }
  return cells;
}
function step(cells, N, cell, d) {
  const p = add(cell.c2, d, 2);
  if (Math.abs(dot(p, d)) <= N - 1) return { cell: cells.get(K(p)), dir: d };
  return { cell: cells.get(K(add(add(cell.c2, d), cell.n, -1))), dir: neg(cell.n) };
}
function rayKeys(N, cell, d) {
  const out = []; let p = add(cell.c2, d, 2);
  while (Math.abs(dot(p, d)) <= N - 1) { out.push(K(p)); p = add(p, d, 2); }
  return out;
}

/* Each new arrow's exit ray must be clear of every arrow placed before it,
   so removing arrows in reverse placement order always works: solvable by construction. */
function generate(N, maxLen, seed) {
  const R = rng(seed);
  const cells = buildGrid(N);
  const occ = new Map();
  const arrows = [];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const keys = [...cells.keys()];
  let placed = true, passes = 0;
  while (placed && passes++ < 10) {
    placed = false;
    for (const k of shuffle(keys.slice())) {
      if (occ.has(k)) continue;
      const head = cells.get(k);
      for (const d of shuffle(head.tans.slice())) {
        const ray = rayKeys(N, head, d);
        if (ray.some(r => occ.has(r))) continue;
        const raySet = new Set(ray);
        const target = 2 + Math.floor(Math.pow(R(), 0.55) * (maxLen - 1));
        const path = [head], own = new Set([k]);
        let cur = head, dir = neg(d);
        while (path.length < target) {
          const perp = shuffle(cur.tans.filter(t => dot(t, dir) === 0));
          const choices = path.length === 1 ? [dir] : (R() < 0.55 ? [dir, ...perp] : [...perp, dir]);
          let moved = false;
          for (const c of choices) {
            const s = step(cells, N, cur, c), nk = s.cell.key;
            if (occ.has(nk) || own.has(nk) || raySet.has(nk)) continue;
            let touch = false;
            for (const t of s.cell.tans) { const nb = step(cells, N, s.cell, t).cell.key; if (nb !== cur.key && own.has(nb)) { touch = true; break; } }
            if (touch) continue;
            path.push(s.cell); own.add(nk); cur = s.cell; dir = s.dir; moved = true; break;
          }
          if (!moved) break;
        }
        if (path.length < 2) continue;
        const id = arrows.length;
        for (const c of path) occ.set(c.key, id);
        arrows.push({ id, cells: path.slice().reverse(), dir: d, head });
        placed = true;
        break;
      }
    }
  }
  return { cells, arrows, fill: occ.size / cells.size };
}

/* ---------------- themes ---------------- */
const THEMES = [
  { top: '#2b78b8', bot: '#061529', glow: '#5fb4ff', cube: 0xf3f7fc },
  { top: '#14897f', bot: '#03201f', glow: '#6ff0d8', cube: 0xf4fbf9 },
  { top: '#c0485a', bot: '#2a0716', glow: '#ff9a7a', cube: 0xfff6f3 },
  { top: '#3c4fb8', bot: '#0a0d2e', glow: '#9fb0ff', cube: 0xf4f5ff },
  { top: '#d0812c', bot: '#2b1204', glow: '#ffd27a', cube: 0xfffaf2 },
];

/* ---------------- renderer / scene ---------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(devicePixelRatio, 2);
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;

const bgCanvas = document.createElement('canvas'); bgCanvas.width = 64; bgCanvas.height = 512;
const bgTex = new THREE.CanvasTexture(bgCanvas); bgTex.colorSpace = THREE.SRGBColorSpace;
scene.background = bgTex;
function paintBg(th) {
  const g = bgCanvas.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, th.bot); gr.addColorStop(0.42, th.top); gr.addColorStop(1, th.bot);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 512);
  bgTex.needsUpdate = true;
  document.body.style.background = th.bot;
}

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 500);
scene.add(camera);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.rotateSpeed = 0.85;

const hemi = new THREE.HemisphereLight(0xe8f4ff, 0x1d3550, 0.55);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff3e0, 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 5;
camera.add(sun);
const sunTarget = new THREE.Object3D();
scene.add(sunTarget);
sun.target = sunTarget;
const rim = new THREE.DirectionalLight(0x8fd3ff, 1.4);
camera.add(rim);
const glowLight = new THREE.PointLight(0xffffff, 0, 30, 1.5); // flashes on exits / win
scene.add(glowLight);

/* post-processing: bloom only catches the hot (> threshold) sparks, flashes and rings */
const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(DPR, 1.5));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.8, 0.5, 1.7);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// soft floor shadow
const floorTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,6,18,0.6)'); gr.addColorStop(0.5, 'rgba(0,6,18,0.25)'); gr.addColorStop(1, 'rgba(0,6,18,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();
const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

// drifting background blocks
const BGN = 70;
const bgBlocks = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, transparent: true, opacity: 0.16, depthWrite: false }), BGN);
bgBlocks.frustumCulled = false;
scene.add(bgBlocks);
const bgData = Array.from({ length: BGN }, () => {
  const v = new THREE.Vector3().randomDirection();
  return { dir: v, r: 0.55 + Math.random() * 0.6, s: 0.25 + Math.random() * 0.9, spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).subScalar(0.5), ph: Math.random() * 6 };
});

const root = new THREE.Group();   // bob / shake / wobble / spin
scene.add(root);

/* ---------------- boxy arrow geometry ---------------- */
const W = 0.3, H = 0.22, LIFT = H / 2 + 0.012;
function shadeByNormal(geo) {
  const n = geo.attributes.normal, col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const z = n.getZ(i), y = n.getY(i);
    const v = z > 0.5 ? 1.0 : z < -0.5 ? 0.5 : (y > 0.5 ? 0.9 : 0.74);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
const blockGeo = shadeByNormal(new THREE.BoxGeometry(W, 1, H));        // segments: scaled in y
const jointGeo = shadeByNormal(new RoundedBoxGeometry(W, W, H, 2, 0.03));
const headGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.36, -0.04); s.lineTo(0.36, -0.04); s.lineTo(0, 0.5); s.lineTo(-0.36, -0.04);
  const g = new THREE.ExtrudeGeometry(s, { depth: H - 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.025, bevelSegments: 2 });
  g.translate(0, 0, -(H - 0.04) / 2);
  g.computeVertexNormals();
  return shadeByNormal(g);
})();
const arrowMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.38, metalness: 0.0, clearcoat: 0.7, clearcoatRoughness: 0.2 });
const PALETTE = ['#ff4b55', '#ffb000', '#14c3b0', '#2f7bff', '#ff4ea0', '#6fcf2b', '#ff7a2e', '#8a6bff'].map(c => new THREE.Color(c));
const RED = new THREE.Color('#ff1f1f'), WHITE = new THREE.Color('#ffffff');

/* ---------------- particles: glowing sparks + lit debris ---------------- */
function makePool(max, geo, mat) {
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const list = [];
  for (let i = 0; i < max; i++) { list.push({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: 0, g: 9, drag: 0.8 }); mesh.setColorAt(i, WHITE); mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); }
  scene.add(mesh);
  return { mesh, list, cur: 0, max };
}
const sparks = makePool(700, new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
const debris = makePool(500, new RoundedBoxGeometry(1, 1, 1, 1, 0.08), new THREE.MeshStandardMaterial({ roughness: 0.4 }));
debris.mesh.castShadow = true;
const tmpC = new THREE.Color();
function emit(pool, pos, color, count, speed, o = {}) {
  for (let i = 0; i < count; i++) {
    const q = pool.list[pool.cur = (pool.cur + 1) % pool.max];
    q.life = q.max = (o.life || 0.7) * (0.6 + Math.random() * 0.8);
    q.p.copy(pos);
    if (o.spread) q.p.add(new THREE.Vector3().randomDirection().multiplyScalar(o.spread * Math.random()));
    q.v.randomDirection().multiplyScalar(speed * (0.3 + Math.random()));
    if (o.vel) q.v.add(o.vel);
    q.r.set(Math.random() * 6, Math.random() * 6, 0);
    q.s = (o.size || 1) * (0.5 + Math.random() * 0.9);
    q.g = o.g ?? 9; q.drag = o.drag ?? 0.8;
    const c = Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color;
    tmpC.copy(c).multiplyScalar(o.glow || 1);
    pool.mesh.setColorAt(pool.cur, tmpC);
  }
  pool.mesh.instanceColor.needsUpdate = true;
}
function stepPool(pool, dt) {
  let any = false;
  for (let i = 0; i < pool.max; i++) {
    const q = pool.list[i];
    if (q.life <= 0) { if (q.s) { pool.mesh.setMatrixAt(i, ZERO_M); q.s = 0; any = true; } continue; }
    q.life -= dt; q.v.y -= q.g * dt; q.v.multiplyScalar(Math.max(0, 1 - dt * q.drag));
    q.p.addScaledVector(q.v, dt); q.r.x += dt * 5; q.r.y += dt * 7;
    const sc = q.life <= 0 ? 0 : q.s * Math.min(1, (q.life / q.max) * 2.5);
    tmpQ.setFromEuler(q.r);
    tmpM.compose(q.p, tmpQ, tmpS.set(sc, sc, sc));
    pool.mesh.setMatrixAt(i, tmpM); any = true;
  }
  if (any) pool.mesh.instanceMatrix.needsUpdate = true;
}

/* expanding shockwave rings */
const rings = Array.from({ length: 10 }, () => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 4, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  m.visible = false; m.userData.t = 1; scene.add(m); return m;
});
let ringCur = 0;
function ring(pos, normal, color, size = 1) {
  const m = rings[ringCur = (ringCur + 1) % rings.length];
  m.position.copy(pos);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  m.rotateZ(Math.PI / 4);
  m.material.color.copy(color).multiplyScalar(3);
  m.userData.t = 0; m.userData.size = size; m.visible = true;
}

/* ---------------- audio ---------------- */
let ac = null, muted = store.get('muted', false);
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
function tone(f, dur, type = 'sine', vol = 0.12, f2 = 0, delay = 0) {
  if (muted) return; const a = audio(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
}
function noise(len, f0, f1, vol, q = 1.2, type = 'bandpass') {
  if (muted) return; const a = audio(); if (!a) return;
  const t = a.currentTime, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(a.destination); s.start(t);
}
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
const sfx = {
  go: c => { noise(0.35, 600, 3800, 0.22); tone(SCALE[Math.min(SCALE.length - 1, c - 1)], 0.16, 'triangle', 0.09, 0); tone(SCALE[Math.min(SCALE.length - 1, c - 1)] * 1.5, 0.12, 'sine', 0.04, 0, 0.05); },
  bump: () => { tone(140, 0.22, 'square', 0.08, 70); tone(90, 0.3, 'sine', 0.22, 45); noise(0.15, 400, 120, 0.25, 0.8, 'lowpass'); },
  combo: c => [0, 4, 7, 12].forEach((s, i) => tone(523 * Math.pow(2, (s + c) / 12), 0.18, 'square', 0.035, 0, i * 0.05)),
  shatter: () => { noise(0.9, 3000, 200, 0.35, 0.7); tone(220, 0.6, 'sine', 0.2, 55); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, 0, 0.35 + i * 0.1)),
  fail: () => [392, 330, 262].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.05, 0, i * 0.15)),
  hint: () => tone(880, 0.25, 'sine', 0.08, 1320),
  land: () => { tone(110, 0.25, 'sine', 0.25, 60); noise(0.2, 800, 150, 0.15, 0.7, 'lowpass'); }
};
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

/* ---------------- level state ---------------- */
let level = store.get('level', 1);
let N = 4, cells, arrows = [], occ = new Map(), hearts = 3, playing = false, finished = false;
let cubeMesh, dotMesh, segMesh, jointMesh, headMesh, pickBox, theme = THEMES[0];
let introT = 0, winT = -1, shake = 0, hintArrow = null, hintT = 0, camTween = null, landed = false;
let score = 0, shownScore = 0, combo = 0, comboT = 0, bestCombo = 0;
const wob = new THREE.Vector3(), wobV = new THREE.Vector3(); // cube wobble (axis*angle) spring

function levelParams(L) {
  const n = Math.min(10, 4 + Math.floor(L / 2));
  const maxLen = Math.min(14, 3 + Math.floor(L * 0.7));
  const diff = n <= 5 ? 'Easy' : n <= 7 ? 'Medium' : n <= 9 ? 'Hard' : 'Super hard';
  return { n, maxLen, diff };
}

const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpV3 = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpS = new THREE.Vector3();
const bX = new THREE.Vector3(), bY = new THREE.Vector3(), bZ = new THREE.Vector3(), basisM = new THREE.Matrix4();
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);
// orientation: local Y along the path, local Z out of the cube face
function orient(dir, normal, q) {
  bY.copy(dir); bZ.copy(normal);
  bZ.addScaledVector(bY, -bZ.dot(bY)).normalize();
  bX.crossVectors(bY, bZ);
  return q.setFromRotationMatrix(basisM.makeBasis(bX, bY, bZ));
}

function disposeLevel() {
  for (const m of [cubeMesh, dotMesh, segMesh, jointMesh, headMesh]) if (m) { root.remove(m); if (m.isInstancedMesh) m.dispose(); }
  if (cubeMesh) { cubeMesh.geometry.dispose(); cubeMesh.material.dispose(); }
  if (dotMesh) dotMesh.geometry.dispose();
}

function buildLevel(L) {
  disposeLevel();
  const p = levelParams(L);
  N = p.n;
  theme = THEMES[(L - 1) % THEMES.length];
  paintBg(theme);
  hemi.color.set(theme.glow).lerp(WHITE, 0.6);
  rim.color.set(theme.glow);
  let best = null;
  for (let s = 0; s < 4; s++) {
    const g = generate(N, p.maxLen, L * 7919 + s * 104729 + 17);
    if (!best || g.fill > best.fill) best = g;
    if (g.fill > 0.9) break;
  }
  cells = best.cells;
  occ = new Map();
  const R = rng(L * 31 + 5);
  arrows = best.arrows.map((g, i) => {
    const pts = [], nrm = [], corner = [];
    g.cells.forEach((c, j) => {
      const prev = g.cells[j - 1];
      if (prev && K(prev.n) !== K(c.n)) {
        pts.push(v3(add(prev.c2, c.n)).multiplyScalar(0.5).add(v3(prev.n).multiplyScalar(LIFT)).add(v3(c.n).multiplyScalar(LIFT)));
        nrm.push(v3(prev.n)); corner.push(true);
      }
      pts.push(v3(c.c2).multiplyScalar(0.5).add(v3(c.n).multiplyScalar(LIFT)));
      nrm.push(v3(c.n)); corner.push(false);
      occ.set(c.key, i);
    });
    const headIdx = pts.length - 1;
    const toEdge = (N - dot(g.head.c2, g.dir)) / 2;
    const cum = [0];
    for (let j = 1; j < pts.length; j++) cum.push(cum[j - 1] + pts[j].distanceTo(pts[j - 1]));
    const Lb = cum[headIdx];
    const far = Lb + toEdge + 8;
    pts.push(pts[headIdx].clone().add(v3(g.dir).multiplyScalar(far)));
    cum.push(cum[headIdx] + far);
    // normal of each path segment j (pts[j] -> pts[j+1])
    const segN = [];
    for (let j = 0; j < pts.length - 1; j++) segN.push(corner[j] ? nrm[j + 1] : nrm[j]);
    const color = PALETTE[(R() * PALETTE.length) | 0];
    return { id: i, cells: g.cells, head: g.head, dir: g.dir, dirV: v3(g.dir), nV: v3(g.head.n), pts, cum, segN, Lb, toEdge, color, cur: color.clone(),
      t: 0, v: 0, state: 'idle', flash: 0, punch: 0, appear: 0, delay: 0, sparked: false, bumpTo: 0, bumpPhase: 0, dirty: true, hop: 0 };
  });

  // instancing slots
  let segCount = 0, jointCount = 0;
  for (const a of arrows) { a.cap = a.pts.length + 1; a.seg0 = segCount; a.joint0 = jointCount; segCount += a.cap; jointCount += a.cap; }
  segMesh = new THREE.InstancedMesh(blockGeo, arrowMat, Math.max(1, segCount));
  jointMesh = new THREE.InstancedMesh(jointGeo, arrowMat, Math.max(1, jointCount));
  headMesh = new THREE.InstancedMesh(headGeo, arrowMat, Math.max(1, arrows.length));
  for (const m of [segMesh, jointMesh, headMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    root.add(m);
  }
  for (const a of arrows) paintColor(a);

  // cube
  cubeMesh = new THREE.Mesh(new RoundedBoxGeometry(N, N, N, 5, Math.min(0.4, N * 0.055)),
    new THREE.MeshPhysicalMaterial({ color: theme.cube, roughness: 0.5, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.6, sheen: 0.35, sheenColor: new THREE.Color(theme.glow) }));
  cubeMesh.receiveShadow = true;
  root.add(cubeMesh);
  pickBox = new THREE.Box3(new THREE.Vector3(-N/2, -N/2, -N/2).multiplyScalar(1.001), new THREE.Vector3(N/2, N/2, N/2).multiplyScalar(1.001));

  // grid studs on empty cells
  const dotGeo = new THREE.BoxGeometry(0.16, 0.16, 0.03);
  dotMesh = new THREE.InstancedMesh(dotGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.cube).multiplyScalar(0.8), roughness: 0.7 }), cells.size);
  let i = 0;
  for (const c of cells.values()) {
    const n = v3(c.n);
    tmpQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    tmpM.compose(v3(c.c2).multiplyScalar(0.5).addScaledVector(n, 0.01), tmpQ, tmpS.set(1, 1, 1));
    dotMesh.setMatrixAt(i++, tmpM);
  }
  dotMesh.receiveShadow = true;
  root.add(dotMesh);

  // light/shadow frustum fit
  const sc = sun.shadow.camera, e = N * 1.0;
  sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 0.5; sc.far = N * 7;
  sc.updateProjectionMatrix();
  sun.position.set(N * 0.9, N * 1.8, N * 0.6);
  rim.position.set(-N * 1.2, -N * 0.2, -N);
  floor.scale.setScalar(N * 2.4);
  floor.position.y = -N * 1.0;

  controls.minDistance = N * 1.7; controls.maxDistance = N * 9;
  const dir = new THREE.Vector3(1, 0.85, 1.35).normalize();
  camera.position.copy(dir.clone().multiplyScalar(camDist() * 1.35));
  camTween = { from: camera.position.clone(), to: dir.clone().multiplyScalar(camDist()), t: 0, dur: 1.4 };
  controls.update();

  // arrows pop in as a wave sweeping from the front corner
  arrows.forEach(a => { a.delay = 0.75 + (1 - a.pts[0].clone().normalize().dot(dir)) * 0.5 + Math.random() * 0.12; });

  hearts = 3; finished = false; introT = 0; winT = -1; hintArrow = null; landed = false;
  score = 0; shownScore = 0; combo = 0; comboT = 0; bestCombo = 0;
  wob.set(0, 0, 0); wobV.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  updateHud(true);
}
function camDist() {
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return N * (camera.aspect > 1 ? 1.2 : 1.02) / (tanH * Math.min(1, camera.aspect * 1.05));
}

/* ---------------- arrow drawing ---------------- */
const sub = Array.from({ length: 80 }, () => new THREE.Vector3());
const subS = new Float32Array(80);
function segAt(a, s) { const c = a.cum; let i = 0; while (i < c.length - 2 && c[i + 1] < s) i++; return i; }
function pointAt(a, s, out) {
  const c = a.cum, P = a.pts;
  if (s <= 0) return out.copy(P[0]);
  const i = segAt(a, s);
  const f = Math.min(1, (s - c[i]) / (c[i + 1] - c[i] || 1));
  return out.lerpVectors(P[i], P[i + 1], f);
}
function subpath(a, s0, s1) {
  let k = 0;
  subS[k] = s0; pointAt(a, s0, sub[k++]);
  for (let i = 0; i < a.cum.length; i++) if (a.cum[i] > s0 + 1e-6 && a.cum[i] < s1 - 1e-6) { subS[k] = a.cum[i]; sub[k++].copy(a.pts[i]); }
  subS[k] = s1; pointAt(a, s1, sub[k++]);
  return k;
}
const easeBack = x => { const c = 1.9; x = Math.min(1, Math.max(0, x)); return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const easeBounce = x => {
  x = Math.min(1, Math.max(0, x));
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
};

function hideArrow(a) {
  for (let i = 0; i < a.cap; i++) { segMesh.setMatrixAt(a.seg0 + i, ZERO_M); jointMesh.setMatrixAt(a.joint0 + i, ZERO_M); }
  headMesh.setMatrixAt(a.id, ZERO_M);
}
function drawArrow(a) {
  if (a.state === 'gone') return hideArrow(a);
  let s = easeBack(a.appear);
  const past = a.t - (a.Lb + a.toEdge);
  if (past > 0) s *= Math.max(0, 1 - past / 4);
  if (a === hintArrow) s *= 1 + 0.22 * Math.max(0, Math.sin(hintT * 9));
  s *= 1 + a.punch * 0.35;
  if (s <= 0.001) return hideArrow(a);
  const hop = a.hop; // little lift off the surface when it launches
  const n = subpath(a, a.t, a.t + a.Lb);
  let si = 0, ji = 0, lastN = a.nV;
  for (let i = 0; i < n - 1; i++) {
    tmpV.subVectors(sub[i + 1], sub[i]);
    const len = tmpV.length(); if (len < 1e-4) continue;
    tmpV.divideScalar(len);
    const nn = a.segN[segAt(a, (subS[i] + subS[i + 1]) / 2)];
    lastN = nn;
    orient(tmpV, nn, tmpQ);
    tmpV2.addVectors(sub[i], sub[i + 1]).multiplyScalar(0.5).addScaledVector(nn, hop);
    tmpM.compose(tmpV2, tmpQ, tmpS.set(s, len, s));
    segMesh.setMatrixAt(a.seg0 + si++, tmpM);
    tmpV2.copy(sub[i]).addScaledVector(nn, hop);
    tmpM.compose(tmpV2, tmpQ, tmpS.set(s, s, s));
    jointMesh.setMatrixAt(a.joint0 + ji++, tmpM);
  }
  for (; si < a.cap; si++) segMesh.setMatrixAt(a.seg0 + si, ZERO_M);
  for (; ji < a.cap; ji++) jointMesh.setMatrixAt(a.joint0 + ji, ZERO_M);
  let k = n - 1; tmpV.subVectors(sub[k], sub[k - 1]);
  while (tmpV.lengthSq() < 1e-8 && k > 1) { k--; tmpV.subVectors(sub[k], sub[k - 1]); }
  orient(tmpV.normalize(), lastN, tmpQ);
  tmpV2.copy(sub[n - 1]).addScaledVector(lastN, hop);
  tmpM.compose(tmpV2, tmpQ, tmpS.set(s * 1.05, s * 1.05, s));
  headMesh.setMatrixAt(a.id, tmpM);
}
function paintColor(a) {
  for (let i = 0; i < a.cap; i++) { segMesh.setColorAt(a.seg0 + i, a.cur); jointMesh.setColorAt(a.joint0 + i, a.cur); }
  headMesh.setColorAt(a.id, a.cur);
  segMesh.instanceColor.needsUpdate = jointMesh.instanceColor.needsUpdate = headMesh.instanceColor.needsUpdate = true;
}

/* ---------------- game logic ---------------- */
function firstBlock(a) {
  const keys = rayKeys(N, a.head, a.dir);
  for (let i = 0; i < keys.length; i++) { const o = occ.get(keys[i]); if (o != null && o !== a.id) return { k: i, other: arrows[o] }; }
  return null;
}
const world = v => root.localToWorld(v.clone());
function screenPos(local) {
  const v = world(local).project(camera);
  return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
}
function tapArrow(a) {
  if (!playing || finished || a.state !== 'idle' || a.appear < 0.9) return;
  if (hintArrow === a) hintArrow = null;
  const b = firstBlock(a);
  if (!b) {
    a.state = 'leaving'; a.v = 0; a.windup = 0.09; a.dirty = true; a.punch = 0.6;
    for (const c of a.cells) occ.delete(c.key);
    combo = comboT > 0 ? combo + 1 : 1; comboT = 1.8; bestCombo = Math.max(bestCombo, combo);
    const pts = 100 * Math.min(combo, 10) + Math.round(a.Lb) * 10;
    score += pts;
    const headL = a.pts[a.pts.length - 2];
    const [x, y] = screenPos(headL);
    popText(x, y, '+' + pts, '#' + a.color.getHexString());
    if (combo >= 3) comboBanner(combo);
    sfx.go(combo); buzz(8);
    // cube recoils: torque from pushing the arrow out
    wobV.add(tmpV.crossVectors(a.nV, a.dirV).multiplyScalar(-0.05 * Math.min(3, 0.6 + a.Lb * 0.15)));
    emit(sparks, world(headL), [a.color, WHITE], 10, 2.5, { glow: 4, life: 0.4, size: 0.9, g: 0 });
    updateHud();
  } else {
    a.state = 'bump'; a.bumpTo = b.k + 0.38; a.bumpPhase = 0; a.blocker = b.other; a.dirty = true;
  }
}
function onBump(a) {
  const b = a.blocker;
  b.flash = 1; a.flash = 1; b.punch = 0.8; b.dirty = true;
  shake = 1; sfx.bump(); buzz([30, 40, 30]);
  pointAt(a, a.t + a.Lb, tmpV);
  emit(sparks, world(tmpV), [RED, WHITE, new THREE.Color('#ffb000')], 22, 4, { glow: 5, life: 0.5 });
  ring(world(tmpV), a.nV.clone().applyQuaternion(root.quaternion), RED, 0.9);
  wobV.add(tmpV2.crossVectors(a.nV, a.dirV).multiplyScalar(0.12));
  hearts--; combo = 0; comboT = 0;
  toast('Blocked!');
  $('flash').classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => $('flash').classList.remove('on')));
  updateHud();
  if (hearts <= 0) { finished = true; setTimeout(() => { sfx.fail(); show('fail'); }, 800); }
}

function remaining() { let n = 0; for (const a of arrows) if (a.state === 'idle' || a.state === 'bump') n++; return n; }

/* ---------------- HUD ---------------- */
const HEART = c => `<svg viewBox="0 0 24 24"><path fill="${c}" d="M12 21s-7.5-4.6-9.6-9.3C.9 8.3 3 4.5 6.7 4.5c2.2 0 3.6 1.2 4.3 2.4.7-1.2 2.1-2.4 4.3-2.4 3.7 0 5.8 3.8 4.3 7.2C19.5 16.4 12 21 12 21z"/></svg>`;
const STAR = `<svg viewBox="0 0 24 24"><path fill="#ffc83d" stroke="#e0a100" stroke-width="1" stroke-linejoin="round" d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.6L12 17.2l-5.9 3.2 1.3-6.6L2.5 9.3l6.6-.8z"/></svg>`;
const SND_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>';
const SND_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
let total = 0;
function updateHud(reset) {
  const p = levelParams(level);
  $('lvl').textContent = 'Level ' + level;
  $('diff').textContent = p.diff;
  $('hearts').innerHTML = [0, 1, 2].map(i => HEART('#ff5a6e').replace('<svg', `<svg class="${i < hearts ? '' : 'lost'}"`)).join('');
  if (reset) total = arrows.length;
  const left = remaining();
  $('left').textContent = left === 1 ? '1 arrow left' : left + ' arrows left';
  $('fill').style.width = (total ? (1 - left / total) * 100 : 0) + '%';
  $('snd').innerHTML = muted ? SND_OFF : SND_ON;
  $('play').textContent = 'Play level ' + level;
}
let toastTimer = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 900); }
function popText(x, y, txt, color) {
  const d = document.createElement('div');
  d.className = 'pop'; d.textContent = txt;
  d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.setProperty('--c', color);
  $('pops').appendChild(d);
  setTimeout(() => d.remove(), 1000);
}
const COMBO_WORDS = ['', '', '', 'Nice!', 'Great!', 'Awesome!', 'Amazing!', 'Unstoppable!', 'Legendary!'];
function comboBanner(c) {
  const el = $('combo');
  el.textContent = (COMBO_WORDS[Math.min(c, COMBO_WORDS.length - 1)]) + ' ×' + c;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  sfx.combo(c);
  emit(sparks, root.position.clone(), PALETTE, 20 + c * 4, N * 0.9, { glow: 4, spread: N * 0.6, life: 0.8, g: -2 });
}
function show(id) { for (const o of ['start', 'win', 'fail']) $(o).classList.toggle('on', o === id); playing = !id; }

function doWin() {
  finished = true; winT = 0;
  buzz([20, 40, 80]);
  const stars = hearts === 3 ? 3 : hearts === 2 ? 2 : 1;
  winCard = () => {
    $('stars').innerHTML = [0, 1, 2].map(i => STAR.replace('<svg', `<svg class="${i < stars ? '' : 'off'}"`)).join('');
    $('winmsg').textContent = `Score ${score.toLocaleString()} · best combo ×${bestCombo}` + (stars === 3 ? ' · flawless!' : '');
    show('win');
    [...$('stars').children].forEach((s, i) => setTimeout(() => { s.classList.add('on'); if (i < stars) tone(700 + i * 180, 0.2, 'triangle', 0.1); }, 250 + i * 220));
  };
  level++; store.set('level', level);
}
function shatter() {
  sfx.shatter(); sfx.win(); shake = 1.2;
  const c = new THREE.Color(theme.cube), glowC = new THREE.Color(theme.glow);
  for (let i = 0; i < 260; i++) {
    const p = new THREE.Vector3().randomDirection();
    const m = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
    p.multiplyScalar(N / 2 / m * Math.random() ** 0.3);
    emit(debris, world(p), [c, c, c, glowC, ...PALETTE.slice(0, 3)], 1, 0, { vel: p.clone().normalize().multiplyScalar(N * (0.6 + Math.random() * 0.9)).add(new THREE.Vector3(0, N * 0.6, 0)), size: 0.16 + Math.random() * 0.28, life: 1.8, g: 14, drag: 0.4 });
  }
  emit(sparks, root.position.clone(), [WHITE, glowC, ...PALETTE], 200, N * 2.2, { glow: 5, spread: N * 0.4, life: 1.2, g: 3, size: 1.2 });
  ring(root.position.clone(), camera.position.clone().normalize(), glowC, N * 1.4);
  glowLight.color.set(theme.glow); glowLight.intensity = 60; glowLight.position.copy(root.position);
}

function startLevel() { buildLevel(level); show(null); audio(); }
$('play').onclick = startLevel;
$('next').onclick = startLevel;
$('retry').onclick = () => { buildLevel(level); show(null); };
$('restart').onclick = () => { if (!$('start').classList.contains('on')) { buildLevel(level); show(null); } };
$('snd').onclick = () => { muted = !muted; store.set('muted', muted); updateHud(); if (!muted) tone(660, 0.12, 'triangle', 0.1); };
$('hint').onclick = giveHint;
addEventListener('keydown', e => { if (e.key === 'h' || e.key === 'H') giveHint(); if (e.key === 'r' || e.key === 'R') $('restart').onclick(); });

function giveHint() {
  if (!playing || finished) return;
  const free = arrows.filter(a => a.state === 'idle' && !firstBlock(a));
  if (!free.length) return;
  const camDir = camera.position.clone().normalize();
  free.sort((x, y) => y.nV.dot(camDir) - x.nV.dot(camDir));
  hintArrow = free[0]; hintT = 0; hintArrow.dirty = true;
  combo = 0; comboT = 0;
  sfx.hint();
  const n = hintArrow.nV, d = camera.position.length();
  const tgt = n.clone().multiplyScalar(0.8).add(camDir.multiplyScalar(0.35)).add(new THREE.Vector3(0, 0.25, 0)).normalize().multiplyScalar(d);
  camTween = { from: camera.position.clone(), to: tgt, t: 0, dur: 0.7 };
}

/* ---------------- input ---------------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), inv = new THREE.Matrix4();
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; camTween = null; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
  down = null;
  if (moved < 9 && dt < 450) { const a = pick(e.clientX, e.clientY); if (a) tapArrow(a); }
});
function pick(x, y) {
  if (!pickBox) return null;
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  root.updateMatrixWorld();
  inv.copy(root.matrixWorld).invert();
  const r = ray.ray.clone().applyMatrix4(inv);
  const hit = r.intersectBox(pickBox, new THREE.Vector3());
  if (!hit) return null;
  const p = [hit.x, hit.y, hit.z];
  let ax = 0; for (let i = 1; i < 3; i++) if (Math.abs(p[i]) > Math.abs(p[ax])) ax = i;
  const n = [0, 0, 0]; n[ax] = Math.sign(p[ax]);
  const t = [0, 1, 2].filter(i => i !== ax);
  const idx = t.map(i => Math.min(N - 1, Math.max(0, Math.floor(p[i] + N / 2))));
  let best = null, bd = 0.9;
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const i = idx[0] + di, j = idx[1] + dj;
    if (i < 0 || j < 0 || i >= N || j >= N) continue;
    const c2 = [0, 0, 0]; c2[ax] = n[ax] * N; c2[t[0]] = 2 * i - N + 1; c2[t[1]] = 2 * j - N + 1;
    const o = occ.get(K(c2)); if (o == null) continue;
    const d = Math.hypot(p[t[0]] - c2[t[0]] / 2, p[t[1]] - c2[t[1]] / 2);
    if (d < bd) { bd = d; best = arrows[o]; }
  }
  return best;
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth / 2, innerHeight / 2);
});

/* ---------------- loop ---------------- */
const clock = new THREE.Clock();
let time = 0;
const wobQ = new THREE.Quaternion(), spinQ = new THREE.Quaternion(), YAX = new THREE.Vector3(0, 1, 0);
let spin = 0, winCard = null;
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  time += dt; introT += dt; hintT += dt;
  if (comboT > 0) comboT -= dt;

  if (camTween) {
    camTween.t += dt / camTween.dur;
    const k = 1 - Math.pow(1 - Math.min(1, camTween.t), 3);
    const len = THREE.MathUtils.lerp(camTween.from.length(), camTween.to.length(), k);
    camera.position.copy(camTween.from).normalize().lerp(tmpV.copy(camTween.to).normalize(), k).normalize().multiplyScalar(len);
    if (camTween.t >= 1) camTween = null;
  }
  controls.update();

  // cube: drop-in bounce, idle bob, shake, wobble spring, win spin
  const drop = reduced ? 0 : (1 - easeBounce(introT / 1.0)) * N * 2.6;
  if (!landed && introT > 0.36) { landed = true; if (playing) sfx.land(); shake = Math.max(shake, 0.5); emit(sparks, new THREE.Vector3(0, -N / 2, 0), [WHITE, new THREE.Color(theme.glow)], 40, N * 0.8, { glow: 3, spread: N * 0.5, life: 0.6, g: 2 }); }
  const bob = reduced ? 0 : Math.sin(time * 1.3) * N * 0.025;
  shake = Math.max(0, shake - dt * 3.5);
  const sh = reduced ? 0 : shake * shake * 0.2;
  root.position.set((Math.random() - 0.5) * sh, bob + drop + (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  // wobble: critically-underdamped spring on an axis-angle vector
  wobV.addScaledVector(wob, -90 * dt).multiplyScalar(Math.max(0, 1 - 7 * dt));
  wob.addScaledVector(wobV, dt * 10);
  const ang = reduced ? 0 : wob.length();
  wobQ.setFromAxisAngle(ang > 1e-5 ? tmpV3.copy(wob).divideScalar(ang) : YAX, ang);
  let scale = Math.min(1, introT / 0.25) * 0.3 + 0.7;
  if (winT >= 0) {
    winT += dt;
    spin += dt * (2 + winT * 14) * (winT < 0.7 ? 1 : 0);
    if (winT < 0.7) scale = 1 + Math.sin(winT * 30) * 0.03 * winT + winT * 0.15;
    if (winT > 2.1 && winCard) { const f = winCard; winCard = null; f(); }
    if (winT >= 0.7) { if (!root.userData.shattered) { root.userData.shattered = true; shatter(); } scale = 0.0001; }
  } else { spin *= 0.9; root.userData.shattered = false; }
  root.quaternion.multiplyQuaternions(spinQ.setFromAxisAngle(YAX, spin), wobQ);
  root.scale.setScalar(scale);
  floor.material.opacity = Math.max(0, 1 - (bob + drop) / N * 1.2) * (winT > 0.7 ? Math.max(0, 1 - (winT - 0.7) * 2) : 1);
  glowLight.intensity *= Math.pow(0.02, dt);

  // arrows
  let active = 0;
  for (const a of arrows) {
    if (a.state === 'gone') continue;
    if (a.appear < 1) {
      const na = Math.min(1, Math.max(0, (introT - a.delay) / 0.4));
      if (a.appear === 0 && na > 0 && Math.random() < 0.25) { pointAt(a, a.Lb, tmpV); emit(sparks, world(tmpV), [a.color], 3, 1.2, { glow: 3, life: 0.35, g: 0, size: 0.7 }); }
      a.appear = na; a.dirty = true;
    }
    if (a.punch > 0) { a.punch = Math.max(0, a.punch - dt * 4); a.dirty = true; }
    if (a.state === 'leaving') {
      if (a.windup > 0) { a.windup -= dt; a.t = -0.12 * Math.sin((1 - a.windup / 0.09) * Math.PI); a.hop = 0.05; }
      else {
        a.v = Math.min(48, a.v + dt * 110);
        a.t = Math.max(0, a.t) + a.v * dt;
        a.hop = Math.min(0.12, a.hop + dt);
        // glowing trail from the head
        pointAt(a, a.t + a.Lb, tmpV);
        tmpV.addScaledVector(a.nV, a.hop);
        emit(sparks, world(tmpV), [a.color, WHITE], 2, 0.5, { glow: 4, life: 0.35, g: 0, size: 0.8 });
      }
      if (!a.sparked && a.t > a.toEdge) {
        a.sparked = true;
        pointAt(a, a.Lb + a.toEdge, tmpV);
        const wp = world(tmpV), wd = a.dirV.clone().applyQuaternion(root.quaternion);
        emit(sparks, wp, [a.color, WHITE], 18, 3, { glow: 5, life: 0.55, vel: wd.clone().multiplyScalar(4) });
        ring(wp, wd, a.color, 0.9);
        glowLight.color.copy(a.color); glowLight.intensity = 25; glowLight.position.copy(wp);
      }
      if (a.t > a.Lb + a.toEdge + 4) { a.state = 'gone'; hideArrow(a); }
      a.dirty = true;
    } else if (a.state === 'bump') {
      if (a.bumpPhase === 0) {
        a.t = Math.min(a.bumpTo, a.t + dt * 18);
        if (a.t >= a.bumpTo) { a.bumpPhase = 1; onBump(a); }
      } else {
        a.t = Math.max(0, a.t - dt * 6 * (0.3 + a.t));
        if (a.t <= 0.001) { a.t = 0; a.state = 'idle'; }
      }
      a.dirty = true;
    }
    if (a.flash > 0 || a === hintArrow) {
      a.flash = Math.max(0, a.flash - dt * 1.6);
      a.cur.copy(a.color);
      if (a === hintArrow) a.cur.lerp(WHITE, 0.6 * Math.max(0, Math.sin(hintT * 9))).multiplyScalar(1 + 0.8 * Math.max(0, Math.sin(hintT * 9)));
      if (a.flash > 0) a.cur.lerp(RED, Math.min(1, a.flash * 1.4) * (0.6 + 0.4 * Math.sin(time * 40))).multiplyScalar(1 + a.flash);
      paintColor(a); a.dirty = true;
      if (a.flash === 0 && a !== hintArrow) { a.cur.copy(a.color); paintColor(a); }
    }
    if (a.dirty && a.state !== 'gone') { drawArrow(a); a.dirty = a === hintArrow; }
    if (a.state === 'leaving' || a.state === 'bump') active++;
  }
  if (hintArrow && hintT > 3) { const h = hintArrow; hintArrow = null; h.cur.copy(h.color); paintColor(h); drawArrow(h); }
  if (segMesh) segMesh.instanceMatrix.needsUpdate = jointMesh.instanceMatrix.needsUpdate = headMesh.instanceMatrix.needsUpdate = true;

  if (playing && !finished && arrows.length && remaining() === 0 && active === 0) doWin();

  // score counter rolls up
  if (shownScore !== score) {
    shownScore += Math.ceil((score - shownScore) * Math.min(1, dt * 10));
    $('score').textContent = shownScore.toLocaleString();
  }

  // background blocks drift
  for (let i = 0; i < BGN; i++) {
    const b = bgData[i], r = N * (3 + b.r * 4);
    tmpV.copy(b.dir).multiplyScalar(r); tmpV.y += Math.sin(time * 0.4 + b.ph) * N * 0.15;
    tmpQ.setFromEuler(new THREE.Euler(b.spin.x * time, b.spin.y * time, b.spin.z * time));
    tmpM.compose(tmpV, tmpQ, tmpS.setScalar(b.s * N * 0.12));
    bgBlocks.setMatrixAt(i, tmpM);
  }
  bgBlocks.instanceMatrix.needsUpdate = true;

  // rings
  for (const m of rings) {
    if (!m.visible) continue;
    m.userData.t += dt * 2.4;
    const t = m.userData.t;
    if (t >= 1) { m.visible = false; continue; }
    m.scale.setScalar((0.2 + t * 1.6) * m.userData.size);
    m.material.opacity = (1 - t) * (1 - t);
  }

  stepPool(sparks, dt);
  stepPool(debris, dt);

  composer.render();
  requestAnimationFrame(frame);
}

buildLevel(level);
show('start');
updateHud(true);
requestAnimationFrame(frame);
window.__game = { state: () => ({ winT, finished }),
  screenOf: i => { const a = arrows[i]; const v = world(v3(a.head.c2).multiplyScalar(0.5)); const f = a.nV.dot(camera.position.clone().normalize()); v.project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, f]; },
  pickAt: (x, y) => { const a = pick(x, y); return a ? a.id : -1; },
  arrows: () => arrows, tap: i => tapArrow(arrows[i]), firstBlock, start: startLevel, setLevel: l => { level = l; }
};
}
