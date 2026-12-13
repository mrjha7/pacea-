import { S, esc, get, post, del, cached, toast, fmtTs, fromFile, sourceChips } from '../core.js';
import { t } from '../i18n.js';
import * as audio from '../audio.js';

const MOODS = [['😞', 'Very low'], ['😕', 'Low'], ['😐', 'Okay'], ['🙂', 'Good'], ['😄', 'Great']];

async function logSession(id, seconds) { if (S.user) { try { await post('/calm/log', { technique: id, seconds }); } catch {} } }

export default async function calm(ctx) {
  const { techniques, sources } = await cached('tech', '/content/techniques');
  if (ctx.params.tech) {
    const tech = techniques.find((x) => x.id === ctx.params.tech);
    if (!tech) { location.hash = '#/calm'; return; }
    return runner(ctx, tech, techniques, sources);
  }
  let stats = null;
  if (S.user) { try { stats = await get('/calm/stats?tz=' + new Date().getTimezoneOffset()); } catch {} }
  ctx.el.innerHTML = `
  <section class="hero"><div class="wrap" style="grid-template-columns:1fr;padding-top:42px;padding-bottom:42px"><div class="narrow center">
    <span class="kicker">Calm</span><h1>Seven ways to settle your mind</h1>
    <p class="lead" style="margin:auto">Short guided practices drawn from WHO, NICE and NIMH self-help guidance. Pick one, press start, and let the screen guide you. No account needed.</p>
    ${stats ? `<div class="row" style="justify-content:center;margin-top:18px"><span class="badge ok">🔥 ${stats.streak}-day streak</span><span class="badge">${stats.thisWeek} this week</span><span class="badge lav">${stats.minutes} min total</span></div>` : ''}
  </div></div></section>
  <div class="wrap section" style="padding-top:34px">
    <div class="card flat row between" style="margin-bottom:26px;padding:16px 22px">
      <div><b>🎧 Ambient sound</b> <span class="muted sm">generated live – works offline</span></div>
      <div class="row gap-s" id="amb">${['off', 'rain', 'ocean', 'wind'].map((k) => `<button class="chip ${audio.current() === k ? 'on' : ''}" data-act="amb" data-k="${k}">${{ off: 'Off', rain: '🌧️ Rain', ocean: '🌊 Ocean', wind: '🍃 Wind' }[k]}</button>`).join('')}<input id="vol" type="range" min="0.1" max="1" step="0.05" value="0.5" style="width:110px" aria-label="Volume"></div>
    </div>
    <div class="grid auto">${techniques.map((x, i) => `<a class="card hover tech" href="#/calm/${x.id}"><div class="feat"><div class="ico ${x.tone}">${x.icon}</div><div><span class="badge sand" style="margin-bottom:6px">${i + 1} of 7 · ${x.mins} min</span><h3>${t(x.name)}</h3></div></div><p class="mb0 sm">${esc(x.tagline)}</p><div class="sm muted"><b>Good for:</b> ${esc(x.best)}</div><div class="meta">${sourceChips(x.src.slice(0, 2), sources, true)}</div></a>`).join('')}</div>

    <section id="journal" class="mt-l"><div class="sec-head"><span class="kicker">Mood journal</span><h2>Notice how you feel over time</h2><p class="muted">Private to you. A quick check-in helps you spot what lifts or lowers your mood.</p></div><div id="jbox"></div></section>

    <section id="check" class="mt-l"><div class="sec-head"><span class="kicker">Self-check</span><h2>How are you really doing?</h2><p class="muted">Eight short questions, about two minutes. You will get a gentle, source-cited summary of what your answers may point to, and practical non-medicine steps that research supports. This is a screening tool, not a diagnosis.</p></div><div id="cbox"></div></section>
  </div>`;
  ctx.act({ amb: (b) => { audio.setAmbient(b.dataset.k, +document.getElementById('vol').value); document.querySelectorAll('#amb .chip').forEach((c) => c.classList.toggle('on', c === b)); } });
  document.getElementById('vol').addEventListener('input', (e) => audio.setVolume(+e.target.value));
  journal(ctx, document.getElementById('jbox'));
  selfCheck(ctx, document.getElementById('cbox'));
}

