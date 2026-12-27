// Chooses the parts of a character from a name and a guide text. No model, no network; the text never leaves this function.
const ROLES = {
  schedule: ['일정', '약속', '캘린더', '달력', '비서', '알림', '예약', 'calendar', 'schedul', 'remind', 'appointment', 'assistant'],
  research: ['조사', '검색', '자료를 찾', '출처', '시장', '경쟁사', '뉴스', 'research', 'search', 'market', 'competitor', 'source', 'news'],
  writing: ['글을', '글쓰', '문장', '맞춤법', '편집', '번역', '블로그', '원고', '기사', 'writ', 'edit', 'translat', 'blog', 'draft', 'author', 'copy'],
  design: ['디자인', '화면', '그림', '아이콘', '시안', '로고', '색을', 'design', 'layout', 'sketch', 'icon', 'ui', 'logo', 'illustrat'],
  security: ['보안', '감시', '경보', '서버', '접속', '지킴', 'security', 'monitor', 'alert', 'guard', 'server', 'uptime'],
  cook: ['요리', '식단', '냉장고', '재료', '레시피', '빵', '음식', 'cook', 'recipe', 'meal', 'kitchen', 'food'],
  money: ['회계', '영수증', '세금', '예산', '가계부', '정산', '송장', 'receipt', 'invoice', 'budget', 'tax', 'payment', 'accounting', 'expense'],
  code: ['코드', '개발', '버그', '빌드', '프로그램', '구현', 'code', 'coding', 'develop', 'build', 'bug', 'refactor', 'program', 'deploy'],
  support: ['고객', '문의', '답장', '환불', '상담', '영업', 'customer', 'support', 'refund', 'client', 'sales'],
  garden: ['식물', '화분', '정원', '텃밭', '꽃', 'garden', 'plant', 'water', 'flower'],
  data: ['데이터', '분석', '통계', '그래프', '숫자', '매출', '집계', '사용량', '추적', 'usage', 'data', 'analy', 'statistic', 'chart', 'metric', 'spreadsheet'],
  review: ['검토', '계약', '조항', '승인', '심사', '검증', '법률', '근거', '점검', '비교', '차이', '대조', 'compare', 'check', 'review', 'contract', 'legal', 'approv', 'audit', 'verif'],
  travel: ['여행', '항공', '숙소', '관광', 'trip', 'travel', 'flight', 'hotel', 'itinerary'],
  teach: ['공부', '선생', '가르', '숙제', '수업', '학생', 'teach', 'study', 'tutor', 'student', 'lesson', 'homework'],
  mail: ['메일', '편지', '우편', '배송', '택배', 'mail', 'inbox', 'letter', 'newsletter', 'deliver'],
  test: ['시험', '테스트', '품질', '검사', '재현', 'test', 'quality', 'qa', 'reproduc'],
  lead: ['총괄 봇', '총괄입', '총괄하', '이어서 관리', '관리하', '맡기', '배정', '나눠', '진행을', '조율', '지휘', 'manag', 'coordinat', 'delegat', 'assign', 'lead', 'orchestrat'],
  music: ['음악', '노래', '재생 목록', '연주', 'music', 'song', 'playlist', 'sound'],
  fitness: ['운동', '스트레칭', '달리기', '건강', 'workout', 'exercise', 'fitness', 'training plan', 'stretch'],
  idea: ['기획', '아이디어', '상품', '구상', '브레인', '제안', '개선', 'improve', 'idea', 'brainstorm', 'product', 'concept', 'invent'],
};
const MOODS = {
  strict: ['엄격', '정확', '아낍', '원칙', 'strict', 'serious', 'rigorous'],
  careful: ['신중', '꼼꼼', '조심', '차근', 'careful', 'precise', 'thorough'],
  happy: ['다정', '친절', '밝게', '신나', '힘차', '재미', '농담', '즐겁', 'friendly', 'playful', 'cheerful', 'fun', 'warm'],
  calm: ['조용', '말수', '차분', '천천', '느긋', 'calm', 'quiet', 'gentle', 'slow'],
  quick: ['빠르', '바로바로', '재빨', 'fast', 'quick', 'swift'],
};
const LATIN = /^[a-z]/;
const PATTERN = new Map([ROLES, MOODS].flatMap((table) => Object.values(table).flat()).filter((word) => LATIN.test(word)).map((word) => [word, new RegExp(`(?<![a-z])${word}${word.length < 3 ? '(?![a-z])' : ''}`, 'g')]));
const hits = (text, word) => (PATTERN.has(word) ? (text.match(PATTERN.get(word)) ?? []).length : text.split(word).length - 1);
const NEGATIVE = /않|말고|마세요|금지|없이|(?<![a-z])(never|don't|do not|not|without)(?![a-z])/;

function score(table, name, soul) {
  const points = Object.fromEntries(Object.keys(table).map((key) => [key, 0]));
  let skip = false; let nth = 0;
  const parts = [[/총괄$/.test(name) ? `${name} 봇` : name.toLowerCase(), 3]];
  for (const line of soul.toLowerCase().split('\n')) {
    if (/^#+ /.test(line)) { skip = /never|금지|하지 않/.test(line); continue; } // what a bot must not do says nothing about its job
    if (skip) continue;
    for (const s of line.split(/[.!?;]\s|[.!?;]$/)) if (s.trim()) { parts.push([s, (nth === 0 ? 3 : nth === 1 ? 2 : 1) * (NEGATIVE.test(s) ? 0.25 : 1)]); nth += 1; }
  }
  for (const [text, weight] of parts) for (const key in table) {
    for (const word of table[key]) points[key] += Math.min(2, hits(text, word)) * weight;
  }
  return Object.entries(points).filter(([, p]) => p >= (table === ROLES ? 2 : 1)).sort((a, b) => b[1] - a[1]);
}

function seeded(text) { // FNV-1a into mulberry32
  let h = 2166136261;
  for (const ch of text.normalize('NFC')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const HEADS = ['box', 'round', 'tall', 'wide', 'bucket', 'pear', 'dome'];
export const FACES = ['panel', 'visor', 'goggles', 'crt', 'bare', 'panel', 'bare', 'goggles', 'visor', 'crt', 'lens']; // one eye is striking, so it stays rare
const COLOURS = ['red', 'green', 'blue', 'orange', 'white', 'teal', 'purple', 'yellow', 'metal', 'pink', 'ink', 'sky'];
const TOPS = ['ball', 'twin', 'propeller', 'sprout', 'bulb', 'cat', 'bolt', 'fin', 'bun', 'none'];
const HATS = { cook: 'chef', design: 'beret', code: 'hardhat', security: 'police', support: 'headset', teach: 'scholar', garden: 'straw', mail: 'postcap', travel: 'sunhat', music: 'headphones', fitness: 'sweatband', review: 'visorcap', research: 'explorer' };
const WALLS = { red: ['teal', 'blue', 'wall2'], orange: ['blue', 'purple', 'teal'], yellow: ['purple', 'blue', 'wall2'], pink: ['teal', 'blue', 'green'], green: ['purple', 'brick', 'orange'], teal: ['brick', 'purple', 'orange'], blue: ['orange', 'brick', 'green'], sky: ['brick', 'purple', 'red'], purple: ['green', 'orange', 'teal'], white: ['blue', 'red', 'green', 'purple'], metal: ['orange', 'red', 'purple'], ink: ['orange', 'green', 'pink', 'yellow'] };
const EYES = { strict: ['angled', 'flat'], careful: ['wide', 'glasses'], happy: ['smile', 'round', 'wink'], calm: ['sleepy', 'flat'], quick: ['round', 'angled'], none: ['dot', 'round', 'sleepy', 'smile', 'wide'] };
const MOUTHS = { strict: ['line', 'none'], careful: ['none', 'small'], happy: ['grin', 'open'], calm: ['none', 'small'], quick: ['open', 'line'], none: ['small', 'none', 'grin', 'line'] };
const WEAR = ['buttons', 'gauge', 'scarf', 'bowtie', 'apron', 'heart', 'stripe', 'pocket'];
const POSES = ['desk', 'wave', 'lean', 'fold', 'chin'];
const BUILDS = ['plain', 'broad', 'slim', 'round', 'square'];
const PASTIMES = ['mug', 'cat', 'fishbowl', 'yarn', 'cactus', 'snowglobe'];
const PATTERNS = ['stripe', 'dots', 'panel', 'brick'];
const EYE_COLOURS = ['teal', 'yellow', 'sky', 'pink', 'white'];
const EARS = ['disc', 'none', 'bolt', 'none'];

// Everything each part of a look can be, for reading one that came from outside (card.mjs).
export const CHOICES = {
  colour: COLOURS, second: COLOURS, head: HEADS, face: FACES, eyes: Object.values(EYES).flat(), mouth: Object.values(MOUTHS).flat(), eyeColour: EYE_COLOURS,
  top: TOPS, hat: [null, ...Object.values(HATS)], role: ['none', ...Object.keys(ROLES)], wall: Object.values(WALLS).flat(), pattern: PATTERNS, lamp: COLOURS.slice(0, 6),
  wear: ['apron', 'tie', ...WEAR], ears: EARS, pose: POSES, build: BUILDS, sameBody: [true, false], flip: [true, false], pastime: PASTIMES,
};

// For looking into a choice: which words counted. Shows words from the lists above only, never the guide itself.
export const why = (name, soul) => score(ROLES, name, soul).slice(0, 3);

// What a name and a guide say about a bot, in words of the lists above.
export const traits = (name, soul = '') => ({ role: score(ROLES, name, soul)[0]?.[0] ?? 'none', mood: score(MOODS, name, soul)[0]?.[0] ?? 'none' });

// soul: a guide, or its traits when it was read elsewhere.
export function pick(name, soul = '', salt = 0) {
  const r = seeded(`${name}${salt ? `#${salt}` : ''}`); const one = (list) => list[Math.floor(r() * list.length)];
  const { role, mood } = typeof soul === 'string' ? traits(name, soul) : soul;
  const c = { role, mood, head: one(HEADS), face: one(FACES), colour: one(COLOURS) };
  c.second = one(COLOURS.filter((x) => x !== c.colour)); c.sameBody = r() < 0.55;
  c.wall = one(WALLS[c.colour]); c.pattern = one(PATTERNS);
  c.top = one(TOPS); c.hat = HATS[role] && r() < 0.75 ? HATS[role] : null;
  c.eyes = one(EYES[mood]); c.mouth = one(MOUTHS[mood]); c.eyeColour = one(EYE_COLOURS);
  c.wear = role === 'cook' ? 'apron' : role === 'lead' ? 'tie' : one(WEAR); c.ears = one(EARS);
  c.flip = r() < 0.5; c.lamp = one(COLOURS.slice(0, 6)); c.pastime = one(PASTIMES); c.seed = Math.floor(r() * 1e9); c.pose = one(POSES); c.build = one(BUILDS);
  return c;
}

// How different two characters look at a glance.
const FAMILY = { orange: 1, yellow: 1, red: 2, pink: 2, blue: 3, sky: 3, teal: 4, green: 4, purple: 5, white: 6, metal: 6, ink: 7 }; // these look alike from a distance
const unlike = (a, b) => (a.colour === b.colour ? 0 : FAMILY[a.colour] === FAMILY[b.colour] ? 1.5 : 4) + (a.eyes !== b.eyes) + (a.head !== b.head) * 3 + (a.face !== b.face) * 2 - (a.face === b.face && a.eyes === b.eyes) * 2 - (a.face === b.face && FAMILY[a.colour] === FAMILY[b.colour]) * 4 - (a.face === 'lens' && b.face === 'lens') * 2 + ((a.hat ?? a.top) !== (b.hat ?? b.top)) * 2 + (a.role !== b.role) + (a.wall !== b.wall);

// A new bot takes its own look, or a variation of it when somebody nearby already looks like that. Store the result:
// it depends on who was there first.
export function pickAmong(name, soul, others, enough = 8) {
  let best; let far = -Infinity;
  for (let salt = 0; salt < 24; salt++) {
    const c = pick(name, soul, salt); const d = Math.min(99, ...others.map((o) => unlike(c, o)));
    if (d > far) { best = { ...c, salt }; far = d; }
    if (d >= enough) break;
  }
  return best;
}
