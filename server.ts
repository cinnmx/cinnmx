import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Encoded upstream endpoints (kept strictly server-side, never exposed to client)
const UPSTREAM_PRIMARY = Buffer.from('aHR0cHM6Ly9wdW5rZmxpeC5uZXQ=', 'base64').toString('utf8');
const UPSTREAM_REF = Buffer.from('aHR0cHM6Ly9wbGF5ZXIuY2luZXpvLmxpdmUv', 'base64').toString('utf8');
const SUB_API_BASE = Buffer.from(
  'aHR0cHM6Ly9vcGVuc3VidGl0bGVzLXYzLnN0cmVtLmlv',
  'base64'
).toString('utf8');

type VideoQuality = '2160p' | '1080p' | '720p' | '480p';

const VALID_QUALITIES: VideoQuality[] = ['2160p', '1080p', '720p', '480p'];

const ALLOWED_HOST_SUFFIXES = ['.punkflix.net', '.strem.io', '.vidgold.vip', '.flikhub.net'];
const ALLOWED_EXACT_HOSTS = new Set([
  'punkflix.net',
  'media.punkflix.net',
  'opensubtitles-v3.strem.io',
  'q.vidgold.vip',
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
  // Block IPv4 private / link-local ranges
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
  b: string; // base URL (directory or full URL)
  e: number; // expiry epoch ms
}

function signPrefixToken(baseUrl: string, ttlMs = 6 * 60 * 60 * 1000): string {
  const payload: PrefixTokenPayload = { b: baseUrl, e: Date.now() + ttlMs };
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
          // skip invalid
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
        // skip invalid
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

    // Segment URI
    try {
      const absUrl = new URL(line, playlistUrl).href;
      const segKey = registerFile(absUrl);
      outLines.push(segKey);
    } catch {
      // skip invalid segment URI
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

async function fetchUpstream(url: string, timeoutMs = 10000): Promise<globalThis.Response> {
  if (!isAllowedMediaUrl(url)) {
    throw new Error('Blocked URL');
  }
  return fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': UPSTREAM_UA,
      Origin: UPSTREAM_REF.slice(0, -1),
      Referer: UPSTREAM_REF,
    },
  });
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

  // 1. Check provider inline VTT subtitles (English/etc)
  for (const s of providerSubs) {
    if (!s.url || !isAllowedMediaUrl(s.url)) continue;
    const code = (s.language || 'und').toLowerCase().slice(0, 2);
    if (code !== 'ar' && code !== 'en') continue;
    if (addedLangs.has(code)) continue;
    try {
      const res = await fetchUpstream(s.url, 4000);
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

  // 2. Fetch Arabic & English subtitles via Stremio OpenSubtitles v3 when IMDb ID is known
  if (imdbId && /^tt\d{4,12}$/.test(imdbId) && (!addedLangs.has('ar') || !addedLangs.has('en'))) {
    try {
      const target = isMovie
        ? `${SUB_API_BASE}/subtitles/movie/${encodeURIComponent(imdbId)}.json`
        : `${SUB_API_BASE}/subtitles/series/${encodeURIComponent(imdbId)}:${season}:${episode}.json`;
      const res = await fetchUpstream(target, 4500);
      if (res.ok) {
        const data = (await res.json()) as {
          subtitles?: Array<{ lang?: string; url?: string }>;
        };
        const subs = data.subtitles ?? [];
        const picks: Array<{ code: 'ar' | 'en'; label: string; url: string }> = [];

        if (!addedLangs.has('ar')) {
          const ar = subs.find((s) => (s.lang === 'ara' || s.lang === 'ar') && s.url);
          if (ar?.url) picks.push({ code: 'ar', label: 'العربية', url: ar.url });
        }
        if (!addedLangs.has('en')) {
          const en = subs.find((s) => (s.lang === 'eng' || s.lang === 'en') && s.url);
          if (en?.url) picks.push({ code: 'en', label: 'English', url: en.url });
        }

        await Promise.all(
          picks.map(async (pick) => {
            if (!isAllowedMediaUrl(pick.url)) return;
            try {
              const subRes = await fetchUpstream(pick.url, 4000);
              if (!subRes.ok) return;
              const raw = await subRes.text();
              if (raw.includes('-->')) {
                results.push({ lang: pick.code, label: pick.label, vtt: srtToVtt(raw) });
              }
            } catch {
              // skip
            }
          })
        );
      }
    } catch {
      // subtitles optional
    }
  }

  return results;
}

interface UpstreamStreamPayload {
  duration_ms?: number;
  quality?: { resolution?: string; total_bitrate_kbps?: number };
  stream?: { hls?: string; original?: string };
  subtitles?: Array<{ language?: string; title?: string; url?: string }>;
}

async function resolveDownloadPackage(params: {
  playId: number;
  isMovie: boolean;
  season: number;
  episode: number;
  quality: VideoQuality;
  imdbId?: string;
}) {
  const endpoint = params.isMovie
    ? `${UPSTREAM_PRIMARY}/movie/${params.playId}.json`
    : `${UPSTREAM_PRIMARY}/tv/${params.playId}/${params.season}/${params.episode}.json`;

  const metaRes = await fetchUpstream(endpoint, 10000);
  if (!metaRes.ok) {
    throw new Error('STREAM_UNAVAILABLE');
  }
  const meta = (await metaRes.json()) as UpstreamStreamPayload;
  const masterUrl = meta.stream?.hls || meta.stream?.original;
  if (!masterUrl || !isAllowedMediaUrl(masterUrl)) {
    throw new Error('STREAM_UNAVAILABLE');
  }

  const masterRes = await fetchUpstream(masterUrl, 10000);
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

    // Sort descending by height/bitrate and deduplicate by quality bucket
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
    // Master URL is already a single media playlist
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
    fetchUpstream(selectedVariant.url, 10000),
    selectedAudio ? fetchUpstream(selectedAudio.url, 10000) : Promise.resolve(null),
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

  // Build compact virtual master playlist referencing local virtual files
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

  // Create signed prefix tokens grouped by directory URL so payload stays compact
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

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Resolve a movie or TV episode into an anonymized offline-ready HLS package
  app.post('/api/media/resolve', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'INVALID_REQUEST' });
      return;
    }

    const playId = Number(body.playId);
    const isMovie = Boolean(body.isMovie);
    const season = body.season !== undefined ? Number(body.season) : 1;
    const episode = body.episode !== undefined ? Number(body.episode) : 1;
    const qualityRaw = String(body.quality || '1080p') as VideoQuality;
    const imdbId =
      typeof body.imdbId === 'string' && /^tt\d{4,12}$/.test(body.imdbId.trim())
        ? body.imdbId.trim()
        : undefined;

    if (
      !Number.isInteger(playId) ||
      playId <= 0 ||
      playId > 99_999_999 ||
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
        playId,
        isMovie,
        season,
        episode,
        quality: qualityRaw,
        imdbId,
      });
      res.json(pkg);
    } catch {
      res.status(404).json({ error: 'STREAM_UNAVAILABLE' });
    }
  });

  // Fetch a single segment through signed prefix verification + SSRF guard
  app.get('/api/media/seg', async (req: Request, res: Response) => {
    const pToken = typeof req.query.p === 'string' ? req.query.p : '';
    const relPath = typeof req.query.f === 'string' ? req.query.f : '';

    const verified = verifyPrefixToken(pToken);
    if (!verified || !relPath || relPath.length > 512) {
      res.status(403).end();
      return;
    }

    // Disallow scheme overrides, protocol-relative URLs, or path traversal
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
      if (
        joined.origin !== baseParsed.origin ||
        !joined.pathname.startsWith(baseParsed.pathname)
      ) {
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
      const upstream = await fetchUpstream(targetUrl.href, 20000);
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
