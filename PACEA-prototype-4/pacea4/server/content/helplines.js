'use strict';
// Verify numbers before any production launch; services change. Last checked: Dec 2026.
module.exports = {
  checked: '2026-12',
  regions: [
    { id: 'np', name: 'Nepal', lines: [
      { name: 'National suicide prevention helpline', number: '1166', note: 'Free national helpline for people in distress or thinking of suicide.' },
      { name: 'TPO Nepal counselling line', number: '16600102005', note: 'Toll-free psychosocial counselling.' },
      { name: 'Emergency – police / ambulance', number: '100 / 102', note: 'If someone is in immediate danger.' },
      { name: 'Child helpline (CWIN)', number: '1098', note: 'For children and young people in need of help or protection.' },
    ]},
    { id: 'in', name: 'India', lines: [
      { name: 'Tele-MANAS (Government of India)', number: '14416', note: '24×7 free tele-mental-health service in many languages. Also 1-800-891-4416.' },
      { name: 'KIRAN mental health rehabilitation helpline', number: '1800-599-0019', note: '24×7 toll-free support.' },
      { name: 'Emergency', number: '112', note: 'Single emergency number.' },
    ]},
  ],
  intl: { name: 'Anywhere else', url: 'https://findahelpline.com', note: 'findahelpline.com lists free, confidential helplines by country.' },
};
