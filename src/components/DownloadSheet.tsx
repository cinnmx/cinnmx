import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download, Layers, Loader2, X } from 'lucide-react';
import { getStrings } from '../data/i18n';
import { formatSeasonLabel } from '../data/localization';
import { fetchMediaDetail, resolvePlayableTarget } from '../services/mediaCatalog';
import { makeOfflineId, offlineLibrary, useOfflineLibrary } from '../services/offlineLibrary';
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
  const { records } = useOfflineLibrary();

  const [quality, setQuality] = useState<VideoQuality>(defaultQuality);
  const [mode, setMode] = useState<'episode' | 'season'>(
    item.isFeatureFilm ? 'episode' : initialMode
  );
  const [seasons, setSeasons] = useState<SeasonGroup[]>(propSeasons);
  const [selectedSeason, setSelectedSeason] = useState<number>(initialSeason);
  const [selectedEpisodeNum, setSelectedEpisodeNum] = useState<number>(initialEpisode);
  const [playable, setPlayable] = useState<boolean>(Boolean(item.playId || item.arabicUrl));
  const [checkingTarget, setCheckingTarget] = useState<boolean>(true);
  const [starting, setStarting] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    setQuality(defaultQuality);
    setMode(item.isFeatureFilm ? 'episode' : initialMode);
    setSelectedSeason(initialSeason);
    setSelectedEpisodeNum(initialEpisode);
    setStarting(false);
  }, [open, item.uid, item.isFeatureFilm, defaultQuality, initialMode, initialSeason, initialEpisode]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setCheckingTarget(true);

    resolvePlayableTarget(item)
      .then((target) => {
        if (active) setPlayable(Boolean(target || item.arabicUrl || propSeasons.some((s) => s.episodes.some((e) => e.arabicEpisodeUrl))));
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

  const singleTargetId = makeOfflineId(
    item.uid,
    item.isFeatureFilm,
    activeSeasonGroup.season,
    selectedEpisodeNum
  );
  const existingSingle = records.find((r) => r.id === singleTargetId);
  const alreadySavedSingle = existingSingle?.status === 'completed';

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    try {
      if (item.isFeatureFilm || mode === 'episode') {
        const epObj: EpisodeItem | undefined = activeSeasonGroup.episodes.find(
          (e) => e.number === selectedEpisodeNum
        );
        await offlineLibrary.enqueueItem({
          item,
          quality,
          season: item.isFeatureFilm ? undefined : activeSeasonGroup.season,
          episode: item.isFeatureFilm ? undefined : selectedEpisodeNum,
          episodeTitle: item.isFeatureFilm ? undefined : epObj?.title,
          arabicEpisodeUrl: epObj?.arabicEpisodeUrl || item.arabicUrl,
        });
        onNotify(strings.download.startedNotice);
      } else {
        await offlineLibrary.enqueueSeasonBatch({
          item,
          quality,
          episodes: activeSeasonGroup.episodes,
        });
        onNotify(strings.download.batchStartedNotice);
      }
      onClose();
    } finally {
      setStarting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={strings.download.title}
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#131317] border border-white/[0.12] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Drag handle on mobile */}
        <div className="sm:hidden pt-2.5 flex justify-center">
          <span className="w-9 h-1 rounded-full bg-white/20" />
        </div>

        {/* Compact Header */}
        <div className="px-4 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold text-[#f5f5f7] truncate">
              {strings.download.title}
            </h2>
            <p dir="auto" className="text-[12px] text-[#86868b] truncate mt-0.5">
              {item.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.detail.close}
            className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-[#f5f5f7] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75dvh] overflow-y-auto">
          {checkingTarget ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-[#a1a1a6]">
              <Loader2 className="w-5 h-5 animate-spin text-[#f5f5f7]" />
              <p className="text-[13px]">{strings.player.preparing}</p>
            </div>
          ) : !playable ? (
            <div className="py-8 text-center">
              <p className="text-[14px] text-[#a1a1a6]">{strings.download.unavailable}</p>
            </div>
          ) : (
            <>
              {/* Compact Series Mode Switcher */}
              {!item.isFeatureFilm && (
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#1b1b21] border border-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setMode('episode')}
                    className={`h-9 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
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
                    className={`h-9 rounded-lg text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      mode === 'season'
                        ? 'bg-[#f5f5f7] text-[#08080a] font-semibold'
                        : 'text-[#a1a1a6] hover:text-[#f5f5f7]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>{strings.download.modeSeason}</span>
                  </button>
                </div>
              )}

              {/* Compact 4-column Quality selector */}
              <div>
                <p className="text-[12px] font-medium text-[#86868b] mb-2">
                  {strings.download.chooseQuality}
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {QUALITY_OPTIONS.map((q) => {
                    const active = quality === q.id;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setQuality(q.id)}
                        className={`py-2.5 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0a84ff]/20 border-[#0a84ff] text-[#f5f5f7]'
                            : 'bg-[#1a1a20] border-white/[0.07] text-[#a1a1a6] hover:text-[#f5f5f7]'
                        }`}
                      >
                        <span className="block text-[13.5px] font-bold tabular-nums">
                          {q.label}
                        </span>
                        <span className="block text-[10.5px] text-[#86868b] mt-0.5">{q.tag}</span>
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
                      <p className="text-[12px] font-medium text-[#86868b] mb-1.5">
                        {strings.download.chooseSeason}
                      </p>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {seasons.map((s) => {
                          const active = s.season === activeSeasonGroup.season;
                          return (
                            <button
                              key={s.season}
                              type="button"
                              onClick={() => setSelectedSeason(s.season)}
                              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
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
                      <p className="text-[12px] font-medium text-[#86868b] mb-1.5">
                        {strings.detail.episodes}
                      </p>
                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                        {activeSeasonGroup.episodes.map((ep) => {
                          const active = ep.number === selectedEpisodeNum;
                          const epId = makeOfflineId(item.uid, false, ep.season, ep.number);
                          const isSaved = records.some(
                            (r) => r.id === epId && r.status === 'completed'
                          );
                          return (
                            <button
                              key={ep.id}
                              type="button"
                              onClick={() => setSelectedEpisodeNum(ep.number)}
                              className={`min-w-[44px] h-9 px-2.5 rounded-lg border text-[12.5px] font-semibold tabular-nums inline-flex items-center justify-center gap-1 cursor-pointer ${
                                active
                                  ? 'bg-[#0a84ff]/20 border-[#0a84ff] text-[#f5f5f7]'
                                  : 'bg-[#1a1a20] border-white/[0.07] text-[#c7c7cc] hover:border-white/[0.2]'
                              }`}
                            >
                              <span>E{ep.number}</span>
                              {isSaved && <Check className="w-3 h-3 text-[#30d158]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#1a1a20] border border-white/[0.07] flex items-center justify-between text-[13px]">
                      <span className="text-[#d1d1d6]">
                        {formatSeasonLabel(activeSeasonGroup.season, lang)}
                      </span>
                      <span className="text-[#86868b] tabular-nums">
                        {activeSeasonGroup.episodes.length} {strings.download.selectedCount}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {alreadySavedSingle && (item.isFeatureFilm || mode === 'episode') && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#30d158]/10 border border-[#30d158]/30 text-[12.5px] text-[#30d158] flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{strings.download.alreadySaved}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Action Button */}
        {!checkingTarget && playable && (
          <div className="p-4 pt-2 border-t border-white/[0.06] bg-[#111115]">
            <button
              type="button"
              disabled={starting || (alreadySavedSingle && (item.isFeatureFilm || mode === 'episode'))}
              onClick={handleStart}
              className="w-full h-11 rounded-xl bg-[#f5f5f7] hover:bg-white disabled:opacity-45 text-[#08080a] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {starting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {item.isFeatureFilm || mode === 'episode'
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
