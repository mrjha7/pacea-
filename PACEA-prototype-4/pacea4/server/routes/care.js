'use strict';
const R = require('../lib/router');
const { db, j, tx } = require('../lib/db');
const A = require('../lib/auth');
const { bad, notFound, forbid, rateLimit, clean, HttpError } = require('../lib/http');
const { qrSvg } = require('../lib/qr');
const { score } = require('../lib/screening');

const SLOTS = ['10:00', '12:00', '15:00', '17:00', '19:00'];
const LEN = [{ min: 30, label: '30 minutes' }, { min: 60, label: '60 minutes' }, { min: 15, label: 'Free 15-minute introduction' }];
const PRICE = { 0: [399, 599], 1: [599, 899] }; // [30 min, 60 min] by tier
const HOLD_MS = 10 * 60e3;
const priceFor = (tier, len) => (len === 2 ? 0 : PRICE[tier][len]);

const expireHolds = () => db.prepare("UPDATE bookings SET status='expired' WHERE status='awaiting_payment' AND expires_at<?").run(Date.now());
const ymd = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// Local "now" as a UTC-based Date shifted by the client's offset (minutes, as from Date.getTimezoneOffset()).
const localNow = (tzOff) => new Date(Date.now() - (Number(tzOff) || 0) * 60e3);
const weekdayOf = (day) => new Date(day + 'T00:00:00Z').getUTCDay();
const slotStartLocalMs = (day, slot) => Date.parse(`${day}T${slot}:00Z`); // compared against localNow().getTime()

function doctorView(d, full = false) {
  const r = db.prepare('SELECT COUNT(*) n, AVG(stars) a FROM reviews WHERE doctor_id=?').get(d.id);
  const done = db.prepare("SELECT COUNT(*) n FROM bookings WHERE doctor_id=? AND status='completed'").get(d.id).n;
  const out = {
    id: d.id, code: d.code, name: d.name, gender: d.gender, tier: d.tier, title: d.title, qual: d.qual, spec: d.spec,
    langs: j(d.langs, []), topics: j(d.topics, []), regNo: d.reg_no, accepting: !!d.accepting, supervisor: d.supervisor,
    rating: r.n ? Math.round(r.a * 10) / 10 : null, ratingCount: r.n, sessions: done,
    prices: { m30: PRICE[d.tier][0], m60: PRICE[d.tier][1] }, status: d.status, bio: d.bio, approach: d.approach,
  };
  if (full) {
    out.avail = j(d.avail, {});
    out.reviews = db.prepare('SELECT alias,stars,text,created_at ts FROM reviews WHERE doctor_id=? ORDER BY created_at DESC LIMIT 20').all(d.id);
  }
  return out;
}
const getDoctor = (id) => { const d = db.prepare("SELECT * FROM doctors WHERE id=? AND status='verified'").get(Number(id)); if (!d) throw notFound('Doctor not found.'); return d; };

R.get('/api/doctors', (ctx) => {
  const rows = db.prepare("SELECT * FROM doctors WHERE status='verified' ORDER BY tier DESC, name").all();
  return { doctors: rows.map((d) => doctorView(d)), lengths: LEN, prices: PRICE };
});
R.get('/api/doctors/:id', (ctx) => ({ doctor: doctorView(getDoctor(ctx.params.id), true) }));

R.get('/api/doctors/:id/slots', (ctx) => {
  expireHolds();
  const d = getDoctor(ctx.params.id);
  const avail = j(d.avail, {});
  const now = localNow(ctx.query.tz);
  const days = []; const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const taken = db.prepare("SELECT day,slot FROM bookings WHERE doctor_id=? AND status IN ('awaiting_payment','pending','confirmed') AND day>=?").all(d.id, ymd(start));
  const set = new Set(taken.map((t) => t.day + ' ' + t.slot));
  for (let i = 0; i < 21; i++) {
    const dt = new Date(start.getTime() + i * 86400e3), day = ymd(dt), wd = dt.getUTCDay();
    const list = (d.accepting ? (avail[wd] || []) : []).map((t) => ({ t, free: !set.has(day + ' ' + t) && slotStartLocalMs(day, t) > now.getTime() + 30 * 60e3 }));
    days.push({ date: day, weekday: wd, slots: list });
  }
  return { doctor: { id: d.id, name: d.name, accepting: !!d.accepting }, days };
});

