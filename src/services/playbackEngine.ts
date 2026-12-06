import {
  ENCODED_NODES,
  ENCODED_TRAILER_TEMPLATE,
} from '../data/streamSources';
import type { AppLanguage } from '../types/media';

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

export async function ensureStreamConfig(): Promise<void> {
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

export function buildTrailerUrl(youtubeKey: string): string {
  return TRAILER_TEMPLATE.replace('{youtubeKey}', encodeURIComponent(youtubeKey.trim()));
}
