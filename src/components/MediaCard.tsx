import React from 'react';
import { Bookmark, Check, Play, Star, X } from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatKindArabic, formatSeasonLabel, translateGenre } from '../data/localization';
import type { AppLanguage, ContinueWatchingEntry, MediaItem } from '../types/media';
import { MediaImage } from './MediaImage';

interface MediaCardProps {
  item: MediaItem;
  variant?: 'poster' | 'landscape' | 'top10';
  rank?: number;
  inWatchlist?: boolean;
  lang?: AppLanguage;
  showRatings?: boolean;
  onSelect: (item: MediaItem) => void;
  onQuickPlay?: (item: MediaItem) => void;
  onToggleWatchlist?: (item: MediaItem) => void;
  className?: string;
}

export const MediaCard: React.FC<MediaCardProps> = React.memo(({
  item,
  variant = 'poster',
  rank,
  inWatchlist = false,
  lang = 'ar',
  showRatings = true,
  onSelect,
  onQuickPlay,
  onToggleWatchlist,
  className = '',
}) => {
  const strings = getStrings(lang);
  const primaryGenre = item.genres[0]
    ? translateGenre(item.genres[0], lang)
    : formatKindArabic(item.kind, item.isFeatureFilm, lang);

  if (variant === 'landscape') {
    return (
      <article className={`group relative shrink-0 w-[268px] sm:w-[320px] lg:w-[356px] ${className}`}>
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(item)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect(item);
            }
          }}
          className="block w-full text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] rounded-xl"
          aria-label={item.title}
        >
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-[#141417] ring-1 ring-white/[0.08] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.025] group-hover:ring-white/[0.2] group-hover:shadow-[0_20px_42px_-16px_rgba(0,0,0,0.85)]">
            <MediaImage
              src={item.backdrop || item.poster}
              fallbackSrc={item.poster}
              alt={item.title}
              className="w-full h-full"
              imgClassName="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/15 to-transparent opacity-85 group-hover:opacity-95 transition-opacity duration-300" />

            <div className="absolute top-3 left-3 flex items-center gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
              {onToggleWatchlist && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleWatchlist(item);
                  }}
                  aria-label={inWatchlist ? strings.hero.removeWatchlist : strings.hero.addWatchlist}
                  className="w-8 h-8 rounded-full apple-glass-button flex items-center justify-center text-white cursor-pointer"
                >
                  {inWatchlist ? (
                    <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" strokeWidth={2} />
                  )}
                </button>
              )}
              {onQuickPlay && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickPlay(item);
                  }}
                  aria-label={`${strings.hero.watchNow}: ${item.title}`}
                  className="w-8 h-8 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center hover:bg-white transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current mr-[-1px]" />
                </button>
              )}
            </div>

            <div className="absolute inset-x-0 bottom-0 p-4 flex flex-col justify-end">
              <h3
                dir="auto"
                className="text-[15px] sm:text-base font-semibold text-[#f5f5f7] truncate leading-snug"
              >
                {item.title}
              </h3>
              <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#c7c7cc] tabular-nums truncate">
                <span>{primaryGenre}</span>
                {item.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.year}</span>
                  </>
                )}
                {showRatings && item.rating !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 text-[#f5f5f7]">
                      <Star className="w-3 h-3 fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
                      {item.rating.toFixed(1)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  }

  if (variant === 'top10') {
    return (
      <article className={`group relative shrink-0 flex items-end gap-2 w-[205px] sm:w-[238px] ${className}`}>
        <span
          aria-hidden="true"
          className="top-rank-num text-[76px] sm:text-[96px] font-bold select-none shrink-0 w-[44px] sm:w-[56px] text-center pb-5"
        >
          {rank}
        </span>
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(item)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect(item);
            }
          }}
          className="flex-1 min-w-0 text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] rounded-xl"
          aria-label={`#${rank}: ${item.title}`}
        >
          <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#141417] ring-1 ring-white/[0.08] transition-transform duration-300 ease-out group-hover:scale-[1.03] group-hover:ring-white/[0.2]">
            <MediaImage
              src={item.poster || item.backdrop}
              fallbackSrc={item.backdrop}
              alt={item.title}
              className="w-full h-full"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
            {onQuickPlay && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickPlay(item);
                }}
                aria-label={`${strings.hero.watchNow}: ${item.title}`}
                className="absolute bottom-3 left-3 w-9 h-9 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current mr-[-1px]" />
              </button>
            )}
          </div>
          <h3 dir="auto" className="mt-2.5 text-[13px] sm:text-[14px] font-medium text-[#f5f5f7] truncate">
            {item.title}
          </h3>
          <p className="mt-0.5 text-[12px] text-[#86868b] truncate tabular-nums">
            {formatKindArabic(item.kind, item.isFeatureFilm, lang)}
            {showRatings && item.rating !== null ? ` · ${item.rating.toFixed(1)}` : ''}
          </p>
        </div>
      </article>
    );
  }

  // Default 2:3 vertical cinema poster card
  return (
    <article className={`group relative min-w-0 ${className}`}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(item);
          }
        }}
        className="block w-full text-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a84ff] rounded-xl"
        aria-label={item.title}
      >
        <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-[#141417] ring-1 ring-white/[0.08] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03] group-hover:ring-white/[0.22] group-hover:shadow-[0_18px_36px_-14px_rgba(0,0,0,0.85)]">
          <MediaImage
            src={item.poster || item.backdrop}
            fallbackSrc={item.backdrop}
            alt={item.title}
            className="w-full h-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/72 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200" />

          <div className="absolute bottom-3 inset-x-3 flex items-center justify-between opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
            {onToggleWatchlist ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleWatchlist(item);
                }}
                aria-label={inWatchlist ? strings.hero.removeWatchlist : strings.hero.addWatchlist}
                className="w-8 h-8 rounded-full apple-glass-button flex items-center justify-center text-white cursor-pointer"
              >
                {inWatchlist ? (
                  <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" strokeWidth={2} />
                )}
              </button>
            ) : (
              <span />
            )}

            {onQuickPlay && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickPlay(item);
                }}
                aria-label={`${strings.hero.watchNow}: ${item.title}`}
                className="w-9 h-9 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center hover:bg-white transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current mr-[-1px]" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-2.5 px-0.5">
          <h3
            dir="auto"
            className="text-[13.5px] sm:text-[14px] font-medium text-[#f5f5f7] truncate leading-snug"
          >
            {item.title}
          </h3>
          <div className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#86868b] tabular-nums truncate">
            <span>{primaryGenre}</span>
            {item.year && (
              <>
                <span aria-hidden="true">·</span>
                <span>{item.year}</span>
              </>
            )}
            {showRatings && item.rating !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 text-[#a1a1a6]">
                  <Star className="w-2.5 h-2.5 fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
                  {item.rating.toFixed(1)}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});

