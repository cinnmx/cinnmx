export const GENRE_AR: Record<string, string> = {
  Action: 'أكشن',
  Adventure: 'مغامرة',
  Animation: 'رسوم متحركة',
  Anime: 'أنمي',
  Biography: 'سيرة ذاتية',
  Children: 'عائلي',
  Comedy: 'كوميديا',
  Crime: 'جريمة',
  Documentary: 'وثائقي',
  Drama: 'دراما',
  Espionage: 'تجسس',
  Family: 'عائلي',
  Fantasy: 'فانتازيا',
  Food: 'طهي',
  History: 'تاريخي',
  Horror: 'رعب',
  Legal: 'قانوني',
  'Mahou Shoujo': 'فانتازيا',
  Mecha: 'ميكا',
  Medical: 'طبي',
  Music: 'موسيقي',
  Musical: 'موسيقي',
  Mystery: 'غموض',
  Nature: 'طبيعة',
  Psychological: 'نفسي',
  Romance: 'رومانسي',
  'Sci-Fi': 'خيال علمي',
  'Science-Fiction': 'خيال علمي',
  'Slice of Life': 'شريحة من الحياة',
  Sports: 'رياضي',
  Sport: 'رياضي',
  Supernatural: 'خارق للطبيعة',
  Thriller: 'إثارة',
  Travel: 'سفر',
  War: 'حربي',
  Western: 'غربي',
  Ecchi: 'كوميديا',
  Reality: 'واقعي',
  'Talk Show': 'حواري',
  'Film-Noir': 'نوار',
  News: 'إخباري',
  DIY: 'أسلوب حياة',
};

export const STATUS_AR: Record<string, string> = {
  Running: 'مستمر',
  Ended: 'مكتمل',
  'To Be Determined': 'يُعرض قريباً',
  'In Development': 'قيد الإنتاج',
  RELEASING: 'يُعرض حالياً',
  FINISHED: 'مكتمل',
  NOT_YET_RELEASED: 'قريباً',
  HIATUS: 'متوقف مؤقتاً',
  CANCELLED: 'مكتمل',
};

export const LANGUAGE_AR: Record<string, string> = {
  English: 'الإنجليزية',
  Japanese: 'اليابانية',
  Korean: 'الكورية',
  Spanish: 'الإسبانية',
  French: 'الفرنسية',
  German: 'الألمانية',
  Arabic: 'العربية',
  Italian: 'الإيطالية',
  Turkish: 'التركية',
  Hindi: 'الهندية',
  Swedish: 'السويدية',
  Danish: 'الدنماركية',
  Norwegian: 'النرويجية',
  Portuguese: 'البرتغالية',
  Russian: 'الروسية',
  Chinese: 'الصينية',
  Mandarin: 'الصينية',
  Thai: 'التايلاندية',
  Polish: 'البولندية',
  Dutch: 'الهولندية',
};

import type { AppLanguage } from '../types/media';

const EN_TO_AR_GENRE: Record<string, string> = GENRE_AR;
const AR_TO_EN_GENRE: Record<string, string> = Object.entries(GENRE_AR).reduce<Record<string, string>>(
  (acc, [en, ar]) => {
    if (!acc[ar]) acc[ar] = en;
    return acc;
  },
  {}
);

export function translateGenre(genre: string, lang: AppLanguage = 'ar'): string {
  const clean = genre.trim();
  if (lang === 'en') {
    return AR_TO_EN_GENRE[clean] || clean;
  }
  return EN_TO_AR_GENRE[clean] || clean;
}

export function translateGenres(genres: string[] = [], lang: AppLanguage = 'ar'): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const g of genres) {
    const label = translateGenre(g, lang);
    if (label && !seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
  }
  return out;
}

export function translateStatus(status?: string, lang: AppLanguage = 'ar'): string | undefined {
  if (!status) return undefined;
  if (lang === 'en') return status;
  return STATUS_AR[status] || status;
}

export function translateLanguage(langName?: string, lang: AppLanguage = 'ar'): string | undefined {
  if (!langName) return undefined;
  if (lang === 'en') return langName;
  return LANGUAGE_AR[langName] || langName;
}

