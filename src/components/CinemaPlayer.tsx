import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ListVideo,
  Loader2,
  RefreshCw,
  Server,
  X,
} from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatSeasonLabel } from '../data/localization';
import { fetchMediaDetail, resolvePlayableTarget } from '../services/mediaCatalog';
import { buildStreamUrl, getAnonymizedServerOptions } from '../services/playbackEngine';
import { episodeKey } from '../services/userLibrary';
import type {
  AppLanguage,
  EpisodeItem,
  MediaItem,
  PlaybackState,
  SeasonGroup,
} from '../types/media';
import { MediaImage } from './MediaImage';

interface CinemaPlayerProps {
  playback: PlaybackState;
  watchedEpisodeKeys: string[];
  lang: AppLanguage;
  preferredSourceIndex: number;
  autoPlayNext?: boolean;
  onClose: () => void;
  onChangeEpisode: (
    season: number,
    episode: number,
    episodeTitle?: string,
    still?: string | null
  ) => void;
  onDownloadCurrent: (
    item: MediaItem,
    season: number,
    episode: number,
    seasons: SeasonGroup[]
  ) => void;
  onNotify: (message: string) => void;
}

/**
 * Fullscreen ad-free cinema player with anonymized server selection and quick download trigger.
 * Never displays raw source URLs or provider brand names.
 */
