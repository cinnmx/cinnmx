import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Film,
  Layers,
  Play,
  Share2,
  Star,
  WifiOff,
  X,
} from 'lucide-react';
import { getStrings } from '../data/i18n';
import {
  formatEpisodeCountArabic,
  formatKindArabic,
  formatRuntimeArabic,
  formatSeasonCountArabic,
  formatSeasonLabel,
  translateGenres,
  translateLanguage,
  translateStatus,
} from '../data/localization';
import { fetchMediaDetail } from '../services/mediaCatalog';
import { makeOfflineId, useOfflineLibrary } from '../services/offlineLibrary';
import { buildTrailerUrl } from '../services/playbackEngine';
import { episodeKey } from '../services/userLibrary';
import type {
  AppLanguage,
  ContinueWatchingEntry,
  EpisodeItem,
  MediaDetail,
  MediaItem,
  OfflineDownloadRecord,
  SeasonGroup,
} from '../types/media';
import { MediaCard } from './MediaCard';
import { MediaImage, TitleLogo } from './MediaImage';
import { ShelfRow } from './ShelfRow';

interface DetailViewProps {
  item: MediaItem;
  catalogPool: MediaItem[];
  inWatchlist: boolean;
  watchlistIds: Set<string>;
  continueEntry?: ContinueWatchingEntry;
  watchedEpisodeKeys: string[];
  lang: AppLanguage;
  showRatings?: boolean;
  onClose: () => void;
  onPlay: (
    item: MediaItem,
    season?: number,
    episode?: number,
    episodeTitle?: string,
    seasons?: SeasonGroup[],
    offlineDownloadId?: string,
    arabicEpisodeUrl?: string
  ) => void;
  onDownload: (
    item: MediaItem,
    options?: {
      mode?: 'episode' | 'season';
      season?: number;
      episode?: number;
      seasons?: SeasonGroup[];
    }
  ) => void;
  onSelectRelated: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onNotify: (message: string) => void;
}