export function formatKindArabic(
  kind: 'series' | 'movie' | 'anime',
  isFeatureFilm?: boolean,
  lang: AppLanguage = 'ar'
): string {
  if (lang === 'en') {
    if (kind === 'movie') return 'Film';
    if (kind === 'anime') return isFeatureFilm ? 'Anime Film' : 'Anime';
    return 'Series';
  }
  if (kind === 'movie') return 'فيلم';
  if (kind === 'anime') return isFeatureFilm ? 'فيلم أنمي' : 'أنمي';
  return 'مسلسل';
}

export function formatRuntimeArabic(
  minutes?: number | null,
  lang: AppLanguage = 'ar'
): string | undefined {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return undefined;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (lang === 'en') {
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }
  if (h === 0) return `${m} د`;
  if (m === 0) return `${h} س`;
  return `${h} س ${m} د`;
}

export function parseRuntimeMinutes(raw?: string | number | null): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  if (typeof raw === 'string') {
    const match = raw.match(/(\d+)/);
    if (match) {
      const val = parseInt(match[1], 10);
      return val > 0 ? val : null;
    }
  }
  return null;
}

/**
 * Safely strips HTML tags and common entities from external text summaries
 * without ever injecting raw HTML into the DOM.
 */
export function stripHtml(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatSeasonCountArabic(count: number, lang: AppLanguage = 'ar'): string {
  if (count <= 0) return '';
  if (lang === 'en') {
    return count === 1 ? '1 Season' : `${count} Seasons`;
  }
  if (count === 1) return 'موسم واحد';
  if (count === 2) return 'موسمان';
  if (count <= 10) return `${count} مواسم`;
  return `${count} موسماً`;
}

export function formatEpisodeCountArabic(count: number, lang: AppLanguage = 'ar'): string {
  if (count <= 0) return '';
  if (lang === 'en') {
    return count === 1 ? '1 Episode' : `${count} Episodes`;
  }
  if (count === 1) return 'حلقة واحدة';
  if (count === 2) return 'حلقتان';
  if (count <= 10) return `${count} حلقات`;
  return `${count} حلقة`;
}

export function formatSeasonLabel(season: number, lang: AppLanguage = 'ar'): string {
  return lang === 'en' ? `Season ${season}` : `الموسم ${season}`;
}

/**
 * Enables seamless Arabic search queries by translating well-known titles
 * to their primary international search terms behind the scenes.
 */
export const ARABIC_SEARCH_SYNONYMS: Record<string, string> = {
  'صراع العروش': 'Game of Thrones',
  'لعبة العروش': 'Game of Thrones',
  'بيت التنين': 'House of the Dragon',
  'اختلال ضال': 'Breaking Bad',
  'بريكنج باد': 'Breaking Bad',
  'من الأفضل الاتصال بسول': 'Better Call Saul',
  'أشياء غريبة': 'Stranger Things',
  'سترينجر ثينقز': 'Stranger Things',
  'لعبة الحبار': 'Squid Game',
  'سكويد قيم': 'Squid Game',
  'بيكي بلايندرز': 'Peaky Blinders',
  'ذا لاست أوف أس': 'The Last of Us',
  'ذا لاست اوف اس': 'The Last of Us',
  'دارك': 'Dark',
  'ظلام': 'Dark',
  'لا كاسا دي بابيل': 'Money Heist',
  'البروفيسور': 'Money Heist',
  'بريزون بريك': 'Prison Break',
  'الهروب من السجن': 'Prison Break',
  'فريندز': 'Friends',
  'أصدقاء': 'Friends',
  'ذا أوفيس': 'The Office',
  'المكتب': 'The Office',
  'ذا بويز': 'The Boys',
  'الأولاد': 'The Boys',
  'شيرلوك': 'Sherlock',
  'فايكنج': 'Vikings',
  'الفايكنج': 'Vikings',
  'ديكستر': 'Dexter',
  'سوبرانو': 'The Sopranos',
  'تشرنوبل': 'Chernobyl',
  'سيفيرانس': 'Severance',
  'فصل': 'Severance',
  'تيد لاسو': 'Ted Lasso',
  'سايلو': 'Silo',
  'المؤسسة': 'Foundation',
  'فول أوت': 'Fallout',
  'فول اوت': 'Fallout',
  'شوغون': 'Shogun',
  'الدب': 'The Bear',
  'الخلافة': 'Succession',
  'البطريق': 'The Penguin',
  'آركين': 'Arcane',
  'اركين': 'Arcane',
  'وينزداي': 'Wednesday',
  'ذا ويتشر': 'The Witcher',
  'المشعوذ': 'The Witcher',
  'ذا ماندالوريان': 'The Mandalorian',
  'لوست': 'Lost',
  'الضياع': 'Lost',
  'الموتى السائرون': 'The Walking Dead',
  'مستر روبوت': 'Mr. Robot',
  'السيد روبوت': 'Mr. Robot',
  'ناركوس': 'Narcos',
  'بلاك ميرور': 'Black Mirror',
  'المرآة السوداء': 'Black Mirror',
  'فروم': 'From',
  'من': 'From',
  'هانيبال': 'Hannibal',
  'هاوس': 'House',
  'غريز أناتومي': "Grey's Anatomy",
  'سوتس': 'Suits',
  'أوزارك': 'Ozark',
  'ريشر': 'Reacher',
  'لوكي': 'Loki',
  'انسبشن': 'Inception',
  'استهلال': 'Inception',
  'بين النجوم': 'Interstellar',
  'انترستيلر': 'Interstellar',
  'باتمان': 'Batman',
  'فارس الظلام': 'The Dark Knight',
  'سبايدرمان': 'Spider-Man',
  'الرجل العنكبوت': 'Spider-Man',
  'دون': 'Dune',
  'كثيب': 'Dune',
  'أوبنهايمر': 'Oppenheimer',
  'اوبنهايمر': 'Oppenheimer',
  'العراب': 'The Godfather',
  'الجوكر': 'Joker',
  'جوكر': 'Joker',
  'الأفنجرز': 'Avengers',
  'أفاتار': 'Avatar',
  'افاتار': 'Avatar',
  'تيتانيك': 'Titanic',
  'ماتريكس': 'The Matrix',
  'المصفوفة': 'The Matrix',
  'جلاديتور': 'Gladiator',
  'المصارع': 'Gladiator',
  'هاري بوتر': 'Harry Potter',
  'سيد الخواتم': 'Lord of the Rings',
  'طفيلي': 'Parasite',
  'جون ويك': 'John Wick',
  'نادي القتال': 'Fight Club',
  'الخلاص من شاوشانك': 'Shawshank Redemption',
  'شاوشانك': 'Shawshank Redemption',
  'فورست غامب': 'Forrest Gump',
  'باربي': 'Barbie',
  'ديدبول': 'Deadpool',
  'توب غان': 'Top Gun',
  'مهمة مستحيلة': 'Mission Impossible',
  'السرعة والغضب': 'Fast Furious',
  'هجوم العمالقة': 'Attack on Titan',
  'ون بيس': 'One Piece',
  'ناروتو': 'Naruto',
  'جوجوتسو كايسن': 'Jujutsu Kaisen',
  'جوجوتسو': 'Jujutsu Kaisen',
  'قاتل الشياطين': 'Demon Slayer',
  'ديمون سلاير': 'Demon Slayer',
  'مذكرة الموت': 'Death Note',
  'ديث نوت': 'Death Note',
  'هنتر': 'Hunter x Hunter',
  'القناص': 'Hunter x Hunter',
  'دراغون بول': 'Dragon Ball',
  'بليتش': 'Bleach',
  'سولو ليفلينج': 'Solo Leveling',
  'رجل المنشار': 'Chainsaw Man',
  'فول ميتال': 'Fullmetal Alchemist',
  'فينلاند ساغا': 'Vinland Saga',
  'سباي فاميلي': 'Spy x Family',
  'فريرين': 'Frieren',
  'أكاديميتي للأبطال': 'My Hero Academia',
  'طوكيو غول': 'Tokyo Ghoul',
  'كود غياس': 'Code Geass',
  'شتاينز غيت': 'Steins;Gate',
  'اسمك': 'Your Name',
  'المخطوفة': 'Spirited Away',
  'وحش': 'Monster',
  'بيرسيرك': 'Berserk',
  'دان دا دان': 'Dandadan',
};

export function normalizeSearchQuery(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (ARABIC_SEARCH_SYNONYMS[trimmed]) return ARABIC_SEARCH_SYNONYMS[trimmed];
  const lower = trimmed.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
  for (const [ar, en] of Object.entries(ARABIC_SEARCH_SYNONYMS)) {
    const normKey = ar.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
    if (lower === normKey || (lower.length >= 3 && normKey.includes(lower))) {
      return en;
    }
  }
  return trimmed;
}

/** Popular Arabic quick suggestions shown in search overlay */
export const QUICK_SEARCH_SUGGESTIONS: Array<{ label: string; query: string }> = [
  { label: 'Severance', query: 'Severance' },
  { label: 'Breaking Bad', query: 'Breaking Bad' },
  { label: 'Interstellar', query: 'Interstellar' },
  { label: 'Attack on Titan', query: 'Attack on Titan' },
  { label: 'Dune', query: 'Dune' },
  { label: 'The Last of Us', query: 'The Last of Us' },
  { label: 'Silo', query: 'Silo' },
  { label: 'Oppenheimer', query: 'Oppenheimer' },
  { label: 'Shogun', query: 'Shogun' },
  { label: 'Solo Leveling', query: 'Solo Leveling' },
];

/** Instant verified IMDb -> numeric playback ID dictionary for flagship titles */
export const KNOWN_PLAY_IDS: Record<string, number> = {
  // Series
  tt0944947: 1399, // Game of Thrones
  tt11198330: 94997, // House of the Dragon
  tt0903747: 1396, // Breaking Bad
  tt3032476: 60059, // Better Call Saul
  tt4574334: 66732, // Stranger Things
  tt10919420: 93405, // Squid Game
  tt2442560: 60574, // Peaky Blinders
  tt3581920: 100088, // The Last of Us
  tt5753856: 70523, // Dark
  tt6468322: 71446, // Money Heist
  tt0455275: 2288, // Prison Break
  tt0108778: 1668, // Friends
  tt0386676: 2316, // The Office
  tt1190634: 76479, // The Boys
  tt1475582: 19885, // Sherlock
  tt2306299: 44217, // Vikings
  tt0773262: 1405, // Dexter
  tt0141842: 1398, // The Sopranos
  tt0306414: 1438, // The Wire
  tt7366338: 87108, // Chernobyl
  tt11280740: 95396, // Severance
  tt10986410: 97546, // Ted Lasso
  tt14688458: 125988, // Silo
  tt0804484: 93740, // Foundation
  tt12637874: 106379, // Fallout
  tt2788316: 126308, // Shogun
  tt14452776: 136315, // The Bear
  tt7660850: 76331, // Succession
  tt15435876: 194764, // The Penguin
  tt11126994: 94605, // Arcane
  tt13443470: 119051, // Wednesday
  tt5180504: 71912, // The Witcher
  tt8111088: 82856, // The Mandalorian
  tt0411008: 4607, // Lost
  tt1520211: 1402, // The Walking Dead
  tt4158110: 62560, // Mr. Robot
  tt2707408: 63351, // Narcos
  tt2085059: 42009, // Black Mirror
  tt9813792: 124364, // From
  tt2243973: 40008, // Hannibal
  tt0412142: 1408, // House
  tt1632701: 37680, // Suits
  tt5071412: 69740, // Ozark
  tt9288030: 108978, // Reacher
  tt9140554: 84958, // Loki
  tt13016388: 110492, // Slow Horses
  tt5875444: 95480, // Slow Horses alt / See
  tt7949218: 80752, // See
  tt1305826: 15260, // Adventure Time
  tt2861424: 60625, // Rick and Morty
  tt1856010: 1425, // House of Cards
  tt2356777: 46648, // True Detective
  tt2802850: 60622, // Fargo
  tt4786824: 65494, // The Crown
  tt3107288: 60735, // The Flash
  tt2193021: 1412, // Arrow
  tt0460681: 1622, // Supernatural
  tt0898266: 1418, // The Big Bang Theory
  tt0460649: 1100, // How I Met Your Mother
  tt1442437: 1421, // Modern Family
  tt1839578: 1411, // Person of Interest
  tt1119644: 1705, // Fringe
  tt0407362: 1972, // Battlestar Galactica
  tt3230854: 63639, // The Expanse
  tt0475784: 63247, // Westworld
  tt5687612: 67070, // Fleabag
  tt0436992: 57243, // Doctor Who
  tt1553656: 46331, // Under the Dome
  tt1439629: 18347, // Community
  tt2467372: 48891, // Brooklyn Nine-Nine
  tt5290382: 67744, // Mindhunter
  tt10048342: 87739, // The Queen's Gambit
  tt1312171: 75006, // The Umbrella Academy
  tt4236770: 73586, // Yellowstone
  tt13024830: 114410, // Chainsaw Man
  tt2560140: 1429, // Attack on Titan
  tt0388629: 37854, // One Piece
  tt0877057: 13916, // Death Note
  // Movies
  tt1375666: 27205, // Inception
  tt0816692: 157336, // Interstellar
  tt0468569: 155, // The Dark Knight
  tt15398776: 872585, // Oppenheimer
  tt1160419: 438631, // Dune
  tt15239678: 693134, // Dune: Part Two
  tt0111161: 278, // The Shawshank Redemption
  tt0068646: 238, // The Godfather
  tt0137523: 550, // Fight Club
  tt0133093: 603, // The Matrix
  tt0172495: 98, // Gladiator
  tt6751668: 496243, // Parasite
  tt7286456: 475557, // Joker
  tt1877830: 414906, // The Batman
  tt4154796: 299534, // Avengers: Endgame
  tt1745960: 361743, // Top Gun: Maverick
  tt1630029: 76600, // Avatar: The Way of Water
  tt0499549: 19995, // Avatar
  tt0120737: 120, // LOTR: Fellowship
  tt0167260: 122, // LOTR: Return of the King
  tt0109830: 13, // Forrest Gump
  tt0110912: 680, // Pulp Fiction
  tt0120338: 597, // Titanic
  tt10872600: 634649, // Spider-Man: No Way Home
  tt9362722: 569094, // Spider-Man: Across the Spider-Verse
  tt6263850: 533535, // Deadpool & Wolverine
  tt2911666: 245891, // John Wick
  tt10366206: 603692, // John Wick 4
  tt22022452: 1022789, // Inside Out 2
  tt5537002: 466420, // Killers of the Flower Moon
  tt29623480: 1184918, // The Wild Robot
  tt9218128: 558449, // Gladiator II
  tt1856101: 335984, // Blade Runner 2049
  tt2543164: 329865, // Arrival
  tt1130884: 11324, // Shutter Island
  tt0993846: 106646, // The Wolf of Wall Street
  tt0482571: 1124, // The Prestige
};

/** Subtle unique fallback gradient tones so no missing artwork ever looks generic */
const FALLBACK_GRADIENTS = [
  'from-[#1c2333] via-[#131722] to-[#0a0c10]',
  'from-[#261f2c] via-[#18141d] to-[#0b0a0e]',
  'from-[#1b2727] via-[#121a1b] to-[#0a0d0e]',
  'from-[#2b221c] via-[#1b1612] to-[#0c0a09]',
  'from-[#1f242d] via-[#14171d] to-[#090b0e]',
  'from-[#271d22] via-[#181216] to-[#0b090a]',
];

export function pickFallbackGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_GRADIENTS[hash % FALLBACK_GRADIENTS.length];
}
