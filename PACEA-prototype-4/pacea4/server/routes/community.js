'use strict';
const R = require('../lib/router');
const { db, j, tx } = require('../lib/db');
const A = require('../lib/auth');
const { bad, notFound, forbid, rateLimit, clean } = require('../lib/http');
const bot = require('../lib/bot');

const CHANNELS = [
  { id: 'general', name: 'general', desc: 'Everyday chat' },
  { id: 'introductions', name: 'introductions', desc: 'Say hello' },
  { id: 'share', name: 'share-your-work', desc: 'Show what you are making or doing' },
  { id: 'support', name: 'peer-support', desc: 'Kind, peer-to-peer support (not professional advice)' },
];
const EMOJI = ['❤️', '👍', '🙏', '😊', '🌿', '😢'];

function commView(c, uid) {
  const real = db.prepare('SELECT COUNT(*) n FROM community_members WHERE community_id=?').get(c.id).n;
  const joined = uid ? !!db.prepare('SELECT 1 FROM community_members WHERE community_id=? AND user_id=?').get(c.id, uid) : false;
  const rsvp = db.prepare('SELECT COUNT(*) n FROM events_rsvp WHERE community_id=?').get(c.id).n;
  const mine = uid ? !!db.prepare('SELECT 1 FROM events_rsvp WHERE community_id=? AND user_id=?').get(c.id, uid) : false;
  return { id: c.id, slug: c.slug, name: c.name, hobby: c.hobby, emoji: c.emoji, ageGroup: c.age_group, schedule: c.schedule, descr: c.descr, color: c.color, status: c.status, members: c.seed_members + real, joined, rsvp: rsvp + 6, rsvpMine: mine, mine: c.created_by === uid };
}
const getComm = (id) => { const c = db.prepare("SELECT * FROM communities WHERE id=? AND status='approved'").get(Number(id)); if (!c) throw notFound('Community not found.'); return c; };
const isMember = (cid, uid) => !!db.prepare('SELECT 1 FROM community_members WHERE community_id=? AND user_id=?').get(cid, uid);

R.get('/api/communities', (ctx) => {
  const uid = ctx.user ? ctx.user.id : null;
  const rows = db.prepare("SELECT * FROM communities WHERE status='approved' ORDER BY seed_members DESC").all();
  const pending = uid ? db.prepare("SELECT * FROM communities WHERE status='pending' AND created_by=?").all(uid) : [];
  return { communities: rows.map((c) => commView(c, uid)), pending: pending.map((c) => commView(c, uid)), channels: CHANNELS };
});
R.post('/api/communities', (ctx) => {
  A.requireRole(ctx.user, 'user');
  rateLimit('newcomm:' + ctx.user.id, 3, 86400e3);
  const b = ctx.body, name = clean(b.name, 40), descr = clean(b.descr, 200), hobby = clean(b.hobby, 30);
  if (name.length < 3 || descr.length < 10) throw bad('Please give your community a name and a short description (at least 10 characters).');
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Math.floor(Math.random() * 900 + 100);
  const r = db.prepare("INSERT INTO communities(slug,name,hobby,emoji,age_group,schedule,descr,color,status,created_by,seed_members,created_at) VALUES(?,?,?,?,?,?,?,?,'pending',?,0,?)")
    .run(slug, name, hobby || 'Other', clean(b.emoji, 4) || '🌿', clean(b.ageGroup, 12) || 'All ages', clean(b.schedule, 40) || 'To be decided', descr, '#D8E6EA', ctx.user.id, Date.now());
  return { id: Number(r.lastInsertRowid), status: 'pending' };
});
R.post('/api/communities/:id/join', (ctx) => {
  A.requireRole(ctx.user, 'user');
  const c = getComm(ctx.params.id);
  if (!isMember(c.id, ctx.user.id)) {
    db.prepare('INSERT INTO community_members(community_id,user_id,joined_at) VALUES(?,?,?)').run(c.id, ctx.user.id, Date.now());
    bot.welcome(c, ctx.user);
  }
  return { community: commView(c, ctx.user.id) };
});
R.post('/api/communities/:id/leave', (ctx) => {
  A.requireUser(ctx.user);
  db.prepare('DELETE FROM community_members WHERE community_id=? AND user_id=?').run(Number(ctx.params.id), ctx.user.id);
  return { ok: true };
});
R.post('/api/communities/:id/rsvp', (ctx) => {
  A.requireRole(ctx.user, 'user');
  const c = getComm(ctx.params.id);
  const has = db.prepare('SELECT 1 FROM events_rsvp WHERE community_id=? AND user_id=?').get(c.id, ctx.user.id);
  if (has) db.prepare('DELETE FROM events_rsvp WHERE community_id=? AND user_id=?').run(c.id, ctx.user.id);
  else db.prepare('INSERT INTO events_rsvp(community_id,user_id) VALUES(?,?)').run(c.id, ctx.user.id);
  return { community: commView(c, ctx.user.id) };
});
R.get('/api/communities/:id/members', (ctx) => {
  A.requireUser(ctx.user);
  const c = getComm(ctx.params.id);
  const real = db.prepare('SELECT u.alias FROM community_members m JOIN users u ON u.id=m.user_id WHERE m.community_id=? ORDER BY m.joined_at DESC LIMIT 30').all(c.id).map((r) => ({ alias: r.alias, sim: false }));
  const sims = bot.personasFor(c.slug).map((p) => ({ alias: p.alias, avatar: p.av, sim: true, bio: p.bio }));
  return { members: [...sims, ...real] };
});

