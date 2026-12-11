const { people, questions, samples, CATS, byId, esc, name } = SC;
const PAGE_SIZE = 9;

const stage = document.getElementById('stage');
let state = SC.load();
let lastDraw = state.drawSeq;
let ringTimer = null;
let ringIndex = 0;
let lastKey = '';

function fit() {
  const k = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(-50%, -50%) scale(${k})`;
}
addEventListener('resize', fit);
fit();

const curMatch = (s) => s.matches[s.matches.length - 1];
const receiverOf = (s, g) => s.chain[(s.chain.indexOf(g) + 1) % s.chain.length];
const cardOfGiver = (s, g) => s.cards.find((c) => c.giver === g);

function svcLine(s, giver) {
  const card = cardOfGiver(s, giver);
  const chosen = card ? card.si : null;
  return byId[giver].services.map((x, i) => ({ text: x.text, chosen: chosen === i, dim: chosen != null && chosen !== i }));
}

const V = {
  title: () => `<div class="screen center"><div class="label">2026 → 2027</div><div class="big">跨年服务接龙</div></div>`,

  // 占位版：匿名列出全部服务（不显示提供者，指定卡环节要匿名选），具体设计待定
  services(s) {
    let seed = (s.screen.seed || 1) >>> 0;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const all = people.flatMap((p) => p.services.map((x) => x.text));
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    return `<div class="screen"><div class="bar"><span class="h2">${people.length} 人 · ${all.length} 项服务</span></div>
      <div class="svcs">${all.map((t, i) => `<span style="animation-delay:${(i * 0.04).toFixed(2)}s">${esc(t)}</span>`).join('')}</div></div>`;
  },

  q(s) {
    let q, step, bar;
    if (s.screen.demo) {
      q = samples[s.demo.i];
      step = s.demo.step;
      bar = `<div class="bar"><span class="label">示例 ${s.demo.i + 1}</span></div>`;
    } else {
      const m = curMatch(s);
      q = questions.find((x) => x.id === m.q.id);
      step = m.q.step;
      bar = `<div class="bar"><span class="label">第 ${s.matches.length} 场 · 第 ${m.asked} 题</span>
        <span class="score">${esc(name(m.p[0]))}<b>${m.score[0]} : ${m.score[1]}</b>${esc(name(m.p[1]))}</span></div>`;
    }
    const opts = step === 'text' ? '' : `<div class="opts">${q.options.map((o, i) => {
      const cls = step === 'answer' ? (i === q.answer ? 'right' : 'dim') : '';
      return `<div class="opt ${cls}"><b>${'ABCD'[i]}</b>${esc(o)}</div>`;
    }).join('')}</div>`;
    return `<div class="screen">${bar}<div class="qtext">${esc(q.text)}</div>${opts}
      ${step === 'answer' ? `<div class="ref">${esc(q.ref)}</div>` : ''}</div>`;
  },

  players(s) {
    const m = curMatch(s);
    const card = (id, k) => `<div class="pcard ${id ? '' : 'empty'}" data-slot="${k}">${id ? esc(name(id)) : '？'}</div>`;
    return `<div class="screen center"><div class="label">第 ${s.matches.length} 场 PK</div>
      <div class="vs">${card(m.p[0], 0)}<div class="x">VS</div>${card(m.p[1], 1)}</div></div>`;
  },

  win(s) {
    const m = curMatch(s);
    return `<div class="screen center"><div class="label">第 ${s.matches.length} 场 · ${m.score[0]} : ${m.score[1]}</div>
      <div class="big">${esc(name(m.p[m.winner]))}</div><div class="h2" style="color:var(--gold);margin-top:30px">获得一张指定卡</div></div>`;
  },

  wall(s) {
    const t = s.turn;
    const w = s.cards[t.k].winner;
    return `<div class="screen"><div class="bar"><span class="label">第 ${t.k + 1} 张指定卡</span><span class="h2">${esc(name(w))} 选一类</span></div>
      <div class="cats">${CATS.map((c) => {
        const items = t.order.filter((k) => SC.svcOf(k).cat === c.id);
        return `<div class="cat ${items.length ? '' : 'zero'}"><div class="ic">${c.icon}</div><div class="nm">${c.name}</div>
          <div class="n">${items.length} 项</div><div class="eg">${items.slice(0, 2).map((k) => esc(SC.svcOf(k).text)).join('<br>')}</div></div>`;
      }).join('')}</div></div>`;
  },

  list(s) {
    const t = s.turn;
    const c = SC.catOf(t.cat);
    const items = t.order.filter((k) => SC.svcOf(k).cat === t.cat);
    const pages = Math.ceil(items.length / PAGE_SIZE);
    const slice = items.slice(t.page * PAGE_SIZE, (t.page + 1) * PAGE_SIZE);
    return `<div class="screen"><div class="bar"><span class="h2">${c.icon} ${c.name}</span>
      <span class="label">${esc(name(s.cards[t.k].winner))} 报编号${pages > 1 ? ` · ${t.page + 1}/${pages}` : ''}</span></div>
      <div class="items">${slice.map((k, i) => `<div class="it"><div class="no">${t.page * PAGE_SIZE + i + 1}</div><div class="tx">${esc(SC.svcOf(k).text)}</div></div>`).join('')}</div></div>`;
  },

  picked(s) {
    const c = s.cards[s.screen.k];
    const giver = c.revealed ? `<span class="flip" style="color:var(--gold)">${esc(name(c.giver))}</span>` : '<span class="muted">？</span>';
    return `<div class="screen center"><div class="label">第 ${s.screen.k + 1} 张指定卡</div>
      <div class="flow">
        <div class="who"><span class="role">送出</span>${giver}</div>
        <div class="down">▼</div><div class="pill">${esc(byId[c.giver].services[c.si].text)}</div><div class="down">▼</div>
        <div class="who"><span class="role">收到</span>${esc(name(c.winner))}</div>
      </div></div>`;
  },

  locks(s) {
    const ls = s.cards.filter((c) => c.giver);
    return `<div class="screen"><div class="label">接龙初始状态</div>
      <div class="locks">${ls.map((c) => `<div class="lock"><b>${esc(name(c.giver))} → ${esc(name(c.winner))}</b><span>${esc(byId[c.giver].services[c.si].text)}</span></div>`).join('') || '<div class="h2 muted">本次没有指定卡</div>'}</div></div>`;
  },

  progress(s) {
    const n = s.chain.length;
    const r = Object.keys(s.revealed).length;
    return `<div class="screen center"><div class="label">接龙已生成</div><div class="big">${r} / ${n}</div><div class="h2 muted">已揭晓</div></div>`;
  },

  link(s) {
    const g = s.screen.giver;
    const r = receiverOf(s, g);
    const line = svcLine(s, g);
    const chosen = line.find((x) => x.chosen);
    // 指定卡的环只显示被指定的那一项；其余环两项都是候选，由接收者活动后二选一
    const gift = chosen
      ? `<div class="pill">${esc(chosen.text)}</div>`
      : `<div class="pills"><div class="pill sm">${esc(line[0].text)}</div><span class="or">或</span><div class="pill sm">${esc(line[1].text)}</div></div><div class="pick">二选一</div>`;
    return `<div class="screen center"><div class="label">第 ${s.chain.indexOf(g) + 1} 环</div>
      <div class="flow">
        <div class="who"><span class="role">送出</span>${esc(name(g))}</div>
        <div class="down">▼</div>${gift}<div class="down">▼</div>
        <div class="who"><span class="role">收到</span>${esc(name(r))}</div>
      </div></div>`;
  },

  done(s) {
    const n = s.chain.length;
    const nodes = s.chain.map((id, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = 960 + Math.cos(a) * 820;
      const y = 560 + Math.sin(a) * 400;
      return `<div class="node" data-i="${i}" style="left:${x}px;top:${y}px">${esc(name(id))}</div>`;
    }).join('');
    const url = s.lookup && s.lookup.url;
    let corner = '';
    if (url && window.qrcode) {
      const qr = qrcode(0, 'L');
      qr.addData(url);
      qr.make();
      corner = `<div class="qr">${qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}扫码查询</div>`;
    }
    return `<div class="screen"><div class="done-title">分配完毕 · ${n} 人连成一个大环</div>
      <div class="ring">${nodes}</div>
      <div class="ringcenter"><div class="p" id="rp"></div><div class="s" id="rs"></div></div>${corner}</div>`;
  },
};

function startRing(s) {
  stopRing();
  const n = s.chain.length;
  const tick = () => {
    const g = s.chain[ringIndex % n];
    const r = s.chain[(ringIndex + 1) % n];
    stage.querySelectorAll('.node').forEach((el) => {
      const i = +el.dataset.i;
      el.className = 'node' + (i === ringIndex % n ? ' giver' : i === (ringIndex + 1) % n ? ' recv' : '');
    });
    const rp = document.getElementById('rp');
    const rs = document.getElementById('rs');
    if (rp) rp.textContent = `${name(g)} → ${name(r)}`;
    if (rs) {
      const line = svcLine(s, g);
      const chosen = line.find((x) => x.chosen);
      rs.textContent = chosen ? chosen.text : line.map((x) => x.text).join(' / ');
    }
    ringIndex = (ringIndex + 1) % n;
  };
  tick();
  ringTimer = setInterval(tick, 2600);
}
function stopRing() {
  if (ringTimer) clearInterval(ringTimer);
  ringTimer = null;
}

function animateDraw(s) {
  const pool = people.filter((p) => !p.host).map((p) => p.name);
  const slots = (s.drawSlots || []).map((k) => stage.querySelector(`[data-slot="${k}"]`)).filter(Boolean);
  const finals = slots.map((el) => el.textContent);
  let t = 0;
  const timer = setInterval(() => {
    t++;
    slots.forEach((el) => {
      el.textContent = pool[Math.floor(Math.random() * pool.length)];
      el.classList.add('spin');
    });
    if (t > 14) {
      clearInterval(timer);
      slots.forEach((el, i) => {
        el.textContent = finals[i];
        el.classList.remove('spin');
      });
    }
  }, 80);
}

function render(s) {
  state = s;
  const type = s.screen.type;
  const view = V[type] || V.title;
  // 完成页在别的状态变化（如补记选择）时不重建，避免动画跳回开头
  const key = JSON.stringify(s.screen) + (type === 'done' ? (s.lookup && s.lookup.url) : JSON.stringify(s));
  if (type === 'done' && key === lastKey) return;
  lastKey = key;
  stopRing();
  stage.innerHTML = view(s);
  if (type === 'done') startRing(s);
  if (type === 'players' && s.drawSeq !== lastDraw) animateDraw(s);
  lastDraw = s.drawSeq;
}

SC.subscribe(render);
render(state);
