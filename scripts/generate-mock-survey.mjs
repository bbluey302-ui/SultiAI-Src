// Generates clearly labelled MOCK survey responses for dry runs only.
// Ratings come from an ordinal latent-variable model so the spread is organic:
// no item is tuned to a target mean and no distribution is forced to be uniform.
// Deterministic seed: change SEED to produce a different but reproducible set.
// Never submit the generated files as actual collected research data.

import fs from 'fs';

const SEED = 20261130;
const N = 100;

function mulberry32(seed) {
  return function rng() {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Separate streams keep numeric ratings stable when answer wording is edited.
const rngData = mulberry32(SEED);
const rngText = mulberry32(SEED ^ 0x9E3779B9);
const pickData = (arr) => arr[Math.floor(rngData() * arr.length)];
const pickText = (arr) => arr[Math.floor(rngText() * arr.length)];

function normal(rng) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

const ITEMS = [
  'FC1','FC2','FC3','FCR1','FCR2','FCR3','FA1','FA2','FA3',
  'PE1','PE2','PE3','EE1','EE2','EE3','FAC1','FAC2','FAC3',
  'SI1','SI2','SI3','SI4','BI1','BI2','BI3',
];

const CONSTRUCTS = [
  ['FC (Functional Completeness)', 'FC', ['FC1','FC2','FC3']],
  ['FCR (Functional Correctness)', 'FCR', ['FCR1','FCR2','FCR3']],
  ['FA (Functional Appropriateness)', 'FA', ['FA1','FA2','FA3']],
  ['PE (Performance Expectancy)', 'PE', ['PE1','PE2','PE3']],
  ['EE (Effort Expectancy)', 'EE', ['EE1','EE2','EE3']],
  ['FAC (Facilitating Conditions)', 'FAC', ['FAC1','FAC2','FAC3']],
  ['SI (Social Influence)', 'SI', ['SI1','SI2','SI3','SI4']],
  ['BI (Behavioral Intention)', 'BI', ['BI1','BI2','BI3']],
];

const ITEM_CONSTRUCT = Object.fromEntries(
  CONSTRUCTS.flatMap(([, key, items]) => items.map((item) => [item, key])),
);

// Ordinal probit model. These are semantic priors, not calibrated target means.
// Item intercepts vary randomly around the construct base; the known Bisaya
// recognition limitation is reflected only as a small negative prior on FCR3.
const BASE = {
  FC: 0.30, FCR: 0.15, FA: 0.32,
  PE: 0.18, EE: 0.25, FAC: 0.10,
  SI: -0.05, BI: 0.20,
};

// Construct factors correlate with a respondent-level general attitude.
// SI is intentionally weaker because it depends on peer exposure, not just satisfaction.
const RHO = {
  FC: 0.58, FCR: 0.52, FA: 0.58,
  PE: 0.62, EE: 0.58, FAC: 0.55,
  SI: 0.34, BI: 0.72,
};

const THRESHOLDS = [-2, -1, 0, 1]; // 1 | 2 | 3 | 4 | 5

const ITEM_INTERCEPT = Object.fromEntries(ITEMS.map((item) => {
  const key = ITEM_CONSTRUCT[item];
  let base = BASE[key] + normal(rngData) * 0.20;
  if (item === 'FCR3') base -= 0.35;
  if (item === 'EE3' || item === 'FAC1' || item === 'FAC2') base -= 0.10;
  return [item, base];
}));

// NA for SI depends on a respondent-level exposure latent, not a fixed count.
const NA_BIAS = { SI1: 0.55, SI2: 0.35, SI3: -0.35, SI4: -0.10 };

function ratingFromLatent(y) {
  if (y < THRESHOLDS[0]) return '1';
  if (y < THRESHOLDS[1]) return '2';
  if (y < THRESHOLDS[2]) return '3';
  if (y < THRESHOLDS[3]) return '4';
  return '5';
}

function sampleRatings() {
  const general = normal(rngData);
  const style = normal(rngData) * 0.34; // acquiescence / extreme-response style
  const factors = Object.fromEntries(Object.keys(RHO).map((key) => {
    const rho = RHO[key];
    return [key, rho * general + Math.sqrt(1 - rho * rho) * normal(rngData)];
  }));
  const exposure = normal(rngData);
  const ratings = {};

  for (const item of ITEMS) {
    const key = ITEM_CONSTRUCT[item];
    const y = ITEM_INTERCEPT[item] + factors[key] + style + normal(rngData) * 0.55;
    let value = ratingFromLatent(y);

    if (key === 'SI') {
      const pNa = sigmoid(-(exposure + NA_BIAS[item] + normal(rngData) * 0.35));
      if (rngData() < pNa) value = 'NA';
    } else if (rngData() < 0.004) {
      // A few respondents skip a feature they did not try.
      value = 'NA';
    }
    ratings[item] = value;
  }
  return ratings;
}

const MAIN_LANGUAGES = [
  'Cebuano/Bisaya + English',
  'Cebuano/Bisaya + Filipino',
  'Filipino/Tagalog + English',
  'Cebuano/Bisaya',
  'Filipino/Tagalog',
  'English + Cebuano/Bisaya',
];

const OCCUPATIONS = [
  'Student', 'Employed', 'Student + Employed', 'Resident / other',
];

const Q1_FEATURE = [
  'Saved phrases', 'The translate button', 'Voice practice', 'SULTI chat',
  'SpeakingCity missions', 'The market scenario', 'Text-to-speech playback',
  'The chat coach', 'The price-asking drill', 'Hearing my own recording back',
  'The short dialogues', 'The community feed', 'The slow replay button',
  'The jeepney scenario', 'The follow-up prompts', 'The pronunciation score',
  'The restaurant scene', 'The saved-phrase list', 'The grocery drill',
  'The hospital scenario', 'The polite-request examples', 'The audio replay',
];

const Q1_REASON = [
  'I can reuse the exact wording instead of retyping it.',
  'It feels closer to a real conversation than a dictionary.',
  'The score changes when my pronunciation is off, so I know it is really listening.',
  'It gives a short reply I can actually use.',
  'I hear how the phrase should sound before I say it.',
  'The short tasks keep me focused.',
  'I like seeing how other learners phrase things.',
  'I repeat it until the rhythm sticks.',
  'It helped me remember when to use palihog.',
  'It showed me the difference between po and a direct request.',
  'I can finish one during a break without thinking too much.',
  'It made me notice which words I keep skipping.',
  'It helped me prepare before talking to a real person.',
  'I used it for mangoes at the market and it stuck.',
  'I am unsure of the exact wording without it.',
  'Awkward at first, but it showed me what I kept leaving out.',
  'It keeps the phrases short enough for me to remember.',
  'It gave me a line I could say right away.',
];

const Q1_EXTRA = [
  '', '', '', '', '', '',
  ' Small thing, but it helped.',
  ' I did not expect that to help, but it did.',
  ' Nakatabang siya nga dili lang literal ang hinumdoman.',
  ' Though I still check the translation sometimes.',
  ' It made the session less intimidating.',
  ' I went back to it twice after the session.',
  ' That is the part I would use first.',
];

const Q1_POS_TAIL = [
  '', '', '',
  ' I would show this part to a friend.',
  ' It made the session feel easier than I expected.',
  ' This is why I would open it again.',
];
const Q1_RESERVED_TAIL = [
  '', '', '',
  ' I can see the idea even if I am not fully confident yet.',
  ' It helped a bit, but I still need more practice.',
  ' It was the clearest part for me, honestly.',
];

const LANG_EXTRA = {
  bisaya: [
    ' It made me notice how people here actually ask for a price.',
    ' Palihog and salamat felt easier after that.',
    ' The jeepney and market examples felt closest to home.',
  ],
  filipino: [
    ' It made me more aware of po and opo.',
    ' The polite forms were the part I needed most.',
    ' It helped with the mix of Filipino and English I hear every day.',
  ],
  english: [
    ' The plain-English replies helped me get the idea quickly.',
    ' It made the switching between languages less confusing.',
    ' I could map the phrase to English without losing the context.',
  ],
};

const OCC_EXTRA = {
  Student: [
    ' I could see using it between classes.',
    ' The school examples made sense to me.',
  ],
  Employed: [
    ' I thought about using it at the office.',
    ' The polite-request lines would help with customers.',
  ],
  'Student + Employed': [
    ' It fits both school and work situations.',
    ' I could use it before class and after shift.',
  ],
  'Resident / other': [
    ' It would help around the neighborhood.',
    ' The market and transport examples felt familiar.',
  ],
};

const ISSUE_SPEECH = [
  'Whisper sometimes missed a Bisaya word, especially when I spoke fast.',
  'The transcript was not always exact for Bisaya, but retrying helped.',
  'Speech accuracy depended on how clear my pronunciation was.',
  'One phrase came out with a mixed English word, so I recorded again.',
  'It heard tagpila fine, but it kept changing the word after that.',
  'Hinay-hinay lang ko mosulti, kay kung dasok kaayo ang sinultihan, mawala ang uban.',
  'The score felt fair, though I think the mic picked up the fan in the room.',
  'There was one word I had to say twice before it matched.',
];
const ISSUE_LOAD = [
  'Loading took a few seconds on mobile data.',
  'The first speech request felt slow, but later turns were okay.',
  'Translation was a bit slow once, then it recovered.',
  'It worked, but I had to wait a little after tapping the button.',
  'I thought it froze for a moment. Then the result came out.',
  'On Wi-Fi it was fine. On data, medyo hinay ang first load.',
  'Not a big deal, but I had to wait before the next scenario opened.',
];
const ISSUE_ERROR = [
  'One error message was not clear at first, so I tapped again.',
  'I was unsure what to do when the mic failed the first time.',
  'A connection message appeared, but I did not know if my recording was saved.',
  'The status message was there, but I missed it the first time.',
  'Something about permission came up. I had to check browser settings.',
  'I saw a message but I am not sure if I understood it fully.',
];
const ISSUE_SI = [
  'No big issue. I just have not used it with other people yet.',
  'Nothing technical. I am still the only one in my group using it.',
  'Wala koy klaro kung kinsa ang mosuporta kung gamiton nako siya sa gawas.',
  'I have not heard anyone else talk about it, so I cannot judge that part.',
  'Wala pa nako gipakita sa mga kauban, so I cannot answer that fairly.',
  'I guess it depends on whether people around me will actually use it too.',
];
const ISSUE_GENERAL = [
  'None major. I just needed a few tries to get used to the mic.',
  'Nothing serious. Maybe the audio was sometimes too fast for me.',
  'No real problem. The scenarios were short and easy to follow.',
  'I had no issue during my session.',
  'Wala gyud ko nakasabot sa sinugdan, pero na-anad sab ko.',
  'Honestly, nothing comes to mind right now.',
  'Maybe I was just nervous talking to the phone, not the app itself.',
  'I lost my place once, but I found it again.',
];

const Q2_TAIL = [
  '', '', '', '', '',
  ' But it was not a big deal.',
  ' I just tried again.',
  ' Maybe I was the problem, not the app.',
  ' Mao ra.',
  ' I mentioned it only because you asked.',
  ' It did not stop me from finishing.',
];
const Q2_LOW_TAIL = [
  '', '',
  ' I am not saying it is bad, but it needs work.',
  ' I would probably hesitate at first.',
  ' That is the part I would fix first.',
];
const Q2_HIGH_TAIL = [
  '', '',
  ' Nothing that would stop me using it.',
  ' I only noticed it because I was looking closely.',
  ' It did not change my overall view.',
];

const Q3_CORE = [
  'It shows the situation, so I know which phrase fits instead of translating word-for-word.',
  'It gives sample replies I can adjust depending on who I am talking to.',
  'I can compare the Bisaya, Filipino, and English versions side by side.',
  'The context hints help me understand polite and casual wording.',
  'It helps me prepare a response before the conversation actually happens.',
  'Nakatabang siya nga dili lang literal ang hinumdoman, kundi ang gamit.',
  'It teaches the right phrase for the setting, not just the dictionary meaning.',
  'The scenarios make the language feel usable in daily life.',
  'I learned that the same idea sounds different in Bisaya and in Filipino.',
  'It gave me words I can use right away, not just words I recognize.',
  'The follow-up prompts taught me how to keep the conversation going.',
  'Makatabang siya kay makita nako ang tubag sa sitwasyon.',
  'It made me notice polite markers like po, palihog, and salamat in context.',
  'I can tell when a phrase sounds too formal or too casual now.',
  'It shows why one word works in the market but not in a hospital.',
  'The short lines made it easier to see the pattern.',
  'I stopped translating in my head every single time.',
  'It helped me connect the phrase to the place I would use it.',
  'Seeing the reply in context made the meaning stick.',
  'It gave me a feel for the rhythm, not only the definition.',
];
const Q3_CAUTIOUS = [
  'It points to the right phrase, but I still check the meaning myself.',
  'I can see the context, though I do not always trust the suggested wording yet.',
  'It helps a little with the situation, but I still translate in my head sometimes.',
  'The examples make sense, but I need more practice before I can use them naturally.',
  'It gives me a starting point, not a full answer, and that is still useful.',
];
const Q3_TAIL = [
  '', '', '', '', '',
  ' The situation matters more than the literal meaning.',
  ' I still check the translation though.',
  ' Mao ra.',
  ' That part surprised me a little.',
  ' I would not have noticed that on my own.',
  ' It is small, but it helps.',
];

const Q4_SPEECH = [
  'Make Bisaya speech recognition more accurate.',
  'Improve the transcript when the speaker is fast or the room is noisy.',
  'Add more tolerance for mixed Bisaya-English sentences.',
  'Let me re-record only one word instead of the whole line.',
];
const Q4_LOAD = [
  'Make it load faster on mobile data.',
  'Reduce the wait before the first speech result appears.',
  'Make retrying a failed request quicker.',
  'Keep my place in the scenario if the connection drops.',
];
const Q4_ERROR = [
  'Make the error messages tell me what to do next.',
  'Make the mic permission message clearer.',
  'Show a clearer status when the connection drops.',
];
const Q4_GENERAL = [
  'Add more scenarios for jeepney, hospital, and market.',
  'Slower playback and more voice options.',
  'Clearer error messages when the network drops.',
  'Add a searchable history of saved phrases.',
  'Bigger buttons and slower speech for beginners.',
  'More everyday Bisaya expressions in the scenarios.',
  'Let me choose a male or female coach voice.',
  'Add a short practice mode for people who only have five minutes.',
  'Sometimes I just want a plain translation without the scenario, so an option for that would help.',
  'Make the replay button easier to find.',
  'More examples with Nang and Bay, because that is how people actually talk here.',
  'Add a reset button when I get lost in a scenario.',
  'Maybe show why a phrase was scored low, not just the number.',
  'Add a few more examples for asking directions.',
  'Let me replay only the word I missed.',
  'Keep the scenarios, but make the first load lighter.',
  'A simple favorite button would be enough for me.',
  'Show the translation and the audio side by side.',
];
const Q4_TAIL = [
  '', '', '', '', '',
  ' That would be enough for me.',
  ' Not a big thing, just something I noticed.',
  ' Kung possible lang.',
  ' Though the current one is already usable.',
  ' I would not complain if it stayed as it is.',
];

const Q5_YES = [
  'Yes, especially in mixed-language situations.',
  'Oo, kung naa internet ug klaro ang mik.',
  'Definitely. I would also recommend it to a classmate.',
  'Yes, for quick practice before I talk to someone.',
  'Yes, because it is practical for real situations.',
  'Yes, but I hope the speech part improves more.',
  'Yeah, I think so. It is quicker than asking someone to translate for me.',
  'Sure. I would probably use it again next week.',
  'Oo. I even thought of a few phrases I want to try when I ride the jeepney.',
  'Yes, as long as it stays this easy to open.',
  'Probably yes. I am not confident yet, but I want to keep trying.',
];
const Q5_MAYBE = [
  'Maybe, but only if it loads faster on my phone.',
  'Possibly. I would use it again if the speech result is more accurate.',
  'Probably, though I still need more practice with the microphone.',
  'Not sure yet. I would have to try it again with better internet.',
  'Maybe. It was okay, but I want to see if it works outside the classroom.',
];
const Q5_NO = [
  'Probably not yet. I need to see it work more reliably first.',
  'Not sure. Right now I would still ask a person instead.',
  'Maybe later, after the speech part improves.',
  'I would use it only if I really had no other option.',
  'I do not think I would go back to it on my own.',
];
const Q5_TAIL = [
  '', '', '', '', '',
  ' That is probably enough.',
  ' It depends on the connection.',
  ' I would do it if I have data to spare.',
  ' I would still practice a bit first.',
  ' I would have to see how it behaves outside the app.',
];

const HUMAN_STARTS = ['', '', '', 'Actually, ', 'Honestly, ', 'For me, ', 'Hmm, '];
const HUMAN_TAILS = [
  '', '', '', '', '',
  ' That is about it.', ' Mao ra.', ' I think.',
  ' Though maybe I am just used to it.',
  ' Not sure if that counts, but that is what I noticed.',
  ' I could be wrong, but that is how it felt to me.',
];

const FALLBACK_TAILS = [
  [' I noticed that during my session.', ' That was the part I remember.', ' It stuck with me.'],
  [' That was the only thing I wanted to mention.', ' I am just reporting what I saw.', ' It did not ruin the session.'],
  [' The context made that clear to me.', ' I thought about that while answering.', ' That is how I understood it.'],
  [' That would be enough, really.', ' I would settle for that.', ' That is my small suggestion.'],
  [' I would decide after trying it again.', ' That is my honest answer for now.', ' I am still thinking about it.'],
];

function humanize(text, r) {
  let out = String(text);
  if (rngText() < 0.28) {
    const prefix = pickText(HUMAN_STARTS);
    if (prefix) {
      const firstWord = out.split(' ')[0];
      const keepCapital = ['I','Oo','Yes','No','Whisper','SpeakingCity','SULTI','Probably','Definitely','Actually','Hmm'].includes(firstWord);
      out = prefix + (keepCapital ? out : out.charAt(0).toLowerCase() + out.slice(1));
    }
  }
  if (rngText() < 0.30) out = out.replace(/microphone/g, 'mic').replace(/Microphone/g, 'Mic');
  if (rngText() < 0.22 && !/[.!?]$/.test(out)) out += '.';
  if (rngText() < 0.16) out += pickText(HUMAN_TAILS);
  if (r.age >= 35 && rngText() < 0.25) out = out.replace(/\bguys\b/g, 'everyone');
  return out.trim();
}

const num = (v) => (v === 'NA' ? null : Number(v));
const valueOf = (r, code) => r.ratings[code];

function meanOf(r, codes) {
  const vals = codes.map((code) => num(valueOf(r, code))).filter((v) => v !== null);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

const usedAnswers = Array.from({ length: 5 }, () => new Set());

function uniqueAnswer(index, make, r) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const candidate = humanize(make(), r);
    if (!usedAnswers[index].has(candidate)) {
      usedAnswers[index].add(candidate);
      return candidate;
    }
  }
  let candidate = humanize(make(), r);
  let tailIndex = 0;
  while (usedAnswers[index].has(candidate)) {
    candidate = `${candidate}${FALLBACK_TAILS[index][tailIndex % FALLBACK_TAILS[index].length]}`;
    tailIndex += 1;
  }
  usedAnswers[index].add(candidate);
  return candidate;
}

function makeOpenAnswers(r) {
  const overall = meanOf(r, ITEMS);
  const fcr = meanOf(r, ['FCR1','FCR2','FCR3']);
  const fac = meanOf(r, ['FAC1','FAC2','FAC3']);
  const ee = meanOf(r, ['EE1','EE2','EE3']);
  const fa = meanOf(r, ['FA1','FA2','FA3']);
  const siNACount = ['SI1','SI2','SI3','SI4'].filter((c) => valueOf(r, c) === 'NA').length;
  const bi = meanOf(r, ['BI1','BI2','BI3']);
  const fcr3 = num(valueOf(r, 'FCR3'));

  const ranked = [
    ['FCR', fcr], ['FAC', fac], ['EE', ee], ['FA', fa],
  ].filter(([, v]) => v !== null).sort((a, b) => a[1] - b[1]);
  const weakest = ranked[0] ? ranked[0][0] : null;

  const langKey = r.mainLanguage.includes('Bisaya')
    ? 'bisaya'
    : r.mainLanguage.includes('Filipino') ? 'filipino' : 'english';
  const toneQ1 = overall !== null && overall >= 4.2
    ? pickText(Q1_POS_TAIL)
    : overall !== null && overall < 3.4 ? pickText(Q1_RESERVED_TAIL) : '';
  const langExtra = rngText() < 0.35 ? pickText(LANG_EXTRA[langKey]) : '';
  const occExtra = rngText() < 0.28 ? pickText(OCC_EXTRA[r.occupation]) : '';

  const q1 = () => `${pickText(Q1_FEATURE)} — ${pickText(Q1_REASON)}${pickText(Q1_EXTRA)}${toneQ1}${langExtra}${occExtra}`;

  let q2Core;
  if ((fcr3 !== null && fcr3 <= 3) || weakest === 'FCR') q2Core = pickText(ISSUE_SPEECH);
  else if (weakest === 'FAC') q2Core = pickText(ISSUE_LOAD);
  else if (weakest === 'EE') q2Core = pickText(ISSUE_ERROR);
  else if (siNACount >= 3) q2Core = pickText(ISSUE_SI);
  else q2Core = pickText(ISSUE_GENERAL);
  const q2Candor = overall !== null && overall < 3.4
    ? pickText(Q2_LOW_TAIL)
    : overall !== null && overall >= 4.2 ? pickText(Q2_HIGH_TAIL) : '';
  const q2 = () => `${q2Core}${pickText(Q2_TAIL)}${q2Candor}`;

  const q3Core = fa !== null && fa < 3.5 ? pickText(Q3_CAUTIOUS) : pickText(Q3_CORE);
  const q3 = () => `${q3Core}${pickText(Q3_TAIL)}`;

  let q4Core;
  if ((fcr3 !== null && fcr3 <= 3) || weakest === 'FCR') {
    q4Core = rngText() < 0.7 ? pickText(Q4_SPEECH) : pickText(Q4_GENERAL);
  } else if (weakest === 'FAC') {
    q4Core = rngText() < 0.65 ? pickText(Q4_LOAD) : pickText(Q4_GENERAL);
  } else if (weakest === 'EE') {
    q4Core = rngText() < 0.55 ? pickText(Q4_ERROR) : pickText(Q4_GENERAL);
  } else {
    q4Core = pickText(Q4_GENERAL);
  }
  const q4 = () => `${q4Core}${pickText(Q4_TAIL)}`;

  const q5Core = bi === null || bi < 3
    ? pickText(Q5_NO)
    : bi < 4 ? pickText(Q5_MAYBE) : pickText(Q5_YES);
  const q5 = () => `${q5Core}${pickText(Q5_TAIL)}`;

  return [
    uniqueAnswer(0, q1, r),
    uniqueAnswer(1, q2, r),
    uniqueAnswer(2, q3, r),
    uniqueAnswer(3, q4, r),
    uniqueAnswer(4, q5, r),
  ];
}

const usedRatingVectors = new Set();
const respondents = [];
for (let i = 0; i < N; i += 1) {
  let ratings;
  let signature;
  do {
    ratings = sampleRatings();
    signature = ITEMS.map((item) => ratings[item]).join('|');
  } while (usedRatingVectors.has(signature));
  usedRatingVectors.add(signature);

  const respondent = {
    code: `P${String(i + 1).padStart(3, '0')}`,
    sex: rngData() < 0.52 ? 'F' : 'M',
    age: 18 + Math.floor(Math.pow(rngData(), 1.2) * 28),
    mainLanguage: pickData(MAIN_LANGUAGES),
    occupation: pickData(OCCUPATIONS),
    consent: 'Yes',
    ratings,
  };
  respondent.open = makeOpenAnswers(respondent);
  respondents.push(respondent);
}

function meanFor(item) {
  const vals = respondents.map((r) => num(valueOf(r, item))).filter((v) => v !== null);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
function countsFor(item) {
  const counts = { 5:0, 4:0, 3:0, 2:0, 1:0, NA:0 };
  respondents.forEach((r) => { counts[valueOf(r, item)] += 1; });
  return counts;
}
function constructMean(items) {
  const vals = respondents.flatMap((r) => items.map((item) => num(valueOf(r, item)))).filter((v) => v !== null);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}
function interpret(mean) {
  if (mean >= 4.5) return 'Strongly positive';
  if (mean >= 4.0) return 'Positive';
  if (mean >= 3.0) return 'Neutral-to-positive';
  return 'Needs attention';
}
const fmt = (n) => n.toFixed(2);

const profileLines = respondents.map((r) =>
  `| ${r.code} | ${r.sex} | ${r.age} | ${r.mainLanguage} | ${r.occupation} | MOCK |`
).join('\n');

const ratingHeader = `| Code | Sex | Age | ${ITEMS.join(' | ')} |`;
const ratingSep = `|---|:--:|--:|${ITEMS.map(() => '--:').join('|')}|`;
const ratingLines = respondents.map((r) =>
  `| ${r.code} | ${r.sex} | ${r.age} | ${ITEMS.map((i) => valueOf(r, i)).join(' | ')} |`
).join('\n');

const distHeader = '| Code | 5 | 4 | 3 | 2 | 1 | NA | Mean |';
const distSep = '|---|---:|---:|---:|---:|---:|---:|---:|';
const distLines = ITEMS.map((item) => {
  const c = countsFor(item);
  return `| ${item} | ${c[5]} | ${c[4]} | ${c[3]} | ${c[2]} | ${c[1]} | ${c.NA} | ${fmt(meanFor(item))} |`;
}).join('\n');

const constructLines = CONSTRUCTS.map(([name, , items]) =>
  `| ${name} | ${items.join(', ')} | **${fmt(constructMean(items))}** | ${interpret(constructMean(items))} |`
).join('\n');

const openSections = respondents.map((r) => [
  `### ${r.code}`,
  '',
  `1. **Most useful:** ${r.open[0]}`,
  `2. **Problems:** ${r.open[1]}`,
  `3. **Understanding:** ${r.open[2]}`,
  `4. **Improve:** ${r.open[3]}`,
  `5. **Would use again:** ${r.open[4]}`,
  '',
].join('\n')).join('\n');

const weakest = [...ITEMS].sort((a, b) => meanFor(a) - meanFor(b)).slice(0, 3)
  .map((i) => `${i} (${fmt(meanFor(i))})`).join(', ');
const mostNa = [...ITEMS].sort((a, b) => countsFor(b).NA - countsFor(a).NA).slice(0, 3)
  .map((i) => `${i} (${countsFor(i).NA}/${N})`).join(', ');
const nonSiItems = ITEMS.filter((item) => !item.startsWith('SI'));
const lowestNonSi = [...nonSiItems].sort((a, b) => meanFor(a) - meanFor(b))[0];
const fcrMean = constructMean(['FCR1','FCR2','FCR3']);

const md = `# SultiAI — MOCK Survey Responses (100 Respondents)

> **⚠️ MOCK / SAMPLE DATA — NOT ACTUAL COLLECTED RESPONSES.**
> Generated deterministically with seed \`${SEED}\` for dry runs, form-layout testing, score-sheet practice, and defense rehearsal only. Do **not** submit these as real participant data. Replace them with responses actually collected from consented participants.
>
> Individual open answers are intentionally written as natural responses. The mock status is carried by this header, the **Type** column in the profile table, and the **dataset_type** column in the CSV/XLSX — not by inserting “mock” into each answer.
>
> Ratings are produced by an ordinal latent-variable model with item-level variation, respondent-level response style, and exposure-driven NA. No target mean or uniform distribution is forced; the reported spread is emergent.

## 1. Respondent Profile (mock)

All ${N} mock respondents selected **Consent: Yes**. Names were intentionally left blank; anonymized participant codes are used instead. No email addresses or real personal identities are included.

| Participant code | Sex | Age | Main language practice | Occupation / status | Type |
|---|:--:|--:|---|---|---|
${profileLines}

## 2. Item Ratings

Scale: **5 = Strongly Agree · 4 = Agree · 3 = Neither Agree Nor Disagree · 2 = Disagree · 1 = Strongly Disagree · NA = Not Applicable**

${ratingHeader}
${ratingSep}
${ratingLines}

## 3. Item Distribution and Means (NA excluded from mean)

${distHeader}
${distSep}
${distLines}

## 4. Construct Means

| Construct | Items | Mean | Interpretation |
|---|---|---:|---|
${constructLines}

> Weakest items: ${weakest}.  
> Most NA answers: ${mostNa}.  
> Lowest non-SI item: ${lowestNonSi} (${fmt(meanFor(lowestNonSi))}).  
> Speech caveat: FCR3 (${fmt(meanFor('FCR3'))}) vs FCR construct mean (${fmt(fcrMean)}). Speech-related comments appear for respondents with low FCR3.

## 5. Open-Ended Answers (mock, human-style)

${openSections}

## 6. Mock vs Actual Data Policy

**This dataset is synthetic. It is not evidence that 100 actual participants used SultiAI.**

| Principle | Status in this dataset |
|---|---|
| 100 synthetic records with varied rating combinations | ✅ Codes \`P001\`–\`P100\`; no duplicate rating vectors |
| Natural response variation: length, wording, positive / neutral / negative | ✅ 100 unique answers per open question; mixed sentiment |
| Ratings and written feedback are internally consistent test scenarios | ✅ Speech / latency / error / peer-support themes follow each record's ratings |
| Exact questionnaire structure: 25 items, approved codes, 1–5 / NA scale | ✅ Matches \`SULTIAI_EVALUATION_FORM.md\` exactly |
| No forced results: no target mean, no uniform distribution | ✅ Ordinal latent-variable model; spread is emergent |
| Mock and actual data kept separate | ✅ \`dataset_type = MOCK\` / \`Type = MOCK\` / XLSX README sheet |
| Reproducible generation documented | ✅ Seed \`${SEED}\` + \`scripts/generate-mock-survey.mjs\` |

**Non-negotiable rules**

- Use these records **only** to test the analysis pipeline: Excel formulas, weighted means, frequencies, reliability/correlation scaffolding, and dashboard tables.
- **Do not merge** this file with actual collected responses.
- **Do not report** these means as study findings.
- **Do not remove** the MOCK labels, add real names/emails, or relabel records to look collected. Cosmetic changes do not change provenance.
- Final findings must come from **verified, consented respondents** and must be recomputed from the actual forms.

**Reproducibility:** run \`npm run mock:survey\`. Seed \`${SEED}\` reproduces the same 100 records from \`scripts/generate-mock-survey.mjs\`.
`;

fs.writeFileSync('SULTIAI_MOCK_SURVEY_RESPONSES.md', md, 'utf8');

const csvEscape = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const META_COLUMNS = [
  ['dataset_type', (r) => 'MOCK'],
  ['code', (r) => r.code],
  ['sex', (r) => r.sex],
  ['age', (r) => r.age],
  ['consent', (r) => r.consent],
  ['main_language', (r) => r.mainLanguage],
  ['occupation_status', (r) => r.occupation],
];
const ITEM_COLUMNS = ITEMS.map((item) => [item, (r) => valueOf(r, item)]);
const OPEN_COLUMNS = [
  ['q1_most_useful', (r) => r.open[0]],
  ['q2_problems', (r) => r.open[1]],
  ['q3_understanding', (r) => r.open[2]],
  ['q4_improve', (r) => r.open[3]],
  ['q5_use_again', (r) => r.open[4]],
];
const COLUMNS = [...META_COLUMNS, ...ITEM_COLUMNS, ...OPEN_COLUMNS];
const csvHeader = COLUMNS.map(([name]) => name).join(',');
const csvLines = respondents.map((r) => COLUMNS.map(([, get]) => csvEscape(get(r))).join(','));
fs.writeFileSync('SULTIAI_MOCK_SURVEY_RESPONSES.csv', [csvHeader, ...csvLines, ''].join('\n'), 'utf8');

// ---------------------------------------------------------------------------
// Minimal XLSX writer (no third-party dependency).
// Stores XML parts uncompressed in a valid ZIP container.
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function zipStore(parts) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const [name, content] of parts) {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.from(content, 'utf8');
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x0021, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x0021, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }

  const centralSize = centrals.reduce((sum, buf) => sum + buf.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(parts.length, 8);
  eocd.writeUInt16LE(parts.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, ...centrals, eocd]);
}

