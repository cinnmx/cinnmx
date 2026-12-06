import React, { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getStrings } from '../data/i18n';
import { translateGenre } from '../data/localization';
import type { AppLanguage, MediaItem } from '../types/media';
import { MediaCard } from './MediaCard';
import { ShelfRow } from './ShelfRow';

type SortMode = 'popular' | 'rating' | 'newest';

interface BrowseViewProps {
  title: string;
  subtitle: string;
  items: MediaItem[];
  todaySchedule?: MediaItem[];
  loading: boolean;
  loadingMore?: boolean;
  canLoadMore?: boolean;
  onLoadMore?: () => void;
  initialGenre?: string;
  lang: AppLanguage;
  cardDensity?: 'comfortable' | 'compact';
  showRatings?: boolean;
  watchlistIds: Set<string>;
  onSelect: (item: MediaItem) => void;
  onQuickPlay: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
}

const ALL_TOKEN = '__ALL__';

export const BrowseView: React.FC<BrowseViewProps> = ({
  title,
  subtitle,
  items,
  todaySchedule = [],
  loading,
  loadingMore = false,
  canLoadMore = false,
  onLoadMore,
  initialGenre = '',
  lang,
  cardDensity = 'comfortable',
  showRatings = true,
  watchlistIds,
  onSelect,
  onQuickPlay,
  onToggleWatchlist,
}) => {
  const strings = getStrings(lang);

  const normalizeInitial = (raw: string) => {
    if (!raw || raw === 'الكل' || raw === 'All' || raw === ALL_TOKEN) return ALL_TOKEN;
    return translateGenre(raw, lang);
  };

  const [selectedGenre, setSelectedGenre] = useState<string>(() => normalizeInitial(initialGenre));
  const [sortMode, setSortMode] = useState<SortMode>('popular');

  React.useEffect(() => {
    setSelectedGenre(normalizeInitial(initialGenre));
  }, [initialGenre, title, lang]);

  const sortOptions: Array<{ id: SortMode; label: string }> = [
    { id: 'popular', label: strings.browse.sortPopular },
    { id: 'rating', label: strings.browse.sortRating },
    { id: 'newest', label: strings.browse.sortNewest },
  ];

  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const g of item.genres) {
        const label = translateGenre(g, lang);
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([g]) => g);
    return [ALL_TOKEN, ...sorted];
  }, [items, lang]);

  const filteredItems = useMemo(() => {
    const base =
      selectedGenre === ALL_TOKEN
        ? items
        : items.filter((item) =>
            item.genres.some((g) => translateGenre(g, lang) === selectedGenre)
          );

    const copy = [...base];
    if (sortMode === 'rating') {
      copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    } else if (sortMode === 'newest') {
      copy.sort((a, b) => parseInt(b.year || '0', 10) - parseInt(a.year || '0', 10));
    } else {
      copy.sort((a, b) => {
        const ya = parseInt(a.year || '0', 10) >= 2024 ? 18 : 0;
        const yb = parseInt(b.year || '0', 10) >= 2024 ? 18 : 0;
        return (b.popularity ?? 0) + yb - ((a.popularity ?? 0) + ya);
      });
    }
    return copy;
  }, [items, selectedGenre, sortMode, lang]);

  const gridClasses =
    cardDensity === 'compact'
      ? 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-x-3 sm:gap-x-4 gap-y-6'
      : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 sm:gap-x-5 gap-y-8';

  return (
    <div className="pt-24 sm:pt-28 pb-20 min-h-[80vh]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/[0.08]">
          <div>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#f5f5f7] leading-tight">
              {title}
            </h1>
            <p className="mt-2 text-[14.5px] sm:text-[15.5px] text-[#a1a1a6] max-w-2xl">
              {subtitle}
            </p>
          </div>

          <div
            role="group"
            aria-label={strings.browse.sortPopular}
            className="inline-flex items-center p-1 rounded-xl bg-[#161619] border border-white/[0.07] self-start md:self-auto"
          >
            {sortOptions.map((opt) => {
              const active = sortMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortMode(opt.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2a2a2f] text-[#f5f5f7]'
                      : 'text-[#86868b] hover:text-[#f5f5f7]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {todaySchedule.length > 0 && selectedGenre === ALL_TOKEN && (
        <ShelfRow
          title={strings.browse.airingToday}
          subtitle={strings.browse.airingTodaySub}
          lang={lang}
          className="mt-10 mb-12"
        >
          {todaySchedule.map((show) => (
            <MediaCard
              key={`sched-${show.uid}`}
              item={show}
              variant="landscape"
              lang={lang}
              showRatings={showRatings}
              inWatchlist={watchlistIds.has(show.uid)}
              onSelect={onSelect}
              onQuickPlay={onQuickPlay}
              onToggleWatchlist={onToggleWatchlist}
            />
          ))}
        </ShelfRow>
      )}

      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 mt-8 mb-8">
        <div
          role="tablist"
          aria-label={strings.search.byGenre}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {genres.map((genre) => {
            const active = selectedGenre === genre;
            const label = genre === ALL_TOKEN ? strings.browse.all : genre;
            return (
              <button
                key={genre}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedGenre(genre)}
                className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#f5f5f7] text-[#08080a]'
                    : 'bg-[#161619] text-[#a1a1a6] hover:bg-[#222227] hover:text-[#f5f5f7]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        {!loading && (
          <p className="mt-4 text-[12.5px] text-[#86868b] tabular-nums">
            {filteredItems.length} {strings.browse.availableWorks}
            {selectedGenre !== ALL_TOKEN ? ` · ${selectedGenre}` : ''}
          </p>
        )}
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
        {loading ? (
          <div className={gridClasses}>
            {Array.from({ length: 18 }).map((_, idx) => (
              <div key={idx}>
                <div className="aspect-[2/3] rounded-xl skeleton-shimmer" />
                <div className="h-3.5 w-3/4 rounded skeleton-shimmer mt-2.5" />
                <div className="h-3 w-1/2 rounded skeleton-shimmer mt-1.5" />
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-lg font-medium text-[#f5f5f7]">{strings.browse.noMatches}</p>
            <p className="mt-2 text-sm text-[#86868b]">{strings.browse.noMatchesSub}</p>
            <button
              type="button"
              onClick={() => setSelectedGenre(ALL_TOKEN)}
              className="mt-6 h-10 px-5 rounded-xl bg-[#f5f5f7] text-[#08080a] text-sm font-semibold hover:bg-white transition-colors cursor-pointer"
            >
              {strings.browse.showAll}
            </button>
          </div>
        ) : (
          <>
            <div className={gridClasses}>
              {filteredItems.map((item) => (
                <MediaCard
                  key={item.uid}
                  item={item}
                  variant="poster"
                  lang={lang}
                  showRatings={showRatings}
                  inWatchlist={watchlistIds.has(item.uid)}
                  onSelect={onSelect}
                  onQuickPlay={onQuickPlay}
                  onToggleWatchlist={onToggleWatchlist}
                />
              ))}
            </div>

            {canLoadMore && onLoadMore && (
              <div className="mt-14 flex justify-center">
                <button
                  type="button"
                  onClick={onLoadMore}
                  disabled={loadingMore}
                  className="h-11 px-8 rounded-xl bg-[#1c1c1f] hover:bg-[#28282d] border border-white/[0.1] text-[#f5f5f7] text-[14px] font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loadingMore ? strings.browse.loadingMore : strings.browse.loadMore}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
