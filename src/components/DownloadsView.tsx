import React from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatSeasonLabel } from '../data/localization';
import type { AppLanguage, MediaItem, OfflineDownloadRecord } from '../types/media';
import { MediaImage } from './MediaImage';

interface DownloadsViewProps {
  records: OfflineDownloadRecord[];
  totalUsedBytes: number;
  lang: AppLanguage;
  onSelectMedia: (item: MediaItem) => void;
  onPlayOffline: (record: OfflineDownloadRecord) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onExplore: () => void;
}

function formatBytes(bytes: number, lang: AppLanguage): string {
  if (!bytes || bytes <= 0) return lang === 'en' ? '0 MB' : '0 ميجابايت';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    const gb = (mb / 1024).toFixed(2);
    return lang === 'en' ? `${gb} GB` : `${gb} جيجابايت`;
  }
  return lang === 'en' ? `${mb.toFixed(0)} MB` : `${mb.toFixed(0)} ميجابايت`;
}

function formatSpeed(bps: number, lang: AppLanguage): string {
  if (!bps || bps <= 0) return '';
  const mbps = bps / (1024 * 1024);
  if (mbps >= 1) return `${mbps.toFixed(1)} MB/s`;
  const kbps = Math.round(bps / 1024);
  return lang === 'en' ? `${kbps} KB/s` : `${kbps} ك.ب/ث`;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  records,
  totalUsedBytes,
  lang,
  onSelectMedia,
  onPlayOffline,
  onPause,
  onResume,
  onRemove,
  onClearAll,
  onExplore,
}) => {
  const strings = getStrings(lang);

  return (
    <div className="pt-24 sm:pt-28 pb-24 min-h-[82vh]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
        <div className="pb-6 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#f5f5f7]">
              {strings.download.pageTitle}
            </h1>
            <p className="mt-2 text-[14.5px] sm:text-[15.5px] text-[#a1a1a6]">
              {strings.download.pageSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            {totalUsedBytes > 0 && (
              <div className="h-10 px-3.5 rounded-xl bg-[#141418] border border-white/[0.08] text-[12.5px] text-[#c7c7cc] inline-flex items-center gap-2 tabular-nums">
                <HardDrive className="w-4 h-4 text-[#0a84ff]" />
                <span>
                  {strings.download.storageUsed}:{' '}
                  <strong className="text-[#f5f5f7]">{formatBytes(totalUsedBytes, lang)}</strong>
                </span>
              </div>
            )}

            {records.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="h-10 px-4 rounded-xl bg-[#18181d] hover:bg-[#222229] border border-white/[0.08] text-[13px] font-medium text-[#d1d1d6] hover:text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{strings.download.clearAll}</span>
              </button>
            )}
          </div>
        </div>

        {records.length === 0 ? (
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
          <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-4">
            {records.map((rec) => {
              const isCompleted = rec.status === 'completed';
              const isActive =
                rec.status === 'downloading' ||
                rec.status === 'resolving' ||
                rec.status === 'queued';
              const pct = Math.max(0, Math.min(100, Math.round((rec.progress || 0) * 100)));
              const subtitle = rec.item.isFeatureFilm
                ? rec.item.year || strings.nav.movies
                : `${formatSeasonLabel(rec.season ?? 1, lang)} · ${strings.detail.episodeWord} ${
                    rec.episode ?? 1
                  }${rec.episodeTitle ? ` — ${rec.episodeTitle}` : ''}`;

              const speedText = rec.status === 'downloading' ? formatSpeed(rec.speedBps, lang) : '';

              let statusText = strings.download.offlineBadge;
              if (rec.status === 'queued') statusText = strings.download.queued;
              else if (rec.status === 'resolving') statusText = strings.download.resolving;
              else if (rec.status === 'downloading') statusText = `${strings.download.downloading} ${pct}%`;
              else if (rec.status === 'paused') statusText = `${strings.download.paused} · ${pct}%`;
              else if (rec.status === 'error') statusText = strings.download.failed;

              return (
                <article
                  key={rec.id}
                  className="p-3.5 rounded-2xl bg-[#121216] border border-white/[0.08] hover:border-white/[0.15] flex items-center gap-4 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => (isCompleted ? onPlayOffline(rec) : onSelectMedia(rec.item))}
                    className="relative w-20 sm:w-24 aspect-[2/3] rounded-xl overflow-hidden bg-[#1a1a20] shrink-0 cursor-pointer group"
                  >
                    <MediaImage
                      src={rec.item.poster || rec.item.backdrop}
                      fallbackSrc={rec.item.backdrop}
                      alt={rec.item.title}
                      className="w-full h-full"
                    />
                    {isCompleted && (
                      <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-90 group-hover:opacity-100 transition-opacity">
                        <span className="w-9 h-9 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center shadow-lg">
                          <Play className="w-4 h-4 fill-current mr-[-1px]" />
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectMedia(rec.item)}
                        className="text-start min-w-0 cursor-pointer"
                      >
                        <h3
                          dir="auto"
                          className="text-[15.5px] font-semibold text-[#f5f5f7] truncate"
                        >
                          {rec.item.title}
                        </h3>
                      </button>
                      {isCompleted && (
                        <CheckCircle2 className="w-4 h-4 text-[#30d158] shrink-0 mt-0.5" />
                      )}
                    </div>

                    <p dir="auto" className="mt-0.5 text-[12.5px] text-[#a1a1a6] truncate tabular-nums">
                      {subtitle}
                    </p>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-[#86868b] tabular-nums">
                      <span>{rec.quality}</span>
                      <span>·</span>
                      <span>
                        {rec.bytesTotal > 0 && !isCompleted
                          ? `${formatBytes(rec.bytesLoaded, lang)} / ${formatBytes(rec.bytesTotal, lang)}`
                          : formatBytes(rec.bytesLoaded, lang)}
                      </span>
                      {speedText && (
                        <>
                          <span>·</span>
                          <span className="text-[#0a84ff]">{speedText}</span>
                        </>
                      )}
                    </div>

                    {/* Live Progress Bar for incomplete downloads */}
                    {!isCompleted && (
                      <div className="mt-2.5 space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              rec.status === 'error'
                                ? 'bg-[#ff453a]'
                                : rec.status === 'paused'
                                ? 'bg-[#ffd60a]'
                                : 'bg-[#0a84ff]'
                            }`}
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-[#86868b] tabular-nums">{statusText}</p>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {isCompleted ? (
                        <button
                          type="button"
                          onClick={() => onPlayOffline(rec)}
                          className="h-9 px-4 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <WifiOff className="w-3.5 h-3.5" />
                          <span>{strings.download.watchOffline}</span>
                        </button>
                      ) : isActive ? (
                        <button
                          type="button"
                          onClick={() => onPause(rec.id)}
                          className="h-9 px-3.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-[#f5f5f7] text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {rec.status === 'resolving' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Pause className="w-3.5 h-3.5" />
                          )}
                          <span>{strings.download.pause}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onResume(rec.id)}
                          className="h-9 px-3.5 rounded-xl bg-[#0a84ff] hover:bg-[#1a8cff] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          {rec.status === 'error' ? (
                            <RotateCcw className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                          <span>
                            {rec.status === 'error' ? strings.download.retry : strings.download.resume}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onRemove(rec.id)}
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
