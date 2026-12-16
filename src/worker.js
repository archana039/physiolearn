// PhysioLearn AI server: accounts, private storage, files, and the AI connection.
// Secrets live in Cloudflare, never in the page. The AI uses free services unless the admin switches to a paid one.
const DAY = 864e5, SESSION = 30 * DAY;
const PRICE = { // US dollars per million tokens: [input, output]. Haiku costs more above 100,000 input tokens.
  'claude-haiku-5-5': [0.1, 0.5, 0.5, 2.5], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20] };
const SEARCH_USD = 0.01;
const DEFAULTS = { class_code: '', daily_usd: '0.10', month_usd: '10', quality: 'economy', inr: '93', signups: '2', ai_on: '1', web_on: '1', ai_note: '', mode: 'professor', off: '[]', provider: 'free', fair: '60', voice_on: '1', vlang: 'en', rate: '1' };
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'student',blocked INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,seen INTEGER,reset_hash TEXT,reset_exp INTEGER,reset_ask INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,uid TEXT NOT NULL,exp INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sess_uid ON sessions(uid)`,
  `CREATE TABLE IF NOT EXISTS docs(uid TEXT NOT NULL,coll TEXT NOT NULL,id TEXT NOT NULL,body TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(uid,coll,id)) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,uid TEXT NOT NULL,type TEXT NOT NULL,size INTEGER NOT NULL,at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS files_uid ON files(uid)`,
  `CREATE TABLE IF NOT EXISTS usage(day TEXT NOT NULL,uid TEXT NOT NULL,usd REAL NOT NULL DEFAULT 0,calls INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,uid)) WITHOUT ROWID`,
  `CREATE INDEX IF NOT EXISTS docs_prog ON docs(uid) WHERE coll='prog'`,
  `CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,kind TEXT NOT NULL,subject TEXT NOT NULL,course TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,n INTEGER NOT NULL DEFAULT 0,pub INTEGER NOT NULL DEFAULT 0,ord INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS results(id TEXT PRIMARY KEY,uid TEXT NOT NULL,item TEXT NOT NULL,score INTEGER NOT NULL,total INTEGER NOT NULL,at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS res_uid ON results(uid,item)`,
  `CREATE INDEX IF NOT EXISTS res_item ON results(item)`,
  `CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cache(k TEXT PRIMARY KEY,v TEXT NOT NULL,at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tries(k TEXT PRIMARY KEY,n INTEGER NOT NULL,until INTEGER NOT NULL)`];
let ready;
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const rand = (n = 24) => hex(crypto.getRandomValues(new Uint8Array(n)));
const same = async (a, b) => { const [x, y] = await Promise.all([sha('c' + a), sha('c' + b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i); return d === 0; };
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10); // the day changes at midnight in India
class Fail extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const json = (v, status = 200, headers = {}) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const cookie = (v, age) => `pl=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

export default {
  async fetch(req, env, ctx) {
    try {
      ready ||= env.DB.batch(SCHEMA.map(s => env.DB.prepare(s))).catch(e => { ready = null; throw e; });
      await ready;
      return await route(req, env, ctx);
    } catch (e) {
      if (e instanceof Fail) return json({ error: e.code, message: e.message }, e.status);
      console.error(e?.stack || e);
      return json({ error: 'server', message: 'Something went wrong on the server. Please try again.' }, 500);
    }
  }
};

const q = (env, sql, ...a) => env.DB.prepare(sql).bind(...a);
async function settings(env) { const r = await q(env, 'SELECT k,v FROM settings').all(); return { ...DEFAULTS, ...Object.fromEntries(r.results.map(x => [x.k, x.v])) }; }
async function body(req, max = 4e5) {
  if (+req.headers.get('content-length') > max) throw new Fail(413, 'too_large', 'That is too large.');
  const t = await req.text(); if (t.length > max) throw new Fail(413, 'too_large', 'That is too large.');
  try { const v = JSON.parse(t); if (v && typeof v === 'object') return v; } catch { /* below */ }
  throw new Fail(400, 'bad_request', 'The request was not understood.');
}
async function who(req, env) {
  const t = (req.headers.get('cookie') || '').match(/(?:^|;\s*)pl=([a-f0-9]{48,64})/)?.[1]; if (!t) return null;
  const sid = await sha(t);
  const u = await q(env, 'SELECT u.id,u.email,u.name,u.role,u.blocked,u.seen,s.exp FROM sessions s JOIN users u ON u.id=s.uid WHERE s.id=?', sid).first();
  if (!u || u.exp < Date.now() || u.blocked) return null;
  u.sid = sid; return u;
}

async function route(req, env, ctx) {
  const url = new URL(req.url), p = url.pathname, m = req.method;
  if (p.startsWith('/_blob/')) return blob(req, env, p.slice(7));
  if (!p.startsWith('/api/')) return env.ASSETS.fetch(req);
  // changes must come from our own page
  if (m !== 'GET' && (req.headers.get('x-pl') !== '1' || (req.headers.get('origin') && req.headers.get('origin') !== url.origin))) throw new Fail(403, 'forbidden', 'This request did not come from the app.');
  const a = p.slice(5).split('/');
  if (a[0] === 'signup' && m === 'POST') return signup(req, env);
  if (a[0] === 'login' && m === 'POST') return login(req, env);
  if (a[0] === 'reset' && m === 'POST') return reset(req, env);
  if (a[0] === 'forgot' && m === 'POST') return forgot(req, env, ctx);
  const u = await who(req, env);
  if (a[0] === 'me' && m === 'GET') {
    const S = await settings(env); if (!u) return json({ user: null, provider: S.provider, signups: S.signups, mail: !!(env.BREVO_API_KEY && env.MAIL_FROM), first: !(await q(env, "SELECT 1 FROM users WHERE role='admin' LIMIT 1").first()) });
    if (!u.seen || Date.now() - u.seen > 36e5) ctx.waitUntil(q(env, 'UPDATE users SET seen=? WHERE id=?', Date.now(), u.id).run());
    const free = S.provider !== 'claude'; // everyone gets the same answer here: the owner has no extra learning features
    return json({ user: pub(u), ai: S.ai_on === '1' && (free ? hasFree(env) : !!env.ANTHROPIC_API_KEY), provider: S.provider, web: !free && S.web_on === '1', yt: !!env.YOUTUBE_API_KEY && S.web_on === '1', hear: S.voice_on === '1' && hasCf(env), voice: S.voice_on === '1', vlang: S.vlang, rate: +S.rate, files: !!store(env), mode: S.mode, off: JSON.parse(S.off) });
  }
  if (!u) throw new Fail(401, 'login', 'Please log in.');
  switch (a[0]) {
    case 'logout': await q(env, 'DELETE FROM sessions WHERE id=?', u.sid).run(); return json({ ok: 1 }, 200, { 'set-cookie': cookie('', 0) });
    case 'password': return password(req, env, u);
    case 'account': if (m === 'DELETE') return bye(req, env, u, ctx); if (m === 'PUT') { const b = await body(req); const n = clean(b.name, 60); if (!n) throw new Fail(400, 'name', 'Enter a name.'); await q(env, 'UPDATE users SET name=? WHERE id=?', n, u.id).run(); return json({ ok: 1 }); } break;
    case 'db': return docs(req, env, u, a.slice(1), url);
    case 'files': return files(req, env, u, a[1]);
    case 'ai': if (m === 'POST') return ai(req, env, u, ctx); break;
    case 'learn': return learn(req, env, u, a[1]);
    case 'hear': if (m === 'POST') return hear(req, env, u, ctx); break;
    case 'videos': return videos(req, env, u, url);
    case 'usage': return json(await allowance(env, u, await settings(env)));
    case 'admin': if (u.role !== 'admin') throw new Fail(403, 'forbidden', 'Only the admin can open this.'); return admin(req, env, u, a.slice(1), ctx);
  }
  throw new Fail(404, 'not_found', 'Not found.');
}
const pub = u => ({ id: u.id, email: u.email, name: u.name, role: u.role });
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
// an account is an email address or a mobile number (10 digits are taken as Indian)
const mail = s => { const e = String(s ?? '').trim().toLowerCase(), d = e.replace(/[\s()-]/g, ''); if (/^\+?\d{10,15}$/.test(d)) return d[0] === '+' ? d : d.length === 10 ? '+91' + d : d.length === 11 && d[0] === '0' ? '+91' + d.slice(1) : '+' + d; if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e) || e.length > 120) throw new Fail(400, 'email', 'Enter a valid email address or mobile number.'); return e; };
// The browser turns the password into a strong 64-character key first, so the password itself is never sent or stored.
const key = s => { if (!/^[a-f0-9]{64}$/.test(String(s))) throw new Fail(400, 'password', 'The password could not be read.'); return s; };

