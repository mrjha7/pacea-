import { S, esc, cached, get, sourceChips, avatar, money } from '../core.js';
import { t } from '../i18n.js';

const HERO_ART = `<svg viewBox="0 0 520 380" role="img" aria-label="A calm landscape with a rising sun and soft hills" style="width:100%;height:100%">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFE6EE"/><stop offset="1" stop-color="#F6E9DB"/></linearGradient>
    <linearGradient id="h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9CCBC2"/><stop offset="1" stop-color="#6FB0A8"/></linearGradient>
    <linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FB7B0"/><stop offset="1" stop-color="#4F9490"/></linearGradient>
    <linearGradient id="h3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8E88C6"/><stop offset="1" stop-color="#6F68B0"/></linearGradient>
    <radialGradient id="sun"><stop offset="0" stop-color="#FFF6E2"/><stop offset="1" stop-color="#F7D9B0"/></radialGradient>
  </defs>
  <rect width="520" height="380" rx="36" fill="url(#sky)"/>
  <circle cx="360" cy="140" r="70" fill="url(#sun)" opacity=".95"/><circle cx="360" cy="140" r="104" fill="#fff" opacity=".18"/>
  <g class="float" fill="#fff" opacity=".85"><ellipse cx="130" cy="90" rx="46" ry="13"/><ellipse cx="160" cy="80" rx="30" ry="12"/><ellipse cx="420" cy="60" rx="34" ry="9"/></g>
  <path d="M0 250 C90 200 170 210 260 238 C350 266 430 214 520 228 V380 H0Z" fill="url(#h3)" opacity=".75"/>
  <path d="M0 292 C110 240 190 262 280 280 C370 298 440 262 520 276 V380 H0Z" fill="url(#h1)"/>
  <path d="M0 334 C100 300 200 322 300 330 C390 338 460 316 520 322 V380 H0Z" fill="url(#h2)"/>
  <g transform="translate(86 262)"><path d="M0 70 C-2 40 6 18 22 0 C38 20 44 42 40 70Z" fill="#3F8A66" opacity=".9"/><path d="M-18 70 C-20 50 -12 36 0 26 C8 40 10 56 6 70Z" fill="#5D9A74"/></g>
  <g transform="translate(420 276)" opacity=".9"><circle cx="0" cy="0" r="10" fill="#fff"/><circle cx="14" cy="-6" r="7" fill="#fff"/><circle cx="-14" cy="-4" r="6" fill="#fff"/><circle cx="0" cy="0" r="5" fill="#F3C98B"/><rect x="-1.5" y="8" width="3" height="40" fill="#3F8A66"/></g>
</svg>`;

const MOODS = [
  ['😟', 'Anxious or panicky', '#/calm/breathing'], ['😔', 'Low or empty', '#/calm/tiny-wins'], ['😣', 'Stressed or tense', '#/calm/pmr'],
  ['😴', 'Can\'t sleep', '#/calm/body-scan'], ['🫥', 'Lonely', '#/community'], ['🤔', 'Not sure', '#/calm#check'],
];

