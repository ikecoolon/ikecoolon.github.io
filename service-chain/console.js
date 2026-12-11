const { people, questions, samples, CATS, byId, esc, name } = SC;
const DEFAULT_MATCHES = 3;
const PAGE_SIZE = 9;

let state = SC.load();
let history = SC.loadHistory();
const ui = { confirm: null, query: '', builtAt: null };

// ---------- 派生 ----------
const curMatch = (s) => s.matches[s.matches.length - 1] || null;
const activeMatch = (s) => {
  const m = curMatch(s);
  return m && m.winner == null && !s.pkEnded ? m : null;
};
const winners = (s) => s.matches.filter((m) => m.winner != null).map((m) => m.p[m.winner]);
const played = (s) => new Set(s.matches.flatMap((m) => m.p).filter(Boolean));
const canPlay = (s, id) => !byId[id].host && !s.absent[id] && !winners(s).includes(id);
const randomPool = (s, exclude) => {
  const p = played(s);
  return people.filter((x) => canPlay(s, x.id) && !p.has(x.id) && !exclude.includes(x.id)).map((x) => x.id);
};
const locks = (s) => s.cards.filter((c) => c.giver).map((c) => ({ giver: c.giver, winner: c.winner }));
const receiverOf = (s, giver) => {
  const i = s.chain.indexOf(giver);
  return s.chain[(i + 1) % s.chain.length];
};
const cardOfGiver = (s, giver) => s.cards.find((c) => c.giver === giver);

// ---------- 提交 ----------
function act(fn, { record = true } = {}) {
  const before = JSON.stringify(state);
  const s = JSON.parse(before);
  if (fn(s) === false) return;
  if (record) history.push(before);
  ui.confirm = null;
  state = s;
  SC.save(state, history);
  render();
}

function undo() {
  if (!history.length) return;
  state = JSON.parse(history.pop());
  ui.confirm = null;
  SC.save(state, history);
  render();
}

