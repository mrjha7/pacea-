import { S, $, $$, esc, get, post, toast, modal, cached, avatar } from './core.js';
import { t, setLang, initLang } from './i18n.js';

initLang();
const ROUTES = [
  [/^\/?$/, 'home'], [/^\/learn$/, 'learn'], [/^\/learn\/([\w-]+)$/, 'learn', ['id']],
  [/^\/calm$/, 'calm'], [/^\/calm\/([\w-]+)$/, 'calm', ['tech']], [/^\/result\/(\d+)$/, 'result', ['id']],
  [/^\/doctors$/, 'doctors'], [/^\/doctor\/(\d+)$/, 'doctor', ['id']], [/^\/book\/(\d+)$/, 'book', ['id']],
  [/^\/pay\/([\w-]+)$/, 'pay', ['id']], [/^\/booking\/([\w-]+)$/, 'booking', ['id']],
  [/^\/community$/, 'community'], [/^\/community\/(\d+)$/, 'community', ['id']],
  [/^\/me$/, 'me'], [/^\/auth$/, 'auth'], [/^\/portal$/, 'portal'], [/^\/admin$/, 'admin'], [/^\/help$/, 'help'],
];
const NAV = [['/', 'Home', '🏠'], ['/learn', 'Learn', '📖'], ['/calm', 'Calm', '🌿'], ['/doctors', 'Doctors', '🩺'], ['/community', 'Community', '💬']];
const LOGO = '<img src="/assets/logo.svg" width="34" height="34" alt="">';
let cleanups = [];
let lastPath = null;
let helplines = null;

function shell() {
  const u = S.user;
  const nav = [...NAV];
  if (u && u.role === 'doctor') nav.push(['/portal', 'My practice', '🗂️']);
  if (u && u.role === 'moderator') nav.push(['/admin', 'Moderation', '🛡️']);
  nav.push(['/help', 'Help', '❔']);
  const cur = location.hash.slice(1).split('#')[0].split('?')[0] || '/';
  const on = (p) => (p === '/' ? cur === '/' : cur.startsWith(p));
  const keep = $('#app');
  $('#shell').innerHTML = `
  <header class="top"><div class="wrap">
    <a class="brand" href="#/" aria-label="PACEA home">${LOGO}<span>PACEA<small>Calm · Care · Community</small></span></a>
    <nav class="nav" aria-label="Main">${nav.map(([p, l]) => `<a href="#${p}" class="${on(p) ? 'on' : ''}">${t(l)}</a>`).join('')}</nav>
    <div class="tools">
      <button class="sos" data-act="sos" aria-label="${t('Need help now')}">🆘 <span class="lbl">${t('Need help now')}</span></button>
      <button class="icon-btn hide-s" data-act="exit" title="${t('Quick exit')}" aria-label="${t('Quick exit')}">⏏</button>
      <button class="icon-btn hide-s" data-act="theme" title="${t('Dark mode')}" aria-label="${t('Dark mode')}">${document.documentElement.dataset.theme === 'dark' ? '☀️' : '🌙'}</button>
      <button class="icon-btn hide-s" data-act="lang" title="English / नेपाली" aria-label="Language">${S.lang === 'ne' ? 'EN' : 'ने'}</button>
      ${u ? `<a class="icon-btn" href="#/me" title="${t('Profile')}" aria-label="${t('Profile')}" style="text-decoration:none;font-weight:800">${esc((u.alias || '?')[0])}</a>` : `<a class="btn sm" href="#/auth">${t('Sign in')}</a>`}
      <button class="icon-btn menu-btn" data-act="menu" aria-label="Menu">☰</button>
    </div></div></header>
  <div class="drawer" id="drawer">${nav.map(([p, l, i]) => `<a href="#${p}">${i} ${t(l)}</a>`).join('')}
    <a href="#" data-act="theme">🌙 ${t('Dark mode')}</a><a href="#" data-act="lang">🌐 English / नेपाली</a><a href="#" data-act="exit">⏏ ${t('Quick exit')}</a>
    ${u ? `<a href="#/me">👤 ${t('Profile')}</a><a href="#" data-act="logout">↩ ${t('Sign out')}</a>` : `<a href="#/auth">🔑 ${t('Sign in')}</a>`}</div>
  <main id="app" tabindex="-1"></main>
  <footer class="foot"><div class="wrap">
    <div class="grid g3">
      <div><div class="brand" style="margin-bottom:8px">${LOGO}<span>PACEA</span></div><p class="sm">A calm, evidence-informed space for mental wellbeing. Prototype 4. Not a medical device and not an emergency service.</p></div>
      <div><h4>Explore</h4><p class="sm"><a href="#/learn">Learn</a> · <a href="#/calm">Calm tools</a> · <a href="#/calm#check">Self-check</a><br><a href="#/doctors">Doctors</a> · <a href="#/community">Community</a> · <a href="#/help">Help &amp; FAQ</a></p></div>
      <div><h4>Safety</h4><p class="sm">If you are in danger or thinking about ending your life: Nepal <b>1166</b> · India <b>14416</b> · or your local emergency number. <button class="link" data-act="sos">See all helplines</button></p></div>
    </div>
    <p class="xs muted mt">Information on PACEA draws on WHO, NICE, NIMH, the American Psychiatric Association and peer-reviewed research, with sources cited beside each topic. It does not replace professional advice, diagnosis or treatment. ${t('Detailed clinical articles are currently in English.')}</p>
  </div></footer>
  <nav class="tabbar" aria-label="Quick">${NAV.map(([p, l, i]) => `<a href="#${p}" class="${on(p) ? 'on' : ''}"><span>${i}</span>${t(l)}</a>`).join('')}</nav>`;
  if (keep) $('#app').replaceWith(keep);
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'sos') { e.preventDefault(); sosModal(); }
  else if (a === 'exit') { e.preventDefault(); location.replace('https://www.google.com'); }
  else if (a === 'theme') { e.preventDefault(); const d = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = d; try { localStorage.setItem('pacea.theme', d); } catch {} shell(); }
  else if (a === 'lang') { e.preventDefault(); setLang(S.lang === 'ne' ? 'en' : 'ne'); shell(); route(); }
  else if (a === 'reload') { location.reload(); }
  else if (a === 'menu') { $('#drawer').classList.toggle('open'); }
  else if (a === 'logout') { e.preventDefault(); try { await post('/auth/logout'); } catch {} S.user = null; location.hash = '#/'; shell(); toast('You have been signed out.'); }
});
document.addEventListener('click', (e) => { if (e.target.closest('#drawer a')) $('#drawer')?.classList.remove('open'); });

