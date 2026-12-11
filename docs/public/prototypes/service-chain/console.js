const { people, questions, samples, CATS, byId, esc, name } = SC;
const DEFAULT_MATCHES = 3;
const PAGE_SIZE = 9;
const PHASES = [
  ['intro', '开场'],
  ['pk', 'PK'],
  ['cards', '指定卡'],
  ['chain', '接龙'],
];

let state = SC.load();
let history = SC.loadHistory();
const ui = { confirm: null, query: '', builtAt: null, msg: '', tab: null, sel: 0 };
const isGlobe = (s) => s.screen.type === 'services' || s.screen.type === 'done';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- 派生 ----------
const curMatch = (s) => s.matches[s.matches.length - 1] || null;
const activeMatch = (s) => {
  const m = curMatch(s);
  return m && m.winner == null && !s.pkEnded ? m : null;
};
const winners = (s) => s.matches.filter((m) => m.winner != null).map((m) => m.p[m.winner]);
const played = (s) => new Set(s.matches.flatMap((m) => m.p).filter(Boolean));
const canPlay = (s, id) => !byId[id].host && !winners(s).includes(id);
const randomPool = (s, exclude) => {
  const p = played(s);
  return people.filter((x) => canPlay(s, x.id) && !p.has(x.id) && !exclude.includes(x.id)).map((x) => x.id);
};
// 出示例题即进入 PK 环节
const phaseOf = (s) => (s.chain ? 'chain' : s.pkEnded ? 'cards' : s.matches.length || s.pkStarted ? 'pk' : 'intro');
const receiverOf = (s, giver) => s.chain[(s.chain.indexOf(giver) + 1) % s.chain.length];
const cardOfGiver = (s, giver) => s.cards.find((c) => c.giver === giver);
const cardsDone = (s) => s.turn && s.turn.k >= s.cards.length;

// ---------- 提交 ----------
function act(fn, { record = true } = {}) {
  const before = JSON.stringify(state);
  const s = JSON.parse(before);
  if (fn(s) === false) return;
  if (record) history.push(before);
  if (phaseOf(s) !== phaseOf(state)) ui.tab = phaseOf(s); // 推进到新环节时自动切过去，其余时候不跳
  ui.confirm = null;
  ui.msg = '';
  state = s;
  SC.save(state, history);
  render();
}

