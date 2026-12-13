'use strict';
// Simulated community members for the prototype. They hold a simple, warm, context-aware
// conversation, are always labelled "demo member", never give medical advice, and drop the
// persona to share helplines if someone mentions self-harm.
const { db } = require('./db');

const PERSONAS = {
  'canvas-corner':  [{ alias: 'Soft Sparrow 18', av: '🎨', bio: 'doodler, watercolour beginner' }, { alias: 'Mellow Fern 42', av: '🖌️', bio: 'digital artist' }],
  'code-and-chill': [{ alias: 'Steady Lantern 27', av: '💻', bio: 'learning web dev' }, { alias: 'Bright River 09', av: '🧑‍💻', bio: 'python tinkerer' }],
  'mindful-movers': [{ alias: 'Calm Meadow 33', av: '🧘', bio: 'yoga in the mornings' }, { alias: 'Warm Pine 56', av: '🚶', bio: 'daily walker' }],
  'trail-tribe':    [{ alias: 'Brave Cloud 14', av: '🥾', bio: 'weekend hiker' }, { alias: 'Hopeful Breeze 61', av: '⛰️', bio: 'loves sunrise treks' }],
  'sound-circle':   [{ alias: 'Gentle Harbor 22', av: '🎵', bio: 'plays guitar badly (happily)' }, { alias: 'Serene Moon 48', av: '🎧', bio: 'playlist collector' }],
  'page-turners':   [{ alias: 'Kind Willow 35', av: '📚', bio: 'fiction and poetry' }, { alias: 'Patient Dawn 19', av: '📖', bio: 'reads before bed' }],
};
const DEFAULT_PERSONAS = [{ alias: 'Quiet Maple 07', av: '🌿', bio: 'here to chat' }, { alias: 'Kind Lotus 51', av: '🪷', bio: 'here to listen' }];
const personasFor = (slug) => PERSONAS[slug] || DEFAULT_PERSONAS;

const HOBBY = {
  'Art': { kw: /(draw|sketch|paint|art|canvas|colou?r|doodle|watercolou?r|illustrat)/, r: [
    'I love that. Do you prefer pencil, paint or digital? I\'ve been sketching tiny plants lately – no pressure to be good at it, it just calms my head.',
    'Honestly the best part of art for me is that nobody grades it. What are you working on at the moment?',
    'Try a 10-minute doodle with no goal – just lines. It\'s weirdly relaxing. Want a prompt? Draw the view from your window.'] },
  'Coding': { kw: /(code|coding|bug|python|javascript|program|project|app|website|debug|java|html)/, r: [
    'Ah, debugging – the art of staring until the answer appears. 😄 What are you building?',
    'Small steps help me: write the smallest thing that works, then grow it. Are you stuck on something specific?',
    'One thing that helps me: stand up and walk for five minutes when a bug wins. It\'s usually obvious after.'] },
  'Fitness': { kw: /(yoga|stretch|walk|run|exercise|workout|gym|move|movement|fitness|jog)/, r: [
    'Nice! I started with just 10 minutes of stretching and it grew from there. What kind of movement feels good to you?',
    'Gentle counts. Even a slow walk and a few deep breaths is a win. How are you feeling after you move?',
    'Morning light plus a short walk does wonders for me. What time of day works best for you?'] },
  'Outdoors': { kw: /(hike|trail|trek|mountain|nature|walk|forest|camp|outdoor|sunrise|river)/, r: [
    'Yes! Nothing resets my mind like a trail. Do you have a favourite spot near you?',
    'Our Saturday walk is a relaxed pace, nobody gets left behind. Have you hiked before, or would this be your first?',
    'Fresh air and no phone signal – honestly therapy-adjacent. 🌲 What\'s the best view you\'ve seen?'] },
  'Music': { kw: /(music|song|playlist|guitar|sing|piano|band|listen|lyrics|album|beat)/, r: [
    'Music saves my evenings. What are you listening to lately? I\'m always collecting playlists.',
    'I play guitar badly but happily – the effort is the point. Do you play anything?',
    'Is there a song that always makes you feel a bit better? I\'d love to hear it.'] },
  'Books': { kw: /(book|read|novel|poem|poetry|story|author|chapter|library|fiction)/, r: [
    'Ooh, what are you reading? I like a slow novel before bed – no screens, and it quiets my thoughts.',
    'Poetry or fiction? I\'ve been dipping into short stories because they\'re easy to finish.',
    'A book that feels like a hug is my favourite kind. Do you have one?'] },
};

