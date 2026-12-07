import { useEffect, useState } from 'react';
import { resolvePlayableTarget } from './mediaCatalog';
import type {
  EpisodeItem,
  MediaItem,
  OfflineDownloadRecord,
  OfflineSubtitleTrack,
  VideoQuality,
} from '../types/media';

const DB_NAME = 'cinema_plus_offline_v1';
const DB_VERSION = 1;
const STORE_PACKAGES = 'packages';
const STORE_FILES = 'files';

interface StoredFileEntry {
  id: string; // `${downloadId}::${fileKey}`
  downloadId: string;
  data: ArrayBuffer;
}

interface ResolveApiResponse {
  packageType?: 'hls' | 'mp4';
  availableQualities: Array<{
    quality: VideoQuality;
    width: number;
    height: number;
    estimatedBytes: number;
  }>;
  resolvedQuality: VideoQuality;
  resolution: string;
  durationSec: number;
  estimatedBytes: number;
  masterM3u8: string;
  videoM3u8: string;
  audioM3u8: string | null;
  files: Array<{ key: string; url: string }>;
  subtitles: OfflineSubtitleTrack[];
}

export function makeOfflineId(uid: string, isMovie: boolean, season = 1, episode = 1): string {
  return isMovie ? `mv::${uid}` : `ep::${uid}::s${season}e${episode}`;
}

function isMobileClient(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 768 ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  );
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PACKAGES)) {
        db.createObjectStore(STORE_PACKAGES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        const filesStore = db.createObjectStore(STORE_FILES, { keyPath: 'id' });
        filesStore.createIndex('byDownloadId', 'downloadId', { unique: false });
      }
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    req.onsuccess = () => resolve(req.result);
  });
  return dbPromise;
}

async function ensurePersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

export async function getDeviceStorageInfo(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  persisted: boolean;
}> {
  try {
    const est = await navigator.storage?.estimate?.();
    const persisted = (await navigator.storage?.persisted?.()) ?? false;
    return {
      usageBytes: est?.usage ?? 0,
      quotaBytes: est?.quota ?? 0,
      persisted,
    };
  } catch {
    return { usageBytes: 0, quotaBytes: 0, persisted: false };
  }
}

async function cachePosterDataUrl(url?: string | null): Promise<string | undefined> {
  if (!url) return undefined;
  if (url.startsWith('data:')) return url;
  try {
    const fetchUrl = url.startsWith('/') ? url : `/api/img?u=${encodeURIComponent(url)}`;
    const res = await fetch(fetchUrl, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return undefined;
    const blob = await res.blob();
    if (blob.size > 450_000) return undefined; // skip huge files
    return await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  }
}

async function idbGetAllPackages(): Promise<OfflineDownloadRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PACKAGES, 'readonly');
      const store = tx.objectStore(STORE_PACKAGES);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as OfflineDownloadRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getOfflinePackage(id: string): Promise<OfflineDownloadRecord | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PACKAGES, 'readonly');
      const req = tx.objectStore(STORE_PACKAGES).get(id);
      req.onsuccess = () => resolve((req.result as OfflineDownloadRecord) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getOfflineFileData(
  downloadId: string,
  fileKey: string
): Promise<ArrayBuffer | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readonly');
      const req = tx.objectStore(STORE_FILES).get(`${downloadId}::${fileKey}`);
      req.onsuccess = () => {
        const res = req.result as StoredFileEntry | undefined;
        resolve(res?.data ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function assembleOfflineMp4Blob(pkg: OfflineDownloadRecord): Promise<Blob | null> {
  const keys = pkg.mp4ChunkKeys;
  if (!keys || keys.length === 0) return null;
  const parts: ArrayBuffer[] = [];
  for (const key of keys) {
    const buf = await getOfflineFileData(pkg.id, key);
    if (!buf) return null;
    parts.push(buf);
  }
  return new Blob(parts, { type: 'video/mp4' });
}

async function idbPutPackage(pkg: OfflineDownloadRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PACKAGES, 'readwrite');
    tx.objectStore(STORE_PACKAGES).put(pkg);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Batched IDB write: puts multiple segment files inside a SINGLE transaction
 * to avoid iOS/Android IDB lock contention and speed up mobile writes 6x.
 */
async function idbPutFilesBatch(
  downloadId: string,
  entries: Array<{ key: string; data: ArrayBuffer }>
): Promise<void> {
  if (entries.length === 0) return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readwrite');
    const store = tx.objectStore(STORE_FILES);
    for (const item of entries) {
      const entry: StoredFileEntry = {
        id: `${downloadId}::${item.key}`,
        downloadId,
        data: item.data,
      };
      store.put(entry);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('QUOTA_EXCEEDED'));
  });
}

async function idbGetExistingFileKeys(downloadId: string): Promise<Set<string>> {
  const db = await openDb();
  return await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FILES, 'readonly');
    const index = tx.objectStore(STORE_FILES).index('byDownloadId');
    const req = index.getAllKeys(IDBKeyRange.only(downloadId));
    req.onsuccess = () => {
      const keys = (req.result as string[]) || [];
      const prefix = `${downloadId}::`;
      resolve(new Set(keys.map((k) => (k.startsWith(prefix) ? k.slice(prefix.length) : k))));
    };
    req.onerror = () => reject(req.error);
  });
}

