import { S, esc, post, get, toast } from '../core.js';
import { t } from '../i18n.js';
import { loadSession } from '../main.js';

const HOBBIES = ['Art', 'Music', 'Coding', 'Fitness', 'Outdoors', 'Books', 'Cooking', 'Gaming', 'Photography', 'Writing'];
const LANGS = ['English', 'Nepali', 'Hindi', 'Maithili', 'Bengali', 'Tamil', 'Punjabi'];

export default async function auth(ctx) {
  if (S.user) { location.hash = '#/me'; return; }
  const next = ctx.query.next ? decodeURIComponent(ctx.query.next) : null;
  let mode = 'login', role = 'user', err = '', busy = false; const files = {}; const v = {};
  const demo = S.meta.demo;
  const go = async () => { await loadSession(); ctx.shell(); location.hash = '#' + (next || (S.user.role === 'doctor' ? '/portal' : S.user.role === 'moderator' ? '/admin' : '/')); toast('Welcome' + (S.user ? ', ' + S.user.alias.split(' ')[0] : '') + ' 🌿'); };
  const draw = () => {
    const reg = mode === 'register', doc = reg && role === 'doctor';
    ctx.el.innerHTML = `<div class="wrap section" style="padding-top:40px"><div class="grid" style="grid-template-columns:1fr 1fr;gap:34px;align-items:start" id="ag">
      <div class="card pad-l fade-in"><div class="seg" style="margin-bottom:18px"><button class="${!reg ? 'on' : ''}" data-act="m" data-m="login">${t('Sign in')}</button><button class="${reg ? 'on' : ''}" data-act="m" data-m="register">${t('Create account')}</button></div>
        ${reg ? `<div class="seg" style="margin-bottom:18px"><button class="${role === 'user' ? 'on' : ''}" data-act="r" data-r="user">I am looking for support</button><button class="${role === 'doctor' ? 'on' : ''}" data-act="r" data-r="doctor">I am a doctor</button></div>` : ''}
        ${err ? `<div class="err" role="alert">${esc(err)}</div>` : ''}
        <form id="f" novalidate>
          ${doc ? `<div class="field"><label for="name">Full name</label><input id="name" value="${esc(v.name || '')}" autocomplete="name"></div>` : ''}
          <div class="field"><label for="email">Email</label><input id="email" type="email" value="${esc(v.email || '')}" autocomplete="email" inputmode="email"></div>
          <div class="field"><label for="pw">Password</label><input id="pw" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}">${reg ? '<div class="hint">At least 8 characters with a letter and a number.</div>' : ''}</div>
          ${reg && !doc ? `<div class="grid g2"><div class="field"><label for="age">Age</label><input id="age" type="number" min="13" max="100" value="${esc(v.age || '')}"></div><div class="field"><label for="gender">Gender (optional)</label><select id="gender"><option value="">Prefer not to say</option>${['Female', 'Male', 'Non-binary', 'Other'].map((g) => `<option ${v.gender === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div></div>
            <div class="field"><label>Interests (optional – helps match communities)</label><div class="chips">${HOBBIES.map((h) => `<button type="button" class="chip ${(v.hobbies || []).includes(h) ? 'on' : ''}" data-act="hob" data-h="${h}">${h}</button>`).join('')}</div></div>
            <div class="info" style="margin-bottom:14px">You will get an <b>anonymous alias</b> (for example “Quiet Maple 42”). Other members never see your name or email.</div>` : ''}
          ${doc ? `<div class="grid g2"><div class="field"><label for="tier">Group</label><select id="tier"><option value="intern" ${v.tier !== 'exp' ? 'selected' : ''}>Medical intern</option><option value="exp" ${v.tier === 'exp' ? 'selected' : ''}>Doctor with 2+ years' experience</option></select></div><div class="field"><label for="years">Years of practice</label><input id="years" type="number" min="0" max="50" value="${esc(v.years || '')}"></div></div>
            <div class="grid g2"><div class="field"><label for="qual">Qualification</label><input id="qual" placeholder="e.g. MBBS" value="${esc(v.qual || '')}"></div><div class="field"><label for="reg">Registration / licence no.</label><input id="reg" value="${esc(v.reg || '')}"></div></div>
            <div class="grid g2"><div class="field"><label for="dg">Gender</label><select id="dg"><option value="F" ${v.dg !== 'M' ? 'selected' : ''}>Female</option><option value="M" ${v.dg === 'M' ? 'selected' : ''}>Male</option></select></div><div class="field"><label for="spec">Focus areas</label><input id="spec" placeholder="e.g. Anxiety, sleep" value="${esc(v.spec || '')}"></div></div>
            <div class="field"><label>Languages</label><div class="chips">${LANGS.map((l) => `<button type="button" class="chip ${(v.langs || ['English']).includes(l) ? 'on' : ''}" data-act="lang" data-l="${l}">${l}</button>`).join('')}</div></div>
            <div class="field"><label for="bio">Short bio</label><textarea id="bio" maxlength="600">${esc(v.bio || '')}</textarea></div>
            <h4>Verification documents <span class="muted sm">(PDF, PNG or JPG · under 1.5 MB each)</span></h4>
            ${[['degree', 'Degree certificate *'], ['license', 'Registration / licence *'], ['id', 'Government ID (optional)']].map(([k, l]) => `<div class="field"><label for="f_${k}">${l}</label><input id="f_${k}" type="file" accept=".pdf,image/png,image/jpeg" data-file="${k}">${files[k] ? `<div class="hint">✓ ${esc(files[k].name)}</div>` : ''}</div>`).join('')}
            <div class="note" style="margin-bottom:14px">A PACEA moderator reviews your documents before your profile goes live.</div>` : ''}
          ${reg ? `<label class="check" style="margin-bottom:16px"><input type="checkbox" id="terms" ${v.terms ? 'checked' : ''}> I agree to the terms and privacy note: my data is stored securely, never sold, and I can export or delete it any time. PACEA is not an emergency service.</label>` : ''}
          <button class="btn block lg" id="sub" ${busy ? 'disabled' : ''}>${busy ? 'Please wait…' : reg ? t('Create account') : t('Sign in')}</button>
        </form>
        ${demo && !reg ? `<div class="hr" style="margin:22px 0 10px;border-top:1px solid var(--line)"></div><p class="sm muted mb0"><b>Demo accounts</b> (prototype only):</p><div class="row gap-s mt" style="margin-top:8px"><button class="chip" data-act="demo" data-e="demo.patient@pacea.demo" data-p="Demo#Patient1">👤 Patient</button><button class="chip" data-act="demo" data-e="demo.doctor@pacea.demo" data-p="Demo#Doctor1">🩺 Doctor</button><button class="chip" data-act="demo" data-e="moderator@pacea.demo" data-p="Moderator#2026">🛡️ Moderator</button></div>` : ''}
      </div>
      <div class="fade-in"><span class="kicker">Welcome</span><h1 style="font-size:2.2rem">A quiet place that is yours</h1><ul class="ticks"><li>Private by design: an anonymous alias, and a journal only you can read.</li><li>Your self-check results stay on your profile; you can export or delete everything.</li><li>No ads, no data selling.</li></ul>
        <div class="card tint"><b>In crisis?</b> You do not need an account. Nepal <b>1166</b> · India <b>14416</b>. <button class="link" data-act="sos">All helplines</button></div></div></div></div><style>@media(max-width:860px){#ag{grid-template-columns:1fr!important}}</style>`;
    ctx.el.querySelectorAll('[data-file]').forEach((inp) => inp.onchange = () => {
      const file = inp.files[0]; if (!file) return;
      if (file.size > 1.5e6) { toast('That file is over 1.5 MB.'); inp.value = ''; return; }
      const r = new FileReader(); r.onload = () => { files[inp.dataset.file] = { kind: inp.dataset.file, name: file.name, mime: file.type, data: String(r.result).split(',')[1] }; capture(); draw(); }; r.readAsDataURL(file);
    });
    ctx.el.querySelector('#f').onsubmit = submit;
  };
  const capture = () => { const g = (id) => ctx.el.querySelector('#' + id); ['name', 'email', 'age', 'gender', 'years', 'qual', 'spec', 'bio'].forEach((k) => { if (g(k)) v[k] = g(k).value; }); if (g('reg')) v.reg = g('reg').value; if (g('tier')) v.tier = g('tier').value; if (g('dg')) v.dg = g('dg').value; if (g('terms')) v.terms = g('terms').checked; };
  const submit = async (e) => {
    e.preventDefault(); capture(); const pw = ctx.el.querySelector('#pw').value; err = '';
    if (!v.email || !pw) { err = 'Please enter your email and password.'; draw(); return; }
    busy = true; draw();
    try {
      if (mode === 'login') await post('/auth/login', { email: v.email, password: pw });
      else if (role === 'user') await post('/auth/register', { email: v.email, password: pw, role: 'user', age: v.age, gender: v.gender, hobbies: v.hobbies || [], terms: v.terms });
      else await post('/auth/register', { email: v.email, password: pw, role: 'doctor', name: v.name, tier: v.tier === 'exp' ? 'exp' : 'intern', years: v.years, qual: v.qual, regNo: v.reg, gender: v.dg === 'M' ? 'M' : 'F', spec: v.spec, langs: v.langs || ['English'], bio: v.bio, files: Object.values(files), terms: v.terms });
      await go();
    } catch (e2) { err = e2.message; busy = false; draw(); }
  };
  ctx.act({
    m: (b) => { capture(); mode = b.dataset.m; err = ''; draw(); }, r: (b) => { capture(); role = b.dataset.r; err = ''; draw(); },
    hob: (b) => { capture(); const h = b.dataset.h; v.hobbies = (v.hobbies || []).includes(h) ? v.hobbies.filter((x) => x !== h) : [...(v.hobbies || []), h]; draw(); },
    lang: (b) => { capture(); const l = b.dataset.l, cur = v.langs || ['English']; v.langs = cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]; draw(); },
    demo: (b) => { v.email = b.dataset.e; draw(); ctx.el.querySelector('#pw').value = b.dataset.p; },
  });
  draw();
}