const T = {
  greet: [
    'Hey {n}! 👋 Welcome. How\'s your day going so far?',
    'Hi {n}, so glad you stopped by. How are you doing today?',
    'Hello {n}! It\'s good to see you here. What\'s on your mind?'],
  howru: [
    'I\'m doing okay, a bit sleepy but good. 🙂 Thanks for asking! What about you – how are you really?',
    'Pretty calm today, actually. How about you?',
    'Good, thanks. I took a short walk earlier which helped. How are you?'],
  thanks: [
    'Anytime, {n}. I\'m glad to be here with you. 💛',
    'Of course! That\'s what this space is for.',
    'You\'re very welcome. Thank you for trusting us with it.'],
  bye: [
    'Take care, {n}. Be gentle with yourself tonight. 🌙',
    'See you soon! Drink some water and rest well.',
    'Bye for now – come back any time you want company.'],
  sad: [
    'I\'m sorry you\'re feeling this low, {n}. That sounds really heavy. Do you want to tell me more about what\'s been going on?',
    'Thank you for saying it out loud – that takes courage. Has it been like this for a while, or is it more today?',
    'That sounds painful. You\'re not alone in this. Is there one small thing that\'s felt even a tiny bit easier lately?'],
  anxious: [
    'That sounds really uncomfortable. When my mind races I try breathing out slowly, longer than I breathe in – the Calm section has a guided one. Want to tell me what\'s worrying you?',
    'Worry can feel so loud. What\'s the thought that keeps coming back the most?',
    'I get that. One thing that helps me is naming five things I can see right now. Want to try it together?'],
  stress: [
    'That sounds like a lot to carry. What feels like the heaviest part right now?',
    'Pressure piles up so fast. If you could take just one thing off your plate this week, what would it be?',
    'You\'re juggling a lot, {n}. Breaking it into tiny steps helps me. What\'s the very first step?'],
  exam: [
    'Exam stress is so real. Have you been able to take short breaks? Even 5 minutes helps your brain.',
    'You\'re doing your best, and that counts. What subject is stressing you most? Maybe we can plan a small first step.',
    'Studying in short blocks with breaks helped me. Are you sleeping okay during this?'],
  lonely: [
    'I\'m really glad you\'re here. Feeling lonely is so common, even if it feels like you\'re the only one. What would a good conversation look like for you right now?',
    'Thank you for sharing that. You\'re welcome to hang out here as long as you like. Is there something you enjoy that we could talk about?',
    'That sounds hard. Sometimes reaching out is the scariest part, and you just did it. 💛'],
  sleep: [
    'Poor sleep makes everything harder. Do you have a wind-down routine? I try to switch screens off an hour before bed.',
    'Ugh, that\'s rough. The body-scan in Calm is lovely for nights like that. What\'s keeping you up – body or thoughts?',
    'Tough one. Keeping a steady wake-up time has helped me more than anything else. How many hours are you getting?'],
  tired: [
    'You sound drained. Rest isn\'t lazy, it\'s needed. Have you had a chance to slow down today?',
    'Being tired all the time is exhausting in itself. Are you getting some daylight and movement, even a little?'],
  angry: [
    'That sounds really frustrating. It makes sense to feel that way. Want to vent? I\'m listening.',
    'Anger usually tells us something matters. What happened?'],
  happy: [
    'That\'s wonderful, {n}! 🎉 Tell me more – what happened?',
    'I love hearing that. You deserve good days. What made it good?',
    'Yay! Hold on to that feeling. What are you most proud of?'],
  bored: [
    'Ha, I know that one. Want a micro-challenge? Go to the window and describe three things you notice.',
    'Boredom can be a good time to try something tiny and new. What\'s something you\'ve been curious about?'],
  grief: [
    'I\'m so sorry for your loss. Grief has no timetable. Would you like to tell me about them?',
    'That is a lot to hold. Be gentle with yourself. Do you have someone you can lean on right now?'],
  event: [
    'We usually meet on {sched}. It\'s relaxed, no pressure to talk if you don\'t feel like it. Would you like to come along?',
    'Our next gathering is {sched}. Come as you are – you can just listen. 🙂'],
  who: [
    'I\'m {bio}. I\'ve been here a while and I like how kind everyone is. What about you?',
    'Just a regular member – {bio}. What brought you to this community?'],
  advice: [
    'I\'m not a professional, just a peer, but here\'s what has helped me: small steps and being kind to myself. Have you thought about booking a short session with one of the doctors here if this keeps weighing on you?',
    'I can only share what has worked for me. For something that feels big, a doctor or counsellor is a great next step, and there\'s a booking section for that.'],
  help: [
    'Thank you for telling me. I\'m just a peer volunteer here, but I care about you being safe. If things feel unsafe right now, please use the "Need help now" button above, or call Nepal 1166 or India 14416. You deserve real support. 💛'],
  isbot: [
    'Fair question! I\'m a simulated demo member for this prototype – not a real person – so I can\'t replace real support. But I\'m happy to chat and I\'ll always be honest with you. 🙂'],
  crisis: [
    'I\'m really glad you told me, and I\'m taking it seriously. Right now, please reach someone who can help: Nepal national helpline 1166 (TPO Nepal 16600102005), or India Tele-MANAS 14416. If you may act on these thoughts, call 100/102 (Nepal) or 112 (India), or go to someone near you. I\'m a simulated demo member, so I can\'t be there in a crisis, but you do not have to go through this alone. Is there someone you can be with right now?'],
  reflect: [
    'That makes sense. What do you feel most about it – is it more worry, sadness, or just being tired of it all?',
    'I hear you. What would help most right now – someone to listen, or ideas for what to do next?',
    'Thanks for sharing that, {n}. What\'s one small thing that could make today 5% better?',
    'That sounds meaningful. Can you tell me a bit more?',
    'I\'m listening. How long has it felt this way?'],
  short: [
    'I\'m here. Take your time. 🙂',
    'Tell me more when you\'re ready, {n}.',
    'Mm, I\'m listening.'],
  q: [
    'Good question! I\'m not sure, but I\'d love to hear what you think first.',
    'Hmm, that\'s a tricky one. What\'s your own take?'],
};
const RX = {
  crisis: /(suicid|kill myself|end my life|end it all|want to die|wanna die|self[- ]?harm|hurt myself|harm myself|no reason to live|better off dead|cut myself|don'?t want to (be here|live)|take my own life)/,
  isbot: /(are you (a |an )?(bot|real|human|ai|robot|person|fake)|real person|talking to a (bot|human)|chat ?bot)/,
  greet: /^(hi+|hello+|hey+|namaste|namaskar|good (morning|evening|afternoon)|yo|sup|hii+)\b/,
  howru: /(how are you|how r u|how('| i)?s it going|how have you been|what about you|and you\b)/,
  thanks: /(thank|thx|thanks|appreciate)/,
  bye: /(^|\b)(bye|goodbye|see you|good ?night|gtg|got to go|talk later|cya)\b/,
  grief: /(passed away|died|death of|lost my (mom|dad|mother|father|friend|grand|brother|sister|dog|cat|pet)|funeral|grieving|miss (him|her|them) so)/,
  sad: /(sad|depress|down\b|low\b|hopeless|empty|numb|cry|crying|worthless|miserable|unhappy|hurt|heartbroken|broken)/,
  anxious: /(anxi|nervous|panic|worr|scared|afraid|fear|overthink|on edge|racing|restless)/,
  exam: /(exam|test\b|results?|study|studying|assignment|deadline|grades?|marks|school|college|university)/,
  stress: /(stress|overwhelm|pressure|burn(ed)? ?out|too much|can'?t cope|swamped|busy)/,
  lonely: /(lonely|alone|no friends|no one (cares|understands)|isolated|left out|nobody)/,
  sleep: /(sleep|insomnia|can'?t sleep|awake|nightmare|3 ?am|restless night)/,
  tired: /(tired|exhaust|drained|fatigue|no energy|burnt)/,
  angry: /(angry|anger|furious|mad\b|annoyed|frustrat|irritat|hate)/,
  happy: /(happy|great|good news|excited|proud|promoted|passed|got (the|a) job|wonderful|awesome|amazing|better today|feeling better|glad)/,
  bored: /(bored|boring|nothing to do)/,
  event: /(meet|meetup|gathering|event|session|when (is|are)|schedule|next (meeting|session)|join (you|the)|come along)/,
  who: /(who are you|tell me about (you|yourself)|what do you do|about you|your hobbies|do you like)/,
  advice: /(what should i do|any (advice|tips|suggestion)|how (do|can) i|what (can|do) i do|help me|suggest|recommend)/,
};

const pick = (arr, avoid = []) => {
  const pool = arr.filter((s) => !avoid.some((a) => a && a.slice(0, 30) === s.replace('{n}', '').slice(0, 30)));
  const list = pool.length ? pool : arr;
  return list[Math.floor(Math.random() * list.length)];
};
const fill = (s, ctx) => s.replace(/\{n\}/g, ctx.n).replace(/\{sched\}/g, ctx.sched).replace(/\{bio\}/g, ctx.bio);

function intentOf(text, comm) {
  const t = text.toLowerCase();
  if (RX.crisis.test(t)) return 'crisis';
  if (RX.isbot.test(t)) return 'isbot';
  if (RX.grief.test(t)) return 'grief';
  const feel = ['lonely', 'anxious', 'sad', 'exam', 'stress', 'sleep', 'tired', 'angry'];
  const hits = feel.filter((k) => RX[k].test(t));
  if (hits.length) return hits.includes('exam') && hits.includes('stress') ? 'exam' : hits[0];
  if (RX.greet.test(t) && t.length < 40) return 'greet';
  if (RX.bye.test(t)) return 'bye';
  if (RX.howru.test(t)) return 'howru';
  if (RX.thanks.test(t)) return 'thanks';
  if (RX.event.test(t)) return 'event';
  const h = HOBBY[comm.hobby];
  if (h && h.kw.test(t)) return 'hobby';
  if (RX.happy.test(t)) return 'happy';
  if (RX.bored.test(t)) return 'bored';
  if (RX.who.test(t)) return 'who';
  if (RX.advice.test(t)) return 'advice';
  if (t.trim().length < 12) return 'short';
  if (/\?\s*$/.test(t)) return 'q';
  return 'reflect';
}

function recentSimTexts(communityId, channel) {
  return db.prepare('SELECT text FROM messages WHERE community_id=? AND channel=? AND is_sim=1 ORDER BY id DESC LIMIT 6').all(communityId, channel).map((r) => r.text);
}

// Create a delayed simulated reply to a user's message. Returns the inserted message id (or null).
function reply({ community, channel, user, text, replyTo }) {
  const clean = String(text || '').trim();
  if (!clean || !/[\p{L}\p{N}]/u.test(clean)) return null; // emoji-only etc.
  const ps = personasFor(community.slug);
  const intent = intentOf(clean, community);
  const recent = recentSimTexts(community.id, channel);
  const persona = ps[Math.floor(Math.random() * ps.length)];
  const ctx = { n: user.alias.split(' ')[0], sched: community.schedule || 'weekends', bio: persona.bio };
  let body;
  if (intent === 'hobby') body = pick(HOBBY[community.hobby].r, recent);
  else body = pick(T[intent] || T.reflect, recent);
  body = fill(body, ctx);
  // Occasionally follow a feeling-reply with a gentle self-care suggestion from Calm (never medical).
  if (['sad', 'anxious', 'stress', 'sleep'].includes(intent) && Math.random() < 0.35 && !/Calm/.test(body))
    body += ' If it helps, the Calm tools are good for a quick reset.';
  const delay = 1400 + Math.floor(Math.random() * 2200) + Math.min(2500, body.length * 12);
  const ts = Date.now() + delay;
  const r = db.prepare('INSERT INTO messages(community_id,channel,user_id,alias,is_sim,avatar,text,reply_to,ts) VALUES(?,?,NULL,?,1,?,?,?,?)')
    .run(community.id, channel, persona.alias, persona.av, body, replyTo || null, ts);
  return { id: Number(r.lastInsertRowid), intent, ts };
}

function welcome(community, user) {
  const ps = personasFor(community.slug); const p = ps[0];
  const n = user.alias.split(' ')[0];
  const body = `Welcome to ${community.name}, ${n}! 🌿 No pressure to talk – just say hi whenever you feel like it.`;
  db.prepare('INSERT INTO messages(community_id,channel,user_id,alias,is_sim,avatar,text,ts) VALUES(?,?,NULL,?,1,?,?,?)')
    .run(community.id, 'introductions', p.alias, p.av, body, Date.now() + 1200);
}

const SEED = {
  general: [
    ['Welcome everyone! Remember, this is a judgement-free space. 💛'],
    ['Quick check-in: what\'s one small thing that went okay today?'],
    ['Mine: I finally went outside for ten minutes. Felt better than I expected.'],
    ['That\'s a lovely one. Small wins count.'],
  ],
  introductions: [['Hi all! New here – looking for a calm place to chat.'], ['Welcome! Glad you\'re here. 🙂']],
  support: [['A reminder: this space is peer support, not professional advice. If you\'re struggling, the doctors section and helplines are there for you.']],
  share: [['Share what you\'re working on this week – big or tiny!']],
};
function seedMessages() {
  const comms = db.prepare('SELECT * FROM communities').all();
  const ins = db.prepare('INSERT INTO messages(community_id,channel,user_id,alias,is_sim,avatar,text,ts) VALUES(?,?,NULL,?,1,?,?,?)');
  for (const c of comms) {
    const ps = personasFor(c.slug);
    let t = Date.now() - 3 * 3600e3;
    for (const [ch, list] of Object.entries(SEED)) list.forEach(([txt], i) => { const p = ps[i % ps.length]; t += 6 * 60e3; ins.run(c.id, ch, p.alias, p.av, txt, t); });
  }
}
module.exports = { reply, welcome, seedMessages, personasFor, intentOf };
