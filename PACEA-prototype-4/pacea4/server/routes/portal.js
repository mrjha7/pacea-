'use strict';
const R = require('../lib/router');
const { db, j } = require('../lib/db');
const A = require('../lib/auth');
const { bad, notFound, forbid, clean } = require('../lib/http');
const { bookingView, expireHolds, LEN } = require('./care');

const myDoctor = (ctx) => {
  A.requireRole(ctx.user, 'doctor');
  const d = db.prepare('SELECT * FROM doctors WHERE owner_id=?').get(ctx.user.id);
  if (!d) throw notFound('No doctor profile found.');
  return d;
};
const verified = (d) => { if (d.status !== 'verified') throw forbid('Your profile has not been verified yet.'); return d; };
const dView = (d) => ({ id: d.id, code: d.code, name: d.name, gender: d.gender, tier: d.tier, title: d.title, qual: d.qual, spec: d.spec, bio: d.bio, approach: d.approach, langs: j(d.langs, []), topics: j(d.topics, []), regNo: d.reg_no, accepting: !!d.accepting, avail: j(d.avail, {}), status: d.status, rejectReason: d.reject_reason });

R.get('/api/doctor/me', (ctx) => {
  const d = myDoctor(ctx);
  const files = db.prepare('SELECT id,kind,name,mime FROM doctor_files WHERE doctor_id=?').all(d.id);
  const stats = db.prepare("SELECT status, COUNT(*) n FROM bookings WHERE doctor_id=? GROUP BY status").all(d.id);
  return { doctor: dView(d), files, stats: Object.fromEntries(stats.map((s) => [s.status, s.n])) };
});
R.put('/api/doctor/profile', (ctx) => {
  const d = myDoctor(ctx); const b = ctx.body;
  db.prepare('UPDATE doctors SET bio=?, approach=?, spec=?, langs=?, topics=?, accepting=? WHERE id=?')
    .run(clean(b.bio, 600), clean(b.approach, 300), clean(b.spec, 160), JSON.stringify((b.langs || []).map((x) => clean(x, 24)).slice(0, 6)), JSON.stringify((b.topics || []).map((x) => clean(x, 30)).slice(0, 8)), b.accepting === false ? 0 : 1, d.id);
  return { doctor: dView(db.prepare('SELECT * FROM doctors WHERE id=?').get(d.id)) };
});
R.put('/api/doctor/availability', (ctx) => {
  const d = verified(myDoctor(ctx));
  const SL = ['10:00', '12:00', '15:00', '17:00', '19:00']; const out = {};
  for (let wd = 0; wd < 7; wd++) out[wd] = ((ctx.body.avail || {})[wd] || []).filter((s) => SL.includes(s));
  db.prepare('UPDATE doctors SET avail=? WHERE id=?').run(JSON.stringify(out), d.id);
  return { avail: out };
});
R.get('/api/doctor/bookings', (ctx) => {
  const d = verified(myDoctor(ctx)); expireHolds();
  const rows = db.prepare("SELECT b.*, u.alias, u.age, u.gender FROM bookings b JOIN users u ON u.id=b.user_id WHERE b.doctor_id=? AND b.status NOT IN ('awaiting_payment','expired') ORDER BY b.day DESC, b.slot DESC").all(d.id);
  return { bookings: rows.map((r) => ({ ...bookingView(r, false), patient: { alias: r.alias, age: r.age, gender: r.gender } })) };
});
R.post('/api/doctor/bookings/:id/status', (ctx) => {
  const d = verified(myDoctor(ctx));
  const b = db.prepare('SELECT * FROM bookings WHERE id=? AND doctor_id=?').get(ctx.params.id, d.id);
  if (!b) throw notFound();
  const to = ctx.body.status;
  const ok = { pending: ['confirmed', 'declined'], confirmed: ['completed', 'declined'] }[b.status] || [];
  if (!ok.includes(to)) throw bad(`Cannot change a ${b.status} booking to ${to}.`);
  const pay = to === 'declined' && b.pay_status === 'paid' ? 'refunded' : b.pay_status;
  db.prepare('UPDATE bookings SET status=?, pay_status=?, decline_reason=? WHERE id=?').run(to, pay, to === 'declined' ? clean(ctx.body.reason, 200) || null : null, b.id);
  return { ok: true };
});
// Break-glass: emergency contact is hidden unless a doctor documents a risk reason. Every access is logged and visible to the patient.
R.post('/api/doctor/bookings/:id/escalate', (ctx) => {
  const d = verified(myDoctor(ctx));
  const b = db.prepare("SELECT * FROM bookings WHERE id=? AND doctor_id=? AND status IN ('confirmed','completed')").get(ctx.params.id, d.id);
  if (!b) throw notFound();
  const reason = clean(ctx.body.reason, 300); if (reason.length < 10) throw bad('Please describe the risk concern (at least 10 characters).');
  const u = db.prepare('SELECT ec_rel,ec_phone FROM users WHERE id=?').get(b.user_id);
  db.prepare('INSERT INTO audit(booking_id,doctor_id,user_id,reason,ts) VALUES(?,?,?,?,?)').run(b.id, d.id, b.user_id, reason, Date.now());
  return { contact: { relationship: u.ec_rel, phone: u.ec_phone }, logged: true };
});