export default async function home(ctx) {
  const [cd, dr] = await Promise.all([cached('cond', '/content/conditions'), get('/doctors')]);
  const { conditions, learn, sources } = cd;
  const docs = dr.doctors;
  ctx.el.innerHTML = `
  <section class="hero"><div class="wrap">
    <div class="fade-in">
      <span class="kicker">${t('Free & private')} · Evidence-informed</span>
      <h1>${t('A calmer mind starts with one gentle step.')}</h1>
      <p class="lead">Guided calming tools, a short self-check, doctors who take the time to listen, and communities that feel safe – all in one quiet place, built on guidance from the WHO, NICE and NIMH.</p>
      <div class="row" style="margin-top:22px">
        <a class="btn lg" href="#/calm/breathing">🌬️ ${t('Try a 2-minute calm')}</a>
        <a class="btn lg ghost" href="#/calm#check">${t('Take the self-check')}</a>
      </div>
      <div class="trust"><span>Guidance from</span><b>WHO</b><b>NICE</b><b>NIMH</b><b>APA</b></div>
    </div>
    <div class="art float" aria-hidden="false">${HERO_ART}</div>
  </div></section>

  <section class="section"><div class="wrap">
    <div class="sec-head c"><span class="kicker">Check in with yourself</span><h2>${t('How are you feeling today?')}</h2><p class="muted">Tap what is closest. We will point you to something gentle that fits.</p></div>
    <div class="grid g3" style="max-width:900px;margin:auto">${MOODS.map(([e, l, h]) => `<a class="card hover" href="${h}" style="text-align:center;padding:22px"><div style="font-size:2.3rem">${e}</div><b>${l}</b></a>`).join('')}</div>
  </div></section>

  <section class="section alt"><div class="wrap">
    <div class="sec-head c"><span class="kicker">Why this matters</span><h2>Mental health is health</h2><p class="muted">Verified figures from the World Health Organization and national research. Each links to its source.</p></div>
    <div class="grid g3">${learn.headline.slice(0, 6).map((s) => `<div class="card"><div class="stat">${esc(s.num)}</div><p class="mb0" style="margin-top:6px">${esc(s.label)}</p><div style="margin-top:10px">${s.src ? sourceChips([s.src], sources) : `<span class="src">${esc(s.note)}</span>`}</div></div>`).join('')}</div>
  </div></section>

  <section class="section"><div class="wrap">
    <div class="sec-head"><span class="kicker">Everything in one calm place</span><h2>Support that meets you where you are</h2></div>
    <div class="grid g3">
      ${[['📖', 'Learn', 'Plain-language guides to 11 conditions, therapies that work, and myths debunked – with sources.', '#/learn', 'sky'],
         ['🌿', 'Calm', 'Seven guided techniques: breathing, grounding, muscle relaxation, body scan, thought reframing, tiny wins and self-compassion.', '#/calm', 'sage'],
         ['🧭', 'Self-check', 'An 8-question screen adapted from PHQ-2, GAD-2 and PHQ-9, with a gentle, source-cited result.', '#/calm#check', 'lavender'],
         ['🩺', 'Doctors', '8 verified early-career doctors: interns and doctors with 2 years\' experience. Book and pay in minutes.', '#/doctors', 'teal'],
         ['💬', 'Community', 'Small, moderated hobby communities with a live chat. Share, relax, belong.', '#/community', 'rose'],
         ['📔', 'Mood journal', 'Track how you feel and spot patterns. Private to you.', '#/calm#journal', 'amber']]
        .map(([i, h, p, l, c]) => `<a class="card hover feat" href="${l}"><div class="ico ${c}">${i}</div><div><h3>${t(h)}</h3><p class="mb0 muted">${p}</p></div></a>`).join('')}
    </div>
  </div></section>

  <section class="section alt"><div class="wrap">
    <div class="row between" style="align-items:end"><div class="sec-head mb0"><span class="kicker">Learn</span><h2>Understand what you are feeling</h2></div><a class="btn ghost" href="#/learn">All topics →</a></div>
    <div class="grid auto mt">${conditions.slice(0, 6).map((c) => `<a class="card hover" href="#/learn/${c.id}"><div class="feat"><div class="ico ${c.accent}">${c.icon}</div><div><h3>${esc(c.name)}</h3><p class="mb0 muted sm">${esc(c.tagline)}</p></div></div></a>`).join('')}</div>
  </div></section>

  <section class="section"><div class="wrap">
    <div class="row between" style="align-items:end"><div class="sec-head mb0"><span class="kicker">Doctors</span><h2>Someone who has time to listen</h2><p class="muted">Interns (supervised) and doctors with two years of experience. Every profile is reviewed by a moderator.</p></div><a class="btn" href="#/doctors">Meet the doctors</a></div>
    <div class="grid g4 mt">${docs.slice(0, 4).map((d) => `<a class="card hover center" href="#/doctor/${d.id}">${avatar(d.name, 'lg')}<h3 style="margin-top:12px;margin-bottom:2px">${esc(d.name)}</h3><div class="sm muted">${esc(d.tier ? '2 years\' experience' : 'Medical intern')}</div><div style="margin-top:8px"><span class="docid">${esc(d.code)}</span></div></a>`).join('')}</div>
  </div></section>

  <section class="section alt"><div class="wrap">
    <div class="sec-head c"><span class="kicker">How it works</span><h2>Three gentle steps</h2></div>
    <div class="grid g3">${[['1', 'Settle', 'Start with a calming tool or a short self-check. No account needed.'], ['2', 'Understand', 'Read short guides, see what the evidence says and what tends to help.'], ['3', 'Connect', 'Book a doctor or join a community when you feel ready.']]
      .map(([n, h, p]) => `<div class="card center"><div class="stat" style="font-size:2.3rem">${n}</div><h3>${h}</h3><p class="mb0 muted">${p}</p></div>`).join('')}</div>
  </div></section>

  <section class="section"><div class="wrap"><div class="card pad-l" style="background:var(--bad-l);border-color:color-mix(in srgb,var(--bad) 25%,transparent)">
    <div class="row between"><div><h3 style="color:var(--bad)">If you are in crisis, reach out now</h3><p class="mb0">Nepal <b>1166</b> · India <b>14416</b> · Emergency: Nepal 100/102, India 112. You do not have to be sure it is "bad enough" to call.</p></div><button class="btn danger" data-act="sos">See all helplines</button></div>
  </div></div></section>`;
}
