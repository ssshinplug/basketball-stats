{
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
  const OLD = 'hoop.sessions', LIVE = 'hoop.live', UI = 'hoop.ui';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  let saveOk = true;
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { saveOk = false; return false; } };

  /* ---------- данные ----------
     Сессия: {id, type:'train'|'match', title, note, at, ms, min, ev:[...]}
     Событие: 'lay+', 'mid-', '3+', '2-', 'ft+' или 'reb', 'ast', 'stl', 'blk', 'to', 'pf' */
  let accts = load('hoop.accts', {}), me = load('hoop.me', null); if (!accts[me]) me = null;
  let sessions = me ? load('hoop.s.' + me, []) : [], dels = me ? load('hoop.d.' + me, []) : [], live = load(LIVE, null), demo = false;
  const ui = { mode: 'train', title: '', note: '', f: 'all', m: 'fg', l: 'match', sm: 'pts', st: 'n', per: 'avg', auth: 'new', ...load(UI, {}) };
  const ZONES = {
    train: [['lay', 'Лей-ап'], ['mid', 'Средний'], ['3', 'Трёхочковый'], ['ft', 'Штрафной']],
    match: [['2', '2 очка'], ['3', '3 очка'], ['ft', 'Штрафной']],
  };
  const PTS = { lay: 2, mid: 2, 2: 2, 3: 3, ft: 1 };
  const STATS = ['reb', 'ast', 'stl', 'blk', 'to', 'pf'];
  const MODE = { train: 'Тренировка', match: 'Матч' };

  const sumUp = evs => {
    const t = { z: {}, fgm: 0, fga: 0, m3: 0, a3: 0, ftm: 0, fta: 0, pts: 0, run: 0, best: 0 };
    STATS.forEach(k => t[k] = 0);
    for (const e of evs) {
      const s = e.slice(-1), k = e.slice(0, -1);
      if (s !== '+' && s !== '-') { t[e]++; continue; }
      const hit = s === '+', z = t.z[k] ??= [0, 0];
      z[1]++; if (hit) z[0]++;
      if (k === 'ft') { t.fta++; t.ftm += hit; } else { t.fga++; t.fgm += hit; }
      if (k === '3') { t.a3++; t.m3 += hit; }
      if (hit) { t.pts += PTS[k]; t.run++; t.best = Math.max(t.best, t.run); } else t.run = 0;
    }
    return t;
  };
  const pct = (m, a) => a ? m / a * 100 : null;
  const p0 = v => v == null ? '—' : Math.round(v) + '%';
  const f1 = v => v == null ? '—' : v.toFixed(1);
  const mmss = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c;
  const all = () => (sessions.length || !demo ? sessions : DEMO).slice().sort((a, b) => b.at - a.at);

  // Пример для просмотра: только в памяти, в записи не попадает
  const mk = (n, type, title, str, min, note = '') => ({ id: 'demo' + n, type, title, note, at: new Date().setHours(18, 30, 0, 0) - n * 864e5, ms: min * 6e4, min, ev: str.split(' ').flatMap(x => { const [e, c] = x.split('*'); return Array(+c || 1).fill(e); }) });
  const DEMO = [
    mk(1, 'match', 'Игра во дворе', '2+*2 2- 2+*3 3+*2 3-*2 ft+*3 ft- 2-*2 reb*5 ast*4 stl*2 to*2 pf', 28, 'Чаще отдавать после прохода'),
    mk(3, 'train', 'Броски после школы', 'lay+*12 lay-*3 mid+*11 mid-*9 3+*9 3-*11 ft+*13 ft-*5', 50),
    mk(5, 'match', '', '2+*4 2-*4 3+ 3-*3 ft+*2 reb*4 ast*6 blk to*3 pf*2', 31),
    mk(8, 'train', 'Трёхочковые', 'lay+*6 lay-*2 3+*14 3-*22 ft+*8 ft-*4', 45),
    mk(11, 'match', '', '2+*3 2-*5 3+ 3-*4 ft+*2 ft-*2 reb*3 ast*3 stl to*4 pf*3', 26),
    mk(14, 'train', '', 'lay+*9 lay-*5 mid+*7 mid-*10 3+*5 3-*11 ft+*9 ft-*7', 40),
  ];

  /* ---------- уведомление ---------- */
  let tt;
  const toast = (text, label, fn) => {
    const el = $('#toast'), b = el.children[1];
    el.hidden = true; void el.offsetWidth; el.hidden = false;
    el.children[0].textContent = text; b.hidden = !label; b.textContent = label || '';
    el.style.paddingRight = label ? '' : '20px';
    b.onclick = () => { el.hidden = true; fn(); };
    clearTimeout(tt); tt = setTimeout(() => el.hidden = true, label ? 7000 : 3000);
  };

  /* ---------- вкладки ---------- */
  const VIEWS = ['home', 'players', 'leaders', 'profile'];
  let view = 'home';
  const show = v => {
    if (!VIEWS.includes(v)) v = 'home';
    VIEWS.forEach(x => $('#' + x).hidden = x !== v);
    $$('.nav button').forEach(b => b.dataset.go === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    view = v;
    if (v === 'players') drawPlayer();
    if (v === 'leaders') drawLeaders();
    if (v === 'profile') drawProfile();
    moveNav(); scrollTo(0, 0);
  };
  const moveNav = () => {
    const b = $('.nav [aria-current]'), i = $('.nav i');
    if (b) { i.style.width = b.offsetWidth + 'px'; i.style.transform = `translateX(${b.offsetLeft}px)`; }
  };
  const go = v => { if (location.hash === '#' + v) show(v); else location.hash = v; };
  addEventListener('hashchange', () => show(location.hash.slice(1)));
  addEventListener('resize', moveNav);
  document.fonts?.ready.then(moveNav);
  document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

  /* ---------- главная: карточка ---------- */
  // сетка: четыре уровня узлов, между ними ромбы
  const net = (() => {
    const lv = [[104, 45, 11], [126, 36, 8], [148, 29, 6], [172, 25, 5]], n = 6, d = [];
    const pt = (l, i) => { const [y, w, h] = lv[l], u = (i + (l % 2) / 2) / n * 2 - 1; return `${(195 + u * w).toFixed(1)} ${(y + h * Math.sqrt(Math.max(0, 1 - u * u))).toFixed(1)}`; };
    for (let l = 0; l < 3; l++) for (let i = 0; i <= n; i++) {
      if (l % 2 && i === n) continue;
      for (const j of l % 2 ? [i, i + 1] : [i - 1, i]) if (j >= 0 && j <= (l % 2 ? n : n - 1)) d.push(`M${pt(l, i)}L${pt(l + 1, j)}`);
    }
    return `<path d="${d.join('')}"/>`;
  })();
  const HOOP = `<svg class="hoop" viewBox="0 0 300 300" fill="none" aria-hidden="true">
    <path d="M108 -10h174v88H108z" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.55)" stroke-width="3"/>
    <path d="M165 28h60v50h-60z" stroke="rgba(255,255,255,.55)" stroke-width="3"/>
    <path d="M184 78h22v16h-22z" fill="#777"/>
    <ellipse cx="195" cy="104" rx="45" ry="11" stroke="#8d8d8d" stroke-width="5"/>
    <g id="sball" opacity="0"><circle r="21" fill="#d9d9d5"/><path d="M-21 0h42M0-21v42M-15-15q12 15 0 30M15-15q-12 15 0 30" stroke="#222" stroke-width="2"/></g>
    <g id="net" stroke="rgba(255,255,255,.75)" stroke-width="2" stroke-linejoin="round">${net}</g>
    <path d="M150 104a45 11 0 0 0 90 0" stroke="#f2f2f0" stroke-width="5" stroke-linecap="round"/></svg>`;
  let raf;
  const throwBall = hit => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const g = $('#sball'), n = $('#net'); if (!g) return;
    cancelAnimationFrame(raf);
    const t0 = performance.now(), lerp = (a, b, k) => a + (b - a) * k;
    const quad = (a, b, c, k) => lerp(lerp(a, b, k), lerp(b, c, k), k);
    const step = now => {
      const t = (now - t0) / 1000; let x, y, o = 1;
      if (t < .42) { const k = t / .42; x = quad(-20, 90, hit ? 195 : 236, k); y = quad(290, -90, 92, k); }
      else { const k = Math.min(1, (t - .42) / .42); if (hit) { x = 195; y = 92 + k * 60 + k * k * 90; o = 1 - Math.max(0, k - .55) / .45; } else { x = 236 + k * 90; y = 92 - 70 * k + 190 * k * k; o = 1 - k * k; } }
      g.setAttribute('transform', `translate(${x} ${y}) rotate(${t * 420})`); g.setAttribute('opacity', o);
      const w = hit && t > .44 ? Math.sin((t - .44) * 22) * Math.exp(-(t - .44) * 6) * .28 : 0;
      n.setAttribute('transform', `translate(0 104) scale(1 ${1 + w}) translate(0 -104)`);
      if (t < 1.3) raf = requestAnimationFrame(step); else g.setAttribute('opacity', 0);
    };
    raf = requestAnimationFrame(step);
  };

  const elapsed = () => live.acc + (live.run ? Date.now() - live.run : 0);
  const keep = () => store(LIVE, live);
  let ending = false;

  const drawCard = () => {
    const c = $('#card'), h = $('#home');
    const on = !!(me && live); h.classList.toggle('live', on); c.classList.toggle('live', on);
    if (!me) drawAuth(c);
    else if (!live) {
      const d = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
      c.innerHTML = `<div class="banner">${HOOP}<div><h2>Новая сессия</h2><p>${d}</p></div></div>
      <div class="body"><div class="seg">${Object.entries(MODE).map(([k, n]) => `<button data-mode="${k}" aria-pressed="${ui.mode === k}">${n}</button>`).join('')}</div>
      <label class="field">Название, если нужно<input id="f-title" maxlength="60" autocomplete="off" value="${esc(ui.title)}" placeholder="${ui.mode === 'match' ? 'Например, финал школы' : 'Например, вечерние броски'}"></label>
      <label class="field">Заметка<input id="f-note" maxlength="300" autocomplete="off" value="${esc(ui.note)}" placeholder="Над чем работаешь сегодня"></label>
      <button class="btn dark wide" id="start">Начать запись статы</button>
      <p class="hint" id="modehint">${ui.mode === 'match' ? 'Очки, подборы, передачи, фолы и время' : 'Броски по зонам, проценты и серия'}</p></div>`;
    } else if (ending) {
      const t = sumUp(live.ev), m = live.type === 'match';
      c.innerHTML = `<div class="banner">${HOOP}<div><div class="big">${m ? t.pts : t.fgm + t.ftm + '/' + (t.fga + t.fta)}<small>${m ? plural(t.pts, 'очко', 'очка', 'очков') : 'попаданий'}</small></div></div></div>
      <div class="body"><label class="field">Название<input id="f-title" maxlength="60" autocomplete="off" value="${esc(live.title)}" placeholder="${MODE[live.type]}"></label>
      <label class="field">${m ? 'Минут на площадке' : 'Длительность, минут'}<input id="f-min" type="number" inputmode="numeric" min="0" max="600" value="${live.min ?? Math.max(1, Math.round(elapsed() / 6e4))}"></label>
      <label class="field">Заметка<input id="f-note" maxlength="300" autocomplete="off" value="${esc(live.note)}" placeholder="Что получилось, что нет"></label>
      <button class="btn dark wide" id="save">Сохранить</button>
      <div class="two" style="grid-template-columns:1fr 1fr"><button class="btn line" id="back">Вернуться</button><button class="btn line" id="drop">Удалить</button></div></div>`;
    } else {
      const m = live.type === 'match';
      c.innerHTML = `<div class="banner">${HOOP}<button class="clock" id="clock"></button><div><div class="big" id="big"></div><div class="mini" id="mini"></div></div></div>
      <div class="body"><div class="shots">${ZONES[live.type].map(([k, n]) => `<div class="shot"><div>${n}<small data-z="${k}"></small></div>
        <button class="tap hit" data-ev="${k}+" aria-label="${n}: попал">${m ? '+' + PTS[k] : 'Попал'}</button><button class="tap miss" data-ev="${k}-" aria-label="${n}: промазал">${m ? 'Мимо' : 'Промазал'}</button></div>`).join('')}</div>
      ${m ? `<div class="sts">${STATS.map(k => `<button class="tap st" data-ev="${k}">${k.toUpperCase()}<b data-s="${k}">0</b></button>`).join('')}</div>` : ''}
      <button class="btn line wide" id="undo">Отменить последнее</button>
      <button class="btn dark wide" id="end">Завершить и сохранить</button></div>`;
    }
    drawLive(true);
  };

  const theLive = () => live;
  const drawClock = () => {
    const b = $('#clock'); if (!b || !live) return;
    b.innerHTML = `<svg class="ic" viewBox="0 0 16 16"><path d="${live.run ? 'M3 2h4v12H3zM9 2h4v12H9z' : 'M4 1l10 7-10 7z'}"/></svg>${mmss(elapsed())}`;
    b.setAttribute('aria-label', live.run ? 'Поставить время на паузу' : 'Продолжить время');
  };
  setInterval(() => live?.run && drawClock(), 1000);

  const drawLive = first => {
    const title = $('#title'), trail = $('#trail');
    const live = me ? theLive() : null;
    trail.hidden = !live; $('#no').hidden = !!live;
    $('#eyebrow').textContent = live ? (live.type === 'match' ? 'LIVE MATCH' : 'LIVE PRACTICE') : 'TRACK YOUR GAME';
    if (!live) { if (title.dataset.live) { title.dataset.live = ''; title.innerHTML = '<span>COUNT</span><span>YOUR</span><span>STATS</span>'; } return; }
    const t = sumUp(live.ev), m = live.type === 'match';
    if (!title.dataset.live) { title.dataset.live = 1; title.innerHTML = '<span></span><span></span><span></span>'; }
    const lines = m ? [t.pts + ' PTS', t.reb + ' REB', t.ast + ' AST'] : ['FG ' + p0(pct(t.fgm, t.fga)), '3P ' + p0(pct(t.m3, t.a3)), 'FT ' + p0(pct(t.ftm, t.fta))];
    lines.forEach((s, i) => { const el = title.children[i]; if (el.textContent !== s) el.textContent = s; });
    const sh = live.ev.filter(e => /[+-]$/.test(e)).slice(-30);
    trail.innerHTML = sh.map(e => `<i class="${e.endsWith('+') ? 'y' : ''}"${first ? ' style="animation:none"' : ''}></i>`).join('');
    if (!first) [...trail.children].slice(0, -1).forEach(i => i.style.animation = 'none');
    if (ending) return;
    drawClock();
    $('#big').innerHTML = m ? `${t.pts}<small>${plural(t.pts, 'очко', 'очка', 'очков')}</small>` : `${p0(pct(t.fgm, t.fga))}<small>с игры</small>`;
    $('#mini').innerHTML = [m ? ['FG', p0(pct(t.fgm, t.fga))] : null, ['3P', p0(pct(t.m3, t.a3))], ['FT', p0(pct(t.ftm, t.fta))], ['Серия', t.run]].filter(Boolean).map(([a, b]) => `<span>${a} <b>${b}</b></span>`).join('');
    $$('[data-z]').forEach(el => { const z = t.z[el.dataset.z] || [0, 0]; el.textContent = z[1] ? `${z[0]} из ${z[1]}, ${p0(pct(...z))}` : '0 из 0'; });
    $$('[data-s]').forEach(el => el.textContent = t[el.dataset.s]);
    $('#undo').disabled = !live.ev.length;
  };

  $('#card').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.auth) { ui.auth = b.dataset.auth; store(UI, ui); drawCard(); }
    else if (b.dataset.mode) { ui.mode = b.dataset.mode; store(UI, ui); drawCard(); $(`[data-mode=${ui.mode}]`).focus(); }
    else if (b.dataset.ev) {
      const ev = b.dataset.ev; live.ev.push(ev); keep(); drawLive();
      if (/[+-]$/.test(ev)) { const hit = ev.endsWith('+'); throwBall(hit); if (hit) window.spinBall?.(1.6); }
    } else ({
      start() { live = { type: ui.mode, title: ui.title.trim(), note: ui.note.trim(), at: Date.now(), acc: 0, run: Date.now(), ev: [] }; ending = false; ui.title = ui.note = ''; store(UI, ui); keep(); drawCard(); scrollTo(0, 0); },
      clock() { if (live.run) { live.acc = elapsed(); live.run = 0; } else live.run = Date.now(); keep(); drawClock(); },
      undo() { live.ev.pop(); keep(); drawLive(true); },
      end() { live.wasRun = !!live.run; live.acc = elapsed(); live.run = 0; delete live.min; ending = true; keep(); drawCard(); },
      back() { ending = false; if (live.wasRun) live.run = Date.now(); delete live.min; keep(); drawCard(); },
      drop() { const old = live; live = null; ending = false; keep(); drawCard(); toast('Сессия удалена', 'Вернуть', () => { live = old; ending = true; keep(); go('home'); drawCard(); }); },
      save() {
        if (!live.ev.length) { toast('Сначала запиши хотя бы одно действие'); return; }
        const min = Math.max(0, Math.min(600, Number($('#f-min').value) || 0));
        sessions.push({ id: 's' + Date.now(), type: live.type, title: live.title.trim(), note: live.note.trim(), at: live.at, ms: live.acc, min, ev: live.ev, d: 1 });
        const ok = keepAll(); live = null; ending = false; keep(); drawCard(); ui.f = 'all'; go('profile');
        toast(ok ? 'Сохранено' : 'Браузер не дал сохранить: сделай резервную копию внизу профиля');
      },
    })[b.id]?.();
  });
  $('#card').addEventListener('input', e => {
    if (!me) return;
    const v = e.target.value, to = live || ui;
    if (e.target.id === 'f-title') to.title = v;
    if (e.target.id === 'f-note') to.note = v;
    if (e.target.id === 'f-min') to.min = v;
    live ? keep() : store(UI, ui);
  });

  /* ---------- игроки: таблица ---------- */
  const COLS = ['MPG', 'FG%', '3P%', 'FT%', 'PPG', 'RPG', 'APG', 'BPG'];
  // Стартовые цифры с референса, пока нет ни одной своей записи
  const START = [['37', '45.1', '39.5', '95.7', '25.5', '6.1', '5.4', '0.7'], ['34.4', '47.7', '43.6', '90.3', '23.1', '4.4', '6.8', '0.2']];
  const average = (list, shots) => {
    const g = list.filter(s => s.type === 'match'), n = g.length;
    const t = sumUp(g.flatMap(s => s.ev)), s = sumUp(shots.flatMap(x => x.ev)), per = v => n ? v / n : null;
    return [per(g.reduce((a, x) => a + (x.min || 0), 0)), pct(s.fgm, s.fga), pct(s.m3, s.a3), pct(s.ftm, s.fta), per(t.pts), per(t.reb), per(t.ast), per(t.blk)].map(f1);
  };
  const makeRow = (a, list) => {
    const ms = list.filter(s => s.type === 'match'), ts = list.filter(s => s.type === 'train');
    const now = new Date(), from = +new Date(now.getFullYear() - (now.getMonth() < 8 ? 1 : 0), 8, 1), sea = ms.filter(s => s.at >= from);
    const pack = l => { const t = sumUp(l.flatMap(s => s.ev)); return { n: l.length, min: l.reduce((x, s) => x + (s.min || 0), 0), pts: t.pts, reb: t.reb, ast: t.ast, stl: t.stl, blk: t.blk, fgm: t.fgm, fga: t.fga, m3: t.m3, a3: t.a3, ftm: t.ftm, fta: t.fta, made: t.fgm + t.ftm, best: Math.max(0, ...l.map(s => sumUp(s.ev).best)) }; };
    return { login: a.login, first: a.first, last: a.last, m: pack(ms), t: pack(ts), season: average(sea, sea), career: average(list, list) };
  };
  const isSultan = r => /^(sultan|султан)$/i.test(r.first) && /^(rizabekov|ризабеков)$/i.test(r.last);
  const kOf = s => Math.min(1, 9 / Math.max(1, s.length)).toFixed(3);

  // Все игроки: общая база плюс аккаунты этого браузера, свои цифры всегда свежие
  let remote = [];
  const players = () => {
    const out = new Map(remote.map(r => [r.key, r]));
    for (const a of Object.values(accts)) {
      if (window.Supa && a.login !== me) continue;
      const key = (uid || 'me') + '/' + a.login;
      if (a.login === me) out.set(key, { ...makeRow(a, sessions), key });
      else if (!out.has(key)) out.set(key, { ...makeRow(a, load('hoop.s.' + a.login, [])), key });
    }
    return [...out.values()];
  };
  let picked = null;
  const drawPlayer = () => {
    const P = players(), star = P.find(isSultan), r = P.find(x => x.key === picked) || star, sul = !r || isSultan(r);
    const own = r && r.m.n + r.t.n, rows = own ? [r.season, r.career] : sul ? START : [Array(8).fill('—'), Array(8).fill('—')];
    const first = r?.first || 'Sultan', last = r?.last || 'Rizabekov';
    $('#pc').innerHTML = `<div class="bg"><b aria-hidden="true"${sul ? '' : ' class="ltr"'}>${sul ? 8 : esc([...last][0])}</b></div>
      ${sul ? '<div class="pic"><img src="sultan.webp" alt="Игрок в майке с номером 8, майка натянута на голову"></div>' : ''}
      <div class="who"><h1 class="up" style="--i:4;--k:${kOf(last)}">${esc(first)} <b>${esc(last)}</b></h1>
        <p class="badges up" style="--i:5">${sul ? '<span>#8</span><span>G</span>' : `<span>@${esc(r.login)}</span>`}</p>
        <dl class="dims up" style="--i:6">${(sul ? [['Height', "6'0"], ['Weight', '61kg']] : [['Матчей', r.m.n], ['Тренировок', r.t.n]]).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>
      <div class="table" id="table"><div class="row hd"><span></span>${COLS.map(c => `<span>${c}</span>`).join('')}</div>${
      ['Season', 'Career Stats'].map((n, i) => `<div class="row v" style="--r0:${i}">${[n, ...rows[i]].map((v, c) => `<span style="--c:${c}">${esc(v)}</span>`).join('')}</div>`).join('')}
      <p>${own ? 'Season: матчи с 1 сентября. В Career проценты считаются вместе с тренировками.' : sul ? 'Пока стартовые цифры. После первой записи здесь будут настоящие.' : 'Пока нет ни одной записи.'}</p></div>`;
    $('#pick').hidden = P.length < 2;
    $('#pick').innerHTML = P.map(x => `<button data-p="${esc(x.key)}" aria-pressed="${x === r}">${esc(x.first)} ${esc(x.last)}</button>`).join('');
  };
  $('#pick').onclick = e => { if (e.target.dataset.p) { picked = e.target.dataset.p; drawPlayer(); } };

  /* ---------- лидеры ---------- */
  const PCT = { fg: ['fgm', 'fga'], p3: ['m3', 'a3'], ft: ['ftm', 'fta'] };
  const SORTS = {
    match: [['pts', 'Очки'], ['ast', 'Передачи'], ['reb', 'Подборы'], ['stl', 'Перехваты'], ['blk', 'Блоки'], ['fg', 'FG%'], ['p3', '3P%'], ['ft', 'FT%'], ['min', 'Минуты']],
    train: [['n', 'Тренировок'], ['made', 'Попаданий'], ['fg', 'FG%'], ['p3', '3P%'], ['ft', 'FT%'], ['best', 'Лучшая серия'], ['min', 'Минуты']],
  };
  const MIN = 10;
  const drawLeaders = () => {
    const m = ui.l === 'match', k = m ? ui.sm : ui.st, P = PCT[k], canAvg = !P && !['n', 'best'].includes(k), avg = canAvg && ui.per === 'avg';
    $$('#lmode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === ui.l));
    $$('#per button').forEach(b => b.setAttribute('aria-pressed', b.dataset.per === ui.per));
    $('#per').hidden = !canAvg;
    $('#sorts').innerHTML = SORTS[ui.l].map(([a, n]) => `<button data-s="${a}" aria-pressed="${a === k}">${n}</button>`).join('');
    const L = players().map(r => {
      const d = m ? r.m : r.t, few = P && d[P[1]] < MIN;
      return { r, d, few, v: !d.n || few ? null : P ? pct(d[P[0]], d[P[1]]) : avg ? d[k] / d.n : d[k] };
    }).sort((a, b) => (b.v ?? -1) - (a.v ?? -1) || b.d.n - a.d.n);
    const max = Math.max(1e-9, ...L.map(x => x.v ?? 0));
    const w = n => m ? plural(n, 'матч', 'матча', 'матчей') : plural(n, 'тренировка', 'тренировки', 'тренировок');
    const unit = P ? 'процент' : avg ? (m ? 'за матч' : 'за тренировку') : 'всего';
    $('#board').innerHTML = L.length ? L.map(({ r, d, few, v }, i) => `<button class="lr${i === 0 && v != null ? ' one' : ''}" data-p="${esc(r.key)}" style="--i:${i}">
      <span class="rk">${v == null ? '—' : 1 + L.filter(x => (x.v ?? -1) > v).length}</span><span class="nm">${esc(r.first)} ${esc(r.last)}<small>@${esc(r.login)}, ${d.n} ${w(d.n)}</small></span>
      <u><i style="width:${v == null ? 0 : v / max * 100}%"></i></u><span class="vl">${v == null ? '—' : P || avg ? v.toFixed(1) : v}<small>${v != null ? unit : few && d.n ? `меньше ${MIN} бросков` : 'нет записей'}</small></span></button>`).join('')
      : '<div class="box empty"><b>Пока никого нет</b><p>Зарегистрируйся и запиши первую игру, тогда ты и откроешь таблицу.</p><button class="btn dark" data-go="home">Создать аккаунт</button></div>';
    $('#cloud').textContent = { wait: 'Загружаю игроков…', on: 'Таблица обновляется сама, когда кто-то сохраняет запись.', read: 'У тебя доступ только на просмотр: твои записи остаются в этом браузере, другие их не увидят.', off: 'Общая таблица сейчас недоступна, видны только аккаунты из этого браузера.' }[cloud];
  };
  $('#lmode').onclick = e => { if (e.target.dataset.l) { ui.l = e.target.dataset.l; store(UI, ui); drawLeaders(); } };
  $('#per').onclick = e => { if (e.target.dataset.per) { ui.per = e.target.dataset.per; store(UI, ui); drawLeaders(); } };
  $('#sorts').onclick = e => { const s = e.target.dataset.s; if (s) { const x = $('#sorts').scrollLeft; ui[ui.l === 'match' ? 'sm' : 'st'] = s; store(UI, ui); drawLeaders(); $('#sorts').scrollLeft = x; } };
  $('#board').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { picked = b.dataset.p; go('players'); } };

  /* ---------- аккаунты ----------
     Пароль нигде не хранится, только его PBKDF2-хеш: в этом браузере и в личном разделе базы,
     который видит лишь сам пользователь. */
  const drawAuth = c => {
    const n = ui.auth === 'new';
    c.innerHTML = `<div class="banner" style="flex-basis:120px;min-height:130px">${HOOP}<div><h2>${n ? 'Регистрация' : 'С возвращением'}</h2><p>${n ? 'Чтобы считать свою стату' : 'Войди в свой аккаунт'}</p></div></div>
      <form class="body" id="auth" novalidate><div class="seg"><button type="button" data-auth="new" aria-pressed="${n}">Регистрация</button><button type="button" data-auth="in" aria-pressed="${!n}">Вход</button></div>
      ${n ? `<div class="pair"><label class="field">Имя<input id="a-first" maxlength="24" autocomplete="given-name"></label><label class="field">Фамилия<input id="a-last" maxlength="24" autocomplete="family-name"></label></div>` : ''}
      <label class="field">Логин<input id="a-login" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
      <label class="field">Пароль<input id="a-pass" type="password" maxlength="100" autocomplete="${n ? 'new-password' : 'current-password'}"></label>
      <p class="err" id="a-err" role="alert"></p>
      <button class="btn dark wide" id="a-go">${n ? 'Создать аккаунт' : 'Войти'}</button>
      ${n ? '<p class="hint">Придумай отдельный пароль, не от почты или соцсетей, и запомни его: восстановить нельзя. Имя и стату увидят в таблице лидеров.</p>' : ''}</form>`;
  };
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const hash = async (pass, salt) => {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 200000 }, k, 256));
  };
  const enter = a => {
    accts[a.login] = a; store('hoop.accts', accts); me = a.login; store('hoop.me', me);
    sessions = load('hoop.s.' + me, []); dels = load('hoop.d.' + me, []); demo = false; picked = null;
    // записи, сделанные до появления аккаунтов, забирает первый зарегистрированный
    const old = load(OLD, []);
    if (old.length) { sessions.push(...old.filter(o => !sessions.some(s => s.id === o.id)).map(s => ({ ...s, d: 1 }))); if (store('hoop.s.' + me, sessions)) store(OLD, []); }
    drawCard(); startSync(); scrollTo(0, 0);
  };
  $('#card').addEventListener('submit', async e => {
    e.preventDefault();
    const n = ui.auth === 'new', val = i => ($('#a-' + i)?.value || '').trim(), say = t => { const el = $('#a-err'); if (el) el.textContent = t; };
    const login = val('login').toLowerCase(), first = val('first'), last = val('last'), pass = $('#a-pass').value, b = $('#a-go');
    if (b.disabled) return;
    if (n && (!first || !last)) return say('Напиши имя и фамилию');
    if (!/^[a-z0-9_-]{3,20}$/.test(login)) return say('Логин: от 3 до 20 латинских букв, цифр, _ или -');
    if (pass.length < 6) return say('Пароль: хотя бы 6 символов');
    say(''); b.disabled = true; b.textContent = 'Секунду…';
    try {
      if (window.Supa) {
        const p = n ? await Supa.signUp(login, first, last, pass) : await Supa.signIn(login, pass);
        uid = p.id; enter({ login: p.login, first: p.first, last: p.last });
        return toast(n ? `Готово, ${p.first}!` : `Привет, ${p.first}!`);
      }
      let a = accts[login];
      if (!a && db && uid) { const s = await db.doc(`data/users/${uid}/${login}`).get(); if (s.exists) a = s.data(); }
      if (n) {
        if (a || remote.some(r => r.login === login)) return say('Такой логин уже занят');
        const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        a = { login, first, last, salt, hash: await hash(pass, salt), at: Date.now() };
      } else {
        if (!a) return say(cloud === 'wait' ? 'Ещё загружаюсь, попробуй через пару секунд' : 'Не нашёл такой аккаунт на этом устройстве');
        if (await hash(pass, a.salt) !== a.hash) return say('Неверный пароль');
      }
      enter({ login: a.login, first: a.first, last: a.last, salt: a.salt, hash: a.hash, at: a.at });
      toast(n ? `Готово, ${a.first}!` : `Привет, ${a.first}!`);
    } catch (e) { say(e?.say || 'Не получилось, попробуй ещё раз'); }
    finally { if (b.isConnected) { b.disabled = false; b.textContent = n ? 'Создать аккаунт' : 'Войти'; } }
  });
  $('#logout').onclick = () => { stopSync(); if (window.Supa) { uid = null; Supa.signOut(); } me = null; store('hoop.me', null); sessions = []; dels = []; picked = null; ui.auth = 'in'; store(UI, ui); drawCard(); go('home'); };

  /* ---------- общая база ----------
     data/users/<id>/<логин>      аккаунт, личное
     data/users/<id>/<логин>/s/*  записи, личное
     players/<id>                 итоги для таблицы лидеров, видят все */
  let db = null, uid = null, cloud = 'wait', unsub = null, synced = false, busy = false, again = false;
  const keepAll = () => { const a = store('hoop.s.' + me, sessions), b = store('hoop.d.' + me, dels); push(); return a && b; };
  const redraw = () => ({ players: drawPlayer, leaders: drawLeaders, profile: drawProfile })[view]?.();
  const stopSync = () => { unsub?.(); unsub = null; synced = false; };
  const home = () => db.doc(`data/users/${uid}/${me}`);
  const startSync = async () => {
    stopSync();
    if (cloud !== 'on' || !me) return;
    const who = me;
    try {
      const s = await home().get();
      if (me !== who) return;
      if (!s.exists) await home().set(accts[who]);
      if (me !== who) return;
      unsub = home().collection('s').onSnapshot(q => {
        if (q.metadata.fromCache || me !== who) return;
        const got = q.docs.map(d => ({ ...d.data() })).filter(s => !dels.includes(s.id)), ids = new Set(got.map(s => s.id));
        const next = [...got, ...sessions.filter(s => s.d && !ids.has(s.id))].sort((a, b) => a.at - b.at);
        const sig = l => l.map(s => s.id).sort().join(), changed = sig(next) !== sig(sessions);
        sessions = next; store('hoop.s.' + who, sessions); synced = true;
        if (changed) redraw();
        push();
      }, () => { synced = false; });
    } catch (e) { denied(e); }
  };
  const denied = e => { if (['invalid_argument', 'not_granted', 'revoked'].includes(e?.code)) { cloud = 'read'; redraw(); } };
  const push = async () => {
    if (!synced || cloud !== 'on' || !me) return;
    if (busy) { again = true; return; }
    busy = true; const who = me;
    try {
      for (const s of sessions.filter(s => s.d)) { const { d, ...body } = s; await home().collection('s').doc(s.id).set(body); if (me !== who) return; delete s.d; }
      for (const id of [...dels]) { await home().collection('s').doc(id).delete(); if (me !== who) return; dels = dels.filter(x => x !== id); }
      store('hoop.s.' + who, sessions); store('hoop.d.' + who, dels);
      const row = makeRow(accts[who], sessions), ref = db.doc('players/' + uid), cur = await ref.get(), was = cur.exists && cur.data().accts?.[who];
      if (me !== who) return;
      const flat = r => JSON.stringify([r.first, r.last, ...['m', 't'].map(k => Object.keys(row.m).map(f => r[k]?.[f])), r.season, r.career]);
      if (!was || flat(was) !== flat(row)) cur.exists ? await ref.update({ accts: { [who]: row } }) : await ref.set({ accts: { [who]: row } });
    } catch (e) { denied(e); if (e?.code === 'unavailable') setTimeout(push, 8000); }
    finally { busy = false; if (again) { again = false; push(); } }
  };
  // чужие данные приводим к ожидаемому виду
  const clean = (key, r) => {
    const num = o => Object.fromEntries(['n', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'fgm', 'fga', 'm3', 'a3', 'ftm', 'fta', 'made', 'best'].map(f => [f, Math.max(0, Number(o?.[f]) || 0)]));
    const arr = a => Array.from({ length: 8 }, (_, i) => String(a?.[i] ?? '—').slice(0, 6));
    return { key, login: String(r?.login || '').slice(0, 20), first: String(r?.first || '').slice(0, 24), last: String(r?.last || '').slice(0, 24), m: num(r?.m), t: num(r?.t), season: arr(r?.season), career: arr(r?.career) };
  };
  const connect = async () => {
    try {
      const cur = await window.Supa?.current();
      if (window.Supa) {
        db = Supa.db;
        if (cur) { uid = cur.id; if (me !== cur.login) enter({ login: cur.login, first: cur.first, last: cur.last }); }
        else if (me) { me = null; store('hoop.me', null); sessions = []; dels = []; drawCard(); }
      } else db = await window.claude?.use?.('db') ?? null;
      const user = db && !window.Supa && await window.claude.use('user');
      uid = window.Supa ? uid : await user?.id?.() ?? null;
      const can = user ? await user.can?.('data.write') : null;
      cloud = !db ? 'off' : window.Supa ? 'on' : uid && can !== false ? 'on' : 'read';
      db?.collection('players').onSnapshot(q => {
        remote = q.docs.flatMap(d => Object.entries(d.data()?.accts || {}).map(([l, r]) => clean(d.id + '/' + l, r))).filter(r => r.login);
        if (view === 'leaders') drawLeaders();
        if (view === 'players' && !$('#pc').matches(':hover')) drawPlayer();
      }, () => {});
    } catch { cloud = 'off'; }
    redraw(); startSync();
  };

  /* ---------- тема ---------- */
  const paint = () => $('#theme').setAttribute('aria-label', document.documentElement.dataset.mode === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  $('#theme').onclick = () => { const h = document.documentElement; h.dataset.mode = h.dataset.mode === 'dark' ? 'light' : 'dark'; store('hoop.theme', h.dataset.mode); paint(); };
  paint();

  /* ---------- профиль ---------- */
  const drawProfile = () => {
    const a = accts[me], sul = a && isSultan(a);
    $('#profile').classList.toggle('out', !a); $('#pl-b').hidden = !!a;
    $('#pl-n').style.setProperty('--k', kOf(a?.last || 'Профиль'));
    $('#pl-n').innerHTML = a ? `${esc(a.first)} <b>${esc(a.last)}</b>` : 'Твой <b>Профиль</b>';
    $('#pl-l').textContent = !a || sul ? '8' : [...a.last][0].toUpperCase();
    $('#pl-s').textContent = !a ? 'Зарегистрируйся, чтобы видеть свои записи и прогресс' : sul ? "#8  ·  G  ·  6'0  ·  61kg" : '@' + a.login;
    $('#where').textContent = cloud === 'on' ? 'Записи сохраняются в твоём аккаунте.' : 'Записи хранятся в этом браузере.';
    if (!a) return;
    const L = all(), ms = L.filter(s => s.type === 'match'), t = sumUp(L.flatMap(s => s.ev));
    const pts = ms.map(s => sumUp(s.ev).pts), hi = pts.length ? Math.max(...pts) : null;
    $('#sum').innerHTML = [['Тренировок', L.length - ms.length], ['Матчей', ms.length], ['FG%', f1(pct(t.fgm, t.fga))], ['PPG', f1(pts.length ? pts.reduce((a, b) => a + b, 0) / pts.length : null)]]
      .map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('') + `<div class="hi"><dt>Career High, очки за матч</dt><dd>${hi ?? '—'}</dd></div>`;
    drawChart(); drawList();
  };
  const drawChart = () => {
    $$('#metric button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === ui.m));
    const fg = ui.m === 'fg';
    const D = all().filter(s => fg ? sumUp(s.ev).fga : s.type === 'match').slice(0, matchMedia('(max-width:679px)').matches ? 7 : 9).reverse()
      .map(s => { const t = sumUp(s.ev); return { s, v: fg ? pct(t.fgm, t.fga) : t.pts }; });
    if (!D.length) { $('#chart').innerHTML = `<div class="empty"><b>График появится здесь</b><p>${fg ? 'Нужна хотя бы одна запись с бросками с игры.' : 'Нужен хотя бы один сохранённый матч.'}</p></div>`; return; }
    const max = Math.max(...D.map(d => d.v), 1);
    $('#chart').innerHTML = `<div class="bars">${D.map((d, i) => `<div class="${d.s.type === 'train' ? 't' : ''}" style="--i:${i}">${Math.round(d.v)}<i style="height:${d.v / max * 78}%"></i><span>${new Date(d.s.at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}</span></div>`).join('')}</div>
      <p class="key"><span><i></i>Матч</span>${fg ? '<span><i class="t"></i>Тренировка</span>' : ''}<span>${fg ? 'Процент с игры, старые слева' : 'Очки за матч, старые слева'}</span></p>`;
  };
  const drawList = () => {
    $$('#filter button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === ui.f));
    const A = all(), L = A.filter(s => ui.f === 'all' || s.type === ui.f), el = $('#list');
    if (!L.length) {
      el.innerHTML = `<div class="empty"><b>${A.length ? 'Таких записей нет' : 'Записей пока нет'}</b><p>Запиши тренировку или матч, и они появятся здесь.</p><button class="btn dark" data-go="home">Начать запись</button>${A.length ? '' : '<button class="link" style="justify-self:center" id="demo">Посмотреть на примере</button>'}</div>`;
      return;
    }
    el.innerHTML = (demo && !sessions.length ? '<p class="hint" style="text-align:left;padding-bottom:10px">Это пример, он не сохраняется. <button class="link" id="demo">Убрать</button></p>' : '') + L.map(s => {
      const t = sumUp(s.ev), m = s.type === 'match', d = new Date(s.at);
      const zones = ZONES[s.type].filter(([k]) => t.z[k]).map(([k, n]) => `<div class="zone"><span>${n}</span><u><i style="width:${pct(...t.z[k])}%"></i></u><b>${t.z[k].join('/')}, ${p0(pct(...t.z[k]))}</b></div>`).join('');
      const chips = [...(m ? STATS.map(k => `${k.toUpperCase()} ${t[k]}`) : []), `Лучшая серия ${t.best}`, `${s.min} мин`];
      return `<details class="rec" data-id="${esc(s.id)}"><summary><span class="d">${d.getDate()}<small>${d.toLocaleDateString('ru-RU', { month: 'short' })}</small></span>
        <span class="n">${esc(s.title || MODE[s.type])}<small>${s.title ? MODE[s.type] + ', ' : ''}${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</small></span>
        <span class="v">${m ? `${t.pts} PTS` : `${t.fgm + t.ftm}/${t.fga + t.fta}`}<small>FG ${p0(pct(t.fgm, t.fga))}</small></span>
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7l5 5 5-5"/></svg></summary>
        <div class="in">${zones}<div class="chips">${chips.map(c => `<span>${c}</span>`).join('')}</div>${s.note ? `<q>${esc(s.note)}</q>` : ''}${s.id.startsWith('demo') ? '' : '<button class="link" data-del>Удалить запись</button>'}</div></details>`;
    }).join('');
  };
  $('#metric').onclick = e => { const m = e.target.dataset.m; if (m) { ui.m = m; store(UI, ui); drawChart(); } };
  $('#filter').onclick = e => { const f = e.target.dataset.f; if (f) { ui.f = f; store(UI, ui); drawList(); } };
  $('#list').addEventListener('click', e => {
    if (e.target.id === 'demo') { demo = !demo; drawProfile(); }
    if ('del' in e.target.dataset) {
      const i = sessions.findIndex(s => s.id === e.target.closest('.rec').dataset.id), old = sessions[i]; if (i < 0) return;
      sessions.splice(i, 1); dels.push(old.id); keepAll(); drawProfile();
      toast('Запись удалена', 'Вернуть', () => { dels = dels.filter(x => x !== old.id); sessions.push({ ...old, id: 's' + Date.now(), d: 1 }); keepAll(); drawProfile(); });
    }
  });

  /* ---------- резервная копия ---------- */
  $('#copy').onclick = async () => {
    if (!sessions.length) return toast('Копировать пока нечего');
    const text = JSON.stringify(sessions, (k, v) => k === 'd' ? undefined : v);
    try { await navigator.clipboard.writeText(text); toast('Скопировано, вставь текст в заметки'); }
    catch { const p = $('#paste'); p.hidden = false; p.value = text; p.select(); toast('Скопируй выделенный текст'); }
  };
  $('#restore').onclick = () => {
    const p = $('#paste');
    if (p.hidden || !p.value.trim()) { p.hidden = false; p.focus(); toast('Вставь текст копии и нажми ещё раз'); return; }
    try {
      const okEv = /^((lay|mid|2|3|ft)[+-]|reb|ast|stl|blk|to|pf)$/;
      const add = JSON.parse(p.value).filter(s => MODE[s.type] && Number.isFinite(s.at) && Array.isArray(s.ev) && s.ev.every(e => okEv.test(e)) && !sessions.some(x => x.id === s.id))
        .map(s => ({ id: String(s.id), type: s.type, title: String(s.title || ''), note: String(s.note || ''), at: s.at, ms: Number(s.ms) || 0, min: Number(s.min) || 0, ev: s.ev, d: 1 }));
      sessions.push(...add); keepAll(); p.value = ''; p.hidden = true; drawProfile(); toast(`Добавлено записей: ${add.length}`);
    } catch { toast('Не получилось прочитать копию'); }
  };

  drawCard();
  show(location.hash.slice(1));
  connect();
}
