import { S, esc, get, post, toast, fmtClock, colorFor, ago } from '../core.js';

const EMO = ['❤️', '👍', '🙏', '😊', '🌿', '😢'];

export default async function community(ctx) {
  if (!ctx.need('user')) return;
  if (ctx.params.id) return room(ctx);
  const d = await get('/communities');
  const draw = (cs = d) => {
    ctx.el.innerHTML = `<section class="hero"><div class="wrap" style="grid-template-columns:1fr;padding-top:40px;padding-bottom:38px"><div class="narrow center"><span class="kicker">Community</span><h1>Find your people, gently</h1><p class="lead" style="margin:auto">Small hobby communities with live chat. Be as quiet or as chatty as you like. You appear only under your anonymous alias.</p></div></div></section>
    <div class="wrap section" style="padding-top:30px"><div class="info" style="margin-bottom:20px"><b>Prototype note:</b> to keep chats lively, some members are <b>simulated demo members</b> and are clearly labelled. They are not professionals and do not give medical advice.</div>
    <div class="row between" style="margin-bottom:18px"><h2 class="mb0">Communities</h2><button class="btn" data-act="new">+ Start a community</button></div>
    ${cs.pending.length ? `<div class="note" style="margin-bottom:16px">Awaiting moderator approval: ${cs.pending.map((c) => `<b>${esc(c.name)}</b>`).join(', ')}</div>` : ''}
    <div class="grid auto">${cs.communities.map((c) => `<div class="card hover tech" style="border-top:6px solid ${esc(c.color)}"><div class="feat"><div class="ico" style="background:${esc(c.color)}">${esc(c.emoji)}</div><div><h3>${esc(c.name)}</h3><span class="badge">${esc(c.hobby)}</span> <span class="badge sand">${esc(c.ageGroup)}</span></div></div><p class="sm mb0">${esc(c.descr)}</p><p class="xs muted mb0">👥 ${c.members} members · 🗓 ${esc(c.schedule)}</p>
      <div class="meta row">${c.joined ? `<a class="btn sm" href="#/community/${c.id}">Open chat →</a>` : `<button class="btn sm" data-act="join" data-id="${c.id}">Join</button><a class="btn sm ghost" href="#/community/${c.id}" data-act="peek" data-id="${c.id}">Preview</a>`}</div></div>`).join('')}</div></div>`;
  };
  draw();
  ctx.act({
    join: async (b) => { try { await post(`/communities/${b.dataset.id}/join`); location.hash = '#/community/' + b.dataset.id; } catch (e) { toast(e.message); } },
    peek: (b) => { b.closest('.card').querySelector('[data-act=join]').click(); },
    new: () => { import('../core.js').then(({ modal }) => modal(`<h2>Start a community</h2><p class="muted">A moderator will review it before it goes live.</p><div class="field"><label for="cn">Name</label><input id="cn" maxlength="40"></div><div class="field"><label for="ch">Hobby / theme</label><input id="ch" maxlength="30"></div><div class="field"><label for="cd">Description</label><textarea id="cd" maxlength="200"></textarea></div><div class="row"><button class="btn" id="cs">Submit for review</button><button class="btn ghost" data-close>Cancel</button></div>`, { onMount: (m, close) => { m.querySelector('#cs').onclick = async () => { try { await post('/communities', { name: m.querySelector('#cn').value, hobby: m.querySelector('#ch').value, descr: m.querySelector('#cd').value }); close(); toast('Submitted for moderator review.'); Object.assign(d, await get('/communities')); draw(); } catch (e) { toast(e.message); } }; } })); },
  });
}

