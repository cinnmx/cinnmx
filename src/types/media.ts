export type MediaKind = 'series' | 'movie' | 'anime';

export type OriginRegion = 'arabic' | 'asian' | 'turkish' | 'anime' | 'global';

export type NavSection =
  | 'home'
  | 'series'
  | 'movies'
  | 'anime'
  | 'watchlist'
  | 'downloads'
  | 'settings';

export type VideoQuality = '2160p' | '1080p' | '720p' | '480p';

export type AppLanguage = 'ar' | 'en';

export type MobileDockItemId =
  | 'home'
  | 'series'
  | 'movies'
  | 'anime'
  | 'watchlist'
  | 'downloads'
  | 'search'
  | 'settings';

export interface AppSettings {
  language: AppLanguage;
  preferredSourceIndex: number; // -1 = automatic
  preferredQuality: VideoQuality;
  preferredSubtitleLang: 'ar' | 'en' | 'off';
  sourcePriority: 'balanced' | 'arabic' | 'global';
  wifiOnlyDownloads: boolean;
  autoPlayNext: boolean;
  saveProgress: boolean;
  mobileBarEnabled: boolean;
  mobileBarStyle: 'labeled' | 'compact';
  mobileBarItems: MobileDockItemId[];
  cardDensity: 'comfortable' | 'compact';
  showRatings: boolean;
}

export interface MediaItem {
  /** Stable unique identifier used in routing & watchlist */
  uid: string;
  kind: MediaKind;
  /** Distinguishes single-feature anime films from episodic anime series */
  isFeatureFilm: boolean;
  title: string;
  originalTitle?: string;
  arabicHint?: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  logo?: string | null;
  year: string;
  rating: number | null;
  runtimeMinutes: number | null;
  runtimeLabel?: string;
  genres: string[];
  /** Internal catalog IDs used silently for enrichment & playback */
  tvmazeId?: number;
  imdbId?: string;
  anilistId?: number;
  playId?: number;
  elcinemaId?: string;
  arabicUrl?: string;
  regionTag?: OriginRegion;
  trailerKey?: string;
  network?: string;
  status?: string;
  language?: string;
  popularity?: number;
  episodeCount?: number;
  accentTone?: string;
}

export interface ArabicServerLink {
  label: string;
  url: string;
  kind: 'mp4' | 'embed';
}

export interface EpisodeItem {
  id: string;
  season: number;
  number: number;
  title: string;
  overview: string;
  still: string | null;
  runtimeMinutes: number | null;
  airdate?: string;
  rating?: number | null;
  arabicEpisodeUrl?: string;
}

export interface SeasonGroup {
  season: number;
  label: string;
  episodes: EpisodeItem[];
}

export interface CastMember {
  id: string;
  name: string;
  role?: string;
  photo: string | null;
}

export interface MediaDetail extends MediaItem {
  seasons: SeasonGroup[];
  cast: CastMember[];
  directors: string[];
  country?: string;
  premiered?: string;
  ended?: string;
  related: MediaItem[];
  arabicServers?: ArabicServerLink[];
}

export interface ContinueWatchingEntry {
  item: MediaItem;
  season?: number;
  episode?: number;
  episodeTitle?: string;
  episodeStill?: string | null;
  updatedAt: number;
  progress: number;
}

export interface PlaybackState {
  item: MediaItem;
  season: number;
  episode: number;
  episodeTitle?: string;
  seasons?: SeasonGroup[];
  offlineDownloadId?: string;
  arabicEpisodeUrl?: string;
}

export type OfflineDownloadStatus =
  | 'queued'
  | 'resolving'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'error';

export interface OfflineSubtitleTrack {
  lang: string;
  label: string;
  vtt: string;
}

export interface OfflineDownloadRecord {
  id: string;
  uid: string;
  item: MediaItem;
  season?: number;
  episode?: number;
  episodeTitle?: string;
  arabicEpisodeUrl?: string;
  quality: VideoQuality;
  resolution?: string;
  status: OfflineDownloadStatus;
  progress: number;
  bytesLoaded: number;
  bytesTotal: number;
  speedBps: number;
  completedSegments: number;
  totalSegments: number;
  durationSec: number;
  packageType?: 'hls' | 'mp4';
  mp4ChunkKeys?: string[];
  posterDataUrl?: string;
  masterM3u8?: string;
  videoM3u8?: string;
  audioM3u8?: string | null;
  subtitles?: OfflineSubtitleTrack[];
  savedPositionSec?: number;
  createdAt: number;
  errorMessage?: string;
}
