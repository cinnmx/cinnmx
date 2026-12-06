import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Loader2, Search, X } from 'lucide-react';
import { getStrings } from '../data/i18n';
import { QUICK_SEARCH_SUGGESTIONS, translateGenre } from '../data/localization';
import { searchAllCatalogs } from '../services/mediaCatalog';
import { loadRecentSearches, saveRecentSearches } from '../services/userLibrary';
import type { AppLanguage, MediaItem, MediaKind } from '../types/media';
import { MediaCard } from './MediaCard';

interface SearchOverlayProps {
  open: boolean;
  lang: AppLanguage;
  showRatings?: boolean;
  onClose: () => void;
  watchlistIds: Set<string>;
  onSelect: (item: MediaItem) => void;
  onQuickPlay: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onPickGenre: (genre: string) => void;
}

const BASE_GENRES = [
  'Drama',
  'Sci-Fi',
  'Action',
  'Thriller',
  'Comedy',
  'Crime',
  'Mystery',
  'Fantasy',
  'Horror',
  'Adventure',
  'Romance',
  'Documentary',
];

type KindTab = 'all' | MediaKind;

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  open,
  lang,
  showRatings = true,
  onClose,
  watchlistIds,
  onSelect,
  onQuickPlay,
  onToggleWatchlist,
  onPickGenre,
}) => {
  const strings = getStrings(lang);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [kindTab, setKindTab] = useState<KindTab>('all');
  const [recent, setRecent] = useState<string[]>(() => loadRecentSearches());
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setHasSearched(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const list = await searchAllCatalogs(trimmed);
        if (cancelled) return;
        setResults(list);
        setHasSearched(true);
        if (list.length > 0) {
          setRecent((prev) => {
            const next = [trimmed, ...prev.filter((q) => q !== trimmed)].slice(0, 8);
            saveRecentSearches(next);
            return next;
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 340);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const filteredResults = useMemo(() => {
    if (kindTab === 'all') return results;
    return results.filter((r) => r.kind === kindTab);
  }, [results, kindTab]);

  const counts = useMemo(() => {
    let series = 0;
    let movie = 0;
    let anime = 0;
    for (const r of results) {
      if (r.kind === 'series') series++;
      else if (r.kind === 'movie') movie++;
      else if (r.kind === 'anime') anime++;
    }
    return { all: results.length, series, movie, anime };
  }, [results]);

  if (!open) return null;

  const clearRecent = () => {
    setRecent([]);
    saveRecentSearches([]);
  };

  const handleChooseItem = (item: MediaItem) => {
    onClose();
    onSelect(item);
  };

  const handlePlayItem = (item: MediaItem) => {
    onClose();
    onQuickPlay(item);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={strings.nav.search}
      className="fixed inset-0 z-50 bg-[#08080a]/95 backdrop-blur-2xl overflow-y-auto"
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-20">
        <div className="flex items-center gap-3 pb-6 border-b border-white/[0.1]">
          <div className="relative flex-1 flex items-center">
            <Search
              className={`w-5 h-5 text-[#86868b] absolute ${
                lang === 'en' ? 'left-4' : 'right-4'
              } pointer-events-none`}
              strokeWidth={2}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setKindTab('all');
              }}
              placeholder={strings.search.placeholder}
              className={`w-full h-12 sm:h-14 ${
                lang === 'en' ? 'pl-12 pr-11' : 'pr-12 pl-11'
              } rounded-2xl bg-[#18181c] border border-white/[0.1] focus:border-[#0a84ff] text-[15.5px] sm:text-[17px] text-[#f5f5f7] placeholder:text-[#6e6e73] outline-none transition-colors`}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label={strings.search.clear}
                className={`absolute ${
                  lang === 'en' ? 'right-3' : 'left-3'
                } w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-[#d1d1d6] flex items-center justify-center cursor-pointer`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-12 sm:h-14 px-4 sm:px-5 rounded-2xl text-[14.5px] font-medium text-[#a1a1a6] hover:text-[#f5f5f7] hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {strings.search.cancel}
          </button>
        </div>

        {query.trim().length < 2 ? (
          <div className="mt-10 space-y-12">
            {recent.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[16px] font-semibold text-[#f5f5f7]">
                    {strings.search.recent}
                  </h2>
                  <button
                    type="button"
                    onClick={clearRecent}
                    className="text-[13px] text-[#86868b] hover:text-[#f5f5f7] transition-colors cursor-pointer"
                  >
                    {strings.search.clear}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recent.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setQuery(term)}
                      className="h-9 px-3.5 rounded-lg bg-[#161619] hover:bg-[#222227] text-[13.5px] text-[#d1d1d6] hover:text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#86868b]" />
                      <span dir="auto">{term}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="text-[16px] font-semibold text-[#f5f5f7] mb-4">
                {strings.search.popular}
              </h2>
              <div className="flex flex-wrap gap-2">
                {QUICK_SEARCH_SUGGESTIONS.map((item) => (
                  <button
                    key={item.query}
                    type="button"
                    onClick={() => setQuery(item.query)}
                    className="h-9 px-4 rounded-lg bg-[#161619] hover:bg-[#242429] text-[13.5px] font-medium text-[#e5e5ea] transition-colors cursor-pointer"
                  >
                    <span dir="auto">{item.label}</span>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h2 className="text-[16px] font-semibold text-[#f5f5f7] mb-4">
                {strings.search.byGenre}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {BASE_GENRES.map((genre) => {
                  const localized = translateGenre(genre, lang);
                  return (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => {
                        onClose();
                        onPickGenre(localized);
                      }}
                      className="h-16 px-5 rounded-xl bg-[#141417] hover:bg-[#1e1e23] border border-white/[0.07] text-start flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="text-[15px] font-medium text-[#f5f5f7]">{localized}</span>
                      <span className="text-[#6e6e73] text-sm" aria-hidden="true">
                        {lang === 'en' ? '→' : '←'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-[#a1a1a6]">
            <Loader2 className="w-6 h-6 animate-spin text-[#f5f5f7]" />
            <p className="text-[14px]">{strings.search.searching}</p>
          </div>
        ) : hasSearched && results.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-lg font-medium text-[#f5f5f7]">
              {strings.search.noResults} «{query.trim()}»
            </p>
            <p className="mt-2 text-[14px] text-[#86868b]">{strings.search.noResultsSub}</p>
          </div>
        ) : (
          <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div
                role="tablist"
                aria-label={strings.nav.search}
                className="inline-flex items-center p-1 rounded-xl bg-[#161619] border border-white/[0.07]"
              >
                {(
                  [
                    { id: 'all', label: strings.search.all, count: counts.all },
                    { id: 'movie', label: strings.search.movies, count: counts.movie },
                    { id: 'series', label: strings.search.series, count: counts.series },
                    { id: 'anime', label: strings.search.anime, count: counts.anime },
                  ] as const
                )
                  .filter((t) => t.id === 'all' || t.count > 0)
                  .map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={kindTab === tab.id}
                      onClick={() => setKindTab(tab.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                        kindTab === tab.id
                          ? 'bg-[#2a2a2f] text-[#f5f5f7]'
                          : 'text-[#86868b] hover:text-[#f5f5f7]'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 sm:gap-x-5 gap-y-8">
              {filteredResults.map((item) => (
                <MediaCard
                  key={item.uid}
                  item={item}
                  variant="poster"
                  lang={lang}
                  showRatings={showRatings}
                  inWatchlist={watchlistIds.has(item.uid)}
                  onSelect={handleChooseItem}
                  onQuickPlay={handlePlayItem}
                  onToggleWatchlist={onToggleWatchlist}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
