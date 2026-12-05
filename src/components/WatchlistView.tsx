import React, { useMemo, useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import type { ContinueWatchingEntry, MediaItem, MediaKind } from '../types/media';
import { ContinueWatchingCard, MediaCard } from './MediaCard';
import { ShelfRow } from './ShelfRow';

interface WatchlistViewProps {
  watchlist: MediaItem[];
  continueWatching: ContinueWatchingEntry[];
  onSelect: (item: MediaItem) => void;
  onQuickPlay: (item: MediaItem) => void;
  onResume: (entry: ContinueWatchingEntry) => void;
  onRemoveContinue: (uid: string) => void;
  onClearContinue: () => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onExplore: () => void;
}

type FilterKind = 'all' | MediaKind;

const FILTER_TABS: Array<{ id: FilterKind; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'series', label: 'مسلسلات' },
  { id: 'movie', label: 'أفلام' },
  { id: 'anime', label: 'أنمي' },
];

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  watchlist,
  continueWatching,
  onSelect,
  onQuickPlay,
  onResume,
  onRemoveContinue,
  onClearContinue,
  onToggleWatchlist,
  onExplore,
}) => {
  const [filter, setFilter] = useState<FilterKind>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return watchlist;
    return watchlist.filter((item) => item.kind === filter);
  }, [watchlist, filter]);

  return (
    <div className="pt-24 sm:pt-28 pb-20 min-h-[82vh]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
        <div className="pb-8 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#f5f5f7]">
              قائمتي
            </h1>
            <p className="mt-2 text-[15px] text-[#a1a1a6]">
              أعمالك المحفوظة وما توقّفت عنده في مكان واحد.
            </p>
          </div>
          {watchlist.length > 0 && (
            <div
              role="group"
              aria-label="تصفية القائمة"
              className="inline-flex items-center p-1 rounded-xl bg-[#161619] border border-white/[0.07] self-start sm:self-auto"
            >
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#2a2a2f] text-[#f5f5f7]'
                      : 'text-[#86868b] hover:text-[#f5f5f7]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Continue watching history */}
      {continueWatching.length > 0 && (
        <div className="mt-10 mb-14">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 flex items-center justify-between mb-1">
            <span className="sr-only">متابعة المشاهدة</span>
          </div>
          <ShelfRow
            title="متابعة المشاهدة"
            subtitle="استكمل المشاهدة فوراً من آخر نقطة"
            actionLabel="مسح السجل"
            onAction={onClearContinue}
          >
            {continueWatching.map((entry) => (
              <ContinueWatchingCard
                key={entry.item.uid}
                entry={entry}
                onResume={onResume}
                onOpenDetail={onSelect}
                onRemove={onRemoveContinue}
              />
            ))}
          </ShelfRow>
        </div>
      )}

      {/* Saved Watchlist Grid */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 mt-10">
        {watchlist.length > 0 && (
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-[20px] font-semibold text-[#f5f5f7]">
              المحفوظات
              <span className="mr-2 text-[14px] font-normal text-[#86868b] tabular-nums">
                · {filtered.length}
              </span>
            </h2>
          </div>
        )}

        {watchlist.length === 0 ? (
          <div className="py-24 flex flex-col items-center text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#161619] border border-white/[0.08] flex items-center justify-center text-[#86868b] mb-5">
              <Bookmark className="w-6 h-6" strokeWidth={1.6} />
            </div>
            <h2 className="text-xl font-semibold text-[#f5f5f7]">قائمتك فارغة حالياً</h2>
            <p className="mt-2 text-[14.5px] text-[#86868b] leading-relaxed">
              احفظ الأفلام والمسلسلات التي تود مشاهدتها لاحقاً لتصل إليها بسهولة في أي وقت.
            </p>
            <button
              type="button"
              onClick={onExplore}
              className="mt-7 h-11 px-7 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[14px] font-semibold transition-colors cursor-pointer"
            >
              تصفّح الأعمال
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-base text-[#a1a1a6]">لا توجد أعمال محفوظة ضمن هذا القسم.</p>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-4 text-sm text-[#0a84ff] hover:underline cursor-pointer"
            >
              عرض جميع المحفوظات
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 sm:gap-x-5 gap-y-8">
            {filtered.map((item) => (
              <div key={item.uid} className="relative">
                <MediaCard
                  item={item}
                  variant="poster"
                  inWatchlist
                  onSelect={onSelect}
                  onQuickPlay={onQuickPlay}
                  onToggleWatchlist={onToggleWatchlist}
                />
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(item)}
                  aria-label={`حذف ${item.title}`}
                  className="sr-only"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
