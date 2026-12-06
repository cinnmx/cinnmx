import type { ContinueWatchingEntry, DownloadEntry, MediaItem } from '../types/media';

const WATCHLIST_KEY = 'cinema_plus_watchlist_v1';
const CONTINUE_KEY = 'cinema_plus_continue_v1';
const WATCHED_EPS_KEY = 'cinema_plus_watched_eps_v1';
const RECENT_SEARCH_KEY = 'cinema_plus_recent_searches_v1';
const DOWNLOADS_KEY = 'cinema_plus_downloads_v1';

function safeParse<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSave<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function loadWatchlist(): MediaItem[] {
  return safeParse<MediaItem[]>(WATCHLIST_KEY, []);
}

export function saveWatchlist(items: MediaItem[]): void {
  safeSave(WATCHLIST_KEY, items);
}

export function loadContinueWatching(): ContinueWatchingEntry[] {
  return safeParse<ContinueWatchingEntry[]>(CONTINUE_KEY, []).sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
}

export function saveContinueWatching(entries: ContinueWatchingEntry[]): void {
  safeSave(CONTINUE_KEY, entries.slice(0, 20));
}

export function loadWatchedEpisodes(): Record<string, string[]> {
  return safeParse<Record<string, string[]>>(WATCHED_EPS_KEY, {});
}

export function saveWatchedEpisodes(map: Record<string, string[]>): void {
  safeSave(WATCHED_EPS_KEY, map);
}

export function episodeKey(season: number, episode: number): string {
  return `s${season}e${episode}`;
}

export function loadRecentSearches(): string[] {
  return safeParse<string[]>(RECENT_SEARCH_KEY, []);
}

export function saveRecentSearches(queries: string[]): void {
  safeSave(RECENT_SEARCH_KEY, queries.slice(0, 8));
}

export function loadDownloads(): DownloadEntry[] {
  return safeParse<DownloadEntry[]>(DOWNLOADS_KEY, []).sort(
    (a, b) => b.createdAt - a.createdAt
  );
}

export function saveDownloads(entries: DownloadEntry[]): void {
  safeSave(DOWNLOADS_KEY, entries.slice(0, 80));
}