// ---------- bookings ----------
function bookingView(b, withDoctor = true) {
  const o = {
    id: b.id, doctorId: b.doctor_id, length: b.length, lengthLabel: LEN[b.length].label, platform: b.platform, lang: b.lang,
    day: b.day, slot: b.slot, topics: j(b.topics, []), note: b.note, status: b.status, payStatus: b.pay_status, amount: b.amount,
    payRef: b.pay_ref, paidAt: b.paid_at, createdAt: b.created_at, expiresAt: b.expires_at, declineReason: b.decline_reason,
    reviewed: !!db.prepare('SELECT 1 FROM reviews WHERE booking_id=?').get(b.id),
  };
  if (withDoctor) { const d = db.prepare('SELECT id,code,name,gender,tier,title FROM doctors WHERE id=?').get(b.doctor_id); o.doctor = d; }
  return o;
}
const ownBooking = (ctx, id) => {
  A.requireUser(ctx.user);
  const b = db.prepare('SELECT * FROM bookings WHERE id=?').get(id);
  if (!b || b.user_id !== ctx.user.id) throw notFound('Booking not found.');
  return b;
};

R.get('/api/bookings', (ctx) => {
  A.requireUser(ctx.user); expireHolds();
  const rows = db.prepare("SELECT * FROM bookings WHERE user_id=? AND status!='expired' ORDER BY day DESC, slot DESC").all(ctx.user.id);
  return { bookings: rows.map((b) => bookingView(b)) };
});

