/* Deep Rut — career: contracts, ranks, money, trials, caches, achievements, save data */
(function () {
  'use strict';
  const DR = window.DR;

  DR.RANKS = [0, 500, 1300, 2500, 4200, 6500, 9500, 13500, 18500];
  DR.RANK_NAMES = ['Greenhorn', 'Driver', 'Mud hand', 'Trail boss', 'Logger', 'Veteran', 'Road builder', 'Taiga legend', 'King of the rut'];

  // Contracts. type: scout (reach a place), deliver (bring cargo), recover (bring a lost truck home)
  DR.CONTRACTS = [
    { id: 'c_ts', title: 'First look', type: 'scout', to: 'towerS', brief: 'Take the Hare up the trail to the Hill lookout and map the south side of the valley.', reward: [450, 120] },
    { id: 'c_supply', title: 'Village supplies', type: 'deliver', kind: 'crates', n: 2, from: 'garage', to: 'farm', req: ['c_ts'], brief: 'The Old village has been cut off since the thaw. Crates are stacked at the depot.', reward: [900, 160] },
    { id: 'c_fuelrun', title: 'Diesel for the crusher', type: 'deliver', kind: 'barrels', n: 2, from: 'fuel', to: 'quarry', req: ['c_ts'], brief: 'The crusher at the Stone pit has run dry. Bring fuel barrels from the Ford fuel stop.', reward: [1300, 240] },
    { id: 'c_beaver', title: 'Stuck tractor', type: 'recover', veh: 'beaver', to: 'garage', req: ['c_ts'], brief: 'A forestry tractor bogged down by the lake shore. Get it moving and drive it to the depot. It is yours to keep.', reward: [900, 300] },
    { id: 'c_tw', title: 'West lookout', type: 'scout', to: 'towerW', req: ['c_supply'], brief: 'Follow the trail north from the Stone pit to the West lookout and map the river bend.', reward: [600, 160] },
    { id: 'c_cross', title: 'Across the Kova', type: 'scout', to: 'towerM', req: ['c_ts'], brief: 'Ford the river and reach the Ridge lookout on the north bank. Check the depth before you commit.', reward: [800, 220] },
    { id: 'c_saw1', title: 'Logs for the mill', type: 'deliver', kind: 'logs', n: 4, from: 'logyard', to: 'sawmill', req: ['c_cross'], brief: 'The River mill needs timber. Cut logs wait at the Upper cut across the river. Only the heavy trucks carry logs, and the fords are deep.', reward: [3200, 520] },
    { id: 'c_mast', title: 'Radio mast', type: 'scout', to: 'relay', req: ['c_cross'], rank: 2, brief: 'Climb the switchbacks above North camp to the radio mast. The view maps the whole northern range.', reward: [1600, 420] },
    { id: 'c_otter', title: 'Buggy on the mountain', type: 'recover', veh: 'otter', to: 'garage', req: ['c_mast'], brief: 'A swamp buggy was left up by the radio mast. Bring it down to the depot.', reward: [1000, 320] },
    { id: 'c_planks', title: 'Planks for the village', type: 'deliver', kind: 'planks', n: 3, from: 'sawmill', to: 'farm', req: ['c_saw1'], brief: 'The village is rebuilding its barn. Fresh planks wait at the River mill.', reward: [2400, 420] },
    { id: 'c_camp', title: 'Feed the camp', type: 'deliver', kind: 'crates', n: 3, from: 'farm', to: 'lumber', req: ['c_planks'], brief: 'North camp is short of food. Take crates from the village across the river.', reward: [2200, 380] },
    { id: 'c_ledge', title: 'Over Eagle ledge', type: 'deliver', kind: 'crates', n: 1, from: 'garage', to: 'relay', req: ['c_mast'], rank: 2, brief: 'The radio crew needs spares. Take a pallet up Eagle ledge from Upper cut: a shelf road one truck wide, two hairpins and a long drop. Low range, slowly.', reward: [2400, 620] },
    { id: 'c_mastfuel', title: 'Generator fuel', type: 'deliver', kind: 'barrels', n: 2, from: 'fuel', to: 'relay', req: ['c_mast'], rank: 3, brief: 'The radio mast generator is thirsty. Haul barrels up the switchbacks.', reward: [2800, 540] },
    { id: 'c_stone', title: 'Bunkhouse footings', type: 'deliver', kind: 'stone', n: 4, from: 'quarry', to: 'lumber', req: ['c_saw1'], rank: 3, brief: 'North camp is pouring footings for a new bunkhouse. Stone is heavy; take the west ford slowly.', reward: [3600, 600] },
    { id: 'c_bigsaw', title: 'Winter stock', type: 'deliver', kind: 'logs', n: 6, from: 'lumber', to: 'sawmill', req: ['c_saw1', 'c_stone'], rank: 4, brief: 'A big order: six loads of logs from North camp to the River mill before the snow.', reward: [5800, 950] },
    { id: 'c_final', title: 'Rebuild the depot', type: 'deliver', kind: 'planks', n: 6, from: 'sawmill', to: 'garage', req: ['c_bigsaw'], rank: 5, brief: 'The depot workshop roof came down in the storm. Six loads of planks and the season is done.', reward: [7200, 1400] },
  ];

  // Timed runs between two places, with medal times in seconds
  DR.TRIALS = [
    { id: 't_ford', title: 'Depot dash', from: 'garage', to: 'fuel', medals: [26, 34, 48], rank: 1 },
    { id: 't_village', title: 'Village run', from: 'garage', to: 'farm', medals: [30, 40, 56], rank: 1 },
    { id: 't_kova', title: 'Kova crossing', from: 'fuel', to: 'lumber', medals: [36, 48, 66], rank: 2 },
    { id: 't_mast', title: 'Mast climb', from: 'lumber', to: 'relay', medals: [70, 92, 125], rank: 2 },
    { id: 't_ledge', title: 'Eagle ledge', from: 'logyard', to: 'relay', medals: [80, 110, 150], rank: 2 },
  ];
  DR.MEDALS = ['Gold', 'Silver', 'Bronze'];
  const MEDAL_PAY = [[650, 160], [380, 100], [220, 60]];

  DR.ACHIEVEMENTS = [
    { id: 'first_load', name: 'First load', desc: 'Deliver your first cargo.' },
    { id: 'hauler', name: 'Heavy hauler', desc: 'Deliver 25 loads.' },
    { id: 'careful', name: 'Careful hands', desc: 'Make 10 deliveries without denting the truck.' },
    { id: 'scout_all', name: 'Cartographer', desc: 'Reach every watchtower and the summit relay.' },
    { id: 'map75', name: 'Mapped out', desc: 'Reveal 75% of the map.' },
    { id: 'caches12', name: 'Scavenger', desc: 'Find 12 supply caches.' },
    { id: 'caches_all', name: 'Every last crate', desc: 'Find all supply caches.' },
    { id: 'fleet', name: 'Fleet owner', desc: 'Own five trucks.' },
    { id: 'rescuer', name: 'Rescuer', desc: 'Bring home both abandoned trucks.' },
    { id: 'winch25', name: 'Cable guy', desc: 'Hook the winch 25 times.' },
    { id: 'tow', name: 'Tow truck', desc: 'Winch another truck out.' },
    { id: 'deep', name: 'Submariner', desc: 'Wade through water above your wheels without flooding.' },
    { id: 'marathon', name: 'Long haul', desc: 'Drive 25 km.' },
    { id: 'gold_all', name: 'Gold standard', desc: 'Win gold in every trial.' },
    { id: 'muddy', name: 'Mud monster', desc: 'Get a truck completely covered in mud.' },
    { id: 'rank5', name: 'Veteran', desc: 'Reach rank 5.' },
  ];

  // Side jobs: endless repeatable hauls between camps, paid by distance and cargo weight
  const JOB_SRC = { crates: ['garage', 'farm'], barrels: ['fuel'], logs: ['logyard', 'lumber'], planks: ['sawmill'], stone: ['quarry'] };
  const JOB_DST = {
    crates: ['fuel', 'lumber', 'quarry', 'relay', 'sawmill'],
    barrels: ['farm', 'relay', 'quarry', 'lumber', 'garage', 'sawmill'],
    logs: ['sawmill'],
    planks: ['farm', 'lumber', 'garage', 'quarry'],
    stone: ['lumber', 'farm', 'garage', 'sawmill'],
  };
  const KIND_RATE = { crates: 1.0, barrels: 1.15, planks: 1.3, logs: 1.55, stone: 1.7 };
  DR.JOB_SLOTS = 3;

  const SAVE_KEY = 'deeprut.save.v3';
  const store = {
    get(k) {
      try {
        return JSON.parse(localStorage.getItem(k));
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch (e) {
        /* storage unavailable */
      }
    },
  };
  DR.store = store;

  class Progress {
    constructor(world) {
      this.W = world;
      this.onEvent = null;
      this.fresh();
    }
    fresh() {
      this.s = {
        v: 3,
        money: 1200,
        xp: 0,
        done: {},
        prog: {},
        medals: {},
        best: {},
        caches: {},
        ach: {},
        scouted: {},
        tracked: 'c_ts',
        stats: { delivered: 0, careful: 0, km: 0, winches: 0, earned: 0, recovered: 0 },
        fleet: [
          { id: 'hare', up: {} },
          { id: 'moose', up: {} },
        ],
        revealed: '',
        weather: true,
        jobs: [],
        jobSeq: 0,
      };
    }
    load() {
      const s = store.get(SAVE_KEY);
      if (!s || typeof s !== 'object' || s.v !== 3) return false;
      const d = this.s;
      d.money = Math.max(0, +s.money || 0);
      d.xp = Math.max(0, +s.xp || 0);
      for (const k of ['done', 'prog', 'medals', 'best', 'caches', 'ach', 'scouted']) if (s[k] && typeof s[k] === 'object') d[k] = s[k];
      if (s.stats && typeof s.stats === 'object') Object.assign(d.stats, s.stats);
      if (Array.isArray(s.fleet) && s.fleet.length) d.fleet = s.fleet.filter((f) => f && DR.SPECS[f.id]);
      if (typeof s.tracked === 'string') d.tracked = s.tracked;
      if (typeof s.revealed === 'string') d.revealed = s.revealed;
      if (typeof s.weather === 'boolean') d.weather = s.weather;
      if (Array.isArray(s.jobs)) d.jobs = s.jobs.filter((j) => j && DR.CARGO[j.kind] && this.W.loc[j.from] && this.W.loc[j.to]);
      d.jobSeq = +s.jobSeq || 0;
      return true;
    }
    save(extra) {
      Object.assign(this.s, extra || {});
      store.set(SAVE_KEY, this.s);
    }
    wipe() {
      this.fresh();
      store.set(SAVE_KEY, null);
    }
    emit(e) {
      if (this.onEvent) this.onEvent(e);
    }

    // ---------- money & rank ----------
    rankInfo() {
      const xp = this.s.xp,
        R = DR.RANKS;
      let r = 0;
      while (r + 1 < R.length && xp >= R[r + 1]) r++;
      const next = R[r + 1];
      return { rank: r + 1, name: DR.RANK_NAMES[r], xp, cur: R[r], next, frac: next ? (xp - R[r]) / (next - R[r]) : 1 };
    }
    get rank() {
      return this.rankInfo().rank;
    }
    pay(money, xp, label, big) {
      const before = this.rank;
      this.s.money += money;
      this.s.xp += xp;
      if (money > 0) this.s.stats.earned += money;
      this.emit({ type: 'reward', money, xp, label, big: !!big });
      const after = this.rank;
      if (after > before) this.emit({ type: 'rank', rank: after, name: DR.RANK_NAMES[after - 1] });
      if (after >= 5) this.unlock('rank5');
    }
    spend(amount) {
      const a = Math.min(this.s.money, Math.max(0, Math.round(amount)));
      this.s.money -= a;
      return a;
    }

    // ---------- contracts ----------
    contract(id) {
      return DR.CONTRACTS.find((c) => c.id === id) || this.s.jobs.find((j) => j.id === id);
    }
    // keep a few side jobs on the board once the valley is open
    refillJobs() {
      if (!this.s.done.c_tw) return;
      while (this.s.jobs.length < DR.JOB_SLOTS) this.s.jobs.push(this.genJob());
    }
    genJob() {
      const L = this.W.loc;
      const r = Math.random;
      const rank = this.rank;
      const kinds = ['crates', 'barrels', 'logs', 'planks'].concat(rank >= 2 ? ['stone'] : []);
      // avoid repeating what is already on the board
      const have = new Set(this.s.jobs.map((j) => j.kind + j.to));
      let kind, from, to;
      for (let tries = 0; tries < 20; tries++) {
        kind = kinds[(r() * kinds.length) | 0];
        from = JOB_SRC[kind][(r() * JOB_SRC[kind].length) | 0];
        const dsts = JOB_DST[kind].filter((d) => d !== from && (d !== 'relay' || rank >= 2));
        to = dsts[(r() * dsts.length) | 0];
        if (!have.has(kind + to)) break;
      }
      const big = DR.CARGO[kind].size > 1;
      const n = big ? 2 + ((r() * 2) | 0) : 2 + ((r() * 3) | 0);
      const dist = Math.hypot(L[from].x - L[to].x, L[from].z - L[to].z);
      const money = Math.round((150 + dist * 2.4 * KIND_RATE[kind] * n * (to === 'relay' ? 1.4 : 1)) / 10) * 10;
      const id = 'j' + ++this.s.jobSeq;
      const name = DR.CARGO[kind].name;
      return {
        id,
        side: true,
        type: 'deliver',
        kind,
        n,
        from,
        to,
        title: `${name} for the ${L[to].name}`,
        brief: `Side job: ${n} loads of ${name.toLowerCase()} from the ${L[from].name} to the ${L[to].name}, ${Math.round(dist)} m as the crow flies.`,
        reward: [money, Math.round(money / 7)],
      };
    }
    isDone(id) {
      return !!this.s.done[id];
    }
    reqsMet(c) {
      return (c.req || []).every((r) => this.s.done[r]);
    }
    available(c) {
      if (c.side) return this.s.jobs.includes(c);
      return !this.s.done[c.id] && this.reqsMet(c) && this.rank >= (c.rank || 1);
    }
    active() {
      return DR.CONTRACTS.filter((c) => this.available(c)).concat(this.s.jobs);
    }
    lockReason(c) {
      const miss = (c.req || []).filter((r) => !this.s.done[r]).map((r) => this.contract(r).title);
      if (miss.length) return 'After: ' + miss.join(', ');
      if (this.rank < (c.rank || 1)) return 'Needs rank ' + c.rank;
      return '';
    }
    progressOf(c) {
      return this.s.prog[c.id] || 0;
    }
    tracked() {
      let c = this.contract(this.s.tracked);
      if (!c || !this.available(c)) {
        c = this.active()[0] || null;
        this.s.tracked = c ? c.id : '';
      }
      return c;
    }
    track(id) {
      this.s.tracked = id;
    }
    complete(c) {
      if (c.side) {
        const [m, x] = c.reward;
        this.s.jobs = this.s.jobs.filter((j) => j !== c);
        delete this.s.prog[c.id];
        this.s.stats.sideJobs = (this.s.stats.sideJobs || 0) + 1;
        this.pay(Math.round(m * 0.4), x, c.title, true);
        this.emit({ type: 'contract', c });
        if (this.s.tracked === c.id) this.s.tracked = '';
        this.refillJobs();
        this.emit({ type: 'opened', list: [this.s.jobs[this.s.jobs.length - 1]] });
        return;
      }
      if (this.s.done[c.id]) return;
      this.s.done[c.id] = 1;
      const [m, x] = c.reward;
      const money = c.type === 'deliver' ? Math.round(m * 0.4) : m;
      this.pay(money, x, c.title, true);
      this.emit({ type: 'contract', c });
      if (this.s.tracked === c.id) this.s.tracked = '';
      // newly opened contracts
      const opened = DR.CONTRACTS.filter((o) => !this.s.done[o.id] && (o.req || []).includes(c.id) && this.reqsMet(o));
      const had = this.s.jobs.length;
      this.refillJobs();
      if (this.s.jobs.length > had) opened.push(...this.s.jobs.slice(had));
      if (opened.length) this.emit({ type: 'opened', list: opened });
    }
    // a vehicle reached a place
    reached(locId) {
      if (!this.s.scouted[locId]) {
        this.s.scouted[locId] = 1;
        const L = this.W.loc[locId];
        if (L && L.scout) this.emit({ type: 'scouted', loc: L });
        const all = ['towerW', 'towerS', 'towerM', 'relay'].every((id) => this.s.scouted[id]);
        if (all) this.unlock('scout_all');
      }
      for (const c of this.active()) if (c.type === 'scout' && c.to === locId) this.complete(c);
    }
    // how many units of a kind the contracts at this place still want
    wanted(kind, locId) {
      let n = 0;
      for (const c of this.active()) if (c.type === 'deliver' && c.kind === kind && c.to === locId) n += c.n - this.progressOf(c);
      return n;
    }
    // deliver one unit; returns the contract it counted for
    deliverUnit(kind, locId, careful) {
      const c = this.active().find((o) => o.type === 'deliver' && o.kind === kind && o.to === locId && this.progressOf(o) < o.n);
      if (!c) return null;
      this.s.prog[c.id] = this.progressOf(c) + 1;
      const st = this.s.stats;
      st.delivered++;
      const unitPay = Math.round((c.reward[0] * 0.6) / c.n);
      const bonus = careful ? Math.round(unitPay * 0.2) : 0;
      if (careful) st.careful++;
      this.pay(unitPay + bonus, 0, `${DR.CARGO[kind].name} delivered (${this.s.prog[c.id]}/${c.n})` + (bonus ? ` · careful bonus $${bonus}` : ''));
      this.unlock('first_load');
      if (st.delivered >= 25) this.unlock('hauler');
      if (st.careful >= 10) this.unlock('careful');
      if (this.s.prog[c.id] >= c.n) this.complete(c);
      return c;
    }
    recovered(vehId) {
      const c = DR.CONTRACTS.find((o) => o.type === 'recover' && o.veh === vehId);
      this.s.stats.recovered++;
      if (c && !this.s.done[c.id]) {
        // finishing it early still counts
        this.complete(c);
      } else this.pay(500, 150, 'Truck recovered', true);
      if (this.s.stats.recovered >= 2) this.unlock('rescuer');
    }

    // ---------- trials ----------
    trialsAt(locId) {
      return DR.TRIALS.filter((t) => t.from === locId && this.rank >= t.rank);
    }
    finishTrial(t, time) {
      const prev = this.s.best[t.id];
      if (!prev || time < prev) this.s.best[t.id] = time;
      const medal = t.medals.findIndex((m) => time <= m);
      const had = this.s.medals[t.id] === undefined ? 3 : this.s.medals[t.id];
      let paid = false;
      if (medal >= 0 && medal < had) {
        // pay the difference when a run beats an earlier medal
        const money = MEDAL_PAY[medal][0] - (had < 3 ? MEDAL_PAY[had][0] : 0);
        const xp = MEDAL_PAY[medal][1] - (had < 3 ? MEDAL_PAY[had][1] : 0);
        this.s.medals[t.id] = medal;
        this.pay(money, xp, `${t.title}: ${DR.MEDALS[medal]} medal`, true);
        paid = true;
      }
      if (DR.TRIALS.every((o) => this.s.medals[o.id] === 0)) this.unlock('gold_all');
      return { medal, best: !prev || time < prev, paid };
    }

    // ---------- caches & achievements ----------
    foundCache(id, total) {
      if (this.s.caches[id]) return false;
      this.s.caches[id] = 1;
      const n = Object.keys(this.s.caches).length;
      this.pay(150, 30, `Supply cache ${n}/${total}`);
      if (n >= 12) this.unlock('caches12');
      if (n >= total) this.unlock('caches_all');
      return true;
    }
    cachesFound() {
      return Object.keys(this.s.caches).length;
    }
    unlock(id) {
      if (this.s.ach[id]) return;
      const a = DR.ACHIEVEMENTS.find((x) => x.id === id);
      if (!a) return;
      this.s.ach[id] = 1;
      this.emit({ type: 'ach', a });
      this.pay(250, 60, 'Achievement: ' + a.name);
    }

    // ---------- fleet ----------
    owns(id) {
      return this.s.fleet.some((f) => f.id === id);
    }
    fleetEntry(id) {
      return this.s.fleet.find((f) => f.id === id);
    }
    addVehicle(id) {
      if (!this.owns(id)) this.s.fleet.push({ id, up: {} });
      if (this.s.fleet.length >= 5) this.unlock('fleet');
    }
    upgradeCost(id, slot, level) {
      return DR.UPGRADES[slot].price[level] || 0;
    }
  }
  DR.Progress = Progress;
})();
