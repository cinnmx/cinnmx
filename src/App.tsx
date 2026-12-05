import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { BrowseView } from './components/BrowseView';
import { CinemaPlayer } from './components/CinemaPlayer';
import { DetailView } from './components/DetailView';
import { HeroShowcase } from './components/HeroShowcase';
import { ContinueWatchingCard, MediaCard } from './components/MediaCard';
import { SearchOverlay } from './components/SearchOverlay';
import { ShelfRow, ShelfSkeleton } from './components/ShelfRow';
import { SpotlightBanner } from './components/SpotlightBanner';
import { TopNav } from './components/TopNav';
import { WatchlistView } from './components/WatchlistView';
import {
  fetchAnimeCatalog,
  fetchTVMazePage,
  fetchTVMazeTodaySchedule,
  fetchTopMovies,
  fetchTrendingSeries,
  loadHomeCatalog,
  type HomeCatalogData,
} from './services/mediaCatalog';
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
  ContinueWatchingEntry,
  MediaItem,
  NavSection,
  PlaybackState,
  SeasonGroup,
} from './types/media';

const HOME_GENRES: Array<{ label: string; subtitle: string; target: 'series' | 'movies' }> = [
  { label: 'دراما', subtitle: 'قصص إنسانية عميقة', target: 'series' },
  { label: 'خيال علمي', subtitle: 'عوالم المستقبل والفضاء', target: 'series' },
  { label: 'أكشن', subtitle: 'إيقاع سريع ومغامرات', target: 'movies' },
  { label: 'إثارة', subtitle: 'تشويق حتى اللحظة الأخيرة', target: 'movies' },
  { label: 'جريمة', subtitle: 'تحقيقات وألغاز مشوقة', target: 'series' },
  { label: 'كوميديا', subtitle: 'أوقات خفيفة وممتعة', target: 'series' },
  { label: 'غموض', subtitle: 'تفاصيل مخفية ومنعطفات', target: 'series' },
  { label: 'فانتازيا', subtitle: 'ممالك وأساطير ملحمية', target: 'series' },
];

const VALID_SECTIONS: NavSection[] = ['home', 'series', 'movies', 'anime', 'watchlist'];