export const DetailView: React.FC<DetailViewProps> = ({
  item,
  catalogPool,
  inWatchlist,
  watchlistIds,
  continueEntry,
  watchedEpisodeKeys,
  lang,
  showRatings = true,
  onClose,
  onPlay,
  onDownload,
  onSelectRelated,
  onToggleWatchlist,
  onNotify,
}) => {
  const strings = getStrings(lang);
  const [detail, setDetail] = useState<MediaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSeason, setSelectedSeason] = useState<number>(continueEntry?.season ?? 1);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [expandedOverview, setExpandedOverview] = useState(false);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const { records: offlineRecords } = useOfflineLibrary();

  const watchedSet = useMemo(() => new Set(watchedEpisodeKeys), [watchedEpisodeKeys]);

  const completedOfflineMap = useMemo(() => {
    const map = new Map<string, OfflineDownloadRecord>();
    for (const rec of offlineRecords) {
      if (rec.item.uid === item.uid && rec.status === 'completed') {
        map.set(rec.id, rec);
      }
    }
    return map;
  }, [offlineRecords, item.uid]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDetail(null);
    setTrailerOpen(false);
    setExpandedOverview(false);
    setSelectedSeason(continueEntry?.season ?? 1);

    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    fetchMediaDetail(item, catalogPool)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        if (res.seasons.length > 0) {
          const desired = continueEntry?.season;
          const hasDesired = desired && res.seasons.some((s) => s.season === desired);
          setSelectedSeason(hasDesired ? desired : res.seasons[0].season);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [item.uid]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (trailerOpen) {
          setTrailerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, trailerOpen]);

  const current = detail ?? item;
  const seasons = detail?.seasons ?? [];
  const activeSeasonGroup = useMemo(
    () => seasons.find((s) => s.season === selectedSeason) ?? seasons[0],
    [seasons, selectedSeason]
  );

  const totalEpisodes = useMemo(
    () => seasons.reduce((acc, s) => acc + s.episodes.length, 0),
    [seasons]
  );

  const primaryPlayLabel = useMemo(() => {
    if (current.isFeatureFilm) {
      return continueEntry ? strings.detail.resumeMovie : strings.detail.watchNow;
    }
    if (continueEntry?.season && continueEntry?.episode) {
      return lang === 'en'
        ? `Resume · S${continueEntry.season} E${continueEntry.episode}`
        : `متابعة · م${continueEntry.season} ح${continueEntry.episode}`;
    }
    const firstSeason = seasons[0]?.season ?? 1;
    const firstEp = seasons[0]?.episodes[0]?.number ?? 1;
    if (seasons.length > 0) {
      return lang === 'en'
        ? `Play S${firstSeason} E${firstEp}`
        : `تشغيل م${firstSeason} ح${firstEp}`;
    }
    return strings.detail.watchNow;
  }, [current.isFeatureFilm, continueEntry, seasons, lang, strings.detail]);

  const primaryTargetSeason = continueEntry?.season ?? seasons[0]?.season ?? 1;
  const primaryTargetEp = continueEntry?.episode ?? seasons[0]?.episodes[0]?.number ?? 1;
  const primaryOfflineRecord = useMemo(() => {
    const id = current.isFeatureFilm
      ? makeOfflineId(current.uid, true)
      : makeOfflineId(current.uid, false, primaryTargetSeason, primaryTargetEp);
    return completedOfflineMap.get(id);
  }, [completedOfflineMap, current.uid, current.isFeatureFilm, primaryTargetSeason, primaryTargetEp]);

  const handlePrimaryPlay = (forceOffline = false) => {
    const useOffline =
      forceOffline || (typeof navigator !== 'undefined' && !navigator.onLine);
    const offlineId = useOffline ? primaryOfflineRecord?.id : undefined;
    if (current.isFeatureFilm) {
      onPlay(current, 1, 1, undefined, [], offlineId, current.arabicUrl);
      return;
    }
    const foundEp = seasons
      .find((s) => s.season === primaryTargetSeason)
      ?.episodes.find((e) => e.number === primaryTargetEp);
    onPlay(
      current,
      primaryTargetSeason,
      primaryTargetEp,
      foundEp?.title,
      seasons,
      offlineId,
      foundEp?.arabicEpisodeUrl || current.arabicUrl
    );
  };

  const handleEpisodePlay = (ep: EpisodeItem) => {
    const offlineId = makeOfflineId(current.uid, false, ep.season, ep.number);
    const offlineRec = completedOfflineMap.get(offlineId);
    const useOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    onPlay(
      current,
      ep.season,
      ep.number,
      ep.title,
      seasons,
      useOffline ? offlineRec?.id : undefined,
      ep.arabicEpisodeUrl || current.arabicUrl
    );
  };

  const shareUrl = `${window.location.origin}${window.location.pathname}#title/${encodeURIComponent(
    current.uid
  )}`;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedRecently(true);
        window.setTimeout(() => setCopiedRecently(false), 2000);
        onNotify(strings.detail.linkCopied);
        return;
      }
    } catch {
      // ignore clipboard errors
    }
    onNotify(shareUrl);
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: current.title,
          text: current.overview.slice(0, 120),
          url: shareUrl,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    await handleCopyLink();
  };

  const runtimeText = formatRuntimeArabic(current.runtimeMinutes, lang);
  const seasonCountText =
    seasons.length > 0 ? formatSeasonCountArabic(seasons.length, lang) : undefined;
  const localizedGenres = translateGenres(current.genres, lang);
  const localizedStatus = translateStatus(current.status, lang);
  const localizedLang = translateLanguage(current.language, lang);

  return (
    <div
      ref={scrollContainerRef}
      role="dialog"
      aria-modal="true"
      aria-label={current.title}
      className="fixed inset-0 z-50 bg-[#08080a] overflow-y-auto overscroll-contain"
    >
      {/* Floating frosted top back bar */}
      <div className="sticky top-0 z-30 pointer-events-none">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="pointer-events-auto h-10 px-4 rounded-full apple-glass border border-white/[0.12] text-[13.5px] font-medium text-[#f5f5f7] hover:bg-white/20 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {lang === 'en' ? (
              <ArrowLeft className="w-4 h-4" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
            <span>{strings.detail.back}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={strings.detail.close}
            className="pointer-events-auto w-10 h-10 rounded-full apple-glass border border-white/[0.12] text-[#f5f5f7] hover:bg-white/20 inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Full-bleed Apple TV+ hero header */}
      <div className="relative -mt-14 min-h-[68vh] sm:min-h-[74vh] max-h-[820px] flex items-end overflow-hidden">
        <div className="absolute inset-0">
          <MediaImage
            src={current.backdrop || current.poster}
            fallbackSrc={current.poster}
            alt={current.title}
            loading="eager"
            className="w-full h-full"
            imgClassName="object-cover object-center sm:object-[center_20%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/55 to-black/35" />
          <div
            className={`absolute inset-0 ${
              lang === 'en'
                ? 'bg-gradient-to-r from-[#08080a]/90 via-[#08080a]/35 to-transparent'
                : 'bg-gradient-to-l from-[#08080a]/90 via-[#08080a]/35 to-transparent'
            }`}
          />
        </div>

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-28 pb-10 sm:pb-14">
          <div className="max-w-2xl">
            <p className="text-[13px] font-medium text-[#d1d1d6] mb-3">
              {formatKindArabic(current.kind, current.isFeatureFilm, lang)}
              {current.network ? ` · ${current.network}` : ''}
              {localizedStatus ? ` · ${localizedStatus}` : ''}
            </p>

            <TitleLogo
              logo={current.logo}
              title={current.title}
              as="h1"
              className="max-h-16 sm:max-h-24 lg:max-h-28 max-w-[270px] sm:max-w-[420px]"
              headingClassName="text-3xl sm:text-5xl font-bold tracking-tight text-[#f5f5f7] leading-[1.1] text-balance"
            />

            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] sm:text-[14.5px] text-[#d1d1d6] tabular-nums">
              {showRatings && current.rating !== null && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#f5f5f7]">
                  <Star className="w-3.5 h-3.5 fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
                  {current.rating.toFixed(1)}
                </span>
              )}
              {current.year && (
                <>
                  {showRatings && current.rating !== null && <span aria-hidden="true">·</span>}
                  <span>{current.year}</span>
                </>
              )}
              {seasonCountText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{seasonCountText}</span>
                </>
              )}
              {runtimeText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{runtimeText}</span>
                </>
              )}
              {localizedGenres.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{localizedGenres.slice(0, 3).join(' / ')}</span>
                </>
              )}
            </div>

            <div className="mt-4 max-w-xl">
              <p
                dir="auto"
                className={`text-[14.5px] sm:text-[15.5px] leading-relaxed text-[#e5e5ea]/90 ${
                  expandedOverview ? '' : 'line-clamp-3'
                }`}
              >
                {current.overview}
              </p>
              {current.overview.length > 200 && (
                <button
                  type="button"
                  onClick={() => setExpandedOverview((v) => !v)}
                  className="mt-1.5 text-[13px] font-medium text-[#a1a1a6] hover:text-[#f5f5f7] transition-colors cursor-pointer"
                >
                  {expandedOverview ? strings.detail.showLess : strings.detail.readMore}
                </button>
              )}
            </div>

            {/* Action buttons: Watch, Download, Full Season Download, Trailer, Watchlist, Share/Copy Link */}
            <div className="mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => handlePrimaryPlay(false)}
                className="h-12 px-7 rounded-xl bg-[#f5f5f7] hover:bg-white active:scale-[0.98] text-[#08080a] text-[15px] font-semibold inline-flex items-center gap-2.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{primaryPlayLabel}</span>
              </button>

              {primaryOfflineRecord && (
                <button
                  type="button"
                  onClick={() => handlePrimaryPlay(true)}
                  className="h-12 px-5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[14px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <WifiOff className="w-4 h-4" />
                  <span>{strings.download.watchOffline}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onDownload(current, {
                    mode: current.isFeatureFilm ? 'episode' : 'episode',
                    season: activeSeasonGroup?.season ?? 1,
                    episode: continueEntry?.episode ?? 1,
                    seasons,
                  })
                }
                className="h-12 px-5 rounded-xl apple-glass-button text-[#f5f5f7] text-[14.5px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{strings.detail.download}</span>
              </button>

              {!current.isFeatureFilm && (
                <button
                  type="button"
                  onClick={() =>
                    onDownload(current, {
                      mode: 'season',
                      season: activeSeasonGroup?.season ?? 1,
                      seasons,
                    })
                  }
                  className="h-12 px-5 rounded-xl apple-glass-button text-[#f5f5f7] text-[14.5px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  <span>{strings.detail.downloadSeason}</span>
                </button>
              )}

              {current.trailerKey && (
                <button
                  type="button"
                  onClick={() => setTrailerOpen(true)}
                  className="h-12 px-5 rounded-xl apple-glass-button text-[#f5f5f7] text-[14.5px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Film className="w-4 h-4" />
                  <span>{strings.detail.trailer}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleWatchlist(current)}
                className="h-12 px-5 rounded-xl apple-glass-button text-[#f5f5f7] text-[14.5px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {inWatchlist ? (
                  <>
                    <Check className="w-4 h-4" strokeWidth={2.3} />
                    <span>{strings.detail.inWatchlist}</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-4 h-4" strokeWidth={1.8} />
                    <span>{strings.detail.addToWatchlist}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                title={strings.detail.copyLink}
                aria-label={strings.detail.copyLink}
                className="h-12 px-4 rounded-xl apple-glass-button text-[#f5f5f7] text-[13.5px] font-medium inline-flex items-center gap-2 shrink-0 cursor-pointer"
              >
                {copiedRecently ? (
                  <Check className="w-4 h-4 text-[#0a84ff]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">{strings.detail.copyLink}</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label={strings.detail.share}
                title={strings.detail.share}
                className="h-12 w-12 rounded-xl apple-glass-button text-[#f5f5f7] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Detail Content */}
      <div className="pb-24 space-y-16">
        {!current.isFeatureFilm && (
          <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
              <div>
                <h2 className="text-[21px] sm:text-[24px] font-semibold tracking-tight text-[#f5f5f7]">
                  {strings.detail.episodes}
                </h2>
                {totalEpisodes > 0 && (
                  <p className="mt-1 text-[13px] text-[#86868b] tabular-nums">
                    {formatSeasonCountArabic(seasons.length, lang)} ·{' '}
                    {formatEpisodeCountArabic(totalEpisodes, lang)}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 max-w-full">
                {seasons.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onDownload(current, {
                        mode: 'season',
                        season: activeSeasonGroup?.season ?? 1,
                        seasons,
                      })
                    }
                    className="h-9 px-3.5 rounded-lg bg-[#0a84ff]/15 hover:bg-[#0a84ff]/25 border border-[#0a84ff]/35 text-[#f5f5f7] text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0a84ff]" />
                    <span>{strings.detail.downloadSeason}</span>
                  </button>
                )}

                {seasons.length > 1 && (
                  <div
                    role="tablist"
                    aria-label={strings.download.chooseSeason}
                    className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-1"
                  >
                    {seasons.map((group) => {
                      const active = group.season === activeSeasonGroup?.season;
                      return (
                        <button
                          key={group.season}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedSeason(group.season)}
                          className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                            active
                              ? 'bg-[#f5f5f7] text-[#08080a]'
                              : 'bg-[#161619] text-[#a1a1a6] hover:bg-[#222227] hover:text-[#f5f5f7]'
                          }`}
                        >
                          {formatSeasonLabel(group.season, lang)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {loading ? (
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx}>
                    <div className="aspect-video rounded-xl skeleton-shimmer" />
                    <div className="h-3.5 w-2/3 rounded skeleton-shimmer mt-3" />
                    <div className="h-3 w-full rounded skeleton-shimmer mt-2" />
                  </div>
                ))}
              </div>
            ) : activeSeasonGroup && activeSeasonGroup.episodes.length > 0 ? (
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-5 gap-y-8">
                {activeSeasonGroup.episodes.map((ep) => {
                  const isWatched = watchedSet.has(episodeKey(ep.season, ep.number));
                  const isCurrentResume =
                    continueEntry?.season === ep.season && continueEntry?.episode === ep.number;
                  const epDuration = formatRuntimeArabic(ep.runtimeMinutes, lang);
                  const isDownloaded = completedOfflineMap.has(
                    makeOfflineId(current.uid, false, ep.season, ep.number)
                  );

                  return (
                    <article key={ep.id} className="group relative">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => handleEpisodePlay(ep)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleEpisodePlay(ep);
                          }
                        }}
                        className="w-full text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] rounded-xl"
                      >
                        <div
                          className={`relative aspect-video rounded-xl overflow-hidden bg-[#141417] ring-1 transition-all duration-300 ease-out group-hover:scale-[1.02] ${
                            isCurrentResume
                              ? 'ring-[#0a84ff]/80'
                              : 'ring-white/[0.08] group-hover:ring-white/[0.22]'
                          }`}
                        >
                          <MediaImage
                            src={ep.still || current.backdrop || current.poster}
                            fallbackSrc={current.backdrop || current.poster}
                            alt={`${current.title} - ${strings.detail.episodeWord} ${ep.number}`}
                            className="w-full h-full"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent opacity-65 group-hover:opacity-90 transition-opacity" />

                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                            <span className="w-11 h-11 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center shadow-lg">
                              <Play className="w-4 h-4 fill-current mr-[-1px]" />
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDownload(current, {
                                mode: 'episode',
                                season: ep.season,
                                episode: ep.number,
                                seasons,
                              });
                            }}
                            aria-label={`${strings.detail.download} ${strings.detail.episodeWord} ${ep.number}`}
                            title={strings.detail.download}
                            className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full apple-glass-button text-white flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                            {isDownloaded && (
                              <span
                                title={strings.download.offlineBadge}
                                className="px-1.5 py-1 rounded-full bg-emerald-500/85 text-white flex items-center justify-center shadow"
                              >
                                <WifiOff className="w-3 h-3" />
                              </span>
                            )}
                            {isWatched && (
                              <span
                                aria-label="Watched"
                                className="text-[#f5f5f7]/90 drop-shadow"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 px-0.5">
                          <div className="flex items-center gap-1.5 text-[12px] text-[#86868b] tabular-nums">
                            <span className={isCurrentResume ? 'text-[#0a84ff] font-medium' : ''}>
                              {strings.detail.episodeWord} {ep.number}
                            </span>
                            {epDuration && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{epDuration}</span>
                              </>
                            )}
                            {showRatings && ep.rating !== null && ep.rating !== undefined && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>★ {ep.rating.toFixed(1)}</span>
                              </>
                            )}
                          </div>
                          <h3
                            dir="auto"
                            className="mt-1 text-[14.5px] font-medium text-[#f5f5f7] truncate group-hover:text-white"
                          >
                            {ep.title}
                          </h3>
                          {ep.overview && (
                            <p
                              dir="auto"
                              className="mt-1 text-[12.5px] text-[#86868b] leading-relaxed line-clamp-2"
                            >
                              {ep.overview}
                            </p>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="mt-8 py-10 text-center border border-white/[0.06] rounded-2xl bg-[#111114]">
                <p className="text-[14.5px] text-[#a1a1a6]">{strings.detail.startFirstEpisode}</p>
                <button
                  type="button"
                  onClick={() => handlePrimaryPlay(false)}
                  className="mt-4 h-10 px-6 rounded-xl bg-[#f5f5f7] text-[#08080a] text-[13.5px] font-semibold hover:bg-white transition-colors cursor-pointer"
                >
                  {strings.detail.playFirstEpisode}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Cast & Crew */}
        {detail && detail.cast.length > 0 && (
          <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
            <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-[#f5f5f7] mb-5">
              {current.kind === 'anime' ? strings.detail.characters : strings.detail.cast}
            </h2>
            <div className="flex gap-5 overflow-x-auto no-scrollbar pb-2">
              {detail.cast.map((person) => {
                const initials = person.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')
                  .toUpperCase();
                return (
                  <div key={person.id} className="shrink-0 w-[104px] sm:w-[116px] text-center">
                    <div className="w-[88px] h-[88px] sm:w-[96px] sm:h-[96px] mx-auto rounded-full overflow-hidden bg-[#18181c] ring-1 ring-white/[0.09] flex items-center justify-center">
                      {person.photo ? (
                        <MediaImage
                          src={person.photo}
                          alt={person.name}
                          compactFallback
                          className="w-full h-full"
                          imgClassName="object-cover object-top"
                        />
                      ) : (
                        <span className="text-lg font-semibold text-[#86868b] tracking-tight">
                          {initials}
                        </span>
                      )}
                    </div>
                    <p
                      dir="auto"
                      className="mt-2.5 text-[13px] font-medium text-[#f5f5f7] line-clamp-1"
                    >
                      {person.name}
                    </p>
                    {person.role && (
                      <p dir="auto" className="mt-0.5 text-[11.5px] text-[#86868b] line-clamp-1">
                        {person.role}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* About section */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="pt-8 border-t border-white/[0.08]">
            <h2 className="text-[19px] font-semibold text-[#f5f5f7] mb-5">
              {strings.detail.aboutWork}
            </h2>
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 text-[13.5px]">
              {localizedGenres.length > 0 && (
                <div>
                  <dt className="text-[#86868b] mb-1">{strings.detail.genre}</dt>
                  <dd className="text-[#f5f5f7] font-medium">{localizedGenres.join(' · ')}</dd>
                </div>
              )}
              {current.year && (
                <div>
                  <dt className="text-[#86868b] mb-1">{strings.detail.releaseYear}</dt>
                  <dd className="text-[#f5f5f7] font-medium tabular-nums">{current.year}</dd>
                </div>
              )}
              {runtimeText && (
                <div>
                  <dt className="text-[#86868b] mb-1">
                    {current.isFeatureFilm ? strings.detail.duration : strings.detail.avgEpisode}
                  </dt>
                  <dd className="text-[#f5f5f7] font-medium tabular-nums">{runtimeText}</dd>
                </div>
              )}
              {localizedLang && (
                <div>
                  <dt className="text-[#86868b] mb-1">{strings.detail.originalLang}</dt>
                  <dd className="text-[#f5f5f7] font-medium">{localizedLang}</dd>
                </div>
              )}
              {(current.network || (detail?.directors && detail.directors.length > 0)) && (
                <div>
                  <dt className="text-[#86868b] mb-1">
                    {current.isFeatureFilm ? strings.detail.director : strings.detail.production}
                  </dt>
                  <dd dir="auto" className="text-[#f5f5f7] font-medium">
                    {current.isFeatureFilm
                      ? detail?.directors.join(', ')
                      : current.network || detail?.directors.join(', ')}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {detail && detail.related.length > 0 && (
          <ShelfRow
            title={strings.detail.relatedWorks}
            subtitle={strings.detail.relatedSubtitle}
            lang={lang}
          >
            {detail.related.map((rel) => (
              <MediaCard
                key={rel.uid}
                item={rel}
                variant="poster"
                lang={lang}
                showRatings={showRatings}
                className="shrink-0 w-[144px] sm:w-[168px] lg:w-[184px]"
                inWatchlist={watchlistIds.has(rel.uid)}
                onSelect={onSelectRelated}
                onQuickPlay={(m) => onPlay(m)}
                onToggleWatchlist={onToggleWatchlist}
              />
            ))}
          </ShelfRow>
        )}
      </div>

      {trailerOpen && current.trailerKey && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-xl flex items-center justify-center p-4 sm:p-8"
          onClick={() => setTrailerOpen(false)}
        >
          <div
            className="relative w-full max-w-5xl aspect-video rounded-2xl overflow-hidden bg-black ring-1 ring-white/[0.14]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setTrailerOpen(false)}
              aria-label={strings.detail.close}
              className="absolute top-3 left-3 z-10 w-10 h-10 rounded-full apple-glass border border-white/[0.16] text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <iframe
              src={buildTrailerUrl(current.trailerKey)}
              title={`${strings.detail.trailer}: ${current.title}`}
              className="w-full h-full border-0"
              allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
};
