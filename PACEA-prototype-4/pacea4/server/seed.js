'use strict';
// Seeds demo doctors, communities, and demo accounts on first run (idempotent).
const { db, tx } = require('./lib/db');
const { hashPassword } = require('./lib/auth');
const crypto = require('crypto');

const WEEK = (slots) => ({ 1: slots, 2: slots, 3: slots, 4: slots, 5: slots, 6: slots.slice(0, 3), 0: [] });
const ALL = ['10:00', '12:00', '15:00', '17:00', '19:00'];
const MORN = ['10:00', '12:00', '15:00'];
const EVE = ['15:00', '17:00', '19:00'];

const DOCTORS = [
  // 2 male interns, 2 female interns, 2 male + 2 female doctors with 2 years of experience
  { code: 'PD-1001', name: 'Dr. Arjun Karki', gender: 'M', tier: 0, title: 'Medical Intern · Psychiatry rotation', qual: 'MBBS (final-year intern)', spec: 'Stress, student wellbeing, sleep', langs: ['English', 'Nepali', 'Hindi'], topics: ['Stress', 'Sleep', 'Exams & studies'], bio: 'Interested in how study pressure and sleep affect mood. Offers a calm, practical space to talk, working under consultant supervision.', approach: 'Active listening, sleep and routine coaching, simple CBT skills.', supervisor: 'Supervised by a consultant psychiatrist', reg: 'NMC-INT-2318', avail: WEEK(ALL) },
  { code: 'PD-1002', name: 'Dr. Rohan Mishra', gender: 'M', tier: 0, title: 'Medical Intern · Community medicine', qual: 'MBBS (final-year intern)', spec: 'Anxiety, loneliness, adjustment', langs: ['English', 'Hindi', 'Maithili'], topics: ['Anxiety', 'Loneliness', 'Life changes'], bio: 'Passionate about community mental health and making first conversations less intimidating.', approach: 'Supportive counselling, grounding and breathing skills, signposting to further care.', supervisor: 'Supervised by a consultant psychiatrist', reg: 'NMC-INT-2377', avail: WEEK(EVE) },
  { code: 'PD-1003', name: 'Dr. Sneha Thapa', gender: 'F', tier: 0, title: 'Medical Intern · Psychiatry rotation', qual: 'MBBS (final-year intern)', spec: 'Young adults, self-esteem, body image', langs: ['English', 'Nepali'], topics: ['Self-esteem', 'Body image', 'Relationships'], bio: 'Enjoys working with students and young adults. Gentle, non-judgemental, and good at helping people find words for what they feel.', approach: 'Strengths-based listening, self-compassion, thought-record practice.', supervisor: 'Supervised by a consultant psychiatrist', reg: 'NMC-INT-2402', avail: WEEK(MORN) },
  { code: 'PD-1004', name: 'Dr. Anjali Rai', gender: 'F', tier: 0, title: 'Medical Intern · Internal medicine', qual: 'MBBS (final-year intern)', spec: 'Burnout, women\'s wellbeing, health anxiety', langs: ['English', 'Nepali', 'Bengali'], topics: ['Burnout', 'Health anxiety', 'Family pressure'], bio: 'Brings a whole-person view of health: sleep, body and mind together. Warm and unhurried.', approach: 'Psychoeducation, relaxation training, pacing and boundaries.', supervisor: 'Supervised by a consultant physician', reg: 'NMC-INT-2425', avail: WEEK(ALL) },
  { code: 'PD-2001', name: 'Dr. Vikram Adhikari', gender: 'M', tier: 1, title: 'Medical Officer · 2 years\' experience', qual: 'MBBS · Certificate in Mental Health (mhGAP)', spec: 'Depression, anxiety, workplace stress', langs: ['English', 'Nepali', 'Hindi'], topics: ['Depression', 'Anxiety', 'Work stress'], bio: 'Two years of clinical practice with a focus on common mental-health conditions in primary care. Clear, practical and encouraging.', approach: 'Behavioural activation, CBT-informed skills, goal-setting between sessions.', supervisor: null, reg: 'NMC-34521', avail: WEEK(ALL) },
  { code: 'PD-2002', name: 'Dr. Sameer Khanna', gender: 'M', tier: 1, title: 'Medical Officer · 2 years\' experience', qual: 'MBBS · Diploma in Counselling', spec: 'Panic, sleep, men\'s mental health', langs: ['English', 'Hindi', 'Punjabi'], topics: ['Panic', 'Sleep', 'Anger', 'Men\'s mental health'], bio: 'Helps people who find it hard to open up. Steady, down-to-earth, and comfortable with silence.', approach: 'Panic and sleep skills, problem-solving, psychoeducation.', supervisor: null, reg: 'NMC-34890', avail: WEEK(EVE) },
  { code: 'PD-2003', name: 'Dr. Priya Subedi', gender: 'F', tier: 1, title: 'Medical Officer · 2 years\' experience', qual: 'MBBS · Certificate in Perinatal Mental Health', spec: 'Depression, anxiety, women\'s mental health', langs: ['English', 'Nepali', 'Hindi'], topics: ['Depression', 'Postnatal wellbeing', 'Relationships'], bio: 'Two years of clinical experience supporting women and young adults. Compassionate, thorough and respectful of your pace.', approach: 'Behavioural activation, interpersonal focus, self-compassion.', supervisor: null, reg: 'NMC-35102', avail: WEEK(ALL) },
  { code: 'PD-2004', name: 'Dr. Meera Iyer', gender: 'F', tier: 1, title: 'Medical Officer · 2 years\' experience', qual: 'MBBS · PG Diploma in Clinical Psychology (ongoing)', spec: 'Trauma-informed care, grief, OCD basics', langs: ['English', 'Tamil', 'Hindi'], topics: ['Grief', 'Trauma', 'OCD'], bio: 'Trauma-informed and patient. Helps you feel safe first, then goes at your pace.', approach: 'Stabilisation skills, grounding, graded exposure planning, referral where needed.', supervisor: null, reg: 'NMC-35377', avail: WEEK(MORN) },
];