// ---------- 动作 ----------
const A = {
  openDisplay: () => window.open('display.html', 'sc-display', 'width=1280,height=760'),
  undo() {
    if (!history.length) return;
    const prev = phaseOf(state);
    state = JSON.parse(history.pop());
    if (phaseOf(state) !== prev) ui.tab = phaseOf(state);
    ui.confirm = null;
    SC.save(state, history);
    render();
  },
  askReset: () => ((ui.confirm = 'reset'), render()),
  cancel: () => ((ui.confirm = null), render()),
  reset() {
    history = [];
    state = SC.initialState();
    ui.confirm = null;
    ui.builtAt = null;
    ui.tab = 'intro';
    SC.save(state, history);
    render();
  },
  title: () => act((s) => void (s.screen = { type: 'title' })),
  services: () =>
    act((s) => {
      s.screen = { type: 'services', seed: Math.floor(Math.random() * 1e9) };
      s.globe = SC.freshGlobe();
    }),
  tab: ({ id }) => ((ui.tab = id), (ui.confirm = null), render()),

  // 示例题
  demoAsk: () =>
    act((s) => {
      s.demo = s.demo ? { i: s.demo.i + 1, step: 'text' } : { i: 0, step: 'text' };
      s.pkStarted = true;
      s.screen = { type: 'q', demo: true };
    }),
  demoEnd: () =>
    act((s) => {
      s.demo = null;
      s.screen = { type: 'title' };
    }),
  step: ({ to, target }) =>
    act((s) => {
      if (target === 'demo') {
        s.demo.step = to;
        s.screen = { type: 'q', demo: true };
      } else {
        curMatch(s).q.step = to;
        s.screen = { type: 'q' };
      }
    }),

  // PK
  newMatch: () =>
    act((s) => {
      s.demo = null;
      s.pkStarted = true;
      s.matches.push({ p: [null, null], score: [0, 0], target: 4, winner: null, q: null, asked: 0 });
      s.drawSlots = [];
      s.screen = { type: 'players' };
    }),
  pick: ({ id }) =>
    act((s) => {
      const m = activeMatch(s);
      const k = m.p.indexOf(null);
      if (k < 0 || m.p.includes(id)) return false;
      m.p[k] = id;
      s.drawSlots = [];
      s.screen = { type: 'players' };
    }),
  clearSlot: ({ k }) =>
    act((s) => {
      activeMatch(s).p[+k] = null;
      s.screen = { type: 'players' };
    }),
  randomBoth: () =>
    act((s) => {
      const m = activeMatch(s);
      const pool = SC.shuffle(randomPool(s, []));
      if (pool.length < 2) return false;
      m.p = [pool[0], pool[1]];
      s.drawSeq++;
      s.drawSlots = [0, 1];
      s.screen = { type: 'players' };
    }),
  reroll: ({ k }) =>
    act((s) => {
      const m = activeMatch(s);
      const pool = SC.shuffle(randomPool(s, m.p.filter(Boolean)));
      if (!pool.length) return false;
      m.p[+k] = pool[0];
      s.drawSeq++;
      s.drawSlots = [+k];
      s.screen = { type: 'players' };
    }),
  ask: () =>
    act((s) => {
      const m = activeMatch(s);
      if (s.qCursor >= questions.length) return false;
      m.q = { id: questions[s.qCursor].id, step: 'text', scored: false };
      s.qCursor++;
      m.asked++;
      s.screen = { type: 'q' };
    }),
  score: ({ k }) =>
    act((s) => {
      const m = activeMatch(s);
      m.q.scored = true;
      if (+k >= 0) {
        m.score[+k]++;
        if (m.score[+k] >= m.target) {
          m.winner = +k;
          s.screen = { type: 'win' };
        }
      }
    }),
  target3: () =>
    act((s) => {
      const m = activeMatch(s);
      m.target = 3;
      const k = m.score.findIndex((x) => x >= 3);
      if (k >= 0) {
        m.winner = k;
        s.screen = { type: 'win' };
      }
    }),
  manualWin: ({ k }) =>
    act((s) => {
      activeMatch(s).winner = +k;
      s.screen = { type: 'win' };
    }),
  endPK: () =>
    act((s) => {
      if (activeMatch(s)) s.matches.pop();
      s.pkEnded = true;
      s.demo = null;
      s.cards = winners(s).map((w) => ({ winner: w, giver: null, si: null, revealed: false }));
      startTurn(s, 0);
    }),

  // 指定卡
  cat: ({ id }) =>
    act((s) => {
      s.turn.cat = id;
      s.turn.page = 0;
      s.screen = { type: 'list' };
    }),
  page: ({ d }) =>
    act((s) => {
      s.turn.page += +d;
      s.screen = { type: 'list' };
    }),
  wall: () =>
    act((s) => {
      s.turn.cat = null;
      s.screen = { type: 'wall' };
    }),
  choose: ({ key }) =>
    act((s) => {
      const { pid, si } = SC.svcOf(key);
      Object.assign(s.cards[s.turn.k], { giver: pid, si, revealed: false });
      s.screen = { type: 'picked', k: s.turn.k };
    }),
  revealGiver: () =>
    act((s) => {
      s.cards[s.turn.k].revealed = true;
      s.screen = { type: 'picked', k: s.turn.k };
    }),
  nextTurn: () => act((s) => startTurn(s, s.turn.k + 1)),

  // 接龙
  askGenerate: () => ((ui.confirm = 'generate'), render()),
  generate() {
    const locks = state.cards.filter((c) => c.giver).map((c) => ({ giver: c.giver, winner: c.winner }));
    const chain = SC.generateChain(locks);
    if (!chain) {
      ui.msg = '排不出满足约束的接龙，请检查名单';
      render();
      return;
    }
    act((s) => {
      s.chain = chain;
      s.cursor = 0;
      s.revealed = Object.fromEntries(s.cards.filter((c) => c.giver).map((c) => [c.giver, true]));
      s.screen = { type: 'progress' };
    });
    ui.tab = 'chain';
    history = []; // 单向门：不能撤销回生成之前
    SC.save(state, history);
    render();
  },
  next: () =>
    act((s) => {
      let i = s.cursor;
      while (i < s.chain.length && s.revealed[s.chain[i]]) i++;
      if (i >= s.chain.length) return false;
      s.revealed[s.chain[i]] = true;
      s.cursor = i + 1;
      s.screen = { type: 'link', giver: s.chain[i] };
    }),
  progress: () => act((s) => void (s.screen = { type: 'progress' })),
  project: ({ id }) => act((s) => void (s.screen = { type: 'link', giver: id })),
  done: () =>
    act((s) => {
      s.screen = { type: 'done' };
      s.globe = SC.freshGlobe();
    }),

  // 地球仪视角：不进撤销历史
  gReset: () =>
    act((s) => {
      const t = SC.globeTarget(s, SC.globeModel(s), Date.now());
      s.globe = { ...SC.freshGlobe(), yaw0: t.yaw };
    }, { record: false }),
  focusKey: ({ key }) =>
    act((s) => {
      s.globe = s.globe || SC.freshGlobe();
      s.globe.focus = key;
      s.globe.zoom = Math.max(s.globe.zoom, SC.GLOBE_FOCUS_ZOOM);
    }, { record: false }),
  pickSug: ({ i }) => {
    const it = suggestions(state, ui.query.trim())[+i];
    if (!it) return;
    ui.query = '';
    ui.sel = 0;
    if (isGlobe(state))
      act((s) => {
        s.globe = s.globe || SC.freshGlobe();
        s.globe.focus = it.key;
        s.globe.zoom = Math.max(s.globe.zoom, SC.GLOBE_FOCUS_ZOOM);
      }, { record: false });
    else A.project({ id: it.key });
  },
  async download() {
    const html = await SC.buildLookupHtml(SC.lookupPayload(state));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = 'index.html';
    a.click();
    ui.builtAt = Date.now();
    render();
  },
  async previewLookup() {
    const html = await SC.buildLookupHtml(SC.lookupPayload(state));
    window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
  },
  saveUrl() {
    const v = document.getElementById('lookupUrl').value.trim();
    act((s) => void (s.lookup = v ? { url: v } : null));
  },
};

