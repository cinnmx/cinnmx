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
const HOME_SNAP_KEY = 'cinema_plus_home_snap_v2';
const LIST_SNAP_PREFIX = 'cinema_plus_list_v2_';
const SNAP_TTL_MS = 20 * 60 * 1000;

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

function readSnap<T>(key: string, maxAgeMs = SNAP_TTL_MS): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts?: number; data?: T };
    if (!parsed || typeof parsed.ts !== 'number' || !parsed.data) return null;
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (!isOffline && Date.now() - parsed.ts > maxAgeMs) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

function writeSnap<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore storage quota errors
  }
}

const inFlightJson = new Map<string, Promise<unknown>>();

async function fetchJson<T>(url: string, init?: RequestInit, timeoutMs = 4500): Promise<T> {
  const dedupeKey = !init || !init.method || init.method === 'GET' ? `GET:${url}` : null;
  if (dedupeKey && inFlightJson.has(dedupeKey)) {
    return inFlightJson.get(dedupeKey) as Promise<T>;
  }

  const exec = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as T;
    } finally {
      window.clearTimeout(timer);
      if (dedupeKey) inFlightJson.delete(dedupeKey);
    }
  })();

  if (dedupeKey) {
    inFlightJson.set(dedupeKey, exec);
  }
  return exec;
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

let latestTVMazeCache: MediaItem[] | null = null;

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

export async function fetchLatestTVMazeShows(): Promise<MediaItem[]> {
  if (latestTVMazeCache) return latestTVMazeCache;
  const snap = readSnap<MediaItem[]>(`${LIST_SNAP_PREFIX}latest_tv`);
  if (snap && snap.length > 0) {
    latestTVMazeCache = snap;
    return snap;
  }
  try {
    const [webRes, tvRes] = await Promise.allSettled([
      fetchJson<Array<{ _embedded?: { show?: TVMazeShow }; show?: TVMazeShow }>>(
        `${TVMAZE_BASE}/schedule/web`
      ),
      fetchJson<Array<{ show?: TVMazeShow }>>(`${TVMAZE_BASE}/schedule`),
    ]);

    type ScheduleEntry = { _embedded?: { show?: TVMazeShow }; show?: TVMazeShow };
    const rawEntries: ScheduleEntry[] = [
      ...(webRes.status === 'fulfilled' ? webRes.value : []),
      ...(tvRes.status === 'fulfilled' ? tvRes.value : []),
    ];

    const seen = new Set<number>();
    const items: MediaItem[] = [];
    for (const entry of rawEntries) {
      const show = entry._embedded?.show || entry.show;
      if (!show || seen.has(show.id)) continue;
      if (!show.image?.medium && !show.image?.original) continue;
      if (show.language && show.language !== 'English' && show.language !== 'Japanese' && show.language !== 'Korean' && show.language !== 'Spanish' && show.language !== 'Arabic') {
        continue;
      }
      seen.add(show.id);
      items.push(mapTVMazeShow(show));
    }

    items.sort((a, b) => {
      const ya = parseInt(a.year || '0', 10);
      const yb = parseInt(b.year || '0', 10);
      const recentBoostA = ya >= 2023 ? 35 : ya >= 2020 ? 15 : 0;
      const recentBoostB = yb >= 2023 ? 35 : yb >= 2020 ? 15 : 0;
      const scoreA = (a.popularity ?? 0) + recentBoostA + (a.rating ?? 0) * 2;
      const scoreB = (b.popularity ?? 0) + recentBoostB + (b.rating ?? 0) * 2;
      return scoreB - scoreA;
    });

    latestTVMazeCache = items.slice(0, 48);
    if (latestTVMazeCache.length > 0) {
      writeSnap(`${LIST_SNAP_PREFIX}latest_tv`, latestTVMazeCache);
    }
    return latestTVMazeCache;
  } catch {
    return [];
  }
}

let arabicCatalogCache: MediaItem[] | null = null;
let asianCatalogCache: MediaItem[] | null = null;
let arabicAnimeCache: MediaItem[] | null = null;

interface YtsMovieRaw {
  id: number;
  imdb_code?: string;
  title?: string;
  year?: number;
  rating?: number;
  runtime?: number;
  genres?: string[];
  summary?: string;
  large_cover_image?: string;
  medium_cover_image?: string;
  background_image_original?: string;
}

function mapYtsMovie(m: YtsMovieRaw): MediaItem {
  const imdb = m.imdb_code && m.imdb_code.startsWith('tt') ? m.imdb_code : undefined;
  const poster =
    m.large_cover_image ||
    m.medium_cover_image ||
    (imdb ? upgradeMetahubPoster(undefined, imdb) : null);
  const backdrop =
    m.background_image_original ||
    (imdb ? upgradeMetahubBackdrop(undefined, imdb) : null) ||
    poster;
  return {
    uid: `mv-${imdb || `yts-${m.id}`}`,
    kind: 'movie',
    isFeatureFilm: true,
    title: m.title || 'Movie',
    overview: stripHtml(m.summary) || 'فيلم سينمائي متاح للمشاهدة والتحميل بجودة عالية.',
    poster,
    backdrop,
    logo: imdb ? `https://images.metahub.space/logo/medium/${imdb}/img` : null,
    year: m.year ? String(m.year) : '',
    rating: typeof m.rating === 'number' && m.rating > 0 ? m.rating : null,
    runtimeMinutes: typeof m.runtime === 'number' && m.runtime > 0 ? m.runtime : null,
    genres: translateGenres(m.genres ?? ['Action', 'Drama']),
    imdbId: imdb,
    playId: imdb ? KNOWN_PLAY_IDS[imdb] : undefined,
    regionTag: 'global',
    popularity: 78,
  };
}

export async function fetchTopMovies(): Promise<MediaItem[]> {
  if (moviesCache) return moviesCache;
  const snap = readSnap<MediaItem[]>(`${LIST_SNAP_PREFIX}movies_v3`);
  if (snap && snap.length > 0) {
    moviesCache = snap;
    return snap;
  }
  try {
    const serverRes = await fetchJson<{
      metas?: CinemetaMeta[];
      yts?: YtsMovieRaw[];
      arabicMovies?: MediaItem[];
    }>('/api/catalog/movies', undefined, 7500);

    const cmItems = (serverRes.metas ?? [])
      .filter((m) => m.name && (m.imdb_id || m.id?.startsWith('tt')))
      .map(mapCinemetaMovie);
    const ytsItems = (serverRes.yts ?? [])
      .filter((m) => m.title)
      .map(mapYtsMovie);
    const arMovies = serverRes.arabicMovies ?? [];

    const combined = dedupeByImdbOrTitle([
      ...CURATED_FALLBACK_MOVIES,
      ...cmItems,
      ...ytsItems,
      ...arMovies,
    ]);
    moviesCache = combined;
    if (combined.length > 0) writeSnap(`${LIST_SNAP_PREFIX}movies_v3`, combined.slice(0, 120));
    return combined;
  } catch {
    try {
      const data = await fetchJson<{ metas?: CinemetaMeta[] }>(CINEMETA_TOP_MOVIES);
      const items = dedupeByImdbOrTitle([
        ...CURATED_FALLBACK_MOVIES,
        ...(data.metas ?? [])
          .filter((m) => m.name && (m.imdb_id || m.id?.startsWith('tt')))
          .map(mapCinemetaMovie),
      ]);
      moviesCache = items;
      if (items.length > 0) writeSnap(`${LIST_SNAP_PREFIX}movies_v3`, items.slice(0, 100));
      return items;
    } catch {
      return CURATED_FALLBACK_MOVIES;
    }
  }
}

