/* Deep Rut — people: one skinned figure for drivers and for the workers around the valley */
(function () {
  'use strict';
  const DR = window.DR;
  const V3 = THREE.Vector3;

  // Face and white in one texture: the body's texture coordinates all sit on the white half, the
  // head's sphere wraps the right half, where the face is drawn round its front (u = 0.25).
  // Light, neutral tones: the skin colour comes from the vertex colours.
  let faceTex = null;
  function faceAtlas() {
    if (faceTex) return faceTex;
    const W = 512,
      H = 256;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const c = cv.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, W, H);
    const fx = W / 2 + 0.25 * (W / 2),
      fy = H * 0.5;
    // soft shading round the eyes and under the nose, cheeks a touch warmer
    const g = c.createRadialGradient(fx, fy + 6, 4, fx, fy + 6, 60);
    g.addColorStop(0, 'rgba(255,236,226,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(fx - 64, fy - 64, 128, 128);
    for (const s of [-1, 1]) {
      const ex = fx + s * 11,
        ey = fy - 12;
      c.fillStyle = 'rgba(120,90,80,0.35)';
      c.beginPath();
      c.ellipse(ex, ey + 2, 8, 5, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#f7f4ef';
      c.beginPath();
      c.ellipse(ex, ey, 5.5, 3.2, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#3a2a1e';
      c.beginPath();
      c.arc(ex + s * 0.5, ey, 2.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#120c08';
      c.beginPath();
      c.arc(ex + s * 0.5, ey, 1.1, 0, Math.PI * 2);
      c.fill();
      // brows
      c.strokeStyle = 'rgba(60,40,28,0.85)';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(ex - 6, ey - 7 + s * 0.3);
      c.quadraticCurveTo(ex, ey - 10, ex + 6, ey - 7 - s * 0.3);
      c.stroke();
    }
    // nose: a shadow line and a darker tip
    c.strokeStyle = 'rgba(140,100,85,0.5)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(fx + 1, fy - 8);
    c.lineTo(fx + 2.5, fy + 6);
    c.lineTo(fx - 2, fy + 8);
    c.stroke();
    // mouth
    c.strokeStyle = 'rgba(130,60,55,0.9)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(fx - 7, fy + 18);
    c.quadraticCurveTo(fx, fy + 21, fx + 7, fy + 18);
    c.stroke();
    // ears at the sides
    c.fillStyle = 'rgba(150,105,90,0.35)';
    for (const ux of [0.0, 0.5]) {
      c.beginPath();
      c.ellipse(W / 2 + ux * (W / 2), fy - 2, 5, 9, 0, 0, Math.PI * 2);
      c.fill();
    }
    faceTex = new THREE.CanvasTexture(cv);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    return faceTex;
  }

  const SKIN = [0xe2b896, 0xc98e66, 0xa96d48, 0x7b4a30, 0xd8a47c, 0xb57b55];
  const HAIR = [0x2a1e16, 0x16110d, 0x4a3422, 0x8a8278, 0x6a4a2a];
  // outfits: torso, sleeves, legs, boots, an optional vest and a hat
  const OUTFITS = {
    mechanic: [{ torso: 0x2b3a55, sleeve: 0x2b3a55, legs: 0x2b3a55, hat: 'cap', hatCol: 0xb23a2a }, { torso: 0x2f4a35, sleeve: 0x2f4a35, legs: 0x2f4a35, hat: 'cap', hatCol: 0x1f5c3a }],
    logger: [
      { torso: 0x8a2a20, sleeve: 0x8a2a20, legs: 0x3a4a66, vest: 0xc8e025, hat: 'hard', hatCol: 0xe07a1a },
      { torso: 0x2e4a7a, sleeve: 0x2e4a7a, legs: 0x4a4438, vest: 0xe8701e, hat: 'hard', hatCol: 0xe8c020 },
      { torso: 0x5a5a3a, sleeve: 0x5a5a3a, legs: 0x3a4a66, vest: 0xc8e025, hat: 'hard', hatCol: 0xf2f2ea },
    ],
    worker: [{ torso: 0x55583a, sleeve: 0x55583a, legs: 0x4a4438, hat: 'beanie', hatCol: 0x2a2a2a }, { torso: 0x6a4a30, sleeve: 0x6a4a30, legs: 0x3a4a66, hat: 'cap', hatCol: 0x2b4f8a }, { torso: 0x7a7a70, sleeve: 0x7a7a70, legs: 0x2e3440, hat: 'none' }],
    desert: [{ torso: 0xc9b48a, sleeve: 0xc9b48a, legs: 0x6a5a44, hat: 'brim', hatCol: 0x8a6a44 }],
    driver: [{ torso: 0x3c4a5a, sleeve: 0x3c4a5a, legs: 0x2e3440, hat: 'cap', hatCol: 0x232524 }],
  };

  // bones: 0 hips, 1 spine, 2 head, 3/4 left shoulder/elbow, 5/6 right, 7/8 left hip/knee, 9/10 right
  const BONE_POS = [
    [0, 0.95, 0, -1],
    [0, 0.05, 0, 0],
    [0, 0.6, 0, 1],
    [0.21, 0.53, 0, 1],
    [0, -0.3, 0, 3],
    [-0.21, 0.53, 0, 1],
    [0, -0.3, 0, 5],
    [0.1, -0.02, 0, 0],
    [0, -0.45, 0, 7],
    [-0.1, -0.02, 0, 0],
    [0, -0.45, 0, 9],
  ];

  // Build one person. o: { role, seed } -> { group, mesh, bones, pose }
  DR.makePerson = function (o) {
    o = o || {};
    let s = (o.seed || 1) * 9301 + 49297;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const set = OUTFITS[o.role] || OUTFITS.worker;
    const fit = Object.assign({}, set[Math.floor(rnd() * set.length)], o.outfit || {});
    const skin = new THREE.Color(o.skin !== undefined ? o.skin : SKIN[Math.floor(rnd() * SKIN.length)]);
    const hair = new THREE.Color(HAIR[Math.floor(rnd() * HAIR.length)]);
    const beard = o.beard !== undefined ? o.beard : rnd() < 0.4;
    const pos = [],
      nor = [],
      col = [],
      uv = [],
      si = [],
      sw = [];
    const tmpM = new THREE.Matrix4(),
      nm = new THREE.Matrix3(),
      v = new V3();
    const add = (geo, m, color, bone, faceUV) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      const P = g.attributes.position,
        N = g.attributes.normal,
        U = g.attributes.uv;
      nm.getNormalMatrix(m);
      const cc = new THREE.Color(color);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor.push(v.x, v.y, v.z);
        col.push(cc.r, cc.g, cc.b);
        if (faceUV && U) uv.push(0.5 + U.getX(i) * 0.5, U.getY(i));
        else uv.push(0.1, 0.5);
        si.push(bone, 0, 0, 0);
        sw.push(1, 0, 0, 0);
      }
    };
    const M = (x, y, z, rx, ry, rz, sx, sy, sz) => tmpM.clone().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new V3(sx || 1, sy || sx || 1, sz || sx || 1));
    const cyl = (r0, r1, h, seg) => new THREE.CylinderGeometry(r0, r1, h, seg || 8);
    // hips and torso; a vest over the top with two reflective bands
    add(new THREE.BoxGeometry(0.32, 0.2, 0.2), M(0, 0.95, 0), fit.legs, 0);
    add(cyl(0.19, 0.165, 0.56, 10), M(0, 1.31, 0, 0, 0, 0, 1, 1, 0.62), fit.torso, 1);
    add(new THREE.SphereGeometry(0.09, 8, 6), M(0, 1.56, 0, 0, 0, 0, 2.2, 0.7, 1.25), fit.torso, 1);
    if (fit.vest) {
      add(cyl(0.2, 0.175, 0.42, 10, true), M(0, 1.34, 0, 0, 0, 0, 1, 1, 0.66), fit.vest, 1);
      for (const y of [1.2, 1.36]) add(cyl(0.203, 0.19, 0.035, 10), M(0, y, 0, 0, 0, 0, 1, 1, 0.67), 0xcfd3d0, 1);
    }
    // neck, head with its face, hair, hat, beard
    add(cyl(0.05, 0.055, 0.1, 8), M(0, 1.63, 0), skin, 2);
    add(new THREE.SphereGeometry(0.11, 20, 14), M(0, 1.76, 0.005, 0, 0, 0, 0.9, 1.06, 0.98), skin, 2, true);
    if (fit.hat !== 'hard' && fit.hat !== 'brim') add(new THREE.SphereGeometry(0.112, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), M(0, 1.772, -0.008, -0.25, 0, 0, 0.93, 1.06, 1.0), hair, 2);
    if (fit.hat === 'cap') {
      add(new THREE.SphereGeometry(0.116, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), M(0, 1.79, -0.005, 0, 0, 0, 0.94, 1.0, 1.0), fit.hatCol, 2);
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 12, 1, false, -Math.PI / 2, Math.PI), M(0, 1.8, 0.09, 0.15, 0, 0, 1, 1, 1.1), fit.hatCol, 2);
    } else if (fit.hat === 'beanie') add(new THREE.SphereGeometry(0.118, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M(0, 1.785, -0.005, 0, 0, 0, 0.95, 1.05, 1.0), fit.hatCol, 2);
    else if (fit.hat === 'hard') {
      add(new THREE.SphereGeometry(0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M(0, 1.79, 0, 0, 0, 0, 0.98, 0.95, 1.05), fit.hatCol, 2);
      add(cyl(0.16, 0.16, 0.012, 16), M(0, 1.79, 0.012, 0, 0, 0, 0.95, 1, 1.05), fit.hatCol, 2);
    } else if (fit.hat === 'brim') {
      add(new THREE.SphereGeometry(0.118, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M(0, 1.8, 0, 0, 0, 0, 0.95, 1.1, 1.0), fit.hatCol, 2);
      add(cyl(0.2, 0.2, 0.01, 18), M(0, 1.8, 0, 0, 0, 0, 1, 1, 1), fit.hatCol, 2);
    }
    if (beard) add(new THREE.SphereGeometry(0.108, 14, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), M(0, 1.755, 0.012, 0, 0, 0, 0.9, 1.06, 0.98), hair, 2);
    // arms: upper arm, forearm and hand; legs: thigh, shin and boot
    for (const sd of [1, -1]) {
      const sx = sd * 0.21,
        sh = sd > 0 ? 3 : 5,
        el = sd > 0 ? 4 : 6;
      add(cyl(0.055, 0.048, 0.31, 8), M(sx, 1.38, 0), fit.sleeve, sh);
      add(cyl(0.047, 0.04, 0.27, 8), M(sx, 1.1, 0), fit.sleeve, el);
      add(new THREE.SphereGeometry(0.045, 8, 6), M(sx, 0.94, 0.01, 0, 0, 0, 0.8, 1.2, 1), skin, el);
      const hx = sd * 0.1,
        hp = sd > 0 ? 7 : 9,
        kn = sd > 0 ? 8 : 10;
      add(cyl(0.08, 0.065, 0.46, 8), M(hx, 0.71, 0), fit.legs, hp);
      add(cyl(0.062, 0.05, 0.42, 8), M(hx, 0.28, 0), fit.legs, kn);
      add(new THREE.BoxGeometry(0.11, 0.09, 0.26), M(hx, 0.045, 0.045), 0x3a2a1c, kn);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    if (!DR.personMat) DR.personMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: faceAtlas(), roughness: 0.82 });
    const mesh = new THREE.SkinnedMesh(geo, DR.personMat);
    const bones = BONE_POS.map((b) => {
      const bn = new THREE.Bone();
      bn.position.set(b[0], b[1], b[2]);
      return bn;
    });
    BONE_POS.forEach((b, i) => (b[3] < 0 ? mesh.add(bones[i]) : bones[b[3]].add(bones[i])));
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    const group = new THREE.Group();
    group.add(mesh);
    return { group, mesh, bones, phase: rnd() * 10, look: 0 };
  };

  // Poses: angles in radians on the joints. A seated driver: thighs forward, shins down, hands
  // up to the wheel.
  DR.posePerson = function (p, pose, t, k) {
    const B = p.bones;
    for (const b of B) b.rotation.set(0, 0, 0);
    k = k || {};
    B[0].position.y = 0.95;
    if (pose === 'seated') {
      B[0].position.y = 0.95;
      B[7].rotation.x = B[9].rotation.x = -1.45;
      B[8].rotation.x = B[10].rotation.x = 1.35;
      B[3].rotation.x = B[5].rotation.x = -0.85;
      B[4].rotation.x = B[6].rotation.x = -0.75;
      B[3].rotation.z = 0.18;
      B[5].rotation.z = -0.18;
      B[1].rotation.x = -0.08;
      // hands follow the wheel, the head looks into the turn
      const st = k.steer || 0;
      B[3].rotation.x += st * 0.25;
      B[5].rotation.x -= st * 0.25;
      B[2].rotation.y = -st * 0.35;
      B[1].rotation.y = -st * 0.06;
      return;
    }
    const br = Math.sin(t * 1.7 + p.phase) * 0.012;
    B[1].rotation.x = br;
    if (pose === 'walk' || pose === 'run') {
      const run = pose === 'run';
      const ph = t * (run ? 9 : 6.2) + p.phase;
      const a = run ? 0.75 : 0.45;
      B[7].rotation.x = Math.sin(ph) * a;
      B[9].rotation.x = -Math.sin(ph) * a;
      B[8].rotation.x = Math.max(0, -Math.cos(ph)) * a * 1.4;
      B[10].rotation.x = Math.max(0, Math.cos(ph)) * a * 1.4;
      B[3].rotation.x = -Math.sin(ph) * a * 0.8;
      B[5].rotation.x = Math.sin(ph) * a * 0.8;
      B[4].rotation.x = B[6].rotation.x = run ? -1.1 : -0.3;
      B[0].position.y = 0.95 + Math.abs(Math.cos(ph)) * (run ? 0.05 : 0.025);
      B[1].rotation.x = run ? 0.25 : 0.05;
      if (k.carry) {
        B[3].rotation.x = B[5].rotation.x = -0.9;
        B[4].rotation.x = B[6].rotation.x = -0.7;
      }
      return;
    }
    // standing: weight on one leg, arms hanging; work: hammering with the right arm; wave
    const sway = Math.sin(t * 0.5 + p.phase);
    B[0].rotation.z = sway * 0.03;
    B[7].rotation.z = -sway * 0.03;
    B[9].rotation.z = -sway * 0.03;
    B[3].rotation.z = 0.08;
    B[5].rotation.z = -0.08;
    B[4].rotation.x = B[6].rotation.x = -0.12;
    B[2].rotation.y = p.look || 0;
    if (pose === 'work') {
      const h = Math.max(0, Math.sin(t * 4.2 + p.phase));
      B[5].rotation.x = -1.1 - h * 0.7;
      B[6].rotation.x = -0.9 + h * 0.5;
      B[3].rotation.x = -0.7;
      B[4].rotation.x = -0.6;
      B[1].rotation.x = 0.18;
      B[2].rotation.x = 0.25;
    } else if (pose === 'wave') {
      B[3].rotation.z = 2.6;
      B[4].rotation.z = 0.4 + Math.sin(t * 9) * 0.45;
    } else if (pose === 'clip') {
      // reading a clipboard
      B[3].rotation.x = -1.0;
      B[4].rotation.x = -1.2;
      B[5].rotation.x = -0.9;
      B[6].rotation.x = -1.0;
      B[2].rotation.x = 0.35;
    }
  };

  // Workers around the valley: they stand, work or walk their rounds, turn to watch a truck
  // that comes close, wave when it slows by them, and step smartly out of the way of one
  // heading for them.
  const SPOTS = {
    garage: [
      { x: -4.5, z: -16.7, yaw: Math.PI, role: 'mechanic', beh: 'work' },
      { x: -9.0, z: 9.6, yaw: Math.PI * 0.6, role: 'worker', beh: 'idle' },
      { x: 8.5, z: -9, yaw: 0, role: 'worker', beh: 'walk', to: [8.5, 7] },
    ],
    kba: [
      { x: 14.6, z: -3.1, yaw: Math.PI / 2, role: 'mechanic', beh: 'work' },
      { x: 4.0, z: -5.0, yaw: -Math.PI / 2, role: 'mechanic', beh: 'clip' },
    ],
    fuel: [{ x: -7, z: 6, yaw: Math.PI / 2, role: 'worker', beh: 'idle' }],
    sawmill: [
      { x: -9, z: 9, yaw: 0, role: 'logger', beh: 'walk', to: [-9, -5], carry: true },
      { x: 7, z: -9, yaw: -Math.PI / 2, role: 'logger', beh: 'idle' },
    ],
    lumber: [{ x: 7, z: -8, yaw: -0.6, role: 'logger', beh: 'idle' }],
    logyard: [{ x: -8, z: 8, yaw: 2.4, role: 'logger', beh: 'clip' }],
    farm: [{ x: -7, z: 5, yaw: 1.2, role: 'worker', beh: 'idle' }],
    quarry: [{ x: 9, z: 7, yaw: -2.2, role: 'logger', beh: 'work' }],
    outpost: [{ x: -4.0, z: 5.6, yaw: Math.PI, role: 'desert', beh: 'idle' }],
  };

  class People {
    constructor(scene, W) {
      this.scene = scene;
      this.W = W;
      this.list = [];
      let seed = 3;
      for (const id in SPOTS) {
        const l = W.loc[id];
        if (!l) continue;
        for (const sp of SPOTS[id]) {
          const p = DR.makePerson({ role: sp.role, seed: seed++ });
          const x = l.x + sp.x,
            z = l.z + sp.z;
          p.group.position.set(x, W.T.height(x, z), z);
          p.group.rotation.y = sp.yaw;
          if (sp.beh === 'clip') {
            const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.015), new THREE.MeshStandardMaterial({ color: 0x8a6a46, roughness: 0.8 }));
            const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.26), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.9 }));
            paper.position.z = 0.009;
            board.add(paper);
            board.position.set(-0.02, -0.3, 0.08);
            board.rotation.x = -1.2;
            p.bones[4].add(board);
          }
          if (sp.beh === 'work') {
            const hammer = new THREE.Group();
            const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.32, 6), new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.8 }));
            const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: 0x5a5e60, roughness: 0.4, metalness: 0.8 }));
            head.position.y = 0.15;
            hammer.add(handle, head);
            hammer.position.set(0, -0.3, 0.05);
            hammer.rotation.x = 1.3;
            p.bones[6].add(hammer);
          }
          if (sp.carry) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.32), new THREE.MeshStandardMaterial({ color: 0xa07848, roughness: 0.8 }));
            box.position.set(0, 1.15, 0.32);
            box.castShadow = true;
            p.group.add(box);
            p.box = box;
          }
          scene.add(p.group);
          this.list.push({ p, sp, home: new V3(x, 0, z), yaw: sp.yaw, pos: new V3(x, 0, z), dir: 1, wait: 0, waveT: 0, dodge: null, t0: Math.random() * 10 });
        }
      }
    }
    update(dt, t, cam, fleet, player) {
      const T = this.W.T;
      for (const n of this.list) {
        const g = n.p.group;
        const d = Math.hypot(n.pos.x - cam.position.x, n.pos.z - cam.position.z);
        g.visible = d < 90;
        if (!g.visible) continue;
        // danger: a truck heading this way, close and quick
        let threat = null;
        for (const v of fleet) {
          const dx = n.pos.x - v.pos.x,
            dz = n.pos.z - v.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > v.spec.size[2] / 2 + 5) continue;
          const vel = Math.hypot(v.vel.x, v.vel.z);
          if (vel < 1.2) continue;
          if ((dx * v.vel.x + dz * v.vel.z) / (dist * vel) > 0.55) threat = v;
        }
        if (threat && !n.dodge) {
          // out of the way, to whichever side of the truck's path is nearer
          const vx = threat.vel.x,
            vz = threat.vel.z,
            vl = Math.hypot(vx, vz) || 1;
          const side = (n.pos.x - threat.pos.x) * -vz + (n.pos.z - threat.pos.z) * vx > 0 ? 1 : -1;
          n.dodge = new V3(n.pos.x + (-vz / vl) * side * 3.5, 0, n.pos.z + (vx / vl) * side * 3.5);
        }
        let pose = n.sp.beh === 'walk' ? 'idle' : n.sp.beh,
          target = null,
          speed = 0;
        if (n.dodge) {
          target = n.dodge;
          speed = 3.6;
          pose = 'run';
        } else if (n.sp.beh === 'walk') {
          const a = n.dir > 0 ? new V3(n.home.x + (n.sp.to[0] - n.sp.x), 0, n.home.z + (n.sp.to[1] - n.sp.z)) : n.home;
          if (n.wait > 0) n.wait -= dt;
          else {
            target = a;
            speed = 1.25;
            pose = 'walk';
          }
        } else if (n.pos.distanceTo(n.home) > 0.3) {
          target = n.home;
          speed = 1.3;
          pose = 'walk';
        }
        if (target) {
          const dx = target.x - n.pos.x,
            dz = target.z - n.pos.z,
            dl = Math.hypot(dx, dz);
          if (dl < 0.15) {
            if (n.dodge) n.dodge = null;
            else if (n.sp.beh === 'walk') {
              n.dir = -n.dir;
              n.wait = 2 + Math.random() * 3;
            }
          } else {
            const step = Math.min(dl, speed * dt);
            n.pos.x += (dx / dl) * step;
            n.pos.z += (dz / dl) * step;
            const want = Math.atan2(dx, dz);
            let dy = want - g.rotation.y;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            g.rotation.y += dy * Math.min(1, dt * 8);
          }
        } else if (!n.dodge) {
          let dy = n.yaw - g.rotation.y;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          g.rotation.y += dy * Math.min(1, dt * 3);
        }
        // watch the player's truck when it is near, and wave when it slows down by them
        n.p.look = 0;
        if (player) {
          const dx = player.pos.x - n.pos.x,
            dz = player.pos.z - n.pos.z,
            dist = Math.hypot(dx, dz);
          if (dist < 28 && pose !== 'run') {
            let rel = Math.atan2(dx, dz) - g.rotation.y;
            rel = Math.atan2(Math.sin(rel), Math.cos(rel));
            n.p.look = DR.clamp(rel, -1.1, 1.1);
            n.waveT -= dt;
            if (dist < 14 && Math.abs(player.speedF) < 3 && n.waveT < -25) n.waveT = 2.4;
            if (n.waveT > 0 && (pose === 'idle' || pose === 'clip')) pose = 'wave';
          }
        }
        g.position.set(n.pos.x, T.height(n.pos.x, n.pos.z), n.pos.z);
        DR.posePerson(n.p, pose, t + n.t0, { carry: !!n.p.box });
      }
    }
  }
  DR.People = People;
})();
