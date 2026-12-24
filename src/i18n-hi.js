// Hindi for the public landing page at /hi/ (English stays the default at /). Keys are the exact English strings of
// the sign-in page in ui.js; a string with no entry here stays English. Product and brand names stay in Latin script.
export const HI = {
  'Sign in · Flisk Analytics': 'साइन इन · Flisk Analytics',
  'Know who comes to your site.': 'जानिए कि आपकी साइट पर कौन आता है।',
  'See where your visitors come from, with no cookies and no consent banner. One GitHub login works across all Flisk sites.': 'देखिए कि आपके विज़िटर कहाँ से आते हैं, बिना कुकी और बिना सहमति बैनर के। एक GitHub लॉगिन सभी Flisk साइटों पर चलता है।',
  'Get a free API key': 'मुफ़्त API कुंजी पाएँ',
  'Sign in with GitHub': 'GitHub से साइन इन करें',
  'Free, with daily limits.': 'मुफ़्त, रोज़ाना की सीमा के साथ।',
  'Not open to new people right now: ask at': 'अभी नए लोगों के लिए खुला नहीं है। यहाँ लिखें:',
  'No card. Sign in with GitHub.': 'कार्ड की ज़रूरत नहीं। GitHub से साइन इन करें।',
  'Open your sites': 'अपनी साइटें खोलें',
  'You are signed in.': 'आप साइन इन हैं।',
  'Cookies set on your visitors': 'आपके विज़िटरों पर सेट की गई कुकी',
  'No cookies, no consent banner': 'न कुकी, न सहमति बैनर',
  'One script tag, 1 KB gzipped to count a visit': 'एक स्क्रिप्ट टैग, विज़िट गिनने के लिए gzip के बाद 1 KB',
  'Same GitHub login as chat, fleet, inference': 'chat, fleet, inference जैसा ही GitHub लॉगिन',
  'Skip to content': 'मुख्य सामग्री पर जाएँ',
  'Cookieless analytics for your websites: a small script counts pageviews without cookies or a consent banner, with private numbers.': 'आपकी वेबसाइटों के लिए कुकी-रहित एनालिटिक्स: एक छोटी स्क्रिप्ट बिना कुकी और बिना सहमति बैनर के पेजव्यू गिनती है, और आँकड़े निजी रहते हैं।',
  'Cookieless web analytics for your websites.': 'आपकी वेबसाइटों के लिए कुकी-रहित वेब एनालिटिक्स।',
  'Privacy-friendly website analytics for your sites.': 'आपकी साइटों के लिए गोपनीयता-अनुकूल वेबसाइट एनालिटिक्स।',
};

export const tr = (lang, s) => (lang === 'hi' ? HI[s] ?? s : s);
