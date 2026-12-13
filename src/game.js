import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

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

/* ---------------- three.js scene ---------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 500);
scene.add(camera);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.rotateSpeed = 0.85;

scene.add(new THREE.HemisphereLight(0xdff1ff, 0x2a4a70, 0.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
camera.add(sun);
sun.position.set(6, 10, 4);
const sunTarget = new THREE.Object3D();
scene.add(sunTarget);
sun.target = sunTarget;
const rim = new THREE.DirectionalLight(0x8fd3ff, 1.0);
camera.add(rim);
rim.position.set(-8, -2, -6);

// soft floor shadow
const floorTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,8,24,0.55)'); gr.addColorStop(0.5, 'rgba(0,8,24,0.22)'); gr.addColorStop(1, 'rgba(0,8,24,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();
const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const root = new THREE.Group();   // bob / shake / spin
scene.add(root);

/* geometry shared by arrows */
const R_TUBE = 0.12, LIFT = 0.135, HEAD_R = 0.28, HEAD_H = 0.46;
const segGeo = new THREE.CylinderGeometry(R_TUBE, R_TUBE, 1, 12, 1, true);
const jointGeo = new THREE.SphereGeometry(R_TUBE, 14, 10);
const headGeo = new THREE.ConeGeometry(HEAD_R, HEAD_H, 20); headGeo.translate(0, HEAD_H / 2, 0);
const arrowMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.15 });
const PALETTE = ['#ff5a5f', '#ffb703', '#2ec4b6', '#3a86ff', '#ff4d9d', '#7ccc3a', '#ff8c42', '#8e7dff'].map(c => new THREE.Color(c));
const RED = new THREE.Color('#ff2a2a'), WHITE = new THREE.Color('#ffffff');

/* particles */
const PMAX = 500;
const partMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1, emissive: 0x222222 }), PMAX);
partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
partMesh.frustumCulled = false;
scene.add(partMesh);
const parts = [];
for (let i = 0; i < PMAX; i++) { parts.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: 1 }); partMesh.setColorAt(i, WHITE); }
let pCursor = 0;
function burst(pos, color, count, speed, up = 0, size = 1) {
  for (let i = 0; i < count; i++) {
    const q = parts[pCursor = (pCursor + 1) % PMAX];
    q.life = q.max = 0.6 + Math.random() * 0.7;
    q.p.copy(pos);
    q.v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
    q.v.y += up;
    q.r.set(Math.random() * 6, Math.random() * 6, 0);
    q.s = size * (0.6 + Math.random() * 0.8);
    partMesh.setColorAt(pCursor, Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color);
  }
  partMesh.instanceColor.needsUpdate = true;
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
function whoosh() {
  if (muted) return; const a = audio(); if (!a) return;
  const t = a.currentTime, len = 0.35, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(3800, t + len);
  g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(a.destination); s.start(t);
  tone(520 + Math.random() * 200, 0.12, 'triangle', 0.06, 1100);
}
const sfx = {
  go: whoosh,
  bump: () => { tone(140, 0.22, 'square', 0.08, 70); tone(90, 0.3, 'sine', 0.2, 50); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.12, 0, i * 0.11)),
  fail: () => [392, 330, 262].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.05, 0, i * 0.15)),
  hint: () => tone(880, 0.25, 'sine', 0.08, 1320)
};
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

/* ---------------- level state ---------------- */
let level = store.get('level', 1);
let N = 4, cells, arrows = [], occ = new Map(), hearts = 3, mistakes = 0, playing = false, finished = false;
let cubeMesh, dotMesh, segMesh, jointMesh, headMesh, pickBox;
let introT = 0, winT = -1, shake = 0, hintArrow = null, hintT = 0, camTween = null;

function levelParams(L) {
  const n = Math.min(10, 4 + Math.floor(L / 2));
  const maxLen = Math.min(14, 3 + Math.floor(L * 0.7));
  const diff = n <= 5 ? 'Easy' : n <= 7 ? 'Medium' : n <= 9 ? 'Hard' : 'Super hard';
  return { n, maxLen, diff };
}

