import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Download,
  ExternalLink,
  FileDown,
  Layers,
  Loader2,
  Square,
  X,
} from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatSeasonLabel } from '../data/localization';
import { fetchMediaDetail, resolvePlayableTarget } from '../services/mediaCatalog';
import { buildDownloadUrl, getAnonymizedDownloadServers } from '../services/playbackEngine';
import type {
  AppLanguage,
  DownloadEntry,
  EpisodeItem,
  MediaItem,
  SeasonGroup,
  VideoQuality,
} from '../types/media';

interface DownloadSheetProps {
  open: boolean;
  item: MediaItem;
  seasons?: SeasonGroup[];
  initialMode?: 'episode' | 'season';
  initialSeason?: number;
  initialEpisode?: number;
  defaultQuality: VideoQuality;
  lang: AppLanguage;
  onClose: () => void;
  onRecordDownloads: (entries: DownloadEntry[]) => void;
  onNotify: (message: string) => void;
}

const QUALITY_OPTIONS: Array<{
  id: VideoQuality;
  label: string;
  tag: string;
  movieMb: number;
  epMb: number;
}> = [
  { id: '2160p', label: '2160p', tag: '4K UHD', movieMb: 3800, epMb: 1350 },
  { id: '1080p', label: '1080p', tag: 'Full HD', movieMb: 1600, epMb: 580 },
  { id: '720p', label: '720p', tag: 'HD', movieMb: 850, epMb: 310 },
  { id: '480p', label: '480p', tag: 'SD', movieMb: 420, epMb: 150 },
];

function formatSizeMb(totalMb: number, lang: AppLanguage): string {
  if (totalMb >= 1024) {
    const gb = (totalMb / 1024).toFixed(1);
    return lang === 'en' ? `${gb} GB` : `${gb} جيجابايت`;
  }
  return lang === 'en' ? `${Math.round(totalMb)} MB` : `${Math.round(totalMb)} ميجابايت`;
}

