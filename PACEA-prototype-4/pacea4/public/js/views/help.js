import { S, esc, get, post, cached, toast } from '../core.js';

export default async function help(ctx) {
  const [{ faq }, hl] = await Promise.all([cached('faq', '/content/faq'), cached('hl', '/content/helplines')]);
  let stars = 0;
  ctx.el.innerHTML = `<section class="hero"><div class="wrap" style="grid-template-columns:1fr;padding-top:40px;padding-bottom:38px"><div class="narrow center"><span class="kicker">Help</span><h1>Help &amp; safety</h1><p class="lead" style="margin:auto">Answers, free helplines and a way to tell us how we are doing.</p></div></div></section>
  <div class="wrap section" style="padding-top:30px"><div class="narrow">
    <h2>Free helplines</h2>${hl.regions.map((r) => `<h4>${esc(r.name)}</h4><div class="stack">${r.lines.map((l) => `<div class="card flat row between"><div><b>${esc(l.name)}</b><div class="sm muted">${esc(l.note)}</div></div><a class="btn sm" href="tel:${esc(l.number.replace(/[^\d+]/g, ''))}">📞 ${esc(l.number)}</a></div>`).join('')}</div>`).join('')}
    <p class="sm">${esc(hl.intl.note)} <a href="${esc(hl.intl.url)}" target="_blank" rel="noopener noreferrer">findahelpline.com</a> · Last checked ${esc(hl.checked)}.</p>
    <h2 class="mt-l">Frequently asked questions</h2>${faq.map((f) => `<details class="acc"><summary>${esc(f.q)}</summary><div class="body">${esc(f.a)}</div></details>`).join('')}
    <h2 class="mt-l">Tell us what you think</h2><div class="card"><div class="field"><label>Rating</label><div class="mood" id="st">${[1, 2, 3, 4, 5].map((n) => `<button data-n="${n}">${'★'.repeat(n)}</button>`).join('')}</div></div>
      <div class="field"><label for="cat">About</label><select id="cat">${['General', 'Calm tools', 'Self-check', 'Doctors', 'Community', 'Design', 'Bug'].map((c) => `<option>${c}</option>`).join('')}</select></div>
      <div class="field"><label for="ft">Your feedback</label><textarea id="ft" maxlength="1200" placeholder="What worked? What could be calmer or clearer?"></textarea></div><button class="btn" id="fs">Send feedback</button></div></div></div>`;
  ctx.el.querySelectorAll('#st button').forEach((b) => b.onclick = () => { stars = +b.dataset.n; ctx.el.querySelectorAll('#st button').forEach((x) => x.classList.toggle('on', +x.dataset.n <= stars)); });
  ctx.el.querySelector('#fs').onclick = async () => { try { await post('/feedback', { stars, category: ctx.el.querySelector('#cat').value, text: ctx.el.querySelector('#ft').value }); toast('Thank you – your feedback was sent.'); ctx.el.querySelector('#ft').value = ''; } catch (e) { toast(e.message); } };
}
