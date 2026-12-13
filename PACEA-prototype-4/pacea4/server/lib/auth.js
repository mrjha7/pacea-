'use strict';
const crypto = require('crypto');
const { db, j } = require('./db');
const { HttpError, unauth, forbid } = require('./http');

const SESSION_MS = 7 * 24 * 3600 * 1000;
const COOKIE = 'pacea_sid';

function hashPassword(pw) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, key) => e ? reject(e) : resolve(`s1$${salt.toString('hex')}$${key.toString('hex')}`));
  });
}
function verifyPassword(pw, stored) {
  return new Promise((resolve) => {
    const [v, saltHex, keyHex] = String(stored).split('$');
    if (v !== 's1') return resolve(false);
    crypto.scrypt(pw, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 }, (e, key) => {
      if (e) return resolve(false);
      const a = Buffer.from(keyHex, 'hex');
      resolve(a.length === key.length && crypto.timingSafeEqual(a, key));
    });
  });
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)').run(sha(token), userId, now + SESSION_MS, now);
  return token;
}
function cookieHeader(token, secure) {
  return `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_MS / 1000}${secure ? '; Secure' : ''}`;
}
const clearCookie = () => `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;

function userFromRequest(req, cookies) {
  const tok = cookies[COOKIE];
  if (!tok) return null;
  const row = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`).get(sha(tok), Date.now());
  return row || null;
}
function destroySession(cookies) {
  if (cookies[COOKIE]) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(cookies[COOKIE]));
}
function purgeSessions() { db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now()); }
setInterval(purgeSessions, 3600 * 1000).unref();

const ADJ = ['Quiet', 'Gentle', 'Calm', 'Brave', 'Kind', 'Soft', 'Bright', 'Steady', 'Warm', 'Silver', 'Mellow', 'Hopeful', 'Serene', 'Patient'];
const NOUN = ['Maple', 'River', 'Cloud', 'Lotus', 'Sparrow', 'Pine', 'Moon', 'Meadow', 'Willow', 'Breeze', 'Harbor', 'Fern', 'Lantern', 'Dawn'];
function makeAlias() {
  const n = crypto.randomInt(10, 99);
  return `${ADJ[crypto.randomInt(ADJ.length)]} ${NOUN[crypto.randomInt(NOUN.length)]} ${n}`;
}
function publicUser(u) {
  if (!u) return null;
  let doctor = null;
  if (u.role === 'doctor') {
    const d = db.prepare('SELECT id,code,name,status,reject_reason FROM doctors WHERE owner_id=?').get(u.id);
    doctor = d || null;
  }
  return {
    id: u.id, email: u.email, role: u.role, alias: u.alias, gender: u.gender, age: u.age, work: u.work,
    hobbies: j(u.hobbies, []), ecRel: u.ec_rel, ecPhone: u.ec_phone, createdAt: u.created_at, doctor,
  };
}
const requireUser = (u) => { if (!u) throw unauth(); return u; };
const requireRole = (u, ...roles) => { requireUser(u); if (!roles.includes(u.role)) throw forbid(); return u; };

module.exports = { hashPassword, verifyPassword, createSession, cookieHeader, clearCookie, userFromRequest, destroySession, makeAlias, publicUser, requireUser, requireRole, sha };
