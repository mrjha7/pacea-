'use strict';
// SQLite via Node's built-in node:sqlite (no npm dependencies required).
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.PACEA_DATA_DIR || path.join(__dirname, '..', '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = process.env.PACEA_DB || path.join(DATA_DIR, 'pacea.db');
const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;');

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  pw_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','doctor','moderator')),
  alias TEXT NOT NULL,
  gender TEXT, age INTEGER, work TEXT,
  hobbies TEXT NOT NULL DEFAULT '[]',
  ec_rel TEXT, ec_phone TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS doctors(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  gender TEXT NOT NULL,
  tier INTEGER NOT NULL DEFAULT 0,       -- 0 = intern, 1 = 2 years experience
  title TEXT NOT NULL,
  qual TEXT, spec TEXT, bio TEXT, approach TEXT,
  langs TEXT NOT NULL DEFAULT '["English"]',
  topics TEXT NOT NULL DEFAULT '[]',
  reg_no TEXT,
  accepting INTEGER NOT NULL DEFAULT 1,
  avail TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('verified','pending','rejected')),
  reject_reason TEXT,
  supervisor TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS doctor_files(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, name TEXT, mime TEXT, data BLOB
);
CREATE TABLE IF NOT EXISTS bookings(
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_id INTEGER NOT NULL REFERENCES doctors(id),
  length INTEGER NOT NULL,               -- 0 = 30 min, 1 = 60 min, 2 = free 15 min intro
  platform TEXT, lang TEXT,
  day TEXT NOT NULL, slot TEXT NOT NULL,
  topics TEXT NOT NULL DEFAULT '[]', note TEXT, first INTEGER DEFAULT 1,
  amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,                  -- awaiting_payment|pending|confirmed|declined|cancelled|completed|expired
  pay_status TEXT NOT NULL DEFAULT 'unpaid', -- unpaid|paid|free
  pay_ref TEXT, paid_at INTEGER,
  decline_reason TEXT,
  created_at INTEGER NOT NULL, expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_book_slot ON bookings(doctor_id, day, slot);
CREATE TABLE IF NOT EXISTS reviews(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  booking_id TEXT, alias TEXT, stars INTEGER NOT NULL, text TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS journal(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level INTEGER, text TEXT, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS calm_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  technique TEXT NOT NULL, seconds INTEGER NOT NULL DEFAULT 0, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS screenings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answers TEXT NOT NULL, result TEXT NOT NULL, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS communities(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE,
  name TEXT NOT NULL, hobby TEXT, emoji TEXT, age_group TEXT, schedule TEXT,
  descr TEXT, color TEXT,
  status TEXT NOT NULL DEFAULT 'approved' CHECK(status IN ('approved','pending','rejected')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  seed_members INTEGER NOT NULL DEFAULT 20,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS community_members(
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY(community_id, user_id)
);
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  alias TEXT NOT NULL, is_sim INTEGER NOT NULL DEFAULT 0, avatar TEXT,
  text TEXT NOT NULL, reply_to INTEGER,
  rx TEXT NOT NULL DEFAULT '{}',
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_msg ON messages(community_id, channel, ts);
CREATE TABLE IF NOT EXISTS feedback(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  alias TEXT, category TEXT, stars INTEGER, text TEXT, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id TEXT, doctor_id INTEGER, user_id INTEGER, reason TEXT, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS events_rsvp(
  community_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY(community_id,user_id)
);
`);

const j = (v, d) => { try { return v == null ? d : JSON.parse(v); } catch { return d; } };
const tx = (fn) => {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { try { db.exec('ROLLBACK'); } catch {} throw e; }
};
module.exports = { db, j, tx, DATA_DIR, DB_FILE };
