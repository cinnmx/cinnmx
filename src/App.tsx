import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { BrowseView } from './components/BrowseView';
import { CinemaPlayer } from './components/CinemaPlayer';
import { DetailView } from './components/DetailView';
import { DownloadSheet } from './components/DownloadSheet';
import { DownloadsView } from './components/DownloadsView';
import { HeroShowcase } from './components/HeroShowcase';
import { ContinueWatchingCard, MediaCard } from './components/MediaCard';
import { MobileBottomBar } from './components/MobileBottomBar';
import { PWABanner } from './components/PWABanner';
import { SearchOverlay } from './components/SearchOverlay';
import { SettingsView } from './components/SettingsView';
import { ShelfRow } from './components/ShelfRow';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { SpotlightBanner } from './components/SpotlightBanner';
import { TopNav } from './components/TopNav';
import { WatchlistView } from './components/WatchlistView';
import { getStrings } from './data/i18n';
import {
  ALL_MOBILE_DOCK_OPTIONS,
  applyDocumentLocale,
  DEFAULT_MOBILE_DOCK_ITEMS,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
} from './services/appSettings';
import {
  CURATED_LATEST_SERIES,
  fetchAnimeCatalog,
  fetchArabicAnimeSupplement,
  fetchArabicCatalog,
  fetchAsianCatalog,
  fetchLatestTVMazeShows,
  fetchMediaByUid,
  fetchTVMazePage,
  fetchTVMazeTodaySchedule,
  fetchTopMovies,
  fetchTrendingSeries,
  getInstantHomeCatalog,
  loadHomeCatalog,
  type HomeCatalogData,
} from './services/mediaCatalog';
import { makeOfflineId, useOfflineLibrary } from './services/offlineLibrary';
import { ensureStreamConfig } from './services/playbackEngine';
import {
  episodeKey,
  loadContinueWatching,
  loadWatchedEpisodes,
  loadWatchlist,
  saveContinueWatching,
  saveWatchedEpisodes,
  saveWatchlist,
} from './services/userLibrary';
import type {
  AppLanguage,
  AppSettings,
  ContinueWatchingEntry,
  MediaItem,
  MobileDockItemId,
  NavSection,
  OfflineDownloadRecord,
  PlaybackState,
  SeasonGroup,
} from './types/media';

type HomePortalTab = 'all' | 'winter' | 'arabic' | 'asian' | 'global' | 'movies' | 'anime';

const HOME_GENRES: Array<{
  ar: string;
  en: string;
  subAr: string;
  subEn: string;
  target: 'series' | 'movies';
}> = [
  { ar: 'دراما', en: 'Drama', subAr: 'قصص إنسانية عميقة', subEn: 'Deep human stories', target: 'series' },
  { ar: 'خيال علمي', en: 'Sci-Fi', subAr: 'عوالم المستقبل والفضاء', subEn: 'Future & space worlds', target: 'series' },
  { ar: 'أكشن', en: 'Action', subAr: 'إيقاع سريع ومغامرات', subEn: 'High-stakes adrenaline', target: 'movies' },
  { ar: 'إثارة', en: 'Thriller', subAr: 'تشويق حتى اللحظة الأخيرة', subEn: 'Edge-of-seat suspense', target: 'movies' },
  { ar: 'جريمة', en: 'Crime', subAr: 'تحقيقات وألغاز مشوقة', subEn: 'Investigations & mystery', target: 'series' },
  { ar: 'كوميديا', en: 'Comedy', subAr: 'أوقات خفيفة وممتعة', subEn: 'Witty & lighthearted', target: 'series' },
  { ar: 'غموض', en: 'Mystery', subAr: 'تفاصيل مخفية ومنعطفات', subEn: 'Hidden twists & secrets', target: 'series' },
  { ar: 'فانتازيا', en: 'Fantasy', subAr: 'ممالك وأساطير ملحمية', subEn: 'Epic realms & legends', target: 'series' },
];

const VALID_SECTIONS: NavSection[] = [
  'home',
  'series',
  'movies',
  'anime',
  'watchlist',
  'downloads',
  'settings',
];

function parseHashRoute(): { section: NavSection; titleUid: string | null } {
  try {
    const raw = window.location.hash.replace(/^#/, '');
    if (raw.toLowerCase().startsWith('title/')) {
      const uid = decodeURIComponent(raw.slice(6)).trim();
      if (uid) return { section: 'home', titleUid: uid };
    }
    const lower = raw.toLowerCase() as NavSection;
    if (VALID_SECTIONS.includes(lower)) {
      return { section: lower, titleUid: null };
    }
  } catch {
    // ignore
  }
  return { section: 'home', titleUid: null };
}

interface DownloadRequest {
  item: MediaItem;
  mode: 'episode' | 'season';
  season: number;
  episode: number;
  seasons: SeasonGroup[];
}

function sanitizeImportedSettings(raw: unknown, fallback: AppSettings): AppSettings | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const validDock = Array.isArray(obj.mobileBarItems)
    ? obj.mobileBarItems.filter(
        (id): id is MobileDockItemId =>
          typeof id === 'string' && ALL_MOBILE_DOCK_OPTIONS.includes(id as MobileDockItemId)
      )
    : fallback.mobileBarItems;

  return {
    language: obj.language === 'en' ? 'en' : 'ar',
    preferredSourceIndex:
      typeof obj.preferredSourceIndex === 'number' && Number.isFinite(obj.preferredSourceIndex)
        ? obj.preferredSourceIndex
        : DEFAULT_SETTINGS.preferredSourceIndex,
    preferredQuality:
      typeof obj.preferredQuality === 'string' &&
      ['2160p', '1080p', '720p', '480p'].includes(obj.preferredQuality)
        ? (obj.preferredQuality as AppSettings['preferredQuality'])
        : DEFAULT_SETTINGS.preferredQuality,
    preferredSubtitleLang:
      obj.preferredSubtitleLang === 'en' || obj.preferredSubtitleLang === 'off'
        ? obj.preferredSubtitleLang
        : 'ar',
    sourcePriority:
      obj.sourcePriority === 'arabic' || obj.sourcePriority === 'global'
        ? obj.sourcePriority
        : 'balanced',
    wifiOnlyDownloads:
      typeof obj.wifiOnlyDownloads === 'boolean' ? obj.wifiOnlyDownloads : false,
    autoPlayNext: typeof obj.autoPlayNext === 'boolean' ? obj.autoPlayNext : true,
    saveProgress: typeof obj.saveProgress === 'boolean' ? obj.saveProgress : true,
    mobileBarEnabled: typeof obj.mobileBarEnabled === 'boolean' ? obj.mobileBarEnabled : true,
    mobileBarStyle: obj.mobileBarStyle === 'compact' ? 'compact' : 'labeled',
    mobileBarItems: validDock.length >= 2 ? validDock.slice(0, 5) : DEFAULT_MOBILE_DOCK_ITEMS,
    cardDensity: obj.cardDensity === 'compact' ? 'compact' : 'comfortable',
    showRatings: typeof obj.showRatings === 'boolean' ? obj.showRatings : true,
  };
}