const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpS = new THREE.Vector3();
const YUP = new THREE.Vector3(0, 1, 0), ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);

function disposeLevel() {
  for (const m of [cubeMesh, dotMesh, segMesh, jointMesh, headMesh]) if (m) { root.remove(m); if (m !== cubeMesh) m.dispose?.(); }
  if (cubeMesh) cubeMesh.geometry.dispose();
}

function buildLevel(L) {
  disposeLevel();
  const p = levelParams(L);
  N = p.n;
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
    const pts = [];
    g.cells.forEach((c, j) => {
      const prev = g.cells[j - 1];
      if (prev && K(prev.n) !== K(c.n)) {
        pts.push(v3(add(prev.c2, c.n)).multiplyScalar(0.5).add(v3(prev.n).multiplyScalar(LIFT)).add(v3(c.n).multiplyScalar(LIFT)));
      }
      pts.push(v3(c.c2).multiplyScalar(0.5).add(v3(c.n).multiplyScalar(LIFT)));
      occ.set(c.key, i);
    });
    const headIdx = pts.length - 1;
    const toEdge = (N - dot(g.head.c2, g.dir)) / 2;
    const cum = [0];
    for (let j = 1; j < pts.length; j++) cum.push(cum[j - 1] + pts[j].distanceTo(pts[j - 1]));
    const Lb = cum[headIdx];
    const far = Lb + toEdge + 6;
    pts.push(pts[headIdx].clone().add(v3(g.dir).multiplyScalar(far)));
    cum.push(cum[headIdx] + far);
    const color = PALETTE[(R() * PALETTE.length) | 0];
    return { id: i, cells: g.cells, head: g.head, dir: g.dir, pts, cum, Lb, toEdge, color, cur: color.clone(),
      t: 0, v: 0, state: 'idle', flash: 0, appear: 0, delay: 0, sparked: false, bumpTo: 0, bumpPhase: 0, dirty: true };
  });

  // instancing slots
  let segN = 0, jointN = 0;
  for (const a of arrows) { a.cap = a.pts.length + 1; a.seg0 = segN; a.joint0 = jointN; segN += a.cap; jointN += a.cap; }
  segMesh = new THREE.InstancedMesh(segGeo, arrowMat, Math.max(1, segN));
  jointMesh = new THREE.InstancedMesh(jointGeo, arrowMat, Math.max(1, jointN));
  headMesh = new THREE.InstancedMesh(headGeo, arrowMat, Math.max(1, arrows.length));
  for (const m of [segMesh, jointMesh, headMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    root.add(m);
  }
  for (const a of arrows) paintColor(a);

  // cube
  cubeMesh = new THREE.Mesh(new RoundedBoxGeometry(N, N, N, 4, Math.min(0.35, N * 0.05)),
    new THREE.MeshPhysicalMaterial({ color: 0xf3f7fc, roughness: 0.42, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.35, sheen: 0.3, sheenColor: new THREE.Color(0xbfdfff) }));
  cubeMesh.receiveShadow = true;
  root.add(cubeMesh);
  pickBox = new THREE.Box3(new THREE.Vector3(-N/2, -N/2, -N/2).multiplyScalar(1.001), new THREE.Vector3(N/2, N/2, N/2).multiplyScalar(1.001));

  // cell dots
  const dotGeo = new THREE.CircleGeometry(0.065, 12);
  dotMesh = new THREE.InstancedMesh(dotGeo, new THREE.MeshStandardMaterial({ color: 0xb4c4d8, roughness: 0.8 }), cells.size);
  let i = 0;
  for (const c of cells.values()) {
    const n = v3(c.n);
    tmpQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    tmpM.compose(v3(c.c2).multiplyScalar(0.5).addScaledVector(n, 0.006), tmpQ, tmpS.set(1, 1, 1));
    dotMesh.setMatrixAt(i++, tmpM);
  }
  dotMesh.receiveShadow = true;
  root.add(dotMesh);

  // light/shadow frustum fit
  const sc = sun.shadow.camera, e = N * 0.95;
  sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 0.5; sc.far = N * 6;
  sc.updateProjectionMatrix();
  sun.position.set(N * 0.9, N * 1.6, N * 0.7);
  rim.position.set(-N, -N * 0.3, -N);
  floor.scale.setScalar(N * 2.4);
  floor.position.y = -N * 0.95;

  controls.minDistance = N * 1.7; controls.maxDistance = N * 9;
  const dir = new THREE.Vector3(1, 0.85, 1.35).normalize();
  camera.position.copy(dir.multiplyScalar(N * 4.2));
  camTween = { from: camera.position.clone(), to: camera.position.clone().normalize().multiplyScalar(camDist()), t: 0, dur: 1.2 };
  controls.update();

  // order the intro pop by distance from the front corner
  arrows.forEach(a => { a.delay = 0.25 + (1 - a.pts[0].clone().normalize().dot(new THREE.Vector3(1, 0.85, 1.35).normalize())) * 0.45 + Math.random() * 0.15; });

  hearts = 3; mistakes = 0; finished = false; introT = 0; winT = -1; hintArrow = null;
  root.rotation.set(0, 0, 0);
  updateHud(true);
}
function camDist() {
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  return N * 1.1 / (tanH * Math.min(1, camera.aspect * 1.05));
}