/* ---------- technique runners ---------- */
function frame(tech, inner, srcs, { back = '#/calm' } = {}) {
  return `<div class="wrap section" style="padding-top:26px"><div class="narrow">
    <div class="row between"><a href="${back}" class="sm">← All techniques</a><span class="badge sand">${tech.mins} min</span></div>
    <div class="feat" style="margin:12px 0 18px"><div class="ico ${tech.tone}">${tech.icon}</div><div><h1 style="font-size:clamp(1.6rem,4vw,2.3rem);margin-bottom:2px">${t(tech.name)}</h1><p class="muted mb0">${esc(tech.tagline)}</p></div></div>
    <div id="stage">${inner}</div>
    <details class="acc mt"><summary>Why this works</summary><div class="body"><p>${esc(tech.why)}</p>${sourceChips(tech.src, srcs)}</div></details>
    ${tech.safety ? `<div class="note mt">${esc(tech.safety)}</div>` : ''}
  </div></div>`;
}
function runner(ctx, tech, all, srcs) {
  ctx.el.innerHTML = frame(tech, '<div id="run"></div>', srcs);
  const run = document.getElementById('run');
  const timers = []; ctx.onLeave(() => { timers.forEach(clearInterval); timers.forEach(clearTimeout); audio.stop(); });
  const finish = async (seconds, extra = '') => {
    timers.forEach(clearInterval); timers.forEach(clearTimeout);
    await logSession(tech.id, seconds);
    const idx = all.findIndex((x) => x.id === tech.id), next = all[(idx + 1) % all.length];
    run.innerHTML = `<div class="card pad-l center fade-in"><div class="tick"><svg viewBox="0 0 24 24"><path d="M5 13l4 4 10-10"/></svg></div><h2>Well done</h2><p class="muted">You gave yourself ${Math.max(1, Math.round(seconds / 60))} minute${seconds >= 90 ? 's' : ''} of care. Notice how your body feels right now.</p>${extra}
      ${S.user ? '' : '<p class="sm muted">Sign in to keep a streak and see your progress.</p>'}
      <div class="row" style="justify-content:center;margin-top:16px"><a class="btn" href="#/calm/${next.id}">Next: ${esc(next.name)} →</a><button class="btn ghost" data-act="again">Do it again</button><a class="btn soft" href="#/calm">All techniques</a></div></div>`;
  };
  ctx.act({ again: () => runner(ctx, tech, all, srcs) });
  const k = tech.kind;
  if (k === 'breath') breath(run, tech, timers, finish);
  else if (k === 'grounding') grounding(run, tech, finish);
  else if (k === 'timed-steps') timedSteps(run, tech, timers, finish);
  else if (k === 'thought-record') thoughtRecord(run, tech, finish);
  else if (k === 'activity-planner') tinyWins(run, tech, finish);
  else phrases(run, tech, finish);
}

function breath(run, tech, timers, finish) {
  let pat = tech.patterns[0], dur = 120;
  const setup = () => {
    run.innerHTML = `<div class="card"><h3>Choose a rhythm</h3><div class="grid g3">${tech.patterns.map((p) => `<button class="opt ${p.id === pat.id ? 'on' : ''}" data-p="${p.id}"><b>${p.name}</b><div class="sm muted">${p.desc}</div></button>`).join('')}</div>
      <h3 class="mt">How long?</h3><div class="chips">${[60, 120, 300].map((d) => `<button class="chip ${d === dur ? 'on' : ''}" data-d="${d}">${d / 60} min</button>`).join('')}</div>
      <p class="mt"><button class="btn lg" id="go">Start</button></p></div>`;
    run.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => { pat = tech.patterns.find((p) => p.id === b.dataset.p); setup(); });
    run.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => { dur = +b.dataset.d; setup(); });
    run.querySelector('#go').onclick = start;
  };
  const start = () => {
    const phases = [['Breathe in', pat.inhale, 1.32], ['Hold', pat.hold, 1.32], ['Breathe out', pat.exhale, 1], ['Hold', pat.hold2, 1]].filter((p) => p[1] > 0);
    run.innerHTML = `<div class="stage"><div><div class="orb" id="orb"><span id="lbl">Get ready</span></div><p class="muted" style="margin-top:34px"><span id="cnt" class="stat" style="font-size:2rem">&nbsp;</span></p><p class="sm muted" id="left"></p><button class="btn ghost sm" id="stop">End early</button></div></div>`;
    const orb = run.querySelector('#orb'), lbl = run.querySelector('#lbl'), cnt = run.querySelector('#cnt'), left = run.querySelector('#left');
    let elapsed = 0, pi = 0, rem = 0, started = false;
    const begin = (i) => { pi = i % phases.length; const [name, sec, sc] = phases[pi]; rem = sec; lbl.textContent = name; orb.style.setProperty('--dur', sec + 's'); orb.style.transform = `scale(${sc})`; cnt.textContent = rem; };
    let pre = 3; lbl.textContent = 'Get ready'; cnt.textContent = pre;
    const iv = setInterval(() => {
      if (!started) { pre--; if (pre > 0) { cnt.textContent = pre; return; } started = true; begin(0); return; }
      elapsed++; rem--;
      if (elapsed >= dur) { clearInterval(iv); finish(elapsed); return; }
      if (rem <= 0) begin(pi + 1); else cnt.textContent = rem;
      left.textContent = `${Math.floor((dur - elapsed) / 60)}:${String((dur - elapsed) % 60).padStart(2, '0')} left`;
    }, 1000); timers.push(iv);
    run.querySelector('#stop').onclick = () => { clearInterval(iv); finish(Math.max(elapsed, 30)); };
  };
  setup();
}

