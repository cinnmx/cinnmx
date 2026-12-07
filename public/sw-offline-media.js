// Offline virtual HLS & chunked-MP4 server inside Service Worker
// Enables smooth seeking & playback offline on iOS Safari, Android Chrome, and Desktop.
const OFFLINE_DB_NAME = 'cinema_plus_offline_v1';
const OFFLINE_DB_VERSION = 1;

function openOfflineDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}

async function getRecord(storeName, key) {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result || null);
  });
}

async function serveChunkedMp4(event, downloadId, pkg) {
  const chunkKeys = Array.isArray(pkg.mp4ChunkKeys) ? pkg.mp4ChunkKeys : [];
  if (chunkKeys.length === 0) return new Response('Not found', { status: 404 });

  // Each chunk except possibly last is 2MB
  const CHUNK_SIZE = 2 * 1024 * 1024;
  const totalBytes = pkg.bytesTotal || pkg.bytesLoaded || 0;
  if (!totalBytes) return new Response('Empty media', { status: 404 });

  const rangeHeader = event.request.headers.get('range');
  let start = 0;
  let end = Math.min(totalBytes - 1, CHUNK_SIZE - 1);
  let status = 200;

  if (rangeHeader) {
    const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
    if (match) {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]), totalBytes - 1) : Math.min(totalBytes - 1, start + CHUNK_SIZE - 1);
      status = 206;
    }
  } else {
    // No Range header requested: clamp to first chunk or let player request ranges
    end = Math.min(totalBytes - 1, start + CHUNK_SIZE - 1);
    status = 206;
  }

  if (start >= totalBytes || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${totalBytes}` },
    });
  }

  // Cap single SW response to 4MB to protect mobile RAM
  end = Math.min(end, start + 4 * 1024 * 1024 - 1, totalBytes - 1);

  const firstChunkIdx = Math.floor(start / CHUNK_SIZE);
  const lastChunkIdx = Math.floor(end / CHUNK_SIZE);
  const outLen = end - start + 1;
  const outBuf = new Uint8Array(outLen);
  let writeOffset = 0;

  for (let cIdx = firstChunkIdx; cIdx <= lastChunkIdx; cIdx++) {
    const key = chunkKeys[cIdx];
    if (!key) return new Response('Chunk missing', { status: 404 });
    const fileRec = await getRecord('files', `${downloadId}::${key}`);
    if (!fileRec || !fileRec.data) return new Response('Chunk missing', { status: 404 });
    const chunkBytes = new Uint8Array(fileRec.data);
    const chunkGlobalStart = cIdx * CHUNK_SIZE;
    const sliceStart = Math.max(0, start - chunkGlobalStart);
    const sliceEnd = Math.min(chunkBytes.byteLength, end - chunkGlobalStart + 1);
    const slice = chunkBytes.subarray(sliceStart, sliceEnd);
    outBuf.set(slice, writeOffset);
    writeOffset += slice.byteLength;
  }

  return new Response(outBuf, {
    status,
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Range': `bytes ${start}-${end}/${totalBytes}`,
      'Content-Length': String(outBuf.byteLength),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
    },
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!url.pathname.startsWith('/offline-hls/')) return;

  event.respondWith(
    (async () => {
      const rest = url.pathname.slice('/offline-hls/'.length);
      const slashIdx = rest.indexOf('/');
      if (slashIdx <= 0) return new Response('Not found', { status: 404 });

      const downloadId = decodeURIComponent(rest.slice(0, slashIdx));
      const fileName = decodeURIComponent(rest.slice(slashIdx + 1));

      try {
        if (fileName === 'video.mp4') {
          const pkg = await getRecord('packages', downloadId);
          if (!pkg) return new Response('Not found', { status: 404 });
          return await serveChunkedMp4(event, downloadId, pkg);
        }

        if (
          fileName === 'master.m3u8' ||
          fileName === 'video.m3u8' ||
          fileName === 'audio.m3u8'
        ) {
          const pkg = await getRecord('packages', downloadId);
          if (!pkg) return new Response('Not found', { status: 404 });
          const content =
            fileName === 'master.m3u8'
              ? pkg.masterM3u8
              : fileName === 'video.m3u8'
              ? pkg.videoM3u8
              : pkg.audioM3u8;
          if (!content) return new Response('Not found', { status: 404 });
          return new Response(content, {
            status: 200,
            headers: {
              'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          });
        }

        const fileRec = await getRecord('files', `${downloadId}::${fileName}`);
        if (!fileRec || !fileRec.data) {
          return new Response('Segment missing', { status: 404 });
        }

        const bytes = new Uint8Array(fileRec.data);
        const rangeHeader = event.request.headers.get('range');
        if (rangeHeader) {
          const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
          if (match) {
            const start = Number(match[1]);
            const end = match[2] ? Math.min(Number(match[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
            const chunk = bytes.slice(start, end + 1);
            return new Response(chunk, {
              status: 206,
              headers: {
                'Content-Type': 'video/mp4',
                'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`,
                'Content-Length': String(chunk.byteLength),
                'Accept-Ranges': 'bytes',
              },
            });
          }
        }

        return new Response(bytes, {
          status: 200,
          headers: {
            'Content-Type': 'video/mp4',
            'Content-Length': String(bytes.byteLength),
            'Accept-Ranges': 'bytes',
          },
        });
      } catch {
        return new Response('Offline read error', { status: 500 });
      }
    })()
  );
});