export async function fetchArabicCatalog(): Promise<MediaItem[]> {
  if (arabicCatalogCache) return arabicCatalogCache;
  const snap = readSnap<MediaItem[]>(`${LIST_SNAP_PREFIX}arabic_v1`);
  if (snap && snap.length > 0) {
    arabicCatalogCache = snap;
    return snap;
  }
  try {
    const res = await fetchJson<{ items?: MediaItem[] }>('/api/catalog/arabic', undefined, 8000);
    const list = (res.items ?? []).map((item) => ({
      ...item,
      regionTag: item.regionTag ?? ('arabic' as const),
    }));
    arabicCatalogCache = list;
    if (list.length > 0) writeSnap(`${LIST_SNAP_PREFIX}arabic_v1`, list.slice(0, 80));
    return list;
  } catch {
    return [];
  }
}

export async function fetchAsianCatalog(): Promise<MediaItem[]> {
  if (asianCatalogCache) return asianCatalogCache;
  const snap = readSnap<MediaItem[]>(`${LIST_SNAP_PREFIX}asian_v1`);
  if (snap && snap.length > 0) {
    asianCatalogCache = snap;
    return snap;
  }
  try {
    const res = await fetchJson<{ items?: MediaItem[] }>('/api/catalog/asian', undefined, 8000);
    const list = (res.items ?? []).map((item) => ({
      ...item,
      regionTag: item.regionTag ?? ('asian' as const),
    }));
    asianCatalogCache = list;
    if (list.length > 0) writeSnap(`${LIST_SNAP_PREFIX}asian_v1`, list.slice(0, 80));
    return list;
  } catch {
    return [];
  }
}

export async function fetchArabicAnimeSupplement(): Promise<MediaItem[]> {
  if (arabicAnimeCache) return arabicAnimeCache;
  const snap = readSnap<MediaItem[]>(`${LIST_SNAP_PREFIX}ar_anime_v1`);
  if (snap && snap.length > 0) {
    arabicAnimeCache = snap;
    return snap;
  }
  try {
    const res = await fetchJson<{
      arabicAnime?: MediaItem[];
      kitsuMetas?: CinemetaMeta[];
    }>('/api/catalog/anime', undefined, 8000);
    const kitsuItems: MediaItem[] = (res.kitsuMetas ?? [])
      .filter((k) => k.name)
      .slice(0, 20)
      .map((k) => ({
        uid: `kit-${k.id}`,
        kind: 'anime',
        isFeatureFilm: false,
        title: k.name,
        overview: stripHtml(k.description) || 'عمل أنمي حديث مترجم متاح للمشاهدة.',
        poster: k.poster || null,
        backdrop: k.background || k.poster || null,
        year: (k.year || k.releaseInfo || '2025').slice(0, 4),
        rating: k.imdbRating ? parseFloat(k.imdbRating) || 8.0 : 8.0,
        runtimeMinutes: 24,
        genres: translateGenres(k.genres ?? ['Anime', 'Action']),
        imdbId: k.imdb_id || (k.id?.startsWith('tt') ? k.id : undefined),
        regionTag: 'anime',
        language: 'اليابانية',
        popularity: 85,
      }));
    const list = [...(res.arabicAnime ?? []), ...kitsuItems];
    arabicAnimeCache = list;
    if (list.length > 0) writeSnap(`${LIST_SNAP_PREFIX}ar_anime_v1`, list.slice(0, 60));
    return list;
  } catch {
    return [];
  }
}

export async function fetchTrendingSeries(): Promise<MediaItem[]> {
  if (trendingSeriesCache) return trendingSeriesCache;
  const snap = readSnap<MediaItem[]>(`${LIST_SNAP_PREFIX}series`);
  if (snap && snap.length > 0) {
    trendingSeriesCache = snap;
    return snap;
  }
  try {
    const data = await fetchJson<{ metas?: CinemetaMeta[] }>(CINEMETA_TOP_SERIES);
    const items = (data.metas ?? [])
      .filter((m) => m.name && (m.imdb_id || m.id?.startsWith('tt')))
      .map(mapCinemetaSeries);
    trendingSeriesCache = items;
    if (items.length > 0) writeSnap(`${LIST_SNAP_PREFIX}series`, items.slice(0, 80));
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
  const snapKey = `${LIST_SNAP_PREFIX}anime_${sort}`;
  const snap = readSnap<MediaItem[]>(snapKey);
  if (snap && snap.length > 0) {
    if (sort === 'TRENDING_DESC') animeTrendingCache = snap;
    if (sort === 'SCORE_DESC') animeTopCache = snap;
    return snap;
  }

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
    if (list.length > 0) writeSnap(snapKey, list);
    return list;
  } catch {
    return [];
  }
}

export interface HomeCatalogData {
  heroItems: MediaItem[];
  trendingNow: MediaItem[];
  topTen: MediaItem[];
  arabicWorks: MediaItem[];
  asianDramas: MediaItem[];
  winterPicks: MediaItem[];
  featuredSeries: MediaItem[];
  latestMovies: MediaItem[];
  spotlightItem: MediaItem | null;
  animeSpotlight: MediaItem[];
  topRatedSeries: MediaItem[];
  acclaimedMovies: MediaItem[];
  allPool: MediaItem[];
}

function recencyWeight(item: MediaItem): number {
  const y = parseInt(item.year || '0', 10);
  const yearScore = y >= 2025 ? 40 : y === 2024 ? 32 : y === 2023 ? 22 : y >= 2020 ? 10 : 0;
  return yearScore + (item.rating ?? 6.5) * 3 + Math.min(20, (item.popularity ?? 0) * 0.15);
}

/**
 * Synchronous 0ms Home catalog hydration: returns cached snapshot if available,
 * otherwise constructs an instant curated catalog so first paint never stalls.
 */
