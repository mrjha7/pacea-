'use strict';
const R = require('../lib/router');
const { db, j, tx } = require('../lib/db');
const A = require('../lib/auth');
const { bad, notFound, forbid, rateLimit, clean, HttpError } = require('../lib/http');

const content = {
  conditions: require('../content/conditions'),
  learn: require('../content/learn'),
  techniques: require('../content/techniques'),
  screening: require('../content/screening'),
  helplines: require('../content/helplines'),
  faq: require('../content/faq'),
  sources: require('../content/sources'),
};
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const fails = new Map(); // email -> {n, until}

R.get('/api/health', () => ({ ok: true, time: Date.now() }));
R.get('/api/meta', () => ({ name: 'PACEA', version: '4.0.0', demo: process.env.PACEA_DEMO !== '0', now: Date.now() }));

// ---------- content (public) ----------
R.get('/api/content/conditions', () => ({ conditions: content.conditions, learn: content.learn, sources: content.sources }));
R.get('/api/content/techniques', () => ({ techniques: content.techniques, sources: content.sources }));
R.get('/api/content/screening', () => content.screening);
R.get('/api/content/helplines', () => content.helplines);
R.get('/api/content/faq', () => ({ faq: content.faq }));

// ---------- auth ----------
const pwOk = (pw) => typeof pw === 'string' && pw.length >= 8 && pw.length <= 128 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
function sessionResponse(ctx, user) {
  const token = A.createSession(user.id);
  ctx.setCookie(A.cookieHeader(token, ctx.secure));
  return { user: A.publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id)) };
}

R.post('/api/auth/register', async (ctx) => {
  rateLimit('reg:' + ctx.ip, 10, 3600e3);
  const b = ctx.body;
  const email = clean(b.email, 254).toLowerCase();
  const role = b.role === 'doctor' ? 'doctor' : 'user';
  if (!EMAIL.test(email)) throw bad('Please enter a valid email address.');
  if (!pwOk(b.password)) throw bad('Password must be at least 8 characters and include a letter and a number.');
  if (!b.terms) throw bad('Please accept the terms and privacy note to continue.');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) throw bad('An account with this email already exists. Try signing in.');
  const age = b.age == null || b.age === '' ? null : Number(b.age);
  if (role === 'user' && (!Number.isInteger(age) || age < 13 || age > 100)) throw bad('Please enter your age (PACEA is for ages 13 and above).');
  const hobbies = Array.isArray(b.hobbies) ? b.hobbies.map((h) => clean(h, 30)).filter(Boolean).slice(0, 8) : [];
  const hash = await A.hashPassword(b.password);
  let doctorInfo = null;
  if (role === 'doctor') {
    const name = clean(b.name, 80);
    const qual = clean(b.qual, 160), reg = clean(b.regNo, 60);
    const tier = b.tier === 'exp' ? 1 : 0;
    if (name.length < 3) throw bad('Please enter your full name.');
    if (!qual || !reg) throw bad('Qualification and registration number are required.');
    if (tier === 1 && !(Number(b.years) >= 2)) throw bad('Experienced doctors need at least 2 years of practice.');
    const files = Array.isArray(b.files) ? b.files : [];
    const kinds = new Set(files.map((f) => f.kind));
    if (!kinds.has('degree') || !kinds.has('license')) throw bad('Please upload your degree certificate and registration/licence document.');
    doctorInfo = { name, qual, reg, tier, files, gender: b.gender === 'M' ? 'M' : 'F', spec: clean(b.spec, 160), langs: Array.isArray(b.langs) ? b.langs.map((x) => clean(x, 24)).slice(0, 6) : ['English'], bio: clean(b.bio, 600) };
    for (const f of files) {
      if (!['degree', 'license', 'id'].includes(f.kind)) throw bad('Unknown document type.');
      if (!/^(application\/pdf|image\/(png|jpeg))$/.test(f.mime || '')) throw bad('Documents must be PDF, PNG or JPG.');
      if (typeof f.data !== 'string' || f.data.length > 2.2e6) throw bad('Each document must be under about 1.5 MB.');
    }
  }
  const user = tx(() => {
    const r = db.prepare('INSERT INTO users(email,pw_hash,role,alias,gender,age,work,hobbies,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(email, hash, role, role === 'doctor' ? doctorInfo.name : (clean(b.alias, 40) || A.makeAlias()), clean(b.gender, 12) || null, age, clean(b.work, 60) || null, JSON.stringify(hobbies), Date.now());
    const uid = Number(r.lastInsertRowid);
    if (doctorInfo) {
      const code = 'PD-' + (doctorInfo.tier ? '2' : '1') + String(900 + uid).padStart(3, '0');
      const d = doctorInfo;
      const dr = db.prepare(`INSERT INTO doctors(code,owner_id,name,gender,tier,title,qual,spec,bio,approach,langs,topics,reg_no,avail,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',?)`)
        .run(code, uid, d.name, d.gender, d.tier, d.tier ? 'Medical Officer · ' + clean(b.years, 3) + ' years\' experience' : 'Medical Intern', d.qual, d.spec, d.bio, '', JSON.stringify(d.langs), '[]', d.reg, JSON.stringify({ 1: ['10:00', '12:00', '15:00', '17:00'], 2: ['10:00', '12:00', '15:00', '17:00'], 3: ['10:00', '12:00', '15:00', '17:00'], 4: ['10:00', '12:00', '15:00', '17:00'], 5: ['10:00', '12:00', '15:00', '17:00'] }), Date.now());
      const did = Number(dr.lastInsertRowid);
      const fi = db.prepare('INSERT INTO doctor_files(doctor_id,kind,name,mime,data) VALUES(?,?,?,?,?)');
      for (const f of d.files) fi.run(did, f.kind, clean(f.name, 120), f.mime, Buffer.from(f.data, 'base64'));
    }
    return { id: uid };
  });
  return sessionResponse(ctx, user);
});

