import { S, esc, get, post, put, toast, modal, fmtDay, fmtTime, money, avatar } from '../core.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SL = ['10:00', '12:00', '15:00', '17:00', '19:00'];
const ST = { pending: ['Needs your reply', 'warn'], confirmed: ['Confirmed', 'ok'], completed: ['Completed', 'ok'], declined: ['Declined', 'bad'], cancelled: ['Cancelled', 'sand'] };

export default async function portal(ctx) {
  if (!ctx.need('doctor')) return;
  const { doctor: d, files, stats } = await get('/doctor/me');
  if (d.status !== 'verified') {
    ctx.el.innerHTML = `<div class="wrap section"><div class="narrow"><div class="card pad-l center">${avatar(d.name, 'lg')}<h1 style="font-size:2rem;margin-top:12px">${d.status === 'pending' ? 'Your application is being reviewed' : 'Application not approved'}</h1>
      <p class="muted">${d.status === 'pending' ? 'A PACEA moderator is checking your documents. This usually takes up to two working days. You can sign in again at any time to see the result.' : `Reason: ${esc(d.rejectReason || 'not provided')}. You can contact the PACEA team to reapply.`}</p>
      <p><span class="docid">${esc(d.code)}</span> · ${files.length} document${files.length === 1 ? '' : 's'} submitted</p></div></div></div>`; return;
  }
  let tab = 'bookings'; let bookings = [];
  const load = async () => { bookings = (await get('/doctor/bookings')).bookings; };
  await load();
  const avail = JSON.parse(JSON.stringify(d.avail));
  const draw = () => {
    const pend = bookings.filter((b) => b.status === 'pending').length;
    ctx.el.innerHTML = `<div class="wrap section" style="padding-top:30px"><div class="row between"><div class="row" style="flex-wrap:nowrap">${avatar(d.name, 'lg')}<div><h1 style="font-size:1.9rem;margin-bottom:2px">${esc(d.name)}</h1><span class="docid">${esc(d.code)}</span> <span class="badge ok">✓ Verified</span> <span class="badge ${d.tier ? 'lav' : 'sky'}">${d.tier ? '2 yrs experience' : 'Intern'}</span></div></div>
      <label class="check"><input type="checkbox" id="acc" ${d.accepting ? 'checked' : ''}> Accepting new sessions</label></div>
      <div class="grid g4 mt"><div class="card center"><div class="stat">${pend}</div>needs reply</div><div class="card center"><div class="stat">${stats.confirmed || 0}</div>confirmed</div><div class="card center"><div class="stat">${stats.completed || 0}</div>completed</div><div class="card center"><div class="stat">${bookings.length}</div>total</div></div>
      <div class="tabs mt">${[['bookings', 'Sessions'], ['avail', 'Availability'], ['profile', 'Profile']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab" data-k="${k}">${l}</button>`).join('')}</div><div id="tp">${pane()}</div></div>`;
    ctx.el.querySelector('#acc').onchange = async (e) => { d.accepting = e.target.checked; await put('/doctor/profile', { ...d, accepting: d.accepting }); toast(d.accepting ? 'You are accepting sessions.' : 'Paused new sessions.'); };
    if (tab === 'profile') ctx.el.querySelector('#pf').onsubmit = async (e) => { e.preventDefault(); const g = (i) => ctx.el.querySelector('#' + i).value; try { const r = await put('/doctor/profile', { bio: g('bio'), approach: g('ap'), spec: g('sp'), topics: g('tp2').split(',').map((s) => s.trim()).filter(Boolean), langs: g('lg').split(',').map((s) => s.trim()).filter(Boolean), accepting: d.accepting }); Object.assign(d, r.doctor); toast('Profile saved.'); } catch (er) { toast(er.message); } };
  };
  const pane = () => {
    if (tab === 'bookings') return bookings.length ? `<div class="stack">${bookings.map((b) => `<div class="card"><div class="row between" style="align-items:flex-start"><div><b>${esc(b.patient.alias)}</b> <span class="muted sm">${b.patient.age ? b.patient.age + ' yrs' : ''} ${esc(b.patient.gender || '')}</span><div class="sm muted">${fmtDay(b.day, true)} · ${fmtTime(b.slot)} · ${esc(b.lengthLabel)} · ${esc(b.platform)} · ${esc(b.lang)}</div>
      <div class="chips" style="margin-top:6px">${b.topics.map((x) => `<span class="badge">${esc(x)}</span>`).join('')}</div>${b.note ? `<p class="sm" style="margin:8px 0 0">“${esc(b.note)}”</p>` : ''}<div class="sm muted">${b.amount ? money(b.amount) + ' · ' + esc(b.payStatus) + ' (demo)' : 'Free introduction'}</div></div>
      <div style="text-align:right"><span class="badge ${ST[b.status][1]}">${ST[b.status][0]}</span><div class="row gap-s" style="justify-content:flex-end;margin-top:10px">
        ${b.status === 'pending' ? `<button class="btn sm" data-act="st" data-id="${b.id}" data-s="confirmed">Confirm</button><button class="btn sm ghost" data-act="decl" data-id="${b.id}">Decline</button>` : ''}
        ${b.status === 'confirmed' ? `<button class="btn sm" data-act="st" data-id="${b.id}" data-s="completed">Mark complete</button><button class="btn sm danger" data-act="esc" data-id="${b.id}" title="Emergency contact – logged and visible to the patient">⚠ Safety concern</button>` : ''}</div></div></div></div>`).join('')}</div>` : '<div class="card center"><p class="muted mb0">No sessions yet. They will appear here once patients book you.</p></div>';
    if (tab === 'avail') return `<div class="card"><p class="muted">Tick the times you are usually free. Patients can book these slots up to three weeks ahead.</p><div class="tablewrap"><table><thead><tr><th>Day</th>${SL.map((s) => `<th>${fmtTime(s)}</th>`).join('')}</tr></thead><tbody>${[1, 2, 3, 4, 5, 6, 0].map((w) => `<tr><td><b>${DAYS[w]}</b></td>${SL.map((s) => `<td><input type="checkbox" style="width:20px;height:20px" data-w="${w}" data-s="${s}" ${(avail[w] || []).includes(s) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="mt"><button class="btn" data-act="saveav">Save availability</button></p></div>`;
    return `<div class="card"><form id="pf"><div class="field"><label for="bio">Bio</label><textarea id="bio" maxlength="600">${esc(d.bio || '')}</textarea></div><div class="field"><label for="ap">Approach</label><textarea id="ap" maxlength="300">${esc(d.approach || '')}</textarea></div><div class="grid g2"><div class="field"><label for="sp">Focus</label><input id="sp" value="${esc(d.spec || '')}"></div><div class="field"><label for="lg">Languages (comma separated)</label><input id="lg" value="${esc(d.langs.join(', '))}"></div></div><div class="field"><label for="tp2">Topics (comma separated)</label><input id="tp2" value="${esc(d.topics.join(', '))}"></div><button class="btn">Save profile</button></form></div>`;
  };
  draw();
  ctx.act({
    tab: (b) => { tab = b.dataset.k; draw(); },
    st: async (b) => { try { await post(`/doctor/bookings/${b.dataset.id}/status`, { status: b.dataset.s }); toast('Updated.'); await load(); draw(); } catch (e) { toast(e.message); } },
    decl: (b) => modal(`<h2>Decline this session?</h2><div class="field"><label for="rr">Short reason (shown to the patient)</label><input id="rr" maxlength="200" placeholder="e.g. Unavailable at that time – please choose another slot"></div><div class="row"><button class="btn danger" id="dc">Decline</button><button class="btn ghost" data-close>Back</button></div>`, { onMount: (m, close) => { m.querySelector('#dc').onclick = async () => { try { await post(`/doctor/bookings/${b.dataset.id}/status`, { status: 'declined', reason: m.querySelector('#rr').value }); close(); await load(); draw(); } catch (e) { toast(e.message); } }; } }),
    esc: (b) => modal(`<h2 style="color:var(--bad)">Safety concern</h2><p class="sm">Use only if you believe the patient is at serious risk. You will see their emergency contact; this access is <b>logged and visible to the patient</b>.</p><div class="field"><label for="er">Describe the concern</label><textarea id="er" maxlength="300"></textarea></div><div class="row"><button class="btn danger" id="ec">Reveal emergency contact</button><button class="btn ghost" data-close>Cancel</button></div>`, { onMount: (m) => { m.querySelector('#ec').onclick = async () => { try { const r = await post(`/doctor/bookings/${b.dataset.id}/escalate`, { reason: m.querySelector('#er').value }); m.querySelector('.modal').innerHTML = `<h2>Emergency contact</h2><div class="card"><b>${esc(r.contact.relationship)}</b><br><a class="btn" href="tel:${esc(r.contact.phone)}">📞 ${esc(r.contact.phone)}</a></div><p class="sm muted mt">Access logged. <button class="btn ghost sm" data-close>Close</button></p>`; } catch (e) { toast(e.message); } }; } }),
    saveav: async () => { ctx.el.querySelectorAll('[data-w]').forEach((c) => { const w = c.dataset.w; avail[w] = avail[w] || []; const has = avail[w].includes(c.dataset.s); if (c.checked && !has) avail[w].push(c.dataset.s); if (!c.checked && has) avail[w] = avail[w].filter((x) => x !== c.dataset.s); }); try { await put('/doctor/availability', { avail }); toast('Availability saved.'); } catch (e) { toast(e.message); } },
  });
}