function startTurn(s, k) {
  if (k >= s.cards.length) {
    s.turn = { k, cat: null, page: 0, order: [] };
    s.screen = { type: 'locks' };
    return;
  }
  const done = s.cards.slice(0, k).map((c) => ({ giver: c.giver, winner: c.winner }));
  s.turn = { k, cat: null, page: 0, order: SC.shuffle(SC.availableFor(s.cards[k].winner, done)) };
  s.screen = { type: 'wall' };
}

// ---------- 渲染 ----------
// 按钮总是渲染，只切换 disabled，保证位置不变
const B = (label, act, { on = true, kind = '', data = {} } = {}) =>
  `<button class="${kind}" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')} ${on ? '' : 'disabled'}>${label}</button>`;

function renderTabs() {
  const now = PHASES.findIndex(([id]) => id === phaseOf(state));
  return PHASES.map(([id, label], i) => {
    const mk = i < now ? '<span class="mk ok">✓</span>' : i === now ? '<span class="mk live">●</span>' : '<span class="mk"></span>';
    return `<button class="${id === ui.tab ? 'sel' : ''}" data-act="tab" data-id="${id}">${mk}${label}</button>`;
  }).join('');
}

const gate = (text, btn = '') => `<div class="gate">${text}${btn ? `<div class="slots c2" style="margin-top:8px">${btn}<span></span></div>` : ''}</div>`;

function renderTools() {
  if (ui.confirm === 'reset')
    return `<span>清空全部进度？</span>${B('确认重置', 'reset', { kind: 'danger' })}${B('取消', 'cancel')}`;
  return `${B('撤销 ←', 'undo', { on: history.length > 0 })}${B('打开展示窗', 'openDisplay')}${B('重置', 'askReset')}`;
}

const STEP_LABEL = { text: '已出题，待显示选项', options: '已显示选项，待揭晓', answer: '已揭晓答案' };

// 场次行放在 PK 面板最上面
function matchRow(s) {
  const done = s.matches.filter((m) => m.winner != null).length;
  const left = questions.length - s.qCursor;
  const next = done + 1;
  const label = next > DEFAULT_MATCHES ? `再加一场（第 ${next} 场）` : `开始第 ${next} 场 PK`;
  return `<div class="block"><h3>场次 · 默认 ${DEFAULT_MATCHES} 场 · 已完成 ${done} 场 · 题库剩 ${left} 题<span style="float:right;font-weight:400">键盘 → 下一步　← 撤销</span></h3>
    <div class="slots c2">${B(label, 'newMatch', { on: !s.pkEnded && !activeMatch(s) && left >= 4, kind: !s.pkEnded && !activeMatch(s) && done < DEFAULT_MATCHES ? 'primary' : '' })}
    ${B('结束 PK，去用指定卡', 'endPK', { on: !s.pkEnded && !activeMatch(s), kind: !s.pkEnded && done >= DEFAULT_MATCHES && !activeMatch(s) ? 'primary' : '' })}</div></div>`;
}