R.post('/api/auth/login', async (ctx) => {
  rateLimit('login:' + ctx.ip, 30, 600e3);
  const email = clean(ctx.body.email, 254).toLowerCase();
  const f = fails.get(email);
  if (f && f.until > Date.now() && f.n >= 5) throw new HttpError(429, 'Too many failed attempts. Please wait a few minutes and try again.', 'locked');
  const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
  const ok = u && await A.verifyPassword(String(ctx.body.password || ''), u.pw_hash);
  if (!ok) {
    const n = (f && f.until > Date.now() ? f.n : 0) + 1; fails.set(email, { n, until: Date.now() + 15 * 60e3 });
    throw new HttpError(401, 'Email or password is incorrect.', 'bad_login');
  }
  fails.delete(email);
  return sessionResponse(ctx, u);
});
R.post('/api/auth/logout', (ctx) => { A.destroySession(ctx.cookies); ctx.setCookie(A.clearCookie()); return { ok: true }; });

// ---------- me ----------
R.get('/api/me', (ctx) => ({ user: A.publicUser(ctx.user) }));
R.patch('/api/me', (ctx) => {
  A.requireUser(ctx.user);
  const b = ctx.body, u = ctx.user;
  const alias = b.alias != null ? clean(b.alias, 40) : u.alias;
  if (alias.length < 3) throw bad('Alias must be at least 3 characters.');
  const age = b.age == null || b.age === '' ? u.age : Number(b.age);
  if (age != null && (!Number.isInteger(age) || age < 13 || age > 100)) throw bad('Please enter a valid age (13+).');
  const hobbies = Array.isArray(b.hobbies) ? b.hobbies.map((h) => clean(h, 30)).filter(Boolean).slice(0, 8) : j(u.hobbies, []);
  const ph = b.ecPhone != null ? clean(b.ecPhone, 20) : u.ec_phone;
  if (ph && !/^[+\d][\d\s-]{6,18}$/.test(ph)) throw bad('Please enter a valid phone number for your emergency contact.');
  db.prepare('UPDATE users SET alias=?,gender=?,age=?,work=?,hobbies=?,ec_rel=?,ec_phone=? WHERE id=?')
    .run(alias, b.gender != null ? clean(b.gender, 12) : u.gender, age ?? null, b.work != null ? clean(b.work, 60) : u.work, JSON.stringify(hobbies), b.ecRel != null ? clean(b.ecRel, 40) : u.ec_rel, ph || null, u.id);
  return { user: A.publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(u.id)) };
});
R.post('/api/me/alias', (ctx) => {
  A.requireUser(ctx.user);
  const alias = A.makeAlias(); db.prepare('UPDATE users SET alias=? WHERE id=?').run(alias, ctx.user.id); return { alias };
});
R.post('/api/me/password', async (ctx) => {
  A.requireUser(ctx.user);
  if (!(await A.verifyPassword(String(ctx.body.current || ''), ctx.user.pw_hash))) throw bad('Your current password is not correct.');
  if (!pwOk(ctx.body.next)) throw bad('New password must be at least 8 characters with a letter and a number.');
  db.prepare('UPDATE users SET pw_hash=? WHERE id=?').run(await A.hashPassword(ctx.body.next), ctx.user.id);
  return { ok: true };
});
R.get('/api/me/export', (ctx) => {
  A.requireUser(ctx.user);
  const id = ctx.user.id;
  const rows = (sql) => db.prepare(sql).all(id);
  const u = A.publicUser(ctx.user);
  return {
    exportedAt: new Date().toISOString(), profile: u,
    journal: rows('SELECT level,text,ts FROM journal WHERE user_id=? ORDER BY ts'),
    calm: rows('SELECT technique,seconds,ts FROM calm_log WHERE user_id=? ORDER BY ts'),
    selfChecks: rows('SELECT answers,result,ts FROM screenings WHERE user_id=? ORDER BY ts').map((r) => ({ ts: r.ts, answers: j(r.answers, {}), result: (j(r.result, {}).primary || {}).title })),
    bookings: rows('SELECT id,doctor_id,day,slot,length,status,pay_status,amount,created_at FROM bookings WHERE user_id=? ORDER BY created_at'),
    messages: rows('SELECT community_id,channel,text,ts FROM messages WHERE user_id=? ORDER BY ts'),
    accessLog: rows('SELECT booking_id,reason,ts FROM audit WHERE user_id=? ORDER BY ts'),
  };
});
R.del('/api/me', async (ctx) => {
  A.requireUser(ctx.user);
  if (ctx.user.role === 'moderator') throw forbid('Moderator accounts cannot be deleted here.');
  if (!(await A.verifyPassword(String(ctx.body.password || ''), ctx.user.pw_hash))) throw bad('Password is not correct.');
  tx(() => {
    db.prepare('DELETE FROM doctors WHERE owner_id=? AND status!=\'verified\'').run(ctx.user.id);
    db.prepare('UPDATE doctors SET owner_id=NULL, accepting=0 WHERE owner_id=?').run(ctx.user.id);
    db.prepare('UPDATE messages SET alias=\'(deleted)\' WHERE user_id=?').run(ctx.user.id);
    db.prepare('DELETE FROM users WHERE id=?').run(ctx.user.id);
  });
  ctx.setCookie(A.clearCookie());
  return { ok: true };
});

// ---------- feedback ----------
R.post('/api/feedback', (ctx) => {
  rateLimit('fb:' + ctx.ip, 10, 3600e3);
  const b = ctx.body, text = clean(b.text, 1200);
  const stars = Number(b.stars);
  if (text.length < 3) throw bad('Please write a few words.');
  if (!(stars >= 1 && stars <= 5)) throw bad('Please choose a star rating.');
  db.prepare('INSERT INTO feedback(user_id,alias,category,stars,text,ts) VALUES(?,?,?,?,?,?)')
    .run(ctx.user ? ctx.user.id : null, ctx.user ? ctx.user.alias : 'Guest', clean(b.category, 30) || 'General', stars, text, Date.now());
  return { ok: true };
});
