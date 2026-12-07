import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import type {
  FragmentLoaderContext,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderContext,
  LoaderStats,
  PlaylistLoaderContext,
} from 'hls.js';
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Gauge,
  ListVideo,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Server,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatSeasonLabel } from '../data/localization';
import { fetchMediaDetail, resolvePlayableTarget } from '../services/mediaCatalog';
import {
  assembleOfflineMp4Blob,
  getOfflineFileData,
  getOfflinePackage,
  makeOfflineId,
  offlineLibrary,
  useOfflineLibrary,
} from '../services/offlineLibrary';
import { buildStreamUrl, getAnonymizedServerOptions } from '../services/playbackEngine';
import { episodeKey } from '../services/userLibrary';
import type {
  AppLanguage,
  ArabicServerLink,
  EpisodeItem,
  MediaItem,
  OfflineDownloadRecord,
  PlaybackState,
  SeasonGroup,
} from '../types/media';
import { MediaImage } from './MediaImage';

interface CinemaPlayerProps {
  playback: PlaybackState;
  watchedEpisodeKeys: string[];
  lang: AppLanguage;
  preferredSourceIndex: number;
  preferredSubtitleLang?: 'ar' | 'en' | 'off';
  autoPlayNext?: boolean;
  onClose: () => void;
  onChangeEpisode: (
    season: number,
    episode: number,
    episodeTitle?: string,
    still?: string | null,
    offlineDownloadId?: string,
    arabicEpisodeUrl?: string
  ) => void;
  onDownloadCurrent: (
    item: MediaItem,
    season: number,
    episode: number,
    seasons: SeasonGroup[]
  ) => void;
  onNotify: (message: string) => void;
}

