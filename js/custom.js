/* Deep Rut — Khan Bahadar Autos customize screen: parts, upgrades, paint and supplies */
(function () {
  'use strict';
  const DR = window.DR;
  const $ = (id) => document.getElementById(id);
  const h = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const money = (n) => DR.fmtMoney(n);

  // small line icons for the categories (24x24, stroked)
  const ICON = {
    front: 'M3 15h18M5 15V9h14v6M7 9V7h10v2M6 18h3M15 18h3',
    visor: 'M3 9c4-3 14-3 18 0l-2 3H5zM7 15h10',
    roof: 'M3 13h18M5 13V9h14v4M7 9V6M12 9V6M17 9V6M4 6h16',
    rear: 'M5 5h14v12H5zM9 5v12M5 11h4M14 20h5M7 20h3',
    sides: 'M3 14h18M5 14l2-5h10l2 5M6 18h12',
    flaps: 'M6 4v9l2 3h2V4M14 4v9l2 3h2V4',
    under: 'M3 10h18l-3 5H6zM8 18h8',
    lights: 'M4 8h16v5H4zM7 13v3M17 13v3M8 5l1 3M16 5l-1 3',
    snorkel: 'M14 20V8a4 4 0 0 1 4-4h2M10 20h8',
    winch: 'M6 8h12v8H6zM12 16v4M9 4h6',
    susp: 'M8 3v4l4 2-4 2 4 2-4 2 4 2v4M16 3v18',
    lift: 'M12 20V5M7 10l5-5 5 5M5 20h14',
    tyres: 'M12 3a9 9 0 1 0 0.01 0M12 8a4 4 0 1 0 0.01 0',
    size: 'M4 20L20 4M14 4h6v6M10 20H4v-6',
    rims: 'M12 3a9 9 0 1 0 0.01 0M12 8v8M8 12h8M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6',
    engine: 'M4 9h3l2-3h6v3h3v8h-3v2H8l-2-3H4z',
    gears: 'M12 8a4 4 0 1 0 0.01 0M12 2v3M12 19v3M2 12h3M19 12h3',
    diff: 'M5 11h14v8H5zM8 11V8a4 4 0 0 1 8 0v3',
    tank: 'M6 4h9v16H6zM15 9h3v7a2 2 0 0 0 2 2',
    air: 'M12 4a8 8 0 1 0 0.01 0M12 9a3 3 0 1 0 0.01 0M12 2v4',
    paint: 'M4 15l7-7 5 5-7 7H4zM14 6l3-3 4 4-3 3',
    livery: 'M3 7h18v10H3zM3 12h6l3-5M12 17l3-5h6',
    rimcol: 'M12 3a9 9 0 1 0 0.01 0M12 9a3 3 0 1 0 0.01 0',
    roofcol: 'M3 12l9-7 9 7M6 10v9h12v-9',
    stripes: 'M3 9h18M3 13h18M3 17h18',
    fuel: 'M6 5h8v15H6zM14 8l3 3v6a2 2 0 0 0 2 2',
    repair: 'M4 9h16v10H4zM9 9V6h6v3M4 13h16',
    boards: 'M5 4h5v16H5zM14 4h5v16h-5zM5 8h5M5 12h5M5 16h5M14 8h5M14 12h5M14 16h5',
  };
  const svg = (k, cls) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    if (cls) s.setAttribute('class', cls);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ICON[k] || ICON.front);
    s.appendChild(p);
    return s;
  };

  const LIVERIES = { hare: ['Factory teal', 'Forest green', 'Desert sand'], moose: ['Rust red', 'Olive drab'] };
  const pctTxt = (x) => Math.round(x * 100) + '%';

  // Every category, in the three tabs. A category lists items {id, name, price, rank, info, stats};
  // `parts` categories store the fitted id in up.parts, the rest a number in up[key]. Paint-like
  // categories charge for every change; everything else is bought once and kept.
  function categories(v) {
    const base = v.base,
      C = [];
    const partStats = (it) => {
      const st = [];
      const scale = DR.clamp(base.mass / 2050, 0.5, 4);
      if (it.kg) st.push('+' + Math.round(it.kg * scale) + ' kg');
      if (it.slots) st.push('+' + it.slots + ' supply slot' + (it.slots > 1 ? 's' : ''));
      for (const d in it.protect || {}) st.push(`${d === 'belly' ? 'Underside' : d[0].toUpperCase() + d.slice(1)} damage −${pctTxt(it.protect[d])}`);
      if (it.travel > 1) st.push('More axle flex');
      if (it.travel < 1) st.push('Less sag under load');
      if (it.mudK) st.push('Less mud on the body');
      if (it.lamps) st.push('Spot lamps');
      if (it.bead) st.push('Better aired down');
      return st;
    };
    for (const cat of ['front', 'visor', 'roof', 'rear', 'sides', 'flaps']) {
      const items = DR.partsFor(base, cat);
      if (items.length < 2) continue;
      C.push({ key: cat, group: 'body', name: DR.PARTS[cat].name, icon: cat, parts: true, items: items.map((it) => Object.assign({}, it, { stats: partStats(it) })) });
    }
    const E = DR.EQUIP,
      U = DR.UPGRADES,
      M = DR.MODS;
    const toggle = (key, off, e, stats) => [
      { id: 0, name: off, price: 0, info: 'Not fitted.' },
      { id: 1, name: e.name, price: e.price, rank: e.rank, info: e.info, stats },
    ];
    C.push({ key: 'under', group: 'body', name: 'Underbody', icon: 'under', up: 'skid', items: toggle('skid', 'Bare underside', E.skid, ['Underside damage −45%', 'Slides over rock']) });
    C.push({ key: 'lights', group: 'body', name: 'Light bar', icon: 'lights', up: 'lightbar', items: toggle('lightbar', 'Stock headlights', E.lightbar, ['Brighter, wider lights']) });
    const levels = (u, infos, stats) => u.levels.map((nm, i) => ({ id: i, name: nm, price: u.price[i], rank: u.rank[i], info: (infos && infos[i]) || (i ? 'An upgrade over stock.' : 'As it came from the factory.'), stats: stats ? stats[i] : [] }));
    if (!base.snorkel) C.push({ key: 'snorkel', group: 'body', name: 'Snorkel', icon: 'snorkel', up: 'snorkel', items: levels(U.snorkel, ['The intake under the bonnet: deep water drowns the engine.', 'A raised air intake up the windscreen pillar: wade a metre deeper.'], [[], ['+1 m wading depth']]) });
    C.push({ key: 'winch', group: 'body', name: 'Winch', icon: 'winch', up: 'winch', items: levels(U.winch, ['The factory winch.', 'A bigger drum and motor: pulls harder and reaches further.'], [[], ['Pull +60%', 'Reach +6 m']]) });
    const tSusp = DR.PARTS.susp.items.map((it) => Object.assign({}, it, { stats: partStats(it) }));
    C.push({ key: 'susp', group: 'chassis', name: 'Suspension', icon: 'susp', parts: true, items: tSusp });
    C.push({ key: 'lift', group: 'chassis', name: 'Lift kit', icon: 'lift', up: 'lift', items: levels(M.lift, ['Stock ride height.', 'Five centimetres more clearance over ruts and rocks.', 'Ten centimetres up: clears a lot, rolls more.'], [[], ['+5 cm clearance'], ['+10 cm clearance', 'Higher centre of mass']]) });
    C.push({ key: 'tyres', group: 'chassis', name: 'Tyres', icon: 'tyres', up: 'tires', items: levels(U.tires, DR.TYRE_INFO) });
    C.push({ key: 'size', group: 'chassis', name: 'Tyre size', icon: 'size', up: 'size', items: levels(M.size, ['Stock size.', 'Six percent taller: floats better, climbs more.', 'Twelve percent taller: the biggest that fit.'], [[], ['+6% diameter'], ['+12% diameter']]) });
    C.push({ key: 'rims', group: 'chassis', name: 'Rims', icon: 'rims', parts: true, items: DR.PARTS.rims.items.map((it) => Object.assign({}, it, { stats: partStats(it) })) });
    C.push({ key: 'engine', group: 'chassis', name: 'Engine', icon: 'engine', up: 'engine', items: levels(U.engine, ['The factory engine.', 'Remapped and breathing better: more pull everywhere.', 'A heavy-duty build: much more torque, a little thirstier.'], [[], ['Power +16%'], ['Power +32%', 'Fuel use +10%']]) });
    C.push({ key: 'gears', group: 'chassis', name: 'Gearbox', icon: 'gears', up: 'crawl', items: toggle('crawl', 'Stock low range', E.crawl, ['Low-range pull +35%', 'Low-range speed −20%']) });
    if (!base.diffLock) C.push({ key: 'diff', group: 'chassis', name: 'Diff lock', icon: 'diff', up: 'diff', items: levels(U.diff, ['Open differentials: one spinning wheel takes all the drive.', 'Lockers: both wheels on an axle turn together.'], [[], ['Diff lock button']]) });
    C.push({ key: 'tank', group: 'chassis', name: 'Fuel tank', icon: 'tank', up: 'tank', items: levels(U.tank, ['The factory tank.', 'A long-range tank: half as much fuel again.'], [[], ['Fuel +50%']]) });
    C.push({ key: 'air', group: 'chassis', name: 'Tyre pressure', icon: 'air', up: 'ctis', items: toggle('ctis', 'Fixed pressure', E.ctis, ['Air-down button']) });
    // style: paid per change
    C.push({ key: 'paint', group: 'style', name: 'Paint', icon: 'paint', up: 'paint', per: true, swatch: true, items: DR.PAINTS.map((p, i) => ({ id: i, name: p.name, price: i ? DR.MOD_PRICE.paint : 0, hex: p.hex, info: 'Resprayed in the paint booth.' })) });
    const liv = LIVERIES[base.id];
    if (liv) C.push({ key: 'livery', group: 'style', name: 'Livery', icon: 'livery', up: 'livery', per: true, free: true, items: liv.map((nm, i) => ({ id: i, name: nm, price: 0, info: 'A factory paint scheme, swapped for free.' })) });
    C.push({ key: 'rimcol', group: 'style', name: 'Rim colour', icon: 'rimcol', up: 'rims', per: true, swatch: true, items: DR.RIMS.map((p, i) => ({ id: i, name: p.name, price: i ? DR.MOD_PRICE.rims : 0, hex: p.hex, info: 'Powder-coated rims.' })) });
    if (base.id === 'hare') {
      C.push({ key: 'roofcol', group: 'style', name: 'Roof colour', icon: 'roofcol', up: 'roof', per: true, swatch: true, items: DR.ROOFS.map((p, i) => ({ id: i, name: p.name, price: DR.MOD_PRICE.roof, hex: p.v === 'body' ? null : p.v === null ? 0xe8e6df : p.v, info: 'The roof panel in a colour of its own.' })) });
      C.push({ key: 'stripes', group: 'style', name: 'Stripes', icon: 'stripes', up: 'stripes', per: true, items: [{ id: 1, name: 'Retro stripes', price: DR.MOD_PRICE.stripes, info: 'The rainbow stripes down the sides.' }, { id: 0, name: 'No stripes', price: DR.MOD_PRICE.stripes, info: 'Plain sides.' }] });
    }
    return C;
  }
  // where the camera looks for each category
  const FOCUS = { front: 'front', visor: 'front', under: 'low', lights: 'roof', snorkel: 'front', winch: 'front', roof: 'roof', rear: 'rear', sides: 'side', flaps: 'wheel', susp: 'wheel', lift: 'wheel', tyres: 'wheel', size: 'wheel', rims: 'wheel', engine: 'side', gears: 'side', diff: 'low', tank: 'side', air: 'wheel' };

  class Customize {
    constructor(game) {
      this.g = game;
      this.group = 'body';
      this.cat = 'front';
      this.sel = null;
      this.open = false;
      document.querySelectorAll('#custom .cu-tabs button').forEach((b) =>
        b.addEventListener('click', () => {
          this.group = b.dataset.g;
          const first = this.cats.find((c) => c.group === this.group);
          this.cat = first ? first.key : this.cat;
          this.sel = null;
          this.render();
        })
      );
      $('cuClose').addEventListener('click', () => this.g.closeCustomize());
    }
    show(v) {
      this.v = v;
      this.open = true;
      this.cats = categories(v);
      if (!this.cats.find((c) => c.key === this.cat)) this.cat = this.cats[0].key;
      this.sel = null;
      $('custom').classList.remove('hidden');
      this.render();
    }
    hide() {
      this.open = false;
      $('custom').classList.add('hidden');
    }
    // the fitted value of a category, and whether an item is owned
    fitted(c) {
      const up = this.v.up;
      if (c.parts) return (up.parts && up.parts[c.key]) || c.items[0].id;
      if (c.key === 'stripes') return up.stripes === 0 ? 0 : 1;
      if (c.key === 'roofcol') return up.roof || 0;
      return up[c.up] || 0;
    }
    owned(c, it) {
      if (c.per) return false;
      if (it.id === c.items[0].id) return true;
      const own = this.v.up.own || {};
      return !!own[c.key + ':' + it.id] || this.fitted(c) === it.id;
    }
    render() {
      const g = this.g,
        P = g.P,
        v = this.v;
      this.cats = categories(v);
      $('cuName').textContent = v.base.name;
      $('cuMoney').textContent = money(P.s.money);
      $('cuRank').textContent = 'R' + P.rank;
      document.querySelectorAll('#custom .cu-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.g === this.group));
      // category list with the open category's items
      const list = $('cuList');
      list.textContent = '';
      for (const c of this.cats.filter((x) => x.group === this.group)) {
        const cur = this.fitted(c);
        const curIt = c.items.find((i) => i.id === cur) || c.items[0];
        const row = h('button', 'cu-cat' + (c.key === this.cat ? ' on' : ''));
        row.appendChild(svg(c.icon, 'ic'));
        const tx = h('span', 'tx');
        tx.appendChild(h('b', '', c.name));
        tx.appendChild(h('small', '', curIt.name));
        row.appendChild(tx);
        row.addEventListener('click', () => {
          this.cat = c.key;
          this.sel = null;
          this.render();
        });
        list.appendChild(row);
        if (c.key !== this.cat) continue;
        const items = h('div', 'cu-items' + (c.swatch ? ' cu-sw' : ''));
        for (const it of c.items) {
          const on = it.id === cur;
          const locked = it.rank && P.rank < it.rank;
          const b = h('button', 'cu-item' + (on ? ' fit' : '') + ((this.sel === null ? on : this.sel === it.id) ? ' sel' : '') + (locked ? ' lock' : ''));
          if (c.swatch) {
            const sw = h('i', 'chip');
            sw.style.background = it.hex === null || it.hex === undefined ? 'linear-gradient(135deg, #8a8f8c, #3d4240)' : '#' + it.hex.toString(16).padStart(6, '0');
            b.appendChild(sw);
          }
          b.appendChild(h('span', 'nm', it.name));
          const right = on ? '✓' : locked ? 'Rank ' + it.rank : this.owned(c, it) ? 'Owned' : it.price ? money(it.price) : c.free ? 'Free' : '';
          b.appendChild(h('span', 'pr' + (on ? ' ok' : ''), right));
          b.addEventListener('click', () => {
            this.sel = it.id;
            this.render();
          });
          items.appendChild(b);
        }
        list.appendChild(items);
      }
      this.detail();
      this.supplies();
      g.customFocus(FOCUS[this.cat] || 'all');
    }
    detail() {
      const g = this.g,
        P = g.P,
        el = $('cuDetail');
      el.textContent = '';
      const c = this.cats.find((x) => x.key === this.cat);
      if (!c) return;
      const cur = this.fitted(c);
      const it = c.items.find((i) => i.id === (this.sel === null ? cur : this.sel)) || c.items[0];
      el.appendChild(h('small', 'cu-kicker', c.name));
      el.appendChild(h('h3', '', it.name));
      el.appendChild(h('p', '', it.info || ''));
      if (it.stats && it.stats.length) {
        const st = h('div', 'cu-stats');
        for (const s of it.stats) st.appendChild(h('span', '', s));
        el.appendChild(st);
      }
      const on = it.id === cur;
      const locked = it.rank && P.rank < it.rank;
      const owned = this.owned(c, it);
      const cost = owned || c.free ? 0 : it.price || 0;
      const row = h('div', 'cu-act');
      if (on) row.appendChild(h('span', 'cu-fitted', 'Fitted'));
      else if (locked) row.appendChild(h('span', 'cu-lock', 'Reach rank ' + it.rank + ' to fit this'));
      else {
        const b = h('button', 'btn primary', cost ? (c.per ? 'Apply ' : 'Buy and fit ') + money(cost) : 'Fit');
        b.disabled = P.s.money < cost;
        b.addEventListener('click', () => {
          if (g.fitItem(this.v, c, it, cost)) {
            this.sel = null;
            this.render();
          }
        });
        row.appendChild(b);
        if (cost && P.s.money < cost) row.appendChild(h('span', 'cu-lock', 'Not enough money'));
      }
      el.appendChild(row);
    }
    // supply slots: tap a kind to add one, tap a filled slot to take it out again (refunded)
    supplies() {
      const g = this.g,
        P = g.P,
        v = this.v,
        el = $('cuSup');
      el.textContent = '';
      const n = v.spec.slots,
        sup = v.up.sup || [];
      const head = h('div', 'cu-sh');
      head.appendChild(h('b', '', 'Supplies'));
      head.appendChild(h('span', '', `${sup.length} / ${n} slots`));
      el.appendChild(head);
      const slots = h('div', 'cu-slots');
      for (let i = 0; i < n; i++) {
        const k = sup[i];
        const b = h('button', 'cu-slot' + (k ? ' full' : ''));
        b.setAttribute('aria-label', k ? DR.SUPPLY[k].name + ': take out' : 'Empty slot');
        if (k) b.appendChild(svg(k));
        b.addEventListener('click', () => {
          if (k) {
            g.removeSupply(v, i);
            this.render();
          }
        });
        slots.appendChild(b);
      }
      el.appendChild(slots);
      const add = h('div', 'cu-add');
      for (const k in DR.SUPPLY) {
        const S = DR.SUPPLY[k];
        const b = h('button', 'btn', '');
        b.appendChild(svg(k));
        b.appendChild(h('span', '', `${S.name} ${money(S.price)}`));
        b.title = S.info;
        b.disabled = sup.length >= n || P.s.money < S.price;
        b.addEventListener('click', () => {
          g.addSupply(v, k);
          this.render();
        });
        add.appendChild(b);
      }
      const fill = h('button', 'btn primary', 'Fill slots');
      const left = n - sup.length;
      fill.disabled = left <= 0;
      fill.addEventListener('click', () => {
        g.fillSupplies(v);
        this.render();
      });
      add.appendChild(fill);
      el.appendChild(add);
    }
  }
  DR.Customize = Customize;
  DR.supplyIcon = svg;
})();