function renderIntro(s) {
  const t = s.screen.type;
  return `<div class="block"><h3>开场画面</h3><div class="slots c2">${B('标题', 'title', { kind: t === 'title' ? 'on' : '' })}${B('服务一览', 'services', { kind: t === 'services' ? 'on' : '' })}</div></div>
    ${globeBlock(s, t === 'services')}${starBlock(s, t === 'services')}${searchBlock(s, '搜索服务 · 在地球仪上聚焦', '例如：火锅', t === 'services')}`;
}

// 题目、选项和答案在左侧预览里看，右侧只放操作和状态
function demoBlock(s) {
  const d = s.demo;
  const free = !s.pkEnded && !activeMatch(s);
  const step = d ? d.step : null;
  const hasNext = free && (!d || (d.step === 'answer' && d.i + 1 < samples.length));
  const st = d ? `示例 ${d.i + 1} / ${samples.length} · ${STEP_LABEL[step]}` : `${samples.length} 道，不计分`;
  return `<div class="block"><h3>规则演示 · ${st}</h3>
    <div class="slots c4">${B(d ? '下一道示例' : '出示例题', 'demoAsk', { on: hasNext, kind: 'primary' })}
      ${B('显示选项', 'step', { on: free && step === 'text', data: { to: 'options', target: 'demo' } })}
      ${B('揭晓答案', 'step', { on: free && step === 'options', data: { to: 'answer', target: 'demo' } })}
      ${B('结束示例', 'demoEnd', { on: !!d })}</div></div>`;
}

const EMPTY_MATCH = { p: [null, null], score: [0, 0], target: 4, winner: null, q: null, asked: 0 };

function renderPK(s) {
  const m = activeMatch(s) || curMatch(s) || EMPTY_MATCH;
  const live = !!activeMatch(s);
  const ready = live && !m.p.includes(null);
  const step = live && m.q ? m.q.step : null;
  const left = questions.length - s.qCursor;

  const slot = (k) => {
    const id = m.p[k];
    return `<div class="slot ${id ? 'filled' : ''}"><div class="nm">${id ? esc(name(id)) : '<span class="muted">待定</span>'}</div>
      <div class="pts">${m.score[k]}</div>
      <div class="sub">${B(id ? '换人' : '随机', 'reroll', { on: live && !m.q, data: { k } })}${B('清空', 'clearSlot', { on: live && !m.q && !!id, data: { k } })}</div></div>`;
  };
  const status = !s.matches.length
    ? '还没有开始比赛'
    : !live
      ? `第 ${s.matches.length} 场结束 · ${esc(name(m.p[m.winner]))} 获得指定卡`
      : `第 ${s.matches.length} 场 · 先得 ${m.target} 分获胜`;
  const qStatus = live && m.q ? `第 ${m.asked} 题 · ${m.q.id} · ${m.q.scored ? '已判分' : STEP_LABEL[step]}` : ready ? '选手就位后出题' : live ? '先确定两位选手' : '—';

  const canAsk = ready && (!m.q || m.q.scored) && left > 0;
  const nameBtns = people.filter((x) => !x.host).map((x) => {
    const ok = live && !m.q && m.p.includes(null) && canPlay(s, x.id) && !m.p.includes(x.id);
    return `<button class="${played(s).has(x.id) ? 'played' : ''}" data-act="pick" data-id="${x.id}" ${ok ? '' : 'disabled'}>${esc(x.name)}</button>`;
  }).join('');

  return matchRow(s) + demoBlock(s) + `<div class="block"><h3>${status}</h3>
      <div class="players">${slot(0)}<div class="vs">VS</div>${slot(1)}</div>
      <div class="slots c2" style="margin-top:8px">${B('随机两人', 'randomBoth', { on: live && !m.q })}${B('本场改为先得 3 分', 'target3', { on: live && m.target === 4 && ready })}</div></div>
    <div class="block"><h3>出题 · ${qStatus}</h3>
      <div class="slots c3">${B(m.q ? '下一题' : '出题', 'ask', { on: canAsk, kind: 'primary' })}
        ${B('显示选项', 'step', { on: step === 'text', data: { to: 'options', target: 'match' } })}
        ${B('揭晓答案', 'step', { on: step === 'options', data: { to: 'answer', target: 'match' } })}</div>
      <div class="slots c3">${[0, 1].map((k) => B('+1 ' + (m.p[k] ? esc(name(m.p[k])) : `选手 ${k + 1}`), 'score', { on: step === 'answer' && !m.q.scored, kind: 'primary', data: { k } })).join('')}
        ${B('本题无人得分', 'score', { on: step === 'answer' && !m.q.scored, data: { k: -1 } })}</div>
      <div class="slots c2">${[0, 1].map((k) => B('判 ' + (m.p[k] ? esc(name(m.p[k])) : `选手 ${k + 1}`) + ' 胜', 'manualWin', { on: ready, data: { k } })).join('')}</div></div>
    <div class="block"><h3>点名字上场（填入空位）</h3><div class="names">${nameBtns}</div></div>`;
}

