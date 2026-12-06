import React from 'react';
import { Bookmark, Check, Download, Play, Star } from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatKindArabic, translateGenres } from '../data/localization';
import type { AppLanguage, MediaItem } from '../types/media';
import { MediaImage, TitleLogo } from './MediaImage';

interface SpotlightBannerProps {
  item: MediaItem;
  inWatchlist: boolean;
  lang?: AppLanguage;
  showRatings?: boolean;
  onPlay: (item: MediaItem) => void;
  onSelect: (item: MediaItem) => void;
  onDownload?: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
}

export const SpotlightBanner: React.FC<SpotlightBannerProps> = ({
  item,
  inWatchlist,
  lang = 'ar',
  showRatings = true,
  onPlay,
  onSelect,
  onDownload,
  onToggleWatchlist,
}) => {
  const strings = getStrings(lang);
  const localizedGenres = translateGenres(item.genres, lang);

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
      <div className="relative rounded-3xl overflow-hidden bg-[#121215] ring-1 ring-white/[0.08] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)] min-h-[360px] sm:min-h-[430px] lg:min-h-[470px] flex items-end">
        <div className="absolute inset-0">
          <MediaImage
            src={item.backdrop || item.poster}
            fallbackSrc={item.poster}
            alt={item.title}
            className="w-full h-full"
            imgClassName="object-cover object-center sm:object-[center_20%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08080a] via-[#08080a]/50 to-transparent" />
          <div
            className={`absolute inset-0 ${
              lang === 'en'
                ? 'bg-gradient-to-r from-[#08080a]/90 via-[#08080a]/45 to-transparent'
                : 'bg-gradient-to-l from-[#08080a]/90 via-[#08080a]/45 to-transparent'
            }`}
          />
        </div>

        <div className="relative z-10 p-6 sm:p-10 lg:p-14 max-w-xl">
          <p className="text-[12.5px] font-medium text-[#d1d1d6] mb-3">
            {strings.hero.featured} · {formatKindArabic(item.kind, item.isFeatureFilm, lang)}
          </p>

          <TitleLogo
            logo={item.logo}
            title={item.title}
            as="h2"
            className="max-h-14 sm:max-h-20 max-w-[240px] sm:max-w-[340px]"
            headingClassName="text-2xl sm:text-4xl font-bold tracking-tight text-[#f5f5f7] leading-tight text-balance"
          />

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-[#c7c7cc] tabular-nums">
            {showRatings && item.rating !== null && (
              <span className="inline-flex items-center gap-1 font-medium text-[#f5f5f7]">
                <Star className="w-3.5 h-3.5 fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
                {item.rating.toFixed(1)}
              </span>
            )}
            {item.year && (
              <>
                {showRatings && item.rating !== null && <span aria-hidden="true">·</span>}
                <span>{item.year}</span>
              </>
            )}
            {localizedGenres.slice(0, 2).map((g) => (
              <React.Fragment key={g}>
                <span aria-hidden="true">·</span>
                <span>{g}</span>
              </React.Fragment>
            ))}
          </div>

          <p
            dir="auto"
            className="mt-3 text-[14px] sm:text-[15px] leading-relaxed text-[#e5e5ea]/85 line-clamp-2 sm:line-clamp-3"
          >
            {item.overview}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onPlay(item)}
              className="h-10 sm:h-11 px-6 rounded-2xl bg-[#f5f5f7] hover:bg-white active:scale-[0.98] text-[#08080a] text-[14px] font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{strings.hero.watchNow}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelect(item)}
              className="h-10 sm:h-11 px-5 rounded-2xl apple-glass-button active:scale-[0.98] text-[#f5f5f7] text-[14px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {strings.hero.details}
            </button>
            {onDownload && (
              <button
                type="button"
                onClick={() => onDownload(item)}
                aria-label={strings.hero.download}
                className="h-10 sm:h-11 w-10 sm:w-11 rounded-xl apple-glass-button text-[#f5f5f7] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" strokeWidth={1.9} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleWatchlist(item)}
              aria-label={inWatchlist ? strings.hero.removeWatchlist : strings.hero.addWatchlist}
              className="h-10 sm:h-11 w-10 sm:w-11 rounded-xl apple-glass-button text-[#f5f5f7] inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              {inWatchlist ? (
                <Check className="w-4 h-4" strokeWidth={2.2} />
              ) : (
                <Bookmark className="w-4 h-4" strokeWidth={1.8} />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
