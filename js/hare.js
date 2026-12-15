/* Deep Rut — loader for the Hare 4x4's detailed model (assets/hare): quantized meshes in a
   JSON file (base64 payload) plus its textures. The game falls back to the procedural Hare
   when the files cannot be loaded. */
(function () {
  'use strict';
  const DR = window.DR;
  const BASE = DR.HARE_BASE || 'assets/hare/';
  const TEX = {
    body: ['body.jpg', true],
    mask: ['body_mask.png', false],
    plastic: ['plastic.jpg', true],
    metall: ['metall.jpg', true],
    metallN: ['metall_n.jpg', false],
    metallMR: ['metall_mr.jpg', false],
    tire: ['tire.jpg', true],
    cap: ['cap.jpg', true],
    plate: ['plate.jpg', true],
    stop: ['stop.jpg', true],
    signal: ['signal.jpg', true],
  };
  const A = (DR.HareAsset = { ready: false, failed: false, J: null, parts: null, tex: {} });

  function b64(s) {
    const bin = atob(s);
    const n = bin.length,
      u = new Uint8Array(n);
    for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }

  function geom(B, m) {
    const g = new THREE.BufferGeometry();
    const q = new Int16Array(B, m.pos, m.v * 3),
      p = new Float32Array(m.v * 3),
      s = m.qp;
    for (let i = 0; i < m.v * 3; i += 3) {
      p[i] = s[0] + q[i] * s[3];
      p[i + 1] = s[1] + q[i + 1] * s[4];
      p[i + 2] = s[2] + q[i + 2] * s[5];
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(B, m.nrm, m.v * 4), 4, true));
    if (m.uv !== undefined) {
      const qu = new Uint16Array(B, m.uv, m.v * 2),
        u = new Float32Array(m.v * 2),
        k = m.qu;
      for (let i = 0; i < m.v * 2; i += 2) {
        u[i] = k[0] + qu[i] * k[2];
        u[i + 1] = k[1] + qu[i + 1] * k[3];
      }
      g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    }
    g.setIndex(new THREE.BufferAttribute(m.i32 ? new Uint32Array(B, m.idx, m.i) : new Uint16Array(B, m.idx, m.i), 1));
    g.computeBoundingSphere();
    return g;
  }

  async function fetchText(url, onBytes) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + ': ' + res.status);
    if (!res.body || !res.body.getReader || !onBytes) return res.text();
    const rd = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      onBytes(got);
    }
    const all = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) {
      all.set(c, o);
      o += c.length;
    }
    return new TextDecoder().decode(all);
  }

  // lod: '' (full detail) or 'm' (lighter, for phones)
  A.load = async function (lod, onBytes) {
    if (A.ready) return A;
    try {
      const text = await fetchText(BASE + (lod === 'm' ? 'hare_m.json' : 'hare.json'), onBytes);
      const J = JSON.parse(text);
      const B = b64(J.bin);
      delete J.bin;
      const parts = {};
      for (const m of J.meshes) (parts[m.part] = parts[m.part] || []).push({ geo: geom(B, m), mat: m.mat });
      const tl = new THREE.TextureLoader();
      await Promise.all(
        Object.keys(TEX).map(
          (k) =>
            new Promise((ok, bad) => {
              tl.load(
                BASE + TEX[k][0],
                (t) => {
                  t.colorSpace = TEX[k][1] ? THREE.SRGBColorSpace : THREE.NoColorSpace;
                  t.anisotropy = 8;
                  A.tex[k] = t;
                  ok();
                },
                undefined,
                bad
              );
            })
        )
      );
      A.J = J;
      A.parts = parts;
      A.ready = true;
    } catch (e) {
      console.warn('Hare model not loaded, using the built-in one', e);
      A.failed = true;
    }
    return A;
  };
})();