function renderCards(s) {
  const t = s.turn;
  const allDone = cardsDone(s);
  const card = allDone ? null : s.cards[t.k];
  const status = s.cards.length
    ? s.cards.map((c, i) => {
        const st = c.giver ? (c.revealed ? `${esc(name(c.giver))} → ${esc(name(c.winner))}` : `${esc(name(c.winner))} · 送出者未揭晓`) : `${esc(name(c.winner))}`;
        return `<div class="${i === t.k ? 'now' : c.giver ? '' : 'muted'}">第 ${i + 1} 张　${st}</div>`;
      }).join('')
    : '<div class="muted">本次没有指定卡</div>';

  const choosing = card && !card.giver;
  const catBtns = CATS.map((c) => {
    const n = choosing ? t.order.filter((k) => SC.svcOf(k).cat === c.id).length : 0;
    return B(`${c.icon} ${c.name} ${choosing ? n : ''}`, 'cat', { on: choosing && n > 0, kind: t.cat === c.id && choosing ? 'on' : '', data: { id: c.id } });
  }).join('');

  const items = choosing && t.cat ? t.order.filter((k) => SC.svcOf(k).cat === t.cat) : [];
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const slice = items.slice(t.page * PAGE_SIZE, (t.page + 1) * PAGE_SIZE);
  const grid = Array.from({ length: PAGE_SIZE }, (_, i) =>
    slice[i] ? B(`<b>${t.page * PAGE_SIZE + i + 1}</b><span>${esc(SC.svcOf(slice[i]).text)}</span>`, 'choose', { data: { key: slice[i] } }) : '<div class="empty"></div>').join('');

  const picked = card && card.giver
    ? `${esc(name(card.winner))} 拿走『${esc(byId[card.giver].services[card.si].text)}』<br>送出者：${card.revealed ? `<b>${esc(name(card.giver))}</b>` : '<span class="muted">未揭晓</span>'}`
    : `<span class="muted">${choosing ? (t.cat ? '胜者报编号后点选' : '胜者先说想要哪一类') : '指定卡已全部用完'}</span>`;

  const gen = ui.confirm === 'generate'
    ? `<div class="confirm">生成后接龙固定，<b>不可撤销、不可重新生成</b>。<div class="slots c2">${B('确认生成', 'generate', { kind: 'primary' })}${B('取消', 'cancel')}</div></div>`
    : `<div class="slots c2">${B('生成接龙…', 'askGenerate', { on: allDone, kind: allDone ? 'primary' : '' })}<span></span></div>`;

  return `<div class="block"><h3>指定卡 · 按 PK 场次依次使用</h3><div class="cards-status">${status}</div></div>
    <div class="block"><h3>${card ? `第 ${t.k + 1} 张 · ${esc(name(card.winner))} 选类别` : '选类别'}</h3><div class="slots c5">${catBtns}</div>
      <div class="items">${grid}</div>
      <div class="slots c3">${B('上一页', 'page', { on: choosing && t.page > 0, data: { d: -1 } })}${B(`${t.page + 1} / ${pages} 页`, 'noop', { on: false })}${B('下一页', 'page', { on: choosing && t.page + 1 < pages, data: { d: 1 } })}</div>
      <div class="slots c2">${B('返回类别墙', 'wall', { on: choosing && !!t.cat })}<span></span></div></div>
    <div class="block"><h3>指定结果</h3><div class="picked">${picked}</div>
      <div class="slots c2">${B('揭晓送出者', 'revealGiver', { on: !!(card && card.giver && !card.revealed), kind: 'primary' })}
        ${B(t.k + 1 < s.cards.length ? '下一位胜者' : '查看接龙初始状态', 'nextTurn', { on: !!(card && card.revealed), kind: 'primary' })}</div></div>
    <div class="block"><h3>生成接龙</h3>${gen}${ui.msg ? `<div class="muted">${esc(ui.msg)}</div>` : ''}</div>`;
}