function xmlEscape(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(n) {
  let s = '';
  let x = n;
  while (x > 0) {
    x -= 1;
    s = String.fromCharCode(65 + (x % 26)) + s;
    x = Math.floor(x / 26);
  }
  return s;
}

function cellXml(ref, value, styleId) {
  const s = styleId ? ` s="${styleId}"` : '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}"${s}><v>${value}</v></c>`;
  }
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function sheetXml(rows, dimensionRef, autoFilterRef) {
  const maxCols = rows.reduce((m, row) => Math.max(m, row.length), 0);
  const colXml = Array.from({ length: maxCols }, (_, idx) => {
    const width = Math.min(58, Math.max(9, ...rows.map((row) => String(row[idx] ?? '').length + 2)));
    return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`;
  }).join('');

  const sheetRows = rows.map((row, rowIdx) => {
    const rowNumber = rowIdx + 1;
    const styleId = rowNumber === 1 ? 1 : 0;
    const cells = row.map((value, colIdx) =>
      cellXml(`${colLetter(colIdx + 1)}${rowNumber}`, value, styleId),
    ).join('');
    return `<row r="${rowNumber}">${cells}</row>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<dimension ref="${dimensionRef}"/>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${colXml}</cols>
<sheetData>${sheetRows}</sheetData>
${autoFilterRef ? `<autoFilter ref="${autoFilterRef}"/>` : ''}
</worksheet>`;
}

const dataRows = [
  COLUMNS.map(([name]) => name),
  ...respondents.map((r) => COLUMNS.map(([, get]) => get(r))),
];
const lastCol = colLetter(COLUMNS.length);
const dataSheet = sheetXml(dataRows, `A1:${lastCol}${dataRows.length}`, `A1:${lastCol}${dataRows.length}`);

const readmeRows = [
  ['SULTIAI MOCK SURVEY RESPONSES'],
  ['WARNING: MOCK / SAMPLE DATA - NOT ACTUAL COLLECTED RESPONSES.'],
  [`Generated deterministically with seed ${SEED} for dry runs only. Do not submit as real data.`],
  ['Ratings follow the official SULTIAI_EVALUATION_FORM.md codes and scale exactly.'],
  ['Scale: 5 = Strongly Agree; 4 = Agree; 3 = Neither Agree Nor Disagree; 2 = Disagree; 1 = Strongly Disagree; NA = Not Applicable.'],
  ['Items: FC1-3, FCR1-3, FA1-3, PE1-3, EE1-3, FAC1-3, SI1-4, BI1-3.'],
  ['Ratings arise from an ordinal latent-variable model. No target mean or uniform distribution is forced.'],
  ['Open answers are natural-style mock text. Provenance is carried by dataset_type = MOCK and this README sheet.'],
  [],
  ['MOCK VS ACTUAL DATA POLICY:'],
  ['This dataset is synthetic. It is NOT evidence that 100 actual participants used SultiAI.'],
  ['Use only for pipeline testing: Excel analysis, weighted mean, frequencies, reliability/correlation scaffolding, dashboard tables.'],
  ['Do NOT merge with actual responses. Do NOT report these means as findings.'],
  ['Do NOT remove MOCK labels or add names/emails to make records look collected. Cosmetic changes do not change provenance.'],
  ['Final findings must come from verified, consented respondents and be recomputed from the actual forms.'],
  [`Reproducible: npm run mock:survey with seed ${SEED} using scripts/generate-mock-survey.mjs.`],
  [],
  ['OPEN QUESTIONS (optional, exact wording from the evaluation form):'],
  ['1. Which feature of the SultiAI system helped you the most during your session, and why?'],
  ['2. What problems, if any, did you experience while using the SultiAI system?'],
  ['3. How does the SultiAI system help you understand and communicate in different languages?'],
  ['4. What feature of the SultiAI system would you like to improve?'],
  ['5. Would you use the SultiAI system again in real-world multilingual interactions? Why or why not?'],
];
const readmeSheet = sheetXml(readmeRows, `A1:A${readmeRows.length}`, null);

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>
<sheet name="Data" sheetId="1" r:id="rId1"/>
<sheet name="README" sheetId="2" r:id="rId2"/>
</sheets>
</workbook>`;

const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const coreProps = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>SultiAI MOCK Survey Responses</dc:title>
<dc:creator>SultiAI mock data generator</dc:creator>
<cp:lastModifiedBy>SultiAI mock data generator</cp:lastModifiedBy>
<dcterms:created xsi:type="dcterms:W3CDTF">2026-11-30T00:00:00Z</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">2026-11-30T00:00:00Z</dcterms:modified>
</cp:coreProperties>`;

const appProps = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
<Application>SultiAI Mock Generator</Application>
</Properties>`;

fs.writeFileSync('SULTIAI_MOCK_SURVEY_RESPONSES.xlsx', zipStore([
  ['[Content_Types].xml', contentTypes],
  ['_rels/.rels', rootRels],
  ['xl/workbook.xml', workbook],
  ['xl/_rels/workbook.xml.rels', workbookRels],
  ['xl/styles.xml', styles],
  ['xl/worksheets/sheet1.xml', dataSheet],
  ['xl/worksheets/sheet2.xml', readmeSheet],
  ['docProps/core.xml', coreProps],
  ['docProps/app.xml', appProps],
]));

console.log(`Generated ${N} MOCK respondents (seed ${SEED}).`);
console.log(`Construct means: ${CONSTRUCTS.map(([, key]) => `${key}=${fmt(constructMean(CONSTRUCTS.find(([, k]) => k === key)[2]))}`).join(' ')}`);
console.log('Files: SULTIAI_MOCK_SURVEY_RESPONSES.md / .csv / .xlsx');
