'use strict';
const S = require('../content/screening');
const T = require('../content/treatments');
const SRC = require('../content/sources');

const val = (id) => S.options.find((o) => o.id === id);
function level(score, max) {
  const f = score / max;
  if (f < 0.25) return 'low';
  if (f < 0.5) return 'mild';
  if (f < 0.75) return 'moderate';
  return 'high';
}

function score(rawAnswers) {
  const a = {}; let answered = 0, uncertain = 0, skipped = 0;
  for (const q of S.questions) {
    const o = val(rawAnswers && rawAnswers[q.id]);
    if (!o) { const e = new Error(`Please answer every question (missing ${q.id}). Choose "Prefer not to say" if you would rather not answer.`); e.status = 400; throw e; }
    a[q.id] = o;
    if (o.value === null) skipped++; else { answered++; if (o.uncertain) uncertain++; }
  }
  const v = (id) => (a[id].value == null ? null : a[id].value);
  const sum = (ids) => ids.reduce((s, id) => s + (v(id) || 0), 0);
  const have = (ids) => ids.filter((id) => v(id) != null).length;

  // Domain scores (validated 2-item scales use cut-off >= 3).
  const mood = sum(['q1', 'q2']), moodN = have(['q1', 'q2']);
  const anx = sum(['q3', 'q4']), anxN = have(['q3', 'q4']);
  const stressIdx = sum(['q7', 'q6', 'q3']), stressN = have(['q7', 'q6', 'q3']);
  const sleepV = v('q5');

  const pat = {
    mood:    { key: 'mood', label: 'Low mood / depressive symptoms', score: mood, max: 6, scale: 'PHQ-2', flagged: moodN === 2 && mood >= 3 || (moodN === 1 && mood >= 2), basis: 'PHQ-2 (items 1–2), cut-off ≥ 3' },
    anxiety: { key: 'anxiety', label: 'Anxiety & worry', score: anx, max: 6, scale: 'GAD-2', flagged: anxN === 2 && anx >= 3 || (anxN === 1 && anx >= 2), basis: 'GAD-2 (items 3–4), cut-off ≥ 3' },
    stress:  { key: 'stress', label: 'Stress / feeling overloaded', score: stressIdx, max: 9, scale: 'Overload index', flagged: (v('q7') != null && v('q7') >= 2) && stressIdx >= 5, basis: 'Overload item ≥ 2 with a combined index ≥ 5 of 9 (screening heuristic, not a validated cut-off)' },
    sleep:   { key: 'sleep', label: 'Sleep difficulty', score: sleepV == null ? 0 : sleepV, max: 3, scale: 'Sleep item', flagged: sleepV != null && sleepV >= 2, basis: 'Sleep item ≥ 2 (more than half the days)' },
  };
  for (const p of Object.values(pat)) p.level = level(p.score, p.max);

  // Safety
  const s = a.q8;
  let safety = { flag: false, level: 'none' };
  if (s.id === 'always' || s.id === 'sometimes') safety = { flag: true, level: 'urgent' };
  else if (s.id === 'rarely' || s.id === 'maybe') safety = { flag: true, level: 'check-in' };
  else if (s.id === 'skip') safety = { flag: false, level: 'unknown' };

  // Confidence
  const core = S.questions.length;
  let confidence = 'high';
  if (answered < 4) confidence = 'insufficient';
  else if (answered < 6 || uncertain >= 3) confidence = 'low';
  else if (answered < 8 || uncertain >= 1) confidence = 'moderate';

  // Pick primary pattern. Severity = normalised score, ordered by clinical priority on ties.
  const order = ['mood', 'anxiety', 'stress', 'sleep'];
  const flagged = order.filter((k) => pat[k].flagged);
  let primary;
  if (confidence === 'insufficient') primary = { key: 'unclear', title: 'Not enough answers to say', summary: 'You chose not to answer most questions, which is completely okay. Without more answers we cannot describe a pattern. You can retake this any time.' };
  else if (flagged.includes('mood') && flagged.includes('anxiety')) primary = { key: 'mixed', title: 'Mixed low mood and anxiety pattern' };
  else if (flagged.length) {
    const top = flagged.slice().sort((x, y) => (pat[y].score / pat[y].max) - (pat[x].score / pat[x].max) || order.indexOf(x) - order.indexOf(y))[0];
    primary = { key: top, title: { mood: 'Pattern consistent with depression-type symptoms', anxiety: 'Pattern consistent with anxiety-type symptoms', stress: 'Pattern consistent with high stress / burnout', sleep: 'Pattern consistent with sleep difficulty' }[top] };
  } else primary = { key: 'low', title: 'No strong symptom pattern right now' };

  const summaries = {
    mood: 'Your answers on interest and mood reach the published screening threshold (2-item score of 3 or more) that suggests a conversation with a clinician is worthwhile. This is common and treatable, and it does not mean something is "wrong" with you.',
    anxiety: 'Your answers on nervousness and uncontrollable worry reach the published screening threshold (2-item score of 3 or more). Anxiety is the most common mental-health difficulty worldwide and responds well to non-drug approaches.',
    mixed: 'You scored at or above the screening threshold for both low mood and anxiety. These two very often occur together, and several treatments (for example CBT and behavioural activation) help with both.',
    stress: 'Your answers suggest you are carrying more pressure than you can comfortably handle. Stress is not a disorder, but long-running overload can wear down mood, sleep and health, so it is worth acting early.',
    sleep: 'Your answers point to sleep difficulty as the main issue. Poor sleep both affects and is affected by mood and worry, so improving it can help everything else.',
    low: 'Your answers do not reach the screening thresholds for low mood, anxiety, stress overload or sleep difficulty. Keep looking after the basics, and check in again if things change.',
  };
  if (!primary.summary) primary.summary = summaries[primary.key];
  const showPatterns = ['mixed'].includes(primary.key) ? ['mood', 'anxiety'] : [primary.key];
  const extra = flagged.filter((k) => !showPatterns.includes(k));

  // Treatments (non-medicine only) assembled from curated content.
  const keys = primary.key === 'mixed' ? ['mixed'] : [primary.key];
  extra.forEach((k) => keys.push(k));
  const seen = new Set(); const treatments = []; const srcKeys = new Set(['phq2', 'gad2', 'phq9', 'nimh_care']);
  keys.forEach((k, ki) => (T.byPattern[k] || []).slice(0, ki === 0 ? 99 : 2).forEach((id) => {
    if (seen.has(id)) return; seen.add(id);
    const t = T.library[id]; treatments.push(t); t.sources.forEach((s) => srcKeys.add(s));
  }));
  if (!treatments.length) (T.byPattern.low).forEach((id) => { const t = T.library[id]; treatments.push(t); t.sources.forEach((s) => srcKeys.add(s)); });

  const seekHelp = safety.level === 'urgent' ? 'now' : (flagged.length && confidence !== 'low') ? 'soon' : 'optional';
  return {
    version: S.version, answered, skipped, uncertain, total: core, confidence,
    patterns: order.map((k) => pat[k]),
    primary, flagged, extra, safety, seekHelp,
    treatments,
    sources: [...srcKeys].map((k) => ({ key: k, ...SRC[k] })),
    disclaimer: T.disclaimer,
  };
}
module.exports = { score };