function linkLine(s, giver, project) {
  const card = cardOfGiver(s, giver);
  const svcs = byId[giver].services;
  const svc = card ? esc(svcs[card.si].text) : svcs.map((x) => esc(x.text)).join(' / ');
  return `<div class="link"><div class="body"><div class="who">${esc(name(giver))} → ${esc(name(receiverOf(s, giver)))}</div>
    <div class="muted">${svc}</div></div>${project ? B('投到大屏', 'project', { data: { id: giver } }) : ''}</div>`;
}

// 服务一览里只能搜服务（球上没有名字）；接龙里搜名字或服务
function suggestions(s, q) {
  if (!q) return [];
  let list;
  if (ui.tab === 'intro') {
    if (s.screen.type !== 'services') return [];
    list = people.flatMap((p) => p.services.map((x, si) => ({ key: SC.svcKey(p.id, si), label: (x.star ? '★ ' : '') + x.text, r: SC.rankMatch(q, [], x.text) })));
  } else {
    if (!s.chain) return [];
    list = s.chain.map((g) => {
      const r = receiverOf(s, g);
      const text = SC.linkText(s, g);
      return { key: g, label: `${name(g)} → ${name(r)}`, sub: text, r: SC.rankMatch(q, [name(g), name(r)], text) };
    });
  }
  return list.filter((x) => x.r >= 0).sort((a, b) => a.r - b.r).slice(0, 8);
}

// 亮点服务：提前标记的有趣服务，点一下在地球仪上聚焦
function starBlock(s, on) {
  const stars = people.flatMap((p) => p.services.map((x, si) => ({ p, x, key: SC.svcKey(p.id, si) }))).filter((it) => it.x.star);
  if (!stars.length) return '';
  const focus = s.globe && s.globe.focus;
  return `<div class="block"><h3>亮点服务 · ${stars.length} 项</h3>${stars.map((it) =>
    `<button class="star ${on && focus === it.key ? 'on' : ''}" data-act="focusKey" data-key="${it.key}" ${on ? '' : 'disabled'}>
      <span class="t">★ ${esc(it.x.text)}<span class="k">${esc(it.p.name)}</span></span></button>`).join('')}</div>`;
}

function globeBlock(s, on) {
  return `<div class="block"><h3>地球仪 · 在左侧预览上滚轮缩放、拖动旋转</h3>
    <div class="slots c2">${B('复位', 'gReset', { on })}<span></span></div></div>`;
}

function searchBlock(s, title, placeholder, on) {
  const q = ui.query.trim();
  const sug = on ? suggestions(s, q) : [];
  ui.sel = Math.min(ui.sel, Math.max(0, sug.length - 1));
  const list = sug.length
    ? `<div class="suggest">${sug.map((x, i) => `<button class="${i === ui.sel ? 'sel' : ''}" data-act="pickSug" data-i="${i}">${esc(x.label)}${x.sub ? `<span class="k">${esc(x.sub)}</span>` : ''}</button>`).join('')}</div>`
    : on && q ? '<div class="muted" style="margin-top:4px">没有匹配</div>' : '';
  return `<div class="block"><h3>${title}</h3><input type="search" id="q" autocomplete="off" value="${esc(ui.query)}" placeholder="${placeholder}" ${on ? '' : 'disabled'}>${list}</div>`;
}

