import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  Play,
  Star,
} from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatKindArabic, formatRuntimeArabic, translateGenres } from '../data/localization';
import type { AppLanguage, MediaItem } from '../types/media';
import { MediaImage, TitleLogo } from './MediaImage';

interface HeroShowcaseProps {
  items: MediaItem[];
  watchlistIds: Set<string>;
  lang: AppLanguage;
  showRatings?: boolean;
  onPlay: (item: MediaItem) => void;
  onSelect: (item: MediaItem) => void;
  onDownload: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
}

export const HeroShowcase: React.FC<HeroShowcaseProps> = ({
  items,
  watchlistIds,
  lang,
  showRatings = true,
  onPlay,
  onSelect,
  onDownload,
  onToggleWatchlist,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const strings = getStrings(lang);

  const count = items.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const current = items[safeIndex];

  useEffect(() => {
    if (count <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (!current) {
    return (
      <section className="relative w-full h-[78vh] min-h-[520px] max-h-[860px] bg-[#0e0e11] skeleton-shimmer">
        <div className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-transparent to-black/40" />
      </section>
    );
  }

  const isSaved = watchlistIds.has(current.uid);
  const runtime = formatRuntimeArabic(current.runtimeMinutes, lang);
  const localizedGenres = translateGenres(current.genres, lang);
  const topGenres = localizedGenres.slice(0, 2).join(' · ');

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + count) % count);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % count);

  return (
    <section
      aria-label={strings.hero.featured}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full h-[80vh] sm:h-[84vh] min-h-[540px] max-h-[880px] overflow-hidden bg-[#08080a]"
    >
      {/* Crossfading widescreen backdrop stack */}
      {items.map((slide, idx) => {
        const isCurrent = idx === safeIndex;
        return (
          <div
            key={slide.uid}
            aria-hidden={!isCurrent}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              isCurrent ? 'opacity-100 z-[1]' : 'opacity-0 z-0 pointer-events-none'
            }`}
          >
            <MediaImage
              src={slide.backdrop || slide.poster}
              fallbackSrc={slide.poster}
              alt={slide.title}
              loading={idx === 0 ? 'eager' : 'lazy'}
              fetchPriority={idx === 0 ? 'high' : 'auto'}
              className="w-full h-full"
              imgClassName={`object-cover object-center sm:object-[center_22%] transition-transform duration-[9000ms] ease-linear ${
                isCurrent ? 'scale-[1.03]' : 'scale-100'
              }`}
            />
          </div>
        );
      })}

      {/* Measured cinematic contrast scrims */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[2] bg-gradient-to-t from-[#08080a] via-[#08080a]/50 to-[#08080a]/15"
      />
      <div
        aria-hidden="true"
        className={`absolute inset-0 z-[2] ${
          lang === 'en'
            ? 'bg-gradient-to-r from-[#08080a]/88 via-[#08080a]/35 to-transparent'
            : 'bg-gradient-to-l from-[#08080a]/88 via-[#08080a]/35 to-transparent'
        }`}
      />

      {/* Side slide chevrons on desktop */}
      {count > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label={strings.hero.prevSlide}
            className="hidden lg:flex absolute right-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full apple-glass-button items-center justify-center text-white/80 hover:text-white transition-all opacity-0 hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label={strings.hero.nextSlide}
            className="hidden lg:flex absolute left-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full apple-glass-button items-center justify-center text-white/80 hover:text-white transition-all opacity-0 hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Hero foreground typography & actions */}
      <div className="relative z-[5] h-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pb-12 sm:pb-16 lg:pb-20 flex flex-col justify-end">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
          <div className="max-w-xl xl:max-w-2xl">
            <p className="text-[13px] font-medium text-[#d1d1d6] mb-3 tracking-wide">
              {formatKindArabic(current.kind, current.isFeatureFilm, lang)} · {strings.hero.featured}
              {current.year ? ` · ${current.year}` : ''}
            </p>

            <TitleLogo
              logo={current.logo}
              title={current.title}
              as="h1"
              className="max-h-16 sm:max-h-24 lg:max-h-28 max-w-[270px] sm:max-w-[400px] lg:max-w-[460px]"
              headingClassName="text-3xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-[#f5f5f7] leading-[1.08] text-balance"
            />

            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] sm:text-[14px] text-[#d1d1d6] tabular-nums">
              {showRatings && current.rating !== null && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#f5f5f7]">
                  <Star className="w-3.5 h-3.5 fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
                  {current.rating.toFixed(1)}
                </span>
              )}
              {showRatings && current.rating !== null && topGenres && <span aria-hidden="true">·</span>}
              {topGenres && <span>{topGenres}</span>}
              {runtime && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{runtime}</span>
                </>
              )}
            </div>

            <p
              dir="auto"
              className="mt-3 text-[14px] sm:text-[15.5px] leading-relaxed text-[#e5e5ea]/90 line-clamp-2 sm:line-clamp-3 max-w-lg"
            >
              {current.overview}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => onPlay(current)}
                className="h-11 sm:h-12 px-6 sm:px-7 rounded-2xl bg-[#f5f5f7] hover:bg-white active:scale-[0.98] text-[#08080a] text-[14.5px] sm:text-[15px] font-semibold inline-flex items-center gap-2.5 shadow-[0_12px_28px_-8px_rgba(255,255,255,0.28)] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{strings.hero.watchNow}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelect(current)}
                className="h-11 sm:h-12 px-5 sm:px-6 rounded-2xl apple-glass-button active:scale-[0.98] text-[#f5f5f7] text-[14.5px] sm:text-[15px] font-medium inline-flex items-center gap-2 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Info className="w-4 h-4" />
                <span>{strings.hero.details}</span>
              </button>

              <button
                type="button"
                onClick={() => onDownload(current)}
                aria-label={strings.hero.download}
                title={strings.hero.download}
                className="h-11 sm:h-12 w-11 sm:w-12 rounded-2xl apple-glass-button active:scale-[0.98] text-[#f5f5f7] inline-flex items-center justify-center transition-all duration-150 shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" strokeWidth={1.9} />
              </button>

              <button
                type="button"
                onClick={() => onToggleWatchlist(current)}
                aria-label={isSaved ? strings.hero.removeWatchlist : strings.hero.addWatchlist}
                className="h-11 sm:h-12 w-11 sm:w-12 rounded-2xl apple-glass-button active:scale-[0.98] text-[#f5f5f7] inline-flex items-center justify-center transition-all duration-150 shrink-0 cursor-pointer"
              >
                {isSaved ? (
                  <Check className="w-5 h-5 text-[#f5f5f7]" strokeWidth={2.2} />
                ) : (
                  <Bookmark className="w-5 h-5" strokeWidth={1.8} />
                )}
              </button>
            </div>
          </div>

          {count > 1 && (
            <div
              className="flex items-center gap-2 self-start lg:self-end"
              role="tablist"
              aria-label={strings.hero.featured}
            >
              {items.map((slide, idx) => {
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={slide.uid}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={slide.title}
                    onClick={() => setActiveIndex(idx)}
                    className="py-2 cursor-pointer group"
                  >
                    <span
                      className={`block h-[3px] rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isCurrent
                          ? 'w-10 bg-[#f5f5f7]'
                          : 'w-4 bg-white/30 group-hover:bg-white/60'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
