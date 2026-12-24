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
  const ui = { mode: 'train', title: '', note: '', f: 'all', m: 'fg', l: 'match', sm: 'pts', st: 'n', per: 'avg', auth: 'new', in: 'btn', p: 'all', map: 'zone', ...load(UI, {}) };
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
  const all = () => (guest ? hist?.list || [] : sessions.length || !demo ? sessions : DEMO).slice().sort((a, b) => b.at - a.at);

  // Пример для просмотра: только в памяти, в записи не попадает
  const mk = (n, type, title, str, min, note = '') => ({ id: 'demo' + n, type, title, note, at: new Date().setHours(18, 30, 0, 0) - n * 864e5, ms: min * 6e4, min, ev: str.split(' ').flatMap(x => { const [e, c] = x.split('*'); return Array(+c || 1).fill(e); }) });
  const SPOT = { lay: [[68, 27], [84, 24], [75, 31]], 2: [[70, 28], [83, 25], [45, 50], [110, 44], [76, 68]], mid: [[42, 40], [110, 42], [76, 64], [56, 66]], 3: [[4, 14], [22, 78], [76, 92], [128, 78], [146, 16]] };
  const place = s => { s.xy = {}; s.ev.forEach((e, i) => { const p = SPOT[e.slice(0, -1)]; if (p) s.xy[i] = p[(i * 7 + (e.endsWith('+') ? 0 : 2)) % p.length]; }); return s; };
  const DEMO = [
    mk(1, 'match', 'Игра во дворе', '2+*2 2- 2+*3 3+*2 3-*2 ft+*3 ft- 2-*2 reb*5 ast*4 stl*2 to*2 pf', 28, 'Чаще отдавать после прохода'),
    mk(3, 'train', 'Броски после школы', 'lay+*12 lay-*3 mid+*11 mid-*9 3+*9 3-*11 ft+*13 ft-*5', 50),
    mk(5, 'match', '', '2+*4 2-*4 3+ 3-*3 ft+*2 reb*4 ast*6 blk to*3 pf*2', 31),
    mk(8, 'train', 'Трёхочковые', 'lay+*6 lay-*2 3+*14 3-*22 ft+*8 ft-*4', 45),
    mk(11, 'match', '', '2+*3 2-*5 3+ 3-*4 ft+*2 ft-*2 reb*3 ast*3 stl to*4 pf*3', 26),
    mk(14, 'train', '', 'lay+*9 lay-*5 mid+*7 mid-*10 3+*5 3-*11 ft+*9 ft-*7', 40),
  ].map(place);

  /* ---------- площадка ----------
     Место броска: [x, y] в дециметрах, кольцо сверху, (0,0) левый верхний угол. Размеры FIBA.
     Хранится в session.xy по номеру события: {"3": [40, 62]}. У старых записей его нет. */
  const BX = 75, BY = 15.75, CW = 150, CH = 112;
  const AREAS = { rim: 'Под кольцом', ml: 'Средний слева', mc: 'Средний по центру', mr: 'Средний справа', cl: 'Левый угол', wl: 'Трёхочковый слева', top: 'Трёхочковый по центру', wr: 'Трёхочковый справа', cr: 'Правый угол' };
  const areaOf = (x, y) => {
    const r = Math.hypot(x - BX, y - BY), g = Math.atan2(x - BX, y - BY) * 180 / Math.PI;
    if (r < 20) return 'rim';
    if (y < 29.9 ? Math.abs(x - BX) > 66 : r > 67.5) return y < 29.9 ? (x < BX ? 'cl' : 'cr') : g < -30 ? 'wl' : g > 30 ? 'wr' : 'top';
    return g < -36 ? 'ml' : g > 36 ? 'mr' : 'mc';
  };
  const kindOf = (type, x, y) => { const q = areaOf(x, y); return ['cl', 'wl', 'top', 'wr', 'cr'].includes(q) ? '3' : type === 'match' ? '2' : q === 'rim' ? 'lay' : 'mid'; };
  const spots = list => list.flatMap(s => Object.entries(s.xy || {}).flatMap(([i, p]) => {
    const e = s.ev[i], x = Number(p?.[0]), y = Number(p?.[1]);
    return /^(lay|mid|2|3)[+-]$/.test(e || '') && x >= 0 && x <= CW && y >= 0 && y <= CH ? [{ x, y, hit: e.endsWith('+') }] : [];
  }));
  const LINES = `<g class="ln"><path d="M9 0V29.900A67.500 67.500 0 0 0 141 29.900V0M50.500 0V58H99.500V0M57 58a18 18 0 0 0 36 0M62.500 12v3.750a12.500 12.500 0 0 0 25 0V12M66 12h18"/><circle cx="75" cy="15.750" r="2.300"/></g>`;
  const ray = g => { const r = g * Math.PI / 180; return `${(BX + 220 * Math.sin(r)).toFixed(1)} ${(BY + 220 * Math.cos(r)).toFixed(1)}`; };
  const dots = list => {
    const same = {};
    return list.map(({ x, y, hit }) => {
      // повторы с одной точки раскладываем спиралью, чтобы было видно каждый
      const n = same[x + ',' + y] = (same[x + ',' + y] ?? -1) + 1, r = Math.min(8, 1.9 * Math.sqrt(n)), g = n * 2.4;
      const X = (x + r * Math.cos(g)).toFixed(1), Y = (y + r * Math.sin(g)).toFixed(1);
      return hit ? `<circle class="hit" cx="${X}" cy="${Y}" r="2"/>` : `<path class="mis" d="M${X} ${Y}m-1.500-1.500l3 3m0-3l-3 3"/>`;
    }).join('');
  };
  const LAB = { rim: [75, 26], ml: [32, 36], mc: [75, 66], mr: [118, 36], cl: [4.5, 15], wl: [19, 84], top: [75, 97], wr: [131, 84], cr: [145.5, 15] };
  const tally = list => { const z = {}; for (const s of list) { const t = z[areaOf(s.x, s.y)] ??= [0, 0]; t[1]++; t[0] += s.hit; } return z; };
  /* Оценка зоны зависит от дистанции: 40% из-за дуги это хорошо, а из-под кольца плохо.
     Границы: средне, хорошо, почти идеал. */
  const GRADE = [['bad', 'Плохо'], ['mid', 'Средне'], ['good', 'Хорошо'], ['top', 'Почти идеал']], FEW = 3;
  const LIMIT = { rim: [45, 60, 80], two: [33, 45, 65], three: [27, 37, 55] };
  const grade = (k, [m, n]) => n < FEW ? 'few' : GRADE[LIMIT[k === 'rim' ? 'rim' : k[0] === 'm' ? 'two' : 'three'].filter(v => pct(m, n) >= v).length][0];
  const areasSvg = z => {
    const f = k => `class="ar g-${z[k] ? grade(k, z[k]) : 'none'}"`;
    return `<defs><clipPath id="arc"><path d="M9 0V29.900A67.500 67.500 0 0 0 141 29.900V0z"/></clipPath>
      <mask id="out"><path fill="#fff" d="M0 0H150V112H0z"/><path d="M9 0V29.900A67.500 67.500 0 0 0 141 29.900V0z"/></mask>
      <mask id="inn"><path fill="#fff" d="M0 0H150V112H0z"/><circle cx="75" cy="15.750" r="20"/></mask></defs>
      <g mask="url(#out)"><path ${f('cl')} d="M0 0H9V29.900H0z"/><path ${f('cr')} d="M141 0H150V29.900H141z"/>
      <path ${f('wl')} d="M75 15.750L${ray(-30)}H0V29.900H52z"/><path ${f('wr')} d="M75 15.750L${ray(30)}H150V29.900H98z"/><path ${f('top')} d="M75 15.750L${ray(-30)}L${ray(30)}z"/></g>
      <g clip-path="url(#arc)"><g mask="url(#inn)"><path ${f('ml')} d="M75 0V15.750L${ray(-36)}H0V0z"/><path ${f('mr')} d="M75 0V15.750L${ray(36)}H150V0z"/><path ${f('mc')} d="M75 15.750L${ray(-36)}L${ray(36)}z"/></g></g>
      <circle ${f('rim')} cx="75" cy="15.750" r="20"/>`;
  };
  const areaLabels = z => Object.entries(z).map(([k, [m, n]]) => { const [x, y] = LAB[k]; return k === 'cl' || k === 'cr' ? `<text x="${x}" y="${y}" class="sm" dy="1.600" transform="rotate(-90 ${x} ${y})">${p0(pct(m, n))} ${m}/${n}</text>` : `<text x="${x}" y="${y}">${p0(pct(m, n))}<tspan x="${x}" dy="5.500" class="sm">${m}/${n}</tspan></text>`; }).join('');
  const court = (inner, cls = '', label = 'Карта бросков') => `<svg class="court ${cls}" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${label}">${inner}</svg>`;

  /* ---------- уведомление ---------- */
  let tt;
  const toast = (text, label, fn) => {
    const el = $('#toast'), b = el.children[1];
    el.hidden = true; void el.offsetWidth; el.hidden = false;
    el.children[0].textContent = text; b.hidden = !label; b.textContent = label || '';
    el.classList.toggle('undo', !!label);
    b.onclick = () => { el.hidden = true; fn(); };
    clearTimeout(tt); tt = setTimeout(() => el.hidden = true, label ? 8000 : 3000);
  };
  // Подтверждение: true, если согласился
  const ask = (title, text, yes = 'Удалить') => new Promise(done => {
    const d = $('#ask'); $('#q-t').textContent = title; $('#q-p').textContent = text; $('#q-yes').textContent = yes;
    d.returnValue = ''; d.onclose = () => done(d.returnValue === 'yes'); d.showModal(); $('#q-no').focus();
  });
  $('#ask').addEventListener('click', e => { if (e.target.id === 'ask') e.target.close(''); });

  /* ---------- движение ---------- */
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // Цифры докручиваются от прошлого значения к новому: <b data-r="ключ">12.5</b>
  const seen = {};
  const roll = root => root.querySelectorAll('[data-r]').forEach(el => {
    const text = el.textContent, m = /^\d+(\.\d+)?/.exec(text), k = el.dataset.r; if (!m) { delete seen[k]; return; }
    const to = +m[0], from = seen[k] ?? 0, dec = m[1] ? m[1].length - 1 : 0, t0 = performance.now(); seen[k] = to;
    if (from === to || calm.matches || document.hidden) return;
    const step = now => {
      if (!el.isConnected) return;
      const p = Math.min(1, Math.max(0, now - t0) / 900), v = from + (to - from) * (1 - (1 - p) ** 4);
      el.textContent = p < 1 ? v.toFixed(dec) + text.slice(m[0].length) : text;
      if (p < 1) requestAnimationFrame(step);
    };
    step(t0);
  });
  const bump = el => { if (!calm.matches) el.animate([{ transform: 'scale(1.140)' }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' }); };

  /* ---------- вкладки ---------- */
  const VIEWS = ['home', 'players', 'leaders', 'profile'];
  let view = 'home', turn = 0, first = true;
  // чужой игрок: логин из адреса #profile/логин или #players/логин; gkey уточняет, на кого нажали в таблице
  let guest = null, gkey = null;
  const mineKey = () => me && (uid || 'me') + '/' + me;
  const swap = (v, dir, g) => {
    VIEWS.forEach(x => $('#' + x).hidden = x !== v);
    view = v;
    if (guest !== g) { hist = null; limit = 12; }
    guest = g; $('.window').classList.toggle('guest', !!g); $('#pbar').hidden = !g;
    $$('#pbar [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === v));
    if (v === 'players') drawPlayer();
    if (v === 'leaders') drawLeaders();
    if (v === 'profile') drawProfile();
    scrollTo(0, 0);
    if (dir) $('#' + v).animate([{ opacity: 0, transform: `translateX(${dir * 46}px)` }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)' });
  };
  const show = path => {
    let [v, g = null] = path.split('/');
    if (!VIEWS.includes(v)) v = 'home';
    if (!g || !['players', 'profile'].includes(v)) g = null;
    if (g && g === me && !(gkey?.endsWith('/' + g) && gkey !== mineKey())) g = null;
    $$('.nav button').forEach(b => b.dataset.go === (g ? 'leaders' : v) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    moveNav();
    const id = ++turn, dir = Math.sign(VIEWS.indexOf(v) - VIEWS.indexOf(view));
    if (first || !dir || calm.matches) { first = false; return swap(v, 0, g); }
    // старая вкладка коротко уходит в сторону, новая приезжает с другой
    $('#' + view).animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${dir * -30}px)` }], { duration: 150, easing: 'ease-in' });
    setTimeout(() => { if (id === turn) swap(v, dir, g); }, 135);
  };
  const moveNav = () => {
    const b = $('.nav [aria-current]'), i = $('.nav i');
    if (b) { i.style.width = b.offsetWidth + 'px'; i.style.transform = `translateX(${b.offsetLeft}px)`; }
  };
  const go = v => { if (location.hash === '#' + v) show(v); else location.hash = v; };
  addEventListener('hashchange', () => show(location.hash.slice(1)));
  addEventListener('resize', moveNav);
  document.fonts?.ready.then(moveNav);
  document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return;
    if (b.dataset.rec && !live) { ui.mode = b.dataset.rec; store(UI, ui); drawCard(); }
    go(b.dataset.go);
  });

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
      <div class="body"><div class="seg" role="group" aria-label="Как записывать броски"><button data-in="btn" aria-pressed="${ui.in !== 'map'}">Кнопки</button><button data-in="map" aria-pressed="${ui.in === 'map'}">Карта</button></div>
      ${ui.in === 'map' ? `<div class="cw"><svg class="court tapc" id="court" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="Площадка: нажми туда, откуда бросал">${LINES}<g id="cdots"></g><g id="cpin"></g></svg></div>
      <div class="shot"><div id="cname"></div><button class="tap hit" data-shot="+">Попал</button><button class="tap miss" data-shot="-">Мимо</button></div>` : ''}
      <div class="shots">${ZONES[live.type].filter(([k]) => ui.in !== 'map' || k === 'ft').map(([k, n]) => `<div class="shot"><div>${n}<small data-z="${k}"></small></div>
        <button class="tap hit" data-ev="${k}+" aria-label="${n}: попал">${m ? '+' + PTS[k] : 'Попал'}</button><button class="tap miss" data-ev="${k}-" aria-label="${n}: промазал">${m ? 'Мимо' : 'Промазал'}</button></div>`).join('')}</div>
      ${m ? `<div class="sts">${STATS.map(k => `<button class="tap st" data-ev="${k}">${k.toUpperCase()}<b data-s="${k}">0</b></button>`).join('')}</div>` : ''}
      <button class="btn line wide" id="undo">Отменить последнее</button>
      <button class="btn dark wide" id="end">Завершить и сохранить</button></div>`;
    }
    drawLive(true);
  };

  // выбранная точка на площадке: остаётся, пока не нажмёшь другую, чтобы записать серию с одного места
  let pin = null;
  const drawCourt = () => {
    if (!$('#court')) return;
    $('#cdots').innerHTML = dots(spots([live]));
    $('#cpin').innerHTML = pin ? `<circle class="pin" cx="${pin[0]}" cy="${pin[1]}" r="5"/><circle class="pin2" cx="${pin[0]}" cy="${pin[1]}" r="1.400"/>` : '';
    const k = pin && kindOf(live.type, ...pin), z = pin && tally(spots([live]))[areaOf(...pin)];
    $('#cname').innerHTML = pin ? `${ZONES[live.type].find(x => x[0] === k)[1]}<small>${AREAS[areaOf(...pin)]}${z ? `, ${z[0]} из ${z[1]}` : ''}</small>` : 'Откуда бросок?<small>Нажми на площадку</small>';
    $$('[data-shot]').forEach(b => b.disabled = !pin);
  };
  $('#card').addEventListener('click', e => {
    const c = e.target.closest('#court'); if (!c) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(c.getScreenCTM().inverse());
    pin = [Math.max(0, Math.min(CW, Math.round(p.x))), Math.max(0, Math.min(CH, Math.round(p.y)))]; drawCourt();
  });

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
    const num = me ? tidy(accts[me].card).num : '';
    trail.hidden = !live; $('#no').hidden = !!live || !num; $('#no').textContent = '#' + num;
    $('#eyebrow').textContent = live ? (live.type === 'match' ? 'LIVE MATCH' : 'LIVE PRACTICE') : 'TRACK YOUR GAME';
    if (!live) { if (title.dataset.live) { title.dataset.live = ''; title.innerHTML = '<span>COUNT</span><span>YOUR</span><span>STATS</span>'; } return; }
    const t = sumUp(live.ev), m = live.type === 'match';
    if (!title.dataset.live) { title.dataset.live = 1; title.innerHTML = '<span></span><span></span><span></span>'; }
    const lines = m ? [t.pts + ' PTS', t.reb + ' REB', t.ast + ' AST'] : ['FG ' + p0(pct(t.fgm, t.fga)), '3P ' + p0(pct(t.m3, t.a3)), 'FT ' + p0(pct(t.ftm, t.fta))];
    lines.forEach((s, i) => { const el = title.children[i]; if (el.textContent !== s) { el.textContent = s; if (!first) { el.style.animation = 'none'; el.style.transformOrigin = '0 50%'; bump(el); } } });
    const sh = live.ev.filter(e => /[+-]$/.test(e)).slice(-30);
    trail.innerHTML = sh.map(e => `<i class="${e.endsWith('+') ? 'y' : ''}"${first ? ' style="animation:none"' : ''}></i>`).join('');
    if (!first) [...trail.children].slice(0, -1).forEach(i => i.style.animation = 'none');
    if (ending) return;
    drawClock();
    drawCourt();
    const bigWas = $('#big').textContent;
    $('#big').innerHTML = m ? `${t.pts}<small>${plural(t.pts, 'очко', 'очка', 'очков')}</small>` : `${p0(pct(t.fgm, t.fga))}<small>с игры</small>`;
    if (!first && $('#big').textContent !== bigWas) { $('#big').style.transformOrigin = '0 100%'; bump($('#big')); }
    $('#mini').innerHTML = [m ? ['FG', p0(pct(t.fgm, t.fga))] : null, ['3P', p0(pct(t.m3, t.a3))], ['FT', p0(pct(t.ftm, t.fta))], ['Серия', t.run]].filter(Boolean).map(([a, b]) => `<span>${a} <b>${b}</b></span>`).join('');
    $$('[data-z]').forEach(el => { const z = t.z[el.dataset.z] || [0, 0]; el.textContent = z[1] ? `${z[0]} из ${z[1]}, ${p0(pct(...z))}` : '0 из 0'; });
    $$('.st [data-s]').forEach(el => { const s = String(t[el.dataset.s]); if (el.textContent !== s) { el.textContent = s; if (!first) bump(el); } });
    $('#undo').disabled = !live.ev.length;
  };

  $('#card').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.auth) { ui.auth = b.dataset.auth; store(UI, ui); drawCard(); }
    else if (b.dataset.mode) { ui.mode = b.dataset.mode; store(UI, ui); drawCard(); $(`[data-mode=${ui.mode}]`).focus(); }
    else if (b.dataset.in) { ui.in = b.dataset.in; store(UI, ui); drawCard(); $(`[data-in=${ui.in}]`).focus(); }
    else if (b.dataset.ev || (b.dataset.shot && pin)) {
      const ev = b.dataset.ev || kindOf(live.type, ...pin) + b.dataset.shot;
      if (b.dataset.shot) (live.xy ??= {})[live.ev.length] = pin;
      live.ev.push(ev); keep(); drawLive();
      if (/[+-]$/.test(ev)) { const hit = ev.endsWith('+'); throwBall(hit); if (hit) window.spinBall?.(1.6); }
    } else ({
      start() { live = { type: ui.mode, title: ui.title.trim(), note: ui.note.trim(), at: Date.now(), acc: 0, run: Date.now(), ev: [], xy: {} }; ending = false; pin = null; ui.title = ui.note = ''; store(UI, ui); keep(); drawCard(); scrollTo(0, 0); },
      clock() { if (live.run) { live.acc = elapsed(); live.run = 0; } else live.run = Date.now(); keep(); drawClock(); },
      undo() { live.ev.pop(); if (live.xy) delete live.xy[live.ev.length]; keep(); drawLive(true); },
      end() { live.wasRun = !!live.run; live.acc = elapsed(); live.run = 0; delete live.min; ending = true; keep(); drawCard(); },
      back() { ending = false; if (live.wasRun) live.run = Date.now(); delete live.min; keep(); drawCard(); },
      async drop() {
        const n = live.ev.length, who = me;
        if (n && !await ask('Удалить сессию?', `${MODE[live.type]}, ${n} ${plural(n, 'действие', 'действия', 'действий')}. Запись ещё не сохранена.`)) return;
        const old = live; live = null; ending = false; keep(); drawCard();
        toast('Сессия удалена', 'Вернуть', () => {
          if (me !== who) return;
          if (live) return toast('Уже идёт новая запись');
          live = old; ending = true; keep(); go('home'); drawCard();
        });
      },
      save() {
        if (!live.ev.length) { toast('Сначала запиши хотя бы одно действие'); return; }
        const min = Math.max(0, Math.min(600, Number($('#f-min').value) || 0));
        sessions.push({ id: 's' + Date.now(), type: live.type, title: live.title.trim(), note: live.note.trim(), at: live.at, ms: live.acc, min, ev: live.ev, ...(Object.keys(live.xy || {}).length ? { xy: live.xy } : {}), d: 1 });
        const ok = keepAll(); live = null; ending = false; keep(); drawCard(); ui.f = ui.p = 'all'; go('profile');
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

  /* ---------- статистика: карточка и таблица ----------
     Считается только по матчам. Две группы колонок: на телефоне они встают друг под другом. */
  const GROUPS = [[['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK'], ['min', 'MIN']], [['fg', 'FG%'], ['p3', '3P%'], ['ft', 'FT%'], ['to', 'TO'], ['pf', 'PF']]];
  const RATE = { fg: ['fgm', 'fga'], p3: ['m3', 'a3'], ft: ['ftm', 'fta'] };
  const highs = ms => {
    const h = {};
    for (const s of ms) {
      const t = { ...sumUp(s.ev), min: s.min || 0 };
      for (const [k] of GROUPS.flat()) h[k] = Math.max(h[k] || 0, RATE[k] ? pct(t[RATE[k][0]], t[RATE[k][1]]) || 0 : t[k]);
    }
    return h;
  };
  const cell = (r, k, high) => {
    if (!r || !r.m.n) return '0';
    if (high) return r.hi ? (RATE[k] ? (r.hi[k] || 0).toFixed(1) : String(r.hi[k] || 0)) : '—';
    return ((RATE[k] ? pct(r.m[RATE[k][0]], r.m[RATE[k][1]]) : r.m[k] / r.m.n) || 0).toFixed(1);
  };
  /* История для чужих глаз: по знаку на событие и ещё два знака на место броска.
     Без названий, заметок и времени суток. Строка игрока в базе ограничена 8 КБ, поэтому берём свежие записи, пока влезают. */
  const SHOTS = ['lay+', 'lay-', 'mid+', 'mid-', '2+', '2-', '3+', '3-', 'ft+', 'ft-'], LOGMAX = 5500, ch = n => String.fromCharCode(40 + n);
  const packLog = list => {
    let out = '';
    for (const s of list.slice().sort((a, b) => b.at - a.at)) {
      const d = new Date(s.at), day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
      const ev = s.ev.map((e, i) => {
        const k = SHOTS.indexOf(e), p = s.xy?.[i]; if (k < 0) return ch(10 + STATS.indexOf(e));
        if (!p) return ch(k);
        const [x, y] = p.map(Math.round); return x >= 0 && x <= CW && y >= 0 && y <= CH ? ch(16 + k * 4 + (x & 1) * 2 + (y & 1)) + ch(x >> 1) + ch(y >> 1) : ch(k);
      }).join('');
      const one = `${s.type[0]}${day.toString(36)}.${Math.round(s.min || 0).toString(36)}.${ev}`;
      if (out.length + one.length + 1 > LOGMAX) break;
      out += (out && ' ') + one;
    }
    return out;
  };
  const readLog = text => String(text).slice(0, 8000).split(' ').flatMap((one, n) => {
    const q = /^([tm])([0-9a-z]{1,5})\.([0-9a-z]{1,3})\.(.*)$/.exec(one); if (!q) return [];
    const u = new Date(parseInt(q[2], 36) * 864e5), ev = [], xy = {}, c = i => q[4].charCodeAt(i) - 40;
    for (let i = 0; i < q[4].length; i++) {
      const v = c(i);
      if (v >= 0 && v < 10) ev.push(SHOTS[v]);
      else if (v >= 10 && v < 16) ev.push(STATS[v - 10]);
      else if (v >= 16 && v < 56) { const k = v - 16; xy[ev.length] = [c(++i) * 2 + (k >> 1 & 1), c(++i) * 2 + (k & 1)]; ev.push(SHOTS[k >> 2]); }
      else return [];
    }
    return [{ id: 'g' + n, type: q[1] === 'm' ? 'match' : 'train', title: '', note: '', at: new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), 12).getTime() - n, min: parseInt(q[3], 36), ev, xy }];
  });
  const makeRow = (a, list) => {
    const ms = list.filter(s => s.type === 'match'), ts = list.filter(s => s.type === 'train');
    const pack = l => { const t = sumUp(l.flatMap(s => s.ev)); return { n: l.length, min: l.reduce((x, s) => x + (s.min || 0), 0), pts: t.pts, reb: t.reb, ast: t.ast, stl: t.stl, blk: t.blk, to: t.to, pf: t.pf, fgm: t.fgm, fga: t.fga, m3: t.m3, a3: t.a3, ftm: t.ftm, fta: t.fta, made: t.fgm + t.ftm, best: Math.max(0, ...l.map(s => sumUp(s.ev).best)) }; };
    return { login: a.login, first: a.first, last: a.last, m: pack(ms), t: pack(ts), hi: highs(ms), card: a.card || {}, log: packLog(list) };
  };
  const kOf = s => Math.min(1, 9 / 1.12 ** (s.length > 9) / Math.max(1, s.length)).toFixed(3);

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
  // чья карточка открыта: чужая из адреса, иначе только своя
  const shown = () => { const P = players(); return guest ? P.find(x => x.key === gkey && x.login === guest) || P.find(x => x.login === guest) : P.find(x => x.key === mineKey()); };
  const missing = () => cloud === 'wait' || (cloud !== 'off' && !loaded) ? 'Загружаю' : 'Не найден';
  const PEN = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l1-4L14 3l3 3L7 16zM12 5l3 3"/></svg>';
  const SHR = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13V2.500M6 6l4-4 4 4M4 10v7h12v-7"/></svg>';
  const drawPlayer = () => {
    const r = shown(), mine = r && !guest, c = tidy(r?.card), first = r?.first || (guest ? 'Игрок' : 'Твоя'), last = r?.last || (guest ? missing() : 'Карточка');
    $('#pc').innerHTML = `<div class="bg"><b aria-hidden="true"${c.num.length > 1 ? ' class="wide2"' : ''}>${esc(c.num || (r ? [...last][0] : '?'))}</b></div>
      <div class="pic" id="pic"></div>
      <div class="who"><h1 class="up" style="--i:4;--k:${kOf(last)}">${esc(first)} <b>${esc(last)}</b></h1>
        <p class="badges up" style="--i:5">${c.num ? `<span>#${esc(c.num)}</span>` : ''}<span>${r || guest ? '@' + esc(r?.login || guest) : 'Зарегистрируйся, и она появится'}</span></p>
        <dl class="dims up" style="--i:6"><div><dt>Рост</dt><dd>${esc(c.h || '—')}</dd></div><div><dt>Вес</dt><dd>${esc(c.w || '—')}</dd></div></dl>
        ${r || guest ? '' : '<button class="btn light up" style="--i:7" data-go="home">Создать аккаунт</button>'}</div>
      ${mine ? `<button class="pen" id="pen" aria-label="Изменить карточку">${PEN}</button><button class="pen shr" data-share aria-label="Поделиться карточкой">${SHR}</button>` : ''}
      ${r && !r.m.n ? `<p class="tip up" style="--i:8">${mine ? 'Матчей пока нет. Запиши первый, и цифры ниже оживут.<button data-go="home" data-rec="match">Записать матч</button>' : 'Матчей пока нет, поэтому здесь нули.'}</p>` : ''}
      <div class="table" id="table">${GROUPS.map((g, gi) => `<div class="grp" style="--n:${g.length}"><div class="row hd"><span></span>${g.map(([, n]) => `<span>${n}</span>`).join('')}</div>${
        ['Average', 'Career high'].map((n, i) => `<div class="row v" style="--r0:${i}"><span style="--c:0">${n}</span>${g.map(([k], x) => `<span style="--c:${gi * 6 + x + 1}"><span data-r="${esc(r?.key)}${k}${i}">${cell(r, k, i)}</span></span>`).join('')}</div>`).join('')}</div>`).join('')}</div>`;
    roll($('#table'));
    if (c.ph) getPhoto(r, mine).then(src => {
      const box = $('#pic');
      if (!src || !box || box.firstChild || view !== 'players' || shown()?.key !== r.key) return;
      const im = new Image(); im.alt = `${r.first} ${r.last}`; im.src = src; box.append(im);
    }).catch(() => {});
  };

  /* ---------- фото: лежит отдельно от итогов и грузится только для открытой карточки ---------- */
  const OKIMG = /^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/, cache = new Map();
  const getPhoto = async (r, mine) => {
    const login = r.login, id = r.key.slice(0, r.key.length - login.length - 1), tag = r.key + ':' + r.card.ph;
    if (cache.has(tag)) return cache.get(tag);
    const local = load('hoop.p.' + login, null);
    let src = (mine || id === 'me') && local?.ph === r.card.ph ? local.src : null;
    if (!src && db && id !== 'me') {
      src = window.Supa ? await Supa.photo(id) : (await db.doc(`players/${id}/photo/${login}`).get()).data()?.src;
      if (mine && src) store('hoop.p.' + login, { ph: r.card.ph, src });
    }
    if (!OKIMG.test(src || '')) return null;
    cache.set(tag, src); return src;
  };
  const savePhoto = async (login, p) => {
    if (window.Supa) return Supa.savePhoto(uid, p?.src || null);
    const ref = db.doc(`players/${uid}/photo/${login}`);
    return p?.src ? ref.set({ src: p.src }) : ref.delete();
  };
  // обрезает прозрачные поля и ужимает, чтобы карточка открывалась быстро
  const shrink = async file => {
    const url = URL.createObjectURL(file), im = new Image();
    try { im.src = url; await im.decode(); } finally { URL.revokeObjectURL(url); }
    const k0 = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), W = Math.round(im.naturalWidth * k0), H = Math.round(im.naturalHeight * k0);
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1, clear = 0;
    for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 20) { const px = n % W, py = (n / W) | 0; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; } else clear++;
    if (x1 < 0) throw 0;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    for (let k = Math.min(1, 1100 / Math.max(w, h)); k > .08; k *= .8) {
      const o = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
      const c = o.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(cv, x0, y0, w, h, 0, 0, o.width, o.height);
      const src = o.toDataURL('image/webp', .86);
      if (src.length < 230000) return { src, solid: clear / (W * H) < .01 };
    }
    throw 0;
  };

  /* ---------- карандашик ---------- */
  let draft = null; // undefined: фото не трогали, null: убрали, строка: новое
  const showDraft = src => { const p = $('#e-pre'); p.hidden = !src; if (src) p.src = src; $('#e-del').hidden = !src; $('#e-pick').textContent = src ? 'Заменить фото' : 'Выбрать фото'; };
  $('#pc').addEventListener('click', async e => {
    if (!e.target.closest('#pen')) return;
    const c = tidy(accts[me].card);
    $('#e-num').value = c.num; $('#e-h').value = c.h; $('#e-w').value = c.w; $('#e-err').textContent = ''; $('#e-file').value = '';
    draft = undefined; showDraft(null); $('#edit').showModal();
    if (c.ph) { const src = await getPhoto({ login: me, key: (uid || 'me') + '/' + me, card: c }, true).catch(() => null); if (draft === undefined && src) showDraft(src); }
  });
  $('#e-pick').onclick = () => $('#e-file').click();
  $('#e-del').onclick = () => { draft = null; showDraft(null); $('#e-err').textContent = ''; };
  $('#e-file').onchange = async e => {
    const f = e.target.files[0], er = $('#e-err'); e.target.value = ''; if (!f) return;
    er.textContent = 'Обрабатываю фото…';
    try { const r = await shrink(f); draft = r.src; showDraft(r.src); er.textContent = r.solid ? 'У фото есть фон. С прозрачным PNG карточка будет красивее.' : ''; }
    catch { er.textContent = 'Не получилось открыть это фото. Попробуй PNG.'; }
  };
  $('#e-no').onclick = () => $('#edit').close();
  $('#edit').addEventListener('click', e => { if (e.target.id === 'edit') e.target.close(); });
  $('#edit form').onsubmit = e => {
    e.preventDefault();
    const num = $('#e-num').value.trim(), a = accts[me], er = $('#e-err');
    if (!/^\d{0,3}$/.test(num)) { er.textContent = 'Номер: только цифры, до трёх'; return; }
    const card = { ...tidy(a.card), num, h: $('#e-h').value.trim(), w: $('#e-w').value.trim() };
    if (draft !== undefined) { card.ph = draft ? Date.now() : 0; a.pd = 1; if (!store('hoop.p.' + me, { ph: card.ph, src: draft })) { er.textContent = 'В браузере не хватило места для фото'; return; } }
    a.card = card; a.cd = Date.now(); store('hoop.accts', accts);
    $('#edit').close(); drawPlayer(); drawLive(true); push(); toast('Карточка обновлена');
  };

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
    const none = L.length && L.every(x => x.v == null);
    const max = Math.max(1e-9, ...L.map(x => x.v ?? 0));
    const w = n => m ? plural(n, 'матч', 'матча', 'матчей') : plural(n, 'тренировка', 'тренировки', 'тренировок');
    const unit = P ? 'процент' : avg ? (m ? 'за матч' : 'за тренировку') : 'всего';
    $('#board').innerHTML = L.length ? (none ? `<div class="box empty lead0"><b>${m ? 'Матчей ещё никто не записал' : 'Тренировок ещё никто не записал'}</b><p>${P ? `Для процентов нужно хотя бы ${MIN} бросков.` : 'Первая же запись выведет тебя на первое место.'}</p><button class="btn dark" data-go="home" data-rec="${ui.l}">${m ? 'Записать матч' : 'Начать тренировку'}</button></div>` : '') + L.map(({ r, d, few, v }, i) => `<button class="lr${i === 0 && v != null ? ' one' : ''}" data-p="${esc(r.key)}" style="--i:${i}">
      <span class="rk">${v == null ? '—' : 1 + L.filter(x => (x.v ?? -1) > v).length}</span><span class="nm">${esc(r.first)} ${esc(r.last)}<small>@${esc(r.login)}, ${d.n} ${w(d.n)}</small></span>
      <u><i style="width:${v == null ? 0 : v / max * 100}%"></i></u><span class="vl">${v == null ? '—' : P || avg ? v.toFixed(1) : v}<small>${v != null ? unit : few && d.n ? `меньше ${MIN} бросков` : 'нет записей'}</small></span></button>`).join('')
      : '<div class="box empty"><b>Пока никого нет</b><p>Зарегистрируйся и запиши первую игру, тогда ты и откроешь таблицу.</p><button class="btn dark" data-go="home">Создать аккаунт</button></div>';
    $('#cloud').textContent = { wait: 'Загружаю игроков…', on: 'Таблица обновляется сама, когда кто-то сохраняет запись.', read: 'У тебя доступ только на просмотр: твои записи остаются в этом браузере, другие их не увидят.', off: 'Общая таблица сейчас недоступна, видны только аккаунты из этого браузера.' }[cloud];
  };
  $('#lmode').onclick = e => { if (e.target.dataset.l) { ui.l = e.target.dataset.l; store(UI, ui); drawLeaders(); } };
  $('#per').onclick = e => { if (e.target.dataset.per) { ui.per = e.target.dataset.per; store(UI, ui); drawLeaders(); } };
  $('#sorts').onclick = e => { const s = e.target.dataset.s; if (s) { const x = $('#sorts').scrollLeft; ui[ui.l === 'match' ? 'sm' : 'st'] = s; store(UI, ui); drawLeaders(); $('#sorts').scrollLeft = x; } };
  $('#board').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; gkey = b.dataset.p; go(gkey === mineKey() ? 'profile' : 'profile/' + gkey.slice(gkey.lastIndexOf('/') + 1)); };
  $('#pbar').onclick = e => { const t = e.target.dataset.tab; if (t && guest) go(t + '/' + guest); };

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
      ${n ? '<p class="hint">Придумай отдельный пароль, не от почты или соцсетей, и запомни его: восстановить нельзя. Имя, стату и историю бросков увидят другие игроки, названия и заметки нет.</p>' : ''}</form>`;
  };
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const hash = async (pass, salt) => {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 200000 }, k, 256));
  };
  const enter = a => {
    accts[a.login] = { ...accts[a.login], ...a }; store('hoop.accts', accts); me = a.login; store('hoop.me', me);
    sessions = load('hoop.s.' + me, []); dels = load('hoop.d.' + me, []); demo = false;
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
  $('#logout').onclick = () => { $('#toast').hidden = true; stopSync(); if (window.Supa) { uid = null; Supa.signOut(); } me = null; store('hoop.me', null); sessions = []; dels = []; ui.auth = 'in'; store(UI, ui); drawCard(); go('home'); };

  /* ---------- общая база ----------
     data/users/<id>/<логин>      аккаунт, личное
     data/users/<id>/<логин>/s/*  записи, личное
     players/<id>                 итоги для таблицы лидеров, видят все */
  let db = null, uid = null, cloud = 'wait', unsub = null, synced = false, busy = false, again = false, loaded = false;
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
      const a = accts[who], ref = db.doc('players/' + uid), cur = await ref.get(), was = cur.exists && cur.data().accts?.[who];
      if (me !== who) return;
      const edit = a.cd;
      if (edit) { if (a.pd) await savePhoto(who, load('hoop.p.' + who, null)); }
      else if (was?.card) a.card = tidy(was.card);
      const row = makeRow(a, sessions);
      if (me !== who) return;
      const flat = r => JSON.stringify([r.first, r.last, ...['m', 't'].map(k => Object.keys(row.m).map(f => r[k]?.[f])), GROUPS.flat().map(([f]) => r.hi?.[f]), tidy(r.card), r.log]);
      if (!was || flat(was) !== flat(row)) cur.exists ? await ref.update({ accts: { [who]: row } }) : await ref.set({ accts: { [who]: row } });
      if (edit && a.cd === edit) { delete a.cd; delete a.pd; }
      store('hoop.accts', accts);
    } catch (e) { denied(e); if (e?.code === 'unavailable') setTimeout(push, 8000); }
    finally { busy = false; if (again) { again = false; push(); } }
  };
  // чужие данные приводим к ожидаемому виду
  const tidy = c => ({ num: String(c?.num ?? '').slice(0, 3), h: String(c?.h ?? '').slice(0, 10), w: String(c?.w ?? '').slice(0, 10), ph: Number(c?.ph) || 0 });
  const clean = (key, r) => {
    const num = o => Object.fromEntries(['n', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'to', 'pf', 'fgm', 'fga', 'm3', 'a3', 'ftm', 'fta', 'made', 'best'].map(f => [f, Math.max(0, Number(o?.[f]) || 0)]));
    const hi = r?.hi && Object.fromEntries(GROUPS.flat().map(([f]) => [f, Math.max(0, Number(r.hi[f]) || 0)]));
    return { key, login: String(r?.login || '').slice(0, 20), first: String(r?.first || '').slice(0, 24), last: String(r?.last || '').slice(0, 24), m: num(r?.m), t: num(r?.t), hi, card: tidy(r?.card), log: typeof r?.log === 'string' ? r.log : null };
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
        const next = q.docs.flatMap(d => Object.entries(d.data()?.accts || {}).map(([l, r]) => clean(d.id + '/' + l, r))).filter(r => r.login);
        const same = loaded && JSON.stringify(next) === JSON.stringify(remote), was = JSON.stringify(shown()); remote = next; loaded = true;
        const mine = remote.find(r => r.key === uid + '/' + me);
        if (mine && !accts[me].cd) accts[me].card = mine.card;
        if (same) return;
        if (view === 'leaders') drawLeaders();
        // открытую карточку перерисовываем, только если изменилась она сама
        if ((view === 'players' || (guest && view === 'profile')) && (JSON.stringify(shown()) !== was || (guest && !shown()))) redraw();
      }, () => {});
    } catch { cloud = 'off'; }
    redraw(); startSync();
  };

  /* ---------- тема ---------- */
  const mode = m => { document.documentElement.dataset.mode = m; store('hoop.theme', m); paint(); };
  const paint = () => { const d = document.documentElement.dataset.mode; $$('#g-mode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode2 === d)); label(); };
  const label = () => $('#theme').setAttribute('aria-label', document.documentElement.dataset.mode === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  $('#theme').onclick = () => mode(document.documentElement.dataset.mode === 'dark' ? 'light' : 'dark');
  $('#g-mode').onclick = e => { if (e.target.dataset.mode2) mode(e.target.dataset.mode2); };
  paint();

  /* ---------- фон ----------
     Выбор и свой файл живут в этом браузере: файл лежит в IndexedDB, на сервер не уходит. */
  const SCENE = { grain: ['Зерно', 'dark'], arc: ['Дуга', 'dark'], ribbon: ['Ленты', 'dark'], waves: ['Волны', 'light'], dunes: ['Дюны', 'light'] };
  let bg = { id: '', dim: 10, ...load('hoop.bg', {}) }, mine = null, mineUrl = '', stopThumbs = null;
  const idb = (how, fn) => new Promise((ok, no) => {
    const o = indexedDB.open('hoop', 1); o.onupgradeneeded = () => o.result.createObjectStore('f'); o.onerror = () => no(o.error);
    o.onsuccess = () => { const d = o.result, t = d.transaction('f', how), r = fn(t.objectStore('f')); t.oncomplete = () => { d.close(); ok(r.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; };
  });
  const setMine = f => { mine = f; URL.revokeObjectURL(mineUrl); mineUrl = f ? URL.createObjectURL(f.blob) : ''; };
  const media = f => Object.assign(document.createElement(f.video ? 'video' : 'img'), f.video ? { src: mineUrl, muted: true, loop: true, autoplay: !calm.matches, playsInline: true } : { src: mineUrl, alt: '' });
  const applyBg = () => {
    const box = $('#bg-own'), own = bg.id === 'own' && mine;
    box.replaceChildren(); if (own) { const m = media(mine); m.classList.toggle('drift', !mine.video && !mine.gif); box.append(m); if (mine.video && !calm.matches) m.play().catch(() => {}); }
    const ok = window.Bg?.set($('#bg-gl'), SCENE[bg.id] ? bg.id : ''), on = own || (SCENE[bg.id] && ok);
    $('#bg').hidden = !on; $('#bg-gl').hidden = !SCENE[bg.id]; box.hidden = !own;
    $('#bg-dim').style.opacity = bg.dim / 100; document.documentElement.toggleAttribute('data-bg', !!on);
    return ok !== false;
  };
  const drawBgs = () => {
    stopThumbs?.();
    const T = [['', 'Обычный'], ...Object.entries(SCENE).map(([k, [n]]) => [k, n]), ['own', mine ? 'Свой' : 'Добавить свой']];
    $('#g-bgs').innerHTML = T.map(([k, n]) => `<button data-bgid="${k}" aria-pressed="${bg.id === k}"><span class="th">${SCENE[k] ? `<canvas width="240" height="150" data-scene="${k}" data-dark="${SCENE[k][1] === 'dark' ? 1 : 0}"></canvas>` : k ? (mine ? '' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>') : ''}</span>${n}</button>`).join('');
    if (mine) { const m = media(mine); if (mine.video) m.autoplay = false; $('[data-bgid=own] .th').append(m); }
    $('#g-own').hidden = !mine; $('#g-dimw').hidden = !bg.id; $('#g-dim').value = bg.dim;
    stopThumbs = window.Bg?.thumbs($$('#g-bgs canvas'));
  };
  const pickBg = (id, tone) => {
    bg.id = id; store('hoop.bg', bg); if (tone) mode(tone);
    if (!applyBg()) { bg.id = ''; store('hoop.bg', bg); applyBg(); $('#g-err').textContent = 'Этот браузер не умеет рисовать живые фоны. Можно поставить свой файл.'; }
    $$('#g-bgs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.bgid === bg.id)); $('#g-dimw').hidden = !bg.id;
  };
  $('#gear').onclick = () => { $('#g-err').textContent = ''; $('#gset').showModal(); drawBgs(); };
  $('#gset').addEventListener('close', () => { stopThumbs?.(); stopThumbs = null; });
  $('#gset').addEventListener('click', e => { if (e.target.id === 'gset' || e.target.id === 'g-no') $('#gset').close(); });
  $('#g-bgs').onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const id = b.dataset.bgid; $('#g-err').textContent = '';
    if (id === 'own') return mine ? pickBg('own', mine.tone) : $('#g-file').click();
    pickBg(id, SCENE[id]?.[1]);
  };
  $('#g-dim').oninput = e => { bg.dim = +e.target.value; $('#bg-dim').style.opacity = bg.dim / 100; store('hoop.bg', bg); };
  $('#g-new').onclick = () => $('#g-file').click();
  $('#g-del').onclick = () => { idb('readwrite', s => s.delete('bg')).catch(() => {}); setMine(null); if (bg.id === 'own') pickBg(''); drawBgs(); };
  // светлая картинка или тёмная: от этого зависит, какую тему включить, чтобы текст читался
  const toneOf = el => { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(el, 0, 0, 24, 24); const d = x.getImageData(0, 0, 24, 24).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * .21 + d[i + 1] * .72 + d[i + 2] * .07; return s / 576 > 128 ? 'light' : 'dark'; };
  const readBg = async f => {
    const url = URL.createObjectURL(f);
    try {
      if (f.type.startsWith('video/')) {
        if (f.size > 60e6) throw { say: 'Видео тяжелее 60 МБ. Возьми покороче.' };
        const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: url });
        await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 15000); v.load(); });
        return { blob: f, video: true, tone: toneOf(v) };
      }
      const im = new Image(); im.src = url; await im.decode(); const tone = toneOf(im), gif = f.type === 'image/gif';
      if (gif) { if (f.size > 40e6) throw { say: 'Гифка тяжелее 40 МБ. Возьми поменьше.' }; return { blob: f, gif, tone }; }
      const k = Math.min(1, 2560 / Math.max(im.naturalWidth, im.naturalHeight)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(im.naturalWidth * k)), height: Math.max(1, Math.round(im.naturalHeight * k)) });
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
      return { blob: await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(), 'image/webp', .9)), tone };
    } finally { URL.revokeObjectURL(url); }
  };
  $('#g-file').onchange = async e => {
    const f = e.target.files[0], er = $('#g-err'); e.target.value = ''; if (!f) return;
    er.textContent = 'Обрабатываю…';
    try {
      const m = await readBg(f); let kept = true;
      try { await idb('readwrite', s => s.put(m, 'bg')); } catch { kept = false; }
      setMine(m); pickBg('own', m.tone); drawBgs(); er.textContent = kept ? '' : 'Фон включён, но браузер не дал его сохранить: после обновления страницы он пропадёт.';
    } catch (x) { er.textContent = x?.say || 'Не получилось открыть файл. Подойдут фото, гифка или видео MP4.'; }
  };
  applyBg();
  idb('readonly', s => s.get('bg')).then(m => { if (m?.blob && !mine) { setMine(m); if (bg.id === 'own') applyBg(); if ($('#gset').open) drawBgs(); } }).catch(() => {});

  /* ---------- профиль ---------- */
  const drawProfile = () => {
    const a = guest ? shown() : accts[me], card = tidy(a?.card), num = card.num, none0 = guest ? missing() : 'Профиль';
    $('#profile').classList.toggle('out', !a); $('#pl-b').hidden = !!(a || guest); $('#gmsg').hidden = true; $('#profile').classList.remove('nolog');
    $('#pl-n').style.setProperty('--k', kOf(a?.last || none0));
    $('#pl-n').innerHTML = a ? `${esc(a.first)} <b>${esc(a.last)}</b>` : `${guest ? 'Игрок' : 'Твой'} <b>${none0}</b>`;
    $('#pl-l').textContent = !a ? '' : num || ([...a.last][0] || '').toUpperCase();
    $('#pl-s').textContent = !a ? guest ? '@' + guest : 'Зарегистрируйся, чтобы видеть свои записи и прогресс' : ['@' + a.login, num && '#' + num, card.h, card.w].filter(Boolean).join('  ·  ');
    $('#where').textContent = cloud === 'on' ? 'Записи сохраняются в твоём аккаунте.' : 'Записи хранятся в этом браузере.';
    if (!a) { $('#pl-sh').hidden = true; return; }
    if (guest) return drawGuest(a);
    const none = !sessions.length && !demo;
    $('#profile').classList.toggle('zero', none); $('#pl-sh').hidden = !sessions.length;
    if (none) return drawFirst();
    drawSum(); drawChart(); drawMap(); drawList();
  };
  // чужой профиль: итоги есть сразу, история подгружается отдельно
  let hist = null; // {tag, key, list: записи, null: игрок их ещё не отправил, undefined: грузятся; err}
  const drawGuest = r => {
    const none = !r.m.n && !r.t.n, tag = r.key + JSON.stringify([r.m, r.t, r.log]);
    $('#profile').classList.toggle('zero', none); $('#pl-sh').hidden = true;
    if (none) { $('#first').innerHTML = `<div class="ghost" aria-hidden="true">${court(LINES)}</div><div><h2>Записей пока нет</h2><p>Прогресс появится, когда ${esc(r.first)} запишет первую тренировку или матч.</p></div>`; return; }
    if (hist?.tag !== tag) {
      const h = hist = { tag, key: r.key, list: hist?.key === r.key ? hist.list : undefined }, id = r.key.slice(0, r.key.lastIndexOf('/'));
      if (r.log != null) h.list = readLog(r.log);
      else (window.Supa ? Supa.log(id) : Promise.resolve(null)).then(l => { h.list = typeof l === 'string' ? readLog(l) : null; }, () => { h.err = h.list === undefined; })
        .then(() => { if (hist === h && guest && view === 'profile') drawGuest(shown() || r); });
    }
    const ok = !!hist.list, box = $('#gmsg');
    $('#profile').classList.toggle('nolog', !ok); box.hidden = ok;
    drawSum();
    if (ok) { drawChart(); drawMap(); drawList(); return; }
    box.innerHTML = hist.err ? '<b>Не получилось загрузить</b><p>Проверь интернет.</p><button class="btn line" data-again>Попробовать ещё раз</button>'
      : hist.list === null ? `<b>Подробностей пока нет</b><p>Графики, карта бросков и история появятся, когда ${esc(r.first)} в следующий раз откроет сайт.</p>` : '<p>Загружаю записи…</p>';
  };
  const drawFirst = () => $('#first').innerHTML = `<div class="ghost" aria-hidden="true">${court(LINES + dots([[30, 74, 1], [75, 92, 1], [121, 74, 0], [58, 62, 1], [95, 48, 0], [73, 30, 1]].map(([x, y, hit]) => ({ x, y, hit }))))}</div>
    <div><h2>Начни с первой записи</h2><p>Здесь появятся графики прогресса, карта бросков и история. Отмечай броски прямо во время игры, это одно нажатие.</p>
    <div class="fb"><button class="btn dark" data-go="home" data-rec="train">Начать тренировку</button><button class="btn line" data-go="home" data-rec="match">Записать матч</button><button class="link" data-demo>Посмотреть на примере</button></div></div>`;

  /* ---------- фильтры: один ряд на весь профиль ---------- */
  const PERIOD = [['all', 'Всё время'], ['90', '3 месяца'], ['30', '30 дней'], ['7', '7 дней']];
  const inPeriod = () => ui.p === 'all' ? all() : all().filter(s => s.at >= Date.now() - ui.p * 864e5);
  const picks = () => inPeriod().filter(s => ui.f === 'all' || s.type === ui.f);
  const nothing = (b, p) => `<div class="empty"><b>${b}</b><p>${p}</p>${ui.p !== 'all' || ui.f !== 'all' ? '<button class="btn line" data-reset>Сбросить фильтры</button>' : ''}</div>`;
  const drawSum = () => {
    $$('#filter button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === ui.f));
    $$('#period button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === ui.p));
    $('#ex').hidden = !!guest || !(demo && !sessions.length);
    // у чужого игрока за всё время берём готовые итоги: в истории могут быть не все записи
    const g = guest && (ui.p === 'all' || !hist?.list) && shown(), r = g || makeRow({}, picks()), M = r.m, n = ui.f === 'train' ? 0 : M.n, T0 = ui.f === 'match' ? { n: 0 } : r.t;
    const t = Object.fromEntries(['n', 'fgm', 'fga', 'm3', 'a3', 'ftm', 'fta'].map(k => [k, (ui.f === 'train' ? 0 : M[k]) + (T0[k] || 0)]));
    const per = k => n ? f1(M[k] / n) : '—', hi = n ? r.hi?.pts ?? '—' : '—', best = T0.n ? T0.best : '—';
    const T = ui.f === 'match' ? [['Матчей', n], ['PPG', per('pts')], ['RPG', per('reb')], ['APG', per('ast')], ['Рекорд, очки за матч', hi]]
      : ui.f === 'train' ? [['Тренировок', T0.n], ['Бросков', t.fga + t.fta], ['FG%', f1(pct(t.fgm, t.fga))], ['3P%', f1(pct(t.m3, t.a3))], ['Лучшая серия попаданий', best]]
      : [['Тренировок', T0.n], ['Матчей', n], ['FG%', f1(pct(t.fgm, t.fga))], ['PPG', per('pts')], ['Рекорд, очки за матч', hi]];
    $('#sum').innerHTML = T.map(([a, b], i) => `<div${i === 4 ? ' class="hi"' : ''}><dt>${a}</dt><dd data-r="sum${a}">${b}</dd></div>`).join('');
    roll($('#sum'));
  };

  /* ---------- график ---------- */
  const METRIC = [['pts', 'Очки', 'match'], ['reb', 'Подборы', 'match'], ['ast', 'Передачи', 'match'], ['fg', 'FG%'], ['p3', '3P%'], ['ft', 'FT%'], ['made', 'Попадания', 'train']];
  let chartAt = null, drawnW = 0;
  const drawChart = still => {
    const opts = METRIC.filter(([, , only]) => ui.f === 'all' || !only || only === ui.f);
    const [k, name, only] = opts.find(x => x[0] === ui.m) || opts.find(x => x[0] === 'fg');
    const x0 = $('#metric').scrollLeft;
    $('#metric').innerHTML = opts.map(([a, n]) => `<button data-m="${a}" aria-pressed="${a === k}">${n}</button>`).join(''); $('#metric').scrollLeft = x0;
    const Q = RATE[k], el = $('#chart'); chartAt = null;
    const D = picks().filter(s => !only || s.type === only).map(s => ({ s, t: sumUp(s.ev) })).filter(d => !Q || d.t[Q[1]]).slice(0, 30).reverse();
    const sum = f => D.reduce((a, d) => a + f(d.t), 0), val = t => Q ? pct(t[Q[0]], t[Q[1]]) : k === 'made' ? t.fgm + t.ftm : t[k];
    if (!D.length) { el.innerHTML = nothing('Графика пока нет', Q ? 'Нужна хотя бы одна запись с такими бросками.' : only === 'match' ? 'Нужен хотя бы один матч.' : 'Нужна хотя бы одна тренировка.'); return; }
    const mean = l => Q ? pct(l.reduce((a, d) => a + d.t[Q[0]], 0), l.reduce((a, d) => a + d.t[Q[1]], 0)) : l.reduce((a, d) => a + val(d.t), 0) / l.length;
    const avg = mean(D), n = D.length, u = Q ? '%' : '', q = Math.min(5, n >> 1), diff = q > 1 ? mean(D.slice(-q)) - mean(D.slice(-2 * q, -q)) : null;
    const W = drawnW = el.clientWidth || 480, H = 236, L = 34, Rr = 18, T = 18, B = 28;
    const top = Q ? 100 : (m => { const s = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(s => m <= s * 4) || Math.ceil(m / 4); return s * 4; })(Math.max(1, ...D.map(d => val(d.t))));
    const X = i => n === 1 ? (L + W - Rr) / 2 : L + 8 + i * (W - L - Rr - 8) / (n - 1), Y = v => T + (H - T - B) * (1 - v / top);
    const day = s => new Date(s.at).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
    const P = D.map((d, i) => [X(i), Y(val(d.t))]), mixed = !only && ui.f === 'all';
    const ticks = [...new Set(n < 3 ? D.map((_, i) => i) : [0, (n - 1) >> 1, n - 1])];
    el.innerHTML = `<div class="lead"><div><b data-r="ch${k}">${avg.toFixed(1)}${u}</b><small>${Q ? 'в среднем' : only === 'match' ? 'в среднем за матч' : 'в среднем за тренировку'}</small></div>${diff == null ? '' : `<div><b>${Math.abs(diff) < .05 ? '0.0' : (diff > 0 ? '+' : '−') + Math.abs(diff).toFixed(1)}</b><small>последние ${q} к ${q} до них${Q ? ', п.п.' : ''}</small></div>`}</div>
      <div class="plot${still ? ' still' : ''}"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="${name} по записям, всего точек: ${n}. Стрелками можно пройти по точкам.">
      ${[0, 1, 2, 3, 4].map(i => { const v = top * i / 4, y = Y(v).toFixed(1); return `<path class="gr" d="M${L} ${y}H${W - Rr + 8}"/><text x="${L - 7}" y="${y}" dy="4" text-anchor="end">${v}</text>`; }).join('')}
      ${ticks.map(i => `<text x="${X(i).toFixed(1)}" y="${H - 7}" text-anchor="${n > 2 && i === n - 1 ? 'end' : 'middle'}"${n > 2 && i === n - 1 ? ' dx="12"' : ''}>${day(D[i].s)}</text>`).join('')}
      <path class="av" d="M${L} ${Y(avg).toFixed(1)}H${W - Rr + 8}"/>
      <path class="cur" id="cur" d="" />
      ${n > 1 ? `<path class="li" pathLength="1" d="M${P.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}"/>` : ''}
      ${P.map((p, i) => `<circle class="${mixed && D[i].s.type === 'train' ? 'pt o' : 'pt'}" style="--i:${i / n}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.500"/>`).join('')}</svg><div class="tt" id="tt" hidden></div></div>
      <p class="key"><span><i class="da"></i>Среднее</span>${mixed ? '<span><i class="ro"></i>Матч</span><span><i class="ro o"></i>Тренировка</span>' : ''}<span>${n === 1 ? 'Ещё одна запись, и появится линия' : `${n < 30 ? 'Все записи' : 'Последние 30'} слева направо по дате`}</span></p>`;
    if (!still) roll(el);
    chartAt = i => {
      const tip = $('#tt'), c = $('#cur'), pts = el.querySelectorAll('.pt'); pts.forEach((p, j) => p.setAttribute('r', j === i ? 6.5 : 4.5));
      if (i == null) { tip.hidden = true; c.setAttribute('d', ''); return; }
      const { s, t } = D[i], v = val(t); c.setAttribute('d', `M${P[i][0].toFixed(1)} ${T}V${H - B}`);
      tip.innerHTML = `<b>${Q ? v.toFixed(1) + '%' : v}</b> ${Q ? `${t[Q[0]]} из ${t[Q[1]]}` : name.toLowerCase()}<small>${esc(s.title || MODE[s.type])}, ${day(s)}</small>`;
      tip.hidden = false; const w = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(W - w, P[i][0] - w / 2)) + 'px'; tip.style.top = (P[i][1] - tip.offsetHeight - 14 < 0 ? P[i][1] + 14 : P[i][1] - tip.offsetHeight - 14) + 'px';
    };
    const sv = el.querySelector('.plot svg'); let at = null;
    const near = e => { const x = e.clientX - sv.getBoundingClientRect().left; at = P.reduce((b, p, i) => Math.abs(p[0] - x) < Math.abs(P[b][0] - x) ? i : b, 0); chartAt(at); };
    sv.onpointermove = sv.onpointerdown = near;
    sv.onpointerleave = e => { if (e.pointerType === 'mouse') { at = null; chartAt(null); } };
    sv.onblur = () => { at = null; chartAt(null); };
    sv.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); at = at == null ? (d > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, at + d)); chartAt(at); };
  };
  addEventListener('resize', () => { if (view === 'profile' && chartAt && $('#chart').clientWidth !== drawnW) drawChart(true); });

  /* ---------- карта бросков ---------- */
  const drawMap = () => {
    $$('#mapmode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.map === ui.map));
    const L = picks(), S = spots(L), el = $('#map'); $('#mapmode').hidden = !S.length;
    if (!S.length) { el.innerHTML = `<div class="ghost sm" aria-hidden="true">${court(LINES)}</div>` + nothing('Карта пока пустая', guest ? 'Здесь нет бросков, записанных с места на площадке.' : 'Во время записи переключись с «Кнопки» на «Карта» и нажимай туда, откуда бросал.'); return; }
    const z = tally(S), pts = ui.map === 'dot', rest = L.reduce((a, s) => a + sumUp(s.ev).fga, 0) - S.length;
    el.innerHTML = `<div class="cw">${court(pts ? LINES + dots(S.slice(0, 500)) : areasSvg(z) + LINES + areaLabels(z), pts ? 'pts' : 'zn', 'Карта бросков, цифры по зонам в списке ниже')}</div>
      <p class="key">${pts ? '<span><i class="ro g-good"></i>Попал</span><span><i class="xx">×</i>Мимо</span>' : GRADE.map(([g, n]) => `<span><i class="g-${g}"></i>${n}</span>`).join('') + (Object.values(z).some(x => x[1] < FEW) ? `<span><i class="g-few"></i>Меньше ${FEW} бросков</span>` : '')}<span>${S.length} ${plural(S.length, 'бросок', 'броска', 'бросков')}</span></p>
      <div class="zl">${Object.keys(AREAS).filter(k => z[k]).map((k, i) => `<div class="zone" style="--i:${i}"><span>${AREAS[k]}</span><u><i class="g-${grade(k, z[k])}" style="width:${pct(...z[k])}%"></i></u><b>${z[k].join('/')}, ${p0(pct(...z[k]))}</b></div>`).join('')}</div>
      ${pts ? '' : '<p class="hint" style="text-align:left;margin-top:12px">Цвет учитывает дистанцию: 40% из-за дуги это хорошо, а из-под кольца плохо.</p>'}
      ${rest > 0 ? `<p class="hint" style="text-align:left;margin-top:12px">Ещё ${rest} ${plural(rest, 'бросок записан', 'броска записаны', 'бросков записаны')} кнопками, без места.</p>` : ''}`;
  };

  /* ---------- список ---------- */
  let limit = 12;
  const drawList = () => {
    const L = picks(), el = $('#list'), open = new Set($$('.rec[open]').map(x => x.dataset.id));
    if (!L.length) { el.innerHTML = nothing('Таких записей нет', 'Попробуй другой период или тип.'); return; }
    el.innerHTML = L.slice(0, limit).map(s => {
      const t = sumUp(s.ev), m = s.type === 'match', d = new Date(s.at), S = spots([s]);
      const zones = ZONES[s.type].filter(([k]) => t.z[k]).map(([k, n]) => `<div class="zone"><span>${n}</span><u><i style="width:${pct(...t.z[k])}%"></i></u><b>${t.z[k].join('/')}, ${p0(pct(...t.z[k]))}</b></div>`).join('');
      const chips = [...(m ? STATS.map(k => `${k.toUpperCase()} ${t[k]}`) : []), `Лучшая серия ${t.best}`, `${s.min} мин`];
      return `<details class="rec" data-id="${esc(s.id)}"${open.has(s.id) ? ' open' : ''}><summary><span class="d">${d.getDate()}<small>${d.toLocaleDateString('ru-RU', { month: 'short' })}</small></span>
        <span class="n">${esc(s.title || MODE[s.type])}<small>${guest ? d.toLocaleDateString('ru-RU', { weekday: 'long' }) : (s.title ? MODE[s.type] + ', ' : '') + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</small></span>
        <span class="v">${m ? `${t.pts} PTS` : `${t.fgm + t.ftm}/${t.fga + t.fta}`}<small>FG ${p0(pct(t.fgm, t.fga))}</small></span>
        <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7l5 5 5-5"/></svg></summary>
        <div class="in">${zones}${S.length ? `<div class="cw one">${court(LINES + dots(S), 'pts', 'Броски этой записи')}</div>` : ''}<div class="chips">${chips.map(c => `<span>${c}</span>`).join('')}</div>${s.note ? `<q>${esc(s.note)}</q>` : ''}${guest || s.id.startsWith('demo') ? '' : '<div class="acts"><button class="btn line" data-sh>Поделиться</button><button class="btn line" data-del>Удалить</button></div>'}</div></details>`;
    }).join('') + (L.length > limit ? `<button class="btn line wide" data-more style="margin-top:12px">Показать ещё ${Math.min(12, L.length - limit)}</button>` : '')
      + (guest && shown() && all().length < shown().m.n + shown().t.n ? `<p class="hint" style="margin-top:12px">Здесь последние ${all().length} из ${shown().m.n + shown().t.n} записей.</p>` : '');
  };
  const refilter = () => { limit = 12; store(UI, ui); drawSum(); drawChart(); drawMap(); drawList(); };
  $('#metric').onclick = e => { const m = e.target.dataset.m; if (m) { ui.m = m; store(UI, ui); drawChart(); } };
  $('#filter').onclick = e => { const f = e.target.dataset.f; if (f) { ui.f = f; refilter(); } };
  $('#period').onclick = e => { const p = e.target.dataset.p; if (p) { ui.p = p; refilter(); } };
  $('#mapmode').onclick = e => { const m = e.target.dataset.map; if (m) { ui.map = m; store(UI, ui); drawMap(); } };
  $('#profile').addEventListener('click', async e => {
    const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
    if ('demo' in d) { demo = !demo; ui.f = ui.p = 'all'; drawProfile(); }
    if ('reset' in d) { ui.f = ui.p = 'all'; refilter(); }
    if ('more' in d) { limit += 12; drawList(); }
    if ('again' in d) { hist = null; drawProfile(); }
    if (guest) return;
    const id = b.closest('.rec')?.dataset.id, s = id && sessions.find(x => x.id === id); if (!s) return;
    if ('sh' in d) openShare(s);
    if ('del' in d) {
      const who = me, t = sumUp(s.ev);
      if (!await ask('Удалить запись?', `${s.title || MODE[s.type]}, ${new Date(s.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}, ${s.type === 'match' ? `${t.pts} ${plural(t.pts, 'очко', 'очка', 'очков')}` : `${t.fgm + t.ftm} из ${t.fga + t.fta}`}. Она пропадёт из статистики и таблицы лидеров.`)) return;
      const row = $$('.rec').find(x => x.dataset.id === id);
      if (row && !calm.matches) { row.style.overflow = 'hidden'; row.animate([{ height: row.offsetHeight + 'px', opacity: 1 }, { height: 0, opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }); await new Promise(r => setTimeout(r, 290)); }
      const i = sessions.findIndex(x => x.id === id); if (i < 0 || me !== who) return;
      const [old] = sessions.splice(i, 1); dels.push(old.id); keepAll(); if (view === 'profile') drawProfile();
      toast('Запись удалена', 'Вернуть', () => {
        if (me !== who) return;
        dels = dels.filter(x => x !== old.id); sessions.push({ ...old, id: 's' + Date.now(), d: 1 }); keepAll(); if (view === 'profile') drawProfile();
      });
    }
  });

  /* ---------- файлы ---------- */
  const download = async (filename, blob) => {
    if (!window.Supa && window.claude?.use) {
      const d = await window.claude.use('downloads').catch(() => null);
      if (d) { try { await d.save({ filename, data: blob }); return true; } catch { return false; } }
    }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); return true;
  };
  $('#csv').onclick = async () => {
    const L = (sessions.length ? picks() : []).slice().sort((a, b) => a.at - b.at);
    if (!L.length) return toast(sessions.length ? 'По этим фильтрам записей нет' : 'Выгружать пока нечего');
    const q = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && isNaN(s)) s = "'" + s; return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const rate = (m, a) => a ? pct(m, a).toFixed(1).replace('.', ',') : '';
    const rows = L.map(s => { const t = sumUp(s.ev), d = new Date(s.at), m = s.type === 'match'; return [d.toLocaleDateString('ru-RU'), d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), MODE[s.type], s.title, s.min, m ? t.pts : '', ...STATS.map(k => m ? t[k] : ''), t.fgm, t.fga, rate(t.fgm, t.fga), t.m3, t.a3, rate(t.m3, t.a3), t.ftm, t.fta, rate(t.ftm, t.fta), t.best, s.note]; });
    const head = ['Дата', 'Время', 'Тип', 'Название', 'Минуты', 'PTS', ...STATS.map(k => k.toUpperCase()), 'FGM', 'FGA', 'FG%', '3PM', '3PA', '3P%', 'FTM', 'FTA', 'FT%', 'Лучшая серия', 'Заметка'];
    const ok = await download(`basketball-${me}.csv`, new Blob(['\ufeff' + [head, ...rows].map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    toast(ok ? `Выгружено записей: ${L.length}` : 'Файл не сохранён');
  };

  /* ---------- карточка для шеринга ---------- */
  let sh = null, shBlob = null, shUrl = '', shTurn = 0;
  const HF = '"Sofia Sans Extra Condensed", "Arial Narrow", Impact, sans-serif', TF = 'Inter, system-ui, sans-serif';
  const paintCard = async () => {
    const a = accts[me], c = tidy(a.card), r = makeRow(a, sessions), W = 1080, H = sh.tall ? 1920 : 1350, s = sh.kind === 'one' ? sh.s : null;
    const n = r.m.n; let cap, sub, S;
    if (s) {
      const t = sumUp(s.ev), d = new Date(s.at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
      cap = s.title || MODE[s.type]; sub = s.title ? `${MODE[s.type]}, ${d}` : d;
      S = s.type === 'match' ? [['PTS', t.pts], ['REB', t.reb], ['AST', t.ast], ['STL', t.stl], ['BLK', t.blk], ['FG%', p0(pct(t.fgm, t.fga))]]
        : [['Попаданий', t.fgm + t.ftm], ['Бросков', t.fga + t.fta], ['Серия', t.best], ['FG%', p0(pct(t.fgm, t.fga))], ['3P%', p0(pct(t.m3, t.a3))], ['FT%', p0(pct(t.ftm, t.fta))]];
    } else {
      const hi = sh.kind === 'hi'; cap = hi ? 'Career high' : 'Average'; sub = `${n} ${plural(n, 'матч', 'матча', 'матчей')}`;
      S = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['fg', 'FG%'], ['p3', '3P%'], ['ft', 'FT%']].map(([k, l]) => [l, cell(r, k, hi)]);
    }
    await Promise.all([document.fonts.load(`900 99px ${HF}`, 'АбвAbc123'), document.fonts.load(`500 30px ${TF}`, 'АбвAbc123')]).catch(() => {});
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = cv.getContext('2d');
    const txt = (t, X, Y, font, fill, al = 'left') => { x.font = font; x.fillStyle = fill; x.textAlign = al; x.fillText(t, X, Y); };
    const fit = (t, w, max, wt, f) => { let z = max; do x.font = `${wt} ${z}px ${f}`; while (x.measureText(t).width > w && (z -= 2) > 20); return z; };
    const short = (t, w, font) => { x.font = font; if (x.measureText(t).width <= w) return t; const g = [...t]; while (g.length && x.measureText(g.join('') + '…').width > w) g.pop(); return g.join('') + '…'; };
    const g = x.createRadialGradient(W * .7, H * .38, 40, W * .7, H * .38, H * .75); g.addColorStop(0, '#444'); g.addColorStop(.55, '#1f1f1f'); g.addColorStop(1, '#111'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const pt = H - 560, big = c.num || [...a.last][0].toUpperCase();
    txt(big, W / 2, H * .62, `900 ${fit(big, W * .95, H * .72, 900, HF)}px ${HF}`, 'rgba(255,255,255,.05)', 'center');
    const src = c.ph ? await getPhoto({ login: me, key: (uid || 'me') + '/' + me, card: c }, true).catch(() => null) : null;
    if (src) {
      const im = new Image(); im.src = src; await im.decode();
      const bw = 720, bh = pt - 250, k = Math.min(bw / im.naturalWidth, bh / im.naturalHeight), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
      const o = Object.assign(document.createElement('canvas'), { width: w, height: h }), y = o.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(im, 0, 0, w, h);
      const d = y.getImageData(0, 0, w, h), p = d.data;
      for (let i = 0; i < p.length; i += 4) { const v = ((p[i] * .2126 + p[i + 1] * .7152 + p[i + 2] * .0722) - 128) * 1.1 + 128; p[i] = p[i + 1] = p[i + 2] = v; }
      y.putImageData(d, 0, 0); x.drawImage(o, W - w - 24, pt - h);
      const f = x.createLinearGradient(0, 0, W, 0); f.addColorStop(.3, 'rgba(20,20,20,.6)'); f.addColorStop(.75, 'rgba(20,20,20,0)'); x.fillStyle = f; x.fillRect(0, 0, W, pt);
    }
    const ty = sh.tall ? 210 : 116;
    txt(a.first, 72, ty, `350 ${fit(a.first, 900, 54, 350, TF)}px ${TF}`, '#c4c4c1');
    const last = a.last.toUpperCase(), z = fit(last, 936, 210, 900, HF); txt(last, 68, ty + 28 + z * .74, `900 ${z}px ${HF}`, '#fff');
    let by = ty + 28 + z * .74 + 74;
    for (const [i, v] of [c.num && '#' + c.num, c.h, c.w].filter(Boolean).entries()) txt(v, 72, by + i * 54, `600 38px ${TF}`, i ? '#c4c4c1' : '#fff');
    x.fillStyle = '#ecece8'; x.beginPath(); x.roundRect(36, pt, W - 72, 524, 48); x.fill();
    txt(short(sub, 420, `500 30px ${TF}`), W - 84, pt + 78, `500 30px ${TF}`, '#5e5e5c', 'right');
    const sw = x.measureText(short(sub, 420, `500 30px ${TF}`)).width; txt(short(cap, W - 200 - sw, `900 68px ${HF}`), 84, pt + 84, `900 68px ${HF}`, '#111');
    S.forEach(([l, v], i) => { const X = 84 + (i % 3) * 312, Y = pt + 258 + (i / 3 | 0) * 188; txt(String(v), X, Y, `900 ${fit(String(v), 280, 150, 900, HF)}px ${HF}`, '#111'); txt(l, X + 2, Y + 38, `500 28px ${TF}`, '#5e5e5c'); });
    if (sh.tall && window.Supa) txt(location.host + location.pathname.replace(/\/(index\.html)?$/, ''), W / 2, 100, `500 28px ${TF}`, '#9a9a97', 'center');
    return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(), 'image/png'));
  };
  const drawShare = async () => {
    const id = ++shTurn; $('#s-one').hidden = !sh.s;
    $$('#s-kind button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === sh.kind)); $$('#s-size button').forEach(b => b.setAttribute('aria-pressed', !!b.dataset.tall === !!sh.tall));
    $('#s-go').disabled = $('#s-save').disabled = true; $('#s-err').textContent = '';
    try {
      const b = await paintCard(); if (id !== shTurn) return;
      shBlob = b; URL.revokeObjectURL(shUrl); shUrl = URL.createObjectURL(b); const im = $('#s-img'); im.src = shUrl; im.hidden = false; bump(im);
      let can = false; try { can = !!navigator.canShare?.({ files: [new File([b], 'card.png', { type: 'image/png' })] }); } catch {}
      $('#s-go').hidden = !can; $('#s-go').disabled = $('#s-save').disabled = false;
    } catch { if (id === shTurn) $('#s-err').textContent = 'Не получилось нарисовать карточку, попробуй ещё раз.'; }
  };
  const openShare = s => { sh = { s: s || null, kind: s ? 'one' : 'avg', tall: false }; $('#s-img').hidden = true; $('#share').showModal(); drawShare(); };
  document.addEventListener('click', e => { if (e.target.closest('[data-share]') && me) openShare(); });
  $('#s-kind').onclick = e => { if (e.target.dataset.k) { sh.kind = e.target.dataset.k; drawShare(); } };
  $('#s-size').onclick = e => { if (e.target.tagName === 'BUTTON') { sh.tall = !!e.target.dataset.tall; drawShare(); } };
  $('#s-save').onclick = async () => { if (!await download(`basketball-${me}.png`, shBlob)) $('#s-err').textContent = 'Картинка не сохранена.'; };
  $('#s-go').onclick = async () => {
    try { await navigator.share({ files: [new File([shBlob], `basketball-${me}.png`, { type: 'image/png' })] }); }
    catch (e) { if (e.name !== 'AbortError') $('#s-err').textContent = 'Поделиться не вышло. Скачай картинку и отправь сам.'; }
  };
  $('#s-no').onclick = () => $('#share').close();
  $('#share').addEventListener('click', e => { if (e.target.id === 'share') e.target.close(); });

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
        .map(s => ({ id: String(s.id), type: s.type, title: String(s.title || ''), note: String(s.note || ''), at: s.at, ms: Number(s.ms) || 0, min: Number(s.min) || 0, ev: s.ev, ...(s.xy && typeof s.xy === 'object' ? { xy: Object.fromEntries(Object.entries(s.xy).filter(([i, p]) => s.ev[i] && Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) } : {}), d: 1 }));
      sessions.push(...add); keepAll(); p.value = ''; p.hidden = true; drawProfile(); toast(`Добавлено записей: ${add.length}`);
    } catch { toast('Не получилось прочитать копию'); }
  };

  drawCard();
  show(location.hash.slice(1));
  connect();
}