function renderChain(s) {
  const n = s.chain.length;
  const revealed = Object.keys(s.revealed).length;
  const cur = s.screen.type === 'link' ? s.screen.giver : null;
  const t = s.screen.type;
  return `<div class="block"><h3>揭晓 · 已揭晓 ${revealed} / ${n}（含指定卡）</h3>
      <div class="slots c3">${B('下一位', 'next', { on: revealed < n, kind: 'primary' })}${B('显示进度', 'progress', { kind: t === 'progress' ? 'on' : '' })}${B('分配完毕', 'done', { kind: t === 'done' ? 'on' : '' })}</div>
      <div class="current">${cur ? linkLine(s, cur, false) : '<span class="muted">大屏当前没有显示某一环</span>'}</div></div>
    ${globeBlock(s, t === 'done')}
    <div class="block"><h3>查询页 · 生成后下载一次并上传</h3>
      <div class="slots c2">${B('下载查询页', 'download', { kind: ui.builtAt ? '' : 'primary' })}${B('预览查询页', 'previewLookup')}</div>
      <div class="line" style="flex-wrap:nowrap"><input type="url" id="lookupUrl" placeholder="上传后的查询页网址" value="${esc(s.lookup ? s.lookup.url : '')}">${B('保存', 'saveUrl')}</div>
      <div class="muted" style="margin-top:4px">${s.lookup ? '分配完毕页会显示这个网址的二维码' : '填好网址后，分配完毕页才会显示二维码'}</div></div>
    ${searchBlock(s, t === 'done' ? '搜索 · 在地球仪上聚焦' : '搜索 · 投到大屏', '名字或服务，例如：火锅、何乐', true)}`;
}

// 预览下方的主持人信息：大屏正在显示什么，以及只给主持人看的数字和细节
const SCREEN_NAME = {
  title: '标题', services: '服务一览', q: '题目', players: '选手亮相', win: 'PK 胜者', wall: '指定卡 · 类别墙', list: '指定卡 · 服务列表',
  picked: '指定卡 · 指定结果', locks: '接龙初始状态', progress: '揭晓进度', link: '一环', done: '分配完毕',
};
function renderInfo(s) {
  const t = s.screen.type;
  const rows = [];
  const add = (k, v) => rows.push(`<dt>${k}</dt><dd>${v}</dd>`);
  const stars = people.reduce((n, p) => n + p.services.filter((x) => x.star).length, 0);
  const focus = s.globe && s.globe.focus;
  let sub = '';
  if (t === 'services') {
    add('规模', `${people.length} 人 · ${people.length * 2} 项服务 · 亮点 ${stars} 项`);
    if (focus && focus.includes(':')) {
      const v = SC.svcOf(focus);
      add('聚焦', `${v.star ? '★ ' : ''}${esc(v.text)} <span class="muted">· ${esc(name(v.pid))}</span>`);
    }
  } else if (t === 'q' && s.screen.demo && s.demo) {
    sub = `示例 ${s.demo.i + 1} / ${samples.length}`;
    add('进度', STEP_LABEL[s.demo.step]);
  } else if ((t === 'q' || t === 'players' || t === 'win') && curMatch(s)) {
    const m = curMatch(s);
    sub = `第 ${s.matches.length} 场`;
    add('比分', `${esc(name(m.p[0]))} ${m.score[0]} : ${m.score[1]} ${esc(name(m.p[1]))} <span class="muted">· 先得 ${m.target} 分</span>`);
    if (m.q && t === 'q') add('题目', `第 ${m.asked} 题 · ${m.q.id} · ${m.q.scored ? '已判分' : STEP_LABEL[m.q.step]}`);
    add('题库', `剩 ${questions.length - s.qCursor} 题`);
  } else if ((t === 'wall' || t === 'list' || t === 'picked') && s.turn && s.cards[s.turn.k]) {
    const c = s.cards[s.turn.k];
    sub = `第 ${s.turn.k + 1} / ${s.cards.length} 张`;
    add('胜者', esc(name(c.winner)));
    add('可选', `${s.turn.order.length} 项`);
    if (c.giver) add('送出者', c.revealed ? esc(name(c.giver)) : '<span class="muted">未揭晓</span>');
  } else if (s.chain && (t === 'progress' || t === 'link' || t === 'done' || t === 'locks')) {
    add('揭晓', `${Object.keys(s.revealed).length} / ${s.chain.length}`);
    const g = t === 'link' ? s.screen.giver : t === 'done' && focus && s.chain.includes(focus) ? focus : null;
    if (g) add(t === 'link' ? '这一环' : '聚焦', `${esc(name(g))} → ${esc(name(receiverOf(s, g)))} <span class="muted">· ${esc(SC.linkText(s, g))}</span>`);
    if (t === 'done') add('查询页', s.lookup ? '已填网址，大屏显示二维码' : '<span class="muted">未填网址，大屏不显示二维码</span>');
  }
  return `<div class="now">大屏正在显示：${SCREEN_NAME[t] || t}${sub ? `<span>${sub}</span>` : ''}</div>${rows.length ? `<dl>${rows.join('')}</dl>` : ''}`;
}