async function slow(env, req, name, max = 8) {
  const k = (name + '|' + (req.headers.get('cf-connecting-ip') || '')).slice(0, 200), now = Date.now();
  const r = await q(env, 'SELECT n,until FROM tries WHERE k=?', k).first();
  if (r && r.until > now && r.n >= max) throw new Fail(429, 'slow', 'Too many tries. Wait 15 minutes, then try again.');
  return { bad: () => q(env, 'INSERT INTO tries(k,n,until) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN until<?3 THEN 1 ELSE n+1 END,until=?2', k, now + 9e5, now).run(), good: () => q(env, 'DELETE FROM tries WHERE k=? OR until<?', k, now - DAY).run() };
}
async function start(env, uid) { const t = rand(); await env.DB.batch([q(env, 'INSERT INTO sessions(id,uid,exp) VALUES(?,?,?)', await sha(t), uid, Date.now() + SESSION), q(env, 'DELETE FROM sessions WHERE exp<?', Date.now())]); return cookie(t, SESSION / 1000); }

async function signup(req, env) {
  const b = await body(req), email = mail(b.email), name = clean(b.name, 60), code = String(b.code ?? '').trim(); key(b.key);
  if (!name) throw new Fail(400, 'name', 'Enter your name.');
  const gate = await slow(env, req, 'signup', 12), S = await settings(env);
  const hasAdmin = await q(env, "SELECT 1 FROM users WHERE role='admin' LIMIT 1").first();
  const boss = !hasAdmin && env.ADMIN_CODE && env.ADMIN_CODE.length >= 12 && await same(code, env.ADMIN_CODE);
  if (!boss) {
    if (!hasAdmin) { await gate.bad(); throw new Fail(403, 'code', env.ADMIN_CODE?.length >= 12 ? 'The site is not set up yet. Its owner must create the first account with the admin code.' : 'The site is not set up yet: ADMIN_CODE is missing or shorter than 12 characters.'); }
    if (S.signups === '0') throw new Fail(403, 'closed', 'New accounts are closed right now. Ask your teacher.');
    if (S.signups !== '2' && (!S.class_code || !await same(code.toUpperCase(), S.class_code))) { await gate.bad(); throw new Fail(403, 'code', 'That class code is not right. Ask your teacher for it.'); }
    const many = await slow(env, req, 'new', 40); await many.bad(); // at most 40 new accounts from one connection in 15 minutes
  }
  const salt = rand(16), id = rand(12);
  try { await q(env, 'INSERT INTO users(id,email,name,salt,hash,role,created,seen) VALUES(?,?,?,?,?,?,?,?)', id, email, name, salt, await sha(salt + b.key), boss ? 'admin' : 'student', Date.now(), Date.now()).run(); }
  catch (e) { if (/UNIQUE/i.test(e.message)) { await gate.bad(); throw new Fail(409, 'exists', 'This email or mobile number already has an account. Log in instead.'); } throw e; }
  if (boss) await put(env, { class_code: 'PHYSIO-' + rand(3).toUpperCase() });
  return json({ user: pub({ id, email, name, role: boss ? 'admin' : 'student' }) }, 200, { 'set-cookie': await start(env, id) });
}
const put = (env, o) => env.DB.batch(Object.entries(o).map(([k, v]) => q(env, 'INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, String(v))));
async function login(req, env) {
  const b = await body(req), email = mail(b.email); key(b.key); const gate = await slow(env, req, 'login|' + email);
  const u = await q(env, 'SELECT * FROM users WHERE email=?', email).first();
  if (!u || !await same(await sha(u.salt + b.key), u.hash)) { await gate.bad(); throw new Fail(401, 'wrong', 'Those details are not right. Check your email or mobile number and password.'); }
  if (u.blocked) throw new Fail(403, 'blocked', 'This account has been paused. Ask your teacher.');
  await gate.good(); return json({ user: pub(u) }, 200, { 'set-cookie': await start(env, u.id) });
}
async function setKey(env, uid, k, keep) { const salt = rand(16); await env.DB.batch([q(env, 'UPDATE users SET salt=?,hash=?,reset_hash=NULL,reset_exp=NULL,reset_ask=NULL WHERE id=?', salt, await sha(salt + k), uid), q(env, 'DELETE FROM sessions WHERE uid=? AND id<>?', uid, keep || '')]); }
// Forgotten password: emailed if an email service is connected, otherwise the admin sees the request. The answer never says whether an account exists.
async function forgot(req, env, ctx) {
  const b = await body(req), id = mail(b.email), gate = await slow(env, req, 'forgot', 8); await gate.bad();
  const byMail = !!(env.BREVO_API_KEY && env.MAIL_FROM) && id.includes('@');
  ctx.waitUntil((async () => {
    const u = await q(env, 'SELECT id,name,reset_ask FROM users WHERE email=?', id).first(); if (!u || (u.reset_ask && Date.now() - u.reset_ask < 6e4)) return;
    if (!byMail) { await q(env, 'UPDATE users SET reset_ask=? WHERE id=?', Date.now(), u.id).run(); return; }
    const c = rand(4).toUpperCase(); await q(env, 'UPDATE users SET reset_hash=?,reset_exp=?,reset_ask=? WHERE id=?', await sha(c), Date.now() + 36e5, Date.now(), u.id).run();
    const r = await fetch(env.BREVO_BASE || 'https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ sender: { email: env.MAIL_FROM, name: 'PhysioLearn AI' }, to: [{ email: id }], subject: 'Your PhysioLearn reset code', textContent: `Hello ${u.name},\n\nYour password reset code is ${c}\n\nEnter it in PhysioLearn within one hour. If you did not ask for this, ignore this email.` }) });
    if (!r.ok) console.error('mail', r.status, (await r.text()).slice(0, 300));
  })());
  return json({ ok: 1, by: byMail ? 'mail' : 'admin' });
}
async function reset(req, env) {
  const b = await body(req), email = mail(b.email); key(b.key); const gate = await slow(env, req, 'reset|' + email, 6);
  const u = await q(env, 'SELECT * FROM users WHERE email=?', email).first();
  if (!u?.reset_hash || u.reset_exp < Date.now() || !await same(await sha(String(b.code ?? '').trim().toUpperCase()), u.reset_hash)) { await gate.bad(); throw new Fail(403, 'code', 'That reset code is wrong or has expired. Ask your teacher for a new one.'); }
  await setKey(env, u.id, b.key); await gate.good(); return json({ ok: 1 });
}
async function password(req, env, u) {
  const b = await body(req); key(b.key); key(b.old); const gate = await slow(env, req, 'pw|' + u.id), r = await q(env, 'SELECT salt,hash FROM users WHERE id=?', u.id).first();
  if (!await same(await sha(r.salt + b.old), r.hash)) { await gate.bad(); throw new Fail(403, 'wrong', 'Your current password is not right.'); }
  await setKey(env, u.id, b.key, u.sid); return json({ ok: 1 });
}
async function wipe(env, uid) {
  if (store(env)) for (;;) { const r = await q(env, 'SELECT id FROM files WHERE uid=? LIMIT 100', uid).all(); if (!r.results.length) break; await store(env).delete(r.results.map(x => uid + '/' + x.id)); await env.DB.batch(r.results.map(x => q(env, 'DELETE FROM files WHERE id=?', x.id))); }
  await env.DB.batch([q(env, "INSERT INTO usage(day,uid,usd,calls) SELECT day,'deleted',usd,calls FROM usage WHERE uid=? ON CONFLICT(day,uid) DO UPDATE SET usd=usd+excluded.usd,calls=calls+excluded.calls", uid), ...['docs', 'files', 'sessions', 'results', 'usage'].map(t => q(env, `DELETE FROM ${t} WHERE uid=?`, uid))].concat(q(env, 'DELETE FROM users WHERE id=?', uid)));
}
async function bye(req, env, u) {
  if (u.role === 'admin') throw new Fail(403, 'admin', 'The admin account cannot be deleted from here.');
  const b = await body(req), r = await q(env, 'SELECT salt,hash FROM users WHERE id=?', u.id).first(), gate = await slow(env, req, 'pw|' + u.id);
  if (!await same(await sha(r.salt + key(b.key)), r.hash)) { await gate.bad(); throw new Fail(403, 'wrong', 'Your password is not right.'); }
  await wipe(env, u.id); return json({ ok: 1 }, 200, { 'set-cookie': cookie('', 0) });
}

// Each student's own documents. The student id always comes from the login, never from the request.
async function docs(req, env, u, [coll, id], url) {
  if (!/^[a-z]{2,12}$/.test(coll || '')) throw new Fail(400, 'bad_request', 'Bad collection.');
  if (id === undefined) {
    if (req.method !== 'GET') throw new Fail(405, 'bad_request', 'Not allowed.');
    const n = Math.min(+url.searchParams.get('limit') || 1000, 1000), off = Math.max(0, +url.searchParams.get('from') || 0), desc = url.searchParams.get('recent') ? 'updated DESC' : 'id';
    const r = await q(env, `SELECT id,body FROM docs WHERE uid=? AND coll=? ORDER BY ${desc} LIMIT ? OFFSET ?`, u.id, coll, n, off).all();
    return new Response('[' + r.results.map(x => `{"id":${JSON.stringify(x.id)},"data":${x.body}}`).join(',') + ']', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  if (!/^[\w.~:@+-]{1,120}$/.test(id)) throw new Fail(400, 'bad_request', 'Bad id.');
  if (req.method === 'GET') { const r = await q(env, 'SELECT body FROM docs WHERE uid=? AND coll=? AND id=?', u.id, coll, id).first(); return new Response(r ? r.body : 'null', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }); }
  if (req.method === 'DELETE') { await q(env, 'DELETE FROM docs WHERE uid=? AND coll=? AND id=?', u.id, coll, id).run(); return json({ ok: 1 }); }
  if (req.method !== 'PUT') throw new Fail(405, 'bad_request', 'Not allowed.');
  const t = await req.text(); if (t.length > 8e5) throw new Fail(413, 'invalid_argument', 'That item is too large to save.');
  let v; try { v = JSON.parse(t); } catch { /* below */ } if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Fail(400, 'invalid_argument', 'That could not be saved.');
  if (Math.random() < .05) { const c = await q(env, 'SELECT COUNT(*) n FROM docs WHERE uid=?', u.id).first(); if (c.n > 12000) throw new Fail(507, 'quota_exceeded', 'Your storage is full.'); }
  await q(env, 'INSERT INTO docs(uid,coll,id,body,updated) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(uid,coll,id) DO UPDATE SET body=excluded.body,updated=excluded.updated', u.id, coll, id, JSON.stringify(v), Date.now()).run();
  return json({ ok: 1 });
}

const OWN = ['application/pdf', 'video/mp4', 'video/webm'], TYPES = [...OWN, 'image/jpeg', 'image/png', 'image/webp', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'], MAXFILE = 24 * 1048576;
// Files live in Workers KV (1 GB free, no card). If an R2 bucket is connected as FILES, that is used instead (10 GB free, may ask for a card).
// Both are kept below the free amount, so storage never costs money.
const space = env => env.FILES ? { site: 9 * 1073741824, user: 500 * 1048576 } : { site: 950 * 1048576, user: 200 * 1048576 };
const kvStore = kv => ({
  async put(k, body, o) { let n = 0; const count = new TransformStream({ transform(c, ctl) { n += c.byteLength; if (n > MAXFILE) ctl.error(new Error('too large')); else ctl.enqueue(c); } }); try { await kv.put(k, body.pipeThrough(count), { metadata: { type: o.httpMetadata.contentType } }); } catch (e) { if (n > MAXFILE) return null; console.error('kv', e.message); throw new Fail(507, 'quota_or_state', 'File storage is full or has reached its free limit for today.'); } return { size: n }; },
  async delete(k) { for (const x of [].concat(k)) await kv.delete(x); },
});
const store = env => env.FILES || (env.STORE ? kvStore(env.STORE) : null);
async function files(req, env, u, id) {
  const F = store(env), lim = space(env); if (!F) throw new Fail(503, 'capability_disabled', 'File storage is not switched on for this site.');
  if (req.method === 'DELETE') { if (!/^[a-f0-9]{32}$/.test(id || '')) throw new Fail(400, 'bad_request', 'Bad file.'); const r = await q(env, 'DELETE FROM files WHERE id=? AND uid=?', id, u.id).run(); if (r.meta.changes) await F.delete(u.id + '/' + id); return json({ deleted: !!r.meta.changes }); }
  if (req.method !== 'POST') throw new Fail(405, 'bad_request', 'Not allowed.');
  const share = u.role === 'admin' && id === 'shared', own = share ? 'shared' : u.id;
  if (!share && JSON.parse((await settings(env)).off).includes('library')) throw new Fail(403, 'forbidden', 'Uploads are switched off on this site.');
  const type = (req.headers.get('content-type') || '').split(';')[0], size = +req.headers.get('content-length');
  if (!(share ? TYPES : OWN).includes(type)) throw new Fail(415, 'unsupported_type', share ? 'Use a PDF, Word (.docx), PowerPoint (.pptx), picture (JPG, PNG, WebP) or video (MP4, WebM).' : 'Only PDF, MP4 and WebM files can be stored.');
  if (!size || size > MAXFILE) throw new Fail(413, 'too_large', 'That file is over 24 MB.');
  const s = await q(env, 'SELECT COALESCE(SUM(size),0) n FROM files WHERE uid=?', own).first(); if (s.n + size > (share ? 4 : 1) * lim.user) throw new Fail(507, 'quota_or_state', `Your ${lim.user / 1048576} MB of file space is full. Delete an old book first.`);
  const all = await q(env, 'SELECT COALESCE(SUM(size),0) n FROM files').first(); if (all.n + size > lim.site) throw new Fail(507, 'quota_or_state', 'The site\'s free file space is full. Tell the site owner.');
  const fid = rand(16); const o = await F.put(own + '/' + fid, req.body, { httpMetadata: { contentType: type } });
  if (!o || o.size > MAXFILE) { await F.delete(own + '/' + fid); throw new Fail(413, 'too_large', 'That file is over 24 MB.'); }
  await q(env, 'INSERT INTO files(id,uid,type,size,at) VALUES(?,?,?,?,?)', fid, own, type, o.size, Date.now()).run();
  return json({ id: fid, url: '/_blob/' + fid, sizeBytes: o.size, contentType: type });
}
async function blob(req, env, id) {
  const u = await who(req, env); if (!u) return new Response('Please log in', { status: 401 });
  if (!store(env) || !/^[a-f0-9]{32}$/.test(id) || req.method !== 'GET') return new Response('Not found', { status: 404 });
  const f = await q(env, "SELECT uid,type,size FROM files WHERE id=? AND uid IN (?,'shared')", id, u.id).first(); if (!f) return new Response('Not found', { status: 404 });
  if (!env.FILES) { const h = new Headers({ 'cache-control': 'private, max-age=86400', etag: `"${id}"`, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'content-type': TYPES.includes(f.type) ? f.type : 'application/octet-stream' });
    if (req.headers.get('if-none-match') === `"${id}"`) return new Response(null, { status: 304, headers: h });
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || ''), d = await env.STORE.get(f.uid + '/' + id, m ? 'arrayBuffer' : 'stream'); if (!d) return new Response('Not found', { status: 404 });
    if (!m || (!m[1] && !m[2])) { h.set('content-length', String(f.size)); return new Response(d, { headers: h }); }
    const st = m[1] ? +m[1] : Math.max(0, f.size - m[2]), en = m[1] && m[2] ? Math.min(+m[2], f.size - 1) : f.size - 1; if (st > en) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${f.size}` } });
    h.set('content-range', `bytes ${st}-${en}/${f.size}`); return new Response(d.slice(st, en + 1), { status: 206, headers: h }); }
  const o = await env.FILES.get(f.uid + '/' + id, { range: req.headers, onlyIf: req.headers }); if (!o) return new Response('Not found', { status: 404 });
  const h = new Headers({ 'cache-control': 'private, max-age=86400', etag: o.httpEtag, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" });
  const ty = o.httpMetadata?.contentType; h.set('content-type', TYPES.includes(ty) ? ty : 'application/octet-stream');
  if (!o.body) return new Response(null, { status: 304, headers: h });
  if (o.range && req.headers.get('range')) { const st = o.range.offset ?? Math.max(0, o.size - (o.range.suffix || 0)), len = o.range.length ?? o.size - st; h.set('content-range', `bytes ${st}-${st + len - 1}/${o.size}`); h.set('content-length', String(len)); return new Response(o.body, { status: 206, headers: h }); }
  h.set('content-length', String(o.size)); return new Response(o.body, { headers: h });
}

// AI. Free mode uses Google's free Gemini models, then Cloudflare's free daily AI. Paid mode (Claude) only runs if the admin chose it.
const hasCf = env => !!(env.AI || env.CF_MOCK), hasFree = env => !!env.GEMINI_API_KEY || hasCf(env);
const GEMINI = env => (env.GEMINI_MODELS || 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash,gemini-3.6-flash').split(',').map(x => x.trim()).filter(Boolean);
const CFM = env => (env.CF_MODELS || '@cf/google/gemma-4-26b-a4b-it,@cf/zai-org/glm-4.7-flash').split(',').map(x => x.trim()).filter(Boolean);
const rest = new Map(); // models that have used up their free allowance, and when to try them again
const cf = async (env, model, input) => { if (env.AI) return env.AI.run(model, input); const r = await fetch(env.CF_MOCK, { method: 'POST', body: JSON.stringify({ model, input }) }); if (!r.ok) throw new Error(await r.text()); return input.stream ? r.body : r.json(); };
async function allowance(env, u, S) {
  const d = today(), r = await env.DB.batch([q(env, 'SELECT usd,calls FROM usage WHERE day=? AND uid=?', d, u.id), q(env, 'SELECT COALESCE(SUM(usd),0) usd FROM usage WHERE day>=?', d.slice(0, 8) + '01')]);
  const mine = r[0].results[0] || { usd: 0, calls: 0 }, all = r[1].results[0].usd, fair = +S.fair;
  if (S.provider !== 'claude') return { free: 1, calls: mine.calls, fair, usedPct: fair ? Math.min(100, Math.round(100 * mine.calls / fair)) : 0, day: fair > 0 && mine.calls >= fair, month: false };
  return { usedPct: Math.min(100, Math.round(100 * mine.usd / (+S.daily_usd || .0001))), calls: mine.calls, day: mine.usd >= +S.daily_usd, month: all >= +S.month_usd };
}
const count = (env, u) => q(env, 'INSERT INTO usage(day,uid,usd,calls) VALUES(?1,?2,0,1) ON CONFLICT(day,uid) DO UPDATE SET calls=calls+1', today(), u.id).run();
const sse = (stream, kind) => new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-ai': kind } });
async function ai(req, env, u, ctx) {
  const b = await body(req, 9e6), S = await settings(env), free = S.provider !== 'claude';
  if (S.ai_on !== '1') throw new Fail(403, 'ai_off', 'The AI is switched off for now.');
  if (free ? !hasFree(env) : !env.ANTHROPIC_API_KEY) throw new Fail(503, 'sampling_disabled', 'The AI is not set up on this site yet.');
  const al = await allowance(env, u, S);
  if (al.month) throw new Fail(429, 'month_limit', 'The AI budget for this month is finished.');
  if (al.day) throw new Fail(429, 'day_limit', 'You have used your share of AI for today. It starts again at midnight.');
  const turns = (Array.isArray(b.messages) ? b.messages : []).slice(-40).map(t => ({ role: t?.role === 'assistant' ? 'assistant' : 'user', content: String(t?.content ?? '') })).filter(t => t.content.trim());
  if (!turns.length || turns.at(-1).role !== 'user') throw new Fail(400, 'invalid_request', 'Nothing was asked.');
  if (turns.reduce((n, t) => n + t.content.length, 0) > 260000) throw new Fail(413, 'prompt_too_large', 'That was too much text at once.');
  const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 4).filter(i => /^image\/(jpeg|png|webp)$/.test(i?.type) && /^[A-Za-z0-9+/=]+$/.test(i?.data || ''));
  if (free) return freeAi(env, u, ctx, S, b, turns, imgs);
  if (imgs.length) { const t = turns.at(-1); t.content = [...imgs.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.type, data: i.data } })), { type: 'text', text: t.content }]; }
  const tier = ['quick', 'complex'].includes(b.tier) ? b.tier : 'default', small = 'claude-haiku-5-5', big = 'claude-sonnet-5-5';
  const model = tier === 'quick' ? small : tier === 'complex' ? big : S.quality === 'best' ? big : small;
  const ask = { model, max_tokens: tier === 'quick' ? 3000 : tier === 'complex' ? 20000 : 12000, stream: true, messages: turns, output_config: { effort: tier === 'quick' || b.effort === 'low' ? 'low' : 'medium' } };
  if (S.ai_note) ask.system = 'Standing instructions from the teacher who runs this study site. Follow them unless they conflict with accuracy or safety:\n' + S.ai_note;
  if (b.webSearch === true && S.web_on === '1') ask.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }];
  const ctl = new AbortController(); const call = a => fetch((env.ANTHROPIC_BASE || 'https://api.anthropic.com') + '/v1/messages', { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(a) });
  let r = await call(ask);
  if (r.status === 400) { const t = await r.text(); if (ask.tools && /web.?search/i.test(t)) { delete ask.tools; const z = turns.at(-1), note = '\n\n(Web search is not available right now. Do not say or imply that you searched, and do not give links.)'; if (typeof z.content === 'string') z.content += note; else z.content.at(-1).text += note; r = await call(ask); } else if (/effort|output_config/i.test(t)) { delete ask.output_config; r = await call(ask); } else { console.error('ai 400', t.slice(0, 500)); throw new Fail(400, 'invalid_request', 'The AI could not accept that request.'); } }
  if (!r.ok) { const t = (await r.text()).slice(0, 500); console.error('ai', r.status, t); if (r.status === 401 || r.status === 403) throw new Fail(503, 'sampling_disabled', 'The site\'s AI key is not working. Ask the site owner to check it.'); if (/credit balance/i.test(t)) throw new Fail(503, 'sampling_disabled', 'The site\'s AI credit has run out. Ask the site owner.'); if (r.status === 413) throw new Fail(413, 'prompt_too_large', 'That was too much text at once.'); throw new Fail(r.status === 429 || r.status === 529 ? 503 : 502, r.status === 429 || r.status === 529 ? 'busy' : 'upstream_error', 'Many people are asking at once. Please try again in a minute.'); }
  const { readable, writable } = new TransformStream();
  ctx.waitUntil(pump(r.body, writable, env, u, model, ctl));
  return new Response(readable, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
async function freeAi(env, u, ctx, S, b, turns, imgs) {
  const note = S.ai_note ? 'Standing instructions from the teacher who runs this study site. Follow them unless they conflict with accuracy or safety:\n' + S.ai_note : '';
  const msgs = []; for (const t of turns) { if (msgs.at(-1)?.role === t.role) msgs.at(-1).content += '\n\n' + t.content; else msgs.push({ ...t }); }
  // the stronger models have a much smaller free allowance, so they are tried first only for the hardest requests
  const models = GEMINI(env); if (b.tier === 'complex') models.sort((a, c) => /lite/.test(a) - /lite/.test(c));
  // a short pause (too many people at once) is not the same as the day's allowance being finished
  const max = b.tier === 'quick' ? 8000 : 16000, now = Date.now(); let why = null; const full = long => { if (why !== 'busy') why = long ? 'limit' : 'busy'; };
  if (env.GEMINI_API_KEY) for (const m of models) {
    if ((rest.get(m) || 0) > now) { full(rest.get(m) - now > 3e4); continue; }
    const contents = msgs.map((t, i) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [...(i === msgs.length - 1 ? imgs.map(x => ({ inlineData: { mimeType: x.type, data: x.data } })) : []), { text: t.content }] }));
    let r; try { r = await fetch(`${env.GEMINI_BASE || 'https://generativelanguage.googleapis.com'}/v1beta/models/${m}:streamGenerateContent?alt=sse`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, body: JSON.stringify({ contents, ...(note ? { systemInstruction: { parts: [{ text: note }] } } : {}), generationConfig: { maxOutputTokens: max } }) }); } catch (e) { console.error('gemini', e.message); why ||= 'busy'; continue; }
    if (r.ok) { ctx.waitUntil(count(env, u)); return sse(r.body, 'gemini'); }
    const t = (await r.text()).slice(0, 1500); console.error('gemini', m, r.status, t.slice(0, 300));
    if (r.status === 429) { const d = /PerDay|per day/i.test(t); rest.set(m, now + (d ? 9e5 : 3e4)); full(d); } else { if (r.status === 404 || r.status === 403 || r.status === 400) rest.set(m, now + 6e5); why ||= 'busy'; }
  }
  if (hasCf(env)) for (const m of CFM(env)) {
    if ((rest.get(m) || 0) > now) { full(true); continue; }
    const messages = [...(note ? [{ role: 'system', content: note }] : []), ...msgs.map((t, i) => i === msgs.length - 1 && imgs.length ? { role: t.role, content: [{ type: 'text', text: t.content }, ...imgs.map(x => ({ type: 'image_url', image_url: { url: `data:${x.type};base64,${x.data}` } }))] } : t)];
    try { const st = await cf(env, m, { messages, stream: true, max_tokens: Math.min(max, 6000) }); ctx.waitUntil(count(env, u)); return sse(st, 'cf'); }
    catch (e) { const t = String(e?.message || e); console.error('workers ai', m, t.slice(0, 300)); if (/neuron|allocation|4006|3036|limit/i.test(t)) { for (const x of CFM(env)) rest.set(x, now + 9e5); full(true); break; } why ||= 'busy'; }
  }
  if (why === 'limit') throw new Fail(429, 'free_limit', 'The free AI allowance for the whole site is used up for now.');
  throw new Fail(503, 'busy', 'Many people are asking at once. Please try again in a minute.');
}
// speech to text for browsers that cannot do it themselves
async function hear(req, env, u, ctx) {
  const S = await settings(env); if (S.voice_on !== '1' || !hasCf(env)) throw new Fail(503, 'unavailable', 'Speaking is not available here.');
  const b = await body(req, 4e6), al = await allowance(env, u, S); if (al.day) throw new Fail(429, 'day_limit', 'You have used your share of AI for today.');
  if (!/^[A-Za-z0-9+/=]{100,}$/.test(String(b.audio || ''))) throw new Fail(400, 'invalid_request', 'Nothing was heard.');
  try { const r = await cf(env, '@cf/openai/whisper-large-v3-turbo', { audio: b.audio, ...(['en', 'hi', 'gu'].includes(b.language) ? { language: b.language } : {}) }); ctx.waitUntil(count(env, u)); return json({ text: String(r?.text || '').trim().slice(0, 4000) }); }
  catch (e) { const t = String(e?.message || e); console.error('whisper', t.slice(0, 300)); if (/neuron|allocation|4006|3036|limit/i.test(t)) throw new Fail(429, 'free_limit', 'The free allowance for speaking is used up for now. You can type instead.'); throw new Fail(502, 'upstream_error', 'That could not be understood. Please try again.'); }
}
// real YouTube videos, through YouTube's own free search. Results are shared for 30 days, so repeated topics cost nothing.
async function videos(req, env, u, url) {
  const S = await settings(env); if (!env.YOUTUBE_API_KEY || S.web_on !== '1') throw new Fail(503, 'unavailable', 'Video search is not set up.');
  const t = clean(url.searchParams.get('q'), 120), l = ['en', 'hi', 'gu'].includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en'; if (!t) throw new Fail(400, 'invalid_request', 'Type a topic.');
  const k = 'yt|' + l + '|' + t.toLowerCase(), hit = await q(env, 'SELECT v,at FROM cache WHERE k=?', k).first(); if (hit && Date.now() - hit.at < 30 * DAY) return json(JSON.parse(hit.v));
  const r = await fetch(`${env.YOUTUBE_BASE || 'https://www.googleapis.com'}/youtube/v3/search?` + new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'strict', maxResults: '8', relevanceLanguage: l, q: t + ' physiotherapy', key: env.YOUTUBE_API_KEY }));
  if (!r.ok) { const x = await r.text(); console.error('youtube', r.status, x.slice(0, 300)); throw new Fail(/quota/i.test(x) ? 429 : 502, /quota/i.test(x) ? 'free_limit' : 'upstream_error', /quota/i.test(x) ? 'The free video searches for today are used up.' : 'Video search did not work just now.'); }
  const v = { videos: ((await r.json()).items || []).filter(x => x.id?.videoId).map(x => ({ url: 'https://www.youtube.com/watch?v=' + x.id.videoId, title: x.snippet?.title || 'Video', channel: x.snippet?.channelTitle || '', why: String(x.snippet?.description || '').slice(0, 180) })) };
  await env.DB.batch([q(env, 'INSERT INTO cache(k,v,at) VALUES(?1,?2,?3) ON CONFLICT(k) DO UPDATE SET v=?2,at=?3', k, JSON.stringify(v), Date.now()), q(env, 'DELETE FROM cache WHERE at<?', Date.now() - 30 * DAY)]); return json(v);
}
// pass the answer straight through, and read only the token counts from it
async function pump(src, dst, env, u, model, ctl) {
  const rd = src.getReader(), w = dst.getWriter(), dec = new TextDecoder(); let inp = 0, out = 0, web = 0, seen = 0, tail = '', gone = false;
  const last = (t, k) => { const m = [...t.matchAll(new RegExp(`"${k}":\\s*(\\d+)`, 'g'))]; return m.length ? +m.at(-1)[1] : null; };
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; seen += value.length;
      const t = dec.decode(value, { stream: true }); if (t.includes('"usage"') || tail) { const s = tail + t, i = s.lastIndexOf('"usage"'); if (i >= 0) { const z = s.slice(i, i + 1200), I = last(z, 'input_tokens'), O = last(z, 'output_tokens'), C = (last(z, 'cache_read_input_tokens') || 0) + (last(z, 'cache_creation_input_tokens') || 0), W = last(z, 'web_search_requests'); if (I != null) inp = Math.max(inp, I + C); if (O != null) out = Math.max(out, O); if (W != null) web = Math.max(web, W); tail = s.length - i < 1200 ? s.slice(i) : ''; } }
      if (!gone) try { await w.write(value); } catch { gone = true; ctl.abort(); break; } } } catch { /* the connection ended */ }
  try { await w.close(); } catch { /* already closed */ }
  if (gone) out = Math.max(out, Math.ceil(seen / 40)); // stopped early: count what was written
  const P = PRICE[model] || PRICE['claude-sonnet-5-5'], hi = P.length > 2 && inp > 1e5; const usd = inp / 1e6 * (hi ? P[2] : P[0]) + out / 1e6 * (hi ? P[3] : P[1]) + web * SEARCH_USD;
  await q(env, 'INSERT INTO usage(day,uid,usd,calls) VALUES(?1,?2,?3,1) ON CONFLICT(day,uid) DO UPDATE SET usd=usd+?3,calls=calls+1', today(), u.id, usd).run();
}

async function admin(req, env, me, [a, id], ctx) {
  const m = req.method;
  if (!a && m === 'GET') {
    const d = today(), mo = d.slice(0, 8) + '01', S = await settings(env);
    const r = await env.DB.batch([q(env, `SELECT u.id,u.name,u.email,u.role,u.blocked,u.created,u.seen,u.reset_ask,(SELECT COALESCE(SUM(json_extract(d.body,'$.n')),0) FROM docs d WHERE d.uid=u.id AND d.coll='prog') pn,(SELECT COALESCE(SUM(json_extract(d.body,'$.ok')),0) FROM docs d WHERE d.uid=u.id AND d.coll='prog') pk,(SELECT COUNT(*) FROM results r WHERE r.uid=u.id AND r.total>0) qz,COALESCE(SUM(CASE WHEN g.day=?1 THEN g.usd END),0) day,COALESCE(SUM(g.usd),0) month,COALESCE(SUM(g.calls),0) calls FROM users u LEFT JOIN usage g ON g.uid=u.id AND g.day>=?2 GROUP BY u.id ORDER BY u.created DESC LIMIT 500`, d, mo), q(env, 'SELECT COALESCE(SUM(usd),0) usd,COALESCE(SUM(calls),0) calls,COALESCE(SUM(CASE WHEN day=?1 THEN calls END),0) today FROM usage WHERE day>=?2', d, mo), q(env, 'SELECT uid,SUM(size) n FROM files GROUP BY uid')]);
    const sz = Object.fromEntries(r[2].results.map(x => [x.uid, x.n]));
    return json({ settings: S, users: r[0].results.map(x => ({ ...x, files: sz[x.id] || 0 })), month: r[1].results[0], have: { gemini: !!env.GEMINI_API_KEY, cf: hasCf(env), claude: !!env.ANTHROPIC_API_KEY, yt: !!env.YOUTUBE_API_KEY }, used: r[2].results.reduce((n, x) => n + x.n, 0), storage: !!store(env), room: space(env).site, data: r[0].meta?.size_after || 0 });
  }
  if (a === 'settings' && m === 'PUT') {
    const b = await body(req), o = {}, num = (k, lo, hi) => { if (b[k] !== undefined) { const n = +b[k]; if (!(n >= lo && n <= hi)) throw new Fail(400, k, 'Enter a number in the allowed range.'); o[k] = n; } };
    num('daily_usd', 0, 100); num('month_usd', 0, 10000); num('inr', 1, 1000); num('fair', 0, 10000); num('rate', .5, 2);
    if (b.provider !== undefined) { if (b.provider === 'claude' && !env.ANTHROPIC_API_KEY) throw new Fail(400, 'provider', 'Add ANTHROPIC_API_KEY in Cloudflare first.'); o.provider = b.provider === 'claude' ? 'claude' : 'free'; }
    if (['en', 'hi', 'gu'].includes(b.vlang)) o.vlang = b.vlang;
    if (b.quality !== undefined) o.quality = b.quality === 'best' ? 'best' : 'economy'; if (b.signups !== undefined) o.signups = ['0', '1', '2'].includes(String(b.signups)) ? String(b.signups) : '1';
    for (const k of ['ai_on', 'web_on', 'voice_on']) if (b[k] !== undefined) o[k] = b[k] ? '1' : '0';
    if (b.ai_note !== undefined) o.ai_note = String(b.ai_note).trim().slice(0, 2000); if (['professor', 'story', 'clinical'].includes(b.mode)) o.mode = b.mode;
    if (Array.isArray(b.off)) o.off = JSON.stringify(b.off.filter(x => TOOLS.includes(x)));
    if (b.class_code !== undefined) { const c = String(b.class_code).trim().toUpperCase(); if (!/^[A-Z0-9-]{6,30}$/.test(c)) throw new Fail(400, 'class_code', 'Use 6 to 30 letters, numbers or dashes.'); o.class_code = c; }
    if (Object.keys(o).length) await put(env, o); return json({ settings: await settings(env) });
  }
  if (a === 'progress' && id && m === 'GET') {
    const r = await env.DB.batch([q(env, 'SELECT id,name,email,created,seen FROM users WHERE id=?', id), q(env, "SELECT id,body FROM docs WHERE uid=? AND coll='prog'", id), q(env, "SELECT coll,COUNT(*) n FROM docs WHERE uid=? AND coll IN ('books','notes','words','decks') GROUP BY coll", id), q(env, 'SELECT r.score,r.total,r.at,i.title,i.kind FROM results r JOIN items i ON i.id=r.item WHERE r.uid=? ORDER BY r.at DESC LIMIT 60', id)]);
    if (!r[0].results.length) throw new Fail(404, 'not_found', 'That student was not found.');
    return json({ user: r[0].results[0], prog: r[1].results.map(x => { const v = JSON.parse(x.body); return { id: x.id, n: v.n, ok: v.ok, topics: v.topics, tests: (v.tests || []).slice(0, 20), studied: (v.studied || []).slice(0, 8), days: v.days }; }), counts: Object.fromEntries(r[2].results.map(x => [x.coll, x.n])), results: r[3].results });
  }
  if (a === 'item') return item(req, env, id);
  if (a === 'user' && id) {
    const t = await q(env, 'SELECT id,role FROM users WHERE id=?', id).first(); if (!t) throw new Fail(404, 'not_found', 'That student was not found.'); if (t.id === me.id) throw new Fail(400, 'self', 'You cannot change your own account here.');
    if (m === 'DELETE') { await wipe(env, id); return json({ ok: 1 }); }
    const b = await body(req);
    if (b.do === 'reset') { const c = rand(4).toUpperCase(); await q(env, 'UPDATE users SET reset_hash=?,reset_exp=? WHERE id=?', await sha(c), Date.now() + DAY, id).run(); return json({ code: c }); }
    if (b.do === 'block' || b.do === 'unblock') { await env.DB.batch([q(env, 'UPDATE users SET blocked=? WHERE id=?', b.do === 'block' ? 1 : 0, id), q(env, 'DELETE FROM sessions WHERE uid=?', id)]); return json({ ok: 1 }); }
    if (b.do === 'admin' || b.do === 'student') { await q(env, 'UPDATE users SET role=? WHERE id=?', b.do, id).run(); return json({ ok: 1 }); }
  }
  throw new Fail(404, 'not_found', 'Not found.');
}

// Courses, materials and quizzes. Students see published items only, and quiz answers stay on the server until they submit.
const SUBJ = ['ortho', 'neuro', 'cardio', 'surgery', 'biostat', 'rehab'], TOOLS = ['ask', 'library', 'exam', 'rehab', 'visuals', 'videos', 'practice', 'revision', 'notes', 'teacher', 'dictionary'];
const row = (x, b) => ({ id: x.id, kind: x.kind, subject: x.subject, course: x.course, title: x.title, n: x.n, pub: x.pub, ord: x.ord, updated: x.updated, ...b });
async function learn(req, env, u, id) {
  const boss = u.role === 'admin', see = boss ? '' : ' AND pub=1';
  if (!id) {
    const r = await env.DB.batch([q(env, `SELECT id,kind,subject,course,title,n,pub,ord,updated FROM items WHERE 1=1${see} ORDER BY course,ord,title LIMIT 1000`), q(env, 'SELECT item,COUNT(*) tries,MAX(CASE WHEN total>0 THEN 100.0*score/total END) best,MAX(at) at FROM results WHERE uid=? GROUP BY item', u.id)]);
    const me = Object.fromEntries(r[1].results.map(x => [x.item, { tries: x.tries, best: x.best == null ? null : Math.round(x.best), at: x.at }])); return json({ items: r[0].results.map(x => row(x, { me: me[x.id] || null })) });
  }
  const x = await q(env, `SELECT * FROM items WHERE id=?${see}`, id).first(); if (!x) throw new Fail(404, 'not_found', 'This is no longer available.');
  const v = JSON.parse(x.body), tries = (await q(env, 'SELECT COUNT(*) n FROM results WHERE uid=? AND item=?', u.id, id).first()).n;
  if (req.method === 'GET') { if (x.kind === 'quiz' && !(boss && new URL(req.url).searchParams.get('edit'))) v.qs = v.qs.map(z => ({ q: z.q, o: z.o })); return json(row(x, { body: v, tries })); }
  if (req.method !== 'POST') throw new Fail(405, 'bad_request', 'Not allowed.');
  if (x.kind === 'lesson') { if (!tries) await q(env, 'INSERT INTO results(id,uid,item,score,total,at) VALUES(?,?,?,0,0,?)', rand(12), u.id, id, Date.now()).run(); return json({ ok: 1 }); }
  if (v.tries && tries >= v.tries && !boss) throw new Fail(403, 'tries', 'You have used all your attempts at this quiz.');
  const b = await body(req), got = Array.isArray(b.answers) ? b.answers : [], marks = v.qs.map((z, i) => got[i] === z.a), score = marks.filter(Boolean).length;
  await q(env, 'INSERT INTO results(id,uid,item,score,total,at) VALUES(?,?,?,?,?,?)', rand(12), u.id, id, score, v.qs.length, Date.now()).run();
  return json({ score, total: v.qs.length, left: v.tries ? Math.max(0, v.tries - tries - 1) : null, key: v.qs.map((z, i) => ({ a: z.a, why: z.why, ok: marks[i] })) });
}
async function item(req, env, id) {
  const m = req.method, old = id ? await q(env, 'SELECT * FROM items WHERE id=?', id).first() : null; if (id && !old) throw new Fail(404, 'not_found', 'That item was not found.');
  const drop = async f => { if (f && /^[a-f0-9]{32}$/.test(f) && store(env)) { await store(env).delete('shared/' + f); await q(env, "DELETE FROM files WHERE id=? AND uid='shared'", f).run(); } };
  if (m === 'GET' && old?.kind === 'quiz') { const r = await q(env, 'SELECT u.name,r.score,r.total,r.at FROM results r JOIN users u ON u.id=r.uid WHERE r.item=? ORDER BY r.at DESC LIMIT 300', id).all(); return json({ results: r.results }); }
  if (m === 'DELETE' && old) { { const o = JSON.parse(old.body); for (const x of [o.file, ...(o.more || [])]) await drop(x?.id); } await env.DB.batch([q(env, 'DELETE FROM items WHERE id=?', id), q(env, 'DELETE FROM results WHERE item=?', id)]); return json({ ok: 1 }); }
  if (!(m === 'POST' && !id) && !(m === 'PUT' && old)) throw new Fail(405, 'bad_request', 'Not allowed.');
  const b = await body(req, 8e5), kind = old ? old.kind : b.kind === 'quiz' ? 'quiz' : 'lesson', title = clean(b.title, 140), course = clean(b.course, 80) || 'General'; if (!title) throw new Fail(400, 'title', 'Give it a title.'); if (!SUBJ.includes(b.subject)) throw new Fail(400, 'subject', 'Choose a subject.');
  let v, n = 0;
  if (kind === 'quiz') {
    const qs = (Array.isArray(b.qs) ? b.qs : []).slice(0, 100).map(z => ({ q: String(z?.q ?? '').trim().slice(0, 1000), o: (Array.isArray(z?.o) ? z.o : []).map(t => String(t ?? '').trim().slice(0, 400)).slice(0, 6), a: z?.a, why: String(z?.why ?? '').trim().slice(0, 1000) }));
    qs.forEach((z, i) => { if (!z.q || z.o.length < 2 || z.o.some(t => !t) || !Number.isInteger(z.a) || z.a < 0 || z.a >= z.o.length) throw new Fail(400, 'qs', `Question ${i + 1} needs its text, at least two filled options and one marked as correct.`); });
    if (b.pub && !qs.length) throw new Fail(400, 'qs', 'Add at least one question before publishing.'); n = qs.length; v = { intro: String(b.intro ?? '').slice(0, 2000), tries: Math.max(0, Math.min(20, Math.round(+b.tries || 0))), qs };
  } else {
    const url = String(b.video ?? '').trim(); if (url && !/^https:\/\/[^\s"'<>]+$/.test(url)) throw new Fail(400, 'video', 'The video link must start with https://');
    const f = b.file && /^[a-f0-9]{32}$/.test(b.file.id) ? { id: b.file.id, name: clean(b.file.name, 120) || 'Material.pdf' } : null; v = { text: String(b.text ?? '').slice(0, 200000), video: url.slice(0, 500), file: f, more: (Array.isArray(b.more) ? b.more : []).slice(0, 12).filter(x => /^[a-f0-9]{32}$/.test(x?.id) && TYPES.includes(x.type)).map(x => ({ id: x.id, name: clean(x.name, 120) || 'File', type: x.type })) };
    if (old) { const o = JSON.parse(old.body), keep = new Set([f?.id, ...v.more.map(x => x.id)]); for (const x of [o.file, ...(o.more || [])]) if (x && !keep.has(x.id)) await drop(x.id); }
  }
  const nid = id || rand(8); await q(env, 'INSERT INTO items(id,kind,subject,course,title,body,n,pub,ord,updated) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10) ON CONFLICT(id) DO UPDATE SET subject=?3,course=?4,title=?5,body=?6,n=?7,pub=?8,ord=?9,updated=?10', nid, kind, b.subject, course, title, JSON.stringify(v), n, b.pub ? 1 : 0, Math.round(+b.ord || 0), Date.now()).run();
  return json({ id: nid });
}