function isValidMediaItem(raw: unknown): raw is MediaItem {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const o = raw as Record<string, unknown>;
  return (
    typeof o.uid === 'string' &&
    o.uid.length > 0 &&
    typeof o.title === 'string' &&
    o.title.length > 0 &&
    (o.kind === 'series' || o.kind === 'movie' || o.kind === 'anime')
  );
}

export function App() {
  const initialRoute = useMemo(() => parseHashRoute(), []);
  const [section, setSection] = useState<NavSection>(initialRoute.section);
  const [browseGenre, setBrowseGenre] = useState<string>('');
  const [homePortal, setHomePortal] = useState<HomePortalTab>('all');

  // App Settings & Language
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const lang: AppLanguage = settings.language;
  const strings = useMemo(() => getStrings(lang), [lang]);

  useEffect(() => {
    applyDocumentLocale(settings.language);
  }, [settings.language]);

  // Instant 0ms Home catalog hydration, followed by silent background refresh
  const [homeData, setHomeData] = useState<HomeCatalogData>(() => getInstantHomeCatalog());

  const [seriesCatalog, setSeriesCatalog] = useState<MediaItem[]>([]);
  const [seriesSchedule, setSeriesSchedule] = useState<MediaItem[]>([]);
  const [seriesPage, setSeriesPage] = useState(0);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [seriesLoadingMore, setSeriesLoadingMore] = useState(false);

  const [moviesCatalog, setMoviesCatalog] = useState<MediaItem[]>([]);
  const [moviesLoading, setMoviesLoading] = useState(false);

  const [animeCatalog, setAnimeCatalog] = useState<MediaItem[]>([]);
  const [animeLoading, setAnimeLoading] = useState(false);

  // Overlays & Sheets
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);
  const [playback, setPlayback] = useState<PlaybackState | null>(null);
  const [downloadReq, setDownloadReq] = useState<DownloadRequest | null>(null);

  // User library & IndexedDB offline downloads
  const [watchlist, setWatchlist] = useState<MediaItem[]>(() => loadWatchlist());
  const [continueWatching, setContinueWatching] = useState<ContinueWatchingEntry[]>(() =>
    loadContinueWatching()
  );
  const [watchedEpisodes, setWatchedEpisodes] = useState<Record<string, string[]>>(() =>
    loadWatchedEpisodes()
  );
  const {
    records: offlineRecords,
    activeDownloads,
    totalUsedBytes,
    pauseDownload,
    resumeDownload,
    removeDownload,
    removeSeriesGroup,
    clearAll: clearAllOfflineDownloads,
  } = useOfflineLibrary();

  // Minimal floating toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const watchlistIds = useMemo(() => new Set(watchlist.map((i) => i.uid)), [watchlist]);

  const handleUpdateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  // Silent background refresh for Home catalog & stream config
  const bootstrapHome = useCallback(async () => {
    ensureStreamConfig().catch(() => {
      // silent
    });
    try {
      const data = await loadHomeCatalog();
      setHomeData(data);
    } catch {
      // keep instant curated/cached catalog cleanly
    }
  }, []);

  useEffect(() => {
    bootstrapHome();
  }, [bootstrapHome]);

  // Resolve initial deep-link URL (#title/<uid>) on mount
  useEffect(() => {
    const uid = initialRoute.titleUid;
    if (!uid) return;
    let active = true;
    fetchMediaByUid(uid).then((found) => {
      if (active && found) {
        setSelectedItem(found);
      }
    });
    return () => {
      active = false;
    };
  }, [initialRoute.titleUid]);

  // Open detail view and push shareable URL hash (#title/<uid>)
  const openDetail = useCallback((item: MediaItem) => {
    setSelectedItem(item);
    try {
      const targetHash = `#title/${encodeURIComponent(item.uid)}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    } catch {
      // ignore
    }
  }, []);

  const closeDetail = useCallback(() => {
    setSelectedItem(null);
    try {
      const targetHash = section === 'home' ? '' : `#${section}`;
      if (window.location.hash.startsWith('#title/')) {
        window.history.pushState(null, '', targetHash || window.location.pathname);
      }
    } catch {
      // ignore
    }
  }, [section]);

  // Listen for browser back/forward navigation & external hash changes
  useEffect(() => {
    const onHashChange = () => {
      const route = parseHashRoute();
      if (route.titleUid) {
        fetchMediaByUid(route.titleUid).then((found) => {
          if (found) setSelectedItem(found);
        });
      } else {
        setSelectedItem(null);
        setSection(route.section);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global keyboard shortcut for Spotlight search (/ or ⌘K / Ctrl+K)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!playback) setSearchOpen(true);
      } else if (
        e.key === '/' &&
        !inEditable &&
        !selectedItem &&
        !playback &&
        !searchOpen &&
        !downloadReq
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playback, searchOpen, selectedItem, downloadReq]);

  // Load Series catalog merging Arabic, Asian, and Global series
  useEffect(() => {
    if (section !== 'series' || seriesCatalog.length > 0) return;
    let active = true;
    setSeriesLoading(true);

    Promise.allSettled([
      fetchArabicCatalog(),
      fetchAsianCatalog(),
      fetchLatestTVMazeShows(),
      fetchTrendingSeries(),
      fetchTVMazeTodaySchedule(),
      fetchTVMazePage(0),
    ])
      .then(([arabicRes, asianRes, latestRes, hotRes, schedRes, p0Res]) => {
        if (!active) return;
        const arSeries =
          arabicRes.status === 'fulfilled'
            ? arabicRes.value.filter((i) => !i.isFeatureFilm)
            : [];
        const asSeries =
          asianRes.status === 'fulfilled'
            ? asianRes.value.filter((i) => !i.isFeatureFilm)
            : [];
        const globalSeries = [
          ...CURATED_LATEST_SERIES,
          ...(latestRes.status === 'fulfilled' ? latestRes.value : []),
          ...(hotRes.status === 'fulfilled' ? hotRes.value : []),
          ...(p0Res.status === 'fulfilled' ? p0Res.value : []),
        ];

        const combined =
          settings.sourcePriority === 'global'
            ? [...globalSeries, ...arSeries, ...asSeries]
            : [...arSeries, ...asSeries, ...globalSeries];

        const seen = new Set<string>();
        const unique: MediaItem[] = [];
        for (const item of combined) {
          if (item.kind === 'anime') continue;
          const key = item.imdbId ? `im:${item.imdbId}` : item.uid || item.title.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          unique.push(item);
        }
        setSeriesCatalog(unique);
        setSeriesPage(0);
        if (schedRes.status === 'fulfilled') setSeriesSchedule(schedRes.value);
      })
      .finally(() => {
        if (active) setSeriesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [section, seriesCatalog.length, settings.sourcePriority]);

  const handleLoadMoreSeries = useCallback(async () => {
    if (seriesLoadingMore) return;
    setSeriesLoadingMore(true);
    try {
      const nextPage = seriesPage + 1;
      const more = await fetchTVMazePage(nextPage);
      setSeriesCatalog((prev) => {
        const seen = new Set(prev.map((i) => (i.imdbId ? `im:${i.imdbId}` : i.title.toLowerCase())));
        const fresh = more.filter((item) => {
          if (item.kind === 'anime') return false;
          const key = item.imdbId ? `im:${item.imdbId}` : item.title.toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return [...prev, ...fresh];
      });
      setSeriesPage(nextPage);
    } catch {
      notify(strings.home.loadErrorTitle);
    } finally {
      setSeriesLoadingMore(false);
    }
  }, [seriesLoadingMore, seriesPage, notify, strings.home.loadErrorTitle]);

  // Load Movies catalog (Global + Arabic Cinema)
  useEffect(() => {
    if (section !== 'movies' || moviesCatalog.length > 0) return;
    let active = true;
    setMoviesLoading(true);
    Promise.allSettled([fetchTopMovies(), fetchArabicCatalog()])
      .then(([topRes, arRes]) => {
        if (!active) return;
        const globalMovies = topRes.status === 'fulfilled' ? topRes.value : [];
        const arMovies =
          arRes.status === 'fulfilled'
            ? arRes.value.filter((m) => m.isFeatureFilm || m.kind === 'movie')
            : [];
        const ordered =
          settings.sourcePriority === 'arabic'
            ? [...arMovies, ...globalMovies]
            : [...globalMovies, ...arMovies];
        const seen = new Set<string>();
        const unique: MediaItem[] = [];
        for (const m of ordered) {
          const key = m.imdbId ? `m:${m.imdbId}` : m.uid;
          if (seen.has(key)) continue;
          seen.add(key);
          unique.push(m);
        }
        setMoviesCatalog(unique);
      })
      .finally(() => {
        if (active) setMoviesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, moviesCatalog.length, settings.sourcePriority]);

  // Load Anime catalog (Arabic Subtitled + AniList)
  useEffect(() => {
    if (section !== 'anime' || animeCatalog.length > 0) return;
    let active = true;
    setAnimeLoading(true);
    Promise.allSettled([
      fetchArabicAnimeSupplement(),
      fetchAnimeCatalog('TRENDING_DESC', 30),
      fetchAnimeCatalog('SCORE_DESC', 30),
      fetchAnimeCatalog('POPULARITY_DESC', 30),
    ])
      .then(([arRes, tr, sc, pop]) => {
        if (!active) return;
        const all = [
          ...(arRes.status === 'fulfilled' ? arRes.value : []),
          ...(tr.status === 'fulfilled' ? tr.value : []),
          ...(sc.status === 'fulfilled' ? sc.value : []),
          ...(pop.status === 'fulfilled' ? pop.value : []),
        ];
        const seen = new Set<string>();
        const unique: MediaItem[] = [];
        for (const a of all) {
          if (seen.has(a.uid)) continue;
          seen.add(a.uid);
          unique.push(a);
        }
        setAnimeCatalog(unique);
      })
      .finally(() => {
        if (active) setAnimeLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, animeCatalog.length]);

  const handleNavigate = useCallback((next: NavSection) => {
    setSection(next);
    setBrowseGenre('');
    setSelectedItem(null);
    try {
      const targetHash = next === 'home' ? '' : `#${next}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash || window.location.pathname);
      }
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleToggleWatchlist = useCallback(
    (item: MediaItem) => {
      setWatchlist((prev) => {
        const exists = prev.some((x) => x.uid === item.uid);
        const next = exists ? prev.filter((x) => x.uid !== item.uid) : [item, ...prev];
        saveWatchlist(next);
        notify(exists ? strings.hero.removeWatchlist : strings.hero.addWatchlist);
        return next;
      });
    },
    [notify, strings.hero.addWatchlist, strings.hero.removeWatchlist]
  );

  const recordContinueWatching = useCallback(
    (
      item: MediaItem,
      season: number,
      episode: number,
      episodeTitle?: string,
      episodeStill?: string | null
    ) => {
      if (!settings.saveProgress) return;
      setContinueWatching((prev) => {
        const existing = prev.find((e) => e.item.uid === item.uid);
        const nextProgress = item.isFeatureFilm
          ? Math.min(0.85, (existing?.progress ?? 0.14) + 0.08)
          : existing?.season === season && existing?.episode === episode
          ? Math.min(0.88, (existing.progress ?? 0.18) + 0.12)
          : 0.18;

        const entry: ContinueWatchingEntry = {
          item,
          season: item.isFeatureFilm ? undefined : season,
          episode: item.isFeatureFilm ? undefined : episode,
          episodeTitle,
          episodeStill: episodeStill ?? existing?.episodeStill ?? item.backdrop,
          updatedAt: Date.now(),
          progress: nextProgress,
        };

        const filtered = prev.filter((e) => e.item.uid !== item.uid);
        const next = [entry, ...filtered].slice(0, 20);
        saveContinueWatching(next);
        return next;
      });

      if (!item.isFeatureFilm) {
        const key = episodeKey(season, episode);
        setWatchedEpisodes((prev) => {
          const list = prev[item.uid] ?? [];
          if (list.includes(key)) return prev;
          const next = { ...prev, [item.uid]: [...list, key] };
          saveWatchedEpisodes(next);
          return next;
        });
      }
    },
    [settings.saveProgress]
  );

  const handleStartPlayback = useCallback(
    (
      item: MediaItem,
      season?: number,
      episode?: number,
      episodeTitle?: string,
      seasons?: SeasonGroup[],
      offlineDownloadId?: string,
      arabicEpisodeUrl?: string
    ) => {
      const existing = continueWatching.find((e) => e.item.uid === item.uid);
      const targetSeason = item.isFeatureFilm ? 1 : season ?? existing?.season ?? 1;
      const targetEpisode = item.isFeatureFilm ? 1 : episode ?? existing?.episode ?? 1;
      const targetTitle =
        episodeTitle ??
        (existing?.season === targetSeason && existing?.episode === targetEpisode
          ? existing.episodeTitle
          : undefined);

      let resolvedOfflineId = offlineDownloadId;
      if (!resolvedOfflineId && typeof navigator !== 'undefined' && !navigator.onLine) {
        const expectedId = makeOfflineId(item.uid, item.isFeatureFilm, targetSeason, targetEpisode);
        const hit = offlineRecords.find((r) => r.id === expectedId && r.status === 'completed');
        if (hit) resolvedOfflineId = hit.id;
      }

      const matchedEp = seasons
        ?.find((s) => s.season === targetSeason)
        ?.episodes.find((e) => e.number === targetEpisode);

      recordContinueWatching(item, targetSeason, targetEpisode, targetTitle, matchedEp?.still);
      setPlayback({
        item,
        season: targetSeason,
        episode: targetEpisode,
        episodeTitle: targetTitle,
        seasons,
        offlineDownloadId: resolvedOfflineId,
        arabicEpisodeUrl: arabicEpisodeUrl ?? matchedEp?.arabicEpisodeUrl,
      });
    },
    [continueWatching, offlineRecords, recordContinueWatching]
  );

  const handlePlayOfflineRecord = useCallback(
    (record: OfflineDownloadRecord) => {
      handleStartPlayback(
        record.item,
        record.season ?? 1,
        record.episode ?? 1,
        record.episodeTitle,
        undefined,
        record.id,
        record.arabicEpisodeUrl
      );
    },
    [handleStartPlayback]
  );

  const handleResumeEntry = useCallback(
    (entry: ContinueWatchingEntry) => {
      handleStartPlayback(
        entry.item,
        entry.season ?? 1,
        entry.episode ?? 1,
        entry.episodeTitle
      );
    },
    [handleStartPlayback]
  );

  const handleChangeEpisodeInPlayer = useCallback(
    (
      season: number,
      episode: number,
      episodeTitle?: string,
      still?: string | null,
      offlineDownloadId?: string,
      arabicEpisodeUrl?: string
    ) => {
      setPlayback((prev) => {
        if (!prev) return prev;
        recordContinueWatching(prev.item, season, episode, episodeTitle, still);
        return {
          ...prev,
          season,
          episode,
          episodeTitle,
          offlineDownloadId,
          arabicEpisodeUrl,
        };
      });
    },
    [recordContinueWatching]
  );

  const handleRemoveContinue = useCallback((uid: string) => {
    setContinueWatching((prev) => {
      const next = prev.filter((e) => e.item.uid !== uid);
      saveContinueWatching(next);
      return next;
    });
  }, []);

  const handleClearContinue = useCallback(() => {
    setContinueWatching([]);
    saveContinueWatching([]);
    notify(strings.settings.clearHistory);
  }, [notify, strings.settings.clearHistory]);

  const handleOpenDownload = useCallback(
    (
      item: MediaItem,
      options?: {
        mode?: 'episode' | 'season';
        season?: number;
        episode?: number;
        seasons?: SeasonGroup[];
      }
    ) => {
      setDownloadReq({
        item,
        mode: item.isFeatureFilm ? 'episode' : options?.mode ?? 'episode',
        season: options?.season ?? 1,
        episode: options?.episode ?? 1,
        seasons: options?.seasons ?? [],
      });
    },
    []
  );

  const handleClearDownloads = useCallback(() => {
    void clearAllOfflineDownloads().then(() => {
      notify(strings.settings.clearDownloads);
    });
  }, [clearAllOfflineDownloads, notify, strings.settings.clearDownloads]);

  const handleExportBackup = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings,
      watchlist,
      continueWatching,
      offlineDownloads: offlineRecords.map((r) => ({
        id: r.id,
        uid: r.item.uid,
        title: r.item.title,
        season: r.season,
        episode: r.episode,
        quality: r.quality,
        status: r.status,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = `cinezo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 1500);
    notify(strings.settings.exportBackup);
  }, [settings, watchlist, continueWatching, offlineRecords, notify, strings.settings.exportBackup]);

  const handleImportBackup = useCallback(
    (raw: unknown): boolean => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
      const payload = raw as Record<string, unknown>;
      let restoredAny = false;

      if (payload.settings) {
        const cleanSettings = sanitizeImportedSettings(payload.settings, settings);
        if (cleanSettings) {
          handleUpdateSettings(cleanSettings);
          restoredAny = true;
        }
      }

      if (Array.isArray(payload.watchlist)) {
        const cleanWatchlist = payload.watchlist.filter(isValidMediaItem).slice(0, 200);
        setWatchlist(cleanWatchlist);
        saveWatchlist(cleanWatchlist);
        restoredAny = true;
      }

      if (Array.isArray(payload.continueWatching)) {
        const cleanHistory: ContinueWatchingEntry[] = [];
        for (const entry of payload.continueWatching.slice(0, 30)) {
          if (!entry || typeof entry !== 'object') continue;
          const rec = entry as Record<string, unknown>;
          if (!isValidMediaItem(rec.item)) continue;
          cleanHistory.push({
            item: rec.item,
            season: typeof rec.season === 'number' ? rec.season : undefined,
            episode: typeof rec.episode === 'number' ? rec.episode : undefined,
            episodeTitle: typeof rec.episodeTitle === 'string' ? rec.episodeTitle : undefined,
            episodeStill: typeof rec.episodeStill === 'string' ? rec.episodeStill : null,
            updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
            progress:
              typeof rec.progress === 'number'
                ? Math.max(0.02, Math.min(1, rec.progress))
                : 0.2,
          });
        }
        setContinueWatching(cleanHistory);
        saveContinueWatching(cleanHistory);
        restoredAny = true;
      }

      return restoredAny;
    },
    [settings, handleUpdateSettings]
  );

  const handlePickGenre = useCallback((genre: string, target: 'series' | 'movies' = 'movies') => {
    setSection(target);
    setBrowseGenre(genre);
    setSelectedItem(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const combinedPool = useMemo(() => {
    return [
      ...(homeData?.allPool ?? []),
      ...moviesCatalog,
      ...seriesCatalog.slice(0, 80),
      ...animeCatalog,
    ];
  }, [homeData, moviesCatalog, seriesCatalog, animeCatalog]);

  const activeContinueEntry = useMemo(() => {
    if (!selectedItem) return undefined;
    return continueWatching.find((e) => e.item.uid === selectedItem.uid);
  }, [continueWatching, selectedItem]);

  const showWinterShelf =
    (homePortal === 'all' || homePortal === 'winter') && homeData.winterPicks.length > 0;
  const showArabicShelf =
    (homePortal === 'all' || homePortal === 'arabic') && homeData.arabicWorks.length > 0;
  const showAsianShelf =
    (homePortal === 'all' || homePortal === 'asian') && homeData.asianDramas.length > 0;
  const showGlobalCore = homePortal === 'all' || homePortal === 'global';
  const showMoviesShelf =
    homePortal === 'all' || homePortal === 'movies' || homePortal === 'global';
  const showAnimeShelf =
    (homePortal === 'all' || homePortal === 'anime') && homeData.animeSpotlight.length > 0;

  const renderWinterShelf = () =>
    showWinterShelf ? (
      <ShelfRow
        title={strings.home.winterShelf}
        subtitle={strings.home.winterShelfSub}
        lang={lang}
      >
        {homeData.winterPicks.map((item) => (
          <MediaCard
            key={`win-${item.uid}`}
            item={item}
            variant="poster"
            lang={lang}
            showRatings={settings.showRatings}
            className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
            inWatchlist={watchlistIds.has(item.uid)}
            onSelect={openDetail}
            onQuickPlay={(m) => handleStartPlayback(m)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        ))}
      </ShelfRow>
    ) : null;

  const renderArabicShelf = () =>
    showArabicShelf ? (
      <ShelfRow
        title={strings.home.arabicWorks}
        subtitle={strings.home.arabicWorksSub}
        actionLabel={strings.home.viewAll}
        onAction={() => handleNavigate('series')}
        lang={lang}
      >
        {homeData.arabicWorks.map((item) => (
          <MediaCard
            key={`ar-${item.uid}`}
            item={item}
            variant="poster"
            lang={lang}
            showRatings={settings.showRatings}
            className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
            inWatchlist={watchlistIds.has(item.uid)}
            onSelect={openDetail}
            onQuickPlay={(m) => handleStartPlayback(m)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        ))}
      </ShelfRow>
    ) : null;

  const renderAsianShelf = () =>
    showAsianShelf ? (
      <ShelfRow
        title={strings.home.asianDramas}
        subtitle={strings.home.asianDramasSub}
        actionLabel={strings.home.viewAll}
        onAction={() => handleNavigate('series')}
        lang={lang}
      >
        {homeData.asianDramas.map((item) => (
          <MediaCard
            key={`as-${item.uid}`}
            item={item}
            variant="poster"
            lang={lang}
            showRatings={settings.showRatings}
            className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
            inWatchlist={watchlistIds.has(item.uid)}
            onSelect={openDetail}
            onQuickPlay={(m) => handleStartPlayback(m)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        ))}
      </ShelfRow>
    ) : null;

  const portalTabs: Array<{ id: HomePortalTab; label: string }> = [
    { id: 'all', label: strings.home.portalAll },
    { id: 'winter', label: strings.home.portalWinter },
    { id: 'arabic', label: strings.home.portalArabic },
    { id: 'asian', label: strings.home.portalAsian },
    { id: 'global', label: strings.home.portalGlobal },
    { id: 'movies', label: strings.home.portalMovies },
    { id: 'anime', label: strings.home.portalAnime },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[#06090f] text-[#f0f7ff] flex flex-col">
        {!playback && <SnowfallOverlay />}
        <TopNav
          activeSection={section}
          lang={lang}
          onNavigate={handleNavigate}
          onOpenSearch={() => setSearchOpen(true)}
          watchlistCount={watchlist.length}
        />

        <main className={`flex-1 ${settings.mobileBarEnabled ? 'pb-16 md:pb-0' : ''}`}>
          {section === 'home' && (
            <>
              <HeroShowcase
                items={homeData.heroItems}
                watchlistIds={watchlistIds}
                lang={lang}
                showRatings={settings.showRatings}
                onPlay={(m) => handleStartPlayback(m)}
                onSelect={openDetail}
                onDownload={(m) => handleOpenDownload(m)}
                onToggleWatchlist={handleToggleWatchlist}
              />

              {/* Quick Portal Switcher (Arabic Cinema Portal Bar) */}
              <div className="relative z-20 max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 -mt-3 sm:-mt-6 mb-8">
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {portalTabs.map((tab) => {
                    const active = homePortal === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setHomePortal(tab.id)}
                        className={`min-h-[40px] px-4 rounded-xl text-[13px] font-semibold shrink-0 border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#38bdf8] border-[#38bdf8] text-[#06090f]'
                            : 'bg-[#0d1420]/90 border-[#bae6fd]/[0.11] text-[#b8cfe6] hover:text-white hover:border-[#bae6fd]/[0.28]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="relative z-10 pb-24 space-y-12 sm:space-y-16">
                {continueWatching.length > 0 && homePortal === 'all' && (
                  <ShelfRow
                    title={strings.home.continueWatching}
                    actionLabel={strings.nav.watchlist}
                    onAction={() => handleNavigate('watchlist')}
                    lang={lang}
                  >
                    {continueWatching.map((entry) => (
                      <ContinueWatchingCard
                        key={entry.item.uid}
                        entry={entry}
                        lang={lang}
                        onResume={handleResumeEntry}
                        onOpenDetail={openDetail}
                        onRemove={handleRemoveContinue}
                      />
                    ))}
                  </ShelfRow>
                )}

                {renderWinterShelf()}

                {settings.sourcePriority !== 'global' && (
                  <>
                    {renderArabicShelf()}
                    {renderAsianShelf()}
                  </>
                )}

                {showGlobalCore && (
                  <>
                    <ShelfRow
                      title={strings.home.trendingNow}
                      subtitle={strings.home.trendingSubtitle}
                      lang={lang}
                    >
                      {homeData.trendingNow.map((item) => (
                        <MediaCard
                          key={`tr-${item.uid}`}
                          item={item}
                          variant="landscape"
                          lang={lang}
                          showRatings={settings.showRatings}
                          inWatchlist={watchlistIds.has(item.uid)}
                          onSelect={openDetail}
                          onQuickPlay={(m) => handleStartPlayback(m)}
                          onToggleWatchlist={handleToggleWatchlist}
                        />
                      ))}
                    </ShelfRow>

                    <ShelfRow
                      title={strings.home.topTen}
                      subtitle={strings.home.topTenSubtitle}
                      lang={lang}
                    >
                      {homeData.topTen.map((item, idx) => (
                        <MediaCard
                          key={`top-${item.uid}`}
                          item={item}
                          variant="top10"
                          rank={idx + 1}
                          lang={lang}
                          showRatings={settings.showRatings}
                          inWatchlist={watchlistIds.has(item.uid)}
                          onSelect={openDetail}
                          onQuickPlay={(m) => handleStartPlayback(m)}
                          onToggleWatchlist={handleToggleWatchlist}
                        />
                      ))}
                    </ShelfRow>

                    <ShelfRow
                      title={strings.home.latestSeries}
                      subtitle={strings.home.latestSeriesSubtitle}
                      actionLabel={strings.home.viewAll}
                      onAction={() => handleNavigate('series')}
                      lang={lang}
                    >
                      {homeData.featuredSeries.map((item) => (
                        <MediaCard
                          key={`fs-${item.uid}`}
                          item={item}
                          variant="poster"
                          lang={lang}
                          showRatings={settings.showRatings}
                          className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                          inWatchlist={watchlistIds.has(item.uid)}
                          onSelect={openDetail}
                          onQuickPlay={(m) => handleStartPlayback(m)}
                          onToggleWatchlist={handleToggleWatchlist}
                        />
                      ))}
                    </ShelfRow>
                  </>
                )}

                {settings.sourcePriority === 'global' && (
                  <>
                    {renderArabicShelf()}
                    {renderAsianShelf()}
                  </>
                )}

                {showMoviesShelf && (
                  <ShelfRow
                    title={strings.home.latestMovies}
                    subtitle={strings.home.latestMoviesSubtitle}
                    actionLabel={strings.home.viewAll}
                    onAction={() => handleNavigate('movies')}
                    lang={lang}
                  >
                    {homeData.latestMovies.map((item) => (
                      <MediaCard
                        key={`lm-${item.uid}`}
                        item={item}
                        variant="poster"
                        lang={lang}
                        showRatings={settings.showRatings}
                        className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={openDetail}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>
                )}

                {homePortal === 'all' && homeData.spotlightItem && (
                  <SpotlightBanner
                    item={homeData.spotlightItem}
                    inWatchlist={watchlistIds.has(homeData.spotlightItem.uid)}
                    lang={lang}
                    showRatings={settings.showRatings}
                    onPlay={(m) => handleStartPlayback(m)}
                    onSelect={openDetail}
                    onDownload={(m) => handleOpenDownload(m)}
                    onToggleWatchlist={handleToggleWatchlist}
                  />
                )}

                {showAnimeShelf && (
                  <ShelfRow
                    title={strings.home.animeSpotlight}
                    subtitle={strings.home.animeSubtitle}
                    actionLabel={strings.home.viewAll}
                    onAction={() => handleNavigate('anime')}
                    lang={lang}
                  >
                    {homeData.animeSpotlight.map((item) => (
                      <MediaCard
                        key={`an-${item.uid}`}
                        item={item}
                        variant="poster"
                        lang={lang}
                        showRatings={settings.showRatings}
                        className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={openDetail}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>
                )}

                {homePortal === 'all' && (
                  <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
                    <h2 className="text-[19px] sm:text-[22px] font-semibold tracking-tight text-[#f5f5f7] mb-4">
                      {strings.home.browseGenres}
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                      {HOME_GENRES.map((g, idx) => {
                        const title = lang === 'en' ? g.en : g.ar;
                        const sub = lang === 'en' ? g.subEn : g.subAr;
                        return (
                          <button
                            key={g.en}
                            type="button"
                            onClick={() => handlePickGenre(title, g.target)}
                            className="group p-4 sm:p-5 rounded-2xl bg-[#0d1420] hover:bg-[#141f31] border border-[#bae6fd]/[0.1] hover:border-[#38bdf8]/[0.35] text-start transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                          >
                            <span className="block text-[11.5px] font-mono text-[#7c94ad] group-hover:text-[#7dd3fc] transition-colors tabular-nums mb-1.5">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <p className="text-[16px] font-semibold text-[#f0f7ff] group-hover:text-white">
                              {title}
                            </p>
                            <p className="mt-1 text-[12.5px] text-[#8fa8c2] line-clamp-1">{sub}</p>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {showGlobalCore && (
                  <ShelfRow
                    title={strings.home.topRatedSeries}
                    actionLabel={strings.home.viewAll}
                    onAction={() => handleNavigate('series')}
                    lang={lang}
                  >
                    {homeData.topRatedSeries.map((item) => (
                      <MediaCard
                        key={`trs-${item.uid}`}
                        item={item}
                        variant="poster"
                        lang={lang}
                        showRatings={settings.showRatings}
                        className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={openDetail}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>
                )}

                {showMoviesShelf && (
                  <ShelfRow
                    title={strings.home.acclaimedMovies}
                    actionLabel={strings.home.viewAll}
                    onAction={() => handleNavigate('movies')}
                    lang={lang}
                  >
                    {homeData.acclaimedMovies.map((item) => (
                      <MediaCard
                        key={`am-${item.uid}`}
                        item={item}
                        variant="poster"
                        lang={lang}
                        showRatings={settings.showRatings}
                        className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={openDetail}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>
                )}
              </div>
            </>
          )}

          {section === 'series' && (
            <BrowseView
              title={strings.browse.seriesTitle}
              subtitle={strings.browse.seriesSubtitle}
              items={seriesCatalog}
              todaySchedule={seriesSchedule}
              loading={seriesLoading}
              loadingMore={seriesLoadingMore}
              canLoadMore={seriesCatalog.length > 0 && seriesPage < 12}
              onLoadMore={handleLoadMoreSeries}
              initialGenre={browseGenre}
              lang={lang}
              cardDensity={settings.cardDensity}
              showRatings={settings.showRatings}
              watchlistIds={watchlistIds}
              onSelect={openDetail}
              onQuickPlay={(m) => handleStartPlayback(m)}
              onToggleWatchlist={handleToggleWatchlist}
            />
          )}

          {section === 'movies' && (
            <BrowseView
              title={strings.browse.moviesTitle}
              subtitle={strings.browse.moviesSubtitle}
              items={moviesCatalog}
              loading={moviesLoading}
              initialGenre={browseGenre}
              lang={lang}
              cardDensity={settings.cardDensity}
              showRatings={settings.showRatings}
              watchlistIds={watchlistIds}
              onSelect={openDetail}
              onQuickPlay={(m) => handleStartPlayback(m)}
              onToggleWatchlist={handleToggleWatchlist}
            />
          )}

          {section === 'anime' && (
            <BrowseView
              title={strings.browse.animeTitle}
              subtitle={strings.browse.animeSubtitle}
              items={animeCatalog}
              loading={animeLoading}
              initialGenre={browseGenre}
              lang={lang}
              cardDensity={settings.cardDensity}
              showRatings={settings.showRatings}
              watchlistIds={watchlistIds}
              onSelect={openDetail}
              onQuickPlay={(m) => handleStartPlayback(m)}
              onToggleWatchlist={handleToggleWatchlist}
            />
          )}

          {section === 'watchlist' && (
            <WatchlistView
              watchlist={watchlist}
              continueWatching={continueWatching}
              lang={lang}
              cardDensity={settings.cardDensity}
              showRatings={settings.showRatings}
              onSelect={openDetail}
              onQuickPlay={(m) => handleStartPlayback(m)}
              onResume={handleResumeEntry}
              onRemoveContinue={handleRemoveContinue}
              onClearContinue={handleClearContinue}
              onToggleWatchlist={handleToggleWatchlist}
              onExplore={() => handleNavigate('home')}
            />
          )}

          {section === 'downloads' && (
            <DownloadsView
              records={offlineRecords}
              totalUsedBytes={totalUsedBytes}
              lang={lang}
              onSelectMedia={openDetail}
              onPlayOffline={handlePlayOfflineRecord}
              onPause={pauseDownload}
              onResume={resumeDownload}
              onRemove={removeDownload}
              onRemoveSeriesGroup={removeSeriesGroup}
              onClearAll={handleClearDownloads}
              onExplore={() => handleNavigate('home')}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onClearHistory={handleClearContinue}
              onClearDownloads={handleClearDownloads}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onNotify={notify}
            />
          )}
        </main>

        <footer
          className={`border-t border-white/[0.08] bg-[#08080a] ${
            settings.mobileBarEnabled ? 'pb-16 md:pb-0' : ''
          }`}
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <p className="text-[17px] font-bold tracking-tight text-[#f5f5f7]">
                {strings.brandName}
                <span className="text-[#0a84ff]">+</span>
              </p>
              <p className="mt-1 text-[12.5px] text-[#6e6e73]">
                {strings.footer.tagline} · © {new Date().getFullYear()}
              </p>
            </div>

            <nav
              aria-label={lang === 'en' ? 'Footer Links' : 'روابط التذييل'}
              className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-[#86868b]"
            >
              {(
                [
                  { id: 'home', label: strings.nav.home },
                  { id: 'series', label: strings.nav.series },
                  { id: 'movies', label: strings.nav.movies },
                  { id: 'anime', label: strings.nav.anime },
                  { id: 'watchlist', label: strings.nav.watchlist },
                  { id: 'downloads', label: strings.nav.downloads },
                  { id: 'settings', label: strings.nav.settings },
                ] as const
              ).map((nav) => (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => handleNavigate(nav.id)}
                  className="hover:text-[#f5f5f7] transition-colors cursor-pointer"
                >
                  {nav.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="hover:text-[#f5f5f7] transition-colors cursor-pointer"
              >
                {strings.nav.search}
              </button>
            </nav>
          </div>
        </footer>

        {/* Customizable Mobile Bottom Dock */}
        {settings.mobileBarEnabled && !selectedItem && !playback && !searchOpen && !downloadReq && (
          <MobileBottomBar
            items={settings.mobileBarItems}
            styleMode={settings.mobileBarStyle}
            activeSection={section}
            lang={lang}
            activeDownloadsCount={activeDownloads.length}
            onNavigate={handleNavigate}
            onOpenSearch={() => setSearchOpen(true)}
          />
        )}

        {/* Mobile PWA Install Notification & Offline Banner */}
        {!playback && (
          <PWABanner
            lang={lang}
            bottomOffsetClass={settings.mobileBarEnabled ? 'bottom-20' : 'bottom-4'}
          />
        )}

        {/* Background active download progress pill */}
        {activeDownloads.length > 0 && section !== 'downloads' && !playback && !downloadReq && (
          <button
            type="button"
            onClick={() => handleNavigate('downloads')}
            className={`fixed ${
              settings.mobileBarEnabled ? 'bottom-20 md:bottom-6' : 'bottom-6'
            } right-4 z-[62] h-10 px-4 rounded-full apple-glass-soft border border-[#0a84ff]/40 text-[12.5px] font-medium text-[#f5f5f7] inline-flex items-center gap-2.5 shadow-xl hover:border-[#0a84ff] transition-colors cursor-pointer`}
          >
            <Loader2 className="w-3.5 h-3.5 text-[#0a84ff] animate-spin shrink-0" />
            <span className="truncate max-w-[160px]">{activeDownloads[0].item.title}</span>
            <span className="tabular-nums text-[#0a84ff] font-semibold">
              {Math.round((activeDownloads[0].progress || 0) * 100)}%
            </span>
          </button>
        )}

        {/* Spotlight Search Overlay */}
        {searchOpen && (
          <SearchOverlay
            open={searchOpen}
            lang={lang}
            showRatings={settings.showRatings}
            onClose={() => setSearchOpen(false)}
            watchlistIds={watchlistIds}
            onSelect={openDetail}
            onQuickPlay={(m) => handleStartPlayback(m)}
            onToggleWatchlist={handleToggleWatchlist}
            onPickGenre={(genre) => handlePickGenre(genre, 'movies')}
          />
        )}

        {/* Full-bleed Detail Sheet */}
        {selectedItem && (
          <DetailView
            item={selectedItem}
            catalogPool={combinedPool}
            inWatchlist={watchlistIds.has(selectedItem.uid)}
            watchlistIds={watchlistIds}
            continueEntry={activeContinueEntry}
            watchedEpisodeKeys={watchedEpisodes[selectedItem.uid] ?? []}
            lang={lang}
            showRatings={settings.showRatings}
            onClose={closeDetail}
            onPlay={handleStartPlayback}
            onDownload={handleOpenDownload}
            onSelectRelated={openDetail}
            onToggleWatchlist={handleToggleWatchlist}
            onNotify={notify}
          />
        )}

        {/* Fullscreen Cinema Player */}
        {playback && (
          <CinemaPlayer
            playback={playback}
            watchedEpisodeKeys={watchedEpisodes[playback.item.uid] ?? []}
            lang={lang}
            preferredSourceIndex={settings.preferredSourceIndex}
            preferredSubtitleLang={settings.preferredSubtitleLang}
            autoPlayNext={settings.autoPlayNext}
            onClose={() => setPlayback(null)}
            onChangeEpisode={handleChangeEpisodeInPlayer}
            onNotify={notify}
          />
        )}

        {/* Quick In-App Download Quality & Full-Season Sheet */}
        {downloadReq && (
          <DownloadSheet
            open={Boolean(downloadReq)}
            item={downloadReq.item}
            seasons={downloadReq.seasons}
            initialMode={downloadReq.mode}
            initialSeason={downloadReq.season}
            initialEpisode={downloadReq.episode}
            defaultQuality={settings.preferredQuality}
            lang={lang}
            onClose={() => setDownloadReq(null)}
            onNotify={notify}
          />
        )}

        {/* Quiet floating feedback toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[95] px-5 py-2.5 rounded-full apple-glass-soft border border-white/[0.12] text-[13.5px] font-medium text-[#f5f5f7] pointer-events-none whitespace-nowrap"
          >
            {toast}
          </div>
        )}
      </div>
    </MotionConfig>
  );
}

export default App;