export function getInstantHomeCatalog(): HomeCatalogData {
  const snap = readSnap<HomeCatalogData>(HOME_SNAP_KEY, 24 * 60 * 60 * 1000);
  if (snap && snap.heroItems && snap.heroItems.length > 0) {
    return {
      ...snap,
      arabicWorks: snap.arabicWorks ?? [],
      asianDramas: snap.asianDramas ?? [],
      winterPicks: snap.winterPicks && snap.winterPicks.length > 0 ? snap.winterPicks : CURATED_WINTER_ITEMS,
    };
  }

  const series = CURATED_LATEST_SERIES;
  const movies = CURATED_FALLBACK_MOVIES;
  const heroItems = [CURATED_WINTER_ITEMS[0], series[0], movies[0], CURATED_WINTER_ITEMS[3], series[1], movies[1]].filter(Boolean);
  const trendingNow: MediaItem[] = [];
  for (let i = 0; i < Math.max(series.length, movies.length); i++) {
    if (series[i]) trendingNow.push(series[i]);
    if (movies[i]) trendingNow.push(movies[i]);
  }
  const topTen = [...series.slice(0, 6), ...movies.slice(0, 4)]
    .sort((a, b) => recencyWeight(b) - recencyWeight(a))
    .slice(0, 10);

  return {
    heroItems,
    trendingNow,
    topTen,
    arabicWorks: [],
    asianDramas: [],
    winterPicks: CURATED_WINTER_ITEMS,
    featuredSeries: series,
    latestMovies: movies,
    spotlightItem: CURATED_WINTER_ITEMS[2] ?? series[3] ?? series[0] ?? movies[0] ?? null,
    animeSpotlight: [],
    topRatedSeries: [...series].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)),
    acclaimedMovies: [...movies].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)),
    allPool: [...CURATED_WINTER_ITEMS, ...series, ...movies],
  };
}

let homeCatalogInFlight: Promise<HomeCatalogData> | null = null;