async function idbDeleteDownload(downloadId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PACKAGES, STORE_FILES], 'readwrite');
    tx.objectStore(STORE_PACKAGES).delete(downloadId);
    const index = tx.objectStore(STORE_FILES).index('byDownloadId');
    const req = index.getAllKeys(IDBKeyRange.only(downloadId));
    req.onsuccess = () => {
      const fileKeys = (req.result as IDBValidKey[]) || [];
      const fileStore = tx.objectStore(STORE_FILES);
      for (const k of fileKeys) {
        fileStore.delete(k);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbClearAll(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PACKAGES, STORE_FILES], 'readwrite');
    tx.objectStore(STORE_PACKAGES).clear();
    tx.objectStore(STORE_FILES).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

class OfflineDownloadManager {
  private records: OfflineDownloadRecord[] = [];
  private listeners = new Set<() => void>();
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private activeId: string | null = null;
  private activeAbort: AbortController | null = null;
  private pendingFileMap = new Map<string, Array<{ key: string; url: string }>>();
  private lastNotifyAt = 0;
  private notifyTimer: number | null = null;

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      const saved = await idbGetAllPackages();
      const normalized = saved.map((rec) =>
        rec.status === 'downloading' || rec.status === 'resolving' || rec.status === 'queued'
          ? { ...rec, status: 'paused' as const, speedBps: 0 }
          : rec
      );
      this.records = normalized.sort((a, b) => b.createdAt - a.createdAt);
      this.initialized = true;
      this.emitImmediate();
    })();
    return this.initPromise;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (!this.initialized) {
      void this.init();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  getRecords(): OfflineDownloadRecord[] {
    return this.records;
  }

  private emitImmediate(): void {
    if (this.notifyTimer) {
      window.clearTimeout(this.notifyTimer);
      this.notifyTimer = null;
    }
    this.lastNotifyAt = Date.now();
    this.records = [...this.records].sort((a, b) => b.createdAt - a.createdAt);
    for (const cb of this.listeners) cb();
  }

  private emitThrottled(): void {
    const now = Date.now();
    if (now - this.lastNotifyAt >= 180) {
      this.emitImmediate();
      return;
    }
    if (!this.notifyTimer) {
      this.notifyTimer = window.setTimeout(() => {
        this.emitImmediate();
      }, 180);
    }
  }

  private upsertRecord(next: OfflineDownloadRecord, immediate = false): void {
    const idx = this.records.findIndex((r) => r.id === next.id);
    if (idx >= 0) {
      this.records[idx] = next;
    } else {
      this.records.unshift(next);
    }
    if (immediate) this.emitImmediate();
    else this.emitThrottled();
  }

  async enqueueItem(params: {
    item: MediaItem;
    quality: VideoQuality;
    season?: number;
    episode?: number;
    episodeTitle?: string;
    arabicEpisodeUrl?: string;
  }): Promise<string> {
    await this.init();
    void ensurePersistentStorage();

    const isMovie = params.item.isFeatureFilm;
    const season = isMovie ? undefined : params.season ?? 1;
    const episode = isMovie ? undefined : params.episode ?? 1;
    const id = makeOfflineId(params.item.uid, isMovie, season ?? 1, episode ?? 1);

    const existing = this.records.find((r) => r.id === id);
    if (existing && existing.status === 'completed') {
      return id;
    }

    const posterDataUrl =
      existing?.posterDataUrl || (await cachePosterDataUrl(params.item.poster || params.item.backdrop));

    const record: OfflineDownloadRecord = {
      id,
      uid: params.item.uid,
      item: params.item,
      season,
      episode,
      episodeTitle: params.episodeTitle,
      arabicEpisodeUrl: params.arabicEpisodeUrl,
      quality: params.quality,
      status: 'queued',
      progress: existing?.progress ?? 0,
      bytesLoaded: existing?.bytesLoaded ?? 0,
      bytesTotal: existing?.bytesTotal ?? 0,
      speedBps: 0,
      completedSegments: existing?.completedSegments ?? 0,
      totalSegments: existing?.totalSegments ?? 0,
      durationSec: existing?.durationSec ?? 0,
      packageType: existing?.packageType,
      mp4ChunkKeys: existing?.mp4ChunkKeys,
      posterDataUrl,
      masterM3u8: existing?.masterM3u8,
      videoM3u8: existing?.videoM3u8,
      audioM3u8: existing?.audioM3u8,
      subtitles: existing?.subtitles,
      createdAt: existing?.createdAt ?? Date.now(),
    };

    await idbPutPackage(record);
    this.upsertRecord(record, true);
    void this.pumpQueue();
    return id;
  }

  async enqueueSeasonBatch(params: {
    item: MediaItem;
    quality: VideoQuality;
    episodes: EpisodeItem[];
  }): Promise<string[]> {
    await this.init();
    void ensurePersistentStorage();

    const posterDataUrl = await cachePosterDataUrl(params.item.poster || params.item.backdrop);
    const ids: string[] = [];
    const baseTime = Date.now();
    for (let i = 0; i < params.episodes.length; i++) {
      const ep = params.episodes[i];
      const id = makeOfflineId(params.item.uid, false, ep.season, ep.number);
      const existing = this.records.find((r) => r.id === id);
      if (existing && existing.status === 'completed') {
        ids.push(id);
        continue;
      }
      const record: OfflineDownloadRecord = {
        id,
        uid: params.item.uid,
        item: params.item,
        season: ep.season,
        episode: ep.number,
        episodeTitle: ep.title,
        arabicEpisodeUrl: ep.arabicEpisodeUrl,
        quality: params.quality,
        status: 'queued',
        progress: existing?.progress ?? 0,
        bytesLoaded: existing?.bytesLoaded ?? 0,
        bytesTotal: existing?.bytesTotal ?? 0,
        speedBps: 0,
        completedSegments: existing?.completedSegments ?? 0,
        totalSegments: existing?.totalSegments ?? 0,
        durationSec: existing?.durationSec ?? 0,
        posterDataUrl: existing?.posterDataUrl || posterDataUrl,
        createdAt: existing?.createdAt ?? baseTime + (params.episodes.length - i),
      };
      await idbPutPackage(record);
      this.upsertRecord(record, false);
      ids.push(id);
    }
    this.emitImmediate();
    void this.pumpQueue();
    return ids;
  }

  async pauseDownload(id: string): Promise<void> {
    if (this.activeId === id && this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
      this.activeId = null;
    }
    const rec = this.records.find((r) => r.id === id);
    if (!rec) return;
    const updated: OfflineDownloadRecord = {
      ...rec,
      status: 'paused',
      speedBps: 0,
    };
    await idbPutPackage(updated);
    this.upsertRecord(updated, true);
    void this.pumpQueue();
  }

  async resumeDownload(id: string): Promise<void> {
    const rec = this.records.find((r) => r.id === id);
    if (!rec || rec.status === 'completed') return;
    const updated: OfflineDownloadRecord = {
      ...rec,
      status: 'queued',
      errorMessage: undefined,
    };
    await idbPutPackage(updated);
    this.upsertRecord(updated, true);
    void this.pumpQueue();
  }

  async removeDownload(id: string): Promise<void> {
    if (this.activeId === id && this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
      this.activeId = null;
    }
    this.pendingFileMap.delete(id);
    this.records = this.records.filter((r) => r.id !== id);
    await idbDeleteDownload(id);
    this.emitImmediate();
    void this.pumpQueue();
  }

  async removeSeriesGroup(uid: string): Promise<void> {
    const targets = this.records.filter((r) => r.uid === uid);
    for (const rec of targets) {
      if (this.activeId === rec.id && this.activeAbort) {
        this.activeAbort.abort();
        this.activeAbort = null;
        this.activeId = null;
      }
      this.pendingFileMap.delete(rec.id);
      await idbDeleteDownload(rec.id);
    }
    this.records = this.records.filter((r) => r.uid !== uid);
    this.emitImmediate();
    void this.pumpQueue();
  }

  async clearAll(): Promise<void> {
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
      this.activeId = null;
    }
    this.pendingFileMap.clear();
    this.records = [];
    await idbClearAll();
    this.emitImmediate();
  }

  async savePlaybackPosition(id: string, seconds: number): Promise<void> {
    const rec = this.records.find((r) => r.id === id);
    if (!rec) return;
    const updated: OfflineDownloadRecord = { ...rec, savedPositionSec: Math.floor(seconds) };
    this.upsertRecord(updated, false);
    await idbPutPackage(updated);
  }

  private async pumpQueue(): Promise<void> {
    if (this.activeId) return;
    const nextTask = [...this.records]
      .reverse()
      .find((r) => r.status === 'queued');
    if (!nextTask) return;

    this.activeId = nextTask.id;
    const ctrl = new AbortController();
    this.activeAbort = ctrl;

    try {
      await this.executeDownload(nextTask, ctrl.signal);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || ctrl.signal.aborted) {
        return;
      }
      const cur = this.records.find((r) => r.id === nextTask.id);
      if (cur && cur.status !== 'paused') {
        const msg = (err as Error)?.message || 'UNAVAILABLE';
        const isQuota = /quota/i.test(msg);
        const failed: OfflineDownloadRecord = {
          ...cur,
          status: 'error',
          speedBps: 0,
          errorMessage: isQuota ? 'QUOTA_EXCEEDED' : msg,
        };
        await idbPutPackage(failed);
        this.upsertRecord(failed, true);
      }
    } finally {
      if (this.activeId === nextTask.id) {
        this.activeId = null;
        this.activeAbort = null;
      }
      void this.pumpQueue();
    }
  }

  private async executeDownload(
    initialRec: OfflineDownloadRecord,
    signal: AbortSignal
  ): Promise<void> {
    let rec: OfflineDownloadRecord = { ...initialRec, status: 'resolving', speedBps: 0 };
    await idbPutPackage(rec);
    this.upsertRecord(rec, true);

    const arabicUrl = rec.arabicEpisodeUrl || rec.item.arabicUrl;
    const target = await resolvePlayableTarget(rec.item);
    if (!target && !arabicUrl) {
      throw new Error('UNAVAILABLE');
    }
    if (signal.aborted) return;

    const resolvedImdbId = target?.imdbId || rec.item.imdbId;

    let files = this.pendingFileMap.get(rec.id);
    if (!files || (rec.packageType !== 'mp4' && (!rec.videoM3u8 || !rec.masterM3u8))) {
      const res = await fetch('/api/media/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playId: target?.playId,
          isMovie: target ? target.isMovie : rec.item.isFeatureFilm,
          season: rec.season ?? 1,
          episode: rec.episode ?? 1,
          quality: rec.quality,
          imdbId: resolvedImdbId,
          arabicUrl,
        }),
        signal,
      });

      if (!res.ok) {
        throw new Error('UNAVAILABLE');
      }

      const resolved = (await res.json()) as ResolveApiResponse;
      if (signal.aborted) return;

      files = resolved.files;
      this.pendingFileMap.set(rec.id, files);

      rec = {
        ...rec,
        packageType: resolved.packageType || 'hls',
        mp4ChunkKeys: resolved.packageType === 'mp4' ? files.map((f) => f.key) : undefined,
        quality: resolved.resolvedQuality,
        resolution: resolved.resolution,
        durationSec: resolved.durationSec,
        bytesTotal: resolved.estimatedBytes,
        totalSegments: files.length,
        masterM3u8: resolved.masterM3u8,
        videoM3u8: resolved.videoM3u8,
        audioM3u8: resolved.audioM3u8,
        subtitles: resolved.subtitles,
        status: 'downloading',
      };
      await idbPutPackage(rec);
      this.upsertRecord(rec, true);
    } else {
      rec = { ...rec, status: 'downloading' };
      await idbPutPackage(rec);
      this.upsertRecord(rec, true);
    }

    const existingKeys = await idbGetExistingFileKeys(rec.id);
    const remaining = files.filter((f) => !existingKeys.has(f.key));
    let completedCount = files.length - remaining.length;
    let bytesLoaded = rec.bytesLoaded || 0;
    let recentBytes = 0;
    let speedWindowStart = Date.now();
    let lastSaveCount = completedCount;

    rec = {
      ...rec,
      completedSegments: completedCount,
      totalSegments: files.length,
      progress: files.length > 0 ? completedCount / files.length : 0,
    };
    this.upsertRecord(rec, true);

    // Lower concurrency on mobile + batched IDB writes to prevent mobile OOM / transaction timeouts
    const isMobile = isMobileClient();
    const CONCURRENCY = rec.packageType === 'mp4' ? 2 : isMobile ? 3 : 6;
    const BATCH_LIMIT = rec.packageType === 'mp4' ? 2 : 6;
    const writeQueue: Array<{ key: string; data: ArrayBuffer }> = [];
    let flushing: Promise<void> | null = null;

    const flushBatch = async (force = false) => {
      if (writeQueue.length === 0) return;
      if (!force && writeQueue.length < BATCH_LIMIT) return;
      if (flushing) await flushing;
      if (writeQueue.length === 0) return;
      const batch = writeQueue.splice(0, writeQueue.length);
      flushing = idbPutFilesBatch(rec.id, batch).finally(() => {
        flushing = null;
      });
      await flushing;
    };

    let cursor = 0;

    const worker = async () => {
      while (cursor < remaining.length) {
        if (signal.aborted) return;
        const idx = cursor++;
        const file = remaining[idx];

        let attempts = 0;
        let buf: ArrayBuffer | null = null;
        while (attempts < 4 && !signal.aborted) {
          attempts++;
          try {
            const resp = await fetch(file.url, { signal });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            buf = await resp.arrayBuffer();
            break;
          } catch (e) {
            if (signal.aborted) return;
            if (attempts >= 4) throw e;
            await new Promise((r) => setTimeout(r, 500 * attempts));
          }
        }

        if (!buf || signal.aborted) return;
        writeQueue.push({ key: file.key, data: buf });
        if (writeQueue.length >= BATCH_LIMIT) {
          await flushBatch(false);
        }

        completedCount++;
        bytesLoaded += buf.byteLength;
        recentBytes += buf.byteLength;

        const now = Date.now();
        const elapsedSec = (now - speedWindowStart) / 1000;
        let speedBps = rec.speedBps;
        if (elapsedSec >= 0.6) {
          speedBps = Math.round(recentBytes / elapsedSec);
          recentBytes = 0;
          speedWindowStart = now;
        }

        const progress = files!.length > 0 ? completedCount / files!.length : 1;
        const estimatedTotal =
          rec.packageType === 'mp4'
            ? rec.bytesTotal
            : completedCount > 8 && progress > 0.03
            ? Math.max(bytesLoaded, Math.round(bytesLoaded / progress))
            : Math.max(rec.bytesTotal, bytesLoaded);

        rec = {
          ...rec,
          completedSegments: completedCount,
          bytesLoaded,
          bytesTotal: estimatedTotal,
          speedBps,
          progress,
        };

        if (completedCount - lastSaveCount >= 16) {
          lastSaveCount = completedCount;
          void idbPutPackage(rec);
        }

        this.upsertRecord(rec, false);
      }
    };

    const workers = Array.from(
      { length: Math.min(CONCURRENCY, Math.max(1, remaining.length)) },
      () => worker()
    );
    await Promise.all(workers);
    await flushBatch(true);

    if (signal.aborted) return;

    this.pendingFileMap.delete(rec.id);
    const doneRec: OfflineDownloadRecord = {
      ...rec,
      status: 'completed',
      progress: 1,
      speedBps: 0,
      completedSegments: files.length,
      totalSegments: files.length,
      bytesTotal: bytesLoaded || rec.bytesTotal,
    };
    await idbPutPackage(doneRec);
    this.upsertRecord(doneRec, true);
  }
}