function grounding(run, tech, finish) {
  let i = 0; const t0 = Date.now(); let ticks = 0;
  const draw = () => {
    const s = tech.steps[i];
    run.innerHTML = `<div class="card pad-l center fade-in"><div class="progress"><i style="width:${(i / 5) * 100}%"></i></div>
      <div style="font-size:3rem;margin-top:18px">${s.icon}</div><h2 style="margin-top:6px">${esc(s.prompt)}</h2><p class="muted">${esc(s.tip)}</p>
      <div class="sense">${Array.from({ length: s.n }, (_, k) => `<button class="dot" data-k="${k}" aria-label="Item ${k + 1}">${k + 1}</button>`).join('')}</div>
      <p class="sm muted">Tap a circle each time you notice one.</p>
      <div class="row" style="justify-content:center"><button class="btn ghost" ${i === 0 ? 'disabled' : ''} data-b>Back</button><button class="btn" data-n>${i === 4 ? 'Finish' : 'Next'}</button></div></div>`;
    run.querySelectorAll('.dot').forEach((d) => d.onclick = () => { d.classList.toggle('on'); });
    run.querySelector('[data-n]').onclick = () => { if (i === 4) finish(Math.round((Date.now() - t0) / 1000), '<p>You used all five senses to return to the present. This skill gets easier with practice.</p>'); else { i++; draw(); } };
    run.querySelector('[data-b]').onclick = () => { if (i) { i--; draw(); } };
  };
  draw();
}

function timedSteps(run, tech, timers, finish) {
  const seq = [];
  tech.steps.forEach((s) => {
    if (tech.id === 'pmr') { seq.push({ area: s.area, label: 'Tense', text: s.cue, sec: tech.tenseSec }); seq.push({ area: s.area, label: 'Release', text: s.release, sec: tech.releaseSec }); }
    else seq.push({ area: s.area, label: s.area, text: s.cue, sec: tech.stepSec });
  });
  let i = 0, rem = seq[0].sec, paused = true, elapsed = 0;
  run.innerHTML = `<div class="card pad-l center"><p>Find a comfortable position, sitting or lying down. When you are ready, press start. ${tech.id === 'pmr' ? 'You will tense each muscle group for a few seconds, then release.' : 'There is nothing to get right – just notice.'}</p><button class="btn lg" id="go">Start</button></div>`;
  const draw = () => {
    const s = seq[i];
    run.innerHTML = `<div class="card pad-l center"><div class="progress" style="margin-bottom:18px"><i style="width:${(i / seq.length) * 100}%"></i></div>
      <span class="badge ${s.label === 'Tense' ? 'warn' : 'ok'}">${esc(s.label)}</span><h2 style="margin:10px 0 4px">${esc(s.area)}</h2>
      <div class="ring" id="ring" style="margin:18px auto"><div id="num">${rem}</div></div><p style="font-size:1.1rem;min-height:3.2em">${esc(s.text)}</p>
      <div class="row" style="justify-content:center"><button class="btn ghost sm" data-b>← Back</button><button class="btn" id="pp">${paused ? 'Resume' : 'Pause'}</button><button class="btn ghost sm" data-s>Skip →</button></div></div>`;
    run.querySelector('#pp').onclick = (e) => { paused = !paused; e.target.textContent = paused ? 'Resume' : 'Pause'; };
    run.querySelector('[data-s]').onclick = () => go(i + 1);
    run.querySelector('[data-b]').onclick = () => go(Math.max(0, i - 1));
    upd();
  };
  const upd = () => { const s = seq[i], r = document.getElementById('ring'); if (!r) return; r.style.setProperty('--p', ((s.sec - rem) / s.sec) * 100); document.getElementById('num').textContent = rem; };
  const go = (n) => { if (n >= seq.length) { finish(elapsed); return; } i = n; rem = seq[i].sec; draw(); };
  run.querySelector('#go').onclick = () => { paused = false; draw(); const iv = setInterval(() => { if (paused) return; elapsed++; rem--; if (rem <= 0) go(i + 1); else upd(); }, 1000); timers.push(iv); };
}