function msgView(m, uid) {
  const rx = j(m.rx, {}); const counts = {}; const mine = [];
  for (const [e, ids] of Object.entries(rx)) { counts[e] = ids.length; if (uid && ids.includes(uid)) mine.push(e); }
  return { id: m.id, alias: m.alias, avatar: m.avatar, sim: !!m.is_sim, text: m.text, replyTo: m.reply_to, ts: m.ts, mine: uid && m.user_id === uid, rx: counts, myRx: mine };
}
R.get('/api/communities/:id/messages', (ctx) => {
  A.requireUser(ctx.user);
  const c = getComm(ctx.params.id);
  if (!isMember(c.id, ctx.user.id)) throw forbid('Join this community to read and send messages.');
  const channel = CHANNELS.some((x) => x.id === ctx.query.channel) ? ctx.query.channel : 'general';
  const since = Number(ctx.query.since) || 0, now = Date.now();
  const rows = since
    ? db.prepare('SELECT * FROM messages WHERE community_id=? AND channel=? AND id>? AND ts<=? ORDER BY id LIMIT 100').all(c.id, channel, since, now)
    : db.prepare('SELECT * FROM (SELECT * FROM messages WHERE community_id=? AND channel=? AND ts<=? ORDER BY id DESC LIMIT 60) ORDER BY id').all(c.id, channel, now);
  const typing = db.prepare('SELECT DISTINCT alias FROM messages WHERE community_id=? AND channel=? AND ts>? AND is_sim=1').all(c.id, channel, now).map((r) => r.alias);
  // reactions can change on old messages: send current counts for the window too
  return { messages: rows.map((m) => msgView(m, ctx.user.id)), typing, now };
});
R.post('/api/communities/:id/messages', (ctx) => {
  A.requireRole(ctx.user, 'user');
  rateLimit('msg:' + ctx.user.id, 30, 60e3);
  const c = getComm(ctx.params.id);
  if (!isMember(c.id, ctx.user.id)) throw forbid('Join this community first.');
  const channel = CHANNELS.some((x) => x.id === ctx.body.channel) ? ctx.body.channel : 'general';
  const text = clean(ctx.body.text, 600);
  if (!text) throw bad('Write a message first.');
  const replyTo = ctx.body.replyTo ? Number(ctx.body.replyTo) : null;
  const r = db.prepare('INSERT INTO messages(community_id,channel,user_id,alias,is_sim,text,reply_to,ts) VALUES(?,?,?,?,0,?,?,?)').run(c.id, channel, ctx.user.id, ctx.user.alias, text, replyTo, Date.now());
  const sim = bot.reply({ community: c, channel, user: ctx.user, text, replyTo: Number(r.lastInsertRowid) });
  return { id: Number(r.lastInsertRowid), simReplyAt: sim ? sim.ts : null, intent: sim ? sim.intent : null };
});
R.post('/api/messages/:id/react', (ctx) => {
  A.requireUser(ctx.user);
  const e = String(ctx.body.emoji || ''); if (!EMOJI.includes(e)) throw bad('Unsupported reaction.');
  const m = db.prepare('SELECT * FROM messages WHERE id=?').get(Number(ctx.params.id)); if (!m) throw notFound();
  if (!isMember(m.community_id, ctx.user.id)) throw forbid();
  const rx = j(m.rx, {}); const ids = rx[e] || [];
  const i = ids.indexOf(ctx.user.id); if (i >= 0) ids.splice(i, 1); else ids.push(ctx.user.id);
  if (ids.length) rx[e] = ids; else delete rx[e];
  db.prepare('UPDATE messages SET rx=? WHERE id=?').run(JSON.stringify(rx), m.id);
  return { message: msgView({ ...m, rx: JSON.stringify(rx) }, ctx.user.id) };
});
module.exports = { EMOJI };
