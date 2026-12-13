// Shared helpers: API client, state, escaping, toasts, modals, formatting.
export const S = { user: null, meta: {}, lang: 'en' };

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export class ApiError extends Error { constructor(m, status, code) { super(m); this.status = status; this.code = code; } }
export async function api(method, path, body) {
  let res;
  try {
    res = await fetch('/api' + path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-PACEA': '1' }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch { throw new ApiError('You appear to be offline. Please check your connection and try again.', 0, 'offline'); }
  let data = null; const ct = res.headers.get('content-type') || '';
  if (ct.includes('json')) { try { data = await res.json(); } catch { data = null; } } else data = await res.text();
  if (!res.ok) {
    if (res.status === 401 && S.user) { S.user = null; document.dispatchEvent(new CustomEvent('pacea:session-ended')); }
    throw new ApiError((data && data.error) || 'Something went wrong.', res.status, data && data.code);
  }
  return data;
}
export const get = (p) => api('GET', p);
export const post = (p, b = {}) => api('POST', p, b);
export const put = (p, b = {}) => api('PUT', p, b);
export const patch = (p, b = {}) => api('PATCH', p, b);
export const del = (p, b = {}) => api('DELETE', p, b);
export const tzq = () => `tz=${new Date().getTimezoneOffset()}`;

let tt;
export function toast(msg, ms = 3200) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg; document.body.appendChild(el);
  clearTimeout(tt); tt = setTimeout(() => el.remove(), ms);
}
export function modal(html, { onMount, dismiss = true } = {}) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape' && dismiss) close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg && dismiss) close(); });
  bg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  bg.querySelector('button,[href],input')?.focus();
  if (onMount) onMount(bg, close);
  return close;
}
export const money = (n) => (n ? '₹' + Number(n).toLocaleString('en-IN') : 'Free');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const fmtDay = (ymd, long) => { const [y, m, d] = ymd.split('-').map(Number); const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return long ? `${WD[w]}, ${d} ${MON[m - 1]} ${y}` : `${WD[w]} ${d} ${MON[m - 1]}`; };
export const fmtTime = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const fmtTs = (ts) => { const d = new Date(ts); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
export const fmtClock = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const ago = (ts) => { const s = (Date.now() - ts) / 1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return fmtTs(ts); };
const HUES = ['#4E9C98', '#6F68B0', '#4F82B3', '#C0825A', '#5D9A74', '#A5688F', '#6C8FA8', '#B07F4A'];
export const colorFor = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; };
export const initials = (n) => String(n).replace(/^Dr\.?\s*/i, '').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
export const avatar = (name, cls = '') => `<div class="avatar ${cls}" style="background:linear-gradient(135deg,${colorFor(name)},${colorFor(name + 'x')})" aria-hidden="true">${esc(initials(name))}</div>`;
export const stars = (r) => r == null ? '' : `<span class="stars" aria-label="${r} out of 5">${'★'.repeat(Math.round(r))}${'☆'.repeat(5 - Math.round(r))}</span> <b>${r}</b>`;
export const sourceChips = (keys, srcs, plain) => (keys || []).filter((k, i, a) => !(srcs && srcs[k]) || a.findIndex((x) => srcs[x] && srcs[x].org === srcs[k].org) === i).map((k) => srcs && srcs[k] ? plain ? `<span class="src" title="${esc(srcs[k].title)}">${esc(srcs[k].org)}</span>` : `<a class="src" href="${esc(srcs[k].url)}" target="_blank" rel="noopener noreferrer" title="${esc(srcs[k].title)}">${esc(srcs[k].org)}</a>` : '').join('');

// content cache
const cache = {};
export const cached = async (key, path) => (cache[key] ||= await get(path));
export const fromFile = (name, data) => { const b = new Blob([data], { type: 'text/plain' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
