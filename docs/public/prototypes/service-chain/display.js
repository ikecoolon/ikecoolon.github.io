const { people, questions, samples, CATS, byId, esc, name } = SC;
const PAGE_SIZE = 9;

const stage = document.getElementById('stage');
let state = SC.load();
let lastDraw = state.drawSeq;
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

};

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

// ---------- 地球仪：服务一览与分配完毕共用 ----------
const GL = { key: null, model: null, els: [], ctx: null, raf: 0, cur: null, s: null };
const GLOBE_R = 420;
const CX = 960;
const CY = 575;

const globeKey = (s) => [s.screen.type, s.screen.seed || '', (s.chain || []).join(','), s.lookup ? s.lookup.url : ''].join('|');

function buildGlobe(s) {
  const model = SC.globeModel(s);
  // 观众画面不放统计数字；顶部只放经文，分配完毕再加一行标题
  const v = DATA.verse;
  const head = `${s.screen.type === 'done' ? '<div class="gtitle">分配完毕</div>' : ''}<div class="verse">${esc(v.text)}<span>${esc(v.ref)}</span></div>`;
  let qr = '';
  if (s.screen.type === 'done' && s.lookup && s.lookup.url && window.qrcode) {
    const q = qrcode(0, 'L');
    q.addData(s.lookup.url);
    q.make();
    qr = `<div class="qr">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}扫码查询</div>`;
  }
  stage.innerHTML = `<div class="screen globe"><canvas width="1920" height="1080"></canvas>
    <div class="ghead">${head}</div>
    ${model.items.map((it) => `<div class="gl ${it.kind}${it.star ? ' star' : ''}">${esc(it.text)}</div>`).join('')}
    <div class="band" hidden></div>${qr}</div>`;
  GL.model = model;
  GL.els = [...stage.querySelectorAll('.gl')];
  GL.ctx = stage.querySelector('canvas').getContext('2d');
  GL.band = stage.querySelector('.band');
  GL.cur = null;
  if (!GL.raf) GL.raf = requestAnimationFrame(frame);
}

function stopGlobe() {
  cancelAnimationFrame(GL.raf);
  GL.raf = 0;
  GL.key = null;
}

function updateBand(s) {
  if (!GL.band) return;
  const f = s.globe && s.globe.focus;
  if (s.screen.type !== 'done' || !f || !s.chain.includes(f)) {
    GL.band.hidden = true;
    return;
  }
  const line = svcLine(s, f);
  const chosen = line.find((x) => x.chosen);
  const gift = chosen
    ? `<span class="pill">${esc(chosen.text)}</span>`
    : `<span class="pill sm">${esc(line[0].text)}</span><span class="or">或</span><span class="pill sm">${esc(line[1].text)}</span><span class="pick">二选一</span>`;
  GL.band.innerHTML = `<span class="role">送出</span><b>${esc(name(f))}</b><span class="arr">→</span><span class="role">收到</span><b>${esc(name(receiverOf(s, f)))}</b>${gift}`;
  GL.band.hidden = false;
}

function frame() {
  GL.raf = requestAnimationFrame(frame);
  const s = GL.s;
  const t = SC.globeTarget(s, GL.model, Date.now());
  if (!GL.cur) GL.cur = { ...t };
  const c = GL.cur;
  let ty = t.yaw;
  while (ty - c.yaw > Math.PI) ty -= Math.PI * 2;
  while (ty - c.yaw < -Math.PI) ty += Math.PI * 2;
  c.yaw += (ty - c.yaw) * 0.12;
  c.pitch += (t.pitch - c.pitch) * 0.12;
  c.zoom += (t.zoom - c.zoom) * 0.12;

  const R = GLOBE_R * c.zoom;
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const items = GL.model.items;
  const n = items.length;
  // 聚焦一环时，同时点亮送出者、服务、接收者三个标签
  const hot = new Set();
  if (t.focus >= 0) {
    hot.add(t.focus);
    if (items[t.focus].kind === 'link') {
      hot.add((t.focus - 1 + n) % n);
      hot.add((t.focus + 1) % n);
    }
  }
  const proj = items.map((p) => {
    const x1 = p.x * cy + p.z * sy;
    const z1 = -p.x * sy + p.z * cy;
    const y2 = p.y * cp - z1 * sp;
    const z2 = p.y * sp + z1 * cp;
    const persp = 3.2 / (3.2 - z2);
    return { x: CX + x1 * R * persp, y: CY - y2 * R * persp, z: z2, persp };
  });

  const ctx = GL.ctx;
  ctx.clearRect(0, 0, 1920, 1080);
  if (GL.model.thread) {
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const a = proj[i];
      const b = proj[(i + 1) % n];
      const d = ((a.z + b.z) / 2 + 1) / 2;
      const lit = hot.has(i) && hot.has((i + 1) % n);
      ctx.strokeStyle = lit ? 'rgba(242,196,109,.95)' : `rgba(242,196,109,${(t.focus >= 0 ? 0.06 : 0.08 + 0.4 * d * d).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // 先放前面的、被点亮的标签；会压住已放好标签的，和转到背面的，都收成小圆点
  const grow = 0.6 + 0.4 * c.zoom;
  const order = proj.map((_, i) => i).sort((a, b) => (hot.has(b) - hot.has(a)) || proj[b].z - proj[a].z);
  const boxes = [];
  for (const i of order) {
    const p = proj[i];
    const el = GL.els[i];
    const d = (p.z + 1) / 2;
    let scale = p.persp * (0.55 + 0.45 * d) * grow;
    let op = 0.25 + 0.75 * d * d;
    const isHot = hot.has(i);
    if (isHot) {
      op = 1;
      const base = +el.dataset.base || 30;
      scale = Math.max(scale, (i === t.focus ? 64 : 48) / base);
    } else if (t.focus >= 0) op *= 0.25;
    const hw = (+el.dataset.w || 0) * scale * 0.5 + 8;
    const hh = (+el.dataset.h || 0) * scale * 0.5 + 4;
    let show = isHot || p.z > -0.2;
    if (show && !isHot && boxes.some((b) => Math.abs(b.x - p.x) < b.hw + hw && Math.abs(b.y - p.y) < b.hh + hh)) show = false;
    if (show) boxes.push({ x: p.x, y: p.y, hw, hh });
    else {
      ctx.fillStyle = `rgba(246,239,226,${(0.08 + 0.3 * d * (t.focus >= 0 ? 0.3 : 1)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2 + 2 * d, 0, Math.PI * 2);
      ctx.fill();
    }
    el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    el.style.opacity = show ? op.toFixed(3) : '0';
    el.style.zIndex = isHot ? 1000 : Math.round(d * 100);
    el.classList.toggle('hot', isHot);
  }
}

function render(s) {
  state = s;
  const type = s.screen.type;
  if (type === 'services' || type === 'done') {
    GL.s = s;
    const key = globeKey(s);
    if (key !== GL.key) {
      GL.key = key;
      buildGlobe(s);
      GL.els.forEach((el) => {
        el.dataset.base = parseFloat(getComputedStyle(el).fontSize) || 30;
        el.dataset.w = el.offsetWidth || 0; // 未缩放时的尺寸，用于避让
        el.dataset.h = el.offsetHeight || 0;
      });
    }
    updateBand(s);
    lastKey = '';
    return;
  }
  stopGlobe();
  const key = JSON.stringify(s);
  if (key === lastKey) return;
  lastKey = key;
  stage.innerHTML = (V[type] || V.title)(s);
  if (type === 'players' && s.drawSeq !== lastDraw) animateDraw(s);
  lastDraw = s.drawSeq;
}

SC.subscribe(render);
render(state);
