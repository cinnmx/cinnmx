import {
  ENCODED_DOWNLOAD_NODES,
  ENCODED_NODES,
  ENCODED_TRAILER_TEMPLATE,
} from '../data/streamSources';
import type { AppLanguage, VideoQuality } from '../types/media';

export interface StreamResolution {
  url: string;
  sandboxed: boolean;
  attemptIndex: number;
  totalAvailable: number;
  serverLabel: string;
}

export interface AnonymizedServerOption {
  index: number;
  label: string;
  badge: string;
}

function decodeTemplate(b64: string): string {
  try {
    return atob(b64);
  } catch {
    return '';
  }
}

const DECODED_STREAMS = ENCODED_NODES.map((node) => ({
  sandboxed: node.sandboxed,
  tier: node.tier,
  movieUrl: decodeTemplate(node.m),
  tvUrl: decodeTemplate(node.t),
}));

const DECODED_DOWNLOADS = ENCODED_DOWNLOAD_NODES.map((node) => ({
  movieUrl: decodeTemplate(node.m),
  tvUrl: decodeTemplate(node.t),
}));

const TRAILER_TEMPLATE = decodeTemplate(ENCODED_TRAILER_TEMPLATE);

export function getAnonymizedServerOptions(lang: AppLanguage = 'ar'): AnonymizedServerOption[] {
  const autoOption: AnonymizedServerOption = {
    index: -1,
    label: lang === 'en' ? 'Automatic (Best Available)' : 'تلقائي (الأسرع والأفضل)',
    badge: lang === 'en' ? 'Recommended' : 'موصى به',
  };

  const list = DECODED_STREAMS.map((node, idx) => {
    const num = idx + 1;
    let badge = lang === 'en' ? 'Standard' : 'احتياطي';
    if (node.tier === 'adfree') badge = lang === 'en' ? 'Ad-Free' : 'بدون إعلانات';
    else if (node.tier === 'fast') badge = lang === 'en' ? 'High Speed' : 'سريع';
    else if (node.tier === 'dl') badge = lang === 'en' ? 'Multi-Feature' : 'متعدد المزايا';

    return {
      index: idx,
      label: lang === 'en' ? `Server ${num}` : `خادم البث ${num}`,
      badge,
    };
  });

  return [autoOption, ...list];
}

export function getAnonymizedDownloadServers(lang: AppLanguage = 'ar'): Array<{
  index: number;
  label: string;
  note: string;
}> {
  return [
    {
      index: 0,
      label: lang === 'en' ? 'Download Node 1' : 'خادم التحميل 1',
      note: lang === 'en' ? 'Direct · Fast' : 'مباشر · سريع',
    },
    {
      index: 1,
      label: lang === 'en' ? 'Download Node 2' : 'خادم التحميل 2',
      note: lang === 'en' ? 'Mirror · HD/4K' : 'بديل · جودة عالية',
    },
    {
      index: 2,
      label: lang === 'en' ? 'Download Node 3' : 'خادم التحميل 3',
      note: lang === 'en' ? 'Backup Stream' : 'خادم احتياطي',
    },
  ];
}

export async function ensureStreamConfig(): Promise<void> {
  // Stream endpoints are embedded and resolved silently without external config fetches.
  return Promise.resolve();
}

export async function buildStreamUrl(params: {
  playId: number;
  isMovie: boolean;
  season?: number;
  episode?: number;
  attemptIndex?: number;
  preferredSourceIndex?: number;
  lang?: AppLanguage;
}): Promise<StreamResolution> {
  const total = DECODED_STREAMS.length;
  const baseIdx =
    typeof params.preferredSourceIndex === 'number' && params.preferredSourceIndex >= 0
      ? params.preferredSourceIndex
      : 0;
  const safeIndex = ((baseIdx + (params.attemptIndex ?? 0)) % total + total) % total;
  const chosen = DECODED_STREAMS[safeIndex];
  const template = params.isMovie ? chosen.movieUrl : chosen.tvUrl;

  const url = template
    .replaceAll('{tmdbId}', encodeURIComponent(String(params.playId)))
    .replaceAll('{season}', encodeURIComponent(String(params.season ?? 1)))
    .replaceAll('{episode}', encodeURIComponent(String(params.episode ?? 1)));

  const lang = params.lang ?? 'ar';
  return {
    url,
    sandboxed: Boolean(chosen.sandboxed),
    attemptIndex: safeIndex,
    totalAvailable: total,
    serverLabel: lang === 'en' ? `Server ${safeIndex + 1}` : `خادم البث ${safeIndex + 1}`,
  };
}

export function buildDownloadUrl(params: {
  playId: number;
  isMovie: boolean;
  season?: number;
  episode?: number;
  quality: VideoQuality;
  serverIndex?: number;
}): string {
  const safeIdx = Math.max(0, Math.min(DECODED_DOWNLOADS.length - 1, params.serverIndex ?? 0));
  const chosen = DECODED_DOWNLOADS[safeIdx];
  const template = params.isMovie ? chosen.movieUrl : chosen.tvUrl;

  const baseUrl = template
    .replaceAll('{tmdbId}', encodeURIComponent(String(params.playId)))
    .replaceAll('{season}', encodeURIComponent(String(params.season ?? 1)))
    .replaceAll('{episode}', encodeURIComponent(String(params.episode ?? 1)));

  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}quality=${encodeURIComponent(params.quality)}`;
}

export function buildTrailerUrl(youtubeKey: string): string {
  return TRAILER_TEMPLATE.replace('{youtubeKey}', encodeURIComponent(youtubeKey.trim()));
}
