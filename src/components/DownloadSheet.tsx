import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, Layers, Loader2, X } from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatSeasonLabel } from '../data/localization';
import { fetchMediaDetail, resolvePlayableTarget } from '../services/mediaCatalog';
import type {
  AppLanguage,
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
  onNotify: (message: string) => void;
}

const QUALITY_OPTIONS: Array<{
  id: VideoQuality;
  label: string;
  tag: string;
}> = [
  { id: '2160p', label: '4K', tag: '2160p' },
  { id: '1080p', label: '1080p', tag: 'FHD' },
  { id: '720p', label: '720p', tag: 'HD' },
  { id: '480p', label: '480p', tag: 'SD' },
];

interface PreparedDownloadResponse {
  id: string;
  url: string;
  filename: string;
  format: string;
  estimatedBytes: number;
}

function triggerBrowserFileDownload(url: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
  }, 500);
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
  onNotify,
}) => {
  const strings = getStrings(lang);

  const [quality, setQuality] = useState<VideoQuality>(defaultQuality);
  const [mode, setMode] = useState<'episode' | 'season'>(
    item.isFeatureFilm ? 'episode' : initialMode
  );
  const [seasons, setSeasons] = useState<SeasonGroup[]>(propSeasons);
  const [selectedSeason, setSelectedSeason] = useState<number>(initialSeason);
  const [selectedEpisodeNum, setSelectedEpisodeNum] = useState<number>(initialEpisode);
  const [resolvedTarget, setResolvedTarget] = useState<{
    playId: number;
    isMovie: boolean;
    imdbId?: string;
    arabicUrl?: string;
  } | null>(null);
  const [playable, setPlayable] = useState<boolean>(Boolean(item.playId || item.arabicUrl));
  const [checkingTarget, setCheckingTarget] = useState<boolean>(true);
  const [starting, setStarting] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [triggeredEps, setTriggeredEps] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!open) return;
    setQuality(defaultQuality);
    setMode(item.isFeatureFilm ? 'episode' : initialMode);
    setSelectedSeason(initialSeason);
    setSelectedEpisodeNum(initialEpisode);
    setStarting(false);
    setBatchProgress(null);
    setTriggeredEps(new Set());
  }, [open, item.uid, item.isFeatureFilm, defaultQuality, initialMode, initialSeason, initialEpisode]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setCheckingTarget(true);

    resolvePlayableTarget(item)
      .then((target) => {
        if (!active) return;
        setResolvedTarget(target);
        setPlayable(
          Boolean(
            target ||
              item.arabicUrl ||
              propSeasons.some((s) => s.episodes.some((e) => e.arabicEpisodeUrl))
          )
        );
      })
      .finally(() => {
        if (active) setCheckingTarget(false);
      });

    if (!item.isFeatureFilm && propSeasons.length === 0) {
      fetchMediaDetail(item)
        .then((detail) => {
          if (active && detail.seasons.length > 0) {
            setSeasons(detail.seasons);
          }
        })
        .catch(() => {
          // keep fallback list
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
      if (e.key === 'Escape' && !starting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, starting, onClose]);

  const activeSeasonGroup = useMemo<SeasonGroup>(() => {
    const found = seasons.find((s) => s.season === selectedSeason) ?? seasons[0];
    if (found) return found;
    return {
      season: selectedSeason || 1,
      label: formatSeasonLabel(selectedSeason || 1, lang),
      episodes: Array.from(
        { length: item.episodeCount ? Math.min(item.episodeCount, 24) : 10 },
        (_, idx) => ({
          id: `fallback-s${selectedSeason || 1}e${idx + 1}`,
          season: selectedSeason || 1,
          number: idx + 1,
          title: `${strings.detail.episodeWord} ${idx + 1}`,
          overview: '',
          still: item.backdrop || item.poster,
          runtimeMinutes: item.runtimeMinutes || 45,
        })
      ),
    };
  }, [seasons, selectedSeason, lang, item, strings.detail.episodeWord]);

  useEffect(() => {
    if (!activeSeasonGroup.episodes.some((e) => e.number === selectedEpisodeNum)) {
      setSelectedEpisodeNum(activeSeasonGroup.episodes[0]?.number ?? 1);
    }
  }, [activeSeasonGroup, selectedEpisodeNum]);

  if (!open) return null;

  const prepareSingleFile = async (
    epObj?: EpisodeItem
  ): Promise<PreparedDownloadResponse | null> => {
    const isMovie = item.isFeatureFilm;
    const seasonNum = isMovie ? 1 : activeSeasonGroup.season;
    const episodeNum = isMovie ? 1 : epObj?.number ?? selectedEpisodeNum;
    const arabicUrl = epObj?.arabicEpisodeUrl || resolvedTarget?.arabicUrl || item.arabicUrl;
    const playId = resolvedTarget?.playId ?? item.playId ?? 0;

    const resp = await fetch('/api/media/prepare-download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: item.title,
        playId,
        isMovie,
        season: seasonNum,
        episode: episodeNum,
        quality,
        arabicUrl,
      }),
    });

    if (!resp.ok) return null;
    return (await resp.json()) as PreparedDownloadResponse;
  };

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    try {
      if (item.isFeatureFilm || mode === 'episode') {
        const epObj: EpisodeItem | undefined = activeSeasonGroup.episodes.find(
          (e) => e.number === selectedEpisodeNum
        );
        const prepared = await prepareSingleFile(epObj);
        if (!prepared) {
          onNotify(strings.download.unavailable);
          return;
        }
        triggerBrowserFileDownload(prepared.url, prepared.filename);
        if (!item.isFeatureFilm) {
          setTriggeredEps((prev) => new Set(prev).add(selectedEpisodeNum));
        }
        onNotify(strings.download.startedNotice);
        onClose();
      } else {
        const eps = activeSeasonGroup.episodes;
        let startedCount = 0;
        for (let i = 0; i < eps.length; i++) {
          const ep = eps[i];
          setBatchProgress({ current: i + 1, total: eps.length });
          try {
            const prepared = await prepareSingleFile(ep);
            if (prepared) {
              triggerBrowserFileDownload(prepared.url, prepared.filename);
              startedCount++;
              setTriggeredEps((prev) => new Set(prev).add(ep.number));
            }
          } catch {
            // continue to next episode
          }
          if (i < eps.length - 1) {
            await new Promise((r) => window.setTimeout(r, 1100));
          }
        }
        if (startedCount > 0) {
          onNotify(strings.download.batchStartedNotice);
          onClose();
        } else {
          onNotify(strings.download.unavailable);
        }
      }
    } finally {
      setStarting(false);
      setBatchProgress(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={strings.download.title}
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!starting) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#0d1420] border border-[#bae6fd]/[0.14] flex flex-col overflow-hidden shadow-[0_24px_64px_rgba(2,6,23,0.85)]"
      >
        {/* Drag handle on mobile */}
        <div className="sm:hidden pt-2.5 flex justify-center">
          <span className="w-9 h-1 rounded-full bg-[#bae6fd]/25" />
        </div>

        {/* Compact Header */}
        <div className="px-4 py-3.5 border-b border-[#bae6fd]/[0.09] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold text-[#f0f7ff] truncate">
              {strings.download.title}
            </h2>
            <p dir="auto" className="text-[12px] text-[#8fa8c2] truncate mt-0.5">
              {item.title}
            </p>
          </div>
          <button
            type="button"
            disabled={starting}
            onClick={onClose}
            aria-label={strings.detail.close}
            className="w-8 h-8 rounded-full bg-[#bae6fd]/[0.08] hover:bg-[#bae6fd]/[0.16] disabled:opacity-40 text-[#f0f7ff] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75dvh] overflow-y-auto">
          {checkingTarget ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-[#9fb7cf]">
              <Loader2 className="w-5 h-5 animate-spin text-[#7dd3fc]" />
              <p className="text-[13px]">{strings.player.preparing}</p>
            </div>
          ) : !playable ? (
            <div className="py-8 text-center">
              <p className="text-[14px] text-[#9fb7cf]">{strings.download.unavailable}</p>
            </div>
          ) : (
            <>
              {/* Compact Series Mode Switcher */}
              {!item.isFeatureFilm && (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090f19] border border-[#bae6fd]/[0.08]">
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => setMode('episode')}
                    className={`h-9 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                      mode === 'episode'
                        ? 'bg-[#e0f2fe] text-[#06090f] font-semibold'
                        : 'text-[#9fb7cf] hover:text-[#f0f7ff]'
                    }`}
                  >
                    {strings.download.modeEpisode}
                  </button>
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => setMode('season')}
                    className={`h-9 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      mode === 'season'
                        ? 'bg-[#e0f2fe] text-[#06090f] font-semibold'
                        : 'text-[#9fb7cf] hover:text-[#f0f7ff]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{strings.download.modeSeason}</span>
                  </button>
                </div>
              )}

              {/* Compact 4-column Quality selector */}
              <div>
                <p className="text-[12px] font-medium text-[#8fa8c2] mb-2">
                  {strings.download.chooseQuality}
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {QUALITY_OPTIONS.map((q) => {
                    const active = quality === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        disabled={starting}
                        onClick={() => setQuality(q.id)}
                        className={`py-2.5 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#38bdf8]/20 border-[#38bdf8] text-[#f0f7ff]'
                            : 'bg-[#121c2c] border-[#bae6fd]/[0.08] text-[#9fb7cf] hover:text-[#f0f7ff]'
                        }`}
                      >
                        <span className="block text-[13.5px] font-bold tabular-nums">
                          {q.label}
                        </span>
                        <span className="block text-[10.5px] text-[#7c94ad] mt-0.5">{q.tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Season & Episode compact pickers */}
              {!item.isFeatureFilm && (
                <div className="space-y-3">
                  {seasons.length > 1 && (
                    <div>
                      <p className="text-[12px] font-medium text-[#8fa8c2] mb-1.5">
                        {strings.download.chooseSeason}
                      </p>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {seasons.map((s) => {
                          const active = s.season === activeSeasonGroup.season;
                          return (
                            <button
                              key={s.season}
                              type="button"
                              disabled={starting}
                              onClick={() => setSelectedSeason(s.season)}
                              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                                active
                                  ? 'bg-[#e0f2fe] text-[#06090f]'
                                  : 'bg-[#121c2c] text-[#9fb7cf] hover:text-[#f0f7ff]'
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
                      <p className="text-[12px] font-medium text-[#8fa8c2] mb-1.5">
                        {strings.detail.episodes}
                      </p>
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                        {activeSeasonGroup.episodes.map((ep) => {
                          const active = ep.number === selectedEpisodeNum;
                          const started = triggeredEps.has(ep.number);
                          return (
                            <button
                              key={ep.id}
                              type="button"
                              disabled={starting}
                              onClick={() => setSelectedEpisodeNum(ep.number)}
                              className={`min-w-[44px] h-9 px-2.5 rounded-lg border text-[12.5px] font-semibold tabular-nums inline-flex items-center justify-center gap-1 cursor-pointer ${
                                active
                                  ? 'bg-[#38bdf8]/20 border-[#38bdf8] text-[#f0f7ff]'
                                  : 'bg-[#121c2c] border-[#bae6fd]/[0.08] text-[#cbe1f6] hover:border-[#bae6fd]/[0.24]'
                              }`}
                            >
                              <span>E{ep.number}</span>
                              {started && <Check className="w-3 h-3 text-[#7dd3fc]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#121c2c] border border-[#bae6fd]/[0.08] flex items-center justify-between text-[13px]">
                      <span className="text-[#dcebf9]">
                        {formatSeasonLabel(activeSeasonGroup.season, lang)}
                      </span>
                      <span className="text-[#8fa8c2] tabular-nums">
                        {batchProgress
                          ? `${batchProgress.current} / ${batchProgress.total}`
                          : `${activeSeasonGroup.episodes.length} ${strings.download.selectedCount}`}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <p className="text-[12px] text-[#8fa8c2] leading-relaxed">
                {item.isFeatureFilm ? strings.download.subtitleMovie : strings.download.subtitleSeries}
              </p>
            </>
          )}
        </div>

        {/* Action Button */}
        {!checkingTarget && playable && (
          <div className="p-4 pt-2 border-t border-[#bae6fd]/[0.08] bg-[#0a101a]">
            <button
              type="button"
              disabled={starting}
              onClick={handleStart}
              className="w-full h-11 rounded-xl bg-[#e0f2fe] hover:bg-white disabled:opacity-55 text-[#06090f] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {starting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {batchProgress
                  ? `${strings.download.downloading} (${batchProgress.current}/${batchProgress.total})`
                  : item.isFeatureFilm || mode === 'episode'
                  ? `${strings.download.startDownload} · ${quality}`
                  : `${strings.download.startBatch} (${activeSeasonGroup.episodes.length}) · ${quality}`}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