// ---------- 动作 ----------
const A = {
  openDisplay() {
    window.open('display.html', 'sc-display', 'width=1280,height=760');
  },
  undo,
  askReset() {
    ui.confirm = 'reset';
    render();
  },
  reset() {
    history = [];
    state = SC.initialState();
    ui.confirm = null;
    SC.save(state, history);
    render();
  },
  cancel() {
    ui.confirm = null;
    render();
  },
  absent: ({ id }) => act((s) => void (s.absent[id] ? delete s.absent[id] : (s.absent[id] = true))),
  title: () => act((s) => void (s.screen = { type: 'title' })),

  // 示例题
  demoStart: () =>
    act((s) => {
      s.demo = { i: 0, step: 'text' };
      s.screen = { type: 'q', demo: true };
    }),
  demoNext: () =>
    act((s) => {
      s.demo = { i: s.demo.i + 1, step: 'text' };
      s.screen = { type: 'q', demo: true };
    }),
  demoEnd: () =>
    act((s) => {
      s.demo = null;
      s.screen = { type: 'title' };
    }),
  step: ({ to }) =>
    act((s) => {
      if (s.screen.demo) s.demo.step = to;
      else curMatch(s).q.step = to;
    }),

  // PK
  newMatch: () =>
    act((s) => {
      s.demo = null;
      s.matches.push({ p: [null, null], score: [0, 0], target: 4, winner: null, q: null, asked: 0 });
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
  clearSlot: ({ k }) => act((s) => void (activeMatch(s).p[+k] = null)),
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
      const other = m.p[1 - k];
      const pool = SC.shuffle(randomPool(s, [other, m.p[+k]].filter(Boolean)));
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
  dropMatch: () =>
    act((s) => {
      s.matches.pop();
      s.screen = { type: 'title' };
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
  page: ({ d }) => act((s) => void (s.turn.page += +d)),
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
    }),
  nextTurn: () => act((s) => startTurn(s, s.turn.k + 1)),

  // 接龙
  askGenerate() {
    ui.confirm = 'generate';
    render();
  },
  generate() {
    const chain = SC.generateChain(locks(state));
    if (!chain) {
      alertInline('排不出满足约束的接龙，请检查名单。');
      return;
    }
    act((s) => {
      s.chain = chain;
      s.turn = null;
      s.cursor = 0;
      s.revealed = Object.fromEntries(s.cards.map((c) => [c.giver, true]));
      s.screen = { type: 'progress' };
    });
    // 单向门：生成之后不能撤销回生成之前
    history = [];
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
  project: ({ id }) => act((s) => void (s.screen = { type: 'link', giver: id, search: true })),
  pickSvc: ({ id, si }) =>
    act((s) => {
      if (s.choices[id] === +si) delete s.choices[id];
      else s.choices[id] = +si;
    }),
  done: () => act((s) => void (s.screen = { type: 'done' })),
  async download() {
    const html = await SC.buildLookupHtml(SC.lookupPayload(state));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = 'index.html';
    a.click();
    ui.builtAt = Date.now();
    render();
  },
  async preview() {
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

let inlineMsg = '';
function alertInline(msg) {
  inlineMsg = msg;
  render();
}

// ---------- 渲染 ----------
const btn = (label, act, attrs = '', cls = '') =>
  `<button class="${cls}" data-act="${act}" ${attrs}>${label}</button>`;

function renderTop() {
  const s = state;
  const screenNames = {
    title: '标题', q: s.screen.demo ? '示例题' : 'PK 题目', players: '选手亮相', win: 'PK 胜者', wall: '类别墙',
    list: '服务列表', picked: '指定结果', locks: '接龙初始状态', progress: '揭晓进度', link: '一环', done: '分配完毕',
  };
  return `<h1>控制台 · 跨年服务接龙</h1>
    ${btn('打开展示窗', 'openDisplay')}
    ${btn(`撤销上一步${history.length ? '' : ''}`, 'undo', history.length ? '' : 'disabled')}
    ${ui.confirm === 'reset'
      ? `<span>清空全部演示进度？</span>${btn('确认重置', 'reset', '', 'danger')}${btn('取消', 'cancel')}`
      : btn('重置演示', 'askReset')}
    <span class="screen">展示窗：${screenNames[s.screen.type] || s.screen.type}</span>`;
}

function renderRoster() {
  const s = state;
  const m = activeMatch(s);
  const needPick = m && m.p.includes(null);
  const wins = winners(s);
  const p = played(s);
  const fams = [...new Set(people.map((x) => x.family))];
  const groups = fams.map((f) => {
    const members = people.filter((x) => x.family === f);
    return `<div class="family">${members.length > 1 ? esc(f) : '单身'}</div>` +
      members.map((x) => {
        const tags = [
          x.host && '<span class="chip">主持人</span>',
          wins.includes(x.id) && '<span class="chip ok">指定卡</span>',
          !wins.includes(x.id) && p.has(x.id) && '<span class="chip">已上场</span>',
        ].filter(Boolean).join(' ');
        const pickBtn = needPick && canPlay(s, x.id) && !m.p.includes(x.id) ? btn('上场', 'pick', `data-id="${x.id}"`) : '';
        return `<div class="person ${s.absent[x.id] ? 'absent' : ''}">
          <span class="nm">${esc(x.name)} ${tags}</span>${pickBtn}
          ${btn(s.absent[x.id] ? '到场' : '缺席', 'absent', `data-id="${x.id}"`)}</div>`;
      }).join('');
  });
  return `<section><h2>名单 <small>${people.length} 人 · 缺席 ${Object.keys(s.absent).length}</small></h2>${groups.join('')}</section>`;
}

function qControls(q, step, scored, demo) {
  const out = [];
  out.push(`<div class="qtext">${esc(q.text)}</div>`);
  if (step !== 'text') out.push(`<div class="muted">${q.options.map((o, i) => 'ABCD'[i] + ' ' + esc(o)).join('　')}</div>`);
  out.push(`<div class="row">答案：${step === 'answer' ? `<b>${'ABCD'[q.answer]} ${esc(q.options[q.answer])}</b> <span class="muted">${esc(q.ref)}</span>` : '<span class="muted">（揭晓后显示）</span>'}</div>`);
  const row = [];
  if (step === 'text') row.push(btn('显示选项', 'step', 'data-to="options"', 'primary'));
  if (step === 'options') row.push(btn('揭晓答案', 'step', 'data-to="answer"', 'primary'));
  out.push(`<div class="row">${row.join('')}</div>`);
  return out.join('');
}

function renderIntro() {
  const s = state;
  const on = !s.pkEnded && !activeMatch(s);
  let demo = '';
  if (s.demo) {
    const q = samples[s.demo.i];
    demo = `<div class="row"><b>示例 ${s.demo.i + 1} / ${samples.length}</b></div>${qControls(q, s.demo.step, false, true)}
      <div class="row">${s.demo.i + 1 < samples.length ? btn('下一道示例', 'demoNext') : ''}${btn('结束示例', 'demoEnd')}</div>`;
  } else {
    demo = `<div class="row">${btn('展示窗：标题', 'title')}${btn('开始示例题（3 道）', 'demoStart')}</div>`;
  }
  return `<section class="${on ? '' : 'off'}"><h2>开场与规则演示</h2>${on ? demo : '<span class="muted">PK 进行中或已结束</span>'}</section>`;
}

function renderPK() {
  const s = state;
  if (s.pkEnded) {
    const list = s.matches.map((m, i) => `第 ${i + 1} 场：${esc(name(m.p[m.winner]))} 胜`).join('　');
    return `<section class="off"><h2>PK <small>已结束</small></h2>${list || '未进行 PK'}</section>`;
  }
  const m = activeMatch(s);
  const n = s.matches.length;
  const done = s.matches.filter((x) => x.winner != null);
  const history_ = done.map((x, i) =>
    `<div class="muted">第 ${i + 1} 场　${esc(name(x.p[0]))} ${x.score[0]} : ${x.score[1]} ${esc(name(x.p[1]))}　→ ${esc(name(x.p[x.winner]))} 获得指定卡</div>`).join('');
  const left = questions.length - s.qCursor;

  if (!m) {
    const next = done.length + 1;
    const extra = done.length >= DEFAULT_MATCHES;
    return `<section><h2>PK <small>默认 ${DEFAULT_MATCHES} 场 · 已完成 ${done.length} 场 · 题库剩余 ${left} 题</small></h2>${history_}
      <div class="row">${btn(extra ? `再加一场（第 ${next} 场）` : `开始第 ${next} 场`, 'newMatch', left < 4 ? 'disabled' : '', extra ? '' : 'primary')}
      ${btn('结束 PK，进入指定卡', 'endPK', '', extra ? 'primary' : '')}</div>
      ${left < 4 ? '<div class="muted">题库剩余不足 4 题</div>' : ''}</section>`;
  }

  const slots = m.p.map((id, k) => `<div class="row"><b>选手 ${k + 1}</b>　${id ? esc(name(id)) : '<span class="muted">未选</span>'}
      ${btn(id ? '重抽' : '随机', 'reroll', `data-k="${k}"`)}${id ? btn('清空', 'clearSlot', `data-k="${k}"`) : ''}</div>`).join('');
  const ready = !m.p.includes(null);
  let body = '';
  if (!ready || !m.q) {
    body = `<div class="row">${btn('随机两人', 'randomBoth')}<span class="muted">或在左侧名单点"上场"；随机范围不含主持人、已上场、已获卡、缺席</span></div>${slots}
      <div class="row">${btn('出题', 'ask', ready && m.q === null ? '' : 'disabled', 'primary')}${btn('取消本场', 'dropMatch')}</div>`;
  } else {
    const q = questions.find((x) => x.id === m.q.id);
    const scoreRow = m.q.step === 'answer' && !m.q.scored
      ? `<div class="row">${btn('+1 ' + esc(name(m.p[0])), 'score', 'data-k="0"', 'primary')}${btn('+1 ' + esc(name(m.p[1])), 'score', 'data-k="1"', 'primary')}${btn('本题无人得分', 'score', 'data-k="-1"')}</div>`
      : '';
    body = `<div class="row score">${esc(name(m.p[0]))} ${m.score[0]} : ${m.score[1]} ${esc(name(m.p[1]))}<span class="chip">先得 ${m.target} 分</span></div>
      <div class="row muted">第 ${m.asked} 题（${q.id}）</div>${qControls(q, m.q.step)}${scoreRow}
      <div class="row">${m.q.scored ? btn('下一题', 'ask', left ? '' : 'disabled', 'primary') : ''}
        ${m.target === 4 ? btn('本场改为先得 3 分', 'target3') : ''}
        ${btn('判 ' + esc(name(m.p[0])) + ' 胜', 'manualWin', 'data-k="0"')}${btn('判 ' + esc(name(m.p[1])) + ' 胜', 'manualWin', 'data-k="1"')}</div>
      ${left ? '' : '<div class="muted">题库已用完，请手动判定胜者</div>'}`;
  }
  return `<section><h2>PK · 第 ${n} 场 <small>题库剩余 ${left} 题</small></h2>${history_}${body}</section>`;
}

function renderCards() {
  const s = state;
  if (!s.pkEnded) return `<section class="off"><h2>指定卡</h2><span class="muted">PK 结束后集中使用</span></section>`;
  if (s.chain) return `<section class="off"><h2>指定卡 <small>已用完</small></h2>${lockList(s)}</section>`;
  if (!s.cards.length) return `<section><h2>指定卡</h2><span class="muted">没有指定卡，可直接生成接龙</span></section>`;
  const t = s.turn;
  const list = s.cards.map((c, i) => {
    const st = c.giver ? (c.revealed ? `${esc(name(c.giver))} → ${esc(name(c.winner))}` : '已指定，送出者未揭晓') : i === t.k ? '正在选择' : '等待';
    return `<div class="${i === t.k ? '' : 'muted'}">第 ${i + 1} 张　${esc(name(c.winner))}　· ${st}</div>`;
  }).join('');
  if (t.k >= s.cards.length) return `<section><h2>指定卡 <small>全部用完</small></h2>${list}</section>`;
  const card = s.cards[t.k];
  let body = '';
  if (card.giver) {
    const svc = byId[card.giver].services[card.si];
    body = `<div class="qtext">${esc(name(card.winner))} 指定了『${esc(svc.text)}』</div>
      <div class="row">送出者：${card.revealed ? `<b>${esc(name(card.giver))}</b>` : '<span class="muted">（揭晓后显示）</span>'}</div>
      <div class="row">${card.revealed ? btn(t.k + 1 < s.cards.length ? '下一位胜者' : '查看接龙初始状态', 'nextTurn', '', 'primary') : btn('揭晓送出者', 'revealGiver', '', 'primary')}</div>`;
  } else if (!t.cat) {
    body = `<div class="row muted">${esc(name(card.winner))} 先选类别：</div><div class="row">` +
      CATS.map((c) => {
        const n = t.order.filter((k) => SC.svcOf(k).cat === c.id).length;
        return btn(`${c.icon} ${c.name} · ${n}`, 'cat', `data-id="${c.id}" ${n ? '' : 'disabled'}`);
      }).join('') + `</div><div class="muted">可选 ${t.order.length} 项，已排除本家庭、已被指定者的服务和会导致排不成大环的服务</div>`;
  } else {
    const items = t.order.filter((k) => SC.svcOf(k).cat === t.cat);
    const pages = Math.ceil(items.length / PAGE_SIZE);
    const slice = items.slice(t.page * PAGE_SIZE, (t.page + 1) * PAGE_SIZE);
    const c = SC.catOf(t.cat);
    body = `<div class="row"><b>${c.icon} ${c.name}</b><span class="muted">第 ${t.page + 1} / ${pages} 页</span></div>
      <div class="grid">${slice.map((k, i) => btn(`<b>${t.page * PAGE_SIZE + i + 1}</b>${esc(SC.svcOf(k).text)}`, 'choose', `data-key="${k}"`, 'item')).join('')}</div>
      <div class="row">${btn('上一页', 'page', `data-d="-1" ${t.page ? '' : 'disabled'}`)}${btn('下一页', 'page', `data-d="1" ${t.page + 1 < pages ? '' : 'disabled'}`)}${btn('返回类别墙', 'wall')}</div>`;
  }
  return `<section><h2>指定卡 · 第 ${t.k + 1} 张 <small>${esc(name(card.winner))}</small></h2>${list}<hr style="border:0;border-top:1px solid var(--line)">${body}</section>`;
}

function lockList(s) {
  return s.cards.filter((c) => c.giver).map((c) => `<div class="muted">${esc(name(c.giver))} → ${esc(name(c.winner))}　『${esc(byId[c.giver].services[c.si].text)}』</div>`).join('');
}

function linkCard(s, giver, withProject) {
  const recv = receiverOf(s, giver);
  const card = cardOfGiver(s, giver);
  const svcs = byId[giver].services;
  const opts = card
    ? `<span class="chip ok">指定卡</span> ${esc(svcs[card.si].text)}`
    : svcs.map((x, i) => btn(esc(x.text), 'pickSvc', `data-id="${giver}" data-si="${i}"`, s.choices[giver] === i ? 'on' : '')).join('') +
      `<span class="muted">${s.choices[giver] != null ? '已记录选择' : '点选接收者选中的服务'}</span>`;
  return `<div class="link"><div class="row"><span class="who">${esc(name(giver))} → ${esc(name(recv))}</span>
    ${withProject ? btn('投到大屏', 'project', `data-id="${giver}"`) : ''}</div><div class="row">${opts}</div></div>`;
}

function renderChain() {
  const s = state;
  if (!s.pkEnded) return `<section class="off"><h2>接龙</h2><span class="muted">指定卡用完后生成</span></section>`;
  if (!s.chain) {
    const ready = !s.cards.length || (s.turn && s.turn.k >= s.cards.length);
    const confirm = ui.confirm === 'generate'
      ? `<div class="confirm">生成后接龙固定，<b>不可撤销、不可重新生成</b>。确认生成？<div class="row">${btn('确认生成', 'generate', '', 'primary')}${btn('取消', 'cancel')}</div></div>`
      : `<div class="row">${btn('生成接龙', 'askGenerate', ready ? '' : 'disabled', 'primary')}</div>`;
    return `<section class="${ready ? '' : 'off'}"><h2>接龙</h2>${lockList(s)}${confirm}${inlineMsg ? `<div class="muted">${esc(inlineMsg)}</div>` : ''}</section>`;
  }
  const n = s.chain.length;
  const revealed = Object.keys(s.revealed).length;
  const cur = s.screen.type === 'link' ? s.screen.giver : null;
  const q = ui.query.trim();
  let results = '';
  if (q) {
    const hit = s.chain.filter((g) => {
      const r = receiverOf(s, g);
      return name(g).includes(q) || name(r).includes(q) || byId[g].services.some((x) => x.text.includes(q));
    });
    results = hit.length ? hit.slice(0, 8).map((g) => linkCard(s, g, true)).join('') : '<div class="muted">没有匹配</div>';
  }
  const lk = `<div class="row">${btn('下载查询页', 'download', '', 'primary')}${btn('预览查询页', 'preview')}
      <span class="muted">${ui.builtAt ? new Date(ui.builtAt).toLocaleTimeString() + ' 已下载；补记选择后重新下载上传' : '数据写在页面里，上传到服务器后生效'}</span></div>
    <div class="row"><input type="url" id="lookupUrl" placeholder="查询页网址（用于展示窗二维码）" value="${esc(s.lookup ? s.lookup.url : '')}">${btn('保存网址', 'saveUrl')}</div>`;
  return `<section><h2>接龙 <small>已揭晓 ${revealed} / ${n}（含指定卡 ${s.cards.filter((c) => c.giver).length} 环）</small></h2>
    <div class="row">${btn('下一位', 'next', revealed < n ? '' : 'disabled', 'primary')}
      ${btn('分配完毕', 'done', '', s.screen.type === 'done' ? 'on' : '')}</div>
    ${cur ? linkCard(s, cur, false) : ''}
    <h2 style="margin-top:14px">搜索 <small>名字或服务，可投到大屏采访</small></h2>
    <input type="search" id="q" value="${esc(ui.query)}" placeholder="例如：火锅、何乐">
    ${results}
    <h2 style="margin-top:14px">查询页</h2>${lk}</section>`;
}

function render() {
  const focus = document.activeElement && document.activeElement.id === 'q';
  const caret = focus ? document.activeElement.selectionStart : 0;
  document.getElementById('top').innerHTML = renderTop();
  document.getElementById('roster').innerHTML = renderRoster();
  document.getElementById('stage').innerHTML = renderIntro() + renderPK() + renderCards() + renderChain();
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
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    ui.query = e.target.value;
    render();
  }
});

render();
