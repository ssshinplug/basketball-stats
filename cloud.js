// Связь с Supabase. Даёт app.js базу с простыми методами: doc().get/set/update/delete и collection().onSnapshot.
{
  const { url, key } = window.HOOP_CONFIG || {};
  if (url && key && window.supabase) {
    const sb = window.supabase.createClient(url, key);
    // Supabase требует почту, поэтому логин превращается в служебный адрес. Писем на него никто не шлёт.
    const mail = login => `${login}@ssshinplug.github.io`;
    const ask = async q => {
      const { data, error, status } = await q;
      if (error) throw { code: !status || status >= 500 || status === 429 || status === 401 ? 'unavailable' : 'invalid_argument', message: error.message };
      return data;
    };
    const meta = { fromCache: false };
    const snap = (id, data) => ({ id, exists: data !== undefined, data: () => data, metadata: meta });
    let writes = 0;
    // Загружает сразу, потом каждые every мс и при возвращении на вкладку
    const watch = (fetch, next, every) => {
      let off = false, timer;
      const run = async () => {
        clearTimeout(timer);
        const w = writes;
        try { const docs = await fetch(); if (off) return; if (w === writes) next({ docs, metadata: meta }); else return void (timer = setTimeout(run, 400)); }
        catch (e) { console.warn('Supabase:', e.message || e); }
        if (!off) timer = setTimeout(run, every);
      };
      const wake = () => { if (!document.hidden) run(); };
      document.addEventListener('visibilitychange', wake); run();
      return () => { off = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
    };
    const write = async q => { writes++; try { return await ask(q); } finally { writes++; } };

    const players = {
      onSnapshot: next => watch(async () => (await ask(sb.from('profiles').select('id,login,first,last,m:row->m,t:row->t,hi:row->hi,card:row->card').limit(1000)))
        .map(({ id, ...p }) => snap(id, { accts: { [p.login]: p } })), next, 30000),
    };
    const sessions = {
      onSnapshot: next => watch(async () => {
        const all = [];
        for (let i = 0; ; i += 1000) { const part = await ask(sb.from('sessions').select('id,data').order('id').range(i, i + 999)); all.push(...part); if (part.length < 1000) break; }
        return all.map(s => snap(s.id, s.data));
      }, next, 60000),
      doc: id => ({
        set: data => write(sb.from('sessions').upsert({ id, data })),
        delete: () => write(sb.from('sessions').delete().eq('id', id)),
      }),
    };
    const db = {
      collection: () => players,
      doc: path => {
        const [root, id] = path.split('/');
        if (root !== 'players') return { get: async () => snap(path, {}), collection: () => sessions };
        const save = d => ask(sb.from('profiles').update({ row: Object.values(d.accts)[0], updated_at: new Date().toISOString() }).eq('id', id));
        return {
          get: async () => { const [p] = await ask(sb.from('profiles').select('login,row').eq('id', id)); return snap(id, p ? { accts: p.row ? { [p.login]: p.row } : {} } : undefined); },
          set: save, update: save,
        };
      },
    };

    const player = async user => {
      const [p] = await ask(sb.from('profiles').select('login,first,last').eq('id', user.id));
      if (!p) throw { say: 'Профиль не найден: проверь, что setup.sql выполнен' };
      return { id: user.id, ...p };
    };
    const TEXT = {
      user_already_exists: 'Такой логин уже занят', invalid_credentials: 'Неверный логин или пароль', weak_password: 'Пароль слишком простой, придумай сложнее',
      over_request_rate_limit: 'Слишком много попыток, подожди немного', signup_disabled: 'Регистрация выключена в Supabase', email_provider_disabled: 'Включи вход по Email в Supabase',
      email_not_confirmed: 'Выключи Confirm email в настройках Supabase', over_email_send_rate_limit: 'Выключи Confirm email в настройках Supabase',
    };
    const check = ({ data, error }) => {
      if (error) throw { say: TEXT[error.code] || 'Не получилось, проверь интернет и попробуй ещё раз' };
      if (!data.session) throw { say: TEXT.email_not_confirmed };
      return data.user;
    };
    window.Supa = {
      db,
      signUp: async (login, first, last, password) => player(check(await sb.auth.signUp({ email: mail(login), password, options: { data: { first, last } } }))),
      signIn: async (login, password) => player(check(await sb.auth.signInWithPassword({ email: mail(login), password }))),
      photo: async id => (await ask(sb.from('profiles').select('photo').eq('id', id)))[0]?.photo,
      // история бросков для открытого профиля, в общий список она не входит
      log: async id => (await ask(sb.from('profiles').select('log:row->log').eq('id', id)))[0]?.log,
      savePhoto: (id, photo) => write(sb.from('profiles').update({ photo }).eq('id', id)),
      signOut: () => sb.auth.signOut({ scope: 'local' }),
      // кто вошёл: id и логин из сохранённой сессии, работает и без сети
      current: async () => { const { data } = await sb.auth.getSession(); const u = data.session?.user; return u ? { id: u.id, login: u.email.split('@')[0], first: u.user_metadata.first, last: u.user_metadata.last } : null; },
    };
  }
}