R.post('/api/bookings', (ctx) => {
  A.requireRole(ctx.user, 'user');
  rateLimit('book:' + ctx.user.id, 20, 3600e3);
  expireHolds();
  const b = ctx.body, u = ctx.user;
  const d = getDoctor(b.doctorId);
  if (!d.accepting) throw bad('This doctor is not accepting new sessions right now.');
  const len = Number(b.length);
  if (![0, 1, 2].includes(len)) throw bad('Please choose a session length.');
  const day = String(b.day || ''), slot = String(b.slot || '');
  if (!DAY.test(day) || !SLOTS.includes(slot)) throw bad('Please choose a valid date and time.');
  const now = localNow(b.tz);
  if (slotStartLocalMs(day, slot) <= now.getTime() + 30 * 60e3) throw bad('That time has already passed. Please choose a later slot.');
  if (slotStartLocalMs(day, slot) > now.getTime() + 22 * 86400e3) throw bad('Bookings open up to 3 weeks ahead.');
  if (!(j(d.avail, {})[weekdayOf(day)] || []).includes(slot)) throw bad('The doctor is not available at that time.');
  const platform = ['Video call', 'Audio call', 'Chat'].includes(b.platform) ? b.platform : 'Video call';
  const lang = clean(b.lang, 24) || 'English';
  const topics = Array.isArray(b.topics) ? b.topics.map((t) => clean(t, 40)).filter(Boolean).slice(0, 6) : [];
  if (!topics.length) throw bad('Please pick at least one topic so the doctor can prepare.');
  // Safety: emergency contact is required; under-18s need guardian awareness.
  const ecRel = clean(b.ecRel, 40) || u.ec_rel, ecPhone = clean(b.ecPhone, 20) || u.ec_phone;
  if (!ecRel || !ecPhone || !/^[+\d][\d\s-]{6,18}$/.test(ecPhone)) throw bad('Please provide a valid emergency contact (relationship and phone). It is only used if a doctor believes you are at serious risk.');
  if (u.age != null && u.age < 18 && !b.guardian) throw bad('Because you are under 18, please confirm a parent or guardian knows about this session.');
  if (!b.consent) throw bad('Please confirm you understand this is not an emergency service.');
  if (len === 2) {
    const weekAgo = Date.now() - 7 * 86400e3;
    if (db.prepare("SELECT 1 FROM bookings WHERE user_id=? AND length=2 AND status NOT IN ('cancelled','expired','declined') AND created_at>?").get(u.id, weekAgo)) throw bad('You have already used your free introduction this week. Choose a 30 or 60-minute session.');
  }
  const amount = priceFor(d.tier, len);
  const id = 'PB-' + Date.now().toString(36).toUpperCase() + Math.floor(100 + Math.random() * 900);
  const created = tx(() => {
    // atomic slot check inside the transaction
    if (db.prepare("SELECT 1 FROM bookings WHERE doctor_id=? AND day=? AND slot=? AND status IN ('awaiting_payment','pending','confirmed')").get(d.id, day, slot)) throw new HttpError(409, 'Sorry – that slot was just taken. Please pick another time.', 'slot_taken');
    if (db.prepare("SELECT 1 FROM bookings WHERE user_id=? AND day=? AND slot=? AND status IN ('awaiting_payment','pending','confirmed')").get(u.id, day, slot)) throw new HttpError(409, 'You already have a session at that time.', 'clash');
    db.prepare('UPDATE users SET ec_rel=?, ec_phone=? WHERE id=?').run(ecRel, ecPhone, u.id);
    let status = 'awaiting_payment', payStatus = 'unpaid', expires = Date.now() + HOLD_MS;
    if (amount === 0) { status = d.owner_id ? 'pending' : 'confirmed'; payStatus = 'free'; expires = null; }
    db.prepare(`INSERT INTO bookings(id,user_id,doctor_id,length,platform,lang,day,slot,topics,note,first,amount,status,pay_status,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, u.id, d.id, len, platform, lang, day, slot, JSON.stringify(topics), clean(b.note, 600), b.first === false ? 0 : 1, amount, status, payStatus, Date.now(), expires);
    return db.prepare('SELECT * FROM bookings WHERE id=?').get(id);
  });
  return { booking: bookingView(created), doctor: doctorView(d) };
});

R.get('/api/bookings/:id', (ctx) => { expireHolds(); const b = ownBooking(ctx, ctx.params.id); return { booking: bookingView(b), doctor: doctorView(db.prepare('SELECT * FROM doctors WHERE id=?').get(b.doctor_id)) }; });

function payload(b, d) {
  return `PACEA DEMO PAYMENT | ref ${b.id} | doctor ${d.code} | INR ${b.amount} | NOT A REAL PAYMENT`;
}
R.get('/api/bookings/:id/qr.svg', (ctx) => {
  expireHolds(); const b = ownBooking(ctx, ctx.params.id);
  const d = db.prepare('SELECT * FROM doctors WHERE id=?').get(b.doctor_id);
  return { __raw: qrSvg(payload(b, d)), type: 'image/svg+xml' };
});
R.post('/api/bookings/:id/pay', (ctx) => {
  expireHolds(); const b = ownBooking(ctx, ctx.params.id);
  if (b.status === 'expired') throw new HttpError(410, 'This payment window has expired. Please start the booking again.', 'expired');
  if (b.status !== 'awaiting_payment') throw bad('This booking is not waiting for payment.');
  const d = db.prepare('SELECT * FROM doctors WHERE id=?').get(b.doctor_id);
  const ref = 'DEMO-' + Math.random().toString(36).slice(2, 10).toUpperCase();
  const status = d.owner_id ? 'pending' : 'confirmed';
  db.prepare("UPDATE bookings SET status=?, pay_status='paid', pay_ref=?, paid_at=?, expires_at=NULL WHERE id=?").run(status, ref, Date.now(), b.id);
  return { booking: bookingView(db.prepare('SELECT * FROM bookings WHERE id=?').get(b.id)), receipt: { no: 'RCPT-' + b.id, amount: b.amount, currency: 'INR', method: 'UPI QR (demo)', ref, doctor: d.name, doctorCode: d.code, demo: true } };
});
R.post('/api/bookings/:id/cancel', (ctx) => {
  const b = ownBooking(ctx, ctx.params.id);
  if (!['awaiting_payment', 'pending', 'confirmed'].includes(b.status)) throw bad('This booking can no longer be cancelled.');
  const refund = b.pay_status === 'paid';
  db.prepare("UPDATE bookings SET status='cancelled', pay_status=? WHERE id=?").run(refund ? 'refunded' : b.pay_status, b.id);
  return { ok: true, refunded: refund };
});
R.post('/api/bookings/:id/complete-demo', (ctx) => {
  if (process.env.PACEA_DEMO === '0') throw forbid();
  const b = ownBooking(ctx, ctx.params.id);
  const d = db.prepare('SELECT owner_id FROM doctors WHERE id=?').get(b.doctor_id);
  if (d.owner_id) throw bad('This doctor completes sessions themselves.');
  if (b.status !== 'confirmed') throw bad('Only confirmed sessions can be completed.');
  db.prepare("UPDATE bookings SET status='completed' WHERE id=?").run(b.id);
  return { ok: true };
});
R.post('/api/bookings/:id/review', (ctx) => {
  const b = ownBooking(ctx, ctx.params.id);
  if (b.status !== 'completed') throw bad('You can review a session once it is completed.');
  if (db.prepare('SELECT 1 FROM reviews WHERE booking_id=?').get(b.id)) throw bad('You have already reviewed this session.');
  const stars = Number(ctx.body.stars); if (!(stars >= 1 && stars <= 5)) throw bad('Please choose a star rating.');
  db.prepare('INSERT INTO reviews(doctor_id,user_id,booking_id,alias,stars,text,created_at) VALUES(?,?,?,?,?,?,?)').run(b.doctor_id, ctx.user.id, b.id, ctx.user.alias, stars, clean(ctx.body.text, 500), Date.now());
  return { ok: true };
});
R.get('/api/bookings/:id/ics', (ctx) => {
  const b = ownBooking(ctx, ctx.params.id);
  const d = db.prepare('SELECT name FROM doctors WHERE id=?').get(b.doctor_id);
  const mins = LEN[b.length].min, [h, m] = b.slot.split(':').map(Number);
  const f = (day, hh, mm) => day.replace(/-/g, '') + 'T' + String(hh).padStart(2, '0') + String(mm).padStart(2, '0') + '00';
  const end = h * 60 + m + mins;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PACEA//EN', 'BEGIN:VEVENT', `UID:${b.id}@pacea`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${f(b.day, h, m)}`, `DTEND:${f(b.day, Math.floor(end / 60) % 24, end % 60)}`, `SUMMARY:PACEA session with ${d.name}`, `DESCRIPTION:${b.platform} · Booking ${b.id}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return { __raw: ics, type: 'text/calendar; charset=utf-8', headers: { 'Content-Disposition': `attachment; filename="pacea-${b.id}.ics"` } };
});

// ---------- calm ----------
const TECH = new Set(require('../content/techniques').map((t) => t.id));
R.post('/api/calm/log', (ctx) => {
  A.requireUser(ctx.user);
  const t = String(ctx.body.technique || ''); if (!TECH.has(t)) throw bad('Unknown technique.');
  const secs = Math.max(0, Math.min(3600, Math.round(Number(ctx.body.seconds) || 0)));
  db.prepare('INSERT INTO calm_log(user_id,technique,seconds,ts) VALUES(?,?,?,?)').run(ctx.user.id, t, secs, Date.now());
  return { ok: true };
});
R.get('/api/calm/stats', (ctx) => {
  A.requireUser(ctx.user);
  const rows = db.prepare('SELECT technique,seconds,ts FROM calm_log WHERE user_id=? ORDER BY ts DESC').all(ctx.user.id);
  const week = Date.now() - 7 * 86400e3;
  const tzOff = Number(ctx.query.tz) || 0;
  const dayKey = (ts) => ymd(new Date(ts - tzOff * 60e3));
  const days = new Set(rows.map((r) => dayKey(r.ts)));
  let streak = 0; const cur = new Date(Date.now() - tzOff * 60e3);
  if (!days.has(ymd(cur))) cur.setUTCDate(cur.getUTCDate() - 1);
  while (days.has(ymd(cur))) { streak++; cur.setUTCDate(cur.getUTCDate() - 1); }
  const by = {}; rows.forEach((r) => { by[r.technique] = (by[r.technique] || 0) + 1; });
  return { sessions: rows.length, thisWeek: rows.filter((r) => r.ts > week).length, minutes: Math.round(rows.reduce((s, r) => s + r.seconds, 0) / 60), streak, byTechnique: by };
});

// ---------- journal ----------
R.get('/api/journal', (ctx) => { A.requireUser(ctx.user); return { entries: db.prepare('SELECT id,level,text,ts FROM journal WHERE user_id=? ORDER BY ts DESC LIMIT 200').all(ctx.user.id) }; });
R.post('/api/journal', (ctx) => {
  A.requireUser(ctx.user);
  const level = Number(ctx.body.level), text = clean(ctx.body.text, 3000);
  if (!(level >= 1 && level <= 5)) throw bad('Please choose how you feel (1–5).');
  const r = db.prepare('INSERT INTO journal(user_id,level,text,ts) VALUES(?,?,?,?)').run(ctx.user.id, level, text, Date.now());
  return { id: Number(r.lastInsertRowid) };
});
R.del('/api/journal/:id', (ctx) => { A.requireUser(ctx.user); db.prepare('DELETE FROM journal WHERE id=? AND user_id=?').run(Number(ctx.params.id), ctx.user.id); return { ok: true }; });

// ---------- self-check ----------
R.post('/api/screening', (ctx) => {
  rateLimit('scr:' + (ctx.user ? ctx.user.id : ctx.ip), 30, 3600e3);
  let result;
  try { result = score(ctx.body.answers || {}); } catch (e) { throw bad(e.message); }
  if (!ctx.user) return { id: null, saved: false, ts: Date.now(), result }; // guests: scored, never stored
  const r = db.prepare('INSERT INTO screenings(user_id,answers,result,ts) VALUES(?,?,?,?)').run(ctx.user.id, JSON.stringify(ctx.body.answers), JSON.stringify(result), Date.now());
  return { id: Number(r.lastInsertRowid), saved: true, ts: Date.now(), result };
});
R.get('/api/screening/history', (ctx) => {
  A.requireUser(ctx.user);
  const rows = db.prepare('SELECT id,result,ts FROM screenings WHERE user_id=? ORDER BY ts DESC LIMIT 20').all(ctx.user.id);
  return { history: rows.map((r) => { const x = j(r.result, {}); return { id: r.id, ts: r.ts, title: x.primary && x.primary.title, key: x.primary && x.primary.key, patterns: (x.patterns || []).map((p) => ({ key: p.key, level: p.level })), safety: x.safety }; }) };
});
R.get('/api/screening/:id', (ctx) => {
  A.requireUser(ctx.user);
  const r = db.prepare('SELECT id,result,ts FROM screenings WHERE id=? AND user_id=?').get(Number(ctx.params.id), ctx.user.id);
  if (!r) throw notFound();
  return { id: r.id, ts: r.ts, result: j(r.result, {}) };
});
module.exports = { expireHolds, bookingView, doctorView, LEN };
