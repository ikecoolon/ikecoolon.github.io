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
const ui = { confirm: null, query: '', builtAt: null, msg: '', tab: null };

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
  services: () => act((s) => void (s.screen = { type: 'services', seed: Math.floor(Math.random() * 1e9) })),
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
  return `<div class="block"><h3>开场画面</h3><div class="slots c2">${B('标题', 'title', { kind: t === 'title' ? 'on' : '' })}${B('服务一览', 'services', { kind: t === 'services' ? 'on' : '' })}</div></div>`;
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

function renderChain(s) {
  const n = s.chain.length;
  const revealed = Object.keys(s.revealed).length;
  const cur = s.screen.type === 'link' ? s.screen.giver : null;
  const q = ui.query.trim();
  let results = '';
  if (q) {
    const hit = s.chain.filter((g) => name(g).includes(q) || name(receiverOf(s, g)).includes(q) || byId[g].services.some((x) => x.text.includes(q)));
    results = hit.length ? hit.slice(0, 10).map((g) => linkLine(s, g, true)).join('') : '<div class="muted">没有匹配</div>';
  }
  const t = s.screen.type;
  return `<div class="block"><h3>揭晓 · 已揭晓 ${revealed} / ${n}（含指定卡）</h3>
      <div class="slots c3">${B('下一位', 'next', { on: revealed < n, kind: 'primary' })}${B('显示进度', 'progress', { kind: t === 'progress' ? 'on' : '' })}${B('分配完毕', 'done', { kind: t === 'done' ? 'on' : '' })}</div>
      <div class="current">${cur ? linkLine(s, cur, false) : '<span class="muted">大屏当前没有显示某一环</span>'}</div></div>
    <div class="block"><h3>查询页 · 生成后下载一次并上传</h3>
      <div class="slots c2">${B('下载查询页', 'download', { kind: ui.builtAt ? '' : 'primary' })}${B('预览查询页', 'previewLookup')}</div>
      <div class="line" style="flex-wrap:nowrap"><input type="url" id="lookupUrl" placeholder="上传后的查询页网址" value="${esc(s.lookup ? s.lookup.url : '')}">${B('保存', 'saveUrl')}</div>
      <div class="muted" style="margin-top:4px">${s.lookup ? '分配完毕页会显示这个网址的二维码' : '填好网址后，分配完毕页才会显示二维码'}</div></div>
    <div class="block"><h3>搜索 · 名字或服务，投到大屏</h3>
      <input type="search" id="q" value="${esc(ui.query)}" placeholder="例如：火锅、何乐">${results}</div>`;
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
  const scroll = window.scrollY;
  document.getElementById('tabs').innerHTML = renderTabs();
  document.getElementById('tools').innerHTML = renderTools();
  document.getElementById('panel').innerHTML = renderPanel(state, ui.tab);
  window.scrollTo(0, scroll);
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
    render();
  }
});

render();
