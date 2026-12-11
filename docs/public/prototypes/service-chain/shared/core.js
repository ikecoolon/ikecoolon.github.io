// 状态、跨窗口同步、接龙求解。控制台写状态，展示窗只读。
window.SC = (() => {
  const KEY = 'sc-state-v2';
  const HKEY = 'sc-history-v2';
  const { people, questions, samples, CATS } = window.DATA;
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('service-chain') : null;

  const initialState = () => ({
    screen: { type: 'title' },
    demo: null, // { i, step }
    matches: [], // { p:[id,id], score:[0,0], target, winner, q:{ id, step, scored } | null, asked }
    qCursor: 0,
    drawSeq: 0,
    pkEnded: false,
    cards: [], // { winner, giver, si, revealed }
    turn: null, // { k, cat, page, order:[key] }
    chain: null, // [id...]，chain[i] 送给 chain[i+1]
    revealed: {}, // giverId -> true
    cursor: 0,
    lookup: null, // { url } 主持人填写的查询页网址
  });

  // ---------- 持久化与同步 ----------
  const load = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || initialState();
    } catch {
      return initialState();
    }
  };
  const loadHistory = () => {
    try {
      return JSON.parse(localStorage.getItem(HKEY)) || [];
    } catch {
      return [];
    }
  };
  const save = (s, history) => {
    localStorage.setItem(KEY, JSON.stringify(s));
    if (history) localStorage.setItem(HKEY, JSON.stringify(history.slice(-150)));
    channel && channel.postMessage(s);
  };
  const subscribe = (cb) => {
    channel && channel.addEventListener('message', (e) => cb(e.data));
    window.addEventListener('storage', (e) => {
      if (e.key === KEY && e.newValue) cb(JSON.parse(e.newValue));
    });
  };

  // ---------- 小工具 ----------
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const name = (id) => (byId[id] ? byId[id].name : '—');
  const fam = (id) => byId[id].family;
  const svcKey = (pid, si) => pid + ':' + si;
  const svcOf = (key) => {
    const [pid, si] = key.split(':');
    return { pid, si: +si, ...byId[pid].services[+si] };
  };
  const catOf = (id) => CATS.find((c) => c.id === id);

  // ---------- 接龙求解 ----------
  // 把锁定的环收缩成若干段，再把段排成一个大环，相邻段的接口不能同一家庭。
  function segmentsOf(locks) {
    const next = {};
    const prev = {};
    for (const l of locks) {
      if (next[l.giver] || prev[l.winner] || l.giver === l.winner) return null;
      if (fam(l.giver) === fam(l.winner)) return null;
      next[l.giver] = l.winner;
      prev[l.winner] = l.giver;
    }
    const segs = [];
    let covered = 0;
    for (const p of people) {
      if (prev[p.id]) continue;
      const seg = [p.id];
      let c = p.id;
      while (next[c]) {
        c = next[c];
        seg.push(c);
      }
      covered += seg.length;
      segs.push(seg);
    }
    // 有人没被覆盖，说明锁定的环自己首尾相连成了小圈
    if (covered !== people.length) return null;
    return segs;
  }

  function arrange(segs, random) {
    const n = segs.length;
    const head = (i) => fam(segs[i][0]);
    const tail = (i) => fam(segs[i][segs[i].length - 1]);
    if (n === 1) return tail(0) !== head(0) ? [0] : null;
    const used = new Array(n).fill(false);
    const order = [0];
    used[0] = true;
    let steps = 0;
    const dfs = () => {
      if (++steps > 40000) return false;
      if (order.length === n) return tail(order[n - 1]) !== head(order[0]);
      const t = tail(order[order.length - 1]);
      const left = {};
      for (let i = 0; i < n; i++) if (!used[i]) left[head(i)] = (left[head(i)] || 0) + 1;
      let cands = [];
      for (let i = 0; i < n; i++) if (!used[i] && head(i) !== t) cands.push(i);
      if (random) cands = shuffle(cands);
      // 优先接剩余最多的家庭，避免最后剩下同一家庭的人排不开
      cands.sort((a, b) => left[head(b)] - left[head(a)]);
      for (const i of cands) {
        used[i] = true;
        order.push(i);
        if (dfs()) return true;
        order.pop();
        used[i] = false;
      }
      return false;
    };
    return dfs() ? order.slice() : null;
  }

  function solve(locks, random) {
    const segs = segmentsOf(locks);
    if (!segs) return null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const s = random || attempt > 0 ? [segs[0], ...shuffle(segs.slice(1))] : segs;
      const order = arrange(s, random || attempt > 0);
      if (order) return order.flatMap((i) => s[i]);
    }
    return null;
  }

  const feasible = (locks) => !!solve(locks, false);

  // 胜者 w 现在能指定的服务（key 列表）
  function availableFor(w, locks) {
    const res = [];
    for (const g of people) {
      if (g.id === w || g.family === fam(w)) continue;
      if (locks.some((l) => l.giver === g.id)) continue;
      if (!feasible([...locks, { giver: g.id, winner: w }])) continue;
      g.services.forEach((_, si) => res.push(svcKey(g.id, si)));
    }
    return res;
  }

  function generateChain(cards) {
    const locks = cards.map((c) => ({ giver: c.giver, winner: c.winner }));
    const ring = solve(locks, true);
    if (!ring) return null;
    const start = cards.length ? cards[0].giver : ring[Math.floor(Math.random() * ring.length)];
    const k = ring.indexOf(start);
    return [...ring.slice(k), ...ring.slice(0, k)];
  }

  // ---------- 地球仪（控制台与展示窗共用同一套几何，保证两边转到同一角度） ----------
  const GLOBE_SPEED = (Math.PI * 2) / 60000; // 约 60 秒一圈
  const GLOBE_FOCUS_ZOOM = 2.2;
  const freshGlobe = () => ({ zoom: 1, pitch: -0.3, yaw0: 0, t0: Date.now(), focus: null });

  function seeded(seed) {
    let x = seed >>> 0 || 1;
    return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  // 球面螺旋：相邻序号在球面上也相邻，接龙可以沿螺旋连成一条线
  function spiral(m) {
    const c = Math.sqrt(m * Math.PI);
    return Array.from({ length: m }, (_, k) => {
      const phi = Math.acos(1 - (2 * (k + 0.5)) / m);
      const th = c * phi;
      return { x: Math.sin(phi) * Math.cos(th), y: Math.cos(phi), z: Math.sin(phi) * Math.sin(th) };
    });
  }

  const linkText = (s, giver) => {
    const card = s.cards.find((c) => c.giver === giver);
    const sv = byId[giver].services;
    return card ? sv[card.si].text : sv.map((x) => x.text).join(' / ');
  };

  // 服务一览：只有服务文字（匿名）；分配完毕：名字与服务交替，沿接龙顺序排列
  function globeModel(s) {
    let items;
    if (s.screen.type === 'services') {
      const rand = seeded(s.screen.seed);
      items = people.flatMap((p) => p.services.map((x, si) => ({ kind: 'svc', key: svcKey(p.id, si), text: x.text, star: !!x.star })));
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
      }
    } else {
      items = s.chain.flatMap((id) => [
        { kind: 'name', key: 'n:' + id, text: name(id) },
        { kind: 'link', key: id, text: linkText(s, id) },
      ]);
    }
    const pts = spiral(items.length);
    items.forEach((it, i) => Object.assign(it, pts[i]));
    return { items, thread: s.screen.type === 'done' };
  }

  // 当前应该转到的角度与缩放；聚焦时把目标转到正前方
  function globeTarget(s, model, now) {
    const g = s.globe || freshGlobe();
    const idx = g.focus == null ? -1 : model.items.findIndex((it) => it.key === g.focus && it.kind !== 'name');
    if (idx >= 0) {
      const p = model.items[idx];
      return { yaw: Math.atan2(-p.x, p.z), pitch: Math.atan2(p.y, Math.hypot(p.x, p.z)), zoom: g.zoom, focus: idx };
    }
    return { yaw: g.yaw0 + (now - g.t0) * GLOBE_SPEED, pitch: g.pitch, zoom: g.zoom, focus: -1 };
  }

  // 搜索下拉：完全同名 > 名字开头 > 名字包含 > 服务开头 > 服务包含，最多 8 项
  function rankMatch(q, names, text) {
    if (names.some((n) => n === q)) return 0;
    if (names.some((n) => n.startsWith(q))) return 1;
    if (names.some((n) => n.includes(q))) return 2;
    if (text.startsWith(q)) return 3;
    if (text.includes(q)) return 4;
    return -1;
  }

  // ---------- 查询页（数据硬编码进页面） ----------
  async function buildLookupHtml(payload) {
    const tpl = await (await fetch('lookup.html', { cache: 'no-store' })).text();
    const json = JSON.stringify(payload).replace(/</g, '\\u003c');
    const tag = `<script>window.LOOKUP_DATA = ${json};<\/script>`;
    return tpl.replace('<!-- LOOKUP_DATA -->', tag);
  }

  // 接龙顺序列出每个人：[姓名, 服务1, 服务2, 选定序号或 -1]
  function lookupPayload(s) {
    const cardOf = Object.fromEntries(s.cards.map((c) => [c.giver, c.si]));
    return {
      v: 1,
      r: s.chain.map((id) => {
        const p = byId[id];
        const chosen = id in cardOf ? cardOf[id] : -1;
        return [p.name, p.services[0].text, p.services[1].text, chosen];
      }),
    };
  }

  return {
    KEY,
    people,
    questions,
    samples,
    CATS,
    byId,
    initialState,
    load,
    loadHistory,
    save,
    subscribe,
    shuffle,
    esc,
    name,
    fam,
    svcKey,
    svcOf,
    catOf,
    availableFor,
    generateChain,
    feasible,
    buildLookupHtml,
    GLOBE_FOCUS_ZOOM,
    freshGlobe,
    globeModel,
    globeTarget,
    rankMatch,
    linkText,
    lookupPayload,
  };
})();
