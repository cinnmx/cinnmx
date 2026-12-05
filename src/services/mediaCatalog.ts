import {
  KNOWN_PLAY_IDS,
  normalizeSearchQuery,
  parseRuntimeMinutes,
  stripHtml,
  translateGenres,
  translateLanguage,
  translateStatus,
} from '../data/localization';
import type {
  CastMember,
  EpisodeItem,
  MediaDetail,
  MediaItem,
  SeasonGroup,
} from '../types/media';

const TVMAZE_BASE = 'https://api.tvmaze.com';
const CINEMETA_TOP_MOVIES = 'https://cinemeta-catalogs.strem.io/top/catalog/movie/top.json';
const CINEMETA_TOP_SERIES = 'https://cinemeta-catalogs.strem.io/top/catalog/series/top.json';
const CINEMETA_BASE = 'https://v3-cinemeta.strem.io';
const ANILIST_URL = 'https://graphql.anilist.co';
const ANIZIP_URL = 'https://api.ani.zip/mappings';
const WIKIDATA_SPARQL = 'https://query.wikidata.org/sparql';

const ID_CACHE_KEY = 'cinema_plus_id_cache_v1';

interface IdCache {
  imdb: Record<string, number>;
  anilist: Record<string, { id: number; isMovie: boolean }>;
}

function readIdCache(): IdCache {
  try {
    const raw = localStorage.getItem(ID_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<IdCache>;
      return {
        imdb: parsed.imdb ?? {},
        anilist: parsed.anilist ?? {},
      };
    }
  } catch {
    // ignore storage errors
  }
  return { imdb: {}, anilist: {} };
}

