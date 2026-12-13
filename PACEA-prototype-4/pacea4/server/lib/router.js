'use strict';
const routes = [];
const compile = (path) => {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  return { re, keys };
};
const add = (method, path, handler, opts = {}) => { const c = compile(path); routes.push({ method, ...c, handler, opts }); };
const match = (method, pathname) => {
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = r.re.exec(pathname);
    if (m) { const params = {}; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); return { route: r, params }; }
  }
  return null;
};
const pathExists = (pathname) => routes.some((r) => r.re.test(pathname));
module.exports = { get: (p, h, o) => add('GET', p, h, o), post: (p, h, o) => add('POST', p, h, o), put: (p, h, o) => add('PUT', p, h, o), patch: (p, h, o) => add('PATCH', p, h, o), del: (p, h, o) => add('DELETE', p, h, o), match, pathExists };
