import { S, esc, get, post, toast, modal, fmtTs } from '../core.js';

export default async function admin(ctx) {
  if (!ctx.need('moderator')) return;
  let tab = 'doctors';
  const draw = async () => {
    const [ov, dr, cm, fb] = await Promise.all([get('/admin/overview'), get('/admin/doctors'), get('/admin/communities'), get('/admin/feedback')]);
    const pane = () => {
      if (tab === 'doctors') return dr.doctors.length ? `<div class="stack">${dr.doctors.map((d) => `<div class="card"><div class="row between" style="align-items:flex-start"><div><b>${esc(d.name)}</b> <span class="docid">${esc(d.code)}</span> <span class="badge ${d.status === 'verified' ? 'ok' : d.status === 'pending' ? 'warn' : 'bad'}">${esc(d.status)}</span><div class="sm muted">${esc(d.email || '')} · ${esc(d.title)} · ${esc(d.qual)} · Reg: ${esc(d.regNo)}</div><div class="sm">${esc(d.bio || '')}</div>
        <div class="row gap-s mt" style="margin-top:8px">${d.files.map((f) => `<a class="btn sm soft" target="_blank" rel="noopener" href="/api/admin/files/${f.id}">📄 ${esc(f.kind)} (${Math.round(f.size / 1024)} KB)</a>`).join('') || '<span class="muted sm">No documents</span>'}</div></div>
        <div class="row gap-s">${d.status !== 'verified' ? `<button class="btn sm" data-act="ap" data-id="${d.id}">Approve</button>` : ''}${d.status !== 'rejected' ? `<button class="btn sm danger" data-act="rj" data-id="${d.id}">Reject</button>` : ''}</div></div></div>`).join('')}</div>` : '<div class="card center"><p class="muted mb0">No doctor applications yet. The 8 seeded demo doctors are pre-verified.</p></div>';
      if (tab === 'communities') return cm.communities.length ? `<div class="stack">${cm.communities.map((c) => `<div class="card row between"><div><b>${esc(c.emoji)} ${esc(c.name)}</b> <span class="badge">${esc(c.hobby)}</span><div class="sm muted">by ${esc(c.creator || 'unknown')}</div><div class="sm">${esc(c.descr)}</div></div><div class="row gap-s"><button class="btn sm" data-act="cap" data-id="${c.id}">Approve</button><button class="btn sm ghost" data-act="crj" data-id="${c.id}">Reject</button></div></div>`).join('')}</div>` : '<div class="card center"><p class="muted mb0">No communities waiting.</p></div>';
      return fb.feedback.length ? `<div class="stack">${fb.feedback.map((f) => `<div class="card flat"><span class="stars">${'★'.repeat(f.stars)}</span> <b>${esc(f.alias)}</b> <span class="badge">${esc(f.category)}</span> <span class="xs muted">${fmtTs(f.ts)}</span><p class="mb0">${esc(f.text)}</p></div>`).join('')}</div>` : '<div class="card center"><p class="muted mb0">No feedback yet.</p></div>';
    };
    ctx.el.innerHTML = `<div class="wrap section" style="padding-top:30px"><h1 style="font-size:2rem">Moderation console</h1>
      <div class="grid g4"><div class="card center"><div class="stat">${ov.users}</div>members</div><div class="card center"><div class="stat">${ov.doctors}</div>verified doctors</div><div class="card center"><div class="stat">${ov.bookings}</div>bookings</div><div class="card center"><div class="stat">${ov.screenings}</div>self-checks</div></div>
      <div class="tabs mt">${[['doctors', `Doctor applications${ov.pendingDoctors ? ` (${ov.pendingDoctors})` : ''}`], ['communities', `Communities${ov.pendingCommunities ? ` (${ov.pendingCommunities})` : ''}`], ['feedback', `Feedback (${ov.feedback})`]].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab" data-k="${k}">${l}</button>`).join('')}</div>${pane()}</div>`;
  };
  await draw();
  ctx.act({
    tab: (b) => { tab = b.dataset.k; draw(); },
    ap: async (b) => { await post(`/admin/doctors/${b.dataset.id}/review`, { action: 'approve' }); toast('Approved – profile is live.'); draw(); },
    rj: (b) => modal(`<h2>Reject application</h2><div class="field"><label for="rs">Reason (shown to the applicant)</label><input id="rs" maxlength="200"></div><div class="row"><button class="btn danger" id="ok">Reject</button><button class="btn ghost" data-close>Cancel</button></div>`, { onMount: (m, close) => { m.querySelector('#ok').onclick = async () => { try { await post(`/admin/doctors/${b.dataset.id}/review`, { action: 'reject', reason: m.querySelector('#rs').value }); close(); draw(); } catch (e) { toast(e.message); } }; } }),
    cap: async (b) => { await post(`/admin/communities/${b.dataset.id}/review`, { action: 'approve' }); toast('Community approved.'); draw(); },
    crj: async (b) => { await post(`/admin/communities/${b.dataset.id}/review`, { action: 'reject' }); draw(); },
  });
}
