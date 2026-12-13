import { S, esc, get, avatar, stars, money, fmtTs } from '../core.js';
import { t } from '../i18n.js';

const card = (d) => `<div class="card hover tech">
  <div class="row" style="align-items:flex-start;flex-wrap:nowrap">${avatar(d.name)}<div style="min-width:0"><h3 style="margin-bottom:2px">${esc(d.name)}</h3><div class="sm muted">${esc(d.title)}</div>
  <div style="margin-top:6px" class="row gap-s"><span class="badge ${d.tier ? 'lav' : 'sky'}">${d.tier ? '2 years\' experience' : 'Intern'}</span><span class="docid">ID ${esc(d.code)}</span></div></div></div>
  <p class="sm mb0"><b>Focus:</b> ${esc(d.spec)}</p>
  <div class="chips">${d.langs.map((l) => `<span class="pill">${esc(l)}</span>`).join('')}</div>
  <div class="meta"><div class="row between"><div>${d.rating ? stars(d.rating) + ` <span class="xs muted">(${d.ratingCount})</span>` : '<span class="xs muted">New</span>'}</div><div class="sm">from <span class="price">${money(d.prices.m30)}</span></div></div>
  <div class="row mt" style="margin-top:12px"><a class="btn sm ghost" href="#/doctor/${d.id}">${t('View profile')}</a><a class="btn sm" href="#/book/${d.id}">${t('Book')}</a></div></div></div>`;

