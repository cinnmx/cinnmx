import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  HardDrive,
  Layers,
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
  onRemoveSeriesGroup: (uid: string) => void;
  onClearAll: () => void;
  onExplore: () => void;
}

interface DownloadGroup {
  uid: string;
  item: MediaItem;
  posterSrc: string | null;
  records: OfflineDownloadRecord[];
  isSingleMovie: boolean;
  completedCount: number;
  activeCount: number;
  hasError: boolean;
  quotaError: boolean;
  totalBytesLoaded: number;
  totalBytesExpected: number;
  seasons: number[];
  latestCreatedAt: number;
}

function formatBytes(bytes: number, lang: AppLanguage): string {
  if (!bytes || bytes <= 0) return lang === 'en' ? '0 MB' : '0 ميجابايت';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    const gb = (mb / 1024).toFixed(2);
    return lang === 'en' ? `${gb} GB` : `${gb} جيجابايت`;
  }
  return lang === 'en' ? `${Math.max(1, Math.round(mb))} MB` : `${Math.max(1, Math.round(mb))} ميجابايت`;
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
  onRemoveSeriesGroup,
  onClearAll,
  onExplore,
}) => {
  const strings = getStrings(lang);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [activeSeason, setActiveSeason] = useState<number | 'all'>('all');

  const groups = useMemo<DownloadGroup[]>(() => {
    const map = new Map<string, OfflineDownloadRecord[]>();
    for (const rec of records) {
      const uid = rec.uid || rec.item.uid;
      const list = map.get(uid) ?? [];
      list.push(rec);
      map.set(uid, list);
    }

    const out: DownloadGroup[] = [];
    for (const [uid, recs] of map.entries()) {
      const sorted = [...recs].sort((a, b) => {
        const sa = a.season ?? 1;
        const sb = b.season ?? 1;
        if (sa !== sb) return sa - sb;
        const ea = a.episode ?? 1;
        const eb = b.episode ?? 1;
        if (ea !== eb) return ea - eb;
        return b.createdAt - a.createdAt;
      });

      const first = sorted[0];
      const isSingleMovie =
        sorted.length === 1 && first.item.isFeatureFilm && first.season == null;

      let posterSrc: string | null = null;
      let latestCreatedAt = 0;
      let totalBytesLoaded = 0;
      let totalBytesExpected = 0;
      let completedCount = 0;
      let activeCount = 0;
      let hasError = false;
      let quotaError = false;
      const seasonSet = new Set<number>();

      for (const r of sorted) {
        if (!posterSrc) {
          posterSrc = r.posterDataUrl || r.item.poster || r.item.backdrop || null;
        }
        if (r.createdAt > latestCreatedAt) latestCreatedAt = r.createdAt;
        totalBytesLoaded += r.bytesLoaded || 0;
        totalBytesExpected += Math.max(r.bytesLoaded || 0, r.bytesTotal || 0);
        if (r.status === 'completed') completedCount++;
        if (r.status === 'downloading' || r.status === 'resolving' || r.status === 'queued') {
          activeCount++;
        }
        if (r.status === 'error') {
          hasError = true;
          if (r.errorMessage === 'QUOTA_EXCEEDED') quotaError = true;
        }
        if (!isSingleMovie) {
          seasonSet.add(r.season ?? 1);
        }
      }

      out.push({
        uid,
        item: first.item,
        posterSrc,
        records: sorted,
        isSingleMovie,
        completedCount,
        activeCount,
        hasError,
        quotaError,
        totalBytesLoaded,
        totalBytesExpected,
        seasons: Array.from(seasonSet).sort((a, b) => a - b),
        latestCreatedAt,
      });
    }

    out.sort((a, b) => {
      if (a.activeCount > 0 && b.activeCount === 0) return -1;
      if (b.activeCount > 0 && a.activeCount === 0) return 1;
      return b.latestCreatedAt - a.latestCreatedAt;
    });
    return out;
  }, [records]);

  const selectedGroup = useMemo(
    () => (selectedUid ? groups.find((g) => g.uid === selectedUid) ?? null : null),
    [groups, selectedUid]
  );

  useEffect(() => {
    if (selectedUid && !selectedGroup) {
      setSelectedUid(null);
      setActiveSeason('all');
    }
  }, [selectedUid, selectedGroup]);

  useEffect(() => {
    if (!selectedGroup) return;
    if (
      activeSeason !== 'all' &&
      !selectedGroup.seasons.includes(activeSeason)
    ) {
      setActiveSeason('all');
    }
  }, [selectedGroup, activeSeason]);

  const visibleSeriesRecords = useMemo(() => {
    if (!selectedGroup) return [];
    if (activeSeason === 'all') return selectedGroup.records;
    return selectedGroup.records.filter((r) => (r.season ?? 1) === activeSeason);
  }, [selectedGroup, activeSeason]);

  const BackArrow = lang === 'en' ? ArrowLeft : ArrowRight;

  return (
    <div className="pt-24 sm:pt-28 pb-24 min-h-[82vh]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12">
        {/* Top Library Header */}
        <div className="pb-6 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            {selectedGroup && (
              <button
                type="button"
                onClick={() => {
                  setSelectedUid(null);
                  setActiveSeason('all');
                }}
                className="mb-3 min-h-[40px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-[13px] font-medium text-[#f5f5f7] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <BackArrow className="w-4 h-4" />
                <span>{strings.download.backToLibrary}</span>
              </button>
            )}
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#f5f5f7]">
              {selectedGroup ? selectedGroup.item.title : strings.download.pageTitle}
            </h1>
            <p className="mt-2 text-[14.5px] sm:text-[15.5px] text-[#a1a1a6]">
              {selectedGroup
                ? `${selectedGroup.completedCount} / ${selectedGroup.records.length} ${strings.download.seriesEpisodesCount} · ${formatBytes(selectedGroup.totalBytesLoaded, lang)}`
                : strings.download.pageSubtitle}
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

            {selectedGroup ? (
              <>
                <button
                  type="button"
                  onClick={() => onSelectMedia(selectedGroup.item)}
                  className="h-10 px-4 rounded-xl bg-[#18181d] hover:bg-[#222229] border border-white/[0.08] text-[13px] font-medium text-[#f5f5f7] inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4 text-[#0a84ff]" />
                  <span>{strings.hero.details}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveSeriesGroup(selectedGroup.uid)}
                  className="h-10 px-4 rounded-xl bg-[#ff453a]/12 hover:bg-[#ff453a]/22 border border-[#ff453a]/30 text-[13px] font-medium text-[#ff6961] inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{strings.download.deleteSeries}</span>
                </button>
              </>
            ) : (
              records.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAll}
                  className="h-10 px-4 rounded-xl bg-[#18181d] hover:bg-[#222229] border border-white/[0.08] text-[13px] font-medium text-[#d1d1d6] hover:text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{strings.download.clearAll}</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Empty State */}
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
        ) : selectedGroup ? (
          /* ───────────── Inside Series Poster: Seasons + Episode Cards ───────────── */
          <div className="mt-6 space-y-6">
            {/* Series Overview Banner Card */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[#111115] border border-white/[0.08] flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 sm:w-20 aspect-[2/3] rounded-xl overflow-hidden bg-[#1a1a20] shrink-0 ring-1 ring-white/[0.08]">
                  <MediaImage
                    src={selectedGroup.posterSrc}
                    fallbackSrc={selectedGroup.item.backdrop}
                    alt={selectedGroup.item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <h2 dir="auto" className="text-lg sm:text-xl font-bold text-[#f5f5f7] truncate">
                    {selectedGroup.item.title}
                  </h2>
                  <p className="mt-1 text-[13px] text-[#a1a1a6] tabular-nums">
                    {selectedGroup.completedCount} {strings.download.readyCount}
                    {selectedGroup.activeCount > 0 &&
                      ` · ${selectedGroup.activeCount} ${strings.download.downloadingCount}`}
                    {selectedGroup.seasons.length > 0 &&
                      ` · ${selectedGroup.seasons.length} ${strings.download.seasonCount}`}
                  </p>
                  {selectedGroup.quotaError && (
                    <p className="mt-1.5 text-[12.5px] text-[#ff6961]">
                      {strings.download.quotaError}
                    </p>
                  )}
                </div>
              </div>

              {selectedGroup.completedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const firstDone =
                      selectedGroup.records.find((r) => r.status === 'completed') ??
                      selectedGroup.records[0];
                    if (firstDone) onPlayOffline(firstDone);
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{strings.download.watchOffline}</span>
                </button>
              )}
            </div>

            {/* Season Tabs if multiple seasons */}
            {selectedGroup.seasons.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setActiveSeason('all')}
                  className={`h-10 px-4 rounded-xl text-[13px] font-medium shrink-0 border transition-colors cursor-pointer ${
                    activeSeason === 'all'
                      ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                      : 'bg-[#141418] border-white/[0.08] text-[#a1a1a6] hover:text-[#f5f5f7]'
                  }`}
                >
                  {strings.browse.all} ({selectedGroup.records.length})
                </button>
                {selectedGroup.seasons.map((sNum) => {
                  const count = selectedGroup.records.filter((r) => (r.season ?? 1) === sNum).length;
                  const active = activeSeason === sNum;
                  return (
                    <button
                      key={sNum}
                      type="button"
                      onClick={() => setActiveSeason(sNum)}
                      className={`h-10 px-4 rounded-xl text-[13px] font-medium shrink-0 border tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                          : 'bg-[#141418] border-white/[0.08] text-[#a1a1a6] hover:text-[#f5f5f7]'
                      }`}
                    >
                      {formatSeasonLabel(sNum, lang)} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Episode Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {visibleSeriesRecords.map((rec) => {
                const isCompleted = rec.status === 'completed';
                const isActive =
                  rec.status === 'downloading' ||
                  rec.status === 'resolving' ||
                  rec.status === 'queued';
                const pct = Math.max(0, Math.min(100, Math.round((rec.progress || 0) * 100)));
                const speedText = rec.status === 'downloading' ? formatSpeed(rec.speedBps, lang) : '';

                let statusText = strings.download.offlineBadge;
                if (rec.status === 'queued') statusText = strings.download.queued;
                else if (rec.status === 'resolving') statusText = strings.download.resolving;
                else if (rec.status === 'downloading') statusText = `${strings.download.downloading} ${pct}%`;
                else if (rec.status === 'paused') statusText = `${strings.download.paused} · ${pct}%`;
                else if (rec.status === 'error') {
                  statusText =
                    rec.errorMessage === 'QUOTA_EXCEEDED'
                      ? strings.download.quotaError
                      : strings.download.failed;
                }

                return (
                  <article
                    key={rec.id}
                    className="p-3.5 rounded-2xl bg-[#121216] border border-white/[0.08] hover:border-white/[0.15] flex items-center gap-3.5 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => (isCompleted ? onPlayOffline(rec) : onResume(rec.id))}
                      className="relative w-28 sm:w-32 aspect-video rounded-xl overflow-hidden bg-[#1a1a20] shrink-0 cursor-pointer group"
                    >
                      <MediaImage
                        src={rec.posterDataUrl || rec.item.backdrop || rec.item.poster}
                        fallbackSrc={rec.item.poster}
                        alt={rec.episodeTitle || rec.item.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                        <span className="w-8 h-8 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center shadow">
                          <Play className="w-3.5 h-3.5 fill-current mr-[-1px]" />
                        </span>
                      </div>
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p dir="auto" className="text-[14.5px] font-semibold text-[#f5f5f7] truncate">
                          {formatSeasonLabel(rec.season ?? 1, lang)} · {strings.detail.episodeWord}{' '}
                          {rec.episode ?? 1}
                        </p>
                        {isCompleted && (
                          <CheckCircle2 className="w-4 h-4 text-[#30d158] shrink-0 mt-0.5" />
                        )}
                      </div>

                      {rec.episodeTitle && (
                        <p dir="auto" className="text-[12.5px] text-[#a1a1a6] truncate">
                          {rec.episodeTitle}
                        </p>
                      )}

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

                      {!isCompleted && (
                        <div className="mt-2 space-y-1">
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
                          <p
                            className={`text-[11px] tabular-nums ${
                              rec.status === 'error' ? 'text-[#ff6961]' : 'text-[#86868b]'
                            }`}
                          >
                            {statusText}
                          </p>
                        </div>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {isCompleted ? (
                          <button
                            type="button"
                            onClick={() => onPlayOffline(rec)}
                            className="min-h-[38px] px-3.5 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <WifiOff className="w-3.5 h-3.5" />
                            <span>{strings.download.watchOffline}</span>
                          </button>
                        ) : isActive ? (
                          <button
                            type="button"
                            onClick={() => onPause(rec.id)}
                            className="min-h-[38px] px-3 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-[#f5f5f7] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                            className="min-h-[38px] px-3 rounded-xl bg-[#0a84ff] hover:bg-[#1a8cff] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {rec.status === 'error' ? (
                              <RotateCcw className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current" />
                            )}
                            <span>
                              {rec.status === 'error'
                                ? strings.download.retry
                                : strings.download.resume}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onRemove(rec.id)}
                          className="min-h-[38px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#a1a1a6] hover:text-[#f5f5f7] text-[12px] transition-colors cursor-pointer"
                        >
                          {strings.download.remove}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          /* ───────────── Top-Level Poster Grid (Movies & Series Cards) ───────────── */
          <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5">
            {groups.map((group) => {
              const firstRec = group.records[0];
              const pct =
                group.records.length > 0
                  ? Math.round(
                      (group.records.reduce((acc, r) => acc + (r.progress || 0), 0) /
                        group.records.length) *
                        100
                    )
                  : 0;
              const isAllCompleted = group.completedCount === group.records.length;

              return (
                <article
                  key={group.uid}
                  className="group rounded-2xl bg-[#111115] border border-white/[0.08] hover:border-white/[0.18] overflow-hidden flex flex-col transition-all duration-200"
                >
                  {/* Poster Cover */}
                  <button
                    type="button"
                    onClick={() => {
                      if (group.isSingleMovie) {
                        if (isAllCompleted) onPlayOffline(firstRec);
                        else onSelectMedia(group.item);
                      } else {
                        setSelectedUid(group.uid);
                        setActiveSeason('all');
                      }
                    }}
                    className="relative aspect-[2/3] w-full bg-[#1a1a20] overflow-hidden cursor-pointer text-start"
                  >
                    <MediaImage
                      src={group.posterSrc}
                      fallbackSrc={group.item.backdrop}
                      alt={group.item.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

                    {/* Top status indicator */}
                    <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-[11px] font-medium text-[#f5f5f7] inline-flex items-center gap-1 tabular-nums">
                        {group.isSingleMovie ? (
                          <>
                            <Film className="w-3 h-3 text-[#0a84ff]" />
                            <span>{firstRec.quality}</span>
                          </>
                        ) : (
                          <>
                            <Layers className="w-3 h-3 text-[#0a84ff]" />
                            <span>
                              {group.completedCount}/{group.records.length}
                            </span>
                          </>
                        )}
                      </span>

                      {isAllCompleted ? (
                        <span className="w-6 h-6 rounded-full bg-[#30d158]/20 border border-[#30d158]/40 flex items-center justify-center text-[#30d158]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </span>
                      ) : group.activeCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-md bg-[#0a84ff] text-[11px] font-semibold text-white tabular-nums">
                          {pct}%
                        </span>
                      ) : null}
                    </div>

                    {/* Center Play affordance for completed movie or series */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="w-11 h-11 rounded-full bg-[#f5f5f7] text-[#08080a] flex items-center justify-center shadow-xl">
                        <Play className="w-5 h-5 fill-current mr-[-1px]" />
                      </span>
                    </div>

                    {/* Bottom title overlay */}
                    <div className="absolute bottom-2.5 inset-x-3">
                      <h3
                        dir="auto"
                        className="text-[14px] sm:text-[15px] font-semibold text-white line-clamp-2 leading-snug"
                      >
                        {group.item.title}
                      </h3>
                    </div>
                  </button>

                  {/* Card Footer */}
                  <div className="p-3 flex flex-col gap-2 flex-1 justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#86868b] tabular-nums">
                        <span className="truncate">
                          {group.isSingleMovie
                            ? group.item.year || strings.nav.movies
                            : `${group.records.length} ${strings.download.seriesEpisodesCount}`}
                        </span>
                        <span className="shrink-0">
                          {formatBytes(group.totalBytesLoaded, lang)}
                        </span>
                      </div>

                      {!isAllCompleted && (
                        <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              group.hasError
                                ? 'bg-[#ff453a]'
                                : group.activeCount > 0
                                ? 'bg-[#0a84ff]'
                                : 'bg-[#ffd60a]'
                            }`}
                            style={{ width: `${Math.max(6, pct)}%` }}
                          />
                        </div>
                      )}

                      {group.quotaError && (
                        <p className="mt-1.5 text-[11px] text-[#ff6961] line-clamp-2">
                          {strings.download.quotaError}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 pt-1">
                      {group.isSingleMovie ? (
                        <>
                          {isAllCompleted ? (
                            <button
                              type="button"
                              onClick={() => onPlayOffline(firstRec)}
                              className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <WifiOff className="w-3.5 h-3.5" />
                              <span className="truncate">{strings.download.watchOffline}</span>
                            </button>
                          ) : group.activeCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => onPause(firstRec.id)}
                              className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-[#f5f5f7] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Pause className="w-3.5 h-3.5" />
                              <span>{strings.download.pause}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onResume(firstRec.id)}
                              className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-[#0a84ff] hover:bg-[#1a8cff] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>
                                {firstRec.status === 'error'
                                  ? strings.download.retry
                                  : strings.download.resume}
                              </span>
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUid(group.uid);
                            setActiveSeason('all');
                          }}
                          className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] text-[#f5f5f7] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Layers className="w-3.5 h-3.5 text-[#0a84ff]" />
                          <span className="truncate">{strings.detail.episodes}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onRemoveSeriesGroup(group.uid)}
                        aria-label={strings.download.remove}
                        className="w-[38px] h-[38px] rounded-xl bg-white/[0.06] hover:bg-[#ff453a]/20 text-[#a1a1a6] hover:text-[#ff6961] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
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