const COMMUNITIES = [
  { slug: 'canvas-corner', name: 'Canvas Corner', hobby: 'Art', emoji: '🎨', age: '16-25', schedule: 'Sat 4:00 PM', descr: 'Sketch, doodle, paint – share your work without judgement.', color: '#C8D8F0', n: 34 },
  { slug: 'code-and-chill', name: 'Code & Chill', hobby: 'Coding', emoji: '💻', age: '16-30', schedule: 'Sun 6:00 PM', descr: 'Build side projects together. Debug your code, not your self-worth.', color: '#D6D1F2', n: 41 },
  { slug: 'mindful-movers', name: 'Mindful Movers', hobby: 'Fitness', emoji: '🧘', age: 'All ages', schedule: 'Daily 6:30 AM', descr: 'Yoga, stretching and walks. Gentle, beginner-friendly movement.', color: '#CFE6DA', n: 52 },
  { slug: 'trail-tribe', name: 'Trail Tribe', hobby: 'Outdoors', emoji: '🥾', age: '18-35', schedule: 'Sat 7:00 AM', descr: 'Weekend hikes and nature walks. Fresh air is good company.', color: '#D5EAD0', n: 27 },
  { slug: 'sound-circle', name: 'Sound Circle', hobby: 'Music', emoji: '🎵', age: 'All ages', schedule: 'Fri 7:30 PM', descr: 'Share playlists, jam, sing or just listen together.', color: '#F1D9E4', n: 38 },
  { slug: 'page-turners', name: 'Page Turners', hobby: 'Books', emoji: '📚', age: 'All ages', schedule: 'Sun 11:00 AM', descr: 'A cosy book club – fiction, poetry and self-help recommendations.', color: '#F2E3C9', n: 30 },
];

