// Light-weight i18n. English is the source; Nepali covers navigation, key actions and safety text.
// Clinical articles stay in English (the source documents are English) – this is noted in the UI.
import { S } from './core.js';
export const NE = {
  'Home': 'गृहपृष्ठ', 'Learn': 'सिक्नुहोस्', 'Calm': 'शान्त', 'Doctors': 'डाक्टर', 'Community': 'समुदाय', 'Help': 'सहयोग',
  'Need help now': 'अहिले मद्दत चाहियो', 'Sign in': 'साइन इन', 'Sign out': 'साइन आउट', 'Create account': 'खाता बनाउनुहोस्',
  'Quick exit': 'छिटो बाहिर निस्कनुहोस्', 'Profile': 'प्रोफाइल', 'My practice': 'मेरो अभ्यास', 'Moderation': 'मोडरेसन',
  'Take the self-check': 'आत्म-जाँच गर्नुहोस्', 'Try a 2-minute calm': '२ मिनेट शान्त हुनुहोस्', 'Talk to a doctor': 'डाक्टरसँग कुरा गर्नुहोस्',
  'A calmer mind starts with one gentle step.': 'शान्त मन एउटा कोमल कदमबाट सुरु हुन्छ।',
  'How are you feeling today?': 'आज तपाईंलाई कस्तो महसुस भइरहेको छ?',
  'Book a session': 'सत्र बुक गर्नुहोस्', 'Book': 'बुक', 'View profile': 'प्रोफाइल हेर्नुहोस्', 'Continue': 'जारी राख्नुहोस्', 'Back': 'पछाडि',
  'Start': 'सुरु गर्नुहोस्', 'Finish': 'सकियो', 'Next': 'अर्को', 'Save': 'सुरक्षित गर्नुहोस्', 'Cancel': 'रद्द गर्नुहोस्', 'Close': 'बन्द गर्नुहोस्',
  'Always': 'सधैं', 'Sometimes': 'कहिलेकाहीं', 'Rarely': 'विरलै', 'Never': 'कहिल्यै होइन', 'Maybe / not sure': 'सायद / पक्का छैन', 'Prefer not to say': 'भन्न चाहन्न',
  'Slow breathing': 'ढिलो श्वास', 'Grounding 5-4-3-2-1': 'ग्राउन्डिङ ५-४-३-२-१', 'Progressive muscle relaxation': 'क्रमिक मांसपेशी विश्राम', 'Body-scan meditation': 'शरीर-स्क्यान ध्यान',
  'Thought reframe (CBT thought record)': 'विचार पुनःरूपण (CBT)', 'Tiny wins (behavioural activation)': 'साना जित (व्यवहार सक्रियता)', 'Self-compassion break': 'आत्म-करुणा विश्राम',
  'Breathe in': 'श्वास भित्र लिनुहोस्', 'Breathe out': 'श्वास बाहिर छोड्नुहोस्', 'Hold': 'रोक्नुहोस्',
  'Mood journal': 'मनोदशा डायरी', 'Self-check': 'आत्म-जाँच', 'Your answers': 'तपाईंका उत्तर',
  'Choose your doctor': 'आफ्नो डाक्टर छान्नुहोस्', 'Intern doctors': 'इन्टर्न डाक्टर', '2 years\' experience': '२ वर्षको अनुभव',
  'Pay with UPI QR (demo)': 'UPI QR बाट भुक्तानी (डेमो)', 'I have paid (demo)': 'मैले भुक्तानी गरें (डेमो)',
  'Join': 'सामेल हुनुहोस्', 'Joined': 'सामेल भइसक्नुभयो', 'Send': 'पठाउनुहोस्', 'Type a message': 'सन्देश लेख्नुहोस्',
  'Helplines': 'हेल्पलाइन', 'If you are in immediate danger, call your local emergency number.': 'तत्काल खतरामा हुनुहुन्छ भने आफ्नो स्थानीय आपतकालीन नम्बरमा फोन गर्नुहोस्।',
  'Evidence-based, no medicines': 'प्रमाणमा आधारित, औषधि बिना', 'Where this information comes from': 'यो जानकारी कहाँबाट आएको हो',
  'Detailed clinical articles are currently in English.': 'विस्तृत क्लिनिकल लेखहरू हाल अंग्रेजीमा छन्।',
  'Free & private': 'निःशुल्क र गोप्य', 'Dark mode': 'डार्क मोड',
};
export function t(s) { return S.lang === 'ne' && NE[s] ? NE[s] : s; }
export function setLang(l) { S.lang = l; try { localStorage.setItem('pacea.lang', l); } catch {} document.documentElement.lang = l === 'ne' ? 'ne' : 'en'; }
export function initLang() { try { S.lang = localStorage.getItem('pacea.lang') || 'en'; } catch { S.lang = 'en'; } document.documentElement.lang = S.lang === 'ne' ? 'ne' : 'en'; }
