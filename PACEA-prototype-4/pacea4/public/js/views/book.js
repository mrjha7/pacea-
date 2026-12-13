import { S, esc, get, post, avatar, money, fmtDay, fmtTime, toast, tzq, modal, stars } from '../core.js';

const TOPICS = ['Stress', 'Anxiety', 'Low mood', 'Sleep', 'Exams & studies', 'Work pressure', 'Relationships', 'Family', 'Loneliness', 'Grief', 'Self-esteem', 'Not sure'];
const LEN = [{ i: 2, label: 'Free 15-min introduction', sub: 'Meet your doctor, no cost (once a week)' }, { i: 0, label: '30 minutes', sub: 'Most popular' }, { i: 1, label: '60 minutes', sub: 'For deeper work' }];

export async function book(ctx) {
  if (!ctx.need('user')) return;
  const [{ doctor: d }, sl] = await Promise.all([get('/doctors/' + ctx.params.id), get(`/doctors/${ctx.params.id}/slots?${tzq()}`)]);
  const u = S.user;
  const f = { len: 0, day: '', slot: '', platform: 'Video call', lang: d.langs[0], topics: [], note: '', ecRel: u.ecRel || '', ecPhone: u.ecPhone || '', guardian: false, consent: false };
  const minor = u.age != null && u.age < 18;
  const firstDay = sl.days.find((x) => x.slots.some((s) => s.free));
  f.day = firstDay ? firstDay.date : '';
  let step = 1, err = '';
  const price = () => (f.len === 2 ? 0 : f.len === 0 ? d.prices.m30 : d.prices.m60);
  const head = () => `<div class="row" style="flex-wrap:nowrap;gap:14px;margin-bottom:18px">${avatar(d.name)}<div><h2 style="margin:0;font-size:1.4rem">Book ${esc(d.name)}</h2><span class="docid">Doctor ID ${esc(d.code)}</span> <span class="badge ${d.tier ? 'lav' : 'sky'}">${d.tier ? '2 yrs experience' : 'Intern'}</span></div></div><div class="steps">${[1, 2, 3].map((n) => `<i class="${n <= step ? 'on' : ''}"></i>`).join('')}</div>${err ? `<div class="err" role="alert">${esc(err)}</div>` : ''}`;
  const draw = () => {
    let body = '';
    if (step === 1) {
      const day = sl.days.find((x) => x.date === f.day);
      body = `<h3>1 · Choose length</h3><div class="grid g3">${LEN.map((l) => `<button class="opt ${f.len === l.i ? 'on' : ''}" data-len="${l.i}"><b>${l.label}</b><div class="sm muted">${l.sub}</div><div class="price" style="margin-top:6px">${money(l.i === 2 ? 0 : l.i === 0 ? d.prices.m30 : d.prices.m60)}</div></button>`).join('')}</div>
      <h3 class="mt">2 · Pick a day</h3><div class="dates">${sl.days.map((x) => { const free = x.slots.some((s) => s.free); const [, , dd] = x.date.split('-'); return `<button class="date ${x.date === f.day ? 'on' : ''} ${free ? '' : 'off'}" ${free ? '' : 'disabled'} data-day="${x.date}"><small>${fmtDay(x.date).split(' ')[0]}</small><b>${+dd}</b></button>`; }).join('')}</div>
      <h3 class="mt">3 · Pick a time</h3>${day && day.slots.length ? `<div class="slots">${day.slots.map((s) => `<button class="slot ${f.slot === s.t ? 'on' : ''}" ${s.free ? '' : 'disabled'} data-slot="${s.t}">${fmtTime(s.t)}</button>`).join('')}</div><p class="xs muted">Times are in your local time zone.</p>` : '<p class="muted">No times on this day. Try another.</p>'}
      <div class="grid g2 mt"><div class="field"><label>How would you like to meet?</label><select id="plat">${['Video call', 'Audio call', 'Chat'].map((p) => `<option ${f.platform === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div><div class="field"><label>Language</label><select id="lang">${d.langs.map((l) => `<option ${f.lang === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div></div>`;
    } else if (step === 2) {
      body = `<h3>What would you like to talk about?</h3><div class="chips">${TOPICS.map((x) => `<button class="chip ${f.topics.includes(x) ? 'on' : ''}" data-top="${x}">${x}</button>`).join('')}</div>
      <div class="field mt"><label for="note">Anything you want your doctor to know? (optional)</label><textarea id="note" maxlength="600" placeholder="You can share as much or as little as you like.">${esc(f.note)}</textarea></div>
      <h3 class="mt">Emergency contact</h3><p class="sm muted">Used only if a doctor believes you are at serious risk. Every access is logged and visible to you.</p>
      <div class="grid g2"><div class="field"><label for="ecr">Relationship</label><input id="ecr" value="${esc(f.ecRel)}" placeholder="e.g. Mother, friend"></div><div class="field"><label for="ecp">Phone number</label><input id="ecp" inputmode="tel" value="${esc(f.ecPhone)}" placeholder="98XXXXXXXX"></div></div>
      ${minor ? `<label class="check"><input type="checkbox" id="guard" ${f.guardian ? 'checked' : ''}> A parent or guardian knows I am booking this session.</label>` : ''}`;
    } else {
      const day = fmtDay(f.day, true);
      body = `<h3>Review</h3><div class="receipt"><dl><dt>Doctor</dt><dd>${esc(d.name)}</dd><dt>Doctor ID</dt><dd>${esc(d.code)}</dd><dt>When</dt><dd>${day}, ${fmtTime(f.slot)}</dd><dt>Length</dt><dd>${LEN.find((l) => l.i === f.len).label}</dd><dt>Format</dt><dd>${esc(f.platform)} · ${esc(f.lang)}</dd><dt>Topics</dt><dd>${f.topics.map(esc).join(', ')}</dd><dt>Total</dt><dd class="price">${money(price())}</dd></dl></div>
      <label class="check mt"><input type="checkbox" id="consent" ${f.consent ? 'checked' : ''}> I understand PACEA is not an emergency service, and my doctor is ${d.tier ? 'a doctor with two years of experience' : 'a supervised medical intern'}.</label>
      <p class="sm muted">${price() ? 'Next you will see a payment screen. Your slot is held for 10 minutes. <b>Payment is a demo – no real money is charged.</b>' : 'This introduction is free. No payment is needed.'}</p>`;
    }
    ctx.el.innerHTML = `<div class="wrap section" style="padding-top:26px"><div class="narrow"><a href="#/doctor/${d.id}" class="sm">← Back to profile</a><div class="card pad-l" style="margin-top:12px">${head()}${body}
      <div class="row between mt"><button class="btn ghost" data-act="back" ${step === 1 ? 'disabled' : ''}>Back</button><button class="btn lg" data-act="next" id="nx">${step === 3 ? (price() ? 'Continue to payment' : 'Confirm booking') : 'Continue'}</button></div></div></div></div>`;
    ctx.el.querySelector('#plat')?.addEventListener('change', (e) => { f.platform = e.target.value; });
    ctx.el.querySelector('#lang')?.addEventListener('change', (e) => { f.lang = e.target.value; });
    ctx.el.querySelectorAll('[data-len]').forEach((b) => b.onclick = () => { f.len = +b.dataset.len; draw(); });
    ctx.el.querySelectorAll('[data-day]').forEach((b) => b.onclick = () => { f.day = b.dataset.day; f.slot = ''; draw(); });
    ctx.el.querySelectorAll('[data-slot]').forEach((b) => b.onclick = () => { f.slot = b.dataset.slot; draw(); });
    ctx.el.querySelectorAll('[data-top]').forEach((b) => b.onclick = () => { const x = b.dataset.top; f.topics = f.topics.includes(x) ? f.topics.filter((y) => y !== x) : [...f.topics, x].slice(0, 6); keep(); draw(); });
  };
  const keep = () => { const g = (id) => ctx.el.querySelector('#' + id); if (g('note')) f.note = g('note').value; if (g('ecr')) { f.ecRel = g('ecr').value; f.ecPhone = g('ecp').value; } if (g('guard')) f.guardian = g('guard').checked; if (g('consent')) f.consent = g('consent').checked; };
  ctx.act({
    back: () => { keep(); err = ''; step--; draw(); },
    next: async (b) => {
      keep(); err = '';
      if (step === 1 && (!f.day || !f.slot)) err = 'Please choose a day and a time.';
      else if (step === 2 && !f.topics.length) err = 'Please pick at least one topic.';
      else if (step === 2 && (!f.ecRel.trim() || !/^[+\d][\d\s-]{6,18}$/.test(f.ecPhone.trim()))) err = 'Please add an emergency contact (relationship and a valid phone number).';
      else if (step === 2 && minor && !f.guardian) err = 'Please confirm that a parent or guardian knows.';
      else if (step === 3 && !f.consent) err = 'Please tick the box to confirm you understand.';
      if (err) { draw(); window.scrollTo({ top: 0 }); return; }
      if (step < 3) { step++; draw(); window.scrollTo({ top: 0 }); return; }
      b.disabled = true; b.textContent = 'Please wait…';
      try {
        const r = await post('/bookings', { doctorId: d.id, length: f.len, day: f.day, slot: f.slot, platform: f.platform, lang: f.lang, topics: f.topics, note: f.note, ecRel: f.ecRel, ecPhone: f.ecPhone, guardian: f.guardian, consent: f.consent, tz: new Date().getTimezoneOffset() });
        S.user.ecRel = f.ecRel; S.user.ecPhone = f.ecPhone;
        location.hash = r.booking.status === 'awaiting_payment' ? '#/pay/' + r.booking.id : '#/booking/' + r.booking.id;
      } catch (e) { err = e.message; if (e.code === 'slot_taken') { step = 1; } draw(); window.scrollTo({ top: 0 }); }
    },
  });
  draw();
}

export async function pay(ctx) {
  if (!ctx.need('user')) return;
  const { booking: b, doctor: d } = await get('/bookings/' + ctx.params.id);
  if (b.status !== 'awaiting_payment') { location.hash = '#/booking/' + b.id; return; }
  const methods = [['upi', '📱', 'Scan & pay (UPI QR)', true], ['card', '💳', 'Credit / debit card', false], ['net', '🏦', 'Net banking', false], ['wallet', '👛', 'Wallet', false]];
  ctx.el.innerHTML = `<div class="wrap section" style="padding-top:26px"><div class="narrow" style="max-width:920px"><h1 style="font-size:2rem">Complete your booking</h1>
    <div class="info" style="margin-bottom:18px"><b>Demo payment.</b> This prototype shows a sample QR code. No real money is charged and no card or bank details are collected.</div>
    <div class="grid g2" style="align-items:start">
      <div class="card pad-l"><h3>Booking summary</h3><div class="row" style="flex-wrap:nowrap;margin-bottom:12px">${avatar(d.name)}<div><b>${esc(d.name)}</b><br><span class="docid">Doctor ID ${esc(d.code)}</span></div></div>
        <div class="receipt"><dl><dt>Booking ref</dt><dd>${esc(b.id)}</dd><dt>When</dt><dd>${fmtDay(b.day, true)}<br>${fmtTime(b.slot)}</dd><dt>Session</dt><dd>${esc(b.lengthLabel)}</dd><dt>Format</dt><dd>${esc(b.platform)}</dd><dt>Amount</dt><dd class="price">${money(b.amount)}</dd></dl></div>
        <p class="sm muted mt">Slot held for: <span class="timer" id="tm">10:00</span></p><button class="link sm" data-act="cancel">Cancel this booking</button></div>
      <div class="card pad-l center"><h3 style="text-align:left">Payment method</h3><div class="stack" style="text-align:left;margin-bottom:16px">${methods.map(([k, i, l, on]) => `<div class="opt ${on ? 'on' : ''}" ${on ? '' : 'style="opacity:.55;cursor:not-allowed"'}>${i} <b>${l}</b> ${on ? '' : '<span class="badge sand" style="float:right">Coming soon</span>'}</div>`).join('')}</div>
        <div class="qrbox"><img src="/api/bookings/${esc(b.id)}/qr.svg" alt="Demo payment QR code for ${money(b.amount)}" width="230" height="230"></div>
        <p class="sm" style="margin:12px 0 4px">Paying <b>${money(b.amount)}</b> to <b>PACEA · ${esc(d.code)}</b></p><p class="xs muted">Scanning shows the text “NOT A REAL PAYMENT”.</p>
        <button class="btn block lg" data-act="paid" id="pd">I have paid (demo)</button></div></div></div></div>`;
  const end = b.expiresAt; const tm = ctx.el.querySelector('#tm');
  const iv = setInterval(() => { const s = Math.max(0, Math.floor((end - Date.now()) / 1000)); tm.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (!s) { clearInterval(iv); tm.textContent = 'expired'; ctx.el.querySelector('#pd').disabled = true; toast('The payment window expired. Please book again.'); } }, 1000);
  ctx.onLeave(() => clearInterval(iv));
  ctx.act({
    paid: async (btn) => { btn.disabled = true; btn.textContent = 'Confirming…'; try { const r = await post(`/bookings/${b.id}/pay`); sessionStorage.setItem('pacea.receipt.' + b.id, JSON.stringify(r.receipt)); location.hash = '#/booking/' + b.id; } catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'I have paid (demo)'; } },
    cancel: async () => { if (!confirm('Cancel this booking?')) return; await post(`/bookings/${b.id}/cancel`); toast('Booking cancelled.'); location.hash = '#/doctors'; },
  });
}

export async function booking(ctx) {
  if (!ctx.need('user')) return;
  const { booking: b, doctor: d } = await get('/bookings/' + ctx.params.id);
  let rc = null; try { rc = JSON.parse(sessionStorage.getItem('pacea.receipt.' + b.id)); } catch {}
  const pending = b.status === 'pending';
  const ok = ['confirmed', 'pending', 'completed'].includes(b.status);
  ctx.el.innerHTML = `<div class="wrap section" style="padding-top:30px"><div class="narrow"><div class="card pad-l center">
    ${ok ? `<div class="tick"><svg viewBox="0 0 24 24"><path d="M5 13l4 4 10-10"/></svg></div><h1 style="font-size:2rem">${pending ? 'Request sent' : b.status === 'completed' ? 'Session completed' : 'You are booked'}</h1><p class="muted">${pending ? `${esc(d.name)} will confirm your session shortly. You will see the update in your profile.` : `Your session with ${esc(d.name)} is confirmed.`}</p>` : `<h1 style="font-size:2rem">Booking ${esc(b.status.replace('_', ' '))}</h1>`}
    <div class="receipt" style="text-align:left;margin:18px 0"><dl><dt>Booking ref</dt><dd>${esc(b.id)}</dd><dt>Doctor</dt><dd>${esc(d.name)} · ${esc(d.code)}</dd><dt>When</dt><dd>${fmtDay(b.day, true)}, ${fmtTime(b.slot)}</dd><dt>Session</dt><dd>${esc(b.lengthLabel)} · ${esc(b.platform)}</dd><dt>Status</dt><dd>${esc(b.status)}</dd><dt>Payment</dt><dd>${b.payStatus === 'paid' ? `Paid ${money(b.amount)} (demo) · ${esc(b.payRef)}` : esc(b.payStatus)}</dd>${rc ? `<dt>Receipt</dt><dd>${esc(rc.no)}</dd>` : ''}</dl></div>
    <div class="row" style="justify-content:center">${ok ? `<a class="btn" href="/api/bookings/${esc(b.id)}/ics">📅 Add to calendar</a>` : ''}<a class="btn ghost" href="#/me">My sessions</a><a class="btn soft" href="#/calm/breathing">Calm before your session</a></div></div>
    <div class="card mt"><h3>What happens next</h3><ul class="ticks"><li>You will find the session in <b>Profile → My sessions</b>. (In this prototype, live calls are not connected yet.)</li><li>Think about what you would like to talk about. A few notes can help.</li><li>If you need to cancel, you can do so from your profile.</li></ul></div></div></div>`;
}