async function room(ctx) {
  const id = ctx.params.id;
  const list = await get('/communities'); const c = list.communities.find((x) => String(x.id) === id);
  if (!c) { location.hash = '#/community'; return; }
  if (!c.joined) { try { await post(`/communities/${id}/join`); c.joined = true; } catch (e) { toast(e.message); location.hash = '#/community'; return; } }
  const chans = list.channels; let ch = 'general', lastId = 0, replyTo = null; const seen = new Map(); let members = [];
  try { members = (await get(`/communities/${id}/members`)).members; } catch {}
  ctx.el.innerHTML = `<div class="wrap" style="padding-top:20px"><div class="row between" style="margin-bottom:12px"><div><a href="#/community" class="sm">← Communities</a><h2 style="margin:4px 0 0">${esc(c.emoji)} ${esc(c.name)}</h2></div>
    <div class="row"><span class="badge sand">🗓 ${esc(c.schedule)}</span><button class="btn sm ${c.rsvpMine ? '' : 'soft'}" data-act="rsvp">${c.rsvpMine ? '✓ Going' : "I'm interested"} · ${c.rsvp}</button><button class="btn sm ghost" data-act="leave">Leave</button></div></div>
    <div class="note xs" style="margin-bottom:10px">Prototype: members marked <b>demo member</b> are simulated. This is peer chat, not professional advice. In crisis: Nepal 1166 · India 14416.</div>
    <div class="chat"><aside><b class="xs muted" style="letter-spacing:.1em">CHANNELS</b>${chans.map((x) => `<button class="ch ${x.id === ch ? 'on' : ''}" data-act="ch" data-c="${x.id}"># ${esc(x.name)}</button>`).join('')}<p class="xs muted" style="margin-top:20px" id="cdesc"></p></aside>
    <main><div class="mobile-ch">${chans.map((x) => `<button class="chip ${x.id === ch ? 'on' : ''}" data-act="ch" data-c="${x.id}"># ${esc(x.name)}</button>`).join('')}</div><div class="msgs" id="msgs" aria-live="polite"></div><div class="typing" id="typ"></div>
      <div id="rp" class="xs muted" style="padding:0 14px"></div><form class="composer" id="cf"><input id="ci" maxlength="600" placeholder="Say something kind…" autocomplete="off" aria-label="Message"><button class="btn" aria-label="Send">Send</button></form></main>
    <aside><b class="xs muted" style="letter-spacing:.1em">MEMBERS · ${c.members}</b><div class="stack" style="margin-top:10px">${members.map((m) => `<div class="row gap-s" style="flex-wrap:nowrap"><span class="msg"><span class="av" style="width:30px;height:30px;font-size:.8rem;background:${colorFor(m.alias)}">${esc(m.alias[0])}</span></span><div style="min-width:0"><div class="sm" style="font-weight:700;overflow:hidden;text-overflow:ellipsis">${esc(m.alias)}</div>${m.sim ? '<span class="xs muted">demo member</span>' : ''}</div></div>`).join('')}</div></aside></div></div>`;
  const box = document.getElementById('msgs'), typ = document.getElementById('typ');
  const mhtml = (m) => {
    const rep = m.replyTo && seen.get(m.replyTo);
    return `<div class="msg ${m.mine ? 'me' : ''}" data-id="${m.id}"><div class="av" style="background:${colorFor(m.alias)}">${esc(m.avatar || m.alias[0])}</div><div class="bub"><div class="who">${esc(m.alias)}${m.sim ? ' <span class="badge sand" style="font-size:.64rem;padding:1px 8px">demo member</span>' : ''}${m.mine ? ' (you)' : ''}<small>${fmtClock(m.ts)}</small></div>
      ${rep ? `<div class="reply">↪ ${esc(rep.alias)}: ${esc(rep.text.slice(0, 60))}</div>` : ''}<div class="txt">${esc(m.text)}</div>
      <div class="rx">${Object.entries(m.rx || {}).map(([e, n]) => `<button class="${(m.myRx || []).includes(e) ? 'on' : ''}" data-act="rx" data-id="${m.id}" data-e="${e}">${e} ${n}</button>`).join('')}<span class="acts">${EMO.map((e) => `<button data-act="rx" data-id="${m.id}" data-e="${e}" aria-label="React ${e}">${e}</button>`).join('')}<button data-act="reply" data-id="${m.id}">Reply</button></span></div></div></div>`;
  };
  const addMsgs = (ms, replace) => {
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    if (replace) { box.innerHTML = ''; seen.clear(); lastId = 0; }
    ms.forEach((m) => { seen.set(m.id, m); lastId = Math.max(lastId, m.id); box.insertAdjacentHTML('beforeend', mhtml(m)); });
    if (replace || near) box.scrollTop = box.scrollHeight;
  };
  const refreshOne = (m) => { seen.set(m.id, m); const el = box.querySelector(`[data-id="${m.id}"]`); if (el) el.outerHTML = mhtml(m); };
  const load = async (full) => {
    try { const r = await get(`/communities/${id}/messages?channel=${ch}${full ? '' : '&since=' + lastId}`); if (full) addMsgs(r.messages, true); else if (r.messages.length) addMsgs(r.messages); typ.innerHTML = r.typing.length ? `${esc(r.typing[0])} is typing <i></i><i></i><i></i>` : ''; } catch (e) { if (e.status === 401) clearInterval(iv); }
  };
  document.getElementById('cdesc').textContent = chans.find((x) => x.id === ch).desc;
  const iv = setInterval(() => { if (!document.hidden) load(false); }, 2500); ctx.onLeave(() => clearInterval(iv));
  await load(true);
  const setCh = (x) => { ch = x; replyTo = null; document.getElementById('rp').textContent = ''; ctx.el.querySelectorAll('[data-act=ch]').forEach((b) => b.classList.toggle('on', b.dataset.c === x)); document.getElementById('cdesc').textContent = chans.find((y) => y.id === x).desc; load(true); };
  document.getElementById('cf').onsubmit = async (e) => {
    e.preventDefault(); const inp = document.getElementById('ci'), text = inp.value.trim(); if (!text) return;
    inp.value = ''; try { await post(`/communities/${id}/messages`, { channel: ch, text, replyTo }); replyTo = null; document.getElementById('rp').textContent = ''; await load(false); box.scrollTop = box.scrollHeight; } catch (er) { toast(er.message); inp.value = text; }
  };
  ctx.act({
    ch: (b) => setCh(b.dataset.c),
    reply: (b) => { replyTo = +b.dataset.id; const m = seen.get(replyTo); document.getElementById('rp').innerHTML = `Replying to <b>${esc(m.alias)}</b> · <button class="link xs" data-act="cr">cancel</button>`; document.getElementById('ci').focus(); },
    cr: () => { replyTo = null; document.getElementById('rp').textContent = ''; },
    rx: async (b) => { try { const r = await post(`/messages/${b.dataset.id}/react`, { emoji: b.dataset.e }); refreshOne(r.message); } catch (e) { toast(e.message); } },
    rsvp: async (b) => { const r = await post(`/communities/${id}/rsvp`); toast(r.community.rsvpMine ? 'See you there! 🌿' : 'RSVP removed.'); b.textContent = `${r.community.rsvpMine ? '✓ Going' : "I'm interested"} · ${r.community.rsvp}`; b.classList.toggle('soft', !r.community.rsvpMine); },
    leave: async () => { if (!confirm('Leave this community?')) return; await post(`/communities/${id}/leave`); location.hash = '#/community'; },
  });
}