async function sosModal() {
  helplines ||= await get('/content/helplines');
  modal(`<h2 style="margin-bottom:.3em">You are not alone</h2>
    <p class="muted">If you are in immediate danger, call your local emergency number now. These free services can help you talk to someone.</p>
    ${helplines.regions.map((r) => `<h4 style="margin-top:18px">${esc(r.name)}</h4>${r.lines.map((l) => `<div class="card flat" style="padding:14px 18px;margin:8px 0"><div class="row between"><div><b>${esc(l.name)}</b><div class="sm muted">${esc(l.note)}</div></div><a class="btn sm" href="tel:${esc(l.number.replace(/[^\d+]/g, ''))}">📞 ${esc(l.number)}</a></div></div>`).join('')}`).join('')}
    <p class="sm" style="margin-top:14px">${esc(helplines.intl.note)} <a href="${esc(helplines.intl.url)}" target="_blank" rel="noopener noreferrer">findahelpline.com</a></p>
    <div class="row mt"><a class="btn soft" href="#/calm/breathing" data-close>🌬️ Breathe with me</a><a class="btn ghost" href="#/calm/grounding" data-close>Grounding</a><button class="btn ghost" data-close>Close</button></div>
    <p class="xs muted mt">Numbers last checked ${esc(helplines.checked)}. Please verify locally.</p>`);
}

export async function loadSession() { try { const r = await get('/me'); S.user = r.user; } catch { S.user = null; } }
export function navTo(p) { if (location.hash === '#' + p) route(); else location.hash = '#' + p; }

async function route() {
  cleanups.forEach((f) => { try { f(); } catch {} }); cleanups = [];
  const full = location.hash.slice(1) || '/'; const [raw, anchor] = full.split('#'); const [path, qs] = raw.split('?'); lastPath = path;
  let m = null, name = null, params = {};
  for (const [re, n, keys] of ROUTES) { const x = re.exec(path); if (x) { name = n; (keys || []).forEach((k, i) => { params[k] = x[i + 1]; }); m = x; break; } }
  const el = $('#app'); shell();
  $('#drawer')?.classList.remove('open');
  if (!name) { el.innerHTML = `<div class="wrap section center"><h1>Page not found</h1><p><a class="btn" href="#/">Go home</a></p></div>`; return; }
  el.innerHTML = '<div class="loading"><div class="spin" role="status" aria-label="Loading"></div></div>';
  window.scrollTo(0, 0);
  const ctx = {
    el, params, query: Object.fromEntries(new URLSearchParams(qs || '')), path,
    onLeave: (f) => cleanups.push(f), nav: navTo, shell, loadSession,
    need(role) { if (!S.user) { location.hash = '#/auth?next=' + encodeURIComponent(raw); return false; } if (role && S.user.role !== role) { el.innerHTML = '<div class="wrap section center"><h2>This area is for another type of account</h2><p><a class="btn" href="#/">Go home</a></p></div>'; return false; } return true; },
    act(map) { const h = (e) => { const b = e.target.closest('[data-act]'); if (!b || !el.contains(b) || !map[b.dataset.act]) return; if (b.tagName === 'A' && !b.getAttribute('href')?.startsWith('#/')) {} e.preventDefault?.(); map[b.dataset.act](b, e); }; el.addEventListener('click', h); cleanups.push(() => el.removeEventListener('click', h)); },
  };
  try {
    const file = { result: 'calm', doctor: 'doctors', book: 'book', pay: 'book', booking: 'book' }[name] || name;
    const mod = await import(`./views/${file}.js`);
    const view = mod[name] || mod.default;
    await view(ctx);
  } catch (err) {
    console.error(err);
    el.innerHTML = `<div class="wrap section center"><h2>Something went wrong</h2><p class="muted">${esc(err.message || 'Please try again.')}</p><p><button class="btn" data-act="reload">Reload</button></p></div>`;
  }
  if (anchor) setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' }), 80);
  el.focus({ preventScroll: true });
  shell();
}
document.addEventListener('pacea:session-ended', () => { shell(); toast('Your session ended. Please sign in again.'); });
window.addEventListener('hashchange', () => {
  const full = location.hash.slice(1) || '/'; const [raw, anchor] = full.split('#'); const path = raw.split('?')[0];
  if (path === lastPath && anchor) document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' }); else route();
});
(async () => { await loadSession(); try { S.meta = await get('/meta'); } catch {} shell(); route(); })();
