'use strict';
// Eight-question self-check. Items are adapted (plain-language, one time frame) from public-domain
// screening instruments: PHQ-2 / PHQ-9 (depression, sleep, energy, safety), GAD-2 (anxiety) and a
// stress/overload item. It is a SCREEN, not a diagnosis.
const OPTIONS = [
  { id: 'always',    label: 'Always',            value: 3 },
  { id: 'sometimes', label: 'Sometimes',         value: 2 },
  { id: 'rarely',    label: 'Rarely',            value: 1 },
  { id: 'never',     label: 'Never',             value: 0 },
  { id: 'maybe',     label: 'Maybe / not sure',  value: 1, uncertain: true },
  { id: 'skip',      label: 'Prefer not to say', value: null },
];
const QUESTIONS = [
  { id: 'q1', domain: 'mood',    ref: 'PHQ-2 item 1', text: 'How often have you had little interest or pleasure in things you normally enjoy?', hint: 'Hobbies, food, friends, music, anything that used to feel good.' },
  { id: 'q2', domain: 'mood',    ref: 'PHQ-2 item 2', text: 'How often have you felt down, empty, hopeless or very low?', hint: 'Think about the last two weeks.' },
  { id: 'q3', domain: 'anxiety', ref: 'GAD-2 item 1', text: 'How often have you felt nervous, anxious or on edge?', hint: 'Restless, jumpy, a tight chest or a knot in the stomach all count.' },
  { id: 'q4', domain: 'anxiety', ref: 'GAD-2 item 2', text: 'How often have you been unable to stop or control worrying?', hint: 'Worries that loop around even when you want to switch them off.' },
  { id: 'q5', domain: 'sleep',   ref: 'PHQ-9 item 3 (adapted)', text: 'How often have you had trouble falling asleep, staying asleep, or sleeping far more than usual?', hint: 'Waking at 3 a.m. and unable to settle counts too.' },
  { id: 'q6', domain: 'energy',  ref: 'PHQ-9 items 4 and 7 (adapted)', text: 'How often have you felt tired, drained, or found it hard to concentrate (reading, studying, working)?', hint: 'Even after resting.' },
  { id: 'q7', domain: 'stress',  ref: 'Stress / overload item', text: 'How often have the pressures in your life (study, work, family, money) felt too much to cope with?', hint: 'Feeling tense, irritable, snappy or constantly "behind".' },
  { id: 'q8', domain: 'safety',  ref: 'PHQ-9 item 9 (adapted)', text: 'How often have you had thoughts that you would be better off dead, or of hurting yourself in some way?', hint: 'This question is asked of everyone. Any answer other than "Never" is taken seriously, and you will see support options right away.' },
];
module.exports = {
  version: '1.0',
  timeframe: 'Think about the last 2 weeks.',
  options: OPTIONS,
  questions: QUESTIONS,
  about: 'Questions are adapted from PHQ-2, PHQ-9 (item 9), GAD-2 and a stress/overload item. Scoring uses the published cut-off of 3 on the 2-item scales. This is a screening tool, not a diagnosis.',
};