function renderPanel(s, tab) {
  if (tab === 'intro') return renderIntro(s);
  if (tab === 'pk') return renderPK(s);
  if (tab === 'cards') {
    if (!s.pkEnded) return gate('PK 结束后集中使用指定卡', B('结束 PK，去用指定卡', 'endPK', { on: !activeMatch(s) }));
    return renderCards(s);
  }
  if (!s.chain) return gate(s.pkEnded ? '指定卡用完后，在"指定卡"环节生成接龙' : 'PK 和指定卡完成后生成接龙');
  return renderChain(s);
}

function render() {
  if (!ui.tab) ui.tab = phaseOf(state);
  const focus = document.activeElement && document.activeElement.id === 'q';
  const caret = focus ? document.activeElement.selectionStart : 0;
  const panelEl = document.getElementById('panel');
  const scroll = panelEl.scrollTop;
  document.getElementById('tabs').innerHTML = renderTabs();
  document.getElementById('tools').innerHTML = renderTools();
  document.getElementById('panel').innerHTML = renderPanel(state, ui.tab);
  document.getElementById('info').innerHTML = renderInfo(state);
  document.getElementById('grab').classList.toggle('on', isGlobe(state));
  panelEl.scrollTop = scroll;
  if (focus) {
    const el = document.getElementById('q');
    el.focus();
    el.setSelectionRange(caret, caret);
  }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || b.disabled) return;
  const fn = A[b.dataset.act];
  if (fn) fn(b.dataset);
});
// 键盘：→ / ↓ 下一步，← / ↑ 撤销上一步（只在 PK 环节生效，输入框内不响应）
function forwardStep(s) {
  const m = activeMatch(s);
  if (m) {
    if (m.p.includes(null)) return null;
    if (!m.q || m.q.scored) return questions.length - s.qCursor > 0 ? () => A.ask() : null;
    if (m.q.step === 'text') return () => A.step({ to: 'options', target: 'match' });
    if (m.q.step === 'options') return () => A.step({ to: 'answer', target: 'match' });
    return null; // 揭晓后需要先判分
  }
  if (s.pkEnded) return null;
  const d = s.demo;
  if (!d) return () => A.demoAsk();
  if (d.step === 'text') return () => A.step({ to: 'options', target: 'demo' });
  if (d.step === 'options') return () => A.step({ to: 'answer', target: 'demo' });
  return d.i + 1 < samples.length ? () => A.demoAsk() : null;
}

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || ui.tab !== 'pk') return;
  if (e.target.closest && e.target.closest('input, textarea')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    e.preventDefault();
    const fn = forwardStep(state);
    if (fn) fn();
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    e.preventDefault();
    A.undo();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    ui.query = e.target.value;
    ui.sel = 0;
    render();
  }
});

// 搜索下拉：↑↓ 选择，回车确认，Esc 清空
document.addEventListener('keydown', (e) => {
  if (e.target.id !== 'q' || e.isComposing) return;
  const n = suggestions(state, ui.query.trim()).length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (n) ui.sel = (ui.sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
    render();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (n) A.pickSug({ i: ui.sel });
  } else if (e.key === 'Escape') {
    ui.query = '';
    ui.sel = 0;
    render();
  }
});

// 预览上拖动旋转、滚轮缩放：直接改视角并同步，不进撤销历史
const grab = document.getElementById('grab');
let drag = null;
let pending = false;
const viewSave = () => {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    SC.save(state);
    document.getElementById('info').innerHTML = renderInfo(state);
  });
};
grab.addEventListener('pointerdown', (e) => {
  const t = SC.globeTarget(state, SC.globeModel(state), Date.now());
  drag = { x: e.clientX, y: e.clientY, yaw: t.yaw, pitch: t.pitch };
  grab.setPointerCapture(e.pointerId);
});
grab.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const g = state.globe || (state.globe = SC.freshGlobe());
  g.focus = null;
  g.yaw0 = drag.yaw + (e.clientX - drag.x) * 0.008;
  g.pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.008, -1.3, 1.3);
  g.t0 = Date.now();
  viewSave();
});
const endDrag = () => (drag = null);
grab.addEventListener('pointerup', endDrag);
grab.addEventListener('pointercancel', endDrag);
grab.addEventListener('wheel', (e) => {
  e.preventDefault();
  const g = state.globe || (state.globe = SC.freshGlobe());
  g.zoom = clamp(g.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08), 0.6, 3.2);
  viewSave();
}, { passive: false });

render();
