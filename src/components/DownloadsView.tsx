import React from 'react';
import { Download, ExternalLink, Layers, Trash2 } from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatSeasonLabel } from '../data/localization';
import type { AppLanguage, DownloadEntry, MediaItem } from '../types/media';
import { MediaImage } from './MediaImage';

interface DownloadsViewProps {
  downloads: DownloadEntry[];
  lang: AppLanguage;
  onSelectMedia: (item: MediaItem) => void;
  onOpenDownloadForEntry: (entry: DownloadEntry) => void;
  onRemoveEntry: (id: string) => void;
  onClearAll: () => void;
  onExplore: () => void;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  downloads,
  lang,
  onSelectMedia,
  onOpenDownloadForEntry,
  onRemoveEntry,
  onClearAll,
  onExplore,
}) => {
  const strings = getStrings(lang);

  return (
    <div className="pt-24 sm:pt-28 pb-24 min-h-[82vh]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
        <div className="pb-8 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#f5f5f7]">
              {strings.download.pageTitle}
            </h1>
            <p className="mt-2 text-[15px] text-[#a1a1a6]">
              {strings.download.pageSubtitle}
            </p>
          </div>

          {downloads.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="h-10 px-4 rounded-xl bg-[#18181d] hover:bg-[#222229] border border-white/[0.08] text-[13px] font-medium text-[#d1d1d6] hover:text-white inline-flex items-center gap-2 self-start sm:self-auto transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{strings.download.clearAll}</span>
            </button>
          )}
        </div>

        {downloads.length === 0 ? (
          <div className="py-24 flex flex-col items-center text-center max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-[#161619] border border-white/[0.08] flex items-center justify-center text-[#86868b] mb-5">
              <Download className="w-6 h-6" strokeWidth={1.6} />
            </div>
            <h2 className="text-xl font-semibold text-[#f5f5f7]">{strings.download.emptyTitle}</h2>
            <p className="mt-2 text-[14.5px] text-[#86868b] leading-relaxed">
              {strings.download.emptyDesc}
            </p>
            <button
              type="button"
              onClick={onExplore}
              className="mt-7 h-11 px-7 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[14px] font-semibold transition-colors cursor-pointer"
            >
              {strings.watchlist.explore}
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
            {downloads.map((entry) => {
              const subtitle =
                entry.kind === 'season-pack'
                  ? `${formatSeasonLabel(entry.season ?? 1, lang)} · ${strings.download.seasonPackLabel} (${entry.episodeCount ?? 0})`
                  : entry.item.isFeatureFilm
                  ? entry.item.year || strings.nav.movies
                  : `${formatSeasonLabel(entry.season ?? 1, lang)} · ${strings.detail.episodeWord} ${entry.episode ?? 1}`;

              const dateStr = new Date(entry.createdAt).toLocaleDateString(
                lang === 'en' ? 'en-US' : 'ar-EG',
                { month: 'short', day: 'numeric' }
              );

              return (
                <article
                  key={entry.id}
                  className="p-3.5 rounded-2xl bg-[#121216] border border-white/[0.08] hover:border-white/[0.15] flex items-center gap-4 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectMedia(entry.item)}
                    className="w-16 sm:w-20 aspect-[2/3] rounded-xl overflow-hidden bg-[#1a1a20] shrink-0 cursor-pointer"
                  >
                    <MediaImage
                      src={entry.item.poster || entry.item.backdrop}
                      fallbackSrc={entry.item.backdrop}
                      alt={entry.item.title}
                      className="w-full h-full"
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectMedia(entry.item)}
                      className="text-right block w-full cursor-pointer"
                    >
                      <h3 dir="auto" className="text-[15.5px] font-semibold text-[#f5f5f7] truncate">
                        {entry.item.title}
                      </h3>
                    </button>
                    <p className="mt-1 text-[12.5px] text-[#a1a1a6] truncate tabular-nums">
                      {subtitle}
                    </p>
                    <p className="mt-1 text-[11.5px] text-[#86868b] tabular-nums">
                      {entry.quality} ·{' '}
                      {lang === 'en'
                        ? `Node ${entry.serverIndex + 1}`
                        : `خادم التحميل ${entry.serverIndex + 1}`}{' '}
                      · {dateStr}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {entry.kind === 'season-pack' ? (
                        <button
                          type="button"
                          onClick={() => onOpenDownloadForEntry(entry)}
                          className="h-9 px-3.5 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>{strings.download.openAgain}</span>
                        </button>
                      ) : (
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-3.5 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{strings.download.openAgain}</span>
                          <ExternalLink className="w-3 h-3 opacity-60" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => onRemoveEntry(entry.id)}
                        className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#a1a1a6] hover:text-[#f5f5f7] text-[12.5px] transition-colors cursor-pointer"
                      >
                        {strings.download.remove}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
