import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Film,
  Play,
  Share2,
  Star,
  X,
} from 'lucide-react';
import {
  formatEpisodeCountArabic,
  formatKindArabic,
  formatRuntimeArabic,
  formatSeasonCountArabic,
} from '../data/localization';
import { fetchMediaDetail } from '../services/mediaCatalog';
import { buildTrailerUrl } from '../services/playbackEngine';
import { episodeKey } from '../services/userLibrary';
import type {
  ContinueWatchingEntry,
  EpisodeItem,
  MediaDetail,
  MediaItem,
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
  onClose: () => void;
  onPlay: (
    item: MediaItem,
    season?: number,
    episode?: number,
    episodeTitle?: string,
    seasons?: SeasonGroup[]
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
  onClose,
  onPlay,
  onSelectRelated,
  onToggleWatchlist,
  onNotify,
}) => {
  const [detail, setDetail] = useState<MediaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSeason, setSelectedSeason] = useState<number>(continueEntry?.season ?? 1);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [expandedOverview, setExpandedOverview] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const watchedSet = useMemo(() => new Set(watchedEpisodeKeys), [watchedEpisodeKeys]);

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
      return continueEntry ? 'متابعة الفيلم' : 'شاهد الآن';
    }
    if (continueEntry?.season && continueEntry?.episode) {
      return `متابعة · م${continueEntry.season} ح${continueEntry.episode}`;
    }
    const firstSeason = seasons[0]?.season ?? 1;
    const firstEp = seasons[0]?.episodes[0]?.number ?? 1;
    return seasons.length > 0 ? `تشغيل م${firstSeason} ح${firstEp}` : 'شاهد الآن';
  }, [current.isFeatureFilm, continueEntry, seasons]);

  const handlePrimaryPlay = () => {
    if (current.isFeatureFilm) {
      onPlay(current, 1, 1, undefined, []);
      return;
    }
    const targetSeason = continueEntry?.season ?? seasons[0]?.season ?? 1;
    const targetEp = continueEntry?.episode ?? seasons[0]?.episodes[0]?.number ?? 1;
    const foundEp = seasons
      .find((s) => s.season === targetSeason)
      ?.episodes.find((e) => e.number === targetEp);
    onPlay(current, targetSeason, targetEp, foundEp?.title, seasons);
  };

  const handleEpisodePlay = (ep: EpisodeItem) => {
    onPlay(current, ep.season, ep.number, ep.title, seasons);
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        onNotify('تم نسخ الرابط');
        return;
      }
    } catch {
      // ignore clipboard errors
    }
    onNotify('الرابط جاهز للمشاركة');
  };

  const runtimeText = formatRuntimeArabic(current.runtimeMinutes);
  const seasonCountText =
    seasons.length > 0 ? formatSeasonCountArabic(seasons.length) : undefined;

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
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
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
          <div className="absolute inset-0 bg-gradient-to-l from-[#08080a]/90 via-[#08080a]/35 to-transparent" />
        </div>

        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-28 pb-10 sm:pb-14">
          <div className="max-w-2xl">
            <p className="text-[13px] font-medium text-[#d1d1d6] mb-3">
              {formatKindArabic(current.kind, current.isFeatureFilm)}
              {current.network ? ` · ${current.network}` : ''}
              {current.status ? ` · ${current.status}` : ''}
            </p>

            <TitleLogo
              logo={current.logo}
              title={current.title}
              as="h1"
              className="max-h-16 sm:max-h-24 lg:max-h-28 max-w-[270px] sm:max-w-[420px]"
              headingClassName="text-3xl sm:text-5xl font-bold tracking-tight text-[#f5f5f7] leading-[1.1] text-balance"
            />

            {/* Clean unboxed inline metadata */}
            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] sm:text-[14.5px] text-[#d1d1d6] tabular-nums">
              {current.rating !== null && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#f5f5f7]">
                  <Star className="w-3.5 h-3.5 fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
                  {current.rating.toFixed(1)}
                </span>
              )}
              {current.year && (
                <>
                  {current.rating !== null && <span aria-hidden="true">·</span>}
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
              {current.genres.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{current.genres.slice(0, 3).join(' / ')}</span>
                </>
              )}
            </div>

            {/* Synopsis */}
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
                  {expandedOverview ? 'عرض أقل' : 'قراءة المزيد'}
                </button>
              )}
            </div>

            {/* Action buttons */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePrimaryPlay}
                className="h-12 px-7 rounded-xl bg-[#f5f5f7] hover:bg-white active:scale-[0.98] text-[#08080a] text-[15px] font-semibold inline-flex items-center gap-2.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{primaryPlayLabel}</span>
              </button>

              {current.trailerKey && (
                <button
                  type="button"
                  onClick={() => setTrailerOpen(true)}
                  className="h-12 px-5 rounded-xl apple-glass-button text-[#f5f5f7] text-[14.5px] font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Film className="w-4 h-4" />
                  <span>الإعلان</span>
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
                    <span>في قائمتي</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-4 h-4" strokeWidth={1.8} />
                    <span>قائمتي</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="مشاركة"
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
        {/* Episodes & Seasons (for TV series & episodic anime) */}
        {!current.isFeatureFilm && (
          <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
              <div>
                <h2 className="text-[21px] sm:text-[24px] font-semibold tracking-tight text-[#f5f5f7]">
                  الحلقات
                </h2>
                {totalEpisodes > 0 && (
                  <p className="mt-1 text-[13px] text-[#86868b] tabular-nums">
                    {formatSeasonCountArabic(seasons.length)} · {formatEpisodeCountArabic(totalEpisodes)}
                  </p>
                )}
              </div>

              {/* Season selector tabs */}
              {seasons.length > 1 && (
                <div
                  role="tablist"
                  aria-label="المواسم"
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
                        {group.label}
                      </button>
                    );
                  })}
                </div>
              )}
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
                  const epDuration = formatRuntimeArabic(ep.runtimeMinutes);

                  return (
                    <article key={ep.id} className="group">
                      <button
                        type="button"
                        onClick={() => handleEpisodePlay(ep)}
                        className="w-full text-right cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] rounded-xl"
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
                            alt={`${current.title} - الحلقة ${ep.number}`}
                            className="w-full h-full"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent opacity-65 group-hover:opacity-90 transition-opacity" />

                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                            <span className="w-11 h-11 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center shadow-lg">
                              <Play className="w-4 h-4 fill-current mr-[-1px]" />
                            </span>
                          </div>

                          {isWatched && (
                            <span
                              aria-label="تمت المشاهدة"
                              className="absolute top-2.5 left-2.5 text-[#f5f5f7]/90 drop-shadow"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </span>
                          )}
                        </div>

                        <div className="mt-3 px-0.5">
                          <div className="flex items-center gap-1.5 text-[12px] text-[#86868b] tabular-nums">
                            <span className={isCurrentResume ? 'text-[#0a84ff] font-medium' : ''}>
                              الحلقة {ep.number}
                            </span>
                            {epDuration && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{epDuration}</span>
                              </>
                            )}
                            {ep.rating !== null && ep.rating !== undefined && (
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
                      </button>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="mt-8 py-10 text-center border border-white/[0.06] rounded-2xl bg-[#111114]">
                <p className="text-[14.5px] text-[#a1a1a6]">
                  يمكنك البدء بمشاهدة الحلقة الأولى مباشرة.
                </p>
                <button
                  type="button"
                  onClick={handlePrimaryPlay}
                  className="mt-4 h-10 px-6 rounded-xl bg-[#f5f5f7] text-[#08080a] text-[13.5px] font-semibold hover:bg-white transition-colors cursor-pointer"
                >
                  تشغيل الحلقة الأولى
                </button>
              </div>
            )}
          </section>
        )}

        {/* Cast & Crew */}
        {detail && detail.cast.length > 0 && (
          <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
            <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-[#f5f5f7] mb-5">
              {current.kind === 'anime' ? 'الشخصيات الرئيسية' : 'طاقم التمثيل'}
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

        {/* Clean 3-column About section */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
          <div className="pt-8 border-t border-white/[0.08]">
            <h2 className="text-[19px] font-semibold text-[#f5f5f7] mb-5">معلومات العمل</h2>
            <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6 text-[13.5px]">
              {current.genres.length > 0 && (
                <div>
                  <dt className="text-[#86868b] mb-1">التصنيف</dt>
                  <dd className="text-[#f5f5f7] font-medium">{current.genres.join('، ')}</dd>
                </div>
              )}
              {current.year && (
                <div>
                  <dt className="text-[#86868b] mb-1">سنة الإصدار</dt>
                  <dd className="text-[#f5f5f7] font-medium tabular-nums">{current.year}</dd>
                </div>
              )}
              {runtimeText && (
                <div>
                  <dt className="text-[#86868b] mb-1">
                    {current.isFeatureFilm ? 'مدة العرض' : 'متوسط الحلقة'}
                  </dt>
                  <dd className="text-[#f5f5f7] font-medium tabular-nums">{runtimeText}</dd>
                </div>
              )}
              {current.language && (
                <div>
                  <dt className="text-[#86868b] mb-1">اللغة الأصلية</dt>
                  <dd className="text-[#f5f5f7] font-medium">{current.language}</dd>
                </div>
              )}
              {(current.network || (detail?.directors && detail.directors.length > 0)) && (
                <div>
                  <dt className="text-[#86868b] mb-1">
                    {current.isFeatureFilm ? 'الإخراج' : 'الإنتاج'}
                  </dt>
                  <dd dir="auto" className="text-[#f5f5f7] font-medium">
                    {current.isFeatureFilm
                      ? detail?.directors.join('، ')
                      : current.network || detail?.directors.join('، ')}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {/* Related works */}
        {detail && detail.related.length > 0 && (
          <ShelfRow title="أعمال مشابهة" subtitle="قد تنال إعجابك أيضاً">
            {detail.related.map((rel) => (
              <MediaCard
                key={rel.uid}
                item={rel}
                variant="poster"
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

      {/* Inline Trailer Lightbox */}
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
              aria-label="إغلاق الإعلان"
              className="absolute top-3 left-3 z-10 w-10 h-10 rounded-full apple-glass border border-white/[0.16] text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <iframe
              src={buildTrailerUrl(current.trailerKey)}
              title={`إعلان ${current.title}`}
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
