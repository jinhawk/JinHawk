/* Deep Rut — pause menu tabs: contracts, garage (fleet, upgrades, dealer), records */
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
  const btn = (text, fn, opts) => {
    const b = h('button', 'btn' + (opts && opts.primary ? ' primary' : ''), text);
    if (opts && opts.disabled) b.disabled = true;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      fn();
    });
    return b;
  };
  const bar = (f) => {
    const t = h('div', 'track');
    const i = h('i');
    i.style.width = Math.round(DR.clamp(f, 0, 1) * 100) + '%';
    t.appendChild(i);
    return t;
  };
  const capText = (sp) => {
    if (!sp.cap) return 'No cargo bed';
    const parts = [];
    for (const k of sp.kinds) {
      const n = Math.floor(sp.cap / DR.CARGO[k].size);
      parts.push(`${n} ${DR.CARGO[k].name.toLowerCase()}`);
    }
    return 'Carries ' + parts.join(', ');
  };

  // off-road ratings out of five, from the spec (upgrades included for trucks you own)
  const RATINGS = [
    ['Speed', (s) => s.top / 21],
    ['Power', (s) => s.power / s.mass / 0.05],
    ['Mud', (s) => 0.15 + s.wheelR * 0.6 + (s.mudGrip - 1) * 1.2 + (s.diffLock ? 0.12 : 0) + (s.axles.length - 2) * 0.05 + ((s.wheelR * 2 * s.wheelW * s.axles.length * 2) / (s.mass / 1000)) * 0.08 - (s.mass / 16000) * 0.15],
    ['Agility', (s) => 1.2 - s.size[2] / 9 + (s.maxSteer - 0.5) * 2],
    ['Cargo', (s) => s.cap / 6],
  ];
  const rates = (sp) => {
    const box = h('div', 'rates');
    for (const [name, f] of RATINGS) {
      const n = Math.max(sp.cap || name !== 'Cargo' ? 1 : 0, Math.round(DR.clamp(f(sp), 0, 1) * 5));
      const r = h('div', 'rate', name);
      const p = h('div', 'pips');
      for (let i = 0; i < 5; i++) p.appendChild(h('i', i < n ? 'on' : ''));
      r.appendChild(p);
      box.appendChild(r);
    }
    return box;
  };
  const chips = (sp) => {
    const box = h('div', 'chips');
    const drive = `${sp.axles.length * 2}x${sp.axles.filter((a) => a.drive).length * 2}`;
    for (const t of [drive, (sp.mass / 1000).toFixed(1) + ' t', Math.round(sp.power) + ' kW', sp.diffLock ? 'Diff lock' : 'Open diffs', sp.snorkel ? 'Snorkel' : null, sp.winch ? 'Winch' : null]) if (t) box.appendChild(h('span', '', t));
    return box;
  };

  const LIVERIES = { hare: ['Factory teal', 'Forest green', 'Desert sand'], moose: ['Rust red', 'Olive drab'] };

  class Menu {
    constructor(game) {
      this.g = game;
      this.tab = 'jobs';
      this.sel = null;
      document.querySelectorAll('.tabs button').forEach((b) =>
        b.addEventListener('click', () => {
          this.tab = b.dataset.tab;
          this.render();
        })
      );
    }
    render() {
      const g = this.g,
        P = g.P;
      $('mMoney').textContent = money(P.s.money);
      const ri = P.rankInfo();
      $('mRank').textContent = 'R' + ri.rank;
      $('mXp').style.transform = `scaleX(${ri.frac.toFixed(3)})`;
      $('mTruck').textContent = g.v.base.name + (g.v.cargo && g.v.cargo.n ? ` · ${g.v.cargo.n} × ${DR.CARGO[g.v.cargo.kind].name.toLowerCase()}` : '');
      if (g.maps && g.maps.revealedPct) $('mExplored').textContent = Math.round(g.maps.revealedPct() * 100) + '% explored';
      document.querySelectorAll('.tabs button').forEach((b) => {
        const on = b.dataset.tab === this.tab;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      for (const id of ['jobs', 'garage', 'shop', 'records', 'settings']) $('tab-' + id).classList.toggle('hidden', id !== this.tab);
      if (this.tab === 'jobs') this.jobs();
      else if (this.tab === 'garage') this.garage();
      else if (this.tab === 'shop') this.shop();
      else if (this.tab === 'records') this.records();
      g.drawBigMap();
      const v = g.v;
      $('bDump').disabled = !(v.cargo && v.cargo.n);
    }

    // ---------------- contracts ----------------
    jobs() {
      const g = this.g,
        P = g.P,
        L = g.W.loc;
      const el = $('tab-jobs');
      el.textContent = '';
      const tracked = P.tracked();
      const act = P.active();
      if (!act.length) el.appendChild(h('p', 'note', 'Every contract is done for now. Chase medals, caches and achievements.'));
      for (const c of act) {
        const d = h('div', 'job' + (tracked === c ? ' tracked' : '') + (c.side ? ' side' : ''));
        const t = h('h4', '', c.title);
        if (c.side) t.prepend(h('span', 'tag', 'Side job'));
        t.appendChild(h('small', '', `${money(c.reward[0])} · ${c.reward[1]} XP`));
        d.appendChild(t);
        d.appendChild(h('p', '', c.brief));
        let meta = '';
        if (c.type === 'scout') meta = 'Reach: ' + L[c.to].name;
        else if (c.type === 'recover') meta = `Find the ${DR.SPECS[c.veh].name} and drive it to the ${L[c.to].name}`;
        else {
          const kind = DR.CARGO[c.kind].name;
          meta = `${kind}: ${L[c.from].name} → ${L[c.to].name} · ${P.progressOf(c)}/${c.n}`;
          const trucks = DR.VEHICLE_ORDER.filter((id) => DR.SPECS[id].kinds.includes(c.kind)).map((id) => DR.SPECS[id].name.split(' ')[0]);
          meta += ' · fits: ' + trucks.join(', ');
        }
        d.appendChild(h('div', 'meta', meta));
        if (c.type === 'deliver') d.appendChild(bar(P.progressOf(c) / c.n));
        if (tracked !== c)
          d.appendChild(
            btn('Track', () => {
              P.track(c.id);
              this.render();
            })
          );
        else d.appendChild(h('p', 'note', 'Tracking: shown on the compass and map'));
        el.appendChild(d);
      }
      // trials
      el.appendChild(h('div', 'sub', 'Timed trials'));
      for (const t of DR.TRIALS) {
        const d = h('div', 'job trial' + (P.rank < t.rank ? ' locked' : ''));
        const hd = h('h4', '', t.title);
        const m = P.s.medals[t.id];
        hd.appendChild(h('small', '', m !== undefined ? DR.MEDALS[m] + ' · ' + DR.fmtTime(P.s.best[t.id]) : P.s.best[t.id] ? 'Best ' + DR.fmtTime(P.s.best[t.id]) : 'No time yet'));
        d.appendChild(hd);
        d.appendChild(h('p', '', `${L[t.from].name} → ${L[t.to].name}. Gold ${t.medals[0]} s, silver ${t.medals[1]} s, bronze ${t.medals[2]} s.`));
        if (P.rank < t.rank) d.appendChild(h('p', 'note', 'Needs rank ' + t.rank));
        else if (g.trial) d.appendChild(h('p', 'note', 'A trial is running'));
        else if (g.zoneOf(g.v) === L[t.from])
          d.appendChild(
            btn(
              'Start now',
              () => {
                g.startTrial(t);
                g.closeMenu();
              },
              { primary: true }
            )
          );
        else d.appendChild(h('p', 'note', `Start at the ${L[t.from].name}`));
        el.appendChild(d);
      }
      // locked and done
      const locked = DR.CONTRACTS.filter((c) => !P.isDone(c.id) && !P.available(c));
      if (locked.length) {
        el.appendChild(h('div', 'sub', 'Coming up'));
        for (const c of locked.slice(0, 5)) {
          const d = h('div', 'job locked');
          const t = h('h4', '', c.title);
          t.appendChild(h('small', '', money(c.reward[0])));
          d.appendChild(t);
          d.appendChild(h('p', 'note', P.lockReason(c)));
          el.appendChild(d);
        }
      }
      const done = DR.CONTRACTS.filter((c) => P.isDone(c.id));
      el.appendChild(h('div', 'sub', `Completed ${done.length} of ${DR.CONTRACTS.length}`));
      if (done.length) el.appendChild(h('p', 'note', done.map((c) => c.title).join(' · ')));
    }

    // ---------------- garage ----------------
    garage() {
      const g = this.g,
        P = g.P;
      const el = $('tab-garage');
      el.textContent = '';
      if (!this.sel || !g.fleet.includes(this.sel)) this.sel = g.v;
      el.appendChild(h('div', 'sub', 'Your trucks'));
      for (const v of g.fleet) {
        if (!v.owned && v !== g.v) continue;
        const d = h('div', 'gcard' + (v === g.v ? ' on' : ''));
        const t = h('h4', '', v.base.name);
        t.appendChild(h('small', '', v.owned ? (v === g.v ? 'Driving' : Math.round(v.pos.distanceTo(g.v.pos)) + ' m away') : 'Recovering'));
        d.appendChild(t);
        d.appendChild(h('p', '', v.base.role));
        d.appendChild(chips(v.spec));
        d.appendChild(rates(v.spec));
        const c = v.cargo && v.cargo.n ? ` · ${v.cargo.n} × ${DR.CARGO[v.cargo.kind].name.toLowerCase()}` : '';
        d.appendChild(h('p', '', `Fuel ${Math.round((v.fuel / v.spec.fuelCap) * 100)}% · Damage ${Math.round((v.damage / v.spec.dmgMax) * 100)}%${c}`));
        const row = h('div', 'btnrow');
        if (v !== g.v)
          row.appendChild(
            btn('Drive', () => {
              g.activate(g.fleet.indexOf(v));
              g.closeMenu();
            })
          );
        if (v.owned)
          row.appendChild(
            btn(v === g.v ? 'Workshop' : this.sel === v ? 'Hide upgrades' : 'Upgrades', () => {
              if (v === g.v) this.tab = 'shop';
              else this.sel = this.sel === v ? null : v;
              this.render();
            })
          );
        d.appendChild(row);
        if (this.sel === v && v.owned && v !== g.v) d.appendChild(this.upgrades(v));
        el.appendChild(d);
      }
      // dealer
      el.appendChild(h('div', 'sub', 'Dealer'));
      for (const id of DR.VEHICLE_ORDER) {
        if (P.owns(id)) continue;
        const sp = DR.SPECS[id];
        const d = h('div', 'gcard');
        const t = h('h4', '', sp.name);
        t.appendChild(h('small', '', sp.price ? money(sp.price) : 'Not for sale'));
        d.appendChild(t);
        d.appendChild(h('p', '', sp.role));
        d.appendChild(chips(sp));
        d.appendChild(rates(sp));
        d.appendChild(h('p', '', capText(sp)));
        const lost = g.W.abandoned.find((a) => a.id === id);
        if (lost) d.appendChild(h('p', 'note', id === 'beaver' ? 'One is bogged down by the lake shore. Recover it for free.' : 'One sits up by the radio mast. Recover it for free.'));
        if (sp.price) {
          const can = P.rank >= sp.rank && P.s.money >= sp.price;
          d.appendChild(btn(P.rank < sp.rank ? 'Needs rank ' + sp.rank : 'Buy ' + money(sp.price), () => g.buy(id), { disabled: !can, primary: can }));
        }
        el.appendChild(d);
      }
    }
    upgrades(v, opts) {
      opts = opts || {};
      const g = this.g,
        P = g.P;
      const box = h('div', 'tab');
      const here = g.inShop(v);
      if (!here) box.appendChild(h('p', 'note', `Drive the ${v.base.name} into the Khan Bahadar Autos yard, just east of the depot, to fit upgrades or repaint.`));
      const liv = LIVERIES[v.base.id];
      if (liv && !opts.noLivery) {
        const cur = v.up.livery || 0;
        const row = h('div', 'uprow');
        const left = h('div', '', `Paint: ${liv[cur]}`);
        left.appendChild(h('em', '', 'Free, in the garage yard'));
        const btns = h('div', 'btnrow');
        liv.forEach((name, i) => {
          if (i !== cur) btns.appendChild(btn(name, () => g.setLivery(v, i), { disabled: !here }));
        });
        row.append(left, btns);
        box.appendChild(row);
      }
      for (const slot of DR.upgradeSlots(v.base)) {
        const U = DR.UPGRADES[slot];
        const lvl = v.up[slot] || 0;
        const row = h('div', 'uprow');
        const left = h('div', '', `${U.name}: ${U.levels[lvl]}`);
        const next = lvl + 1 < U.levels.length ? lvl + 1 : -1;
        if (next > 0) {
          const em = h('em', '', `Next: ${U.levels[next]}` + (P.rank < U.rank[next] ? ` (rank ${U.rank[next]})` : ''));
          left.appendChild(em);
          const can = here && P.rank >= U.rank[next] && P.s.money >= U.price[next];
          row.append(left, btn('Fit ' + money(U.price[next]), () => g.fitUpgrade(v, slot, next), { disabled: !can, primary: can }));
        } else {
          left.appendChild(h('em', '', 'Fully upgraded'));
          row.append(left, h('span'));
        }
        box.appendChild(row);
      }
      return box;
    }

    // ---------------- Khan Bahadar Autos ----------------
    shop() {
      const g = this.g,
        P = g.P,
        v = g.v;
      const el = $('tab-shop');
      el.textContent = '';
      const head = h('div', 'gcard kba');
      const t = h('h4', '', 'Khan Bahadar Autos');
      t.appendChild(h('small', '', money(P.s.money)));
      head.appendChild(t);
      head.appendChild(h('p', '', 'Custom 4x4 workshop next to Pine Creek depot: bumpers and bullbars, roof racks, sliders, suspension kits, tyres and rims, engines, paint, and supplies for the trail.'));
      if (!v.owned) head.appendChild(h('p', 'note', `The ${v.base.name} is not yours yet. Recover it to the depot first.`));
      else if (g.inShop(v))
        head.appendChild(
          btn(
            'Open Customize',
            () => {
              g.closeMenu();
              g.openCustomize();
            },
            { primary: true }
          )
        );
      else {
        head.appendChild(h('p', 'note', `Drive the ${v.base.name} into the yard, just east of the depot, to customize it.`));
        head.appendChild(
          btn('Show the way', () => {
            g.setTarget && g.setTarget('kba');
            g.closeMenu();
          })
        );
      }
      el.appendChild(head);
      // what this truck has fitted now, and what it carries
      const box = h('div', 'gcard');
      box.appendChild(h('h4', '', `Fitted on the ${v.base.name}`));
      const chips = h('div', 'chips');
      for (const cat in DR.PARTS) {
        const it = DR.partOf(v.base, v.up, cat);
        if (it.price) chips.appendChild(h('span', '', it.name));
      }
      for (const key in DR.EQUIP) if (v.up[key]) chips.appendChild(h('span', '', DR.EQUIP[key].name));
      for (const key of ['engine', 'tires', 'winch', 'tank', 'snorkel', 'diff']) if (v.up[key]) chips.appendChild(h('span', '', DR.UPGRADES[key].levels[v.up[key]]));
      for (const key of ['lift', 'size']) if (v.up[key]) chips.appendChild(h('span', '', DR.MODS[key].levels[v.up[key]]));
      if (!chips.children.length) chips.appendChild(h('span', '', 'All stock'));
      box.appendChild(chips);
      box.appendChild(rates(v.spec));
      const sup = v.up.sup || [];
      const cnt = { fuel: 0, repair: 0, boards: 0 };
      for (const k of sup) cnt[k]++;
      box.appendChild(h('p', '', `Supplies ${sup.length} of ${v.spec.slots}: ${cnt.fuel} fuel, ${cnt.repair} repair, ${cnt.boards} boards. Use them on the trail with the Supplies button (keys 1, 2, 3).`));
      el.appendChild(box);
    }
    records() {
      const g = this.g,
        P = g.P,
        st = P.s.stats;
      const el = $('tab-records');
      el.textContent = '';
      const r = P.rankInfo();
      const head = h('div', 'gcard');
      const t = h('h4', '', `Rank ${r.rank}: ${r.name}`);
      t.appendChild(h('small', '', r.next ? `${r.xp} / ${r.next} XP` : `${r.xp} XP`));
      head.appendChild(t);
      head.appendChild(bar(r.frac));
      el.appendChild(head);
      const s = h('div', 'stats');
      const rows = [
        ['Money earned', money(st.earned)],
        ['Loads delivered', st.delivered],
        ['Careful deliveries', st.careful],
        ['Distance driven', (st.km || 0).toFixed(1) + ' km'],
        ['Supply caches', `${P.cachesFound()} / ${g.W.caches.length}`],
        ['Winch hooks', st.winches],
        ['Trucks owned', P.s.fleet.length + ' / ' + DR.VEHICLE_ORDER.length],
        ['Map revealed', Math.round(g.maps.revealedPct() * 100) + '%'],
      ];
      for (const [a, b] of rows) s.append(h('span', '', a), h('b', '', String(b)));
      el.appendChild(s);
      el.appendChild(h('div', 'sub', 'Trials'));
      const tr = h('div', 'trials');
      for (const t of DR.TRIALS) {
        const m = P.s.medals[t.id];
        tr.append(h('span', '', t.title), h('b', m !== undefined ? 'm' + m : '', m !== undefined ? DR.MEDALS[m] : '—'), h('span', '', P.s.best[t.id] ? DR.fmtTime(P.s.best[t.id]) : '—'));
      }
      el.appendChild(tr);
      const got = Object.keys(P.s.ach).length;
      el.appendChild(h('div', 'sub', `Achievements ${got} / ${DR.ACHIEVEMENTS.length}`));
      const ag = h('div', 'achs');
      for (const a of DR.ACHIEVEMENTS) {
        const d = h('div', 'ach' + (P.s.ach[a.id] ? ' got' : ''));
        d.append(h('b', '', a.name), h('span', '', a.desc));
        ag.appendChild(d);
      }
      el.appendChild(ag);
    }
  }
  DR.Menu = Menu;
})();
