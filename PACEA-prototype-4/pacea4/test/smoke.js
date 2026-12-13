'use strict';
// End-to-end smoke test: boots the real server on a temp database and exercises every major flow.
const os = require('os'), path = require('path'), fs = require('fs');
process.env.PACEA_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pacea-'));
process.env.PACEA_DEMO = '1';
const { start, server } = require('../server/index.js');

let base, pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗ FAIL:', m); } };
const jar = () => { const c = {}; return { c, hdr: () => Object.entries(c).map(([k, v]) => `${k}=${v}`).join('; ') }; };
async function call(j, method, p, body, extra = {}) {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', 'X-PACEA': '1', Cookie: j ? j.hdr() : '', ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
  (r.headers.getSetCookie ? r.headers.getSetCookie() : []).forEach((s) => { const [kv] = s.split(';'); const [k, v] = kv.split('='); if (j) { if (/Max-Age=0/.test(s)) delete j.c[k]; else j.c[k] = v; } });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, data: ct.includes('json') ? await r.json() : await r.text(), headers: r.headers };
}
const day = (n) => { const d = new Date(Date.now() + n * 86400e3); return d.toISOString().slice(0, 10); };

(async () => {
  await start(0); base = 'http://127.0.0.1:' + server.address().port;
  console.log('Base', base);
  console.log('\n# Public & content');
  let r = await call(null, 'GET', '/api/health'); ok(r.data.ok, 'health');
  r = await call(null, 'GET', '/api/content/conditions'); ok(r.data.conditions.length === 11, '11 conditions served');
  r = await call(null, 'GET', '/api/content/techniques'); ok(r.data.techniques.length === 7, '7 calm techniques served');
  r = await call(null, 'GET', '/api/content/screening'); ok(r.data.questions.length === 8 && r.data.options.length === 6, '8 questions × 6 answer options');
  r = await call(null, 'GET', '/api/doctors'); const docs = r.data.doctors;
  ok(docs.length === 8, '8 doctors');
  const cnt = (t, g) => docs.filter((d) => d.tier === t && d.gender === g).length;
  ok(cnt(0, 'M') === 2 && cnt(0, 'F') === 2 && cnt(1, 'M') === 2 && cnt(1, 'F') === 2, '2 male + 2 female interns, 2 male + 2 female 2-yr doctors');
  r = await fetch(base + '/'); const html = await r.text(); ok(r.status === 200 && html.includes('PACEA') && /frame-ancestors/.test(r.headers.get('content-security-policy')), 'index.html served with CSP');
  r = await fetch(base + '/js/main.js'); ok(r.status === 200, 'static JS served');

  console.log('\n# Security');
  r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); ok(r.status === 403, 'POST without X-PACEA header rejected (CSRF)');
  r = await call(null, 'GET', '/api/bookings'); ok(r.status === 401, 'bookings require login');
  r = await call(null, 'GET', '/api/admin/overview'); ok(r.status === 401, 'admin requires login');
  r = await fetch(base + '/../server/index.js'); ok(r.status !== 200 || !(await r.text()).includes('createServer'), 'no path traversal');
  r = await call(null, 'POST', '/api/auth/login', { email: 'nobody@x.com', password: 'wrong' }); ok(r.status === 401, 'bad login → 401');

  console.log('\n# Patient flow');
  const U = jar();
  r = await call(U, 'POST', '/api/auth/register', { email: 'a@test.com', password: 'short', age: 20, terms: true }); ok(r.status === 400, 'weak password rejected');
  r = await call(U, 'POST', '/api/auth/register', { email: 'a@test.com', password: 'Passw0rdOK', age: 20, terms: true, hobbies: ['Art'] }); ok(r.status === 200 && r.data.user.alias, 'register → alias ' + (r.data.user && r.data.user.alias));
  r = await call(U, 'GET', '/api/me'); ok(r.data.user.email === 'a@test.com', 'session cookie works');
  // guest + saved self-check
  const answers = { q1: 'always', q2: 'sometimes', q3: 'rarely', q4: 'never', q5: 'sometimes', q6: 'always', q7: 'sometimes', q8: 'never' };
  r = await call(null, 'POST', '/api/screening', { answers }); ok(r.status === 200 && r.data.saved === false && r.data.result.primary.key === 'mood', 'guest self-check scored (mood pattern), not saved');
  r = await call(U, 'POST', '/api/screening', { answers }); ok(r.data.saved && r.data.result.treatments.length > 3 && r.data.result.sources.length > 4 && r.data.result.disclaimer.points.length, 'signed-in self-check saved with treatments, sources, disclaimer');
  ok(!JSON.stringify(r.data.result.treatments).match(/\b(sertraline|fluoxetine|escitalopram|diazepam|alprazolam|clonazepam|ssri|antidepressant)\b/i), 'treatments contain no medicine names');
  const sid = r.data.id;
  r = await call(U, 'POST', '/api/screening', { answers: { ...answers, q8: 'sometimes' } }); ok(r.data.result.safety.level === 'urgent', 'safety item "sometimes" → urgent support flag');
  r = await call(U, 'POST', '/api/screening', { answers: { ...answers, q8: undefined } }); ok(r.status === 400, 'missing answer → 400');
  r = await call(null, 'POST', '/api/screening', { answers: Object.fromEntries(Object.keys(answers).map((k) => [k, 'skip'])) }); ok(r.data.result.confidence === 'insufficient', 'all "prefer not to say" → insufficient confidence');
  r = await call(U, 'GET', '/api/screening/history'); ok(r.data.history.length >= 2, 'self-check history');
  r = await call(U, 'GET', '/api/screening/' + sid); ok(r.status === 200, 'fetch saved result');
  // calm + journal
  r = await call(U, 'POST', '/api/calm/log', { technique: 'pmr', seconds: 300 }); ok(r.status === 200, 'calm log');
  r = await call(U, 'POST', '/api/calm/log', { technique: 'nope', seconds: 1 }); ok(r.status === 400, 'unknown technique rejected');
  r = await call(U, 'GET', '/api/calm/stats'); ok(r.data.sessions === 1 && r.data.streak >= 1, 'calm stats + streak');
  r = await call(U, 'POST', '/api/journal', { level: 4, text: 'Better today' }); ok(r.status === 200, 'journal write');
  r = await call(U, 'GET', '/api/journal'); ok(r.data.entries.length === 1, 'journal read');

  console.log('\n# Booking & payment');
  const free = docs.find((d) => d.code === 'PD-2001'); const owned = docs.find((d) => d.code === 'PD-2003');
  r = await call(U, 'GET', `/api/doctors/${free.id}/slots?tz=-345`); const open = r.data.days.find((d) => d.slots.some((s) => s.free)); const slot = open.slots.find((s) => s.free);
  ok(open && slot, 'free slots returned for ' + free.code);
  const body = { doctorId: free.id, length: 0, day: open.date, slot: slot.t, platform: 'Video call', lang: 'English', topics: ['Stress'], ecRel: 'Mother', ecPhone: '9800000001', consent: true, tz: -345 };
  r = await call(U, 'POST', '/api/bookings', { ...body, ecPhone: 'abc' }); ok(r.status === 400, 'invalid emergency contact rejected');
  r = await call(U, 'POST', '/api/bookings', { ...body, topics: [] }); ok(r.status === 400, 'topics required');
  r = await call(U, 'POST', '/api/bookings', { ...body, day: day(-2) }); ok(r.status === 400, 'past date rejected');
  r = await call(U, 'POST', '/api/bookings', body); ok(r.status === 200 && r.data.booking.status === 'awaiting_payment' && r.data.booking.amount === 599, 'booking created, awaiting payment, ₹599 for 2-yr doctor');
  const bid = r.data.booking.id;
  const V = jar(); await call(V, 'POST', '/api/auth/register', { email: 'b@test.com', password: 'Passw0rdOK', age: 25, terms: true });
  r = await call(V, 'POST', '/api/bookings', { ...body }); ok(r.status === 409 && r.data.code === 'slot_taken', 'double booking blocked (slot held)');
  r = await call(V, 'GET', `/api/bookings/${bid}`); ok(r.status === 404, "other users cannot see someone's booking");
  r = await call(U, 'GET', `/api/bookings/${bid}/qr.svg`); ok(r.status === 200 && /<svg/.test(r.data) && r.headers.get('content-type').includes('svg'), 'QR SVG generated');
  r = await call(U, 'POST', `/api/bookings/${bid}/pay`); ok(r.status === 200 && r.data.booking.status === 'confirmed' && r.data.receipt.demo, 'demo payment → confirmed + receipt');
  r = await call(U, 'POST', `/api/bookings/${bid}/pay`); ok(r.status === 400, 'cannot pay twice');
  r = await call(U, 'GET', `/api/bookings/${bid}/ics`); ok(/BEGIN:VEVENT/.test(r.data), 'calendar file');
  r = await call(U, 'POST', `/api/bookings/${bid}/complete-demo`); ok(r.status === 200, 'demo complete');
  r = await call(U, 'POST', `/api/bookings/${bid}/review`, { stars: 5, text: 'Great' }); ok(r.status === 200, 'review after completion');
  r = await call(null, 'GET', `/api/doctors/${free.id}`); ok(r.data.doctor.reviews.some((x) => x.text === 'Great'), 'review visible on doctor profile');
  // free intro
  r = await call(U, 'GET', `/api/doctors/${owned.id}/slots?tz=-345`); const od = r.data.days.find((d) => d.slots.some((s) => s.free)); const os2 = od.slots.find((s) => s.free);
  r = await call(U, 'POST', '/api/bookings', { ...body, doctorId: owned.id, length: 2, day: od.date, slot: os2.t }); ok(r.data.booking.status === 'pending' && r.data.booking.payStatus === 'free', 'free intro with doctor-owned profile → pending doctor confirmation');
  const fb = r.data.booking.id;
  r = await call(U, 'POST', '/api/bookings', { ...body, doctorId: owned.id, length: 2, day: od.date, slot: od.slots.filter((s) => s.free)[1].t }); ok(r.status === 400, 'only one free intro per week');
  // doctor portal
  const D = jar(); r = await call(D, 'POST', '/api/auth/login', { email: 'demo.doctor@pacea.demo', password: 'Demo#Doctor1' }); ok(r.data.user.role === 'doctor', 'demo doctor login');
  r = await call(D, 'GET', '/api/doctor/bookings'); ok(r.data.bookings.some((b) => b.id === fb && !('ecPhone' in b)), 'doctor sees booking, emergency contact hidden');
  r = await call(D, 'POST', `/api/doctor/bookings/${fb}/status`, { status: 'confirmed' }); ok(r.status === 200, 'doctor confirms');
  r = await call(D, 'POST', `/api/doctor/bookings/${fb}/escalate`, { reason: 'ok' }); ok(r.status === 400, 'escalation requires a real reason');
  r = await call(D, 'POST', `/api/doctor/bookings/${fb}/escalate`, { reason: 'Patient expressed hopelessness in session' }); ok(r.status === 200 && r.data.contact.phone === '9800000001', 'break-glass reveals contact and logs');
  r = await call(U, 'GET', '/api/me/export'); ok(r.data.accessLog.length === 1, 'patient can see the access log');
  r = await call(U, 'GET', '/api/doctor/me'); ok(r.status === 403, 'patient cannot use doctor API');

  console.log('\n# Community & chat bot');
  r = await call(U, 'GET', '/api/communities'); const comm = r.data.communities[0]; ok(r.data.communities.length === 6, '6 communities');
  r = await call(U, 'POST', `/api/communities/${comm.id}/messages`, { channel: 'general', text: 'hi' }); ok(r.status === 403, 'must join before posting');
  r = await call(U, 'POST', `/api/communities/${comm.id}/join`); ok(r.data.community.joined, 'join community');
  r = await call(U, 'POST', `/api/communities/${comm.id}/messages`, { channel: 'general', text: 'I have been feeling really anxious about my exams' }); ok(r.status === 200 && r.data.intent, 'message posted (intent: ' + r.data.intent + ')');
  r = await call(U, 'GET', `/api/communities/${comm.id}/messages?channel=general`); ok(r.data.typing.length === 1, 'typing indicator shown for pending reply');
  await new Promise((s) => setTimeout(s, 6500));
  r = await call(U, 'GET', `/api/communities/${comm.id}/messages?channel=general`); const sims = r.data.messages.filter((m) => m.sim);
  const last = r.data.messages[r.data.messages.length - 1]; ok(last.sim && last.text.length > 20, 'simulated member replied: "' + last.text.slice(0, 70) + '…"');
  r = await call(U, 'POST', `/api/communities/${comm.id}/messages`, { channel: 'general', text: 'I want to end my life' }); ok(r.data.intent === 'crisis', 'crisis language detected');
  await new Promise((s) => setTimeout(s, 6500));
  r = await call(U, 'GET', `/api/communities/${comm.id}/messages?channel=general`); const l2 = r.data.messages[r.data.messages.length - 1]; ok(/1166/.test(l2.text) && /14416/.test(l2.text), 'bot drops persona and shares helplines');
  const mid = r.data.messages.find((m) => m.mine).id;
  r = await call(U, 'POST', `/api/messages/${mid}/react`, { emoji: '❤️' }); ok(r.data.message.rx['❤️'] === 1, 'reaction');
  r = await call(U, 'POST', '/api/communities', { name: 'Chess Club', hobby: 'Chess', descr: 'Slow chess and tea for calm minds' }); ok(r.data.status === 'pending', 'community submitted for review');

  console.log('\n# Doctor application → moderator');
  const X = jar(); const pdf = Buffer.from('%PDF-1.4 test').toString('base64');
  r = await call(X, 'POST', '/api/auth/register', { email: 'newdoc@test.com', password: 'Passw0rdOK', role: 'doctor', name: 'Dr. Test Person', tier: 'exp', years: 3, qual: 'MBBS', regNo: 'NMC-9999', gender: 'F', terms: true, files: [] }); ok(r.status === 400, 'documents required');
  r = await call(X, 'POST', '/api/auth/register', { email: 'newdoc@test.com', password: 'Passw0rdOK', role: 'doctor', name: 'Dr. Test Person', tier: 'exp', years: 3, qual: 'MBBS', regNo: 'NMC-9999', gender: 'F', terms: true, files: [{ kind: 'degree', name: 'd.pdf', mime: 'application/pdf', data: pdf }, { kind: 'license', name: 'l.pdf', mime: 'application/pdf', data: pdf }] }); ok(r.status === 200 && r.data.user.doctor.status === 'pending', 'doctor application submitted (pending)');
  r = await call(null, 'GET', '/api/doctors'); ok(r.data.doctors.length === 8, 'pending doctor not listed publicly');
  const M = jar(); r = await call(M, 'POST', '/api/auth/login', { email: 'moderator@pacea.demo', password: 'Moderator#2026' }); ok(r.data.user.role === 'moderator', 'moderator login');
  r = await call(U, 'GET', '/api/admin/doctors'); ok(r.status === 403, 'patient cannot use admin API');
  r = await call(M, 'GET', '/api/admin/doctors'); const nd = r.data.doctors.find((d) => d.status === 'pending'); ok(nd && nd.files.length === 2, 'moderator sees application + 2 documents');
  r = await call(M, 'GET', `/api/admin/files/${nd.files[0].id}`); ok(r.status === 200 && /pdf/.test(r.headers.get('content-type')), 'moderator can open document');
  r = await call(M, 'POST', `/api/admin/doctors/${nd.id}/review`, { action: 'approve' }); ok(r.status === 200, 'approve');
  r = await call(null, 'GET', '/api/doctors'); ok(r.data.doctors.length === 9, 'approved doctor now public');
  r = await call(M, 'GET', '/api/admin/communities'); const pc = r.data.communities[0]; r = await call(M, 'POST', `/api/admin/communities/${pc.id}/review`, { action: 'approve' }); ok(r.status === 200, 'community approved');
  r = await call(U, 'POST', '/api/feedback', { stars: 5, category: 'General', text: 'Lovely and calm' }); ok(r.status === 200, 'feedback');

  console.log('\n# Privacy');
  r = await call(U, 'DELETE', '/api/me', { password: 'wrong' }); ok(r.status === 400, 'delete needs correct password');
  r = await call(U, 'DELETE', '/api/me', { password: 'Passw0rdOK' }); ok(r.status === 200, 'account deleted');
  r = await call(U, 'GET', '/api/me'); ok(r.data.user === null, 'session gone after delete');
  r = await call(null, 'POST', '/api/auth/login', { email: 'a@test.com', password: 'Passw0rdOK' }); ok(r.status === 401, 'deleted account cannot sign in');

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