interface ContinueCardProps {
  entry: ContinueWatchingEntry;
  lang?: AppLanguage;
  onResume: (entry: ContinueWatchingEntry) => void;
  onOpenDetail: (item: MediaItem) => void;
  onRemove: (uid: string) => void;
}

export const ContinueWatchingCard: React.FC<ContinueCardProps> = React.memo(({
  entry,
  lang = 'ar',
  onResume,
  onOpenDetail,
  onRemove,
}) => {
  const strings = getStrings(lang);
  const { item, season, episode, episodeTitle, episodeStill, progress } = entry;
  const pct = Math.max(8, Math.min(96, Math.round(progress * 100)));

  return (
    <article className="group relative shrink-0 w-[268px] sm:w-[310px]">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onResume(entry)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onResume(entry);
          }
        }}
        className="relative aspect-video rounded-xl overflow-hidden bg-[#141417] ring-1 ring-white/[0.08] cursor-pointer transition-transform duration-300 ease-out group-hover:scale-[1.02] group-hover:ring-white/[0.2]"
        aria-label={item.title}
      >
        <MediaImage
          src={episodeStill || item.backdrop || item.poster}
          fallbackSrc={item.backdrop || item.poster}
          alt={item.title}
          className="w-full h-full"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(item.uid);
          }}
          aria-label={strings.download.remove}
          className="absolute top-2.5 left-2.5 w-7 h-7 rounded-full apple-glass-button flex items-center justify-center text-white/85 hover:text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        <div className="absolute inset-0 flex items-center justify-center">
          <span className="w-11 h-11 rounded-full bg-[#f5f5f7]/95 text-[#08080a] flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:scale-110">
            <Play className="w-4 h-4 fill-current mr-[-1px]" />
          </span>
        </div>

        <div className="absolute inset-x-3.5 bottom-3 h-[3px] rounded-full bg-white/25 overflow-hidden">
          <div className="h-full bg-[#f5f5f7] rounded-full" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="mt-2.5 flex items-start justify-between gap-2 px-0.5">
        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="min-w-0 text-start cursor-pointer hover:opacity-80 transition-opacity"
        >
          <h3 dir="auto" className="text-[14px] font-medium text-[#f5f5f7] truncate">
            {item.title}
          </h3>
          <p className="mt-0.5 text-[12px] text-[#86868b] truncate tabular-nums">
            {item.isFeatureFilm
              ? strings.detail.resumeMovie
              : `${formatSeasonLabel(season ?? 1, lang)} · ${strings.detail.episodeWord} ${episode ?? 1}${episodeTitle ? ` — ${episodeTitle}` : ''}`}
          </p>
        </button>
      </div>
    </article>
  );
});
