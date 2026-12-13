import { esc, cached, sourceChips } from '../core.js';

const GROUPS = { all: 'All topics', mood: 'Mood', anx: 'Anxiety & stress', sleep: 'Sleep', other: 'Other conditions', safety: 'Safety' };
const GROUP_OF = { depression: 'mood', bipolar: 'mood', loneliness: 'mood', anxiety: 'anx', stress: 'anx', ocd: 'anx', trauma: 'anx', sleep: 'sleep', eating: 'other', psychosis: 'other', suicide: 'safety' };

export default async function learn(ctx) {
  const cd = await cached('cond', '/content/conditions');
  if (ctx.params.id) return detail(ctx, cd);
  const { conditions, learn: L, sources } = cd;
  let tab = ctx.query.tab || 'topics', g = 'all';
  const draw = () => {
    ctx.el.innerHTML = `
    <section class="hero" style="--hero:var(--hero)"><div class="wrap" style="grid-template-columns:1fr;padding-top:42px;padding-bottom:40px">
      <div class="narrow center"><span class="kicker">Learn</span><h1>Understand your mind, without the jargon</h1>
      <p class="lead" style="margin:auto">Short, kind, evidence-based guides. Every claim cites its source – WHO fact sheets, NICE guidelines, NIMH and peer-reviewed trials. Verified December 2026.</p></div></div></section>
    <div class="wrap section" style="padding-top:34px">
      <div class="tabs" role="tablist">${[['topics', 'Conditions'], ['therapies', 'Treatments that work'], ['wellbeing', 'Everyday wellbeing'], ['myths', 'Myths vs facts'], ['support', 'Supporting someone']].map(([k, l]) => `<button role="tab" class="${tab === k ? 'on' : ''}" data-act="tab" data-k="${k}">${l}</button>`).join('')}</div>
      <div id="pane" class="fade-in">${pane()}</div>
    </div>`;
  };
  const pane = () => {
    if (tab === 'topics') {
      const list = conditions.filter((c) => g === 'all' || GROUP_OF[c.id] === g);
      return `<div class="chips" style="margin-bottom:22px">${Object.entries(GROUPS).map(([k, l]) => `<button class="chip ${g === k ? 'on' : ''}" data-act="grp" data-k="${k}">${l}</button>`).join('')}</div>
      <div class="grid auto">${list.map((c) => `<a class="card hover tech" href="#/learn/${c.id}"><div class="feat"><div class="ico ${c.accent}">${c.icon}</div><div><h3>${esc(c.name)}</h3><p class="mb0 muted sm">${esc(c.tagline)}</p></div></div><div class="stat" style="font-size:1.4rem;margin-top:8px">${esc(c.stat.num)}</div><div class="xs muted">${esc(c.stat.label)}</div><div class="meta">${sourceChips(c.sources.slice(0, 3), sources, true)}</div></a>`).join('')}</div>`;
    }
    if (tab === 'therapies') return `<div class="sec-head"><h2>Treatments with good evidence</h2><p class="muted">Talking therapies and skills-based approaches recommended by WHO and NICE. Medicines are a separate conversation to have with your doctor and are not covered here.</p></div>
      <div class="grid g2">${L.therapies.map((x) => `<div class="card"><h3>${esc(x.name)}</h3><p class="mb0"><span class="badge">Best for</span> ${esc(x.best)}</p><p style="margin-top:10px">${esc(x.what)}</p>${sourceChips(x.src, sources)}</div>`).join('')}</div>`;
    if (tab === 'wellbeing') return `<div class="sec-head"><h2>Six everyday foundations</h2><p class="muted">Small habits protect mental health. From NIMH and APA self-care guidance and WHO evidence on social connection.</p></div>
      <div class="grid g3">${L.pillars.map((p) => `<div class="card"><div class="ico">${p.icon}</div><h3 style="margin-top:12px">${esc(p.t)}</h3><p class="mb0">${esc(p.d)}</p><div style="margin-top:10px">${sourceChips([p.src], sources)}</div></div>`).join('')}</div>
      <div class="card tint mt"><h3>When to seek help</h3><ul class="ticks">${L.redflags.map((r) => `<li>${esc(r)}</li>`).join('')}</ul><a class="btn" href="#/doctors">Talk to a doctor</a></div>`;
    if (tab === 'myths') return `<div class="sec-head"><h2>Myths vs facts</h2></div><div class="stack">${L.myths.map((m) => `<div><div class="mf"><div class="m"><b style="color:var(--bad)">Myth</b>${esc(m.m)}</div><div class="f"><b style="color:var(--ok)">Fact</b>${esc(m.f)}<div style="margin-top:8px">${sourceChips([m.src], sources)}</div></div></div></div>`).join('')}</div>`;
    return `<div class="sec-head"><h2>${esc(L.support.title)}</h2><p class="muted">Based on WHO guidance on suicide prevention (LIVE LIFE) and general supportive communication.</p></div>
      <div class="stack">${L.support.steps.map((s, i) => `<div class="card feat"><div class="ico">${i + 1}</div><div><h3>${esc(s.t)}</h3><p class="mb0">${esc(s.d)}</p></div></div>`).join('')}</div>
      <p class="mt">${sourceChips(L.support.src, sources)}</p>`;
  };
  draw();
  ctx.act({ tab: (b) => { tab = b.dataset.k; draw(); }, grp: (b) => { g = b.dataset.k; document.getElementById('pane').innerHTML = pane(); } });
}