export async function loadHomeCatalog(): Promise<HomeCatalogData> {
  if (homeCatalogInFlight) return homeCatalogInFlight;

  homeCatalogInFlight = (async () => {
    const [latestTv, topMovies, topSeries, animeTrending, arabicRes, asianRes, arabicAnimeRes] =
      await Promise.allSettled([
        fetchLatestTVMazeShows(),
        fetchTopMovies(),
        fetchTrendingSeries(),
        fetchAnimeCatalog('TRENDING_DESC', 24),
        fetchArabicCatalog(),
        fetchAsianCatalog(),
        fetchArabicAnimeSupplement(),
      ]);

    const liveRecentSeries = latestTv.status === 'fulfilled' ? latestTv.value : [];
    const moviesRaw =
      topMovies.status === 'fulfilled' && topMovies.value.length > 0
        ? topMovies.value
        : CURATED_FALLBACK_MOVIES;
    const hotSeriesRaw = topSeries.status === 'fulfilled' ? topSeries.value : [];
    const animeAniList = animeTrending.status === 'fulfilled' ? animeTrending.value : [];
    const animeExtra = arabicAnimeRes.status === 'fulfilled' ? arabicAnimeRes.value : [];
    const arabicWorks = arabicRes.status === 'fulfilled' ? arabicRes.value : [];
    const asianDramas = asianRes.status === 'fulfilled' ? asianRes.value : [];

    // Prioritize newest 2023–2026 flagship movies & series first
    const movies = dedupeByImdbOrTitle([...CURATED_FALLBACK_MOVIES.slice(0, 3), ...moviesRaw]).sort(
      (a, b) => {
        const ya = parseInt(a.year || '0', 10);
        const yb = parseInt(b.year || '0', 10);
        const aModern = ya >= 2023 ? 1 : 0;
        const bModern = yb >= 2023 ? 1 : 0;
        if (aModern !== bModern) return bModern - aModern;
        return recencyWeight(b) - recencyWeight(a);
      }
    );

    const combinedSeries = dedupeByImdbOrTitle([
      ...CURATED_LATEST_SERIES,
      ...hotSeriesRaw,
      ...liveRecentSeries,
    ]);

    const heroSeries = combinedSeries
      .filter((s) => s.imdbId && (s.rating ?? 0) >= 7.6 && s.overview.length > 40)
      .sort((a, b) => recencyWeight(b) - recencyWeight(a))
      .slice(0, 4);
    const heroMovies = movies
      .filter((m) => m.imdbId && (m.rating ?? 0) >= 7.2 && m.overview.length > 40)
      .slice(0, 3);

    const heroInterleaved: MediaItem[] = [];
    for (let i = 0; i < 3; i++) {
      if (heroSeries[i]) heroInterleaved.push(heroSeries[i]);
      if (heroMovies[i]) heroInterleaved.push(heroMovies[i]);
    }
    const heroItems =
      heroInterleaved.length >= 3
        ? heroInterleaved
        : [...CURATED_LATEST_SERIES.slice(0, 3), ...CURATED_FALLBACK_MOVIES.slice(0, 3)];

    const trendingNow: MediaItem[] = [];
    const seenTrend = new Set<string>();
    const maxLen = Math.max(combinedSeries.length, movies.length);
    for (let i = 0; i < maxLen && trendingNow.length < 18; i++) {
      const s = combinedSeries[i];
      const m = movies[i];
      if (s && s.imdbId && !seenTrend.has(s.uid)) {
        seenTrend.add(s.uid);
        trendingNow.push(s);
      }
      if (m && m.imdbId && !seenTrend.has(m.uid)) {
        seenTrend.add(m.uid);
        trendingNow.push(m);
      }
    }

    const topTenPool = [...CURATED_LATEST_SERIES, ...movies.slice(0, 14), ...hotSeriesRaw.slice(0, 14)]
      .filter((x) => (x.rating ?? 0) >= 7.2 && x.poster)
      .sort((a, b) => recencyWeight(b) - recencyWeight(a));
    const topTen = dedupeByImdbOrTitle(topTenPool).slice(0, 10);

    const featuredSeries = dedupeByImdbOrTitle([
      ...CURATED_LATEST_SERIES,
      ...liveRecentSeries.filter((s) => s.kind === 'series' && s.poster),
      ...hotSeriesRaw,
    ]).slice(0, 22);

    const topRatedSeries = dedupeByImdbOrTitle([
      ...CURATED_LATEST_SERIES,
      ...hotSeriesRaw,
    ])
      .filter((s) => s.kind === 'series' && (s.rating ?? 0) >= 8.0 && s.poster)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      .slice(0, 20);

    const latestMovies = movies.slice(0, 22);
    const acclaimedMovies = [...moviesRaw, ...CURATED_FALLBACK_MOVIES]
      .filter((m) => (m.rating ?? 0) >= 7.6)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    const uniqueAcclaimed = dedupeByImdbOrTitle(acclaimedMovies).slice(0, 20);

    const heroIds = new Set(heroItems.slice(0, 4).map((h) => h.uid));
    const spotlightItem =
      CURATED_LATEST_SERIES.find((s) => !heroIds.has(s.uid)) ||
      combinedSeries.find((s) => !heroIds.has(s.uid) && (s.rating ?? 0) >= 8.0 && s.imdbId) ||
      movies.find((m) => !heroIds.has(m.uid) && (m.rating ?? 0) >= 7.8 && m.imdbId) ||
      CURATED_FALLBACK_MOVIES[0];

    const mergedAnime = dedupeByImdbOrTitle([...animeAniList, ...animeExtra]);

    const allPool = dedupeByImdbOrTitle([
      ...CURATED_WINTER_ITEMS,
      ...heroItems,
      ...arabicWorks,
      ...asianDramas,
      ...CURATED_LATEST_SERIES,
      ...liveRecentSeries,
      ...hotSeriesRaw,
      ...movies,
      ...mergedAnime,
    ]);

    const result: HomeCatalogData = {
      heroItems,
      trendingNow: trendingNow.length > 0 ? trendingNow : featuredSeries.slice(0, 14),
      topTen: topTen.length > 0 ? topTen : featuredSeries.slice(0, 10),
      arabicWorks: arabicWorks.slice(0, 24),
      asianDramas: asianDramas.slice(0, 24),
      winterPicks: CURATED_WINTER_ITEMS,
      featuredSeries: featuredSeries.length > 0 ? featuredSeries : hotSeriesRaw.slice(0, 20),
      latestMovies,
      spotlightItem,
      animeSpotlight: mergedAnime.slice(0, 20),
      topRatedSeries: topRatedSeries.length > 0 ? topRatedSeries : hotSeriesRaw.slice(0, 18),
      acclaimedMovies: uniqueAcclaimed.length > 0 ? uniqueAcclaimed : CURATED_FALLBACK_MOVIES,
      allPool,
    };

    writeSnap(HOME_SNAP_KEY, result);
    return result;
  })().finally(() => {
    homeCatalogInFlight = null;
  });

  return homeCatalogInFlight;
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

  const [arSearchRes, tvRes, movieRes, animeRes] = await Promise.allSettled([
    fetchJson<{ items?: MediaItem[] }>(`/api/search?q=${encodeURIComponent(rawQuery)}`, undefined, 6500),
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

  const arabicResults =
    arSearchRes.status === 'fulfilled' ? (arSearchRes.value.items ?? []).slice(0, 18) : [];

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

  // Interleave prioritizing exact/prefix matches first, keeping Arabic results prominent for Arabic queries
  const isArabicQuery = /[\u0600-\u06FF]/.test(rawQuery);
  const lowerQ = query.toLowerCase();
  const combined = dedupeByImdbOrTitle(
    isArabicQuery ? [...arabicResults, ...movies, ...shows, ...anime] : [...movies, ...shows, ...anime, ...arabicResults]
  );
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

const detailInFlight = new Map<string, Promise<MediaDetail>>();

export async function fetchMediaDetail(
  item: MediaItem,
  pool: MediaItem[] = []
): Promise<MediaDetail> {
  const cached = detailCache.get(item.uid);
  if (cached) return cached;

  const existingReq = detailInFlight.get(item.uid);
  if (existingReq) return existingReq;

  const exec = (async () => {
    let detail: MediaDetail;

    const isArabicOrAsian =
      Boolean(item.arabicUrl || item.elcinemaId) ||
      item.regionTag === 'arabic' ||
      item.regionTag === 'asian' ||
      item.regionTag === 'turkish' ||
      item.uid.startsWith('elc-') ||
      item.uid.startsWith('ar-') ||
      item.uid.startsWith('as-') ||
      item.uid.startsWith('a4-');

    if (isArabicOrAsian) {
      detail = await loadArabicOrAsianDetail(item);
    } else if (item.kind === 'movie') {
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
  })().finally(() => {
    detailInFlight.delete(item.uid);
  });

  detailInFlight.set(item.uid, exec);
  return exec;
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

  // Only fetch Cinemeta if we discovered an imdbId from TVmaze that wasn't already fetched
  let extraMeta = cinemeta;
  if (!extraMeta && imdbId && imdbId !== item.imdbId) {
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

async function loadArabicOrAsianDetail(item: MediaItem): Promise<MediaDetail> {
  const qs = new URLSearchParams();
  if (item.arabicUrl) qs.set('url', item.arabicUrl);
  if (item.elcinemaId) qs.set('elcId', item.elcinemaId);
  if (item.title) qs.set('title', item.title);

  try {
    const res = await fetchJson<{
      elcinema?: {
        title?: string;
        overview?: string;
        poster?: string;
        genres?: string[];
        year?: string;
        cast?: CastMember[];
      } | null;
      resolvedUrl?: string;
      episodes?: Array<{
        id: string;
        season: number;
        number: number;
        title: string;
        arabicEpisodeUrl: string;
      }>;
    }>(`/api/detail/arabic?${qs.toString()}`, undefined, 9000);

    const elc = res.elcinema;
    const poster = elc?.poster || item.poster;
    const backdrop = item.backdrop || elc?.poster || item.poster;
    const epItems: EpisodeItem[] = (res.episodes ?? []).map((ep) => ({
      id: ep.id,
      season: ep.season,
      number: ep.number,
      title: ep.title,
      overview: '',
      still: backdrop,
      runtimeMinutes: item.runtimeMinutes || 45,
      arabicEpisodeUrl: ep.arabicEpisodeUrl,
    }));

    return {
      ...item,
      title: elc?.title || item.title,
      overview: elc?.overview || item.overview,
      poster,
      backdrop,
      year: elc?.year || item.year,
      genres: elc?.genres && elc.genres.length > 0 ? elc.genres : item.genres,
      arabicUrl: res.resolvedUrl || item.arabicUrl,
      seasons: item.isFeatureFilm ? [] : groupEpisodesBySeason(epItems),
      cast: elc?.cast ?? [],
      directors: [],
      country: item.regionTag === 'asian' ? 'كوريا / آسيا' : 'العالم العربي',
      premiered: elc?.year || item.year,
      related: [],
    };
  } catch {
    return {
      ...item,
      seasons: [],
      cast: [],
      directors: [],
      related: [],
    };
  }
}

/* ───────────────────────── Silent ID Resolver ───────────────────────── */

export async function resolvePlayableTarget(
  item: MediaItem
): Promise<{ playId: number; isMovie: boolean; imdbId?: string; arabicUrl?: string } | null> {
  if (
    item.arabicUrl &&
    (item.arabicUrl.includes('myseed.tv') || item.arabicUrl.includes('asia2tv.pw'))
  ) {
    return {
      playId: item.playId || 0,
      isMovie: item.isFeatureFilm,
      imdbId: item.imdbId,
      arabicUrl: item.arabicUrl,
    };
  }

  if (typeof item.playId === 'number' && item.playId > 0) {
    return { playId: item.playId, isMovie: item.isFeatureFilm, imdbId: item.imdbId };
  }

  const cache = readIdCache();

  // If anime came from Arabic catalog without anilistId, resolve AniList ID cleanly by title
  let resolvedAnilistId = item.anilistId;
  if (!resolvedAnilistId && item.kind === 'anime' && item.title) {
    try {
      const searchQ = `
        query ($search: String) {
          Media(type: ANIME, search: $search, isAdult: false) { id }
        }
      `;
      const alRes = await fetchJson<{ data?: { Media?: { id?: number } } }>(ANILIST_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: searchQ, variables: { search: item.title } }),
      });
      if (alRes.data?.Media?.id) {
        resolvedAnilistId = alRes.data.Media.id;
      }
    } catch {
      // ignore
    }
  }

  // 1. Anime via AniZip
  if (resolvedAnilistId) {
    const hit = cache.anilist[String(resolvedAnilistId)];
    if (hit) {
      return { playId: hit.id, isMovie: hit.isMovie, imdbId: item.imdbId };
    }
    try {
      const zip = await fetchJson<{
        mappings?: { themoviedb_id?: number; type?: string; imdb_id?: string };
      }>(`${ANIZIP_URL}?anilist_id=${resolvedAnilistId}`);
      const id = zip.mappings?.themoviedb_id;
      const zipImdb = zip.mappings?.imdb_id || item.imdbId;
      if (typeof id === 'number' && id > 0) {
        const isMovie = item.isFeatureFilm || zip.mappings?.type === 'MOVIE';
        cache.anilist[String(resolvedAnilistId)] = { id, isMovie };
        if (zipImdb) cache.imdb[zipImdb] = id;
        writeIdCache(cache);
        return { playId: id, isMovie, imdbId: zipImdb };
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
    return { playId: KNOWN_PLAY_IDS[imdbId], isMovie: item.isFeatureFilm, imdbId };
  }

  // 4. Local cache
  if (cache.imdb[imdbId]) {
    return { playId: cache.imdb[imdbId], isMovie: item.isFeatureFilm, imdbId };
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
      return { playId: id, isMovie: item.isFeatureFilm, imdbId };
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
      return { playId: parsed, isMovie: item.isFeatureFilm, imdbId };
    }
  } catch {
    // ignore
  }

  return null;
}

/* ───────────────────────── Deep-Link Lookup by UID ───────────────────────── */

export async function fetchMediaByUid(uid: string): Promise<MediaItem | null> {
  const clean = decodeURIComponent(uid).trim();
  if (!clean) return null;

  const curatedHit = [...CURATED_WINTER_ITEMS, ...CURATED_LATEST_SERIES, ...CURATED_FALLBACK_MOVIES].find(
    (item) => item.uid === clean
  );
  if (curatedHit) return curatedHit;

  const homeSnap = readSnap<HomeCatalogData>(HOME_SNAP_KEY, Infinity);
  const poolHit = homeSnap?.allPool?.find((i) => i.uid === clean);
  if (poolHit) return poolHit;

  if (clean.startsWith('elc-')) {
    const elcId = clean.slice(4);
    try {
      const detail = await fetchJson<{
        elcinema?: { title?: string; overview?: string; poster?: string; genres?: string[]; year?: string };
      }>(`/api/detail/arabic?elcId=${encodeURIComponent(elcId)}`);
      if (detail.elcinema?.title) {
        return {
          uid: clean,
          kind: 'series',
          isFeatureFilm: false,
          title: detail.elcinema.title,
          overview: detail.elcinema.overview || '',
          poster: detail.elcinema.poster || null,
          backdrop: detail.elcinema.poster || null,
          year: detail.elcinema.year || '2025',
          rating: 8.2,
          runtimeMinutes: 45,
          genres: detail.elcinema.genres ?? ['دراما', 'عربي'],
          elcinemaId: elcId,
          regionTag: 'arabic',
          language: 'العربية',
        };
      }
    } catch {
      return null;
    }
  }

  if (clean.startsWith('tv-')) {
    const id = parseInt(clean.slice(3), 10);
    if (!Number.isFinite(id) || id <= 0) return null;
    try {
      const show = await fetchJson<TVMazeShow>(`${TVMAZE_BASE}/shows/${id}`);
      return mapTVMazeShow(show);
    } catch {
      return null;
    }
  }

  if (clean.startsWith('mv-')) {
    const imdbId = clean.slice(3);
    if (!imdbId) return null;
    try {
      const res = await fetchJson<{ meta?: CinemetaMeta }>(
        `${CINEMETA_BASE}/meta/movie/${encodeURIComponent(imdbId)}.json`
      );
      if (res.meta) return mapCinemetaMovie(res.meta);
    } catch {
      // ignore
    }
    return null;
  }

  if (clean.startsWith('sr-')) {
    const imdbId = clean.slice(3);
    if (!imdbId) return null;
    try {
      const res = await fetchJson<{ meta?: CinemetaMeta }>(
        `${CINEMETA_BASE}/meta/series/${encodeURIComponent(imdbId)}.json`
      );
      if (res.meta) return mapCinemetaSeries(res.meta);
    } catch {
      // ignore
    }
    try {
      const show = await fetchJson<TVMazeShow>(
        `${TVMAZE_BASE}/lookup/shows?imdb=${encodeURIComponent(imdbId)}`
      );
      if (show?.id) return mapTVMazeShow(show);
    } catch {
      // ignore
    }
    return null;
  }

  if (clean.startsWith('an-')) {
    const id = parseInt(clean.slice(3), 10);
    if (!Number.isFinite(id) || id <= 0) return null;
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
        }
      }
    `;
    try {
      const res = await fetchJson<{ data?: { Media?: AniListMedia } }>(ANILIST_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { id } }),
      });
      if (res.data?.Media) return mapAniListMedia(res.data.Media);
    } catch {
      return null;
    }
  }

  return null;
}

/* ───────────────────────── Curated 2024–2026 Flagship Pools ───────────────────────── */

export const CURATED_LATEST_SERIES: MediaItem[] = [
  {
    uid: 'sr-tt11280740',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Severance',
    overview:
      'في شركة غامضة تُجري فصلاً جراحياً بين ذكريات العمل والحياة الشخصية، يكتشف مارك وفريقه حقيقة مرعبة خلف جدران القسم.',
    poster: 'https://images.metahub.space/poster/medium/tt11280740/img',
    backdrop: 'https://images.metahub.space/background/large/tt11280740/img',
    logo: 'https://images.metahub.space/logo/medium/tt11280740/img',
    year: '2025',
    rating: 8.7,
    runtimeMinutes: 50,
    genres: ['دراما', 'غموض', 'خيال علمي'],
    imdbId: 'tt11280740',
    playId: 95396,
    network: 'Apple TV+',
    status: 'مستمر',
    popularity: 99,
  },
  {
    uid: 'sr-tt14688458',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Silo',
    overview:
      'في مستقبل بائس يعيش فيه آخر عشرة آلاف إنسان داخل صومعة ضخمة تحت الأرض، تبدأ مهندسة شابة بكشف أسرار مميتة حول حقيقة العالم الخارجي.',
    poster: 'https://images.metahub.space/poster/medium/tt14688458/img',
    backdrop: 'https://images.metahub.space/background/large/tt14688458/img',
    logo: 'https://images.metahub.space/logo/medium/tt14688458/img',
    year: '2025',
    rating: 8.1,
    runtimeMinutes: 52,
    genres: ['خيال علمي', 'دراما', 'غموض'],
    imdbId: 'tt14688458',
    playId: 125988,
    network: 'Apple TV+',
    status: 'مستمر',
    popularity: 98,
  },
  {
    uid: 'sr-tt15435876',
    kind: 'series',
    isFeatureFilm: false,
    title: 'The Penguin',
    overview:
      'بعد أحداث فيلم باتمان، يسعى أوز كوب للسيطرة على عالم الجريمة السفلي في غوثام وسط صراعات دامية مع العائلات المتنفذة.',
    poster: 'https://images.metahub.space/poster/medium/tt15435876/img',
    backdrop: 'https://images.metahub.space/background/large/tt15435876/img',
    logo: 'https://images.metahub.space/logo/medium/tt15435876/img',
    year: '2024',
    rating: 8.6,
    runtimeMinutes: 58,
    genres: ['جريمة', 'دراما'],
    imdbId: 'tt15435876',
    playId: 194764,
    network: 'HBO',
    status: 'مكتمل',
    popularity: 97,
  },
  {
    uid: 'sr-tt10919420',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Squid Game',
    overview:
      'يعود اللاعب 456 إلى ألعاب البقاء المميتة بعزيمة حديدية لإنهاء المنظمة السرية وكشف القائمين عليها من الداخل.',
    poster: 'https://images.metahub.space/poster/medium/tt10919420/img',
    backdrop: 'https://images.metahub.space/background/large/tt10919420/img',
    logo: 'https://images.metahub.space/logo/medium/tt10919420/img',
    year: '2025',
    rating: 8.0,
    runtimeMinutes: 55,
    genres: ['إثارة', 'أكشن', 'غموض'],
    imdbId: 'tt10919420',
    playId: 93405,
    network: 'Netflix',
    status: 'مستمر',
    popularity: 98,
  },
  {
    uid: 'sr-tt3581920',
    kind: 'series',
    isFeatureFilm: false,
    title: 'The Last of Us',
    overview:
      'بعد عشرين عاماً من انهيار الحضارة الحديثة، يخوض جويل وإيلي رحلة محفوفة بالمخاطر عبر عالم مدمر بحثاً عن النجاة والأمل.',
    poster: 'https://images.metahub.space/poster/medium/tt3581920/img',
    backdrop: 'https://images.metahub.space/background/large/tt3581920/img',
    logo: 'https://images.metahub.space/logo/medium/tt3581920/img',
    year: '2025',
    rating: 8.7,
    runtimeMinutes: 58,
    genres: ['دراما', 'أكشن', 'مغامرة'],
    imdbId: 'tt3581920',
    playId: 100088,
    network: 'HBO',
    status: 'مستمر',
    popularity: 97,
  },
  {
    uid: 'sr-tt2788316',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Shōgun',
    overview:
      'في اليابان الإقطاعية عام 1600، تتقاطع مصائر اللورد يوشي توراناغا وملاح أوروبي غامض وسط مؤامرات سياسية وعسكرية طاحنة.',
    poster: 'https://images.metahub.space/poster/medium/tt2788316/img',
    backdrop: 'https://images.metahub.space/background/large/tt2788316/img',
    logo: 'https://images.metahub.space/logo/medium/tt2788316/img',
    year: '2024',
    rating: 8.6,
    runtimeMinutes: 60,
    genres: ['دراما', 'تاريخي', 'حربي'],
    imdbId: 'tt2788316',
    playId: 126308,
    network: 'FX',
    status: 'مستمر',
    popularity: 96,
  },
  {
    uid: 'sr-tt12637874',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Fallout',
    overview:
      'بعد مئتي عام من نهاية العالم، تخرج لوسي من ملجأها الآمن تحت الأرض لتواجه واقعاً قاسياً وساخراً في أراضي لوس أنجلوس القاحلة.',
    poster: 'https://images.metahub.space/poster/medium/tt12637874/img',
    backdrop: 'https://images.metahub.space/background/large/tt12637874/img',
    logo: 'https://images.metahub.space/logo/medium/tt12637874/img',
    year: '2024',
    rating: 8.4,
    runtimeMinutes: 60,
    genres: ['خيال علمي', 'أكشن', 'مغامرة'],
    imdbId: 'tt12637874',
    playId: 106379,
    network: 'Prime Video',
    status: 'مستمر',
    popularity: 96,
  },
  {
    uid: 'sr-tt11126994',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Arcane',
    overview:
      'وسط صراع طبقي وتقني محتدم بين مدينتي بيلتوفر وزاون، تقف الشقيقتان فاي وجينكس على طرفي نقيض في معركة تغير مصيرهما.',
    poster: 'https://images.metahub.space/poster/medium/tt11126994/img',
    backdrop: 'https://images.metahub.space/background/large/tt11126994/img',
    logo: 'https://images.metahub.space/logo/medium/tt11126994/img',
    year: '2024',
    rating: 9.0,
    runtimeMinutes: 42,
    genres: ['رسوم متحركة', 'أكشن', 'فانتازيا'],
    imdbId: 'tt11126994',
    playId: 94605,
    network: 'Netflix',
    status: 'مكتمل',
    popularity: 96,
  },
  {
    uid: 'sr-tt9813792',
    kind: 'series',
    isFeatureFilm: false,
    title: 'From',
    overview:
      'مدينة غامضة في قلب أمريكا تحبس كل من يدخلها، ومع حلول الظلام تخرج مخلوقات مرعبة تجبر السكان على القتال للبقاء.',
    poster: 'https://images.metahub.space/poster/medium/tt9813792/img',
    backdrop: 'https://images.metahub.space/background/large/tt9813792/img',
    logo: 'https://images.metahub.space/logo/medium/tt9813792/img',
    year: '2024',
    rating: 7.8,
    runtimeMinutes: 50,
    genres: ['رعب', 'غموض', 'خيال علمي'],
    imdbId: 'tt9813792',
    playId: 124364,
    network: 'MGM+',
    status: 'مستمر',
    popularity: 95,
  },
  {
    uid: 'sr-tt11198330',
    kind: 'series',
    isFeatureFilm: false,
    title: 'House of the Dragon',
    overview:
      'ملحمة الصراع الأهلي داخل عائلة تارغيريان للسيطرة على العرش الحديدي قبل مئتي عام من أحداث صراع العروش.',
    poster: 'https://images.metahub.space/poster/medium/tt11198330/img',
    backdrop: 'https://images.metahub.space/background/large/tt11198330/img',
    logo: 'https://images.metahub.space/logo/medium/tt11198330/img',
    year: '2024',
    rating: 8.4,
    runtimeMinutes: 60,
    genres: ['فانتازيا', 'دراما', 'أكشن'],
    imdbId: 'tt11198330',
    playId: 94997,
    network: 'HBO',
    status: 'مستمر',
    popularity: 95,
  },
  {
    uid: 'sr-tt14452776',
    kind: 'series',
    isFeatureFilm: false,
    title: 'The Bear',
    overview:
      'طاهٍ شاب حائز على جوائز عالمية يعود إلى شيكاغو لإدارة مطعم عائلته المتعثر وسط ضغوط نفسية ومهنية حادة.',
    poster: 'https://images.metahub.space/poster/medium/tt14452776/img',
    backdrop: 'https://images.metahub.space/background/large/tt14452776/img',
    logo: 'https://images.metahub.space/logo/medium/tt14452776/img',
    year: '2025',
    rating: 8.6,
    runtimeMinutes: 35,
    genres: ['دراما', 'كوميديا'],
    imdbId: 'tt14452776',
    playId: 136315,
    network: 'FX',
    status: 'مستمر',
    popularity: 94,
  },
  {
    uid: 'sr-tt5875444',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Slow Horses',
    overview:
      'فريق من عملاء المخابرات البريطانية المنبوذين في مكتب هامشي ينجحون مراراً في إحباط أخطر التهديدات الأمنية.',
    poster: 'https://images.metahub.space/poster/medium/tt5875444/img',
    backdrop: 'https://images.metahub.space/background/large/tt5875444/img',
    logo: 'https://images.metahub.space/logo/medium/tt5875444/img',
    year: '2025',
    rating: 8.3,
    runtimeMinutes: 48,
    genres: ['إثارة', 'جريمة', 'دراما'],
    imdbId: 'tt5875444',
    playId: 95480,
    network: 'Apple TV+',
    status: 'مستمر',
    popularity: 93,
  },
];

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
    popularity: 99,
  },
  {
    uid: 'mv-tt9218128',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Gladiator II',
    overview:
      'بعد سنوات من موت ماكسيموس، يُجبر لوشيوس على دخول حلبة الكولوسيوم لمواجهة أباطرة روما الطغاة واستعادة شرف الإمبراطورية.',
    poster: 'https://images.metahub.space/poster/medium/tt9218128/img',
    backdrop: 'https://images.metahub.space/background/large/tt9218128/img',
    logo: 'https://images.metahub.space/logo/medium/tt9218128/img',
    year: '2024',
    rating: 7.0,
    runtimeMinutes: 148,
    genres: ['أكشن', 'مغامرة', 'دراما'],
    imdbId: 'tt9218128',
    playId: 558449,
    popularity: 97,
  },
  {
    uid: 'mv-tt29623480',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'The Wild Robot',
    overview:
      'روبوت متطور يتحطم على جزيرة برية مهجورة ويتعلم التكيف مع الطبيعة القاسية بينما يرعى فرخ أوز يتيم.',
    poster: 'https://images.metahub.space/poster/medium/tt29623480/img',
    backdrop: 'https://images.metahub.space/background/large/tt29623480/img',
    logo: 'https://images.metahub.space/logo/medium/tt29623480/img',
    year: '2024',
    rating: 8.3,
    runtimeMinutes: 102,
    genres: ['رسوم متحركة', 'مغامرة', 'خيال علمي'],
    imdbId: 'tt29623480',
    playId: 1184918,
    popularity: 96,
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
    popularity: 95,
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
    popularity: 94,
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
    popularity: 93,
  },
];

export const CURATED_WINTER_ITEMS: MediaItem[] = [
  {
    uid: 'mv-tt1663202',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'The Revenant',
    overview:
      'في برية أمريكا المتجمدة عام 1823، يقاتل صائد فراء للبقاء حياً والانتقام وسط الثلوج القاسية بعد أن تُرك وحيداً ليواجه الموت.',
    poster: 'https://images.metahub.space/poster/medium/tt1663202/img',
    backdrop: 'https://images.metahub.space/background/large/tt1663202/img',
    logo: 'https://images.metahub.space/logo/medium/tt1663202/img',
    year: '2015',
    rating: 8.0,
    runtimeMinutes: 156,
    genres: ['أكشن', 'مغامرة', 'دراما'],
    imdbId: 'tt1663202',
    playId: 281957,
    popularity: 96,
  },
  {
    uid: 'mv-tt4729430',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Klaus',
    overview:
      'ساعي بريد أناني يُنقل إلى بلدة ثلجية كئيبة في أقصى الشمال، وهناك يلتقي بصانع ألعاب منعزل لتبدأ صداقة دافئة تعيد البهجة للمدينة.',
    poster: 'https://images.metahub.space/poster/medium/tt4729430/img',
    backdrop: 'https://images.metahub.space/background/large/tt4729430/img',
    logo: 'https://images.metahub.space/logo/medium/tt4729430/img',
    year: '2019',
    rating: 8.2,
    runtimeMinutes: 96,
    genres: ['رسوم متحركة', 'مغامرة', 'كوميديا'],
    imdbId: 'tt4729430',
    playId: 508965,
    popularity: 95,
  },
  {
    uid: 'sr-tt2802850',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Fargo',
    overview:
      'سلسلة أنثولوجيا من الجريمة والكوميديا السوداء تدور أحداثها وسط شتاء مينيسوتا القارس، حيث تقود صدف غريبة إلى فوضى دموية.',
    poster: 'https://images.metahub.space/poster/medium/tt2802850/img',
    backdrop: 'https://images.metahub.space/background/large/tt2802850/img',
    logo: 'https://images.metahub.space/logo/medium/tt2802850/img',
    year: '2024',
    rating: 8.9,
    runtimeMinutes: 54,
    genres: ['جريمة', 'دراما', 'إثارة'],
    imdbId: 'tt2802850',
    playId: 60622,
    network: 'FX',
    status: 'مستمر',
    popularity: 95,
  },
  {
    uid: 'mv-tt3460252',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'The Hateful Eight',
    overview:
      'خلال عاصفة ثلجية شديدة في وايومنغ، يلجأ ثمانية غرباء ذوي ماضٍ مظلم إلى كوخ جبلي معزول لتشتعل الخيانات والتوتر.',
    poster: 'https://images.metahub.space/poster/medium/tt3460252/img',
    backdrop: 'https://images.metahub.space/background/large/tt3460252/img',
    logo: 'https://images.metahub.space/logo/medium/tt3460252/img',
    year: '2015',
    rating: 7.8,
    runtimeMinutes: 168,
    genres: ['جريمة', 'دراما', 'غموض'],
    imdbId: 'tt3460252',
    playId: 273248,
    popularity: 94,
  },
  {
    uid: 'mv-tt5362988',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Wind River',
    overview:
      'يستعين عميل مخضرم للحياة البرية بمحققة شابة من مكتب التحقيقات الفيدرالي لكشف لغز جريمة قتل غامضة في سهول الثلج القاسية.',
    poster: 'https://images.metahub.space/poster/medium/tt5362988/img',
    backdrop: 'https://images.metahub.space/background/large/tt5362988/img',
    logo: 'https://images.metahub.space/logo/medium/tt5362988/img',
    year: '2017',
    rating: 7.7,
    runtimeMinutes: 107,
    genres: ['جريمة', 'دراما', 'غموض'],
    imdbId: 'tt5362988',
    playId: 395834,
    popularity: 93,
  },
  {
    uid: 'mv-tt2278388',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'The Grand Budapest Hotel',
    overview:
      'مغامرة بصرية ساحرة في فندق جبال الألب المغطاة بالثلوج، تروي قصة بواب شهير وتلميذه بعد سرقة لوحة نفيسة.',
    poster: 'https://images.metahub.space/poster/medium/tt2278388/img',
    backdrop: 'https://images.metahub.space/background/large/tt2278388/img',
    logo: 'https://images.metahub.space/logo/medium/tt2278388/img',
    year: '2014',
    rating: 8.1,
    runtimeMinutes: 99,
    genres: ['كوميديا', 'مغامرة', 'جريمة'],
    imdbId: 'tt2278388',
    playId: 120467,
    popularity: 92,
  },
  {
    uid: 'mv-tt0084787',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'The Thing',
    overview:
      'في محطة أبحاث معزولة وسط القطب الجنوبي المتجمد، يواجه فريق من العلماء كائناً فضائياً غامضاً يتنكر في هيئة أي شخص.',
    poster: 'https://images.metahub.space/poster/medium/tt0084787/img',
    backdrop: 'https://images.metahub.space/background/large/tt0084787/img',
    logo: 'https://images.metahub.space/logo/medium/tt0084787/img',
    year: '1982',
    rating: 8.2,
    runtimeMinutes: 109,
    genres: ['رعب', 'غموض', 'خيال علمي'],
    imdbId: 'tt0084787',
    playId: 1091,
    popularity: 92,
  },
  {
    uid: 'mv-tt1706620',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Snowpiercer',
    overview:
      'بعد فشل تجربة مناخية غطّت الأرض بالجليد، يصبح قطار عملاق يدور بلا توقف حول العالم آخر ملاذ للبشرية المشتتة.',
    poster: 'https://images.metahub.space/poster/medium/tt1706620/img',
    backdrop: 'https://images.metahub.space/background/large/tt1706620/img',
    logo: 'https://images.metahub.space/logo/medium/tt1706620/img',
    year: '2013',
    rating: 7.1,
    runtimeMinutes: 126,
    genres: ['أكشن', 'دراما', 'خيال علمي'],
    imdbId: 'tt1706620',
    playId: 110415,
    popularity: 91,
  },
  {
    uid: 'mv-tt2294629',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'Frozen',
    overview:
      'عندما تغرق مملكة أرينديل في شتاء أبدي قارس، تخوض الأميرة آنا رحلة ثلجية برفقة كريستوف للبحث عن شقيقتها إلسا.',
    poster: 'https://images.metahub.space/poster/medium/tt2294629/img',
    backdrop: 'https://images.metahub.space/background/large/tt2294629/img',
    logo: 'https://images.metahub.space/logo/medium/tt2294629/img',
    year: '2013',
    rating: 7.4,
    runtimeMinutes: 102,
    genres: ['رسوم متحركة', 'مغامرة', 'فانتازيا'],
    imdbId: 'tt2294629',
    playId: 109445,
    popularity: 91,
  },
  {
    uid: 'mv-tt0363771',
    kind: 'movie',
    isFeatureFilm: true,
    title: 'The Chronicles of Narnia',
    overview:
      'يعبر أربعة أشقاء خزانة سحرية إلى أرض نارنيا المكسوة بالثلوج الأبدية، لينضموا إلى معركة تحريرها من الساحرة البيضاء.',
    poster: 'https://images.metahub.space/poster/medium/tt0363771/img',
    backdrop: 'https://images.metahub.space/background/large/tt0363771/img',
    logo: 'https://images.metahub.space/logo/medium/tt0363771/img',
    year: '2005',
    rating: 6.9,
    runtimeMinutes: 143,
    genres: ['مغامرة', 'فانتازيا', 'عائلي'],
    imdbId: 'tt0363771',
    playId: 411,
    popularity: 90,
  },
  {
    uid: 'sr-tt11280740',
    kind: 'series',
    isFeatureFilm: false,
    title: 'Severance',
    overview:
      'وسط أجواء شتوية باردة ومبنى معزول، يخضع موظفو شركة غامضة لعملية تفصل ذكريات عملهم تماماً عن حياتهم الشخصية.',
    poster: 'https://images.metahub.space/poster/medium/tt11280740/img',
    backdrop: 'https://images.metahub.space/background/large/tt11280740/img',
    logo: 'https://images.metahub.space/logo/medium/tt11280740/img',
    year: '2025',
    rating: 8.7,
    runtimeMinutes: 50,
    genres: ['خيال علمي', 'إثارة', 'غموض'],
    imdbId: 'tt11280740',
    playId: 95396,
    network: 'Apple TV+',
    status: 'مستمر',
    popularity: 97,
  },
  {
    uid: 'sr-tt2356777',
    kind: 'series',
    isFeatureFilm: false,
    title: 'True Detective',
    overview:
      'دراما بوليسية عميقة ومظلمة تتبع محققين في قضايا اختفاء وجرائم معقدة بين ضباب الغابات وليالي الشتاء القطبية.',
    poster: 'https://images.metahub.space/poster/medium/tt2356777/img',
    backdrop: 'https://images.metahub.space/background/large/tt2356777/img',
    logo: 'https://images.metahub.space/logo/medium/tt2356777/img',
    year: '2024',
    rating: 8.9,
    runtimeMinutes: 60,
    genres: ['جريمة', 'دراما', 'غموض'],
    imdbId: 'tt2356777',
    playId: 46648,
    network: 'HBO',
    status: 'مستمر',
    popularity: 95,
  },
];