async function seed() {
  const hasDocs = db.prepare('SELECT COUNT(*) c FROM doctors').get().c;
  const hasMod = db.prepare("SELECT COUNT(*) c FROM users WHERE role='moderator'").get().c;
  const demo = process.env.PACEA_DEMO !== '0';
  const adminEmail = (process.env.PACEA_ADMIN_EMAIL || 'moderator@pacea.demo').toLowerCase();
  let adminPw = process.env.PACEA_ADMIN_PASSWORD;
  if (!hasMod) {
    let generated = false;
    if (!adminPw) { if (demo) adminPw = 'Moderator#2026'; else { adminPw = crypto.randomBytes(9).toString('base64url'); generated = true; } }
    const h = await hashPassword(adminPw);
    db.prepare("INSERT INTO users(email,pw_hash,role,alias,created_at) VALUES(?,?,?,?,?)").run(adminEmail, h, 'moderator', 'PACEA Moderator', Date.now());
    if (generated) console.log(`[seed] Moderator created: ${adminEmail}  password: ${adminPw}  (change PACEA_ADMIN_PASSWORD to set your own)`);
  }
  if (!hasDocs) {
    const ins = db.prepare(`INSERT INTO doctors(code,name,gender,tier,title,qual,spec,bio,approach,langs,topics,reg_no,avail,supervisor,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'verified',?)`);
    tx(() => { for (const d of DOCTORS) ins.run(d.code, d.name, d.gender, d.tier, d.title, d.qual, d.spec, d.bio, d.approach, JSON.stringify(d.langs), JSON.stringify(d.topics), d.reg, JSON.stringify(d.avail), d.supervisor, Date.now()); });
    // a few seeded reviews so profiles feel real
    const rv = db.prepare('INSERT INTO reviews(doctor_id,alias,stars,text,created_at) VALUES(?,?,?,?,?)');
    const ids = Object.fromEntries(db.prepare('SELECT id,code FROM doctors').all().map((r) => [r.code, r.id]));
    const R = [
      ['PD-1001', 'Gentle Pine 21', 5, 'Helped me build a bedtime routine before exams. Very kind and patient.'],
      ['PD-1003', 'Soft Lantern 44', 5, 'I could finally put words to what I was feeling. No judgement at all.'],
      ['PD-1004', 'Calm Willow 38', 4, 'Practical advice on burnout and boundaries. Felt heard.'],
      ['PD-2001', 'Steady River 12', 5, 'The behavioural activation plan actually worked for me. Clear and encouraging.'],
      ['PD-2001', 'Quiet Maple 60', 5, 'Professional and warm. I left with a plan and felt lighter.'],
      ['PD-2002', 'Brave Cloud 09', 4, 'Gave me tools for panic that I still use.'],
      ['PD-2003', 'Warm Meadow 52', 5, 'Respectful of my pace. I felt safe the whole time.'],
      ['PD-2004', 'Serene Fern 27', 5, 'Explained grounding in a way that finally clicked.'],
    ];
    tx(() => R.forEach((r) => rv.run(ids[r[0]], r[1], r[2], r[3], Date.now() - Math.random() * 6e9)));
  }
  if (!db.prepare('SELECT COUNT(*) c FROM communities').get().c) {
    const ic = db.prepare("INSERT INTO communities(slug,name,hobby,emoji,age_group,schedule,descr,color,status,seed_members,created_at) VALUES(?,?,?,?,?,?,?,?,'approved',?,?)");
    tx(() => COMMUNITIES.forEach((c) => ic.run(c.slug, c.name, c.hobby, c.emoji, c.age, c.schedule, c.descr, c.color, c.n, Date.now())));
    const { seedMessages } = require('./lib/bot');
    seedMessages();
  }
  if (demo) {
    const mk = async (email, pw, role, alias, extra = {}) => {
      if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) return null;
      const r = db.prepare('INSERT INTO users(email,pw_hash,role,alias,gender,age,work,hobbies,ec_rel,ec_phone,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
        .run(email, await hashPassword(pw), role, alias, extra.gender || null, extra.age || null, extra.work || null, JSON.stringify(extra.hobbies || []), extra.ecRel || null, extra.ecPhone || null, Date.now());
      return Number(r.lastInsertRowid);
    };
    await mk('demo.patient@pacea.demo', 'Demo#Patient1', 'user', 'Gentle Harbor 31', { gender: 'F', age: 22, work: 'Student', hobbies: ['Art', 'Music'], ecRel: 'Mother', ecPhone: '9800000000' });
    const did = await mk('demo.doctor@pacea.demo', 'Demo#Doctor1', 'doctor', 'Dr. Priya Subedi');
    if (did) db.prepare("UPDATE doctors SET owner_id=? WHERE code='PD-2003'").run(did);
  }
}
module.exports = { seed, DOCTORS, COMMUNITIES };