function thoughtRecord(run, tech, finish) {
  const ans = {}; let i = 0; const t0 = Date.now();
  const draw = () => {
    const p = tech.prompts[i];
    run.innerHTML = `<div class="card pad-l fade-in"><div class="progress" style="margin-bottom:18px"><i style="width:${(i / tech.prompts.length) * 100}%"></i></div>
      <span class="badge">Step ${i + 1} of ${tech.prompts.length}</span><h2 style="margin-top:10px">${esc(p.q)}</h2>
      ${p.rate ? `<input type="range" id="in" min="0" max="100" value="${ans[p.id] ?? 50}"><div class="center stat" id="rv">${ans[p.id] ?? 50}</div>` : `<textarea id="in" placeholder="${esc(p.ph)}">${esc(ans[p.id] || '')}</textarea>`}
      ${p.id === 'thought' ? `<p class="sm muted" style="margin-top:12px">Common thinking traps: ${tech.distortions.map((d) => `<span class="pill">${esc(d)}</span>`).join(' ')}</p>` : ''}
      <div class="row between mt"><button class="btn ghost" data-b ${i === 0 ? 'disabled' : ''}>Back</button><button class="btn" data-n>${i === tech.prompts.length - 1 ? 'See my reframe' : 'Next'}</button></div></div>`;
    run.querySelector('#in').addEventListener('input', (e) => { const rv = run.querySelector('#rv'); if (rv && p.rate) rv.textContent = e.target.value; });
    const keep = () => { ans[p.id] = run.querySelector('#in').value; };
    run.querySelector('[data-b]').onclick = () => { keep(); i--; draw(); };
    run.querySelector('[data-n]').onclick = () => { keep(); if (!p.rate && !ans[p.id].trim()) { toast('Write a few words, even a short answer helps.'); return; } if (i < tech.prompts.length - 1) { i++; draw(); } else summary(); };
  };
  const summary = () => {
    const shift = ans.feeling && ans.after ? '' : '';
    run.innerHTML = `<div class="card pad-l fade-in"><h2>Your balanced thought</h2><div class="ev" style="font-size:1.1rem">${esc(ans.balanced)}</div>
      <div class="grid g2 mt"><div class="card flat"><b>Before</b><p class="mb0 muted">${esc(ans.thought)}<br><span class="sm">Feeling intensity: ${esc(ans.feeling)}</span></p></div><div class="card flat"><b>After</b><p class="mb0 muted">${esc(ans.balanced)}<br><span class="sm">Intensity now: ${esc(ans.after)}</span></p></div></div>
      ${S.user ? `<h3 class="mt">How do you feel right now?</h3><div class="mood" id="mood">${MOODS.map((m, k) => `<button data-l="${k + 1}">${m[0]}<small>${m[1]}</small></button>`).join('')}</div><p class="sm muted">Optional: saves this reframe to your private journal.</p>` : '<p class="sm muted mt">Sign in to save reframes to a private journal.</p>'}
      <p class="mt"><button class="btn" id="done">Finish</button></p></div>`;
    let lvl = 0; run.querySelectorAll('#mood button').forEach((b) => b.onclick = () => { lvl = +b.dataset.l; run.querySelectorAll('#mood button').forEach((x) => x.classList.toggle('on', x === b)); });
    run.querySelector('#done').onclick = async () => { if (S.user && lvl) { try { await post('/journal', { level: lvl, text: `🔎 Reframe — Thought: ${ans.thought} → Balanced: ${ans.balanced}` }); } catch {} } finish(Math.round((Date.now() - t0) / 1000)); };
  };
  draw();
}

