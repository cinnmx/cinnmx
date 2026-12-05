import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ListVideo,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { fetchMediaDetail, resolvePlayableTarget } from '../services/mediaCatalog';
import { buildStreamUrl } from '../services/playbackEngine';
import { episodeKey } from '../services/userLibrary';
import type { EpisodeItem, PlaybackState, SeasonGroup } from '../types/media';
import { MediaImage } from './MediaImage';

interface CinemaPlayerProps {
  playback: PlaybackState;
  watchedEpisodeKeys: string[];
  onClose: () => void;
  onChangeEpisode: (season: number, episode: number, episodeTitle?: string, still?: string | null) => void;
  onNotify: (message: string) => void;
}

/**
 * Fullscreen ad-free cinema player.
 * Automatically uses the default ad-free stream behind the scenes without
 * exposing any technical metadata, server names, or source controls.
 */
export const CinemaPlayer: React.FC<CinemaPlayerProps> = ({
  playback,
  watchedEpisodeKeys,
  onClose,
  onChangeEpisode,
  onNotify,
}) => {
  const { item, season, episode, episodeTitle } = playback;

  const [seasons, setSeasons] = useState<SeasonGroup[]>(playback.seasons ?? []);
  const [drawerSeason, setDrawerSeason] = useState<number>(season);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [resolving, setResolving] = useState(true);
  const [frameReady, setFrameReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [resolvedTarget, setResolvedTarget] = useState<{ playId: number; isMovie: boolean } | null>(
    null
  );
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [sandboxed, setSandboxed] = useState(true);
  const [attemptIndex, setAttemptIndex] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  const watchedSet = useMemo(() => new Set(watchedEpisodeKeys), [watchedEpisodeKeys]);

  // Load seasons quietly in background if quick-played from a shelf card
  useEffect(() => {
    if (item.isFeatureFilm) {
      setSeasons([]);
      return;
    }
    if (playback.seasons && playback.seasons.length > 0) {
      setSeasons(playback.seasons);
      return;
    }
    let active = true;
    fetchMediaDetail(item)
      .then((detail) => {
        if (!active) return;
        if (detail.seasons.length > 0) setSeasons(detail.seasons);
      })
      .catch(() => {
        // silent
      });
    return () => {
      active = false;
    };
  }, [item.uid, item.isFeatureFilm]);

  useEffect(() => {
    setDrawerSeason(season);
  }, [season]);

  // Resolve silent numeric ID when title changes
  useEffect(() => {
    let active = true;
    setResolving(true);
    setUnavailable(false);
    setAttemptIndex(0);
    setStreamUrl(null);
    setFrameReady(false);

    resolvePlayableTarget(item)
      .then((target) => {
        if (!active) return;
        if (!target) {
          setUnavailable(true);
          setResolving(false);
          return;
        }
        setResolvedTarget(target);
      })
      .catch(() => {
        if (!active) return;
        setUnavailable(true);
        setResolving(false);
      });

    return () => {
      active = false;
    };
  }, [item.uid]);

  // Build stream URL (always starts at index 0 -> Cinezo Live ad-free automatically)
  useEffect(() => {
    if (!resolvedTarget) return;
    let active = true;
    setFrameReady(false);

    buildStreamUrl({
      playId: resolvedTarget.playId,
      isMovie: resolvedTarget.isMovie,
      season,
      episode,
      attemptIndex,
    }).then((res) => {
      if (!active) return;
      setStreamUrl(res.url);
      setSandboxed(res.sandboxed);
      setResolving(false);
    });

    // Safety timer so loading veil always clears cleanly
    const veilTimer = window.setTimeout(() => {
      if (active) setFrameReady(true);
    }, 3200);

    return () => {
      active = false;
      window.clearTimeout(veilTimer);
    };
  }, [resolvedTarget, season, episode, attemptIndex, reloadNonce]);

  // Lock page scroll & handle Escape
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (drawerOpen) setDrawerOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen, onClose]);

  // Flatten episodes for seamless prev/next binge transitions
  const flatEpisodes = useMemo<EpisodeItem[]>(() => {
    return seasons.flatMap((g) => g.episodes);
  }, [seasons]);

  const currentFlatIdx = useMemo(() => {
    return flatEpisodes.findIndex((e) => e.season === season && e.number === episode);
  }, [flatEpisodes, season, episode]);

  const prevEpisode = currentFlatIdx > 0 ? flatEpisodes[currentFlatIdx - 1] : null;
  const nextEpisode =
    currentFlatIdx >= 0 && currentFlatIdx < flatEpisodes.length - 1
      ? flatEpisodes[currentFlatIdx + 1]
      : null;

  const activeDrawerGroup = useMemo(
    () => seasons.find((g) => g.season === drawerSeason) ?? seasons[0],
    [seasons, drawerSeason]
  );

  const handleRestart = useCallback(() => {
    setFrameReady(false);
    setReloadNonce((n) => n + 1);
    onNotify('جارٍ إعادة التشغيل...');
  }, [onNotify]);

  const handleTryAlternate = useCallback(() => {
    setFrameReady(false);
    setAttemptIndex((idx) => idx + 1);
    onNotify('جارٍ تحسين العرض...');
  }, [onNotify]);

  const subtitleText = item.isFeatureFilm
    ? item.year || 'فيلم'
    : `الموسم ${season} · الحلقة ${episode}${episodeTitle ? ` — ${episodeTitle}` : ''}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`مشاهدة ${item.title}`}
      className="fixed inset-0 z-[70] bg-black flex flex-col select-none"
    >
      {/* Whisper-thin Apple cinema header bar */}
      <header className="h-14 sm:h-16 px-3 sm:px-6 bg-[#0a0a0c]/95 border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 sm:px-3.5 rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-[#f5f5f7] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span className="hidden sm:inline">رجوع</span>
          </button>

          <div className="min-w-0">
            <h1 dir="auto" className="text-[14px] sm:text-[15.5px] font-semibold text-[#f5f5f7] truncate leading-tight">
              {item.title}
            </h1>
            <p className="text-[11.5px] sm:text-[12px] text-[#86868b] truncate tabular-nums">
              {subtitleText}
            </p>
          </div>
        </div>

        {/* Clean consumer playback controls — zero technical jargon */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!item.isFeatureFilm && prevEpisode && (
            <button
              type="button"
              onClick={() => {
                setAttemptIndex(0);
                onChangeEpisode(
                  prevEpisode.season,
                  prevEpisode.number,
                  prevEpisode.title,
                  prevEpisode.still
                );
              }}
              title="الحلقة السابقة"
              aria-label="الحلقة السابقة"
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#f5f5f7] text-[12.5px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
              <span className="hidden lg:inline">السابقة</span>
            </button>
          )}

          {!item.isFeatureFilm && nextEpisode && (
            <button
              type="button"
              onClick={() => {
                setAttemptIndex(0);
                onChangeEpisode(
                  nextEpisode.season,
                  nextEpisode.number,
                  nextEpisode.title,
                  nextEpisode.still
                );
              }}
              title="الحلقة التالية"
              aria-label="الحلقة التالية"
              className="h-9 px-3 rounded-full bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[12.5px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">الحلقة التالية</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          {!item.isFeatureFilm && seasons.length > 0 && (
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className={`h-9 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                drawerOpen
                  ? 'bg-white/25 text-white'
                  : 'bg-white/[0.08] hover:bg-white/[0.16] text-[#f5f5f7]'
              }`}
            >
              <ListVideo className="w-4 h-4" />
              <span className="hidden md:inline">الحلقات</span>
            </button>
          )}

          {!unavailable && streamUrl && (
            <>
              <button
                type="button"
                onClick={handleRestart}
                title="إعادة التشغيل"
                aria-label="إعادة التشغيل"
                className="h-9 w-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#d1d1d6] hover:text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleTryAlternate}
                title="لا يعمل العرض؟ جرّب تحسين التشغيل"
                className="h-9 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#d1d1d6] hover:text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">تحسين التشغيل</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main video canvas */}
      <div className="relative flex-1 bg-black overflow-hidden">
        {unavailable ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <p className="text-xl font-semibold text-[#f5f5f7]">
              هذا العمل غير متاح للمشاهدة حالياً
            </p>
            <p className="mt-2 text-[14px] text-[#86868b] max-w-md leading-relaxed">
              نعمل على تحديث المكتبة باستمرار. يمكنك العودة واختيار عمل آخر للمشاهدة الفورية.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 h-11 px-7 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[14px] font-semibold transition-colors cursor-pointer"
            >
              العودة للتصفح
            </button>
          </div>
        ) : (
          <>
            {streamUrl && (
              <iframe
                key={`${streamUrl}-${reloadNonce}`}
                src={streamUrl}
                title={item.title}
                className="w-full h-full border-0 bg-black"
                allow="autoplay; fullscreen; encrypted-media; picture-in-picture; accelerometer; gyroscope"
                allowFullScreen
                referrerPolicy="no-referrer"
                {...(sandboxed
                  ? {
                      sandbox:
                        'allow-scripts allow-same-origin allow-forms allow-presentation',
                    }
                  : {})}
                onLoad={() => setFrameReady(true)}
              />
            )}

            {/* Smooth loading veil while frame warms up */}
            {(resolving || !frameReady) && (
              <div className="absolute inset-0 bg-[#050507] flex flex-col items-center justify-center gap-4 pointer-events-none transition-opacity duration-300">
                <Loader2 className="w-8 h-8 animate-spin text-[#f5f5f7]" strokeWidth={1.75} />
                <p className="text-[14px] text-[#a1a1a6]">جارٍ تجهيز المشاهدة...</p>
              </div>
            )}
          </>
        )}

        {/* Slide-over Apple glass Episodes drawer */}
        {drawerOpen && !item.isFeatureFilm && seasons.length > 0 && (
          <aside
            aria-label="قائمة الحلقات"
            className="absolute inset-y-0 left-0 z-20 w-full max-w-sm sm:max-w-md apple-glass border-r border-white/[0.12] flex flex-col shadow-2xl"
          >
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[#f5f5f7]">الحلقات</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="إغلاق قائمة الحلقات"
                className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.18] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {seasons.length > 1 && (
              <div className="px-4 py-3 border-b border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {seasons.map((group) => (
                  <button
                    key={group.season}
                    type="button"
                    onClick={() => setDrawerSeason(group.season)}
                    className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors cursor-pointer ${
                      group.season === activeDrawerGroup?.season
                        ? 'bg-[#f5f5f7] text-[#08080a]'
                        : 'bg-white/[0.07] text-[#a1a1a6] hover:text-white'
                    }`}
                  >
                    {group.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {activeDrawerGroup?.episodes.map((ep) => {
                const isPlaying = ep.season === season && ep.number === episode;
                const isWatched = watchedSet.has(episodeKey(ep.season, ep.number));
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      setAttemptIndex(0);
                      setDrawerOpen(false);
                      onChangeEpisode(ep.season, ep.number, ep.title, ep.still);
                    }}
                    className={`w-full p-2 rounded-xl flex items-center gap-3 text-right transition-colors cursor-pointer ${
                      isPlaying
                        ? 'bg-white/[0.16] ring-1 ring-white/[0.22]'
                        : 'hover:bg-white/[0.07]'
                    }`}
                  >
                    <div className="relative w-28 aspect-video rounded-lg overflow-hidden shrink-0 bg-[#141417]">
                      <MediaImage
                        src={ep.still || item.backdrop || item.poster}
                        fallbackSrc={item.backdrop || item.poster}
                        alt={ep.title}
                        compactFallback
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11.5px] text-[#a1a1a6] tabular-nums">
                        <span className={isPlaying ? 'text-[#0a84ff] font-semibold' : ''}>
                          {isPlaying ? `يُعرض الآن · ح${ep.number}` : `الحلقة ${ep.number}`}
                        </span>
                        {isWatched && !isPlaying && (
                          <CheckCircle2 className="w-3 h-3 text-[#a1a1a6]" />
                        )}
                      </div>
                      <p dir="auto" className="text-[13.5px] font-medium text-[#f5f5f7] truncate mt-0.5">
                        {ep.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