function createOfflineHlsLoaderClass(pkg: OfflineDownloadRecord) {
  return class OfflineIdbLoader {
    private aborted = false;
    public context: LoaderContext | null = null;
    public stats: LoaderStats = {
      aborted: false,
      loaded: 0,
      retry: 0,
      total: 0,
      chunkCount: 0,
      bwEstimate: 0,
      loading: { start: 0, first: 0, end: 0 },
      parsing: { start: 0, end: 0 },
      buffering: { start: 0, first: 0, end: 0 },
    };

    destroy() {
      this.aborted = true;
    }

    abort() {
      this.aborted = true;
      this.stats.aborted = true;
    }

    async load(
      context: LoaderContext | PlaylistLoaderContext | FragmentLoaderContext,
      _config: LoaderConfiguration,
      callbacks: LoaderCallbacks<LoaderContext>
    ) {
      this.context = context;
      this.aborted = false;
      const now = performance.now();
      this.stats.loading = { start: now, first: now, end: now };

      const rawUrl = context.url;
      const cleanName = rawUrl.split('?')[0].split('/').pop() || '';

      try {
        if (cleanName === 'master.m3u8' || cleanName === 'video.m3u8' || cleanName === 'audio.m3u8') {
          const text =
            cleanName === 'master.m3u8'
              ? pkg.masterM3u8
              : cleanName === 'video.m3u8'
              ? pkg.videoM3u8
              : pkg.audioM3u8;

          if (!text) {
            callbacks.onError({ code: 404, text: 'Playlist not found' }, context, null, this.stats);
            return;
          }
          if (this.aborted) return;
          const end = performance.now();
          this.stats.loaded = text.length;
          this.stats.total = text.length;
          this.stats.loading.end = end;
          callbacks.onSuccess({ url: rawUrl, data: text }, this.stats, context, null);
          return;
        }

        const data = await getOfflineFileData(pkg.id, cleanName);
        if (this.aborted) return;
        if (!data) {
          callbacks.onError({ code: 404, text: 'Segment missing' }, context, null, this.stats);
          return;
        }

        const end = performance.now();
        this.stats.loaded = data.byteLength;
        this.stats.total = data.byteLength;
        this.stats.loading.first = end;
        this.stats.loading.end = end;
        callbacks.onSuccess({ url: rawUrl, data }, this.stats, context, null);
      } catch {
        if (!this.aborted) {
          callbacks.onError({ code: 500, text: 'Offline read error' }, context, null, this.stats);
        }
      }
    }
  };
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const CinemaPlayer: React.FC<CinemaPlayerProps> = ({
  playback,
  watchedEpisodeKeys,
  lang,
  preferredSourceIndex,
  preferredSubtitleLang = 'ar',
  autoPlayNext = true,
  onClose,
  onChangeEpisode,
  onDownloadCurrent,
  onNotify,
}) => {
  const strings = getStrings(lang);
  const { item, season, episode, episodeTitle } = playback;
  const serverOptions = useMemo(() => getAnonymizedServerOptions(lang), [lang]);
  const { completedDownloads, initialized: offlineInitialized } = useOfflineLibrary();

  const [seasons, setSeasons] = useState<SeasonGroup[]>(playback.seasons ?? []);
  const [drawerSeason, setDrawerSeason] = useState<number>(season);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [serverMenuOpen, setServerMenuOpen] = useState(false);

  // Detect offline downloaded package (either explicitly launched or matching completed ID when offline)
  const matchedOfflineId = useMemo(() => {
    if (playback.offlineDownloadId) return playback.offlineDownloadId;
    const candidateId = makeOfflineId(item.uid, item.isFeatureFilm, season, episode);
    const hasSaved = completedDownloads.some((d) => d.id === candidateId);
    if (hasSaved && typeof navigator !== 'undefined' && !navigator.onLine) {
      return candidateId;
    }
    return undefined;
  }, [playback.offlineDownloadId, item.uid, item.isFeatureFilm, season, episode, completedDownloads]);

  const [offlinePkg, setOfflinePkg] = useState<OfflineDownloadRecord | null>(null);
  const [offlineReady, setOfflineReady] = useState(false);

  // Native HTML5 / HLS.js offline video state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [activeSubLang, setActiveSubLang] = useState<string>(preferredSubtitleLang);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [subMenuOpen, setSubMenuOpen] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const controlsHideTimer = useRef<number | null>(null);

  // Online stream & Arabic/Asian servers state
  const [selectedSourceIndex, setSelectedSourceIndex] = useState<number>(preferredSourceIndex);
  const [resolving, setResolving] = useState(true);
  const [frameReady, setFrameReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [resolvedTarget, setResolvedTarget] = useState<{
    playId: number;
    isMovie: boolean;
    imdbId?: string;
    arabicUrl?: string;
  } | null>(null);
  const [arabicServers, setArabicServers] = useState<ArabicServerLink[]>([]);
  const [selectedArabicIdx, setSelectedArabicIdx] = useState(0);
  const [directMp4Url, setDirectMp4Url] = useState<string | null>(null);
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
        if (active && detail.seasons.length > 0) setSeasons(detail.seasons);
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

  // Load offline package (wait for IDB initialization if offline)
  useEffect(() => {
    const candidateId = matchedOfflineId || makeOfflineId(item.uid, item.isFeatureFilm, season, episode);
    const shouldTryOffline =
      Boolean(matchedOfflineId) || (typeof navigator !== 'undefined' && !navigator.onLine);
    if (!shouldTryOffline) {
      setOfflinePkg(null);
      setOfflineReady(false);
      return;
    }
    if (!offlineInitialized && !matchedOfflineId) return;

    let active = true;
    setResolving(true);
    setUnavailable(false);
    getOfflinePackage(candidateId).then((pkg) => {
      if (!active) return;
      const isValidHls = Boolean(pkg && pkg.status === 'completed' && pkg.masterM3u8 && pkg.videoM3u8);
      const isValidMp4 = Boolean(
        pkg && pkg.status === 'completed' && pkg.packageType === 'mp4' && pkg.mp4ChunkKeys?.length
      );
      if (pkg && (isValidHls || isValidMp4)) {
        setOfflinePkg(pkg);
        setDuration(pkg.durationSec || 0);
        setResolving(false);
        setUnavailable(false);
        if (preferredSubtitleLang === 'off') {
          setActiveSubLang('off');
        } else {
          const prefSub = pkg.subtitles?.find((s) => s.lang === preferredSubtitleLang);
          const fallbackSub = pkg.subtitles?.[0];
          setActiveSubLang(prefSub?.lang ?? fallbackSub?.lang ?? 'off');
        }
      } else {
        setOfflinePkg(null);
        setUnavailable(true);
        setResolving(false);
      }
    });
    return () => {
      active = false;
    };
  }, [matchedOfflineId, offlineInitialized, item.uid, item.isFeatureFilm, season, episode, preferredSubtitleLang]);

  // Initialize hls.js, Safari SW HLS, or Chunked MP4 offline playback
  useEffect(() => {
    if (!offlinePkg || !videoRef.current) return;
    const video = videoRef.current;
    let hls: Hls | null = null;
    let mp4BlobUrl: string | null = null;
    let active = true;
    const trackUrls: string[] = [];

    // Attach offline VTT subtitle tracks
    while (video.firstChild) video.removeChild(video.firstChild);
    if (offlinePkg.subtitles && offlinePkg.subtitles.length > 0) {
      for (const sub of offlinePkg.subtitles) {
        const blob = new Blob([sub.vtt], { type: 'text/vtt;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        trackUrls.push(url);
        const trackEl = document.createElement('track');
        trackEl.kind = 'subtitles';
        trackEl.label = sub.label;
        trackEl.srclang = sub.lang;
        trackEl.src = url;
        trackEl.default = sub.lang === activeSubLang;
        video.appendChild(trackEl);
      }
    }

    const startTime =
      offlinePkg.savedPositionSec && offlinePkg.savedPositionSec > 5
        ? offlinePkg.savedPositionSec
        : 0;

    if (offlinePkg.packageType === 'mp4') {
      const swMp4Url = `/offline-hls/${encodeURIComponent(offlinePkg.id)}/video.mp4`;
      const fallbackToBlob = async () => {
        const blob = await assembleOfflineMp4Blob(offlinePkg);
        if (!active || !blob) return;
        mp4BlobUrl = URL.createObjectURL(blob);
        video.src = mp4BlobUrl;
        if (startTime > 0) video.currentTime = startTime;
        setOfflineReady(true);
        video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      };

      // Use Service Worker streaming route if controlled, otherwise direct Blob assembly
      if (navigator.serviceWorker?.controller) {
        video.onerror = () => {
          video.onerror = null;
          void fallbackToBlob();
        };
        video.src = swMp4Url;
        if (startTime > 0) video.currentTime = startTime;
        setOfflineReady(true);
        video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      } else {
        void fallbackToBlob();
      }
    } else if (Hls.isSupported()) {
      const LoaderCls = createOfflineHlsLoaderClass(offlinePkg);
      hls = new Hls({
        enableWorker: false,
        loader: LoaderCls as unknown as typeof Hls.DefaultConfig.loader,
        startPosition: startTime,
        maxBufferLength: 30,
      });
      hls.loadSource('offline://media/master.m3u8');
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setOfflineReady(true);
        video.playbackRate = playbackRate;
        video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (data.fatal) {
          video.src = `/offline-hls/${encodeURIComponent(offlinePkg.id)}/master.m3u8`;
          setOfflineReady(true);
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = `/offline-hls/${encodeURIComponent(offlinePkg.id)}/master.m3u8`;
      if (startTime > 0) {
        video.currentTime = startTime;
      }
      setOfflineReady(true);
      video.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }

    return () => {
      active = false;
      video.onerror = null;
      if (hls) hls.destroy();
      if (mp4BlobUrl) URL.revokeObjectURL(mp4BlobUrl);
      for (const u of trackUrls) URL.revokeObjectURL(u);
    };
  }, [offlinePkg]);

  // Sync subtitle track selection
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks) return;
    for (let i = 0; i < video.textTracks.length; i++) {
      const tt = video.textTracks[i];
      tt.mode = tt.language === activeSubLang ? 'showing' : 'disabled';
    }
  }, [activeSubLang, offlineReady]);

  // Sync playback rate
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = playbackRate;
  }, [playbackRate]);

  // Resolve current episode's Arabic URL if available
  const activeEpisodeArabicUrl = useMemo(() => {
    if (playback.arabicEpisodeUrl) return playback.arabicEpisodeUrl;
    const epObj = seasons
      .find((s) => s.season === season)
      ?.episodes.find((e) => e.number === episode);
    return epObj?.arabicEpisodeUrl || item.arabicUrl;
  }, [playback.arabicEpisodeUrl, seasons, season, episode, item.arabicUrl]);

  // Online stream setup (only when NOT in offline mode)
  useEffect(() => {
    if (matchedOfflineId || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    let active = true;
    setResolving(true);
    setUnavailable(false);
    setAttemptIndex(0);
    setStreamUrl(null);
    setDirectMp4Url(null);
    setArabicServers([]);
    setSelectedArabicIdx(0);
    setFrameReady(false);

    resolvePlayableTarget(item)
      .then((target) => {
        if (!active) return;
        if (!target && !activeEpisodeArabicUrl) {
          setUnavailable(true);
          setResolving(false);
          return;
        }
        setResolvedTarget(
          target ?? {
            playId: 0,
            isMovie: item.isFeatureFilm,
            arabicUrl: activeEpisodeArabicUrl,
          }
        );
      })
      .catch(() => {
        if (!active) return;
        setUnavailable(true);
        setResolving(false);
      });

    return () => {
      active = false;
    };
  }, [item.uid, matchedOfflineId, activeEpisodeArabicUrl]);

  useEffect(() => {
    if (matchedOfflineId || !resolvedTarget) return;
    let active = true;
    setFrameReady(false);

    const arabicUrlToResolve = activeEpisodeArabicUrl || resolvedTarget.arabicUrl;

    if (arabicUrlToResolve && resolvedTarget.playId <= 0) {
      fetch(`/api/streams/arabic?url=${encodeURIComponent(arabicUrlToResolve)}`)
        .then((r) => (r.ok ? r.json() : { servers: [] }))
        .then((data: { servers?: ArabicServerLink[] }) => {
          if (!active) return;
          const srvList = data.servers ?? [];
          if (srvList.length === 0) {
            setUnavailable(true);
            setResolving(false);
            return;
          }
          setArabicServers(srvList);
          const pick = srvList[selectedArabicIdx] ?? srvList[0];
          if (pick.kind === 'mp4') {
            setDirectMp4Url(pick.url);
            setStreamUrl(null);
            setFrameReady(true);
          } else {
            setDirectMp4Url(null);
            setStreamUrl(pick.url);
            setSandboxed(true);
          }
          setResolving(false);
        })
        .catch(() => {
          if (active) {
            setUnavailable(true);
            setResolving(false);
          }
        });
      const veilTimer = window.setTimeout(() => {
        if (active) setFrameReady(true);
      }, 2800);
      return () => {
        active = false;
        window.clearTimeout(veilTimer);
      };
    }

    if (resolvedTarget.playId <= 0) {
      setUnavailable(true);
      setResolving(false);
      return;
    }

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
      setDirectMp4Url(null);
      setStreamUrl(res.url);
      setSandboxed(res.sandboxed);
      setResolving(false);
    });

    const veilTimer = window.setTimeout(() => {
      if (active) setFrameReady(true);
    }, 2800);

    return () => {
      active = false;
      window.clearTimeout(veilTimer);
    };
  }, [
    matchedOfflineId,
    resolvedTarget,
    activeEpisodeArabicUrl,
    selectedArabicIdx,
    season,
    episode,
    attemptIndex,
    reloadNonce,
    selectedSourceIndex,
    lang,
  ]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (serverMenuOpen) setServerMenuOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (subMenuOpen) setSubMenuOpen(false);
        else if (speedMenuOpen) setSpeedMenuOpen(false);
        else onClose();
      } else if (offlinePkg && videoRef.current) {
        if (e.key === ' ' || e.key.toLowerCase() === 'k') {
          e.preventDefault();
          if (videoRef.current.paused) void videoRef.current.play();
          else videoRef.current.pause();
        } else if (e.key === 'ArrowLeft') {
          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime + (lang === 'ar' ? 10 : -10));
        } else if (e.key === 'ArrowRight') {
          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime + (lang === 'ar' ? -10 : 10));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen, serverMenuOpen, subMenuOpen, speedMenuOpen, offlinePkg, lang, onClose]);

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsHideTimer.current) window.clearTimeout(controlsHideTimer.current);
    controlsHideTimer.current = window.setTimeout(() => {
      if (playing && !subMenuOpen && !speedMenuOpen) {
        setControlsVisible(false);
      }
    }, 3200);
  }, [playing, subMenuOpen, speedMenuOpen]);

  const flatEpisodes = useMemo<EpisodeItem[]>(() => seasons.flatMap((g) => g.episodes), [seasons]);
  const currentFlatIdx = useMemo(
    () => flatEpisodes.findIndex((e) => e.season === season && e.number === episode),
    [flatEpisodes, season, episode]
  );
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
    if (offlinePkg && videoRef.current) {
      videoRef.current.currentTime = 0;
      void videoRef.current.play();
      return;
    }
    setFrameReady(false);
    setReloadNonce((n) => n + 1);
    onNotify(strings.player.preparing);
  }, [offlinePkg, onNotify, strings.player.preparing]);

  const handleSelectServer = (idx: number) => {
    setServerMenuOpen(false);
    setSelectedSourceIndex(idx);
    setAttemptIndex(0);
    setFrameReady(false);
    const chosen = serverOptions.find((s) => s.index === idx);
    if (chosen) onNotify(chosen.label);
  };

  const toggleFullscreen = () => {
    const el = playerContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      setIsFullscreen(false);
    } else {
      void el.requestFullscreen?.();
      setIsFullscreen(true);
    }
  };

  const subtitleText = item.isFeatureFilm
    ? item.year || strings.nav.movies
    : `${formatSeasonLabel(season, lang)} · ${strings.detail.episodeWord} ${episode}${
        episodeTitle ? ` — ${episodeTitle}` : ''
      }`;

  return (
    <div
      ref={playerContainerRef}
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-[70] bg-black flex flex-col select-none"
      onMouseMove={offlinePkg ? bumpControls : undefined}
      onTouchStart={offlinePkg ? bumpControls : undefined}
    >
      {/* Header bar */}
      <header className="h-14 sm:h-16 px-3 sm:px-6 bg-[#0a0a0c]/95 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 sm:px-3.5 rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-[#f5f5f7] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'en' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
            <span className="hidden sm:inline">{strings.player.back}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1
                dir="auto"
                className="text-[14px] sm:text-[15.5px] font-semibold text-[#f5f5f7] truncate leading-tight"
              >
                {item.title}
              </h1>
              {offlinePkg && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-[#30d158] shrink-0">
                  <WifiOff className="w-3 h-3" />
                  <span>{strings.player.offlineMode}</span>
                </span>
              )}
            </div>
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
                const offId = makeOfflineId(item.uid, false, prevEpisode.season, prevEpisode.number);
                const hasOff = completedDownloads.some((d) => d.id === offId);
                onChangeEpisode(
                  prevEpisode.season,
                  prevEpisode.number,
                  prevEpisode.title,
                  prevEpisode.still,
                  hasOff ? offId : undefined,
                  prevEpisode.arabicEpisodeUrl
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
                const offId = makeOfflineId(item.uid, false, nextEpisode.season, nextEpisode.number);
                const hasOff = completedDownloads.some((d) => d.id === offId);
                onChangeEpisode(
                  nextEpisode.season,
                  nextEpisode.number,
                  nextEpisode.title,
                  nextEpisode.still,
                  hasOff ? offId : undefined,
                  nextEpisode.arabicEpisodeUrl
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

          {!offlinePkg && (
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
          )}

          {!unavailable && (streamUrl || directMp4Url || offlinePkg) && (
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

              {!offlinePkg && (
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
              )}
            </>
          )}
        </div>
      </header>

      {/* Main video canvas */}
      <div className="relative flex-1 bg-black overflow-hidden">
        {unavailable ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <p className="text-xl font-semibold text-[#f5f5f7]">{strings.player.unavailableTitle}</p>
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
        ) : offlinePkg ? (
          /* Built-in YouTube-style Offline Video Player */
          <div className="relative w-full h-full flex items-center justify-center bg-black">
            <video
              ref={videoRef}
              playsInline
              className="w-full h-full object-contain bg-black cursor-pointer"
              onClick={() => {
                if (!videoRef.current) return;
                if (videoRef.current.paused) void videoRef.current.play();
                else videoRef.current.pause();
                bumpControls();
              }}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onTimeUpdate={(e) => {
                const t = e.currentTarget.currentTime;
                setCurrentTime(t);
                if (Math.floor(t) % 5 === 0) {
                  void offlineLibrary.savePlaybackPosition(offlinePkg.id, t);
                }
              }}
              onLoadedMetadata={(e) => {
                if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                  setDuration(e.currentTarget.duration);
                }
              }}
            />

            {!offlineReady && (
              <div className="absolute inset-0 bg-[#050507] flex flex-col items-center justify-center gap-3 pointer-events-none">
                <Loader2 className="w-8 h-8 animate-spin text-[#f5f5f7]" />
                <p className="text-[13.5px] text-[#a1a1a6]">{strings.player.preparing}</p>
              </div>
            )}

            {/* Offline Custom Controls Overlay */}
            <div
              className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent px-4 sm:px-8 pb-5 pt-16 transition-opacity duration-200 ${
                controlsVisible || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              {/* Timeline Seek Bar */}
              <div dir="ltr" className="flex items-center gap-3 mb-3">
                <span className="text-[12px] text-[#d1d1d6] tabular-nums w-12 text-right">
                  {formatClock(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, duration)}
                  step={0.5}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => {
                    const nextT = Number(e.target.value);
                    setCurrentTime(nextT);
                    if (videoRef.current) videoRef.current.currentTime = nextT;
                  }}
                  aria-label="Seek"
                  className="flex-1 h-1.5 accent-[#0a84ff] cursor-pointer"
                />
                <span className="text-[12px] text-[#86868b] tabular-nums w-12">
                  {formatClock(duration)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!videoRef.current) return;
                      if (videoRef.current.paused) void videoRef.current.play();
                      else videoRef.current.pause();
                    }}
                    aria-label={playing ? 'Pause' : 'Play'}
                    className="w-10 h-10 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center hover:bg-white cursor-pointer"
                  >
                    {playing ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current mr-[-1px]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (videoRef.current) {
                        videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10);
                      }
                    }}
                    aria-label="-10s"
                    className="w-9 h-9 rounded-full bg-white/[0.1] hover:bg-white/[0.2] text-white flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (videoRef.current) {
                        videoRef.current.currentTime = Math.min(
                          duration || 99999,
                          videoRef.current.currentTime + 10
                        );
                      }
                    }}
                    aria-label="+10s"
                    className="w-9 h-9 rounded-full bg-white/[0.1] hover:bg-white/[0.2] text-white flex items-center justify-center cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!videoRef.current) return;
                      const nextMute = !muted;
                      videoRef.current.muted = nextMute;
                      setMuted(nextMute);
                    }}
                    aria-label="Mute"
                    className="w-9 h-9 rounded-full bg-white/[0.1] hover:bg-white/[0.2] text-white flex items-center justify-center cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex items-center gap-2 relative">
                  {/* Playback Speed Picker */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setSubMenuOpen(false);
                        setSpeedMenuOpen((v) => !v);
                      }}
                      className="h-9 px-3 rounded-full bg-white/[0.1] hover:bg-white/[0.2] text-white text-[12px] font-medium inline-flex items-center gap-1.5 tabular-nums cursor-pointer"
                    >
                      <Gauge className="w-3.5 h-3.5" />
                      <span>{playbackRate}x</span>
                    </button>
                    {speedMenuOpen && (
                      <div className="absolute bottom-11 left-0 w-28 rounded-xl bg-[#16161b] border border-white/[0.12] p-1 shadow-2xl z-30">
                        {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => {
                              setPlaybackRate(rate);
                              setSpeedMenuOpen(false);
                            }}
                            className={`w-full px-3 py-1.5 rounded-lg text-[12.5px] text-start tabular-nums flex items-center justify-between cursor-pointer ${
                              playbackRate === rate
                                ? 'bg-[#0a84ff] text-white'
                                : 'text-[#d1d1d6] hover:bg-white/[0.08]'
                            }`}
                          >
                            <span>{rate}x</span>
                            {playbackRate === rate && <Check className="w-3 h-3" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Offline Subtitles Picker */}
                  {offlinePkg.subtitles && offlinePkg.subtitles.length > 0 && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setSpeedMenuOpen(false);
                          setSubMenuOpen((v) => !v);
                        }}
                        aria-label="Subtitles"
                        className={`h-9 px-3 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                          activeSubLang !== 'off'
                            ? 'bg-[#0a84ff] text-white'
                            : 'bg-white/[0.1] hover:bg-white/[0.2] text-white'
                        }`}
                      >
                        <Captions className="w-4 h-4" />
                      </button>
                      {subMenuOpen && (
                        <div className="absolute bottom-11 left-0 w-36 rounded-xl bg-[#16161b] border border-white/[0.12] p-1 shadow-2xl z-30">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSubLang('off');
                              setSubMenuOpen(false);
                            }}
                            className={`w-full px-3 py-1.5 rounded-lg text-[12.5px] text-start cursor-pointer ${
                              activeSubLang === 'off'
                                ? 'bg-[#0a84ff] text-white'
                                : 'text-[#d1d1d6] hover:bg-white/[0.08]'
                            }`}
                          >
                            {strings.player.subtitlesOff}
                          </button>
                          {offlinePkg.subtitles.map((sub) => (
                            <button
                              key={sub.lang}
                              type="button"
                              onClick={() => {
                                setActiveSubLang(sub.lang);
                                setSubMenuOpen(false);
                              }}
                              className={`w-full px-3 py-1.5 rounded-lg text-[12.5px] text-start flex items-center justify-between cursor-pointer ${
                                activeSubLang === sub.lang
                                  ? 'bg-[#0a84ff] text-white'
                                  : 'text-[#d1d1d6] hover:bg-white/[0.08]'
                              }`}
                            >
                              <span>{sub.label}</span>
                              {activeSubLang === sub.lang && <Check className="w-3 h-3" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    aria-label="Fullscreen"
                    className="w-9 h-9 rounded-full bg-white/[0.1] hover:bg-white/[0.2] text-white flex items-center justify-center cursor-pointer"
                  >
                    {isFullscreen ? (
                      <Minimize className="w-4 h-4" />
                    ) : (
                      <Maximize className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Online Stream Canvas (Direct MP4 or Embed Iframe) */
          <>
            {directMp4Url ? (
              <video
                key={`${directMp4Url}-${reloadNonce}`}
                src={directMp4Url}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain bg-black"
                onCanPlay={() => setFrameReady(true)}
                onError={() => {
                  // Try next ad-free MP4 stream first, then clean sandboxed backup
                  const nextMp4Idx = arabicServers.findIndex(
                    (s, idx) => idx > selectedArabicIdx && s.kind === 'mp4'
                  );
                  if (nextMp4Idx >= 0) {
                    setSelectedArabicIdx(nextMp4Idx);
                    return;
                  }
                  const fallbackIdx = arabicServers.findIndex((s) => s.kind === 'embed');
                  if (fallbackIdx >= 0) {
                    setSelectedArabicIdx(fallbackIdx);
                  } else {
                    setUnavailable(true);
                  }
                }}
              />
            ) : (
              streamUrl && (
                <iframe
                  key={`${streamUrl}-${reloadNonce}`}
                  src={streamUrl}
                  title={item.title}
                  className="w-full h-full border-0 bg-black"
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture; accelerometer; gyroscope"
                  allowFullScreen
                  referrerPolicy="no-referrer"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
                  onLoad={() => setFrameReady(true)}
                />
              )
            )}

            {(resolving || !frameReady) && (
              <div className="absolute inset-0 bg-[#050507] flex flex-col items-center justify-center gap-4 pointer-events-none transition-opacity duration-300">
                <Loader2 className="w-8 h-8 animate-spin text-[#f5f5f7]" strokeWidth={1.75} />
                <p className="text-[14px] text-[#a1a1a6]">{strings.player.preparing}</p>
              </div>
            )}
          </>
        )}

        {/* Anonymized Server Switcher drawer */}
        {serverMenuOpen && !offlinePkg && (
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
              {arabicServers.length > 0
                ? arabicServers.map((srv, idx) => {
                    const active = selectedArabicIdx === idx;
                    return (
                      <button
                        key={`${srv.label}-${idx}`}
                        type="button"
                        onClick={() => {
                          setSelectedArabicIdx(idx);
                          setServerMenuOpen(false);
                          onNotify(srv.label);
                        }}
                        className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0a84ff]/20 border border-[#0a84ff]/50 text-[#f5f5f7]'
                            : 'bg-white/[0.04] hover:bg-white/[0.09] text-[#d1d1d6]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium truncate">{srv.label}</p>
                          <p className="text-[11px] text-[#86868b] mt-0.5">
                            {srv.kind === 'mp4' ? 'MP4 Direct' : 'Stream Embed'}
                          </p>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#0a84ff] shrink-0" />}
                      </button>
                    );
                  })
                : serverOptions.map((opt) => {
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
                const offId = makeOfflineId(item.uid, false, ep.season, ep.number);
                const isOffline = completedDownloads.some((d) => d.id === offId);
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      setAttemptIndex(0);
                      setDrawerOpen(false);
                      onChangeEpisode(
                        ep.season,
                        ep.number,
                        ep.title,
                        ep.still,
                        isOffline ? offId : undefined,
                        ep.arabicEpisodeUrl
                      );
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
                        {isOffline && <WifiOff className="w-3 h-3 text-[#30d158]" />}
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