export const CinemaPlayer: React.FC<CinemaPlayerProps> = ({
  playback,
  watchedEpisodeKeys,
  lang,
  preferredSourceIndex,
  autoPlayNext = true,
  onClose,
  onChangeEpisode,
  onDownloadCurrent,
  onNotify,
}) => {
  const strings = getStrings(lang);
  const { item, season, episode, episodeTitle } = playback;
  const serverOptions = useMemo(() => getAnonymizedServerOptions(lang), [lang]);

  const [seasons, setSeasons] = useState<SeasonGroup[]>(playback.seasons ?? []);
  const [drawerSeason, setDrawerSeason] = useState<number>(season);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [serverMenuOpen, setServerMenuOpen] = useState(false);

  const [selectedSourceIndex, setSelectedSourceIndex] = useState<number>(preferredSourceIndex);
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

  useEffect(() => {
    setSelectedSourceIndex(preferredSourceIndex);
  }, [preferredSourceIndex]);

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
      preferredSourceIndex: selectedSourceIndex,
      lang,
    }).then((res) => {
      if (!active) return;
      setStreamUrl(res.url);
      setSandboxed(res.sandboxed);
      setResolving(false);
    });

    const veilTimer = window.setTimeout(() => {
      if (active) setFrameReady(true);
    }, 3200);

    return () => {
      active = false;
      window.clearTimeout(veilTimer);
    };
  }, [resolvedTarget, season, episode, attemptIndex, reloadNonce, selectedSourceIndex, lang]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (serverMenuOpen) setServerMenuOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen, serverMenuOpen, onClose]);

  const flatEpisodes = useMemo<EpisodeItem[]>(() => {
    return seasons.flatMap((g) => g.episodes);
  }, [seasons]);

  const currentFlatIdx = useMemo(() => {
    return flatEpisodes.findIndex((e) => e.season === season && e.number === episode);
  }, [flatEpisodes, season, episode]);

  const prevEpisode = currentFlatIdx > 0 ? flatEpisodes[currentFlatIdx - 1] : null;
  const nextEpisode =
    autoPlayNext && currentFlatIdx >= 0 && currentFlatIdx < flatEpisodes.length - 1
      ? flatEpisodes[currentFlatIdx + 1]
      : null;

  const activeDrawerGroup = useMemo(
    () => seasons.find((g) => g.season === drawerSeason) ?? seasons[0],
    [seasons, drawerSeason]
  );

  const handleRestart = useCallback(() => {
    setFrameReady(false);
    setReloadNonce((n) => n + 1);
    onNotify(strings.player.preparing);
  }, [onNotify, strings.player.preparing]);

  const handleSelectServer = (idx: number) => {
    setServerMenuOpen(false);
    setSelectedSourceIndex(idx);
    setAttemptIndex(0);
    setFrameReady(false);
    const chosen = serverOptions.find((s) => s.index === idx);
    if (chosen) {
      onNotify(chosen.label);
    }
  };

  const subtitleText = item.isFeatureFilm
    ? item.year || strings.nav.movies
    : `${formatSeasonLabel(season, lang)} · ${strings.detail.episodeWord} ${episode}${
        episodeTitle ? ` — ${episodeTitle}` : ''
      }`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-[70] bg-black flex flex-col select-none"
    >
      {/* Header bar */}
      <header className="h-14 sm:h-16 px-3 sm:px-6 bg-[#0a0a0c]/95 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 sm:px-3.5 rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-[#f5f5f7] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'en' ? (
              <ArrowLeft className="w-4 h-4" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">{strings.player.back}</span>
          </button>

          <div className="min-w-0">
            <h1
              dir="auto"
              className="text-[14px] sm:text-[15.5px] font-semibold text-[#f5f5f7] truncate leading-tight"
            >
              {item.title}
            </h1>
            <p className="text-[11.5px] sm:text-[12px] text-[#86868b] truncate tabular-nums">
              {subtitleText}
            </p>
          </div>
        </div>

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
              title={strings.player.prevEp}
              aria-label={strings.player.prevEp}
              className="h-9 w-9 sm:w-auto sm:px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#f5f5f7] text-[12.5px] font-medium inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
              <span className="hidden lg:inline">{strings.player.prevEp}</span>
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
              title={strings.player.nextEp}
              aria-label={strings.player.nextEp}
              className="h-9 px-3 rounded-full bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[12.5px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="hidden sm:inline">{strings.player.nextEp}</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          {!item.isFeatureFilm && seasons.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setServerMenuOpen(false);
                setDrawerOpen((v) => !v);
              }}
              className={`h-9 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                drawerOpen
                  ? 'bg-white/25 text-white'
                  : 'bg-white/[0.08] hover:bg-white/[0.16] text-[#f5f5f7]'
              }`}
            >
              <ListVideo className="w-4 h-4" />
              <span className="hidden md:inline">{strings.player.episodes}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onDownloadCurrent(item, season, episode, seasons)}
            title={strings.player.download}
            aria-label={strings.player.download}
            className="h-9 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#f5f5f7] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span className="hidden md:inline">{strings.player.download}</span>
          </button>

          {!unavailable && streamUrl && (
            <>
              <button
                type="button"
                onClick={handleRestart}
                title={strings.player.restart}
                aria-label={strings.player.restart}
                className="h-9 w-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#d1d1d6] hover:text-white inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setServerMenuOpen((v) => !v);
                }}
                title={strings.player.switchServer}
                className={`h-9 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  serverMenuOpen
                    ? 'bg-[#0a84ff] text-white'
                    : 'bg-white/[0.08] hover:bg-white/[0.16] text-[#d1d1d6] hover:text-white'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{strings.player.switchServer}</span>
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
              {strings.player.unavailableTitle}
            </p>
            <p className="mt-2 text-[14px] text-[#86868b] max-w-md leading-relaxed">
              {strings.player.unavailableDesc}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 h-11 px-7 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[14px] font-semibold transition-colors cursor-pointer"
            >
              {strings.player.backToBrowse}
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

            {(resolving || !frameReady) && (
              <div className="absolute inset-0 bg-[#050507] flex flex-col items-center justify-center gap-4 pointer-events-none transition-opacity duration-300">
                <Loader2 className="w-8 h-8 animate-spin text-[#f5f5f7]" strokeWidth={1.75} />
                <p className="text-[14px] text-[#a1a1a6]">{strings.player.preparing}</p>
              </div>
            )}
          </>
        )}

        {/* Anonymized Server Switcher drawer (never reveals URLs or provider names) */}
        {serverMenuOpen && (
          <aside
            aria-label={strings.player.serversTitle}
            className={`absolute inset-y-0 ${
              lang === 'en' ? 'right-0 border-l' : 'left-0 border-r'
            } z-30 w-full max-w-xs sm:max-w-sm apple-glass border-white/[0.12] flex flex-col shadow-2xl`}
          >
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <h2 className="text-[15.5px] font-semibold text-[#f5f5f7]">
                {strings.player.serversTitle}
              </h2>
              <button
                type="button"
                onClick={() => setServerMenuOpen(false)}
                aria-label={strings.detail.close}
                className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.18] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {serverOptions.map((opt) => {
                const active = selectedSourceIndex === opt.index;
                return (
                  <button
                    key={opt.index}
                    type="button"
                    onClick={() => handleSelectServer(opt.index)}
                    className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/50 text-[#f5f5f7]'
                        : 'bg-white/[0.04] hover:bg-white/[0.09] text-[#d1d1d6]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium truncate">{opt.label}</p>
                      <p className="text-[11px] text-[#86868b] mt-0.5">{opt.badge}</p>
                    </div>
                    {active && <Check className="w-4 h-4 text-[#0a84ff] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Slide-over Episodes drawer */}
        {drawerOpen && !item.isFeatureFilm && seasons.length > 0 && (
          <aside
            aria-label={strings.player.episodes}
            className={`absolute inset-y-0 ${
              lang === 'en' ? 'right-0 border-l' : 'left-0 border-r'
            } z-20 w-full max-w-sm sm:max-w-md apple-glass border-white/[0.12] flex flex-col shadow-2xl`}
          >
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[#f5f5f7]">
                {strings.player.episodes}
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={strings.detail.close}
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
                    {formatSeasonLabel(group.season, lang)}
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
                    className={`w-full p-2 rounded-xl flex items-center gap-3 text-start transition-colors cursor-pointer ${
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
                          {isPlaying
                            ? `${strings.player.nowPlaying} · E${ep.number}`
                            : `${strings.detail.episodeWord} ${ep.number}`}
                        </span>
                        {isWatched && !isPlaying && (
                          <CheckCircle2 className="w-3 h-3 text-[#a1a1a6]" />
                        )}
                      </div>
                      <p
                        dir="auto"
                        className="text-[13.5px] font-medium text-[#f5f5f7] truncate mt-0.5"
                      >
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