export const offlineLibrary = new OfflineDownloadManager();

export function useOfflineLibrary() {
  const [records, setRecords] = useState<OfflineDownloadRecord[]>(() => offlineLibrary.getRecords());
  const [initialized, setInitialized] = useState<boolean>(() => offlineLibrary.isInitialized());

  useEffect(() => {
    void offlineLibrary.init().then(() => {
      setRecords([...offlineLibrary.getRecords()]);
      setInitialized(true);
    });
    return offlineLibrary.subscribe(() => {
      setRecords([...offlineLibrary.getRecords()]);
      setInitialized(offlineLibrary.isInitialized());
    });
  }, []);

  const totalUsedBytes = records.reduce((acc, r) => acc + (r.bytesLoaded || 0), 0);
  const activeDownloads = records.filter(
    (r) => r.status === 'downloading' || r.status === 'resolving' || r.status === 'queued'
  );
  const completedDownloads = records.filter((r) => r.status === 'completed');

  return {
    records,
    initialized,
    activeDownloads,
    completedDownloads,
    totalUsedBytes,
    enqueueItem: offlineLibrary.enqueueItem.bind(offlineLibrary),
    enqueueSeasonBatch: offlineLibrary.enqueueSeasonBatch.bind(offlineLibrary),
    pauseDownload: offlineLibrary.pauseDownload.bind(offlineLibrary),
    resumeDownload: offlineLibrary.resumeDownload.bind(offlineLibrary),
    removeDownload: offlineLibrary.removeDownload.bind(offlineLibrary),
    removeSeriesGroup: offlineLibrary.removeSeriesGroup.bind(offlineLibrary),
    clearAll: offlineLibrary.clearAll.bind(offlineLibrary),
  };
}
