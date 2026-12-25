import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral HMAC key if no env secret is supplied (per-process signing for opaque media tokens)
const TOKEN_SECRET =
  process.env.MEDIA_TOKEN_SECRET && process.env.MEDIA_TOKEN_SECRET.length >= 16
    ? process.env.MEDIA_TOKEN_SECRET
    : crypto.randomBytes(32).toString('hex');

const UPSTREAM_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';

// Encoded upstream endpoints (kept strictly server-side, never exposed to client UI)
const UPSTREAM_PRIMARY = Buffer.from('aHR0cHM6Ly9wdW5rZmxpeC5uZXQ=', 'base64').toString('utf8');
const UPSTREAM_REF = Buffer.from('aHR0cHM6Ly9wbGF5ZXIuY2luZXpvLmxpdmUv', 'base64').toString('utf8');
const OSUB_REST_BASE = Buffer.from('aHR0cHM6Ly9yZXN0Lm9wZW5zdWJ0aXRsZXMub3Jn', 'base64').toString('utf8');
const ELCINEMA_BASE = 'https://elcinema.com';
const ARABSEED_BASE = Buffer.from('aHR0cHM6Ly9tLm15c2VlZC50dg==', 'base64').toString('utf8');
const ASIA2TV_BASE = Buffer.from('aHR0cHM6Ly93dzEuYXNpYTJ0di5wdw==', 'base64').toString('utf8');
const ANIME4UP_BASE = Buffer.from('aHR0cHM6Ly9hbmltZWU0dXAuY29t', 'base64').toString('utf8');
const CINEMETA_MOVIES = 'https://cinemeta-catalogs.strem.io/top/catalog/movie/top.json';
const CINEMETA_MOVIES_ALT = 'https://v3-cinemeta.strem.io/catalog/movie/top.json';
const YTS_MOVIES = 'https://yts.lt/api/v2/list_movies.json?sort_by=download_count&limit=40';
const KITSU_ANIME = 'https://anime-kitsu.strem.fun/catalog/anime/kitsu-anime-trending.json';

type VideoQuality = '2160p' | '1080p' | '720p' | '480p';
const VALID_QUALITIES: VideoQuality[] = ['2160p', '1080p', '720p', '480p'];

const ALLOWED_HOST_SUFFIXES = [
  '.punkflix.net',
  '.strem.io',
  '.vidgold.vip',
  '.flikhub.net',
  '.elcinema.com',
  '.myseed.tv',
  '.myseed.pics',
  '.cdn.makeup',
  '.asia2tv.pw',
  '.animee4up.com',
  '.anime4up.rest',
  '.strem.fun',
  '.kitsu.io',
  '.okcdn.ru',
  '.ok.ru',
  '.vkvideo.ru',
  '.metahub.space',
  '.yts.pw',
  '.yts.mx',
  '.yts.lt',
  '.opensubtitles.org',
  '.tvmaze.com',
  '.anilist.co',
];

const ALLOWED_EXACT_HOSTS = new Set([
  'punkflix.net',
  'media.punkflix.net',
  'opensubtitles-v3.strem.io',
  'anime-kitsu.strem.fun',
  'kitsu.io',
  'ok.ru',
  'vkvideo.ru',
  'rest.opensubtitles.org',
  'dl.opensubtitles.org',
  'q.vidgold.vip',
  'elcinema.com',
  'media0110.elcinema.com',
  'media.elcinema.com',
  'm.myseed.tv',
  'd.myseed.tv',
  'm.myseed.pics',
  'ww1.asia2tv.pw',
  'animee4up.com',
  'images.metahub.space',
  'static.tvmaze.com',
  's4.anilist.co',
]);

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function isAllowedMediaUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrBlockedHost(host)) return null;
    if (ALLOWED_EXACT_HOSTS.has(host)) return parsed;
    if (ALLOWED_HOST_SUFFIXES.some((sfx) => host.endsWith(sfx))) return parsed;
    return null;
  } catch {
    return null;
  }
}

interface PrefixTokenPayload {
  b: string; // base URL (directory or full MP4 URL)
  r?: string; // optional referer
  e: number; // expiry epoch ms
}

function signPrefixToken(baseUrl: string, ttlMs = 6 * 60 * 60 * 1000, referer?: string): string {
  const payload: PrefixTokenPayload = { b: baseUrl, r: referer, e: Date.now() + ttlMs };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyPrefixToken(token: string): PrefixTokenPayload | null {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as PrefixTokenPayload;
    if (!parsed.b || typeof parsed.e !== 'number' || parsed.e < Date.now()) return null;
    if (!isAllowedMediaUrl(parsed.b)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/* ───────────────────────── Lightweight In-Memory Cache ───────────────────────── */

const serverCache = new Map<string, { ts: number; data: unknown }>();
function getCached<T>(key: string, ttlMs = 15 * 60 * 1000): T | null {
  const entry = serverCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > ttlMs) {
    serverCache.delete(key);
    return null;
  }
  return entry.data as T;
}
function setCached(key: string, data: unknown): void {
  if (serverCache.size > 250) {
    const firstKey = serverCache.keys().next().value;
    if (firstKey) serverCache.delete(firstKey);
  }
  serverCache.set(key, { ts: Date.now(), data });
}

/* ───────────────────────── HTML & Text Utilities ───────────────────────── */

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '));
}

function extractArabicCleanTitle(rawTitle: string): { title: string; year: string } {
  const clean = decodeHtmlEntities(rawTitle)
    .replace(/^(مشاهدة|مسلسل|فيلم|انمي|أنمي|الحلقة|برنامج)\s+/i, '')
    .replace(/مترجم(ة)?(\s+اون\s*لاين)?/gi, '')
    .replace(/اون\s*لاين/gi, '')
    .replace(/الحلقة\s*\d+.*$/i, '')
    .replace(/الموسم\s+\S+.*$/i, '')
    .replace(/s\d+\s*eps?\d+.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const yMatch = rawTitle.match(/\b(19\d{2}|20[0-2]\d)\b/);
  return { title: clean || decodeHtmlEntities(rawTitle), year: yMatch?.[1] || '' };
}

async function fetchUpstream(
  url: string,
  timeoutMs = 10000,
  extraHeaders: Record<string, string> = {}
): Promise<globalThis.Response> {
  if (!isAllowedMediaUrl(url)) {
    throw new Error('Blocked URL');
  }
  return fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': UPSTREAM_UA,
      'Accept-Language': 'ar,en;q=0.9',
      ...extraHeaders,
    },
  });
}

/* ───────────────────────── HLS Playlist Helpers ───────────────────────── */

function qualityFromHeight(height: number, width: number): VideoQuality {
  if (height >= 1800 || width >= 3400) return '2160p';
  if (height >= 900 || width >= 1700) return '1080p';
  if (height >= 640 || width >= 1100) return '720p';
  return '480p';
}

const QUALITY_RANK: Record<VideoQuality, number> = {
  '2160p': 4,
  '1080p': 3,
  '720p': 2,
  '480p': 1,
};

interface ParsedVariant {
  quality: VideoQuality;
  width: number;
  height: number;
  bandwidth: number;
  codecs: string;
  audioGroup: string | null;
  url: string;
}

interface ParsedAudio {
  groupId: string;
  lang: string;
  name: string;
  isDefault: boolean;
  url: string;
}

function parseAttributes(attrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(attrStr)) !== null) {
    const key = match[1];
    let val = match[2] ?? '';
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    attrs[key] = val;
  }
  return attrs;
}

function parseMasterM3u8(
  text: string,
  baseUrl: string
): { variants: ParsedVariant[]; audios: ParsedAudio[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const variants: ParsedVariant[] = [];
  const audios: ParsedAudio[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const attrs = parseAttributes(line.slice('#EXT-X-MEDIA:'.length));
      if (attrs.TYPE === 'AUDIO' && attrs.URI) {
        try {
          const resolved = new URL(attrs.URI, baseUrl).href;
          audios.push({
            groupId: attrs['GROUP-ID'] || 'audio',
            lang: attrs.LANGUAGE || 'und',
            name: attrs.NAME || 'Original',
            isDefault: attrs.DEFAULT === 'YES',
            url: resolved,
          });
        } catch {
          // skip
        }
      }
    } else if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const attrs = parseAttributes(line.slice('#EXT-X-STREAM-INF:'.length));
      let nextUri = '';
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j] && !lines[j].startsWith('#')) {
          nextUri = lines[j];
          break;
        }
      }
      if (!nextUri) continue;
      try {
        const resolved = new URL(nextUri, baseUrl).href;
        const resParts = (attrs.RESOLUTION || '1280x720').split('x');
        const width = parseInt(resParts[0] || '1280', 10) || 1280;
        const height = parseInt(resParts[1] || '720', 10) || 720;
        const bandwidth =
          parseInt(attrs['AVERAGE-BANDWIDTH'] || attrs.BANDWIDTH || '2000000', 10) || 2000000;
        variants.push({
          quality: qualityFromHeight(height, width),
          width,
          height,
          bandwidth,
          codecs: attrs.CODECS || 'avc1.640028,mp4a.40.2',
          audioGroup: attrs.AUDIO || null,
          url: resolved,
        });
      } catch {
        // skip
      }
    }
  }

  return { variants, audios };
}

interface RewrittenMediaPlaylist {
  playlistText: string;
  durationSec: number;
  files: Array<{ key: string; remoteUrl: string }>;
}

function rewriteMediaM3u8(
  rawText: string,
  playlistUrl: string,
  prefix: 'v' | 'a'
): RewrittenMediaPlaylist {
  const lines = rawText.split(/\r?\n/);
  const outLines: string[] = [];
  const files: Array<{ key: string; remoteUrl: string }> = [];
  const seenRemote = new Map<string, string>();
  let segIndex = 0;
  let durationSec = 0;

  const registerFile = (remoteHref: string, forcedName?: string): string => {
    const existing = seenRemote.get(remoteHref);
    if (existing) return existing;
    const key = forcedName || `${prefix}_${String(++segIndex).padStart(5, '0')}.m4s`;
    seenRemote.set(remoteHref, key);
    files.push({ key, remoteUrl: remoteHref });
    return key;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const dur = parseFloat(line.slice('#EXTINF:'.length).split(',')[0] || '0');
      if (Number.isFinite(dur) && dur > 0) durationSec += dur;
      outLines.push(line);
      continue;
    }

    if (line.startsWith('#EXT-X-MAP:')) {
      const uriMatch = line.match(/URI="([^"]+)"/);
      if (uriMatch?.[1]) {
        const absUrl = new URL(uriMatch[1], playlistUrl).href;
        const initKey = registerFile(absUrl, `${prefix}_init.mp4`);
        outLines.push(line.replace(/URI="[^"]+"/, `URI="${initKey}"`));
      } else {
        outLines.push(line);
      }
      continue;
    }

    if (line.startsWith('#EXT-X-KEY:')) {
      const uriMatch = line.match(/URI="([^"]+)"/);
      if (uriMatch?.[1]) {
        const absUrl = new URL(uriMatch[1], playlistUrl).href;
        const keyFile = registerFile(absUrl, `${prefix}_key.bin`);
        outLines.push(line.replace(/URI="[^"]+"/, `URI="${keyFile}"`));
      } else {
        outLines.push(line);
      }
      continue;
    }

    if (line.startsWith('#')) {
      outLines.push(line);
      continue;
    }

    try {
      const absUrl = new URL(line, playlistUrl).href;
      const segKey = registerFile(absUrl);
      outLines.push(segKey);
    } catch {
      // skip
    }
  }

  return {
    playlistText: outLines.join('\n'),
    durationSec,
    files,
  };
}