export default async function doctors(ctx) {
  const { doctors } = await get('/doctors');
  let tier = 'all', gender = 'all', lang = 'all';
  const langs = [...new Set(doctors.flatMap((d) => d.langs))].sort();
  const draw = () => {
    const list = doctors.filter((d) => (tier === 'all' || String(d.tier) === tier) && (gender === 'all' || d.gender === gender) && (lang === 'all' || d.langs.includes(lang)));
    ctx.el.innerHTML = `<section class="hero"><div class="wrap" style="grid-template-columns:1fr;padding-top:40px;padding-bottom:38px"><div class="narrow center"><span class="kicker">${t('Doctors')}</span><h1>${t('Choose your doctor')}</h1>
      <p class="lead" style="margin:auto">Eight verified early-career doctors – supervised medical interns and doctors with two years of experience. Every profile shows its group, qualifications and registration, and is reviewed by a moderator.</p></div></div></section>
      <div class="wrap section" style="padding-top:30px">
      <div class="card flat row" style="gap:20px;margin-bottom:24px">
        <div><label>Group</label><div class="seg">${[['all', 'All'], ['0', t('Intern doctors')], ['1', t('2 years\' experience')]].map(([k, l]) => `<button class="${tier === k ? 'on' : ''}" data-act="tier" data-k="${k}">${l}</button>`).join('')}</div></div>
        <div><label>Gender</label><div class="seg">${[['all', 'Any'], ['F', 'Female'], ['M', 'Male']].map(([k, l]) => `<button class="${gender === k ? 'on' : ''}" data-act="gender" data-k="${k}">${l}</button>`).join('')}</div></div>
        <div style="min-width:160px"><label for="lg">Language</label><select id="lg"><option value="all">Any</option>${langs.map((l) => `<option ${lang === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      </div>
      <div class="info" style="margin-bottom:22px"><b>How groups work:</b> <b>Interns</b> are final-year medical interns working under consultant supervision (more affordable). <b>2 years' experience</b> doctors are qualified medical officers with two years of clinical practice. Neither group is an emergency service.</div>
      ${list.length ? `<div class="grid auto">${list.map(card).join('')}</div>` : '<div class="card center"><p>No doctors match those filters.</p></div>'}
      <p class="xs muted mt">Prices shown are per 30 minutes. A free 15-minute introduction is available once a week. Payment in this prototype is a demo.</p></div>`;
    ctx.el.querySelector('#lg').onchange = (e) => { lang = e.target.value; draw(); };
  };
  draw();
  ctx.act({ tier: (b) => { tier = b.dataset.k; draw(); }, gender: (b) => { gender = b.dataset.k; draw(); } });
}

export async function doctor(ctx) {
  const { doctor: d } = await get('/doctors/' + ctx.params.id);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  ctx.el.innerHTML = `<div class="wrap section" style="padding-top:30px"><a href="#/doctors" class="sm">← All doctors</a>
    <div class="grid" style="grid-template-columns:1.6fr 1fr;gap:26px;margin-top:14px" id="dgrid">
    <div class="stack"><div class="card pad-l"><div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:20px">${avatar(d.name, 'lg')}<div><h1 style="font-size:2rem;margin-bottom:4px">${esc(d.name)}</h1><p class="muted">${esc(d.title)}</p>
      <div class="row gap-s"><span class="badge ${d.tier ? 'lav' : 'sky'}">${d.tier ? '2 years\' experience' : 'Medical intern'}</span><span class="docid">Doctor ID ${esc(d.code)}</span><span class="badge ok">✓ Verified by PACEA</span></div>
      <div style="margin-top:10px">${d.rating ? stars(d.rating) + ` <span class="muted sm">${d.ratingCount} review${d.ratingCount > 1 ? 's' : ''}</span>` : ''}</div></div></div></div>
      <div class="card"><h3>About</h3><p>${esc(d.bio)}</p><h4>Approach</h4><p>${esc(d.approach)}</p><h4>Can help with</h4><div class="chips">${d.topics.map((x) => `<span class="badge">${esc(x)}</span>`).join('')}</div></div>
      <div class="card"><h3>Credentials</h3><dl style="display:grid;grid-template-columns:150px 1fr;gap:8px;margin:0"><dt class="muted">Qualification</dt><dd style="margin:0">${esc(d.qual)}</dd><dt class="muted">Registration</dt><dd style="margin:0">${esc(d.regNo)}</dd><dt class="muted">Focus</dt><dd style="margin:0">${esc(d.spec)}</dd><dt class="muted">Languages</dt><dd style="margin:0">${d.langs.map(esc).join(', ')}</dd>${d.supervisor ? `<dt class="muted">Supervision</dt><dd style="margin:0">${esc(d.supervisor)}</dd>` : ''}</dl></div>
      <div class="card"><h3>Typical weekly availability</h3><div class="grid g4" style="gap:8px">${[1, 2, 3, 4, 5, 6, 0].map((w) => `<div class="card flat" style="padding:10px"><b>${days[w]}</b><div class="xs muted">${(d.avail[w] || []).join(', ') || '—'}</div></div>`).join('')}</div></div>
      <div class="card"><h3>Reviews</h3>${d.reviews.length ? d.reviews.map((r) => `<div style="margin-bottom:14px"><span class="stars">${'★'.repeat(r.stars)}</span> <b class="sm">${esc(r.alias)}</b> <span class="xs muted">${fmtTs(r.ts)}</span><p class="mb0">${esc(r.text)}</p></div>`).join('') : '<p class="muted">No reviews yet.</p>'}</div></div>
    <aside><div class="card pad-l" style="position:sticky;top:90px"><h3>Book a session</h3>
      <div class="stack"><div class="row between"><span>Free introduction · 15 min</span><b class="price">Free</b></div><div class="row between"><span>30 minutes</span><b class="price">${money(d.prices.m30)}</b></div><div class="row between"><span>60 minutes</span><b class="price">${money(d.prices.m60)}</b></div></div>
      <p class="sm muted">Video, audio or chat · Pay by UPI QR (demo)</p>
      ${d.accepting ? `<a class="btn block lg" href="#/book/${d.id}">Book now</a>` : '<button class="btn block" disabled>Not accepting new sessions</button>'}
      <p class="xs muted mt">Not an emergency service. If you are in danger call 1166 (Nepal) or 14416 (India).</p></div></aside></div></div>
    <style>@media(max-width:860px){#dgrid{grid-template-columns:1fr!important}}</style>`;
}