/* ---------------- arrow drawing ---------------- */
const sub = Array.from({ length: 64 }, () => new THREE.Vector3());
function pointAt(a, s, out) {
  const c = a.cum, P = a.pts;
  if (s <= 0) return out.copy(P[0]);
  let i = 0; while (i < c.length - 2 && c[i + 1] < s) i++;
  const f = Math.min(1, (s - c[i]) / (c[i + 1] - c[i] || 1));
  return out.lerpVectors(P[i], P[i + 1], f);
}
function subpath(a, s0, s1) {
  let k = 0;
  pointAt(a, s0, sub[k++]);
  for (let i = 0; i < a.cum.length; i++) if (a.cum[i] > s0 + 1e-6 && a.cum[i] < s1 - 1e-6) sub[k++].copy(a.pts[i]);
  pointAt(a, s1, sub[k++]);
  return k;
}
const easeBack = x => { const c = 1.9; x = Math.min(1, Math.max(0, x)); return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

function drawArrow(a) {
  if (a.state === 'gone') {
    for (let i = 0; i < a.cap; i++) { segMesh.setMatrixAt(a.seg0 + i, ZERO_M); jointMesh.setMatrixAt(a.joint0 + i, ZERO_M); }
    headMesh.setMatrixAt(a.id, ZERO_M);
    return;
  }
  let s = easeBack(a.appear);
  const past = a.t - (a.Lb + a.toEdge);
  if (past > 0) s *= Math.max(0, 1 - past / 3);
  const pulse = a === hintArrow ? 1 + 0.25 * Math.max(0, Math.sin(hintT * 9)) : 1;
  s *= pulse;
  const n = subpath(a, a.t, a.t + a.Lb);
  let si = 0;
  for (let i = 0; i < n - 1; i++) {
    tmpV.subVectors(sub[i + 1], sub[i]);
    const len = tmpV.length(); if (len < 1e-4) continue;
    tmpQ.setFromUnitVectors(YUP, tmpV.divideScalar(len));
    tmpV2.addVectors(sub[i], sub[i + 1]).multiplyScalar(0.5);
    tmpM.compose(tmpV2, tmpQ, tmpS.set(s, len, s));
    segMesh.setMatrixAt(a.seg0 + si++, tmpM);
  }
  for (; si < a.cap; si++) segMesh.setMatrixAt(a.seg0 + si, ZERO_M);
  let ji = 0;
  tmpQ.identity();
  for (let i = 0; i < n; i++) { tmpM.compose(sub[i], tmpQ, tmpS.set(s, s, s)); jointMesh.setMatrixAt(a.joint0 + ji++, tmpM); }
  for (; ji < a.cap; ji++) jointMesh.setMatrixAt(a.joint0 + ji, ZERO_M);
  // head direction = last non-degenerate segment
  let k = n - 1; tmpV.subVectors(sub[k], sub[k - 1]);
  while (tmpV.lengthSq() < 1e-8 && k > 1) { k--; tmpV.subVectors(sub[k], sub[k - 1]); }
  tmpQ.setFromUnitVectors(YUP, tmpV.normalize());
  tmpM.compose(sub[n - 1], tmpQ, tmpS.set(s, s, s));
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
function tapArrow(a) {
  if (!playing || finished || a.state !== 'idle' || a.appear < 0.9) return;
  if (hintArrow === a) hintArrow = null;
  const b = firstBlock(a);
  if (!b) {
    a.state = 'leaving'; a.v = 9; a.dirty = true;
    for (const c of a.cells) occ.delete(c.key);
    sfx.go(); buzz(8);
    updateHud();
  } else {
    a.state = 'bump'; a.bumpTo = b.k + 0.42; a.bumpPhase = 0; a.blocker = b.other; a.dirty = true;
  }
}
function onBump(a) {
  const b = a.blocker;
  b.flash = 1; a.flash = 1;
  shake = 1; sfx.bump(); buzz([30, 40, 30]);
  pointAt(a, a.t + a.Lb, tmpV); burst(root.localToWorld(tmpV.clone()), [RED, WHITE], 14, 3.5);
  hearts--; mistakes++;
  toast('Blocked!');
  updateHud();
  if (hearts <= 0) { finished = true; setTimeout(() => { sfx.fail(); show('fail'); }, 700); }
}

function remaining() { return arrows.filter(a => a.state === 'idle' || a.state === 'bump').length; }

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
function show(id) { for (const o of ['start', 'win', 'fail']) $(o).classList.toggle('on', o === id); playing = !id; }

function doWin() {
  finished = true; winT = 0;
  sfx.win(); buzz([20, 40, 60]);
  burst(root.position.clone(), PALETTE, 160, N * 1.6, N * 0.8, 1.6);
  const stars = hearts === 3 ? 3 : hearts === 2 ? 2 : 1;
  setTimeout(() => {
    $('stars').innerHTML = [0, 1, 2].map(i => STAR.replace('<svg', `<svg class="${i < stars ? '' : 'off'}"`)).join('');
    $('winmsg').textContent = stars === 3 ? 'Flawless — not a single crash.' : stars === 2 ? 'Nice! One crash along the way.' : 'Cleared! Try for zero crashes next time.';
    show('win');
    [...$('stars').children].forEach((s, i) => setTimeout(() => { s.classList.add('on'); if (i < stars) tone(700 + i * 180, 0.2, 'triangle', 0.1); }, 250 + i * 220));
  }, 1300);
  level++; store.set('level', level);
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
  free.sort((x, y) => v3(y.head.n).dot(camDir) - v3(x.head.n).dot(camDir));
  hintArrow = free[0]; hintT = 0; hintArrow.dirty = true;
  sfx.hint();
  // swing the camera to face the hinted arrow's side
  const n = v3(hintArrow.head.n), d = camera.position.length();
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
});

/* ---------------- loop ---------------- */
const clock = new THREE.Clock();
let time = 0;
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  time += dt; introT += dt; hintT += dt;

  if (camTween) {
    camTween.t += dt / camTween.dur;
    const k = 1 - Math.pow(1 - Math.min(1, camTween.t), 3);
    const len = THREE.MathUtils.lerp(camTween.from.length(), camTween.to.length(), k);
    camera.position.copy(camTween.from).normalize().lerp(tmpV.copy(camTween.to).normalize(), k).normalize().multiplyScalar(len);
    if (camTween.t >= 1) camTween = null;
  }
  controls.update();

  // cube motion
  const bob = reduced ? 0 : Math.sin(time * 1.3) * N * 0.025;
  const intro = Math.min(1, introT / 0.8);
  root.scale.setScalar(easeBack(intro) || 0.0001);
  shake = Math.max(0, shake - dt * 3.5);
  const sh = reduced ? 0 : shake * shake * 0.18;
  root.position.set((Math.random() - 0.5) * sh, bob + (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  if (winT >= 0) {
    winT += dt;
    root.rotation.y += dt * (6 * Math.exp(-winT * 1.6));
    const pop = Math.exp(-winT * 3) * Math.sin(winT * 14) * 0.08;
    root.scale.setScalar(1 + pop);
  }
  floor.material.opacity = 1 - bob / N * 2;

  // arrows
  let colorDirty = false, active = 0;
  for (const a of arrows) {
    if (a.state === 'gone') continue;
    if (a.appear < 1) { a.appear = Math.min(1, Math.max(0, (introT - a.delay) / 0.45)); a.dirty = true; }
    if (a.state === 'leaving') {
      a.v = Math.min(42, a.v + dt * 60);
      a.t += a.v * dt;
      if (!a.sparked && a.t > a.toEdge) {
        a.sparked = true;
        pointAt(a, a.Lb + a.toEdge, tmpV);
        burst(root.localToWorld(tmpV.clone()), [a.color, WHITE], 10, 2.2, 0.5, 0.8);
      }
      if (a.t > a.Lb + a.toEdge + 3) { a.state = 'gone'; drawArrow(a); }
      a.dirty = true;
    } else if (a.state === 'bump') {
      if (a.bumpPhase === 0) {
        a.t = Math.min(a.bumpTo, a.t + dt * 16);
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
      if (a === hintArrow) a.cur.lerp(WHITE, 0.55 * Math.max(0, Math.sin(hintT * 9)));
      if (a.flash > 0) a.cur.lerp(RED, Math.min(1, a.flash * 1.4) * (0.6 + 0.4 * Math.sin(time * 40)));
      paintColor(a); colorDirty = true; a.dirty = true;
      if (a.flash === 0 && a !== hintArrow) { a.cur.copy(a.color); paintColor(a); }
    }
    if (a.dirty && a.state !== 'gone') { drawArrow(a); a.dirty = a === hintArrow; }
    if (a.state === 'leaving' || a.state === 'bump') active++;
  }
  if (hintArrow && hintT > 3) { const h = hintArrow; hintArrow = null; h.cur.copy(h.color); paintColor(h); drawArrow(h); }
  if (segMesh) { segMesh.instanceMatrix.needsUpdate = jointMesh.instanceMatrix.needsUpdate = headMesh.instanceMatrix.needsUpdate = true; }

  if (playing && !finished && arrows.length && remaining() === 0 && active === 0) doWin();

  // particles
  let pd = false;
  for (let i = 0; i < PMAX; i++) {
    const q = parts[i];
    if (q.life <= 0) { if (q.s) { partMesh.setMatrixAt(i, ZERO_M); q.s = 0; pd = true; } continue; }
    q.life -= dt; q.v.y -= 9 * dt; q.v.multiplyScalar(1 - dt * 0.8);
    q.p.addScaledVector(q.v, dt); q.r.x += dt * 5; q.r.y += dt * 7;
    const sc = q.s * Math.min(1, q.life / q.max * 2.5);
    tmpQ.setFromEuler(q.r);
    tmpM.compose(q.p, tmpQ, tmpS.set(sc, sc, sc));
    partMesh.setMatrixAt(i, tmpM); pd = true;
    if (q.life <= 0) q.s = 1;
  }
  if (pd) partMesh.instanceMatrix.needsUpdate = true;

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

buildLevel(level);
show('start');
updateHud(true);
requestAnimationFrame(frame);
window.__game = { pickAt: (x, y) => { const a = pick(x, y); return a ? a.id : -1; }, screenOf: i => { const a = arrows[i]; const v = root.localToWorld(v3(a.head.c2).multiplyScalar(0.5)); const f = v3(a.head.n).dot(camera.position.clone().normalize()); v.project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, f]; }, arrows: () => arrows, tap: i => tapArrow(arrows[i]), firstBlock, start: startLevel, setLevel: l => { level = l; } };
}