function srtToVtt(srt: string): string {
  const clean = srt
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/^\uFEFF/, '')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return clean.startsWith('WEBVTT') ? clean : `WEBVTT\n\n${clean}`;
}

/* ───────────────────────── Modern Arabic & English Subtitles (OpenSubtitles REST + GZ) ───────────────────────── */

async function fetchOpenSubtitlesRest(
  imdbId: string,
  isMovie: boolean,
  season: number,
  episode: number,
  langCode3: 'ara' | 'eng'
): Promise<string | null> {
  const cleanNum = imdbId.replace(/^tt/i, '').replace(/\D/g, '');
  if (!cleanNum) return null;
  const searchUrl = isMovie
    ? `${OSUB_REST_BASE}/search/imdbid-${cleanNum}/sublanguageid-${langCode3}`
    : `${OSUB_REST_BASE}/search/episode-${episode}/imdbid-${cleanNum}/season-${season}/sublanguageid-${langCode3}`;

  try {
    const res = await fetch(searchUrl, {
      signal: AbortSignal.timeout(5500),
      headers: {
        'User-Agent': 'TemporaryUserAgent',
        'X-User-Agent': 'TemporaryUserAgent',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const list = (await res.json()) as Array<{
      SubDownloadLink?: string;
      SubDownloadsCnt?: string;
      SubFormat?: string;
    }>;
    if (!Array.isArray(list) || list.length === 0) return null;

    // Prefer SRT sorted by download count
    const sorted = [...list]
      .filter((s) => s.SubDownloadLink && isAllowedMediaUrl(s.SubDownloadLink))
      .sort((a, b) => Number(b.SubDownloadsCnt || 0) - Number(a.SubDownloadsCnt || 0));

    for (const candidate of sorted.slice(0, 2)) {
      if (!candidate.SubDownloadLink) continue;
      try {
        const dlRes = await fetch(candidate.SubDownloadLink, {
          signal: AbortSignal.timeout(5000),
          headers: { 'User-Agent': 'TemporaryUserAgent' },
        });
        if (!dlRes.ok) continue;
        const rawBuf = Buffer.from(await dlRes.arrayBuffer());
        let text = '';
        if (candidate.SubDownloadLink.endsWith('.gz') || (rawBuf[0] === 0x1f && rawBuf[1] === 0x8b)) {
          text = zlib.gunzipSync(rawBuf).toString('utf8');
        } else {
          text = rawBuf.toString('utf8');
        }
        if (text.includes('-->')) {
          return srtToVtt(text);
        }
      } catch {
        // try next candidate
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function fetchSubtitles(
  imdbId: string | undefined,
  isMovie: boolean,
  season: number,
  episode: number,
  providerSubs: Array<{ language?: string; title?: string; url?: string }> = []
): Promise<Array<{ lang: string; label: string; vtt: string }>> {
  const results: Array<{ lang: string; label: string; vtt: string }> = [];
  const addedLangs = new Set<string>();

  // 1. Provider inline subtitles
  for (const s of providerSubs) {
    if (!s.url || !isAllowedMediaUrl(s.url)) continue;
    const code = (s.language || 'und').toLowerCase().slice(0, 2);
    if (code !== 'ar' && code !== 'en') continue;
    if (addedLangs.has(code)) continue;
    try {
      const res = await fetchUpstream(s.url, 4000, {
        Origin: UPSTREAM_REF.slice(0, -1),
        Referer: UPSTREAM_REF,
      });
      if (!res.ok) continue;
      const text = await res.text();
      if (text.includes('-->')) {
        addedLangs.add(code);
        results.push({
          lang: code,
          label: code === 'ar' ? 'العربية' : 'English',
          vtt: srtToVtt(text),
        });
      }
    } catch {
      // skip
    }
  }

  // 2. Modern Arabic & English subtitles via OpenSubtitles REST API (works for movies, series & modern anime!)
  if (imdbId && /^tt\d{4,12}$/.test(imdbId)) {
    const tasks: Array<Promise<void>> = [];
    if (!addedLangs.has('ar')) {
      tasks.push(
        fetchOpenSubtitlesRest(imdbId, isMovie, season, episode, 'ara').then((vtt) => {
          if (vtt) {
            addedLangs.add('ar');
            results.unshift({ lang: 'ar', label: 'العربية', vtt });
          }
        })
      );
    }
    if (!addedLangs.has('en')) {
      tasks.push(
        fetchOpenSubtitlesRest(imdbId, isMovie, season, episode, 'eng').then((vtt) => {
          if (vtt) {
            addedLangs.add('en');
            results.push({ lang: 'en', label: 'English', vtt });
          }
        })
      );
    }
    await Promise.allSettled(tasks);
  }

  return results;
}

/* ───────────────────────── Arabic Direct MP4 & Embed Extractors (ArabSeed / Asia2Tv / Anime4up) ───────────────────────── */

async function extractMyseedDirectAndServers(pageUrl: string): Promise<{
  mp4Url: string | null;
  servers: Array<{ label: string; url: string; kind: 'mp4' | 'embed' }>;
}> {
  const cleanUrl = pageUrl.endsWith('/watch/') ? pageUrl : `${pageUrl.replace(/\/$/, '')}/watch/`;
  const res = await fetchUpstream(cleanUrl, 9000, { Referer: `${ARABSEED_BASE}/` });
  if (!res.ok) return { mp4Url: null, servers: [] };
  const html = await res.text();

  const servers: Array<{ label: string; url: string; kind: 'mp4' | 'embed' }> = [];
  let mp4Url: string | null = null;

  // Extract ONLY clean ad-free direct MP4 stream via vids.php gateway (never popup-ad embeds)
  const vidsRel = html.match(/data-link="(\/vids\.php\?t=[^"]+)"/)?.[1];
  if (vidsRel) {
    try {
      const vpRes = await fetchUpstream(`${ARABSEED_BASE}${vidsRel}`, 7000, {
        Referer: `${ARABSEED_BASE}/`,
      });
      if (vpRes.ok) {
        const vpHtml = await vpRes.text();
        const gwUrl = vpHtml
          .match(/<iframe[^>]+src="([^"]+)"/i)?.[1]
          ?.replace(/&amp;/g, '&');
        if (gwUrl && isAllowedMediaUrl(gwUrl)) {
          const gwRes = await fetchUpstream(gwUrl, 7000, { Referer: `${ARABSEED_BASE}/` });
          if (gwRes.ok) {
            const gwHtml = await gwRes.text();
            const foundMp4 = gwHtml.match(/https:\/\/[^"'\s<>]+\.mp4[^"'\s<>]*/)?.[0];
            if (foundMp4 && isAllowedMediaUrl(foundMp4)) {
              mp4Url = foundMp4;
              const mp4Tok = signPrefixToken(foundMp4, 6 * 60 * 60 * 1000, 'https://d.myseed.tv/');
              servers.push({
                label: 'خادم مباشر بدون إعلانات (MP4)',
                url: `/api/media/mp4?t=${encodeURIComponent(mp4Tok)}`,
                kind: 'mp4',
              });
            }
          }
        }
      }
    } catch {
      // ignore extraction error
    }
  }

  return { mp4Url, servers };
}

async function extractOkRuDirectVideos(okEmbedUrl: string): Promise<Array<{ quality: string; url: string }>> {
  try {
    const res = await fetchUpstream(okEmbedUrl, 8500, { Referer: 'https://ok.ru/' });
    if (!res.ok) return [];
    const html = await res.text();
    const rawOpts = html.match(/data-options="([^"]+)"/)?.[1];
    if (!rawOpts) return [];
    const parsed = JSON.parse(decodeHtmlEntities(rawOpts)) as {
      flashvars?: { metadata?: string | { videos?: Array<{ name?: string; url?: string }> } };
    };
    const metaRaw = parsed.flashvars?.metadata;
    const meta = (typeof metaRaw === 'string' ? JSON.parse(metaRaw) : metaRaw) as {
      videos?: Array<{ name?: string; url?: string }>;
    };
    const list = meta?.videos ?? [];
    const rank: Record<string, number> = { full: 4, hd: 3, sd: 2, low: 1 };
    const labels: Record<string, string> = {
      full: '1080p',
      hd: '720p',
      sd: '480p',
      low: '360p',
    };
    return list
      .filter((v): v is { name: string; url: string } => Boolean(v.name && v.url && rank[v.name]))
      .sort((a, b) => (rank[b.name] || 0) - (rank[a.name] || 0))
      .map((v) => ({
        quality: labels[v.name] || v.name,
        url: v.url,
      }));
  } catch {
    return [];
  }
}

async function extractAsia2TvServers(pageUrl: string): Promise<{
  mp4Url: string | null;
  servers: Array<{ label: string; url: string; kind: 'mp4' | 'embed' }>;
}> {
  const res = await fetchUpstream(pageUrl, 8500, { Referer: `${ASIA2TV_BASE}/` });
  if (!res.ok) return { mp4Url: null, servers: [] };
  const html = await res.text();

  const matches = [...html.matchAll(/<li[^>]+class="[^"]*serverslist[^"]*"[^>]+data-server="([^"]+)"[^>]*>([^<]+)<\/li>/gi)];
  const rawLinks = matches.map((m) => ({
    url: decodeHtmlEntities(m[1]).trim(),
    label: decodeHtmlEntities(m[2]).trim(),
  }));

  const servers: Array<{ label: string; url: string; kind: 'mp4' | 'embed' }> = [];
  let mp4Url: string | null = null;

  // 1. Prefer OK.ru -> extract ad-free direct okcdn.ru MP4 streams
  const okEntry = rawLinks.find((l) => /https:\/\/ok\.ru\/videoembed\//i.test(l.url));
  if (okEntry) {
    const directVids = await extractOkRuDirectVideos(okEntry.url);
    for (const vid of directVids) {
      if (!isAllowedMediaUrl(vid.url)) continue;
      if (!mp4Url) mp4Url = vid.url;
      const mp4Tok = signPrefixToken(vid.url, 6 * 60 * 60 * 1000, 'https://ok.ru/');
      servers.push({
        label: `خادم آسيوي مباشر بدون إعلانات (${vid.quality})`,
        url: `/api/media/mp4?t=${encodeURIComponent(mp4Tok)}`,
        kind: 'mp4',
      });
    }
  }

  // 2. Allow ONLY clean ad-free official embed backup (VK Video), blocking all popup hosts
  const vkEntry = rawLinks.find((l) => /^https:\/\/(?:vkvideo\.ru|vk\.com)\/video_ext\.php/i.test(l.url));
  if (vkEntry && isAllowedMediaUrl(vkEntry.url)) {
    servers.push({
      label: 'خادم احتياطي نظيف (بدون إعلانات)',
      url: vkEntry.url,
      kind: 'embed',
    });
  }

  return { mp4Url, servers };
}

async function resolveMp4DownloadPackage(mp4Url: string, referer = 'https://d.myseed.tv/') {
  const head = await fetch(mp4Url, {
    method: 'HEAD',
    signal: AbortSignal.timeout(9000),
    headers: { 'User-Agent': UPSTREAM_UA, Referer: referer },
  });
  let totalBytes = Number(head.headers.get('content-length') || 0);
  if (!totalBytes || totalBytes < 50_000) {
    // Fallback probe with Range 0-0
    const probe = await fetch(mp4Url, {
      signal: AbortSignal.timeout(9000),
      headers: { 'User-Agent': UPSTREAM_UA, Referer: referer, Range: 'bytes=0-0' },
    });
    const cr = probe.headers.get('content-range') || '';
    const m = cr.match(/\/(\d+)$/);
    if (m) totalBytes = Number(m[1]);
  }
  if (!totalBytes || totalBytes < 50_000) {
    throw new Error('STREAM_UNAVAILABLE');
  }

  // Split into clean 2MB Range chunks so mobile browsers stream & store safely without OOM!
  const CHUNK_SIZE = 2 * 1024 * 1024;
  const numChunks = Math.ceil(totalBytes / CHUNK_SIZE);
  const tok = signPrefixToken(mp4Url, 8 * 60 * 60 * 1000, referer);
  const files: Array<{ key: string; url: string; rangeStart: number; rangeEnd: number }> = [];
  for (let i = 0; i < numChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(totalBytes - 1, start + CHUNK_SIZE - 1);
    files.push({
      key: `mp4_${String(i).padStart(4, '0')}.bin`,
      url: `/api/media/mp4?t=${encodeURIComponent(tok)}&s=${start}&e=${end}`,
      rangeStart: start,
      rangeEnd: end,
    });
  }

  return {
    packageType: 'mp4' as const,
    availableQualities: [{ quality: '1080p' as VideoQuality, width: 1920, height: 1080, estimatedBytes: totalBytes }],
    resolvedQuality: '1080p' as VideoQuality,
    resolution: '1920x1080',
    durationSec: 0,
    estimatedBytes: totalBytes,
    masterM3u8: '',
    videoM3u8: '',
    audioM3u8: null,
    files: files.map((f) => ({ key: f.key, url: f.url })),
    subtitles: [] as Array<{ lang: string; label: string; vtt: string }>,
  };
}

/* ───────────────────────── Primary Global HLS Download Extractor ───────────────────────── */

interface UpstreamStreamPayload {
  duration_ms?: number;
  quality?: { resolution?: string; total_bitrate_kbps?: number };
  stream?: { hls?: string; original?: string };
  subtitles?: Array<{ language?: string; title?: string; url?: string }>;
}

async function resolveDownloadPackage(params: {
  playId?: number;
  isMovie: boolean;
  season: number;
  episode: number;
  quality: VideoQuality;
  imdbId?: string;
  arabicUrl?: string;
}) {
  // 1. Arabic/Asian direct ad-free MP4 extraction (ArabSeed / Asia2Tv)
  if (params.arabicUrl && params.arabicUrl.startsWith(ARABSEED_BASE)) {
    let targetEpUrl = params.arabicUrl;
    if (!params.isMovie && params.episode >= 1) {
      try {
        const res = await fetchUpstream(params.arabicUrl, 8000, { Referer: `${ARABSEED_BASE}/` });
        if (res.ok) {
          const html = await res.text();
          const epRegex = new RegExp(
            `href="(https://m\\.myseed\\.tv/[^"]*(?:eps?${params.episode}|%d8%a7%d9%84%d8%ad%d9%84%d9%82%d8%a9-${params.episode})[^"]*)"`,
            'i'
          );
          const foundEp = html.match(epRegex)?.[1];
          if (foundEp) targetEpUrl = foundEp;
        }
      } catch {
        // fallback to base url
      }
    }
    const { mp4Url } = await extractMyseedDirectAndServers(targetEpUrl);
    if (mp4Url) {
      return await resolveMp4DownloadPackage(mp4Url, 'https://d.myseed.tv/');
    }
  }

  if (params.arabicUrl && params.arabicUrl.startsWith(ASIA2TV_BASE)) {
    let targetEpUrl = params.arabicUrl;
    if (!params.isMovie && params.episode >= 1 && !decodeURIComponent(targetEpUrl).includes('الحلقة')) {
      try {
        const res = await fetchUpstream(params.arabicUrl, 8000, { Referer: `${ASIA2TV_BASE}/` });
        if (res.ok) {
          const html = await res.text();
          const candidates = [
            ...html.matchAll(/href="(https:\/\/ww1\.asia2tv\.pw\/[^"]+)"/gi),
          ]
            .map((m) => m[1])
            .filter((u) => !/\/(?:category|tag|wp-|actor|page)\//i.test(u));
          const epHit = candidates.find((u) => {
            const dec = decodeURIComponent(u);
            return new RegExp(`(?:الحلقة|episode)-?0?${params.episode}(?:\\b|/|$)`, 'i').test(dec);
          });
          if (epHit) targetEpUrl = epHit;
        }
      } catch {
        // ignore
      }
    }
    const { mp4Url } = await extractAsia2TvServers(targetEpUrl);
    if (mp4Url) {
      return await resolveMp4DownloadPackage(mp4Url, 'https://ok.ru/');
    }
  }

  // 2. Primary global HLS extractor (supports Movies, Global Series & Anime via TMDB ID)
  if (!params.playId || params.playId <= 0) {
    throw new Error('STREAM_UNAVAILABLE');
  }

  const endpoint = params.isMovie
    ? `${UPSTREAM_PRIMARY}/movie/${params.playId}.json`
    : `${UPSTREAM_PRIMARY}/tv/${params.playId}/${params.season}/${params.episode}.json`;

  const metaRes = await fetchUpstream(endpoint, 10000, {
    Origin: UPSTREAM_REF.slice(0, -1),
    Referer: UPSTREAM_REF,
  });
  if (!metaRes.ok) {
    throw new Error('STREAM_UNAVAILABLE');
  }
  const meta = (await metaRes.json()) as UpstreamStreamPayload;
  const masterUrl = meta.stream?.hls || meta.stream?.original;
  if (!masterUrl || !isAllowedMediaUrl(masterUrl)) {
    throw new Error('STREAM_UNAVAILABLE');
  }

  const masterRes = await fetchUpstream(masterUrl, 10000, {
    Origin: UPSTREAM_REF.slice(0, -1),
    Referer: UPSTREAM_REF,
  });
  if (!masterRes.ok) {
    throw new Error('STREAM_UNAVAILABLE');
  }
  const masterText = await masterRes.text();

  let selectedVariant: ParsedVariant | null = null;
  let selectedAudio: ParsedAudio | null = null;
  let availableQualities: Array<{
    quality: VideoQuality;
    width: number;
    height: number;
    estimatedBytes: number;
  }> = [];

  const durationSecFromMeta = meta.duration_ms ? Math.round(meta.duration_ms / 1000) : 0;

  if (masterText.includes('#EXT-X-STREAM-INF')) {
    const { variants, audios } = parseMasterM3u8(masterText, masterUrl);
    if (variants.length === 0) throw new Error('STREAM_UNAVAILABLE');

    const sorted = [...variants].sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);
    const seenQ = new Set<VideoQuality>();
    const dedupedVariants: ParsedVariant[] = [];
    for (const v of sorted) {
      if (!seenQ.has(v.quality)) {
        seenQ.add(v.quality);
        dedupedVariants.push(v);
      }
    }

    availableQualities = dedupedVariants.map((v) => ({
      quality: v.quality,
      width: v.width,
      height: v.height,
      estimatedBytes:
        durationSecFromMeta > 0 ? Math.round((v.bandwidth * durationSecFromMeta) / 8) : 0,
    }));

    const desiredRank = QUALITY_RANK[params.quality];
    selectedVariant =
      dedupedVariants.find((v) => v.quality === params.quality) ||
      dedupedVariants.find((v) => QUALITY_RANK[v.quality] <= desiredRank) ||
      dedupedVariants[dedupedVariants.length - 1];

    if (audios.length > 0) {
      const groupAudios = selectedVariant.audioGroup
        ? audios.filter((a) => a.groupId === selectedVariant!.audioGroup)
        : audios;
      selectedAudio =
        groupAudios.find(
          (a) => a.isDefault && (a.lang === 'en' || a.lang === 'eng' || a.lang === 'und')
        ) ||
        groupAudios.find((a) => a.isDefault) ||
        groupAudios[0] ||
        null;
    }
  } else {
    const resStr = meta.quality?.resolution || '1920x1080';
    const [wRaw, hRaw] = resStr.split('x');
    const width = parseInt(wRaw || '1920', 10) || 1920;
    const height = parseInt(hRaw || '1080', 10) || 1080;
    const q = qualityFromHeight(height, width);
    const bps = (meta.quality?.total_bitrate_kbps || 2000) * 1000;
    selectedVariant = {
      quality: q,
      width,
      height,
      bandwidth: bps,
      codecs: 'avc1.640028,mp4a.40.2',
      audioGroup: null,
      url: masterUrl,
    };
    availableQualities = [
      {
        quality: q,
        width,
        height,
        estimatedBytes: durationSecFromMeta > 0 ? Math.round((bps * durationSecFromMeta) / 8) : 0,
      },
    ];
  }

  const [videoPlRes, audioPlRes, subtitles] = await Promise.all([
    fetchUpstream(selectedVariant.url, 10000, { Origin: UPSTREAM_REF.slice(0, -1), Referer: UPSTREAM_REF }),
    selectedAudio
      ? fetchUpstream(selectedAudio.url, 10000, { Origin: UPSTREAM_REF.slice(0, -1), Referer: UPSTREAM_REF })
      : Promise.resolve(null),
    fetchSubtitles(params.imdbId, params.isMovie, params.season, params.episode, meta.subtitles),
  ]);

  if (!videoPlRes.ok) {
    throw new Error('STREAM_UNAVAILABLE');
  }

  const videoRaw = await videoPlRes.text();
  const rewrittenVideo = rewriteMediaM3u8(videoRaw, selectedVariant.url, 'v');

  let rewrittenAudio: RewrittenMediaPlaylist | null = null;
  if (audioPlRes && audioPlRes.ok) {
    const audioRaw = await audioPlRes.text();
    rewrittenAudio = rewriteMediaM3u8(audioRaw, selectedAudio!.url, 'a');
  }

  const durationSec = Math.round(rewrittenVideo.durationSec || durationSecFromMeta || 0);
  const estimatedBytes =
    durationSec > 0 ? Math.round((selectedVariant.bandwidth * durationSec) / 8) : 0;

  const masterLines = ['#EXTM3U', '#EXT-X-VERSION:7', '#EXT-X-INDEPENDENT-SEGMENTS'];
  if (rewrittenAudio) {
    masterLines.push(
      `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="${selectedAudio?.name || 'Original'}",LANGUAGE="${selectedAudio?.lang || 'und'}",DEFAULT=YES,AUTOSELECT=YES,URI="audio.m3u8"`
    );
  }
  const audioAttr = rewrittenAudio ? ',AUDIO="audio"' : '';
  masterLines.push(
    `#EXT-X-STREAM-INF:BANDWIDTH=${selectedVariant.bandwidth},RESOLUTION=${selectedVariant.width}x${selectedVariant.height},CODECS="${selectedVariant.codecs}"${audioAttr}`,
    'video.m3u8'
  );

  const allRemoteFiles = [...rewrittenVideo.files, ...(rewrittenAudio?.files ?? [])];
  const prefixCache = new Map<string, string>();

  const files = allRemoteFiles.map((f) => {
    const u = new URL(f.remoteUrl);
    const dirBase = `${u.origin}${u.pathname.slice(0, u.pathname.lastIndexOf('/') + 1)}`;
    let pToken = prefixCache.get(dirBase);
    if (!pToken) {
      pToken = signPrefixToken(dirBase);
      prefixCache.set(dirBase, pToken);
    }
    const relPath = f.remoteUrl.slice(dirBase.length);
    return {
      key: f.key,
      url: `/api/media/seg?p=${encodeURIComponent(pToken)}&f=${encodeURIComponent(relPath)}`,
    };
  });

  return {
    packageType: 'hls' as const,
    availableQualities,
    resolvedQuality: selectedVariant.quality,
    resolution: `${selectedVariant.width}x${selectedVariant.height}`,
    durationSec,
    estimatedBytes,
    masterM3u8: masterLines.join('\n'),
    videoM3u8: rewrittenVideo.playlistText,
    audioM3u8: rewrittenAudio ? rewrittenAudio.playlistText : null,
    files,
    subtitles,
  };
}

/* ───────────────────────── Live Arabic & Global Portal Catalog Scrapers ───────────────────────── */

interface ServerMediaCard {
  uid: string;
  kind: 'series' | 'movie' | 'anime';
  isFeatureFilm: boolean;
  title: string;
  originalTitle?: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  year: string;
  rating: number | null;
  runtimeMinutes: number | null;
  genres: string[];
  imdbId?: string;
  playId?: number;
  elcinemaId?: string;
  arabicUrl?: string;
  regionTag: 'arabic' | 'asian' | 'turkish' | 'anime' | 'global';
  language?: string;
  popularity: number;
}

function parseMyseedCategoryHtml(
  html: string,
  kind: 'series' | 'movie',
  regionTag: 'arabic' | 'asian' | 'turkish' | 'global',
  genres: string[],
  language: string
): ServerMediaCard[] {
  const out: ServerMediaCard[] = [];
  const seen = new Set<string>();
  const regex =
    /<a[^>]+href="(https:\/\/m\.myseed\.tv\/[^"]+)"[^>]*title="([^"]+)"[\s\S]{0,650}?(?:data-src|src)="(https:\/\/m\.myseed\.tv\/wp-content\/uploads\/[^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const url = m[1];
    const rawTitle = m[2];
    const poster = m[3];
    if (url.includes('/category/') || poster.includes('150x150')) continue;
    const { title, year } = extractArabicCleanTitle(rawTitle);
    const dedupeKey = `${kind}:${title.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const slugHash = crypto.createHash('md5').update(url).digest('hex').slice(0, 10);
    out.push({
      uid: `ar-${kind === 'movie' ? 'm' : 's'}-${slugHash}`,
      kind,
      isFeatureFilm: kind === 'movie',
      title,
      overview:
        kind === 'movie'
          ? `فيلم ${regionTag === 'arabic' ? 'عربي' : 'مميز'} متاح للمشاهدة والتحميل المباشر بدون إعلانات.`
          : `مسلسل ${
              regionTag === 'arabic' ? 'عربي' : regionTag === 'asian' ? 'آسيوي مترجم' : 'درامي'
            } متاح بجميع حلقاته للمشاهدة والتحميل المباشر.`,
      poster,
      backdrop: poster,
      year: year || '2025',
      rating: 8.1,
      runtimeMinutes: kind === 'movie' ? 115 : 45,
      genres,
      arabicUrl: url,
      regionTag,
      language,
      popularity: 92 - out.length,
    });
    if (out.length >= 28) break;
  }
  return out;
}

function parseAsia2TvHtml(html: string): ServerMediaCard[] {
  const out: ServerMediaCard[] = [];
  const seen = new Set<string>();
  const regex =
    /<a[^>]+href="(https:\/\/ww1\.asia2tv\.pw\/[^"]+)"[^>]*title="([^"]+)"[\s\S]{0,650}?(?:data-src|src)="(https:\/\/ww1\.asia2tv\.pw\/wp-content\/uploads\/[^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const url = m[1];
    const rawTitle = decodeHtmlEntities(m[2]);
    const poster = m[3];
    if (url.includes('/category/') || url.includes('/genre/')) continue;
    const arOnly = rawTitle.replace(/[A-Za-z0-9:\-'?!.,/() ]+/g, ' ').replace(/\s+/g, ' ').trim();
    const enOnly = rawTitle.replace(/[\u0600-\u06FF]+/g, ' ').replace(/\s+/g, ' ').trim();
    const title = arOnly.length >= 3 ? arOnly : rawTitle;
    if (seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());

    const hash = crypto.createHash('md5').update(url).digest('hex').slice(0, 10);
    out.push({
      uid: `as-${hash}`,
      kind: 'series',
      isFeatureFilm: false,
      title: enOnly ? `${title}` : title,
      originalTitle: enOnly || undefined,
      overview: 'دراما آسيوية مترجمة للعربية بدقة عالية مع خوادم مشاهدة سريعة ومتعددة.',
      poster,
      backdrop: poster,
      year: '2026',
      rating: 8.4,
      runtimeMinutes: 60,
      genres: ['دراما', 'آسيوي', 'رومانسية'],
      arabicUrl: url,
      regionTag: 'asian',
      language: 'الكورية',
      popularity: 90 - out.length,
    });
    if (out.length >= 32) break;
  }
  return out;
}

function parseElcinemaCards(html: string, kindHint: 'series' | 'movie' = 'series'): ServerMediaCard[] {
  const out: ServerMediaCard[] = [];
  const seen = new Set<string>();
  const regex =
    /<a[^>]+href="(\/work\/(\d+)\/)"[^>]*>\s*<img[^>]+(?:data-src|src)="(https:\/\/[^"]+)"[\s\S]{0,360}?<a[^>]+href="\1"[^>]*>([^<]+)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const elcId = m[2];
    const poster = m[3];
    const title = decodeHtmlEntities(m[4]);
    if (!poster || poster.includes('blank_photos') || poster.includes('_75x75_')) continue;
    if (seen.has(elcId)) continue;
    seen.add(elcId);

    out.push({
      uid: `elc-${elcId}`,
      kind: kindHint,
      isFeatureFilm: kindHint === 'movie',
      title,
      overview: 'عمل عربي بارز موثّق بالبوستر والبيانات الرسمية عبر دليل السينما العربية.',
      poster,
      backdrop: poster,
      year: '2025',
      rating: 8.2,
      runtimeMinutes: kindHint === 'movie' ? 110 : 45,
      genres: kindHint === 'movie' ? ['عربي', 'دراما', 'سينما'] : ['عربي', 'دراما', 'رمضان'],
      elcinemaId: elcId,
      regionTag: 'arabic',
      language: 'العربية',
      popularity: 95 - out.length,
    });
    if (out.length >= 30) break;
  }
  return out;
}

function parseAnime4UpHtml(html: string): ServerMediaCard[] {
  const out: ServerMediaCard[] = [];
  const seen = new Set<string>();
  const cardRegex =
    /(?:data-image|data-src|src)="(https:\/\/animee4up\.com\/wp-content\/uploads\/[^"]+)"[^>]*>[\s\S]{0,350}?<a[^>]+href="(https:\/\/animee4up\.com\/(?:anime|episode)\/[^"]+)"[^>]*?(?:aria-label|title)="([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = cardRegex.exec(html)) !== null) {
    const poster = m[1];
    const url = m[2];
    const { title } = extractArabicCleanTitle(m[3]);
    if (!title || poster.includes('Anime4up-Icon')) continue;
    if (seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    const hash = crypto.createHash('md5').update(title).digest('hex').slice(0, 10);
    out.push({
      uid: `a4-${hash}`,
      kind: 'anime',
      isFeatureFilm: false,
      title,
      overview: 'أنمي حديث مترجم للعربية باحترافية وجودة عالية.',
      poster,
      backdrop: poster,
      year: '2026',
      rating: 8.5,
      runtimeMinutes: 24,
      genres: ['أنمي', 'أكشن', 'فانتازيا'],
      arabicUrl: url,
      regionTag: 'anime',
      language: 'اليابانية',
      popularity: 94 - out.length,
    });
    if (out.length >= 28) break;
  }
  return out;
}

async function fetchElcinemaDetail(elcId: string): Promise<{
  title?: string;
  overview?: string;
  poster?: string;
  genres: string[];
  year?: string;
  cast: Array<{ id: string; name: string; photo: string | null }>;
} | null> {
  if (!/^\d{3,10}$/.test(elcId)) return null;
  const cacheKey = `elc_detail:${elcId}`;
  const cached = getCached<ReturnType<typeof fetchElcinemaDetail> extends Promise<infer R> ? R : never>(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetchUpstream(`${ELCINEMA_BASE}/work/${elcId}/`, 7500);
    if (!res.ok) return null;
    const html = await res.text();
    const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i)?.[1] || '';
    const rawH1 = stripTags(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
    const title = rawH1.replace(/\(\d{4}\).*$/, '').trim() || ogTitle.split('-')[1]?.trim();
    const year = (rawH1.match(/\b(19\d{2}|20[0-2]\d)\b/) || ogTitle.match(/\b(19\d{2}|20[0-2]\d)\b/))?.[1];
    const poster = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1];

    // Extract synopsis paragraph
    const cleanBody = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
    const storyMatch =
      cleanBody.match(/<p[^>]*class="[^"]*text[^"]*"[^>]*>([\s\S]{30,800}?)<\/p>/i) ||
      cleanBody.match(/ملخص\s+القصة[\s\S]{0,120}?<p[^>]*>([\s\S]{30,800}?)<\/p>/i);
    const overview = storyMatch ? stripTags(storyMatch[1]) : undefined;

    const genres = [...cleanBody.matchAll(/href="\/index\/genre\/[^"]+"[^>]*>([^<]+)<\/a>/gi)]
      .map((g) => decodeHtmlEntities(g[1]))
      .slice(0, 4);

    // Extract cast portraits from elcinema person cards
    const cast: Array<{ id: string; name: string; photo: string | null }> = [];
    const seenPerson = new Set<string>();
    const castRegex =
      /href="(\/person\/(\d+)\/)"[^>]*>\s*<img[^>]+(?:data-src|src)="(https:\/\/[^"]+)"[\s\S]{0,200}?<a[^>]+href="\1"[^>]*>([^<]+)<\/a>/gi;
    let cm: RegExpExecArray | null;
    while ((cm = castRegex.exec(cleanBody)) !== null) {
      const pid = cm[2];
      const photo = cm[3].includes('blank_photos') ? null : cm[3];
      const name = decodeHtmlEntities(cm[4]);
      if (!name || seenPerson.has(pid)) continue;
      seenPerson.add(pid);
      cast.push({ id: `elc-p-${pid}`, name, photo });
      if (cast.length >= 12) break;
    }

    const data = { title, overview, poster, genres, year, cast };
    setCached(cacheKey, data);
    return data;
  } catch {
    return null;
  }
}

/* ───────────────────────── Server Startup & Routes ───────────────────────── */

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. SSRF-safe Poster/Artwork Image Proxy (solves mobile ISP / hotlink blocks on Metahub, Elcinema, etc.)
  app.get('/api/img', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.u === 'string' ? req.query.u.trim() : '';
    const parsed = isAllowedMediaUrl(rawUrl);
    if (!parsed) {
      res.status(403).end();
      return;
    }
    try {
      const referer =
        parsed.hostname.includes('elcinema') ? `${ELCINEMA_BASE}/` :
        parsed.hostname.includes('myseed') ? `${ARABSEED_BASE}/` :
        parsed.hostname.includes('asia2tv') ? `${ASIA2TV_BASE}/` :
        parsed.hostname.includes('animee4up') ? `${ANIME4UP_BASE}/` : undefined;
      const upstream = await fetch(parsed.href, {
        signal: AbortSignal.timeout(8000),
        headers: {
          'User-Agent': UPSTREAM_UA,
          ...(referer ? { Referer: referer } : {}),
        },
      });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const ct = upstream.headers.get('content-type') || 'image/jpeg';
      if (!ct.startsWith('image/')) {
        res.status(415).end();
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      res.send(buf);
    } catch {
      res.status(504).end();
    }
  });

  // 2. Reliable Server-Aggregated Movies Catalog (Cinemeta + Alt + YTS + Arabic Movies from Myseed/Elcinema)
  app.get('/api/catalog/movies', async (_req: Request, res: Response) => {
    const cacheKey = 'cat:movies';
    const hit = getCached<unknown>(cacheKey, 15 * 60 * 1000);
    if (hit) {
      res.json(hit);
      return;
    }

    const [cm1, cm2, yts, msMv] = await Promise.allSettled([
      fetchUpstream(CINEMETA_MOVIES, 7000).then((r) => (r.ok ? r.json() : null)),
      fetchUpstream(CINEMETA_MOVIES_ALT, 7000).then((r) => (r.ok ? r.json() : null)),
      fetchUpstream(YTS_MOVIES, 7000).then((r) => (r.ok ? r.json() : null)),
      fetchUpstream(`${ARABSEED_BASE}/category/arabic-movies/`, 8000).then((r) => (r.ok ? r.text() : '')),
    ]);

    const metasRaw: Array<{
      id?: string;
      imdb_id?: string;
      moviedb_id?: number;
      name?: string;
      description?: string;
      poster?: string;
      background?: string;
      logo?: string;
      imdbRating?: string;
      runtime?: string;
      year?: string;
      releaseInfo?: string;
      genres?: string[];
      popularity?: number;
    }> = [
      ...(cm1.status === 'fulfilled' && cm1.value?.metas ? cm1.value.metas : []),
      ...(cm2.status === 'fulfilled' && cm2.value?.metas ? cm2.value.metas : []),
    ];

    const ytsMovies: Array<{
      id: number;
      imdb_code?: string;
      title?: string;
      year?: number;
      rating?: number;
      runtime?: number;
      genres?: string[];
      summary?: string;
      large_cover_image?: string;
      medium_cover_image?: string;
      background_image_original?: string;
    }> = yts.status === 'fulfilled' && yts.value?.data?.movies ? yts.value.data.movies : [];

    const arabicMovies =
      msMv.status === 'fulfilled' && msMv.value
        ? parseMyseedCategoryHtml(msMv.value, 'movie', 'arabic', ['عربي', 'دراما', 'أفلام عربية'], 'العربية')
        : [];

    const payload = {
      metas: metasRaw.slice(0, 90),
      yts: ytsMovies,
      arabicMovies,
    };
    setCached(cacheKey, payload);
    res.json(payload);
  });

  // 3. Arabic Series & Movies Catalog (elcinema.com + ArabSeed Ramadan & Arabic Works)
  app.get('/api/catalog/arabic', async (_req: Request, res: Response) => {
    const cacheKey = 'cat:arabic';
    const hit = getCached<ServerMediaCard[]>(cacheKey, 15 * 60 * 1000);
    if (hit) {
      res.json({ items: hit });
      return;
    }

    const [elcHome, elcTv, msSeries, msRamadan, msMovies] = await Promise.allSettled([
      fetchUpstream(`${ELCINEMA_BASE}/`, 8000).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(`${ELCINEMA_BASE}/tvsummary/`, 8000).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(`${ARABSEED_BASE}/category/arabic-series/`, 8000).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(
        `${ARABSEED_BASE}/category/%d9%85%d8%b3%d9%84%d8%b3%d9%84%d8%a7%d8%aa-%d8%b1%d9%85%d8%b6%d8%a7%d9%86/`,
        8000
      ).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(`${ARABSEED_BASE}/category/arabic-movies/`, 8000).then((r) => (r.ok ? r.text() : '')),
    ]);

    const rawItems: ServerMediaCard[] = [
      ...(msSeries.status === 'fulfilled' && msSeries.value
        ? parseMyseedCategoryHtml(msSeries.value, 'series', 'arabic', ['مسلسلات عربية', 'دراما'], 'العربية')
        : []),
      ...(msRamadan.status === 'fulfilled' && msRamadan.value
        ? parseMyseedCategoryHtml(msRamadan.value, 'series', 'arabic', ['رمضان', 'مسلسلات عربية', 'دراما'], 'العربية')
        : []),
      ...(msMovies.status === 'fulfilled' && msMovies.value
        ? parseMyseedCategoryHtml(msMovies.value, 'movie', 'arabic', ['أفلام عربية', 'دراما'], 'العربية')
        : []),
      ...(elcHome.status === 'fulfilled' && elcHome.value
        ? parseElcinemaCards(elcHome.value, 'series')
        : []),
      ...(elcTv.status === 'fulfilled' && elcTv.value
        ? parseElcinemaCards(elcTv.value, 'series')
        : []),
    ];

    const seen = new Set<string>();
    const items: ServerMediaCard[] = [];
    for (const item of rawItems) {
      const k = `${item.kind}:${item.title.toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      items.push(item);
    }

    setCached(cacheKey, items);
    res.json({ items });
  });

  // 4. Asian & Korean & Turkish Drama Catalog (Asia2Tv + ArabSeed Korean/Turkish)
  app.get('/api/catalog/asian', async (_req: Request, res: Response) => {
    const cacheKey = 'cat:asian';
    const hit = getCached<ServerMediaCard[]>(cacheKey, 15 * 60 * 1000);
    if (hit) {
      res.json({ items: hit });
      return;
    }

    const [a2Kor, a2Asia, msKor, msTurk] = await Promise.allSettled([
      fetchUpstream(`${ASIA2TV_BASE}/category/asian-drama/korean/`, 8000).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(`${ASIA2TV_BASE}/category/asian-drama/`, 8000).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(
        `${ARABSEED_BASE}/category/%d9%85%d8%b3%d9%84%d8%b3%d9%84%d8%a7%d8%aa-%d9%83%d9%88%d8%b1%d9%8a%d9%87/`,
        8000
      ).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(`${ARABSEED_BASE}/category/turkish-series/`, 8000).then((r) => (r.ok ? r.text() : '')),
    ]);

    const rawItems: ServerMediaCard[] = [
      ...(a2Kor.status === 'fulfilled' && a2Kor.value ? parseAsia2TvHtml(a2Kor.value) : []),
      ...(a2Asia.status === 'fulfilled' && a2Asia.value ? parseAsia2TvHtml(a2Asia.value) : []),
      ...(msKor.status === 'fulfilled' && msKor.value
        ? parseMyseedCategoryHtml(msKor.value, 'series', 'asian', ['آسيوي', 'كوري', 'دراما'], 'الكورية')
        : []),
      ...(msTurk.status === 'fulfilled' && msTurk.value
        ? parseMyseedCategoryHtml(msTurk.value, 'series', 'turkish', ['تركي', 'دراما'], 'التركية')
        : []),
    ];

    const seen = new Set<string>();
    const items: ServerMediaCard[] = [];
    for (const item of rawItems) {
      const k = item.title.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      items.push(item);
    }

    setCached(cacheKey, items);
    res.json({ items });
  });

  // 5. Arabic Anime & Modern Kitsu Mappings
  app.get('/api/catalog/anime', async (_req: Request, res: Response) => {
    const cacheKey = 'cat:anime';
    const hit = getCached<unknown>(cacheKey, 15 * 60 * 1000);
    if (hit) {
      res.json(hit);
      return;
    }

    const [a4Res, kitsuRes] = await Promise.allSettled([
      fetchUpstream(`${ANIME4UP_BASE}/`, 8000).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(KITSU_ANIME, 7000).then((r) => (r.ok ? r.json() : null)),
    ]);

    const arabicAnime =
      a4Res.status === 'fulfilled' && a4Res.value ? parseAnime4UpHtml(a4Res.value) : [];
    const kitsuMetas =
      kitsuRes.status === 'fulfilled' && kitsuRes.value?.metas ? kitsuRes.value.metas : [];

    const payload = { arabicAnime, kitsuMetas };
    setCached(cacheKey, payload);
    res.json(payload);
  });

  // 6. Arabic Portal Unified Search (elcinema.com + ArabSeed + Asia2Tv)
  app.get('/api/search', async (req: Request, res: Response) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!rawQ || rawQ.length < 2 || rawQ.length > 80) {
      res.json({ items: [] });
      return;
    }
    const cacheKey = `search:${rawQ.toLowerCase()}`;
    const hit = getCached<ServerMediaCard[]>(cacheKey, 10 * 60 * 1000);
    if (hit) {
      res.json({ items: hit });
      return;
    }

    const encoded = encodeURIComponent(rawQ);
    const [elcRes, msRes, a2Res] = await Promise.allSettled([
      fetchUpstream(`${ELCINEMA_BASE}/search/?q=${encoded}`, 7000).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(`${ARABSEED_BASE}/?s=${encoded}`, 7500).then((r) => (r.ok ? r.text() : '')),
      fetchUpstream(`${ASIA2TV_BASE}/?s=${encoded}`, 7500).then((r) => (r.ok ? r.text() : '')),
    ]);

    const rawItems: ServerMediaCard[] = [
      ...(msRes.status === 'fulfilled' && msRes.value
        ? parseMyseedCategoryHtml(msRes.value, 'series', 'arabic', ['عربي', 'دراما'], 'العربية')
        : []),
      ...(elcRes.status === 'fulfilled' && elcRes.value
        ? parseElcinemaCards(elcRes.value, 'series')
        : []),
      ...(a2Res.status === 'fulfilled' && a2Res.value ? parseAsia2TvHtml(a2Res.value) : []),
    ];

    const seen = new Set<string>();
    const items: ServerMediaCard[] = [];
    for (const item of rawItems) {
      const k = item.title.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      items.push(item);
    }

    setCached(cacheKey, items);
    res.json({ items });
  });

  // 7. Arabic / Asian / Elcinema Detail + Episodes + Stream Links
  app.get('/api/detail/arabic', async (req: Request, res: Response) => {
    const arabicUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const elcId = typeof req.query.elcId === 'string' ? req.query.elcId.trim() : '';
    const titleHint = typeof req.query.title === 'string' ? req.query.title.trim() : '';

    if (arabicUrl && !isAllowedMediaUrl(arabicUrl)) {
      res.status(403).json({ error: 'FORBIDDEN_URL' });
      return;
    }

    const episodes: Array<{
      id: string;
      season: number;
      number: number;
      title: string;
      arabicEpisodeUrl: string;
    }> = [];
    let resolvedUrl = arabicUrl;
    let resolvedElcId = elcId;

    // Auto-match ArabSeed playable link when browsing an Elcinema-only card
    if (!resolvedUrl && titleHint) {
      try {
        const sHtml = await fetchUpstream(`${ARABSEED_BASE}/?s=${encodeURIComponent(titleHint)}`, 7000).then((r) =>
          r.ok ? r.text() : ''
        );
        const cards = parseMyseedCategoryHtml(sHtml, 'series', 'arabic', ['عربي'], 'العربية');
        if (cards[0]?.arabicUrl) resolvedUrl = cards[0].arabicUrl;
      } catch {
        // ignore
      }
    }

    // Auto-match Elcinema Arabic synopsis/cast/poster if not set
    if (!resolvedElcId && titleHint) {
      try {
        const eHtml = await fetchUpstream(`${ELCINEMA_BASE}/search/?q=${encodeURIComponent(titleHint)}`, 6500).then(
          (r) => (r.ok ? r.text() : '')
        );
        const match = eHtml.match(/href="\/work\/(\d+)\/"/);
        if (match?.[1]) resolvedElcId = match[1];
      } catch {
        // ignore
      }
    }

    const [elcDetail, pageHtml] = await Promise.all([
      resolvedElcId ? fetchElcinemaDetail(resolvedElcId) : Promise.resolve(null),
      resolvedUrl && isAllowedMediaUrl(resolvedUrl)
        ? fetchUpstream(resolvedUrl, 8000).then((r) => (r.ok ? r.text() : '')).catch(() => '')
        : Promise.resolve(''),
    ]);

    if (pageHtml && resolvedUrl) {
      if (resolvedUrl.startsWith(ASIA2TV_BASE)) {
        const epRegex = new RegExp(
          `href="(https://ww1\\.asia2tv\\.pw/[^"]*(?:%d8%ad%d9%84%d9%82%d8%a9|الحلقة|episode)[^"]*)"`,
          'gi'
        );
        const found = [...new Set([...pageHtml.matchAll(epRegex)].map((m) => m[1]))].filter(
          (u) => !/\/(?:category|tag|wp-|actor|page)\//i.test(u)
        );
        found.forEach((epUrl, idx) => {
          const numMatch = decodeURIComponent(epUrl).match(/(?:الحلقة|episode)-?(\d+)/i);
          const num = numMatch ? Number(numMatch[1]) : idx + 1;
          episodes.push({
            id: `as-ep-${num}-${idx}`,
            season: 1,
            number: num,
            title: `الحلقة ${num}`,
            arabicEpisodeUrl: epUrl,
          });
        });
      } else if (resolvedUrl.startsWith(ARABSEED_BASE)) {
        const epRegex = /href="(https:\/\/m\.myseed\.tv\/[^"]*(?:eps?\d+|%d8%a7%d9%84%d8%ad%d9%84%d9%82%d8%a9-\d+)[^"]*)"/gi;
        const found = [...new Set([...pageHtml.matchAll(epRegex)].map((m) => m[1]))];
        found.forEach((epUrl, idx) => {
          const decoded = decodeURIComponent(epUrl);
          const sMatch = decoded.match(/-s(\d+)-/i);
          const eMatch = decoded.match(/(?:eps?|الحلقة-)(\d+)/i);
          const season = sMatch ? Number(sMatch[1]) : 1;
          const num = eMatch ? Number(eMatch[1]) : idx + 1;
          episodes.push({
            id: `ar-ep-${season}-${num}-${idx}`,
            season,
            number: num,
            title: `الحلقة ${num}`,
            arabicEpisodeUrl: epUrl,
          });
        });
      } else if (resolvedUrl.startsWith(ANIME4UP_BASE)) {
        const epRegex = /href="(https:\/\/animee4up\.com\/episode\/[^"]+)"/gi;
        const found = [...new Set([...pageHtml.matchAll(epRegex)].map((m) => m[1]))];
        if (found.length > 0) {
          found.slice(0, 60).forEach((epUrl, idx) => {
            const decoded = decodeURIComponent(epUrl);
            const numMatch = decoded.match(/(?:الحلقة-|episode-)(\d+)/i);
            const num = numMatch ? Number(numMatch[1]) : idx + 1;
            episodes.push({
              id: `a4-ep-${num}-${idx}`,
              season: 1,
              number: num,
              title: `الحلقة ${num}`,
              arabicEpisodeUrl: epUrl,
            });
          });
        } else {
          episodes.push({
            id: 'a4-ep-1',
            season: 1,
            number: 1,
            title: 'الحلقة المتاحة',
            arabicEpisodeUrl: resolvedUrl,
          });
        }
      }
    }

    // Deduplicate & sort episodes
    const epSeen = new Set<string>();
    const uniqueEps = episodes
      .filter((e) => {
        const k = `${e.season}:${e.number}`;
        if (epSeen.has(k)) return false;
        epSeen.add(k);
        return true;
      })
      .sort((a, b) => a.season - b.season || a.number - b.number);

    res.json({
      elcinema: elcDetail,
      resolvedUrl: resolvedUrl || undefined,
      episodes: uniqueEps,
    });
  });

  // 8. Arabic Direct MP4 & Embed Servers Resolver
  app.get('/api/streams/arabic', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const parsed = isAllowedMediaUrl(rawUrl);
    if (!parsed) {
      res.status(403).json({ error: 'FORBIDDEN_URL' });
      return;
    }
    try {
      if (parsed.href.startsWith(ARABSEED_BASE)) {
        const { servers } = await extractMyseedDirectAndServers(parsed.href);
        res.json({ servers });
        return;
      }
      if (parsed.href.startsWith(ASIA2TV_BASE)) {
        const { servers } = await extractAsia2TvServers(parsed.href);
        res.json({ servers });
        return;
      }
      res.json({ servers: [] });
    } catch {
      res.json({ servers: [] });
    }
  });

  // 9. Modern Arabic & English Subtitles API (for online & offline playback, including modern Anime!)
  app.get('/api/subtitles', async (req: Request, res: Response) => {
    const imdbId = typeof req.query.imdbId === 'string' ? req.query.imdbId.trim() : '';
    const isMovie = req.query.isMovie === '1' || req.query.isMovie === 'true';
    const season = Number(req.query.season || 1) || 1;
    const episode = Number(req.query.episode || 1) || 1;

    if (!/^tt\d{4,12}$/.test(imdbId)) {
      res.json({ subtitles: [] });
      return;
    }

    const cacheKey = `subs:${imdbId}:${isMovie ? 'm' : `s${season}e${episode}`}`;
    const hit = getCached<Array<{ lang: string; label: string; vtt: string }>>(cacheKey, 60 * 60 * 1000);
    if (hit) {
      res.json({ subtitles: hit });
      return;
    }

    const subtitles = await fetchSubtitles(imdbId, isMovie, season, episode, []);
    setCached(cacheKey, subtitles);
    res.json({ subtitles });
  });

  // 10. Resolve a movie, series episode, anime, or Arabic show into an anonymized offline-ready package (HLS or Range-MP4)
  app.post('/api/media/resolve', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'INVALID_REQUEST' });
      return;
    }

    const playId = body.playId !== undefined ? Number(body.playId) : 0;
    const isMovie = Boolean(body.isMovie);
    const season = body.season !== undefined ? Number(body.season) : 1;
    const episode = body.episode !== undefined ? Number(body.episode) : 1;
    const qualityRaw = String(body.quality || '1080p') as VideoQuality;
    const imdbId =
      typeof body.imdbId === 'string' && /^tt\d{4,12}$/.test(body.imdbId.trim())
        ? body.imdbId.trim()
        : undefined;
    const arabicUrl =
      typeof body.arabicUrl === 'string' && isAllowedMediaUrl(body.arabicUrl.trim())
        ? body.arabicUrl.trim()
        : undefined;

    if (
      (!arabicUrl && (!Number.isInteger(playId) || playId <= 0 || playId > 99_999_999)) ||
      !Number.isInteger(season) ||
      season <= 0 ||
      season > 500 ||
      !Number.isInteger(episode) ||
      episode <= 0 ||
      episode > 5000 ||
      !VALID_QUALITIES.includes(qualityRaw)
    ) {
      res.status(400).json({ error: 'INVALID_PARAMETERS' });
      return;
    }

    try {
      const pkg = await resolveDownloadPackage({
        playId: playId > 0 ? playId : undefined,
        isMovie,
        season,
        episode,
        quality: qualityRaw,
        imdbId,
        arabicUrl,
      });
      res.json(pkg);
    } catch {
      res.status(404).json({ error: 'STREAM_UNAVAILABLE' });
    }
  });

  // 11. Fetch an MP4 Range chunk (or stream full MP4 cleanly for direct Arabic video playback & downloads)
  app.get('/api/media/mp4', async (req: Request, res: Response) => {
    const token = typeof req.query.t === 'string' ? req.query.t : '';
    const verified = verifyPrefixToken(token);
    if (!verified) {
      res.status(403).end();
      return;
    }
    const targetUrl = isAllowedMediaUrl(verified.b);
    if (!targetUrl) {
      res.status(403).end();
      return;
    }

    const qStart = req.query.s !== undefined ? Number(req.query.s) : null;
    const qEnd = req.query.e !== undefined ? Number(req.query.e) : null;
    const clientRange = req.headers.range;

    let rangeHeader: string | undefined;
    if (qStart !== null && qEnd !== null && Number.isInteger(qStart) && Number.isInteger(qEnd) && qStart >= 0 && qEnd >= qStart) {
      rangeHeader = `bytes=${qStart}-${qEnd}`;
    } else if (typeof clientRange === 'string' && /^bytes=\d+-\d*$/.test(clientRange)) {
      rangeHeader = clientRange;
    }

    try {
      const upstream = await fetch(targetUrl.href, {
        signal: AbortSignal.timeout(45000),
        headers: {
          'User-Agent': UPSTREAM_UA,
          ...(verified.r ? { Referer: verified.r } : {}),
          ...(rangeHeader ? { Range: rangeHeader } : {}),
        },
      });
      if (!upstream.ok && upstream.status !== 206) {
        res.status(502).end();
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
      const cr = upstream.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);
      const cl = upstream.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      res.setHeader('Cache-Control', 'private, max-age=3600');

      // For bounded offline chunks (?s=&e=), send crisp buffer; for streaming playback, pipe immediately
      if (qStart !== null && qEnd !== null) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.setHeader('Content-Length', String(buf.byteLength));
        res.send(buf);
      } else if (upstream.body) {
        const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeReadableStream<Uint8Array>);
        req.on('close', () => nodeStream.destroy());
        nodeStream.pipe(res);
      } else {
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.send(buf);
      }
    } catch {
      if (!res.headersSent) res.status(504).end();
    }
  });

  // 12. Fetch a single HLS segment through signed prefix verification + SSRF guard
  app.get('/api/media/seg', async (req: Request, res: Response) => {
    const pToken = typeof req.query.p === 'string' ? req.query.p : '';
    const relPath = typeof req.query.f === 'string' ? req.query.f : '';

    const verified = verifyPrefixToken(pToken);
    if (!verified || !relPath || relPath.length > 512) {
      res.status(403).end();
      return;
    }

    if (
      relPath.startsWith('/') ||
      relPath.startsWith('\\') ||
      relPath.includes('..') ||
      /^[a-zA-Z]+:/.test(relPath)
    ) {
      res.status(400).end();
      return;
    }

    let targetUrl: URL | null = null;
    try {
      const baseParsed = new URL(verified.b);
      const joined = new URL(relPath, baseParsed);
      if (joined.origin !== baseParsed.origin || !joined.pathname.startsWith(baseParsed.pathname)) {
        res.status(403).end();
        return;
      }
      targetUrl = isAllowedMediaUrl(joined.href);
    } catch {
      res.status(400).end();
      return;
    }

    if (!targetUrl) {
      res.status(403).end();
      return;
    }

    try {
      const upstream = await fetchUpstream(targetUrl.href, 20000, {
        Origin: UPSTREAM_REF.slice(0, -1),
        Referer: UPSTREAM_REF,
      });
      if (!upstream.ok) {
        res.status(upstream.status === 404 ? 404 : 502).end();
        return;
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Length', String(buf.byteLength));
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.send(buf);
    } catch {
      res.status(504).end();
    }
  });

  // 13. Direct Browser/Device Downloads (streams straight to user's device via Content-Disposition: attachment)
  const HAS_FFMPEG = fs.existsSync('/usr/bin/ffmpeg') || fs.existsSync('/usr/local/bin/ffmpeg');
  const FFMPEG_BIN = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';

  interface PreparedDownload {
    id: string;
    createdAt: number;
    kind: 'mp4' | 'hls';
    filename: string;
    quality: VideoQuality;
    estimatedBytes: number;
    // Direct MP4
    mp4Url?: string;
    referer?: string;
    // HLS remux
    videoPlaylist?: string;
    audioPlaylist?: string | null;
    videoSegUrls?: string[];
  }

  const preparedDownloads = new Map<string, PreparedDownload>();
  const DOWNLOAD_TTL_MS = 30 * 60 * 1000;

  function prunePreparedDownloads() {
    const now = Date.now();
    for (const [k, v] of preparedDownloads.entries()) {
      if (now - v.createdAt > DOWNLOAD_TTL_MS) {
        preparedDownloads.delete(k);
      }
    }
    if (preparedDownloads.size > 120) {
      const oldest = [...preparedDownloads.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt);
      for (let i = 0; i < oldest.length - 100; i++) {
        preparedDownloads.delete(oldest[i][0]);
      }
    }
  }

  function sanitizeDownloadFilename(rawTitle: string, ext: string): string {
    const cleaned = rawTitle
      .replace(/[\r\n\t/\\:*?"<>|]+/g, ' ')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 96);
    const base = cleaned || 'cinezo-video';
    const safeExt = ext === 'ts' ? 'ts' : 'mp4';
    return `${base}.${safeExt}`;
  }

  function buildContentDisposition(filename: string): string {
    const asciiFallback =
      filename
        .replace(/[^\x20-\x7E]/g, '')
        .replace(/["\\;]/g, '')
        .trim() || 'cinezo-video.mp4';
    const finalAscii = asciiFallback.startsWith('.') ? `cinezo-video${asciiFallback}` : asciiFallback;
    return `attachment; filename="${finalAscii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
  }

  function rewriteM3u8ForLoopback(
    rawText: string,
    baseUrl: string
  ): { playlist: string; segUrls: string[] } {
    const prefixCache = new Map<string, string>();
    const segUrls: string[] = [];

    const toLoopbackSeg = (absUrl: string): string => {
      const u = new URL(absUrl);
      const dirBase = `${u.origin}${u.pathname.slice(0, u.pathname.lastIndexOf('/') + 1)}`;
      let pToken = prefixCache.get(dirBase);
      if (!pToken) {
        pToken = signPrefixToken(dirBase, 2 * 60 * 60 * 1000);
        prefixCache.set(dirBase, pToken);
      }
      const relPath = absUrl.slice(dirBase.length);
      return `http://127.0.0.1:${PORT}/api/media/seg?p=${encodeURIComponent(pToken)}&f=${encodeURIComponent(relPath)}`;
    };

    const lines = rawText.split(/\r?\n/);
    const out: string[] = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('#EXT-X-MAP:') || line.startsWith('#EXT-X-KEY:')) {
        const replaced = line.replace(/URI="([^"]+)"/i, (full, uriVal: string) => {
          try {
            const abs = new URL(uriVal, baseUrl).href;
            if (!isAllowedMediaUrl(abs)) return full;
            return `URI="${toLoopbackSeg(abs)}"`;
          } catch {
            return full;
          }
        });
        out.push(replaced);
        continue;
      }
      if (line.startsWith('#')) {
        out.push(line);
        continue;
      }
      try {
        const abs = new URL(line, baseUrl).href;
        if (!isAllowedMediaUrl(abs)) continue;
        segUrls.push(abs);
        out.push(toLoopbackSeg(abs));
      } catch {
        // skip invalid uri
      }
    }
    return { playlist: out.join('\n'), segUrls };
  }

  app.post('/api/media/prepare-download', async (req: Request, res: Response) => {
    prunePreparedDownloads();
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'INVALID_REQUEST' });
      return;
    }

    const rawTitle = typeof body.title === 'string' ? body.title.trim() : 'Cinezo Video';
    const playId = body.playId !== undefined ? Number(body.playId) : 0;
    const isMovie = Boolean(body.isMovie);
    const season = body.season !== undefined ? Number(body.season) : 1;
    const episode = body.episode !== undefined ? Number(body.episode) : 1;
    const qualityRaw = String(body.quality || '1080p') as VideoQuality;
    const arabicUrl =
      typeof body.arabicUrl === 'string' && isAllowedMediaUrl(body.arabicUrl.trim())
        ? body.arabicUrl.trim()
        : undefined;

    if (
      (!arabicUrl && (!Number.isInteger(playId) || playId <= 0 || playId > 99_999_999)) ||
      !Number.isInteger(season) ||
      season <= 0 ||
      season > 500 ||
      !Number.isInteger(episode) ||
      episode <= 0 ||
      episode > 5000 ||
      !VALID_QUALITIES.includes(qualityRaw)
    ) {
      res.status(400).json({ error: 'INVALID_PARAMETERS' });
      return;
    }

    const suffix = isMovie
      ? ` ${qualityRaw}`
      : ` S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')} ${qualityRaw}`;

    try {
      // A. Direct ad-free MP4 from ArabSeed / Asia2Tv
      if (arabicUrl && arabicUrl.startsWith(ARABSEED_BASE)) {
        let targetEpUrl = arabicUrl;
        if (!isMovie && episode >= 1) {
          try {
            const pageRes = await fetchUpstream(arabicUrl, 8000, { Referer: `${ARABSEED_BASE}/` });
            if (pageRes.ok) {
              const html = await pageRes.text();
              const epRegex = new RegExp(
                `href="(https://m\\.myseed\\.tv/[^"]*(?:eps?${episode}|%d8%a7%d9%84%d8%ad%d9%84%d9%82%d8%a9-${episode})[^"]*)"`,
                'i'
              );
              const foundEp = html.match(epRegex)?.[1];
              if (foundEp) targetEpUrl = foundEp;
            }
          } catch {
            // fallback to supplied url
          }
        }
        const { mp4Url } = await extractMyseedDirectAndServers(targetEpUrl);
        if (mp4Url && isAllowedMediaUrl(mp4Url)) {
          const id = crypto.randomBytes(14).toString('hex');
          const filename = sanitizeDownloadFilename(`${rawTitle}${suffix}`, 'mp4');
          preparedDownloads.set(id, {
            id,
            createdAt: Date.now(),
            kind: 'mp4',
            filename,
            quality: qualityRaw,
            estimatedBytes: 0,
            mp4Url,
            referer: 'https://d.myseed.tv/',
          });
          res.json({ id, url: `/api/media/file/${id}`, filename, format: 'mp4', estimatedBytes: 0 });
          return;
        }
      }

      if (arabicUrl && arabicUrl.startsWith(ASIA2TV_BASE)) {
        let targetEpUrl = arabicUrl;
        if (!isMovie && episode >= 1 && !decodeURIComponent(targetEpUrl).includes('الحلقة')) {
          try {
            const pageRes = await fetchUpstream(arabicUrl, 8000, { Referer: `${ASIA2TV_BASE}/` });
            if (pageRes.ok) {
              const html = await pageRes.text();
              const candidates = [...html.matchAll(/href="(https:\/\/ww1\.asia2tv\.pw\/[^"]+)"/gi)]
                .map((m) => m[1])
                .filter((u) => !/\/(?:category|tag|wp-|actor|page)\//i.test(u));
              const epHit = candidates.find((u) => {
                const dec = decodeURIComponent(u);
                return new RegExp(`(?:الحلقة|episode)-?0?${episode}(?:\\b|/|$)`, 'i').test(dec);
              });
              if (epHit) targetEpUrl = epHit;
            }
          } catch {
            // ignore
          }
        }
        const { mp4Url } = await extractAsia2TvServers(targetEpUrl);
        if (mp4Url && isAllowedMediaUrl(mp4Url)) {
          const id = crypto.randomBytes(14).toString('hex');
          const filename = sanitizeDownloadFilename(`${rawTitle}${suffix}`, 'mp4');
          preparedDownloads.set(id, {
            id,
            createdAt: Date.now(),
            kind: 'mp4',
            filename,
            quality: qualityRaw,
            estimatedBytes: 0,
            mp4Url,
            referer: 'https://ok.ru/',
          });
          res.json({ id, url: `/api/media/file/${id}`, filename, format: 'mp4', estimatedBytes: 0 });
          return;
        }
      }

      // B. Global HLS -> stream directly as MP4 (remuxed via ffmpeg) or TS fallback
      if (!playId || playId <= 0) {
        res.status(404).json({ error: 'STREAM_UNAVAILABLE' });
        return;
      }

      const endpoint = isMovie
        ? `${UPSTREAM_PRIMARY}/movie/${playId}.json`
        : `${UPSTREAM_PRIMARY}/tv/${playId}/${season}/${episode}.json`;
      const metaRes = await fetchUpstream(endpoint, 10000, {
        Origin: UPSTREAM_REF.slice(0, -1),
        Referer: UPSTREAM_REF,
      });
      if (!metaRes.ok) {
        res.status(404).json({ error: 'STREAM_UNAVAILABLE' });
        return;
      }
      const meta = (await metaRes.json()) as UpstreamStreamPayload;
      const masterUrl = meta.stream?.hls || meta.stream?.original;
      if (!masterUrl || !isAllowedMediaUrl(masterUrl)) {
        res.status(404).json({ error: 'STREAM_UNAVAILABLE' });
        return;
      }

      const masterRes = await fetchUpstream(masterUrl, 10000, {
        Origin: UPSTREAM_REF.slice(0, -1),
        Referer: UPSTREAM_REF,
      });
      if (!masterRes.ok) {
        res.status(404).json({ error: 'STREAM_UNAVAILABLE' });
        return;
      }
      const masterText = await masterRes.text();

      let selectedVariantUrl = masterUrl;
      let selectedAudioUrl: string | null = null;
      let resolvedQuality: VideoQuality = qualityRaw;
      let bandwidth = (meta.quality?.total_bitrate_kbps || 2000) * 1000;
      const durationSecFromMeta = meta.duration_ms ? Math.round(meta.duration_ms / 1000) : 0;

      if (masterText.includes('#EXT-X-STREAM-INF')) {
        const { variants, audios } = parseMasterM3u8(masterText, masterUrl);
        if (variants.length === 0) {
          res.status(404).json({ error: 'STREAM_UNAVAILABLE' });
          return;
        }
        const sorted = [...variants].sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);
        const deduped: ParsedVariant[] = [];
        const seenQ = new Set<VideoQuality>();
        for (const v of sorted) {
          if (!seenQ.has(v.quality)) {
            seenQ.add(v.quality);
            deduped.push(v);
          }
        }
        const desiredRank = QUALITY_RANK[qualityRaw];
        const chosen =
          deduped.find((v) => v.quality === qualityRaw) ||
          deduped.find((v) => QUALITY_RANK[v.quality] <= desiredRank) ||
          deduped[deduped.length - 1];
        selectedVariantUrl = chosen.url;
        resolvedQuality = chosen.quality;
        bandwidth = chosen.bandwidth;

        if (audios.length > 0) {
          const groupAudios = chosen.audioGroup
            ? audios.filter((a) => a.groupId === chosen.audioGroup)
            : audios;
          const pickedAudio =
            groupAudios.find((a) => a.isDefault && (a.lang === 'en' || a.lang === 'eng' || a.lang === 'und')) ||
            groupAudios.find((a) => a.isDefault) ||
            groupAudios[0];
          selectedAudioUrl = pickedAudio?.url || null;
        }
      }

      const [videoPlRes, audioPlRes] = await Promise.all([
        fetchUpstream(selectedVariantUrl, 10000, { Origin: UPSTREAM_REF.slice(0, -1), Referer: UPSTREAM_REF }),
        selectedAudioUrl
          ? fetchUpstream(selectedAudioUrl, 10000, { Origin: UPSTREAM_REF.slice(0, -1), Referer: UPSTREAM_REF })
          : Promise.resolve(null),
      ]);

      if (!videoPlRes.ok) {
        res.status(404).json({ error: 'STREAM_UNAVAILABLE' });
        return;
      }

      const videoRaw = await videoPlRes.text();
      const rewrittenVideo = rewriteM3u8ForLoopback(videoRaw, selectedVariantUrl);
      let audioPlaylist: string | null = null;
      if (audioPlRes && audioPlRes.ok && selectedAudioUrl) {
        const audioRaw = await audioPlRes.text();
        audioPlaylist = rewriteM3u8ForLoopback(audioRaw, selectedAudioUrl).playlist;
      }

      const ext = HAS_FFMPEG ? 'mp4' : 'ts';
      const resolvedSuffix = isMovie
        ? ` ${resolvedQuality}`
        : ` S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')} ${resolvedQuality}`;
      const filename = sanitizeDownloadFilename(`${rawTitle}${resolvedSuffix}`, ext);
      const estimatedBytes = durationSecFromMeta > 0 ? Math.round((bandwidth * durationSecFromMeta) / 8) : 0;

      const id = crypto.randomBytes(14).toString('hex');
      preparedDownloads.set(id, {
        id,
        createdAt: Date.now(),
        kind: 'hls',
        filename,
        quality: resolvedQuality,
        estimatedBytes,
        videoPlaylist: rewrittenVideo.playlist,
        audioPlaylist,
        videoSegUrls: rewrittenVideo.segUrls,
      });

      res.json({ id, url: `/api/media/file/${id}`, filename, format: ext, estimatedBytes });
    } catch {
      res.status(500).json({ error: 'PREPARE_FAILED' });
    }
  });

  // Loopback-only playlist endpoint consumed solely by local ffmpeg process
  app.get('/api/media/local-pl/:id/:kind', (req: Request, res: Response) => {
    const remote = req.socket.remoteAddress || '';
    const isLoopback =
      remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
    if (!isLoopback) {
      res.status(403).end();
      return;
    }
    const id = String(req.params.id || '');
    const kind = String(req.params.kind || '');
    if (!/^[a-f0-9]{16,64}$/.test(id)) {
      res.status(400).end();
      return;
    }
    const entry = preparedDownloads.get(id);
    if (!entry || entry.kind !== 'hls') {
      res.status(404).end();
      return;
    }
    const body = kind === 'audio.m3u8' ? entry.audioPlaylist : entry.videoPlaylist;
    if (!body) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', 'no-store');
    res.send(body);
  });

  // Stream prepared download directly to user's browser/device as attachment
  app.get('/api/media/file/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!/^[a-f0-9]{16,64}$/.test(id)) {
      res.status(400).end();
      return;
    }
    const entry = preparedDownloads.get(id);
    if (!entry || Date.now() - entry.createdAt > DOWNLOAD_TTL_MS) {
      res.status(404).json({ error: 'DOWNLOAD_EXPIRED' });
      return;
    }

    res.setHeader('Content-Disposition', buildContentDisposition(entry.filename));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    if (entry.kind === 'mp4' && entry.mp4Url) {
      const targetUrl = isAllowedMediaUrl(entry.mp4Url);
      if (!targetUrl) {
        res.status(403).end();
        return;
      }
      try {
        const rangeHeader =
          typeof req.headers.range === 'string' && /^bytes=\d+-\d*$/.test(req.headers.range)
            ? req.headers.range
            : undefined;
        const upstream = await fetch(targetUrl.href, {
          signal: AbortSignal.timeout(60000),
          headers: {
            'User-Agent': UPSTREAM_UA,
            ...(entry.referer ? { Referer: entry.referer } : {}),
            ...(rangeHeader ? { Range: rangeHeader } : {}),
          },
        });
        if (!upstream.ok && upstream.status !== 206) {
          res.status(502).end();
          return;
        }
        res.status(upstream.status);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Accept-Ranges', 'bytes');
        const cr = upstream.headers.get('content-range');
        if (cr) res.setHeader('Content-Range', cr);
        const cl = upstream.headers.get('content-length');
        if (cl) res.setHeader('Content-Length', cl);

        if (upstream.body) {
          const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeReadableStream<Uint8Array>);
          req.on('close', () => nodeStream.destroy());
          nodeStream.pipe(res);
        } else {
          const buf = Buffer.from(await upstream.arrayBuffer());
          res.send(buf);
        }
      } catch {
        if (!res.headersSent) res.status(504).end();
      }
      return;
    }

    // HLS -> remuxed fragmented MP4 via ffmpeg (preserves video + audio, streams immediately!)
    if (HAS_FFMPEG && entry.videoPlaylist) {
      res.setHeader('Content-Type', 'video/mp4');
      const vUrl = `http://127.0.0.1:${PORT}/api/media/local-pl/${id}/video.m3u8`;
      const args = [
        '-hide_banner',
        '-loglevel',
        'error',
        '-allowed_extensions',
        'ALL',
        '-protocol_whitelist',
        'file,http,https,tcp,tls,crypto',
        '-i',
        vUrl,
      ];
      if (entry.audioPlaylist) {
        const aUrl = `http://127.0.0.1:${PORT}/api/media/local-pl/${id}/audio.m3u8`;
        args.push(
          '-allowed_extensions',
          'ALL',
          '-protocol_whitelist',
          'file,http,https,tcp,tls,crypto',
          '-i',
          aUrl,
          '-map',
          '0:v:0',
          '-map',
          '1:a:0?'
        );
      }
      args.push(
        '-c',
        'copy',
        '-movflags',
        'frag_keyframe+empty_moov+default_base_moof',
        '-f',
        'mp4',
        'pipe:1'
      );

      const ff = spawn(FFMPEG_BIN, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
      let killed = false;
      const cleanup = () => {
        if (!killed) {
          killed = true;
          try {
            ff.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
      };

      req.on('close', cleanup);
      res.on('close', cleanup);
      ff.on('error', () => {
        cleanup();
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      ff.stdout.pipe(res);
      ff.stderr.resume();
      return;
    }

    // Fallback when ffmpeg is absent: stream raw MPEG-TS video segments sequentially
    const segUrls = entry.videoSegUrls ?? [];
    if (segUrls.length === 0) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'video/mp2t');
    let aborted = false;
    req.on('close', () => {
      aborted = true;
    });
    for (const segUrl of segUrls) {
      if (aborted) break;
      if (!isAllowedMediaUrl(segUrl)) continue;
      try {
        const segRes = await fetchUpstream(segUrl, 20000, {
          Origin: UPSTREAM_REF.slice(0, -1),
          Referer: UPSTREAM_REF,
        });
        if (!segRes.ok) continue;
        const buf = Buffer.from(await segRes.arrayBuffer());
        if (aborted) break;
        if (!res.write(buf)) {
          await new Promise<void>((resolve) => res.once('drain', resolve));
        }
      } catch {
        // skip single failed segment
      }
    }
    if (!res.writableEnded) res.end();
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '7d' }));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not built');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cinezo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
