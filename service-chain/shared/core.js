// 状态、跨窗口同步、接龙求解。控制台写状态，展示窗只读。
window.SC = (() => {
  const KEY = 'sc-state-v1';
  const HKEY = 'sc-history-v1';
  const { people, questions, samples, CATS } = window.DATA;
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('service-chain') : null;

  const initialState = () => ({
    absent: {},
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
    choices: {}, // giverId -> 服务序号
    lookup: null, // { url, len, at }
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

  // ---------- 查询链接（数据只放在 # 之后） ----------
  const b64url = (bytes) => {
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const unb64url = (str) => {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  };
  async function pack(obj) {
    const stream = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return b64url(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  async function unpack(str) {
    const stream = new Blob([unb64url(str)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(await new Response(stream).text());
  }

  // 接龙顺序列出每个人：[姓名, 服务1, 服务2, 选定序号或 -1]
  function lookupPayload(s) {
    const cardOf = Object.fromEntries(s.cards.map((c) => [c.giver, c.si]));
    return {
      v: 1,
      r: s.chain.map((id) => {
        const p = byId[id];
        const chosen = id in cardOf ? cardOf[id] : id in s.choices ? s.choices[id] : -1;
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
    pack,
    unpack,
    lookupPayload,
  };
})();