function detail(ctx, cd) {
  const c = cd.conditions.find((x) => x.id === ctx.params.id);
  if (!c) { ctx.el.innerHTML = '<div class="wrap section center"><h2>Topic not found</h2><a class="btn" href="#/learn">Back to Learn</a></div>'; return; }
  const S = cd.sources;
  const urgent = c.id === 'suicide';
  ctx.el.innerHTML = `<div class="wrap section" style="padding-top:34px"><div class="narrow">
    <a href="#/learn" class="sm">← All topics</a>
    <div class="feat" style="margin:16px 0 8px"><div class="ico ${c.accent}" style="width:64px;height:64px;font-size:2rem">${c.icon}</div><div><h1 style="font-size:clamp(1.8rem,4vw,2.6rem);margin-bottom:4px">${esc(c.name)}</h1><p class="lead muted mb0">${esc(c.tagline)}</p></div></div>
    ${urgent ? `<div class="safety mt"><h3 style="color:var(--bad)">If you are thinking about ending your life</h3><p>Please contact someone right now – you deserve support. Nepal <b>1166</b> · TPO Nepal <b>16600102005</b> · India <b>14416</b> · Emergency Nepal 100/102, India 112.</p><button class="btn danger" data-act="sos">Show all helplines</button></div>` : ''}
    <div class="card mt"><div class="stat">${esc(c.stat.num)}</div><p class="mb0">${esc(c.stat.label)}</p><div style="margin-top:8px">${sourceChips([c.stat.src], S)}</div></div>
    <h2 class="mt-l">What it is</h2><p>${esc(c.overview)}</p>
    <h2>Common signs</h2><div class="card"><ul class="ticks mb0">${c.signs.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
    <h2 class="mt-l">What helps <span class="badge ok" style="vertical-align:middle">Evidence-based</span></h2>
    <div class="stack">${c.helps.map((h) => `<div class="card"><h3>${esc(h.t)}</h3><p class="mb0">${esc(h.d)}</p></div>`).join('')}</div>
    <h2 class="mt-l">Try this today</h2><div class="card tint"><ul class="ticks mb0">${c.selfCare.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      <div class="row mt"><a class="btn soft" href="#/calm">Open Calm tools</a><a class="btn ghost" href="#/calm#check">Take the self-check</a></div></div>
    <h2 class="mt-l">When to seek help</h2><div class="note" style="font-size:1rem;padding:16px 20px">${esc(c.seek)}</div>
    <h2 class="mt-l">Myth vs fact</h2><div class="mf"><div class="m"><b style="color:var(--bad)">Myth</b>${esc(c.fact.myth)}</div><div class="f"><b style="color:var(--ok)">Fact</b>${esc(c.fact.truth)}</div></div>
    <h3 class="mt-l">Sources</h3><p>${c.sources.map((k) => `<a class="src" href="${esc(S[k].url)}" target="_blank" rel="noopener noreferrer">${esc(S[k].org)} – ${esc(S[k].title)}</a>`).join('<br>')}</p>
    <div class="disc"><b>Educational only.</b> This page is not a diagnosis or treatment plan. It reflects the sources above as of December 2026 and does not give advice on medicines; discuss medication with a doctor.</div>
    <div class="row mt"><a class="btn" href="#/doctors">Talk to a doctor</a><a class="btn ghost" href="#/learn">More topics</a></div>
  </div></div>`;
}
