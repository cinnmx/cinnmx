interface RawStreamEntry {
  id: string;
  embedType: string;
  sandboxed?: boolean;
  movieUrl: string;
  tvUrl: string;
  tag?: string;
}

interface RawConfigPayload {
  streamingSources?: RawStreamEntry[];
  metadataApis?: {
    youtubeTrailer?: {
      url?: string;
    };
  };
}

export interface StreamResolution {
  url: string;
  sandboxed: boolean;
  attemptIndex: number;
  totalAvailable: number;
}

const CONFIG_ASSET_PATH = '/assets/aistudio/cineglass-sources_f471b59a.json';

/**
 * Silent priority order: strictly starts with Cinezo Live (ad-free) by default.
 * Backup entries are only used silently if the user requests an alternate stream.
 */
const PRIORITY_ORDER = [
  'cinezo',
  'vidbolt',
  'vidlink',
  'vidfast',
  'vidcore',
  'vidsrc_me',
  'smashystream',
  'nontongo',
  'videasy',
  'autoembed',
  'vidsrc_cc',
  'vidsrc_to',
  'embed_su',
  'vidsrc_pro',
  'vidsrc_icu',
  'vixsrc',
  'vidbinge',
  'multiembed',
  'superembed',
  'vidsrc_net',
  'vidsrc_rip',
  'autoembed_co',
  'moviesapi',
  'two_embed',
  'moviee',
  'vidify',
  'vidlove',
  'warezcdn',
  'vidsrc_in',
  'vidsrc_pm',
];

const DEFAULT_PRIMARY: RawStreamEntry = {
  id: 'cinezo',
  embedType: 'iframe',
  sandboxed: true,
  movieUrl: 'https://player.cinezo.live/embed/movie/{tmdbId}',
  tvUrl: 'https://player.cinezo.live/embed/tv/{tmdbId}/{season}/{episode}',
};

const DEFAULT_TRAILER_TEMPLATE =
  'https://www.youtube-nocookie.com/embed/{youtubeKey}?autoplay=1&controls=1&modestbranding=1&rel=0&iv_load_policy=3&enablejsapi=1';

let cachedStreams: RawStreamEntry[] | null = null;
let cachedTrailerTemplate: string = DEFAULT_TRAILER_TEMPLATE;
let loadPromise: Promise<RawStreamEntry[]> | null = null;

function orderStreams(entries: RawStreamEntry[]): RawStreamEntry[] {
  const inlineOnly = entries.filter(
    (entry) => entry.embedType === 'iframe' && entry.id !== 'helium'
  );
  const rank = (id: string) => {
    const idx = PRIORITY_ORDER.indexOf(id);
    return idx === -1 ? PRIORITY_ORDER.length + 10 : idx;
  };
  const sorted = [...inlineOnly].sort((a, b) => rank(a.id) - rank(b.id));
  if (sorted.length === 0 || sorted[0].id !== 'cinezo') {
    const withoutPrimary = sorted.filter((s) => s.id !== 'cinezo');
    return [DEFAULT_PRIMARY, ...withoutPrimary];
  }
  return sorted;
}

export async function ensureStreamConfig(): Promise<RawStreamEntry[]> {
  if (cachedStreams) return cachedStreams;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const response = await fetch(CONFIG_ASSET_PATH);
      if (!response.ok) throw new Error('config_unavailable');
      const data = (await response.json()) as RawConfigPayload;
      if (data.metadataApis?.youtubeTrailer?.url) {
        cachedTrailerTemplate = data.metadataApis.youtubeTrailer.url;
      }
      if (Array.isArray(data.streamingSources) && data.streamingSources.length > 0) {
        cachedStreams = orderStreams(data.streamingSources);
        return cachedStreams;
      }
    } catch {
      // Silently fall back to default primary ad-free entry
    }
    cachedStreams = [DEFAULT_PRIMARY];
    return cachedStreams;
  })();

  return loadPromise;
}

export async function buildStreamUrl(params: {
  playId: number;
  isMovie: boolean;
  season?: number;
  episode?: number;
  attemptIndex?: number;
}): Promise<StreamResolution> {
  const list = await ensureStreamConfig();
  const safeIndex = Math.max(0, params.attemptIndex ?? 0) % list.length;
  const chosen = list[safeIndex];
  const template = params.isMovie ? chosen.movieUrl : chosen.tvUrl;

  const url = template
    .replaceAll('{tmdbId}', encodeURIComponent(String(params.playId)))
    .replaceAll('{season}', encodeURIComponent(String(params.season ?? 1)))
    .replaceAll('{episode}', encodeURIComponent(String(params.episode ?? 1)));

  return {
    url,
    sandboxed: Boolean(chosen.sandboxed),
    attemptIndex: safeIndex,
    totalAvailable: list.length,
  };
}

export function buildTrailerUrl(youtubeKey: string): string {
  return cachedTrailerTemplate.replace('{youtubeKey}', encodeURIComponent(youtubeKey.trim()));
}