function tinyWins(run, tech, finish) {
  let energy = 0, cat = Object.keys(tech.bank)[0], pick = '', when = 'Within the next hour'; const t0 = Date.now();
  const draw = () => {
    run.innerHTML = `<div class="card pad-l fade-in"><h3>1 · How is your energy right now?</h3><div class="mood" id="mood">${MOODS.map((m, k) => `<button class="${energy === k + 1 ? 'on' : ''}" data-l="${k + 1}">${m[0]}<small>${m[1]}</small></button>`).join('')}</div>
      <h3 class="mt">2 · Pick one tiny activity</h3><p class="sm muted">When mood is low, start so small it feels almost silly. Action comes first; motivation often follows.</p>
      <div class="chips" style="margin-bottom:12px">${Object.keys(tech.bank).map((c) => `<button class="chip ${c === cat ? 'on' : ''}" data-c="${c}">${c}</button>`).join('')}</div>
      <div class="stack">${tech.bank[cat].map((a) => `<button class="opt ${pick === a ? 'on' : ''}" data-a="${esc(a)}">${esc(a)}</button>`).join('')}</div>
      <div class="field mt"><label for="cust">…or write your own</label><input id="cust" maxlength="100" placeholder="e.g. Water the plant on my desk" value="${tech.bank[cat].includes(pick) ? '' : esc(pick)}"></div>
      <h3>3 · When will you do it?</h3><div class="chips">${['Within the next hour', 'Later today', 'Tomorrow morning'].map((w) => `<button class="chip ${w === when ? 'on' : ''}" data-w="${w}">${w}</button>`).join('')}</div>
      <div class="ev mt">Too big? Shrink it: do just <b>2 minutes</b>. Stopping after two minutes still counts as a win.</div>
      <p class="mt"><button class="btn lg" id="commit">I will do this</button></p></div>`;
    run.querySelectorAll('#mood button').forEach((b) => b.onclick = () => { energy = +b.dataset.l; draw(); });
    run.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { cat = b.dataset.c; pick = ''; draw(); });
    run.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => { pick = b.dataset.a; draw(); });
    run.querySelectorAll('[data-w]').forEach((b) => b.onclick = () => { when = b.dataset.w; draw(); });
    run.querySelector('#cust').oninput = (e) => { pick = e.target.value; };
    run.querySelector('#commit').onclick = async () => {
      pick = run.querySelector('#cust').value.trim() || pick;
      if (!energy) return toast('Please tell us how your energy is first.');
      if (!pick) return toast('Choose or write one tiny activity.');
      if (S.user) { try { await post('/journal', { level: energy, text: `🌱 Tiny win planned: ${pick} (${when})` }); } catch {} }
      finish(Math.max(60, Math.round((Date.now() - t0) / 1000)), `<div class="ev" style="text-align:left"><b>Your plan:</b> ${esc(pick)} – ${esc(when.toLowerCase())}.<br>${S.user ? 'Saved to your journal. ' : ''}After you do it, notice any small shift in how you feel. That feedback is what rebuilds momentum.</div>`);
    };
  };
  draw();
}

function phrases(run, tech, finish) {
  let i = 0; const t0 = Date.now();
  const draw = () => {
    if (i >= tech.steps.length) { run.innerHTML = `<div class="card pad-l center fade-in"><div style="font-size:3rem">🤲</div><p style="font-size:1.15rem">${esc(tech.closing)}</p><button class="btn lg" id="fin">Finish</button></div>`; run.querySelector('#fin').onclick = () => finish(Math.max(60, Math.round((Date.now() - t0) / 1000))); return; }
    const s = tech.steps[i];
    run.innerHTML = `<div class="card pad-l center fade-in"><div class="progress" style="margin-bottom:22px"><i style="width:${(i / 3) * 100}%"></i></div><span class="badge lav">Step ${i + 1} of 3 · ${esc(s.title)}</span>
      <h2 style="font-size:1.8rem;margin:22px 0 14px">“${esc(s.say)}”</h2><p class="muted">${esc(s.hint)}</p><p class="sm muted">Say it silently or aloud. Take a slow breath before moving on.</p>
      <button class="btn lg" id="nx">${i === 2 ? 'Continue' : 'Next'}</button></div>`;
    run.querySelector('#nx').onclick = () => { i++; draw(); };
  };
  draw();
}