function writeIdCache(cache: IdCache): void {
  try {
    localStorage.setItem(ID_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

async function fetchJson<T>(url: string, init?: RequestInit, timeoutMs = 9500): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/* ───────────────────────── Raw External Shapes ───────────────────────── */

interface TVMazeImage {
  medium?: string;
  original?: string;
}

interface TVMazeShow {
  id: number;
  name: string;
  type?: string;
  language?: string;
  genres?: string[];
  status?: string;
  runtime?: number | null;
  averageRuntime?: number | null;
  premiered?: string | null;
  ended?: string | null;
  weight?: number;
  rating?: { average?: number | null };
  network?: { name?: string; country?: { name?: string } } | null;
  webChannel?: { name?: string; country?: { name?: string } } | null;
  externals?: { imdb?: string | null; thetvdb?: number | null };
  image?: TVMazeImage | null;
  summary?: string | null;
  _embedded?: {
    episodes?: TVMazeEpisode[];
    cast?: TVMazeCast[];
    images?: TVMazeGalleryImage[];
  };
}

interface TVMazeEpisode {
  id: number;
  name: string;
  season: number;
  number: number | null;
  airdate?: string;
  runtime?: number | null;
  rating?: { average?: number | null };
  image?: TVMazeImage | null;
  summary?: string | null;
}

interface TVMazeCast {
  person: {
    id: number;
    name: string;
    image?: TVMazeImage | null;
  };
  character?: {
    name?: string;
  };
}

interface TVMazeGalleryImage {
  id: number;
  type: 'poster' | 'banner' | 'background' | 'typography' | string;
  main?: boolean;
  resolutions?: {
    original?: { url?: string; width?: number; height?: number };
    medium?: { url?: string; width?: number; height?: number };
  };
}

interface CinemetaMeta {
  id: string;
  imdb_id?: string;
  moviedb_id?: number;
  type?: string;
  name: string;
  description?: string;
  poster?: string;
  background?: string;
  logo?: string;
  imdbRating?: string;
  runtime?: string;
  year?: string;
  releaseInfo?: string;
  genres?: string[];
  genre?: string[];
  cast?: string[];
  director?: string[];
  country?: string;
  popularity?: number;
  trailers?: Array<{ source?: string; type?: string }>;
  trailerStreams?: Array<{ ytId?: string }>;
}

interface AniListMedia {
  id: number;
  format?: string;
  status?: string;
  episodes?: number | null;
  duration?: number | null;
  seasonYear?: number | null;
  startDate?: { year?: number | null };
  averageScore?: number | null;
  popularity?: number | null;
  genres?: string[];
  description?: string | null;
  bannerImage?: string | null;
  coverImage?: { extraLarge?: string; large?: string; color?: string };
  title?: { english?: string | null; romaji?: string | null; native?: string | null };
  trailer?: { id?: string | null; site?: string | null };
  studios?: { nodes?: Array<{ name?: string }> };
  characters?: {
    edges?: Array<{
      node?: { id: number; name?: { full?: string }; image?: { large?: string; medium?: string } };
      role?: string;
    }>;
  };
}

/* ───────────────────────── Normalizers ───────────────────────── */

function upgradeMetahubPoster(url?: string, imdbId?: string): string | null {
  if (imdbId && imdbId.startsWith('tt')) {
    return `https://images.metahub.space/poster/medium/${imdbId}/img`;
  }
  if (!url) return null;
  return url.replace('/poster/small/', '/poster/medium/');
}

function upgradeMetahubBackdrop(url?: string, imdbId?: string): string | null {
  if (imdbId && imdbId.startsWith('tt')) {
    return `https://images.metahub.space/background/large/${imdbId}/img`;
  }
  if (!url) return null;
  return url.replace('/background/medium/', '/background/large/');
}

function mapTVMazeShow(show: TVMazeShow): MediaItem {
  const imdb = show.externals?.imdb || undefined;
  const playId = imdb ? KNOWN_PLAY_IDS[imdb] : undefined;
  const isAnime =
    show.type === 'Animation' &&
    (show.language === 'Japanese' || (show.genres ?? []).includes('Anime'));

  const bgFromGallery = pickBestTVMazeBackground(show._embedded?.images);
  const metahubBg = imdb ? `https://images.metahub.space/background/large/${imdb}/img` : null;
  const poster = show.image?.original || show.image?.medium || (imdb ? upgradeMetahubPoster(undefined, imdb) : null);
  const logo = imdb ? `https://images.metahub.space/logo/medium/${imdb}/img` : null;

  return {
    uid: `tv-${show.id}`,
    kind: isAnime ? 'anime' : 'series',
    isFeatureFilm: false,
    title: show.name,
    overview: stripHtml(show.summary) || 'عمل درامي مشوّق متاح للمشاهدة المباشرة بجودة عالية.',
    poster,
    backdrop: bgFromGallery || metahubBg || poster,
    logo,
    year: show.premiered ? show.premiered.slice(0, 4) : '',
    rating: typeof show.rating?.average === 'number' ? show.rating.average : null,
    runtimeMinutes: show.averageRuntime || show.runtime || null,
    genres: translateGenres(show.genres ?? []),
    tvmazeId: show.id,
    imdbId: imdb,
    playId,
    network: show.network?.name || show.webChannel?.name || undefined,
    status: translateStatus(show.status),
    language: translateLanguage(show.language),
    popularity: show.weight ?? 0,
  };
}

function pickBestTVMazeBackground(images?: TVMazeGalleryImage[]): string | null {
  if (!images || images.length === 0) return null;
  const backgrounds = images.filter(
    (img) => img.type === 'background' && img.resolutions?.original?.url
  );
  if (backgrounds.length > 0) {
    backgrounds.sort((a, b) => {
      const wa = a.resolutions?.original?.width ?? 0;
      const wb = b.resolutions?.original?.width ?? 0;
      return wb - wa;
    });
    return backgrounds[0].resolutions?.original?.url ?? null;
  }
  const banners = images.filter((img) => img.type === 'banner' && img.resolutions?.original?.url);
  if (banners.length > 0) return banners[0].resolutions?.original?.url ?? null;
  return null;
}

function mapCinemetaMovie(meta: CinemetaMeta): MediaItem {
  const imdb = meta.imdb_id || (meta.id?.startsWith('tt') ? meta.id : undefined);
  const ratingNum = meta.imdbRating ? parseFloat(meta.imdbRating) : NaN;
  const trailerKey =
    meta.trailerStreams?.[0]?.ytId ||
    meta.trailers?.find((t) => t.source)?.source ||
    undefined;
  const rawYear = meta.year || meta.releaseInfo || '';
  const yearMatch = rawYear.match(/\d{4}/);
  const playId =
    typeof meta.moviedb_id === 'number' && meta.moviedb_id > 0
      ? meta.moviedb_id
      : imdb
      ? KNOWN_PLAY_IDS[imdb]
      : undefined;

  return {
    uid: `mv-${imdb || meta.id}`,
    kind: 'movie',
    isFeatureFilm: true,
    title: meta.name,
    overview: stripHtml(meta.description) || 'فيلم سينمائي متاح للمشاهدة الفورية بجودة عالية.',
    poster: upgradeMetahubPoster(meta.poster, imdb),
    backdrop: upgradeMetahubBackdrop(meta.background, imdb) || upgradeMetahubPoster(meta.poster, imdb),
    logo: meta.logo || (imdb ? `https://images.metahub.space/logo/medium/${imdb}/img` : null),
    year: yearMatch ? yearMatch[0] : '',
    rating: Number.isFinite(ratingNum) && ratingNum > 0 ? ratingNum : null,
    runtimeMinutes: parseRuntimeMinutes(meta.runtime),
    genres: translateGenres(meta.genres || meta.genre || []),
    imdbId: imdb,
    playId,
    trailerKey,
    popularity: meta.popularity ?? 0,
  };
}

function mapCinemetaSeries(meta: CinemetaMeta): MediaItem {
  const imdb = meta.imdb_id || (meta.id?.startsWith('tt') ? meta.id : undefined);
  const ratingNum = meta.imdbRating ? parseFloat(meta.imdbRating) : NaN;
  const trailerKey =
    meta.trailerStreams?.[0]?.ytId ||
    meta.trailers?.find((t) => t.source)?.source ||
    undefined;
  const rawYear = meta.year || meta.releaseInfo || '';
  const yearMatch = rawYear.match(/\d{4}/);
  const playId =
    typeof meta.moviedb_id === 'number' && meta.moviedb_id > 0
      ? meta.moviedb_id
      : imdb
      ? KNOWN_PLAY_IDS[imdb]
      : undefined;

  return {
    uid: `sr-${imdb || meta.id}`,
    kind: 'series',
    isFeatureFilm: false,
    title: meta.name,
    overview: stripHtml(meta.description) || 'مسلسل مشوّق متاح للمشاهدة المباشرة بجودة عالية.',
    poster: upgradeMetahubPoster(meta.poster, imdb),
    backdrop: upgradeMetahubBackdrop(meta.background, imdb) || upgradeMetahubPoster(meta.poster, imdb),
    logo: meta.logo || (imdb ? `https://images.metahub.space/logo/medium/${imdb}/img` : null),
    year: yearMatch ? yearMatch[0] : '',
    rating: Number.isFinite(ratingNum) && ratingNum > 0 ? ratingNum : null,
    runtimeMinutes: parseRuntimeMinutes(meta.runtime),
    genres: translateGenres(meta.genres || meta.genre || []),
    imdbId: imdb,
    playId,
    trailerKey,
    popularity: meta.popularity ?? 0,
  };
}

function mapAniListMedia(media: AniListMedia): MediaItem {
  const title = media.title?.english || media.title?.romaji || media.title?.native || 'عمل أنمي';
  const isMovie = media.format === 'MOVIE';
  const year = media.seasonYear || media.startDate?.year;
  const score =
    typeof media.averageScore === 'number' && media.averageScore > 0
      ? Number((media.averageScore / 10).toFixed(1))
      : null;

  return {
    uid: `an-${media.id}`,
    kind: 'anime',
    isFeatureFilm: isMovie,
    title,
    originalTitle: media.title?.romaji || undefined,
    overview: stripHtml(media.description) || 'عمل أنمي مختار متاح للمشاهدة المباشرة بجودة عالية.',
    poster: media.coverImage?.extraLarge || media.coverImage?.large || null,
    backdrop: media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || null,
    year: year ? String(year) : '',
    rating: score,
    runtimeMinutes: media.duration || (isMovie ? 105 : 24),
    genres: translateGenres(media.genres ?? ['Anime']),
    anilistId: media.id,
    trailerKey: media.trailer?.site === 'youtube' && media.trailer.id ? media.trailer.id : undefined,
    network: media.studios?.nodes?.[0]?.name || undefined,
    status: translateStatus(media.status),
    language: 'اليابانية',
    popularity: media.popularity ?? 0,
    episodeCount: media.episodes ?? undefined,
    accentTone: media.coverImage?.color || undefined,
  };
}

/* ───────────────────────── In-Memory Cache ───────────────────────── */

const tvmazePageCache = new Map<number, MediaItem[]>();
let moviesCache: MediaItem[] | null = null;
let trendingSeriesCache: MediaItem[] | null = null;
let animeTrendingCache: MediaItem[] | null = null;
let animeTopCache: MediaItem[] | null = null;
let scheduleTodayCache: MediaItem[] | null = null;
const detailCache = new Map<string, MediaDetail>();

/* ───────────────────────── Catalog Loaders ───────────────────────── */

export async function fetchTVMazePage(page = 0): Promise<MediaItem[]> {
  const cached = tvmazePageCache.get(page);
  if (cached) return cached;
  const shows = await fetchJson<TVMazeShow[]>(`${TVMAZE_BASE}/shows?page=${page}`);
  const items = shows
    .filter((s) => s.image?.medium || s.image?.original)
    .map(mapTVMazeShow);
  tvmazePageCache.set(page, items);
  return items;
}

export async function fetchTVMazeTodaySchedule(): Promise<MediaItem[]> {
  if (scheduleTodayCache) return scheduleTodayCache;
  try {
    const entries = await fetchJson<Array<{ show?: TVMazeShow }>>(`${TVMAZE_BASE}/schedule`);
    const seen = new Set<number>();
    const items: MediaItem[] = [];
    for (const entry of entries) {
      const show = entry.show;
      if (!show || seen.has(show.id)) continue;
      if (!show.image?.medium && !show.image?.original) continue;
      seen.add(show.id);
      items.push(mapTVMazeShow(show));
    }
    items.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
    scheduleTodayCache = items.slice(0, 20);
    return scheduleTodayCache;
  } catch {
    return [];
  }
}

export async function fetchTopMovies(): Promise<MediaItem[]> {
  if (moviesCache) return moviesCache;
  try {
    const data = await fetchJson<{ metas?: CinemetaMeta[] }>(CINEMETA_TOP_MOVIES);
    const items = (data.metas ?? [])
      .filter((m) => m.name && (m.imdb_id || m.id?.startsWith('tt')))
      .map(mapCinemetaMovie);
    moviesCache = items;
    return items;
  } catch {
    return CURATED_FALLBACK_MOVIES;
  }
}

export async function fetchTrendingSeries(): Promise<MediaItem[]> {
  if (trendingSeriesCache) return trendingSeriesCache;
  try {
    const data = await fetchJson<{ metas?: CinemetaMeta[] }>(CINEMETA_TOP_SERIES);
    const items = (data.metas ?? [])
      .filter((m) => m.name && (m.imdb_id || m.id?.startsWith('tt')))
      .map(mapCinemetaSeries);
    trendingSeriesCache = items;
    return items;
  } catch {
    return [];
  }
}

export async function fetchAnimeCatalog(
  sort: 'TRENDING_DESC' | 'SCORE_DESC' | 'POPULARITY_DESC' = 'TRENDING_DESC',
  perPage = 24
): Promise<MediaItem[]> {
  if (sort === 'TRENDING_DESC' && animeTrendingCache) return animeTrendingCache;
  if (sort === 'SCORE_DESC' && animeTopCache) return animeTopCache;

  const query = `
    query ($perPage: Int, $sort: [MediaSort]) {
      Page(page: 1, perPage: $perPage) {
        media(type: ANIME, sort: $sort, isAdult: false) {
          id
          format
          status
          episodes
          duration
          seasonYear
          startDate { year }
          averageScore
          popularity
          genres
          description(asHtml: false)
          bannerImage
          coverImage { extraLarge large color }
          title { english romaji native }
          trailer { id site }
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  try {
    const res = await fetchJson<{ data?: { Page?: { media?: AniListMedia[] } } }>(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { perPage, sort: [sort] } }),
    });
    const list = (res.data?.Page?.media ?? []).map(mapAniListMedia);
    if (sort === 'TRENDING_DESC') animeTrendingCache = list;
    if (sort === 'SCORE_DESC') animeTopCache = list;
    return list;
  } catch {
    return [];
  }
}

export interface HomeCatalogData {
  heroItems: MediaItem[];
  trendingNow: MediaItem[];
  topTen: MediaItem[];
  featuredSeries: MediaItem[];
  latestMovies: MediaItem[];
  spotlightItem: MediaItem | null;
  animeSpotlight: MediaItem[];
  topRatedSeries: MediaItem[];
  acclaimedMovies: MediaItem[];
  allPool: MediaItem[];
}

export async function loadHomeCatalog(): Promise<HomeCatalogData> {
  const [tvPage0, tvPage1, topMovies, topSeries, animeTrending] = await Promise.allSettled([
    fetchTVMazePage(0),
    fetchTVMazePage(1),
    fetchTopMovies(),
    fetchTrendingSeries(),
    fetchAnimeCatalog('TRENDING_DESC', 20),
  ]);

  const tvItems = [
    ...(tvPage0.status === 'fulfilled' ? tvPage0.value : []),
    ...(tvPage1.status === 'fulfilled' ? tvPage1.value : []),
  ];
  const movies = topMovies.status === 'fulfilled' && topMovies.value.length > 0
    ? topMovies.value
    : CURATED_FALLBACK_MOVIES;
  const hotSeries = topSeries.status === 'fulfilled' ? topSeries.value : [];
  const anime = animeTrending.status === 'fulfilled' ? animeTrending.value : [];

  // Combine flagship prestige series & movies for Hero carousel (prioritize items with backdrops & logos & high rating)
  const heroSeries = hotSeries
    .filter((s) => s.imdbId && (s.rating ?? 0) >= 7.5 && s.overview.length > 60)
    .slice(0, 3);
  const heroMovies = movies
    .filter((m) => m.imdbId && (m.rating ?? 0) >= 7.0 && m.overview.length > 60)
    .slice(0, 3);

  const heroInterleaved: MediaItem[] = [];
  for (let i = 0; i < 3; i++) {
    if (heroMovies[i]) heroInterleaved.push(heroMovies[i]);
    if (heroSeries[i]) heroInterleaved.push(heroSeries[i]);
  }
  const heroItems =
    heroInterleaved.length >= 3
      ? heroInterleaved
      : [...CURATED_FALLBACK_MOVIES.slice(0, 3), ...tvItems.slice(0, 3)];

  // Trending Now: sleek 16:9 mix of current hot series & movies
  const trendingNow: MediaItem[] = [];
  const seenTrend = new Set<string>();
  const maxLen = Math.max(hotSeries.length, movies.length);
  for (let i = 0; i < maxLen && trendingNow.length < 18; i++) {
    const s = hotSeries[i];
    const m = movies[i + 1];
    if (s && s.imdbId && !seenTrend.has(s.uid)) {
      seenTrend.add(s.uid);
      trendingNow.push(s);
    }
    if (m && m.imdbId && !seenTrend.has(m.uid)) {
      seenTrend.add(m.uid);
      trendingNow.push(m);
    }
  }

  // Top 10: highest combined prestige titles
  const topTenPool = [...movies.slice(0, 12), ...hotSeries.slice(0, 12)]
    .filter((x) => (x.rating ?? 0) >= 6.8 && x.poster)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const topTen = dedupeByImdbOrTitle(topTenPool).slice(0, 10);

  // Featured Series straight from TVmaze sorted by popularity weight & rating
  const featuredSeries = [...tvItems]
    .filter((s) => s.kind === 'series' && s.poster && (s.popularity ?? 0) >= 85)
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0) || (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 20);

  // Top Rated Series straight from TVmaze
  const topRatedSeries = [...tvItems]
    .filter((s) => s.kind === 'series' && (s.rating ?? 0) >= 8.2 && s.poster)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 20);

  // Latest & Acclaimed movies
  const latestMovies = movies.slice(0, 20);
  const acclaimedMovies = [...movies]
    .filter((m) => (m.rating ?? 0) >= 7.5)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 20);

  // Editorial Spotlight (mid-page single full-width banner, distinct from hero[0])
  const heroIds = new Set(heroItems.slice(0, 4).map((h) => h.uid));
  const spotlightItem =
    hotSeries.find((s) => !heroIds.has(s.uid) && (s.rating ?? 0) >= 8.0 && s.imdbId) ||
    movies.find((m) => !heroIds.has(m.uid) && (m.rating ?? 0) >= 7.8 && m.imdbId) ||
    CURATED_FALLBACK_MOVIES[0];

  const allPool = dedupeByImdbOrTitle([
    ...heroItems,
    ...hotSeries,
    ...movies,
    ...tvItems.slice(0, 120),
    ...anime,
  ]);

  return {
    heroItems,
    trendingNow: trendingNow.length > 0 ? trendingNow : featuredSeries.slice(0, 14),
    topTen: topTen.length > 0 ? topTen : featuredSeries.slice(0, 10),
    featuredSeries: featuredSeries.length > 0 ? featuredSeries : hotSeries.slice(0, 20),
    latestMovies,
    spotlightItem,
    animeSpotlight: anime.slice(0, 18),
    topRatedSeries: topRatedSeries.length > 0 ? topRatedSeries : hotSeries.slice(0, 18),
    acclaimedMovies: acclaimedMovies.length > 0 ? acclaimedMovies : CURATED_FALLBACK_MOVIES,
    allPool,
  };
}

function dedupeByImdbOrTitle(items: MediaItem[]): MediaItem[] {
  const seen = new Set<string>();
  const out: MediaItem[] = [];
  for (const item of items) {
    const key = item.imdbId
      ? `${item.kind === 'movie' ? 'm' : 's'}:${item.imdbId}`
      : `${item.kind}:${item.title.toLowerCase().trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/* ───────────────────────── Search Engine ───────────────────────── */

export async function searchAllCatalogs(rawQuery: string): Promise<MediaItem[]> {
  const query = normalizeSearchQuery(rawQuery);
  if (!query || query.length < 2) return [];

  const encoded = encodeURIComponent(query);

  const animeQuery = `
    query ($search: String) {
      Page(page: 1, perPage: 10) {
        media(type: ANIME, search: $search, isAdult: false, sort: POPULARITY_DESC) {
          id
          format
          status
          episodes
          duration
          seasonYear
          startDate { year }
          averageScore
          popularity
          genres
          description(asHtml: false)
          bannerImage
          coverImage { extraLarge large color }
          title { english romaji native }
          trailer { id site }
          studios(isMain: true) { nodes { name } }
        }
      }
    }
  `;

  const [tvRes, movieRes, animeRes] = await Promise.allSettled([
    fetchJson<Array<{ score: number; show: TVMazeShow }>>(`${TVMAZE_BASE}/search/shows?q=${encoded}`),
    fetchJson<{ metas?: CinemetaMeta[] }>(
      `${CINEMETA_BASE}/catalog/movie/top/search=${encoded}.json`
    ),
    fetchJson<{ data?: { Page?: { media?: AniListMedia[] } } }>(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: animeQuery, variables: { search: query } }),
    }),
  ]);

  const movies =
    movieRes.status === 'fulfilled'
      ? (movieRes.value.metas ?? [])
          .filter((m) => m.name && (m.imdb_id || m.id?.startsWith('tt')))
          .slice(0, 14)
          .map(mapCinemetaMovie)
      : [];

  const shows =
    tvRes.status === 'fulfilled'
      ? tvRes.value
          .map((r) => r.show)
          .filter((s) => s && (s.image?.medium || s.image?.original || s.externals?.imdb))
          .slice(0, 14)
          .map(mapTVMazeShow)
      : [];

  const anime =
    animeRes.status === 'fulfilled'
      ? (animeRes.value.data?.Page?.media ?? []).map(mapAniListMedia)
      : [];

  // Interleave prioritizing exact/prefix matches first
  const lowerQ = query.toLowerCase();
  const combined = dedupeByImdbOrTitle([...movies, ...shows, ...anime]);
  combined.sort((a, b) => {
    const aExact = a.title.toLowerCase() === lowerQ ? 3 : a.title.toLowerCase().startsWith(lowerQ) ? 2 : 0;
    const bExact = b.title.toLowerCase() === lowerQ ? 3 : b.title.toLowerCase().startsWith(lowerQ) ? 2 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return (b.rating ?? 0) - (a.rating ?? 0);
  });

  return combined;
}

/* ───────────────────────── Detail Loader ───────────────────────── */

function groupEpisodesBySeason(episodes: EpisodeItem[]): SeasonGroup[] {
  const map = new Map<number, EpisodeItem[]>();
  for (const ep of episodes) {
    if (ep.season <= 0 || ep.number <= 0) continue;
    const arr = map.get(ep.season) ?? [];
    arr.push(ep);
    map.set(ep.season, arr);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([season, eps]) => ({
      season,
      label: `الموسم ${season}`,
      episodes: eps.sort((a, b) => a.number - b.number),
    }));
}

export async function fetchMediaDetail(
  item: MediaItem,
  pool: MediaItem[] = []
): Promise<MediaDetail> {
  const cached = detailCache.get(item.uid);
  if (cached) return cached;

  let detail: MediaDetail;

  if (item.kind === 'movie') {
    detail = await loadMovieDetail(item);
  } else if (item.kind === 'anime' && item.anilistId) {
    detail = await loadAnimeDetail(item);
  } else {
    detail = await loadSeriesDetail(item);
  }

  // Compute related items from shared genres
  const myGenres = new Set(detail.genres);
  const related = pool
    .filter((candidate) => candidate.uid !== detail.uid && candidate.imdbId !== detail.imdbId)
    .map((candidate) => {
      const overlap = candidate.genres.filter((g) => myGenres.has(g)).length;
      const sameKindBonus = candidate.kind === detail.kind ? 1.5 : 0;
      return { candidate, score: overlap * 2 + sameKindBonus + (candidate.rating ?? 0) * 0.1 };
    })
    .filter((x) => x.score > 1.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((x) => x.candidate);

  detail.related = related;
  detailCache.set(item.uid, detail);
  return detail;
}

async function loadMovieDetail(item: MediaItem): Promise<MediaDetail> {
  let enriched: CinemetaMeta | null = null;
  if (item.imdbId) {
    try {
      const res = await fetchJson<{ meta?: CinemetaMeta }>(
        `${CINEMETA_BASE}/meta/movie/${item.imdbId}.json`
      );
      enriched = res.meta ?? null;
    } catch {
      // keep base metadata
    }
  }

  const mapped = enriched ? mapCinemetaMovie(enriched) : item;
  const cast: CastMember[] = (enriched?.cast ?? []).slice(0, 12).map((name, idx) => ({
    id: `c-${idx}-${name}`,
    name,
    photo: null,
  }));

  return {
    ...item,
    ...mapped,
    uid: item.uid,
    playId: mapped.playId || item.playId,
    seasons: [],
    cast,
    directors: enriched?.director ?? [],
    country: enriched?.country,
    premiered: mapped.year || item.year,
    related: [],
  };
}

async function loadSeriesDetail(item: MediaItem): Promise<MediaDetail> {
  let tvShow: TVMazeShow | null = null;
  let tvmazeId = item.tvmazeId;

  // Lookup TVmaze show ID via IMDb ID if item came from trending series shelf
  if (!tvmazeId && item.imdbId) {
    try {
      const looked = await fetchJson<TVMazeShow>(
        `${TVMAZE_BASE}/lookup/shows?imdb=${encodeURIComponent(item.imdbId)}`
      );
      if (looked?.id) tvmazeId = looked.id;
    } catch {
      // ignore lookup miss
    }
  }

  const [tvRes, metaRes] = await Promise.allSettled([
    tvmazeId
      ? fetchJson<TVMazeShow>(
          `${TVMAZE_BASE}/shows/${tvmazeId}?embed[]=episodes&embed[]=cast&embed[]=images`
        )
      : Promise.resolve(null),
    item.imdbId
      ? fetchJson<{
          meta?: CinemetaMeta & {
            videos?: Array<{
              id: string;
              season?: number;
              episode?: number;
              number?: number;
              name?: string;
              title?: string;
              overview?: string;
              thumbnail?: string;
              released?: string;
            }>;
          };
        }>(`${CINEMETA_BASE}/meta/series/${item.imdbId}.json`)
      : Promise.resolve(null),
  ]);

  if (tvRes.status === 'fulfilled' && tvRes.value) {
    tvShow = tvRes.value;
  }

  const cinemeta =
    metaRes.status === 'fulfilled' && metaRes.value?.meta ? metaRes.value.meta : null;

  const imdbId = item.imdbId || tvShow?.externals?.imdb || undefined;
  let playId =
    cinemeta?.moviedb_id ||
    item.playId ||
    (imdbId ? KNOWN_PLAY_IDS[imdbId] : undefined);

  // If we now discovered an imdbId from TVmaze that wasn't on the card, try Cinemeta once more for logo/trailer/moviedb_id
  let extraMeta = cinemeta;
  if (!extraMeta && imdbId) {
    try {
      const m = await fetchJson<{ meta?: CinemetaMeta }>(
        `${CINEMETA_BASE}/meta/series/${imdbId}.json`
      );
      extraMeta = m.meta ?? null;
      if (extraMeta?.moviedb_id) playId = extraMeta.moviedb_id;
    } catch {
      // ignore
    }
  }

  const galleryBg = pickBestTVMazeBackground(tvShow?._embedded?.images);
  const backdrop =
    galleryBg ||
    (imdbId ? upgradeMetahubBackdrop(extraMeta?.background, imdbId) : null) ||
    item.backdrop ||
    tvShow?.image?.original ||
    null;

  const poster =
    tvShow?.image?.original ||
    tvShow?.image?.medium ||
    item.poster ||
    (imdbId ? upgradeMetahubPoster(extraMeta?.poster, imdbId) : null);

  const logo =
    extraMeta?.logo ||
    item.logo ||
    (imdbId ? `https://images.metahub.space/logo/medium/${imdbId}/img` : null);

  // Build episodes primarily from TVmaze (richest official stills + descriptions)
  let rawEpisodes: EpisodeItem[] = [];
  if (tvShow?._embedded?.episodes && tvShow._embedded.episodes.length > 0) {
    rawEpisodes = tvShow._embedded.episodes
      .filter((ep) => typeof ep.number === 'number' && ep.number > 0 && ep.season > 0)
      .map((ep) => ({
        id: `ep-${ep.id}`,
        season: ep.season,
        number: ep.number as number,
        title: ep.name || `الحلقة ${ep.number}`,
        overview: stripHtml(ep.summary),
        still: ep.image?.original || ep.image?.medium || backdrop,
        runtimeMinutes: ep.runtime || tvShow?.averageRuntime || null,
        airdate: ep.airdate || undefined,
        rating: ep.rating?.average ?? null,
      }));
  } else if (cinemeta?.videos && cinemeta.videos.length > 0) {
    rawEpisodes = cinemeta.videos
      .filter((v) => (v.season ?? 0) > 0 && (v.episode ?? v.number ?? 0) > 0)
      .map((v) => ({
        id: v.id,
        season: v.season ?? 1,
        number: v.episode ?? v.number ?? 1,
        title: v.name || v.title || `الحلقة ${v.episode ?? v.number ?? 1}`,
        overview: stripHtml(v.overview),
        still: v.thumbnail || backdrop,
        runtimeMinutes: item.runtimeMinutes,
        airdate: v.released ? v.released.slice(0, 10) : undefined,
      }));
  }

  const seasons = groupEpisodesBySeason(rawEpisodes);

  // Build cast with real TVmaze actor portraits
  const seenActors = new Set<string>();
  const cast: CastMember[] = [];
  if (tvShow?._embedded?.cast) {
    for (const c of tvShow._embedded.cast) {
      if (!c.person?.name || seenActors.has(c.person.name)) continue;
      seenActors.add(c.person.name);
      cast.push({
        id: `p-${c.person.id}`,
        name: c.person.name,
        role: c.character?.name || undefined,
        photo: c.person.image?.medium || c.person.image?.original || null,
      });
      if (cast.length >= 16) break;
    }
  } else if (extraMeta?.cast) {
    extraMeta.cast.slice(0, 12).forEach((name, idx) => {
      cast.push({ id: `cm-${idx}-${name}`, name, photo: null });
    });
  }

  const trailerKey =
    extraMeta?.trailerStreams?.[0]?.ytId ||
    extraMeta?.trailers?.find((t) => t.source)?.source ||
    item.trailerKey;

  const ratingNum = extraMeta?.imdbRating ? parseFloat(extraMeta.imdbRating) : NaN;
  const finalRating =
    tvShow?.rating?.average ||
    (Number.isFinite(ratingNum) && ratingNum > 0 ? ratingNum : null) ||
    item.rating;

  return {
    ...item,
    title: tvShow?.name || item.title,
    overview:
      stripHtml(tvShow?.summary) ||
      stripHtml(extraMeta?.description) ||
      item.overview,
    poster,
    backdrop,
    logo,
    year: tvShow?.premiered?.slice(0, 4) || item.year,
    rating: finalRating,
    runtimeMinutes: tvShow?.averageRuntime || tvShow?.runtime || item.runtimeMinutes,
    genres:
      tvShow?.genres && tvShow.genres.length > 0
        ? translateGenres(tvShow.genres)
        : item.genres,
    tvmazeId,
    imdbId,
    playId,
    trailerKey,
    network:
      tvShow?.network?.name ||
      tvShow?.webChannel?.name ||
      item.network,
    status: translateStatus(tvShow?.status) || item.status,
    language: translateLanguage(tvShow?.language) || item.language,
    country:
      tvShow?.network?.country?.name ||
      tvShow?.webChannel?.country?.name ||
      extraMeta?.country,
    premiered: tvShow?.premiered || item.year,
    ended: tvShow?.ended || undefined,
    seasons,
    cast,
    directors: extraMeta?.director ?? [],
    related: [],
  };
}

async function loadAnimeDetail(item: MediaItem): Promise<MediaDetail> {
  const anilistId = item.anilistId!;
  const query = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        format
        status
        episodes
        duration
        seasonYear
        startDate { year }
        averageScore
        popularity
        genres
        description(asHtml: false)
        bannerImage
        coverImage { extraLarge large color }
        title { english romaji native }
        trailer { id site }
        studios(isMain: true) { nodes { name } }
        characters(sort: [ROLE, RELEVANCE], perPage: 12) {
          edges {
            role
            node {
              id
              name { full }
              image { large medium }
            }
          }
        }
      }
    }
  `;

  interface AniZipPayload {
    mappings?: {
      themoviedb_id?: number;
      imdb_id?: string;
      type?: string;
    };
    episodes?: Record<
      string,
      {
        seasonNumber?: number;
        episodeNumber?: number;
        episode?: string;
        title?: { en?: string; 'x-jat'?: string };
        summary?: string;
        overview?: string;
        image?: string;
        runtime?: number;
        length?: number;
        airdate?: string;
      }
    >;
  }

  const [aniRes, zipRes] = await Promise.allSettled([
    fetchJson<{ data?: { Media?: AniListMedia } }>(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { id: anilistId } }),
    }),
    fetchJson<AniZipPayload>(`${ANIZIP_URL}?anilist_id=${anilistId}`),
  ]);

  const media = aniRes.status === 'fulfilled' ? aniRes.value.data?.Media : undefined;
  const mapped = media ? mapAniListMedia(media) : item;
  const zip = zipRes.status === 'fulfilled' ? zipRes.value : undefined;

  const playId = zip?.mappings?.themoviedb_id || item.playId;
  const imdbId = zip?.mappings?.imdb_id || item.imdbId;
  const isMovie = mapped.isFeatureFilm || zip?.mappings?.type === 'MOVIE';

  // Persist AniList mapping into cache
  if (playId) {
    const cache = readIdCache();
    cache.anilist[String(anilistId)] = { id: playId, isMovie };
    if (imdbId) cache.imdb[imdbId] = playId;
    writeIdCache(cache);
  }

  let episodes: EpisodeItem[] = [];
  if (!isMovie && zip?.episodes) {
    for (const [key, ep] of Object.entries(zip.episodes)) {
      if (!/^\d+$/.test(key)) continue;
      const num = ep.episodeNumber ?? parseInt(key, 10);
      const season = ep.seasonNumber && ep.seasonNumber > 0 ? ep.seasonNumber : 1;
      if (!Number.isFinite(num) || num <= 0) continue;
      episodes.push({
        id: `an-${anilistId}-s${season}e${num}`,
        season,
        number: num,
        title: ep.title?.en || ep.title?.['x-jat'] || `الحلقة ${num}`,
        overview: stripHtml(ep.overview || ep.summary),
        still: ep.image || mapped.backdrop || mapped.poster,
        runtimeMinutes: ep.runtime || ep.length || mapped.runtimeMinutes || 24,
        airdate: ep.airdate,
      });
    }
  }

  // Fallback synthetic episode sequence if total episode count is known
  if (!isMovie && episodes.length === 0) {
    const total = Math.min(mapped.episodeCount || 12, 50);
    episodes = Array.from({ length: total }, (_, idx) => ({
      id: `an-${anilistId}-e${idx + 1}`,
      season: 1,
      number: idx + 1,
      title: `الحلقة ${idx + 1}`,
      overview: '',
      still: mapped.backdrop || mapped.poster,
      runtimeMinutes: mapped.runtimeMinutes || 24,
    }));
  }

  const cast: CastMember[] = (media?.characters?.edges ?? [])
    .filter((e) => e.node?.name?.full)
    .map((e) => ({
      id: `ch-${e.node!.id}`,
      name: e.node!.name!.full!,
      role: e.role === 'MAIN' ? 'شخصية رئيسية' : 'شخصية مساعدة',
      photo: e.node!.image?.large || e.node!.image?.medium || null,
    }));

  return {
    ...item,
    ...mapped,
    isFeatureFilm: isMovie,
    uid: item.uid,
    playId,
    imdbId,
    seasons: isMovie ? [] : groupEpisodesBySeason(episodes),
    cast,
    directors: mapped.network ? [mapped.network] : [],
    country: 'اليابان',
    premiered: mapped.year,
    related: [],
  };
}

/* ───────────────────────── Silent ID Resolver ───────────────────────── */

export async function resolvePlayableTarget(
  item: MediaItem
): Promise<{ playId: number; isMovie: boolean } | null> {
  if (typeof item.playId === 'number' && item.playId > 0) {
    return { playId: item.playId, isMovie: item.isFeatureFilm };
  }

  const cache = readIdCache();

  // 1. Anime via AniZip
  if (item.anilistId) {
    const hit = cache.anilist[String(item.anilistId)];
    if (hit) return { playId: hit.id, isMovie: hit.isMovie };
    try {
      const zip = await fetchJson<{
        mappings?: { themoviedb_id?: number; type?: string; imdb_id?: string };
      }>(`${ANIZIP_URL}?anilist_id=${item.anilistId}`);
      const id = zip.mappings?.themoviedb_id;
      if (typeof id === 'number' && id > 0) {
        const isMovie = item.isFeatureFilm || zip.mappings?.type === 'MOVIE';
        cache.anilist[String(item.anilistId)] = { id, isMovie };
        writeIdCache(cache);
        return { playId: id, isMovie };
      }
    } catch {
      // continue to fallback
    }
  }

  // 2. Discover IMDb ID via TVmaze if needed
  let imdbId = item.imdbId;
  if (!imdbId && item.tvmazeId) {
    try {
      const show = await fetchJson<TVMazeShow>(`${TVMAZE_BASE}/shows/${item.tvmazeId}`);
      imdbId = show.externals?.imdb || undefined;
    } catch {
      // ignore
    }
  }

  if (!imdbId) return null;

  // 3. Static instant lookup
  if (KNOWN_PLAY_IDS[imdbId]) {
    return { playId: KNOWN_PLAY_IDS[imdbId], isMovie: item.isFeatureFilm };
  }

  // 4. Local cache
  if (cache.imdb[imdbId]) {
    return { playId: cache.imdb[imdbId], isMovie: item.isFeatureFilm };
  }

  // 5. Cinemeta meta lookup (fast CDN, CORS *)
  try {
    const segment = item.isFeatureFilm ? 'movie' : 'series';
    const meta = await fetchJson<{ meta?: CinemetaMeta }>(
      `${CINEMETA_BASE}/meta/${segment}/${encodeURIComponent(imdbId)}.json`
    );
    const id = meta.meta?.moviedb_id;
    if (typeof id === 'number' && id > 0) {
      cache.imdb[imdbId] = id;
      writeIdCache(cache);
      return { playId: id, isMovie: item.isFeatureFilm };
    }
  } catch {
    // continue to Wikidata SPARQL
  }

  // 6. Wikidata SPARQL lookup (IMDb P345 -> Movie P4947 / TV P4983)
  try {
    const prop = item.isFeatureFilm ? 'P4947' : 'P4983';
    const sparql = `SELECT ?t WHERE { ?i wdt:P345 "${imdbId.replace(/[^a-zA-Z0-9]/g, '')}" . ?i wdt:${prop} ?t . } LIMIT 1`;
    const url = `${WIKIDATA_SPARQL}?format=json&query=${encodeURIComponent(sparql)}`;
    const wd = await fetchJson<{
      results?: { bindings?: Array<{ t?: { value?: string } }> };
    }>(url, { headers: { Accept: 'application/sparql-results+json' } });
    const raw = wd.results?.bindings?.[0]?.t?.value;
    const parsed = raw ? parseInt(raw, 10) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) {
      cache.imdb[imdbId] = parsed;
      writeIdCache(cache);
      return { playId: parsed, isMovie: item.isFeatureFilm };
    }
  } catch {
    // ignore
  }

  return null;
}

/* ───────────────────────── Curated Fallback Pool ───────────────────────── */

export const CURATED_FALLBACK_MOVIES: MediaItem[] = [
  {
    uid: 'mv-tt15239678',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Dune: Part Two',
    overview:
      'يتحد بول أتريدس مع تشاني والفريمن في رحلة مصيرية للانتقام ممن دمّروا عائلته، وسط صراع يهدد مستقبل الكون.',
    poster: 'https://images.metahub.space/poster/medium/tt15239678/img',
    backdrop: 'https://images.metahub.space/background/large/tt15239678/img',
    logo: 'https://images.metahub.space/logo/medium/tt15239678/img',
    year: '2024',
    rating: 8.5,
    runtimeMinutes: 166,
    genres: ['خيال علمي', 'مغامرة', 'دراما'],
    imdbId: 'tt15239678',
    playId: 693134,
    trailerKey: 'Way9Dexny3w',
  },
  {
    uid: 'mv-tt0816692',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Interstellar',
    overview:
      'ينطلق فريق من المستكشفين عبر ثقب دودي في الفضاء العميق بحثاً عن كوكب بديل يضمن بقاء البشرية.',
    poster: 'https://images.metahub.space/poster/medium/tt0816692/img',
    backdrop: 'https://images.metahub.space/background/large/tt0816692/img',
    logo: 'https://images.metahub.space/logo/medium/tt0816692/img',
    year: '2014',
    rating: 8.7,
    runtimeMinutes: 169,
    genres: ['خيال علمي', 'دراما', 'مغامرة'],
    imdbId: 'tt0816692',
    playId: 157336,
    trailerKey: 'zSWdZVtXT7E',
  },
  {
    uid: 'mv-tt15398776',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Oppenheimer',
    overview:
      'القصة الملحمية لعالم الفيزياء جاي روبرت أوبنهايمر ودوره المحوري في لحظة غيّرت مسار التاريخ الحديث.',
    poster: 'https://images.metahub.space/poster/medium/tt15398776/img',
    backdrop: 'https://images.metahub.space/background/large/tt15398776/img',
    logo: 'https://images.metahub.space/logo/medium/tt15398776/img',
    year: '2023',
    rating: 8.3,
    runtimeMinutes: 180,
    genres: ['دراما', 'تاريخي', 'سيرة ذاتية'],
    imdbId: 'tt15398776',
    playId: 872585,
    trailerKey: 'uYPbbksJxIg',
  },
  {
    uid: 'mv-tt1375666',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Inception',
    overview:
      'لص محترف يسرق الأسرار من أعماق العقل الباطن أثناء الحلم يُكلَّف بمهمة شبه مستحيلة: زرع فكرة جديدة.',
    poster: 'https://images.metahub.space/poster/medium/tt1375666/img',
    backdrop: 'https://images.metahub.space/background/large/tt1375666/img',
    logo: 'https://images.metahub.space/logo/medium/tt1375666/img',
    year: '2010',
    rating: 8.8,
    runtimeMinutes: 148,
    genres: ['أكشن', 'خيال علمي', 'إثارة'],
    imdbId: 'tt1375666',
    playId: 27205,
    trailerKey: 'YoHD9XEInc0',
  },
  {
    uid: 'mv-tt0468569',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'The Dark Knight',
    overview:
      'عندما ينشر الجوكر الفوضى في شوارع غوثام، يواجه باتمان أصعب اختبار نفسي وأخلاقي في مسيرته.',
    poster: 'https://images.metahub.space/poster/medium/tt0468569/img',
    backdrop: 'https://images.metahub.space/background/large/tt0468569/img',
    logo: 'https://images.metahub.space/logo/medium/tt0468569/img',
    year: '2008',
    rating: 9.0,
    runtimeMinutes: 152,
    genres: ['أكشن', 'جريمة', 'دراما'],
    imdbId: 'tt0468569',
    playId: 155,
    trailerKey: 'EXeTwQWrcwY',
  },
  {
    uid: 'mv-tt1877830',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'The Batman',
    overview:
      'في عامه الثاني لمكافحة الجريمة، يكشف باتمان شبكة فساد عميقة في غوثام أثناء مطاردته لقاتل غامض.',
    poster: 'https://images.metahub.space/poster/medium/tt1877830/img',
    backdrop: 'https://images.metahub.space/background/large/tt1877830/img',
    logo: 'https://images.metahub.space/logo/medium/tt1877830/img',
    year: '2022',
    rating: 7.8,
    runtimeMinutes: 176,
    genres: ['جريمة', 'غموض', 'أكشن'],
    imdbId: 'tt1877830',
    playId: 414906,
    trailerKey: 'mqqft2x_Aa4',
  },
];