// ---------- moderator ----------
const mod = (ctx) => A.requireRole(ctx.user, 'moderator');
R.get('/api/admin/overview', (ctx) => {
  mod(ctx);
  const c = (sql) => db.prepare(sql).get().n;
  return {
    users: c("SELECT COUNT(*) n FROM users WHERE role='user'"), doctors: c("SELECT COUNT(*) n FROM doctors WHERE status='verified'"),
    pendingDoctors: c("SELECT COUNT(*) n FROM doctors WHERE status='pending'"), pendingCommunities: c("SELECT COUNT(*) n FROM communities WHERE status='pending'"),
    bookings: c('SELECT COUNT(*) n FROM bookings'), screenings: c('SELECT COUNT(*) n FROM screenings'), feedback: c('SELECT COUNT(*) n FROM feedback'),
  };
});
R.get('/api/admin/doctors', (ctx) => {
  mod(ctx);
  const rows = db.prepare("SELECT * FROM doctors WHERE owner_id IS NOT NULL OR status!='verified' ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC").all();
  return { doctors: rows.map((d) => ({ ...dView(d), files: db.prepare('SELECT id,kind,name,mime,LENGTH(data) size FROM doctor_files WHERE doctor_id=?').all(d.id), email: d.owner_id ? (db.prepare('SELECT email FROM users WHERE id=?').get(d.owner_id) || {}).email : null })) };
});
R.get('/api/admin/files/:id', (ctx) => {
  mod(ctx);
  const f = db.prepare('SELECT * FROM doctor_files WHERE id=?').get(Number(ctx.params.id)); if (!f) throw notFound();
  return { __raw: Buffer.from(f.data), type: f.mime, headers: { 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } };
});
R.post('/api/admin/doctors/:id/review', (ctx) => {
  mod(ctx);
  const d = db.prepare('SELECT * FROM doctors WHERE id=?').get(Number(ctx.params.id)); if (!d) throw notFound();
  if (ctx.body.action === 'approve') db.prepare("UPDATE doctors SET status='verified', reject_reason=NULL WHERE id=?").run(d.id);
  else if (ctx.body.action === 'reject') { const r = clean(ctx.body.reason, 200); if (!r) throw bad('Please give a short reason.'); db.prepare("UPDATE doctors SET status='rejected', reject_reason=? WHERE id=?").run(r, d.id); }
  else throw bad('Unknown action.');
  return { ok: true };
});
R.get('/api/admin/communities', (ctx) => {
  mod(ctx);
  return { communities: db.prepare("SELECT c.*, u.alias creator FROM communities c LEFT JOIN users u ON u.id=c.created_by WHERE c.status='pending' ORDER BY c.created_at").all().map((c) => ({ id: c.id, name: c.name, hobby: c.hobby, descr: c.descr, creator: c.creator, emoji: c.emoji })) };
});
R.post('/api/admin/communities/:id/review', (ctx) => {
  mod(ctx);
  const st = ctx.body.action === 'approve' ? 'approved' : ctx.body.action === 'reject' ? 'rejected' : null; if (!st) throw bad('Unknown action.');
  db.prepare('UPDATE communities SET status=? WHERE id=? AND status=\'pending\'').run(st, Number(ctx.params.id));
  return { ok: true };
});
R.get('/api/admin/feedback', (ctx) => { mod(ctx); return { feedback: db.prepare('SELECT alias,category,stars,text,ts FROM feedback ORDER BY ts DESC LIMIT 100').all() }; });