/* ---------- journal ---------- */
async function journal(ctx, box) {
  if (!S.user) { box.innerHTML = `<div class="card center"><p>Sign in to keep a private mood journal and see your trend.</p><a class="btn" href="#/auth?next=%2Fcalm%23journal">Sign in</a></div>`; return; }
  let level = 0;
  const load = async () => {
    const { entries } = await get('/journal');
    const last = entries.slice(0, 14).reverse();
    const spark = last.length > 1 ? (() => { const w = 300, h = 70, step = w / (last.length - 1); const pts = last.map((e, i) => `${i * step},${h - ((e.level - 1) / 4) * (h - 12) - 6}`).join(' '); return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Mood trend"><polyline points="${pts}" fill="none" stroke="var(--pri)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${last.map((e, i) => `<circle cx="${i * step}" cy="${h - ((e.level - 1) / 4) * (h - 12) - 6}" r="3.5" fill="var(--pri-d)"/>`).join('')}</svg>`; })() : '';
    box.innerHTML = `<div class="grid g2"><div class="card"><h3>Today's check-in</h3><div class="mood" id="jm">${MOODS.map((m, k) => `<button class="${level === k + 1 ? 'on' : ''}" data-l="${k + 1}">${m[0]}<small>${m[1]}</small></button>`).join('')}</div>
      <div class="field mt"><label for="jt">Anything you want to note? (optional)</label><textarea id="jt" maxlength="3000" placeholder="What is on your mind? What helped today?"></textarea></div><button class="btn" id="js">Save entry</button></div>
      <div class="card"><h3>Your trend ${last.length > 1 ? '' : '<span class="muted sm">(add 2+ entries)</span>'}</h3>${spark}<div class="stack" style="max-height:230px;overflow:auto;margin-top:10px">${entries.slice(0, 8).map((e) => `<div class="row between" style="align-items:start"><div><span style="font-size:1.4rem">${MOODS[e.level - 1][0]}</span> <span class="xs muted">${fmtTs(e.ts)}</span><div class="sm">${esc(e.text)}</div></div><button class="link xs" data-act="jd" data-id="${e.id}">Delete</button></div>`).join('') || '<p class="muted">No entries yet.</p>'}</div></div></div>`;
    box.querySelectorAll('#jm button').forEach((b) => b.onclick = () => { level = +b.dataset.l; box.querySelectorAll('#jm button').forEach((x) => x.classList.toggle('on', x === b)); });
    box.querySelector('#js').onclick = async () => { if (!level) return toast('Choose how you feel first.'); try { await post('/journal', { level, text: box.querySelector('#jt').value }); level = 0; toast('Saved. Thank you for checking in.'); load(); } catch (e) { toast(e.message); } };
    box.querySelectorAll('[data-act=jd]').forEach((b) => b.onclick = async () => { await del('/journal/' + b.dataset.id); load(); });
  };
  load().catch((e) => { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; });
}

/* ---------- self-check ---------- */
async function selfCheck(ctx, box) {
  const q = await cached('screen', '/content/screening');
  let i = 0; const ans = {};
  const intro = () => {
    box.innerHTML = `<div class="card pad-l"><div class="grid g2" style="align-items:center"><div><h3>2 minutes · 8 questions · private</h3><ul class="ticks"><li>Answer with <b>Always, Sometimes, Rarely, Never, Maybe</b> – or <b>Prefer not to say</b>.</li><li>You get a plain-language summary and practical steps that research supports – <b>no medicine advice</b>.</li><li>Adapted from PHQ-2, GAD-2 and PHQ-9 item 9. See the sources at the end.</li></ul><button class="btn lg" id="st">Start the self-check</button></div>
      <div class="info"><b>${esc(q.timeframe)}</b><br>There are no right or wrong answers. If a question feels too personal, choose “Prefer not to say”.</div></div></div>`;
    box.querySelector('#st').onclick = () => { i = 0; step(); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  };
  const step = () => {
    const x = q.questions[i];
    box.innerHTML = `<div class="card pad-l fade-in"><div class="progress" style="margin-bottom:20px"><i style="width:${(i / q.questions.length) * 100}%"></i></div>
      <div class="row between"><span class="badge">Question ${i + 1} of ${q.questions.length}</span><span class="xs muted">${esc(q.timeframe)}</span></div>
      <h2 class="q" style="margin-top:14px">${esc(x.text)}</h2><p class="muted">${esc(x.hint)}</p>
      <div class="ans" role="radiogroup" aria-label="${esc(x.text)}">${q.options.map((o) => `<button role="radio" aria-checked="${ans[x.id] === o.id}" class="${ans[x.id] === o.id ? 'on' : ''} ${o.id === 'skip' || o.id === 'maybe' ? 'alt' : ''}" data-o="${o.id}">${t(o.label)}</button>`).join('')}</div>
      <div class="row between mt"><button class="btn ghost sm" data-b ${i === 0 ? 'disabled' : ''}>← Back</button><span class="xs muted">Your answers are scored on our server and never shared.</span></div></div>`;
    box.querySelectorAll('[data-o]').forEach((b) => b.onclick = async () => {
      ans[x.id] = b.dataset.o;
      if (i < q.questions.length - 1) { i++; step(); } else submit();
    });
    box.querySelector('[data-b]').onclick = () => { if (i) { i--; step(); } };
  };
  const submit = async () => {
    box.innerHTML = '<div class="loading"><div class="spin"></div></div>';
    try {
      const r = await post('/screening', { answers: ans });
      box.innerHTML = resultHtml(r.result, { id: r.id, saved: r.saved, ts: r.ts });
      bindResult(box, r.result, () => { i = 0; Object.keys(ans).forEach((k) => delete ans[k]); intro(); box.scrollIntoView({ behavior: 'smooth' }); });
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div><button class="btn" id="rt">Try again</button>`; box.querySelector('#rt').onclick = () => { i = 0; intro(); }; }
  };
  intro();
}

const LV = { low: 'Low', mild: 'Mild', moderate: 'Moderate', high: 'High' };
const CONF = { high: 'High – you answered every question', moderate: 'Moderate', low: 'Low – several answers were skipped or uncertain', insufficient: 'Not enough answers' };
export function resultHtml(r, meta = {}) {
  const smap = Object.fromEntries(r.sources.map((s) => [s.key, s]));
  const hl = S.lang;
  const safety = r.safety.level === 'urgent' ? `<div class="safety" role="alert"><h2 style="color:var(--bad);font-size:1.4rem">Your safety matters most</h2><p>You told us you have had thoughts of being better off dead or of hurting yourself <b>often</b>. Thank you for being honest – that takes courage. Please reach out to someone <b>today</b>:</p><div class="row"><a class="btn danger" href="tel:1166">📞 Nepal 1166</a><a class="btn danger" href="tel:14416">📞 India 14416</a><button class="btn ghost" data-act="sos">All helplines</button><a class="btn soft" href="#/doctors">Book a doctor</a></div><p class="sm mb0" style="margin-top:12px">If you might act on these thoughts, call emergency services (Nepal 100/102, India 112) or go to someone you trust now. You do not have to carry this alone.</p></div>`
    : r.safety.level === 'check-in' ? `<div class="safety" role="alert" style="background:var(--warn-l);border-color:var(--warn)"><h3 style="color:var(--warn)">A gentle check-in</h3><p class="mb0">You mentioned thoughts of harm or of not being here, even if rarely or unsure. Those thoughts deserve care. Talking to someone – a helpline (Nepal 1166, India 14416), a doctor, or a person you trust – can really help. <button class="link" data-act="sos">See helplines</button></p></div>`
    : r.safety.level === 'unknown' ? `<div class="info">You chose not to answer the safety question, and that is okay. If you ever feel unsafe, support is available any time: Nepal 1166 · India 14416. <button class="link" data-act="sos">See helplines</button></div>` : '';
  return `<div class="stack fade-in" id="result">
  ${safety}
  <div class="card pad-l" style="background:var(--hero)"><span class="badge ${r.primary.key === 'low' ? 'ok' : 'lav'}">Your self-check summary</span>
    <h2 style="margin:10px 0 8px">${esc(r.primary.title)}</h2><p style="font-size:1.1rem">${esc(r.primary.summary)}</p>
    <div class="row"><span class="badge">Based on ${r.answered} of ${r.total} answers</span><span class="badge sand">Confidence: ${esc(CONF[r.confidence])}</span>${meta.saved ? '<span class="badge ok">Saved to your profile</span>' : '<span class="badge">Not saved – sign in to keep history</span>'}</div></div>
  <div class="card"><h3>What your answers show</h3>${r.patterns.map((p) => `<div class="meter"><div class="row between"><b>${esc(p.label)}</b><span class="badge ${p.flagged ? 'warn' : 'ok'}">${p.flagged ? 'Above screening threshold' : 'Below threshold'} · ${LV[p.level]}</span></div><div class="bar" role="img" aria-label="${p.score} of ${p.max}"><i class="lv-${p.level}" style="width:${Math.max(4, (p.score / p.max) * 100)}%"></i></div><div class="xs muted">${p.score} / ${p.max} · ${esc(p.basis)}</div></div>`).join('')}
    <p class="sm muted mb0">A score above a threshold means “worth talking to a clinician about”, not “you have this condition”.</p></div>
  <div><h2 style="margin-top:18px">What may help <span class="badge ok" style="vertical-align:middle">Evidence-based · no medicines</span></h2><p class="muted">Practices below come from WHO, NICE, NIMH, APA and published trials. Start with just one.</p>
    <div class="stack">${r.treatments.map((x) => `<div class="card"><div class="feat"><div class="ico">${x.icon}</div><div style="flex:1"><h3>${esc(x.title)}</h3><p>${esc(x.what)}</p><b class="sm">How to start</b><ul class="list">${x.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ul><div class="ev"><b>Evidence:</b> ${esc(x.evidence)}</div><div style="margin-top:10px">${sourceChips(x.sources, smap)}</div>
      <div class="row" style="margin-top:12px">${x.tool ? `<a class="btn sm soft" href="#/calm/${x.tool}">Try it now →</a>` : ''}${x.cta === 'doctors' ? '<a class="btn sm" href="#/doctors">Talk to a doctor</a>' : ''}</div></div></div></div>`).join('')}</div></div>
  <div class="disc"><h3 style="font-size:1.1rem">${esc(r.disclaimer.title)}</h3><ul class="list">${r.disclaimer.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></div>
  <div class="card"><h3>Where this information comes from</h3><p class="sm muted">Every practice and screening method above is traceable to these published sources:</p><ol class="list">${r.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a> <span class="muted">— ${esc(s.org)}</span></li>`).join('')}</ol>
    <details class="acc"><summary>How was this calculated?</summary><div class="body"><p>Answers map to 0–3 (Never 0, Rarely 1, Sometimes 2, Always 3; “Maybe” counts as 1 and lowers confidence; “Prefer not to say” is excluded). Low mood and anxiety use the validated 2-item screeners PHQ-2 and GAD-2 with their published cut-off of 3. The stress and sleep patterns use simple screening rules and are not validated diagnostic cut-offs. Scoring runs on the PACEA server so every result uses the same rules.</p></div></details></div>
  <div class="row no-print"><button class="btn" id="rt">Retake the self-check</button><button class="btn ghost" id="dl">Download summary</button><button class="btn ghost" id="pr">Print</button><a class="btn soft" href="#/doctors">Talk to a doctor</a></div>
  </div>`;
}
export function bindResult(root, r, retake) {
  root.querySelector('#rt')?.addEventListener('click', retake);
  root.querySelector('#pr')?.addEventListener('click', () => window.print());
  root.querySelector('#dl')?.addEventListener('click', () => {
    const lines = [`PACEA self-check summary – ${new Date().toDateString()}`, '', r.primary.title, r.primary.summary, '', 'Patterns:', ...r.patterns.map((p) => ` - ${p.label}: ${p.score}/${p.max} (${p.level})${p.flagged ? ' [above screening threshold]' : ''}`), '', 'Practices that may help (non-medicine):', ...r.treatments.map((x) => ` - ${x.title}`), '', ...r.disclaimer.points, '', 'Sources:', ...r.sources.map((s) => ` - ${s.title} (${s.org}) ${s.url}`)];
    fromFile('pacea-self-check.txt', lines.join('\n'));
  });
}
export async function result(ctx) {
  if (!ctx.need()) return;
  const r = await get('/screening/' + ctx.params.id);
  ctx.el.innerHTML = `<div class="wrap section" style="padding-top:30px"><div class="narrow"><a href="#/me" class="sm">← Back to profile</a><h1 style="font-size:2rem;margin-top:10px">Self-check from ${fmtTs(r.ts)}</h1>${resultHtml(r.result, { saved: true })}</div></div>`;
  bindResult(ctx.el, r.result, () => { location.hash = '#/calm#check'; });
}