function readHashSection(): NavSection {
  try {
    const raw = window.location.hash.replace(/^#/, '').toLowerCase() as NavSection;
    if (VALID_SECTIONS.includes(raw)) return raw;
  } catch {
    // ignore
  }
  return 'home';
}

export function App() {
  const [section, setSection] = useState<NavSection>(() => readHashSection());
  const [browseGenre, setBrowseGenre] = useState<string>('الكل');

  // Catalog state
  const [homeData, setHomeData] = useState<HomeCatalogData | null>(null);
  const [homeLoading, setHomeLoading] = useState(true);
  const [homeError, setHomeError] = useState(false);

  const [seriesCatalog, setSeriesCatalog] = useState<MediaItem[]>([]);
  const [seriesSchedule, setSeriesSchedule] = useState<MediaItem[]>([]);
  const [seriesPage, setSeriesPage] = useState(1);
  const [seriesLoading, setSeriesLoading] = useState(false);
  const [seriesLoadingMore, setSeriesLoadingMore] = useState(false);

  const [moviesCatalog, setMoviesCatalog] = useState<MediaItem[]>([]);
  const [moviesLoading, setMoviesLoading] = useState(false);

  const [animeCatalog, setAnimeCatalog] = useState<MediaItem[]>([]);
  const [animeLoading, setAnimeLoading] = useState(false);

  // Overlays
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);
  const [playback, setPlayback] = useState<PlaybackState | null>(null);

  // User library
  const [watchlist, setWatchlist] = useState<MediaItem[]>(() => loadWatchlist());
  const [continueWatching, setContinueWatching] = useState<ContinueWatchingEntry[]>(() =>
    loadContinueWatching()
  );
  const [watchedEpisodes, setWatchedEpisodes] = useState<Record<string, string[]>>(() =>
    loadWatchedEpisodes()
  );

  // Minimal floating toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const watchlistIds = useMemo(() => new Set(watchlist.map((i) => i.uid)), [watchlist]);

  // Preload stream configuration silently & load Home catalog
  const bootstrapHome = useCallback(async () => {
    setHomeLoading(true);
    setHomeError(false);
    ensureStreamConfig().catch(() => {
      // silent
    });
    try {
      const data = await loadHomeCatalog();
      setHomeData(data);
    } catch {
      setHomeError(true);
    } finally {
      setHomeLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrapHome();
  }, [bootstrapHome]);

  // Global keyboard shortcut for Spotlight search (/ or ⌘K / Ctrl+K)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!playback) setSearchOpen(true);
      } else if (e.key === '/' && !inEditable && !selectedItem && !playback && !searchOpen) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playback, searchOpen, selectedItem]);

  // Lazy-load Series catalog when visiting Series section
  useEffect(() => {
    if (section !== 'series' || seriesCatalog.length > 0) return;
    let active = true;
    setSeriesLoading(true);

    Promise.allSettled([
      fetchTrendingSeries(),
      fetchTVMazePage(0),
      fetchTVMazePage(1),
      fetchTVMazeTodaySchedule(),
    ])
      .then(([hotRes, p0Res, p1Res, schedRes]) => {
        if (!active) return;
        const combined = [
          ...(hotRes.status === 'fulfilled' ? hotRes.value : []),
          ...(p0Res.status === 'fulfilled' ? p0Res.value : []),
          ...(p1Res.status === 'fulfilled' ? p1Res.value : []),
        ];
        const seen = new Set<string>();
        const unique: MediaItem[] = [];
        for (const item of combined) {
          if (item.kind === 'anime') continue;
          const key = item.imdbId ? `im:${item.imdbId}` : item.title.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          unique.push(item);
        }
        setSeriesCatalog(unique);
        setSeriesPage(1);
        if (schedRes.status === 'fulfilled') setSeriesSchedule(schedRes.value);
      })
      .finally(() => {
        if (active) setSeriesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [section, seriesCatalog.length]);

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
      notify('تعذر تحميل المزيد حالياً');
    } finally {
      setSeriesLoadingMore(false);
    }
  }, [seriesLoadingMore, seriesPage, notify]);

  // Lazy-load Movies catalog
  useEffect(() => {
    if (section !== 'movies' || moviesCatalog.length > 0) return;
    let active = true;
    setMoviesLoading(true);
    fetchTopMovies()
      .then((list) => {
        if (active) setMoviesCatalog(list);
      })
      .finally(() => {
        if (active) setMoviesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, moviesCatalog.length]);

  // Lazy-load Anime catalog
  useEffect(() => {
    if (section !== 'anime' || animeCatalog.length > 0) return;
    let active = true;
    setAnimeLoading(true);
    Promise.allSettled([
      fetchAnimeCatalog('TRENDING_DESC', 30),
      fetchAnimeCatalog('SCORE_DESC', 30),
      fetchAnimeCatalog('POPULARITY_DESC', 30),
    ])
      .then(([tr, sc, pop]) => {
        if (!active) return;
        const all = [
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

  useEffect(() => {
    const onHashChange = () => {
      setSection(readHashSection());
      setSelectedItem(null);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = useCallback((next: NavSection) => {
    setSection(next);
    setBrowseGenre('الكل');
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
        notify(exists ? 'تمت الإزالة من قائمتي' : 'تمت الإضافة إلى قائمتي');
        return next;
      });
    },
    [notify]
  );

  const recordContinueWatching = useCallback(
    (
      item: MediaItem,
      season: number,
      episode: number,
      episodeTitle?: string,
      episodeStill?: string | null
    ) => {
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
    []
  );

  const handleStartPlayback = useCallback(
    (
      item: MediaItem,
      season?: number,
      episode?: number,
      episodeTitle?: string,
      seasons?: SeasonGroup[]
    ) => {
      const existing = continueWatching.find((e) => e.item.uid === item.uid);
      const targetSeason = item.isFeatureFilm ? 1 : season ?? existing?.season ?? 1;
      const targetEpisode = item.isFeatureFilm ? 1 : episode ?? existing?.episode ?? 1;
      const targetTitle = episodeTitle ?? (existing?.season === targetSeason && existing?.episode === targetEpisode ? existing.episodeTitle : undefined);

      const epStill = seasons
        ?.find((s) => s.season === targetSeason)
        ?.episodes.find((e) => e.number === targetEpisode)?.still;

      recordContinueWatching(item, targetSeason, targetEpisode, targetTitle, epStill);
      setPlayback({
        item,
        season: targetSeason,
        episode: targetEpisode,
        episodeTitle: targetTitle,
        seasons,
      });
    },
    [continueWatching, recordContinueWatching]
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
    (season: number, episode: number, episodeTitle?: string, still?: string | null) => {
      setPlayback((prev) => {
        if (!prev) return prev;
        recordContinueWatching(prev.item, season, episode, episodeTitle, still);
        return { ...prev, season, episode, episodeTitle };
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
    notify('تم مسح سجل المشاهدة');
  }, [notify]);

  const handlePickGenre = useCallback((genre: string, target: 'series' | 'movies' = 'movies') => {
    setSection(target);
    setBrowseGenre(genre);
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

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[#08080a] text-[#f5f5f7] flex flex-col">
      <TopNav
        activeSection={section}
        onNavigate={handleNavigate}
        onOpenSearch={() => setSearchOpen(true)}
        watchlistCount={watchlist.length}
      />

      <main className="flex-1">
        {section === 'home' && (
          <>
            <HeroShowcase
              items={homeData?.heroItems ?? []}
              watchlistIds={watchlistIds}
              onPlay={(m) => handleStartPlayback(m)}
              onSelect={(m) => setSelectedItem(m)}
              onToggleWatchlist={handleToggleWatchlist}
            />

            <div className="relative z-10 -mt-4 sm:-mt-8 pb-24 space-y-12 sm:space-y-16">
              {homeError ? (
                <div className="max-w-md mx-auto px-4 py-20 text-center">
                  <p className="text-lg font-semibold text-[#f5f5f7]">تعذر تحميل العروض الآن</p>
                  <p className="mt-2 text-sm text-[#86868b]">
                    يرجى التحقق من اتصال الإنترنت والمحاولة مرة أخرى.
                  </p>
                  <button
                    type="button"
                    onClick={bootstrapHome}
                    className="mt-6 h-10 px-6 rounded-xl bg-[#f5f5f7] text-[#08080a] text-sm font-semibold hover:bg-white transition-colors cursor-pointer"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              ) : homeLoading || !homeData ? (
                <div className="pt-8 space-y-14">
                  <ShelfSkeleton variant="landscape" count={4} />
                  <ShelfSkeleton variant="poster" count={7} />
                  <ShelfSkeleton variant="poster" count={7} />
                </div>
              ) : (
                <>
                  {/* Continue Watching row (shown automatically once user watches something) */}
                  {continueWatching.length > 0 && (
                    <ShelfRow
                      title="متابعة المشاهدة"
                      actionLabel="قائمتي"
                      onAction={() => handleNavigate('watchlist')}
                    >
                      {continueWatching.map((entry) => (
                        <ContinueWatchingCard
                          key={entry.item.uid}
                          entry={entry}
                          onResume={handleResumeEntry}
                          onOpenDetail={(m) => setSelectedItem(m)}
                          onRemove={handleRemoveContinue}
                        />
                      ))}
                    </ShelfRow>
                  )}

                  {/* Signature Apple TV+ 16:9 Landscape Shelf */}
                  <ShelfRow
                    title="الأكثر رواجاً اليوم"
                    subtitle="أبرز الأعمال التي يشاهدها الجميع الآن"
                  >
                    {homeData.trendingNow.map((item) => (
                      <MediaCard
                        key={`tr-${item.uid}`}
                        item={item}
                        variant="landscape"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={(m) => setSelectedItem(m)}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>

                  {/* Top 10 Editorial Ranked Shelf */}
                  <ShelfRow title="أفضل 10 أعمال" subtitle="الأعلى تقييماً وشعبية هذا الأسبوع">
                    {homeData.topTen.map((item, idx) => (
                      <MediaCard
                        key={`top-${item.uid}`}
                        item={item}
                        variant="top10"
                        rank={idx + 1}
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={(m) => setSelectedItem(m)}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>

                  {/* Featured Series */}
                  <ShelfRow
                    title="مسلسلات مختارة"
                    actionLabel="عرض الكل"
                    onAction={() => handleNavigate('series')}
                  >
                    {homeData.featuredSeries.map((item) => (
                      <MediaCard
                        key={`fs-${item.uid}`}
                        item={item}
                        variant="poster"
                        className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={(m) => setSelectedItem(m)}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>

                  {/* Latest Movies */}
                  <ShelfRow
                    title="أحدث الأفلام"
                    actionLabel="عرض الكل"
                    onAction={() => handleNavigate('movies')}
                  >
                    {homeData.latestMovies.map((item) => (
                      <MediaCard
                        key={`lm-${item.uid}`}
                        item={item}
                        variant="poster"
                        className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={(m) => setSelectedItem(m)}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>

                  {/* Mid-page Editorial Spotlight */}
                  {homeData.spotlightItem && (
                    <SpotlightBanner
                      item={homeData.spotlightItem}
                      inWatchlist={watchlistIds.has(homeData.spotlightItem.uid)}
                      onPlay={(m) => handleStartPlayback(m)}
                      onSelect={(m) => setSelectedItem(m)}
                      onToggleWatchlist={handleToggleWatchlist}
                    />
                  )}

                  {/* Anime Spotlight */}
                  {homeData.animeSpotlight.length > 0 && (
                    <ShelfRow
                      title="عالم الأنمي"
                      subtitle="أقوى إصدارات الأنمي الجارية والمكتملة"
                      actionLabel="عرض الكل"
                      onAction={() => handleNavigate('anime')}
                    >
                      {homeData.animeSpotlight.map((item) => (
                        <MediaCard
                          key={`an-${item.uid}`}
                          item={item}
                          variant="poster"
                          className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                          inWatchlist={watchlistIds.has(item.uid)}
                          onSelect={(m) => setSelectedItem(m)}
                          onQuickPlay={(m) => handleStartPlayback(m)}
                          onToggleWatchlist={handleToggleWatchlist}
                        />
                      ))}
                    </ShelfRow>
                  )}

                  {/* Clean Architectural Genre Discovery */}
                  <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
                    <h2 className="text-[19px] sm:text-[22px] font-semibold tracking-tight text-[#f5f5f7] mb-4">
                      تصفّح حسب التصنيف
                    </h2>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                      {HOME_GENRES.map((g, idx) => (
                        <button
                          key={g.label}
                          type="button"
                          onClick={() => handlePickGenre(g.label, g.target)}
                          className="group p-4 sm:p-5 rounded-2xl bg-[#121216] hover:bg-[#19191f] border border-white/[0.07] hover:border-white/[0.16] text-right transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                        >
                          <span className="block text-[11.5px] font-mono text-[#6e6e73] group-hover:text-[#0a84ff] transition-colors tabular-nums mb-1.5">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <p className="text-[16px] font-semibold text-[#f5f5f7] group-hover:text-white">
                            {g.label}
                          </p>
                          <p className="mt-1 text-[12.5px] text-[#86868b] line-clamp-1">
                            {g.subtitle}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>

                  {/* Top Rated Series */}
                  <ShelfRow
                    title="أعلى المسلسلات تقييماً"
                    actionLabel="عرض الكل"
                    onAction={() => handleNavigate('series')}
                  >
                    {homeData.topRatedSeries.map((item) => (
                      <MediaCard
                        key={`trs-${item.uid}`}
                        item={item}
                        variant="poster"
                        className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={(m) => setSelectedItem(m)}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>

                  {/* Acclaimed Movies */}
                  <ShelfRow
                    title="أفلام لا تُفوّت"
                    actionLabel="عرض الكل"
                    onAction={() => handleNavigate('movies')}
                  >
                    {homeData.acclaimedMovies.map((item) => (
                      <MediaCard
                        key={`am-${item.uid}`}
                        item={item}
                        variant="poster"
                        className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                        inWatchlist={watchlistIds.has(item.uid)}
                        onSelect={(m) => setSelectedItem(m)}
                        onQuickPlay={(m) => handleStartPlayback(m)}
                        onToggleWatchlist={handleToggleWatchlist}
                      />
                    ))}
                  </ShelfRow>
                </>
              )}
            </div>
          </>
        )}

        {section === 'series' && (
          <BrowseView
            title="المسلسلات"
            subtitle="مكتبة متجددة من أشهر المسلسلات العالمية بجميع مواسمها وحلقاتها."
            items={seriesCatalog}
            todaySchedule={seriesSchedule}
            loading={seriesLoading}
            loadingMore={seriesLoadingMore}
            canLoadMore={seriesCatalog.length > 0 && seriesPage < 12}
            onLoadMore={handleLoadMoreSeries}
            initialGenre={browseGenre}
            watchlistIds={watchlistIds}
            onSelect={(m) => setSelectedItem(m)}
            onQuickPlay={(m) => handleStartPlayback(m)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        )}

        {section === 'movies' && (
          <BrowseView
            title="الأفلام"
            subtitle="أحدث الإصدارات السينمائية وأعظم الأفلام العالمية للمشاهدة المباشرة بدون إعلانات."
            items={moviesCatalog}
            loading={moviesLoading}
            initialGenre={browseGenre}
            watchlistIds={watchlistIds}
            onSelect={(m) => setSelectedItem(m)}
            onQuickPlay={(m) => handleStartPlayback(m)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        )}

        {section === 'anime' && (
          <BrowseView
            title="الأنمي"
            subtitle="مسلسلات وأفلام الأنمي الأكثر شعبية وتقييماً بجودة فائقة."
            items={animeCatalog}
            loading={animeLoading}
            initialGenre={browseGenre}
            watchlistIds={watchlistIds}
            onSelect={(m) => setSelectedItem(m)}
            onQuickPlay={(m) => handleStartPlayback(m)}
            onToggleWatchlist={handleToggleWatchlist}
          />
        )}

        {section === 'watchlist' && (
          <WatchlistView
            watchlist={watchlist}
            continueWatching={continueWatching}
            onSelect={(m) => setSelectedItem(m)}
            onQuickPlay={(m) => handleStartPlayback(m)}
            onResume={handleResumeEntry}
            onRemoveContinue={handleRemoveContinue}
            onClearContinue={handleClearContinue}
            onToggleWatchlist={handleToggleWatchlist}
            onExplore={() => handleNavigate('home')}
          />
        )}
      </main>

      {/* Quiet, refined Apple-style Footer */}
      <footer className="border-t border-white/[0.08] bg-[#08080a]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="text-[17px] font-bold tracking-tight text-[#f5f5f7]">
              سينما<span className="text-[#0a84ff]">+</span>
            </p>
            <p className="mt-1 text-[12.5px] text-[#6e6e73]">
              مشاهدة سينمائية هادئة بدون إعلانات · © {new Date().getFullYear()}
            </p>
          </div>

          <nav aria-label="روابط التذييل" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-[#86868b]">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="hover:text-[#f5f5f7] transition-colors cursor-pointer"
            >
              الرئيسية
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('series')}
              className="hover:text-[#f5f5f7] transition-colors cursor-pointer"
            >
              المسلسلات
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('movies')}
              className="hover:text-[#f5f5f7] transition-colors cursor-pointer"
            >
              الأفلام
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('anime')}
              className="hover:text-[#f5f5f7] transition-colors cursor-pointer"
            >
              الأنمي
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('watchlist')}
              className="hover:text-[#f5f5f7] transition-colors cursor-pointer"
            >
              قائمتي
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hover:text-[#f5f5f7] transition-colors cursor-pointer"
            >
              بحث
            </button>
          </nav>
        </div>
      </footer>

      {/* Spotlight Search Overlay */}
      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        watchlistIds={watchlistIds}
        onSelect={(m) => setSelectedItem(m)}
        onQuickPlay={(m) => handleStartPlayback(m)}
        onToggleWatchlist={handleToggleWatchlist}
        onPickGenre={(genre) => handlePickGenre(genre, 'movies')}
      />

      {/* Full-bleed Detail Sheet */}
      {selectedItem && (
        <DetailView
          item={selectedItem}
          catalogPool={combinedPool}
          inWatchlist={watchlistIds.has(selectedItem.uid)}
          watchlistIds={watchlistIds}
          continueEntry={activeContinueEntry}
          watchedEpisodeKeys={watchedEpisodes[selectedItem.uid] ?? []}
          onClose={() => setSelectedItem(null)}
          onPlay={handleStartPlayback}
          onSelectRelated={(m) => setSelectedItem(m)}
          onToggleWatchlist={handleToggleWatchlist}
          onNotify={notify}
        />
      )}

      {/* Fullscreen Cinema Player */}
      {playback && (
        <CinemaPlayer
          playback={playback}
          watchedEpisodeKeys={watchedEpisodes[playback.item.uid] ?? []}
          onClose={() => setPlayback(null)}
          onChangeEpisode={handleChangeEpisodeInPlayer}
          onNotify={notify}
        />
      )}

      {/* Quiet floating feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[90] px-5 py-2.5 rounded-full apple-glass-soft border border-white/[0.12] text-[13.5px] font-medium text-[#f5f5f7] pointer-events-none whitespace-nowrap"
        >
          {toast}
        </div>
      )}
      </div>
    </MotionConfig>
  );
}

export default App;