export const DownloadSheet: React.FC<DownloadSheetProps> = ({
  open,
  item,
  seasons: propSeasons = [],
  initialMode = 'episode',
  initialSeason = 1,
  initialEpisode = 1,
  defaultQuality,
  lang,
  onClose,
  onRecordDownloads,
  onNotify,
}) => {
  const strings = getStrings(lang);
  const downloadServers = useMemo(() => getAnonymizedDownloadServers(lang), [lang]);

  const [quality, setQuality] = useState<VideoQuality>(defaultQuality);
  const [serverIndex, setServerIndex] = useState<number>(0);
  const [mode, setMode] = useState<'episode' | 'season'>(
    item.isFeatureFilm ? 'episode' : initialMode
  );

  const [seasons, setSeasons] = useState<SeasonGroup[]>(propSeasons);
  const [selectedSeason, setSelectedSeason] = useState<number>(initialSeason);
  const [selectedEpisodeNum, setSelectedEpisodeNum] = useState<number>(initialEpisode);
  const [checkedEpisodes, setCheckedEpisodes] = useState<Set<number>>(new Set());

  const [playId, setPlayId] = useState<number | null>(item.playId ?? null);
  const [isMovieTarget, setIsMovieTarget] = useState<boolean>(item.isFeatureFilm);
  const [resolving, setResolving] = useState<boolean>(true);
  const [preparedQueue, setPreparedQueue] = useState<
    Array<{ episode: EpisodeItem; url: string }>
  >([]);

  useEffect(() => {
    if (!open) return;
    setQuality(defaultQuality);
    setMode(item.isFeatureFilm ? 'episode' : initialMode);
    setSelectedSeason(initialSeason);
    setSelectedEpisodeNum(initialEpisode);
    setPreparedQueue([]);
  }, [open, item.uid, item.isFeatureFilm, defaultQuality, initialMode, initialSeason, initialEpisode]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setResolving(true);

    resolvePlayableTarget(item)
      .then((target) => {
        if (!active) return;
        if (target) {
          setPlayId(target.playId);
          setIsMovieTarget(target.isMovie);
        } else {
          setPlayId(null);
        }
      })
      .finally(() => {
        if (active) setResolving(false);
      });

    if (!item.isFeatureFilm && propSeasons.length === 0) {
      fetchMediaDetail(item)
        .then((detail) => {
          if (!active) return;
          if (detail.seasons.length > 0) {
            setSeasons(detail.seasons);
          }
        })
        .catch(() => {
          // keep fallback episode list
        });
    } else {
      setSeasons(propSeasons);
    }

    return () => {
      active = false;
    };
  }, [open, item, propSeasons]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeSeasonGroup = useMemo<SeasonGroup>(() => {
    const found = seasons.find((s) => s.season === selectedSeason) ?? seasons[0];
    if (found) return found;
    return {
      season: selectedSeason || 1,
      label: formatSeasonLabel(selectedSeason || 1, lang),
      episodes: Array.from({ length: item.episodeCount ? Math.min(item.episodeCount, 24) : 10 }, (_, idx) => ({
        id: `fallback-s${selectedSeason || 1}e${idx + 1}`,
        season: selectedSeason || 1,
        number: idx + 1,
        title: `${strings.detail.episodeWord} ${idx + 1}`,
        overview: '',
        still: item.backdrop || item.poster,
        runtimeMinutes: item.runtimeMinutes || 45,
      })),
    };
  }, [seasons, selectedSeason, lang, item, strings.detail.episodeWord]);

  // Select all episodes in active season when switching to season mode or season changes
  useEffect(() => {
    setCheckedEpisodes(new Set(activeSeasonGroup.episodes.map((e) => e.number)));
    if (!activeSeasonGroup.episodes.some((e) => e.number === selectedEpisodeNum)) {
      setSelectedEpisodeNum(activeSeasonGroup.episodes[0]?.number ?? 1);
    }
    setPreparedQueue([]);
  }, [activeSeasonGroup]);

  if (!open) return null;

  const qualitySpec = QUALITY_OPTIONS.find((q) => q.id === quality) ?? QUALITY_OPTIONS[1];
  const selectedEpCount =
    item.isFeatureFilm || mode === 'episode' ? 1 : checkedEpisodes.size;
  const estimatedSize = item.isFeatureFilm
    ? formatSizeMb(qualitySpec.movieMb, lang)
    : formatSizeMb(qualitySpec.epMb * Math.max(1, selectedEpCount), lang);

  const singleUrl =
    playId !== null
      ? buildDownloadUrl({
          playId,
          isMovie: isMovieTarget,
          season: activeSeasonGroup.season,
          episode: selectedEpisodeNum,
          quality,
          serverIndex,
        })
      : '';

  const toggleEpisodeCheck = (epNum: number) => {
    setCheckedEpisodes((prev) => {
      const next = new Set(prev);
      if (next.has(epNum)) next.delete(epNum);
      else next.add(epNum);
      return next;
    });
  };

  const handleRecordSingle = () => {
    if (!singleUrl) return;
    const epObj = activeSeasonGroup.episodes.find((e) => e.number === selectedEpisodeNum);
    const entry: DownloadEntry = {
      id: `dl-${item.uid}-${Date.now()}`,
      item,
      season: item.isFeatureFilm ? undefined : activeSeasonGroup.season,
      episode: item.isFeatureFilm ? undefined : selectedEpisodeNum,
      episodeTitle: item.isFeatureFilm ? undefined : epObj?.title,
      quality,
      serverIndex,
      url: singleUrl,
      createdAt: Date.now(),
      kind: 'single',
    };
    onRecordDownloads([entry]);
    onNotify(strings.download.savedNotice);
  };

  const handlePrepareSeasonBatch = () => {
    if (playId === null) return;
    const chosen = activeSeasonGroup.episodes.filter((ep) => checkedEpisodes.has(ep.number));
    if (chosen.length === 0) return;

    const queue = chosen.map((ep) => ({
      episode: ep,
      url: buildDownloadUrl({
        playId,
        isMovie: false,
        season: ep.season,
        episode: ep.number,
        quality,
        serverIndex,
      }),
    }));
    setPreparedQueue(queue);

    const packEntry: DownloadEntry = {
      id: `dl-pack-${item.uid}-s${activeSeasonGroup.season}-${Date.now()}`,
      item,
      season: activeSeasonGroup.season,
      quality,
      serverIndex,
      url: queue[0].url,
      createdAt: Date.now(),
      kind: 'season-pack',
      episodeCount: queue.length,
    };
    onRecordDownloads([packEntry]);
    onNotify(strings.download.batchNotice);
  };

  const handleExportM3U = () => {
    if (playId === null) return;
    const chosen = activeSeasonGroup.episodes.filter((ep) => checkedEpisodes.has(ep.number));
    if (chosen.length === 0) return;

    const lines = ['#EXTM3U'];
    for (const ep of chosen) {
      const url = buildDownloadUrl({
        playId,
        isMovie: false,
        season: ep.season,
        episode: ep.number,
        quality,
        serverIndex,
      });
      lines.push(
        `#EXTINF:-1,${item.title} - S${String(ep.season).padStart(2, '0')}E${String(ep.number).padStart(2, '0')} (${quality}) - ${ep.title}`
      );
      lines.push(url);
    }

    const blob = new Blob([lines.join('\n')], { type: 'audio/x-mpegurl;charset=utf-8' });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    const safeName = item.title.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_');
    a.download = `${safeName}_S${activeSeasonGroup.season}_${quality}.m3u`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 1500);
    onNotify(strings.download.playlistNotice);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={strings.download.title}
      className="fixed inset-0 z-[85] bg-black/82 backdrop-blur-xl flex items-end sm:items-center justify-center p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[90dvh] rounded-t-3xl sm:rounded-3xl bg-[#121216] border border-white/[0.12] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-[#0a84ff] shrink-0" />
              <h2 className="text-[16.5px] font-semibold text-[#f5f5f7] truncate">
                {strings.download.title}
              </h2>
            </div>
            <p dir="auto" className="mt-0.5 text-[12.5px] text-[#86868b] truncate">
              {item.title} · {item.isFeatureFilm ? strings.download.subtitleMovie : strings.download.subtitleSeries}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.detail.close}
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#f5f5f7] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {resolving ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#a1a1a6]">
              <Loader2 className="w-6 h-6 animate-spin text-[#f5f5f7]" />
              <p className="text-[13.5px]">{strings.player.preparing}</p>
            </div>
          ) : playId === null ? (
            <div className="py-12 text-center">
              <p className="text-[15px] text-[#a1a1a6]">{strings.download.unavailable}</p>
            </div>
          ) : (
            <>
              {/* Mode switcher for Series / Episodic Anime */}
              {!item.isFeatureFilm && (
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#1a1a20] border border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('episode');
                      setPreparedQueue([]);
                    }}
                    className={`h-10 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer ${
                      mode === 'episode'
                        ? 'bg-[#f5f5f7] text-[#08080a] font-semibold'
                        : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
                    }`}
                  >
                    {strings.download.modeEpisode}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('season')}
                    className={`h-10 rounded-lg text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      mode === 'season'
                        ? 'bg-[#f5f5f7] text-[#08080a] font-semibold'
                        : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    <span>{strings.download.modeSeason}</span>
                  </button>
                </div>
              )}

              {/* Quality selector */}
              <div>
                <h3 className="text-[13px] font-medium text-[#a1a1a6] mb-2.5">
                  {strings.download.chooseQuality}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {QUALITY_OPTIONS.map((q) => {
                    const active = quality === q.id;
                    const unitSize = formatSizeMb(
                      item.isFeatureFilm ? q.movieMb : q.epMb,
                      lang
                    );
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setQuality(q.id)}
                        className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                          active
                            ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                            : 'bg-[#18181e] border-white/[0.08] text-[#c7c7cc] hover:border-white/[0.18]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[14.5px] font-bold tabular-nums">{q.label}</span>
                          <span className="text-[11px] font-medium text-[#86868b]">{q.tag}</span>
                        </div>
                        <p className="mt-1 text-[11.5px] text-[#86868b] tabular-nums">
                          ~{unitSize}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Anonymized Download Server selector */}
              <div>
                <h3 className="text-[13px] font-medium text-[#a1a1a6] mb-2.5">
                  {strings.download.chooseServer}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {downloadServers.map((srv) => {
                    const active = serverIndex === srv.index;
                    return (
                      <button
                        key={srv.index}
                        type="button"
                        onClick={() => setServerIndex(srv.index)}
                        className={`px-3.5 py-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                          active
                            ? 'bg-white/[0.12] border-white/[0.28] text-[#f5f5f7]'
                            : 'bg-[#18181e] border-white/[0.07] text-[#a1a1a6] hover:text-[#f5f5f7]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-medium">{srv.label}</span>
                          {active && <Check className="w-3.5 h-3.5 text-[#0a84ff]" />}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#86868b]">{srv.note}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Season & Episode picker for series */}
              {!item.isFeatureFilm && (
                <div className="space-y-4">
                  {seasons.length > 1 && (
                    <div>
                      <h3 className="text-[13px] font-medium text-[#a1a1a6] mb-2">
                        {strings.download.chooseSeason}
                      </h3>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                        {seasons.map((s) => {
                          const active = s.season === activeSeasonGroup.season;
                          return (
                            <button
                              key={s.season}
                              type="button"
                              onClick={() => setSelectedSeason(s.season)}
                              className={`px-3.5 py-2 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#f5f5f7] text-[#08080a]'
                                  : 'bg-[#1a1a20] text-[#a1a1a6] hover:text-[#f5f5f7]'
                              }`}
                            >
                              {formatSeasonLabel(s.season, lang)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {mode === 'episode' ? (
                    <div>
                      <h3 className="text-[13px] font-medium text-[#a1a1a6] mb-2">
                        {strings.detail.episodes}
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-0.5">
                        {activeSeasonGroup.episodes.map((ep) => {
                          const active = ep.number === selectedEpisodeNum;
                          return (
                            <button
                              key={ep.id}
                              type="button"
                              onClick={() => setSelectedEpisodeNum(ep.number)}
                              className={`px-3 py-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#0a84ff]/15 border-[#0a84ff] text-[#f5f5f7]'
                                  : 'bg-[#18181e] border-white/[0.07] text-[#c7c7cc] hover:border-white/[0.18]'
                              }`}
                            >
                              <p className="text-[12px] font-semibold tabular-nums">
                                {strings.detail.episodeWord} {ep.number}
                              </p>
                              <p dir="auto" className="text-[11.5px] text-[#86868b] truncate mt-0.5">
                                {ep.title}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-2.5">
                        <span className="text-[13px] font-medium text-[#a1a1a6] tabular-nums">
                          {checkedEpisodes.size} / {activeSeasonGroup.episodes.length}{' '}
                          {strings.download.selectedCount}
                        </span>
                        <div className="flex items-center gap-3 text-[12.5px]">
                          <button
                            type="button"
                            onClick={() =>
                              setCheckedEpisodes(
                                new Set(activeSeasonGroup.episodes.map((e) => e.number))
                              )
                            }
                            className="text-[#0a84ff] hover:underline cursor-pointer"
                          >
                            {strings.download.selectAll}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCheckedEpisodes(new Set())}
                            className="text-[#86868b] hover:text-[#f5f5f7] cursor-pointer"
                          >
                            {strings.download.deselectAll}
                          </button>
                        </div>
                      </div>

                      <div className="max-h-52 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#16161b] divide-y divide-white/[0.05]">
                        {activeSeasonGroup.episodes.map((ep) => {
                          const checked = checkedEpisodes.has(ep.number);
                          return (
                            <button
                              key={ep.id}
                              type="button"
                              onClick={() => toggleEpisodeCheck(ep.number)}
                              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-right hover:bg-white/[0.04] transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {checked ? (
                                  <CheckSquare className="w-4 h-4 text-[#0a84ff] shrink-0" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#6e6e73] shrink-0" />
                                )}
                                <span className="text-[12.5px] font-semibold text-[#d1d1d6] shrink-0 tabular-nums">
                                  E{String(ep.number).padStart(2, '0')}
                                </span>
                                <span dir="auto" className="text-[13px] text-[#f5f5f7] truncate">
                                  {ep.title}
                                </span>
                              </div>
                              <span className="text-[11.5px] text-[#86868b] shrink-0 tabular-nums">
                                {quality}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Prepared batch episode links after clicking "Download Selected Episodes" */}
                      {preparedQueue.length > 0 && (
                        <div className="mt-4 p-3.5 rounded-2xl bg-[#0a84ff]/10 border border-[#0a84ff]/30 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[13px] font-semibold text-[#f5f5f7]">
                              {formatSeasonLabel(activeSeasonGroup.season, lang)} · {preparedQueue.length}{' '}
                              {strings.download.selectedCount}
                            </p>
                            <button
                              type="button"
                              onClick={handleExportM3U}
                              className="text-[12px] font-medium text-[#0a84ff] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              <span>{strings.download.exportPlaylist}</span>
                            </button>
                          </div>
                          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-0.5">
                            {preparedQueue.map(({ episode, url }) => (
                              <a
                                key={episode.id}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#121216] hover:bg-[#1b1b22] text-[12.5px] text-[#f5f5f7] transition-colors"
                              >
                                <span className="truncate">
                                  {strings.detail.episodeWord} {episode.number} — {episode.title}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[#0a84ff] shrink-0 font-medium">
                                  <Download className="w-3.5 h-3.5" />
                                  <span>{quality}</span>
                                </span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        {!resolving && playId !== null && (
          <div className="px-5 py-4 border-t border-white/[0.08] bg-[#101014] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            <div className="text-[12.5px] text-[#a1a1a6] tabular-nums">
              <span>{strings.download.estimatedTotal}: </span>
              <strong className="text-[#f5f5f7] font-semibold">{estimatedSize}</strong>
            </div>

            {item.isFeatureFilm || mode === 'episode' ? (
              <a
                href={singleUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleRecordSingle}
                className="h-11 px-6 rounded-xl bg-[#f5f5f7] hover:bg-white text-[#08080a] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>
                  {strings.download.startDownload} ({quality})
                </span>
                <ExternalLink className="w-3.5 h-3.5 opacity-60" />
              </a>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportM3U}
                  disabled={checkedEpisodes.size === 0}
                  className="h-11 px-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-40 text-[#f5f5f7] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>{strings.download.exportPlaylist}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrepareSeasonBatch}
                  disabled={checkedEpisodes.size === 0}
                  className="h-11 px-5 rounded-xl bg-[#f5f5f7] hover:bg-white disabled:opacity-40 text-[#08080a] text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  <span>{strings.download.startBatch}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
